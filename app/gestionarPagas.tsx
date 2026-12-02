import { router, useFocusEffect } from "expo-router";
import { useCallback, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

import BarraNavegacion from "@/components/BarraNavegacion";
import { auth, db } from "@/services/firebase";
import {
  obtenerPagos,
  registrarPagosMultiples,
  type MetodoPago,
  type Pago,
} from "@/services/paymentService";
import {
  obtenerHijosFamilia,
  obtenerMisTareas,
  type HijoAsignable,
  type Tarea,
} from "@/services/taskService";
import { formatearDinero } from "@/services/walletService";
import { doc, getDoc } from "firebase/firestore";

const MAX_TAREAS_POR_PAGO = 5;
const METODOS: { valor: MetodoPago; nombre: string }[] = [
  { valor: "efectivo", nombre: "Efectivo" },
  { valor: "bizum", nombre: "Bizum" },
  { valor: "otro", nombre: "Otro" },
];

export default function GestionarPagas() {
  const [hijos, setHijos] = useState<HijoAsignable[]>([]);
  const [tareas, setTareas] = useState<Tarea[]>([]);
  const [pagos, setPagos] = useState<Pago[]>([]);
  const [hijoSeleccionado, setHijoSeleccionado] = useState<string | null>(null);
  const [tareasSeleccionadas, setTareasSeleccionadas] = useState<string[]>([]);
  const [metodo, setMetodo] = useState<MetodoPago>("efectivo");
  const [cargando, setCargando] = useState(false);
  const [cargaInicial, setCargaInicial] = useState(true);
  const [procesando, setProcesando] = useState(false);
  const [error, setError] = useState("");
  const [mensaje, setMensaje] = useState("");
  const procesandoRef = useRef(false);
  const cargandoRef = useRef(false);

  const cargarDatos = useCallback(async () => {
    if (cargandoRef.current) return;
    cargandoRef.current = true;
    setCargando(true);

    try {
      const resultado = await obtenerMisTareas();
      if (!resultado.tieneFamilia || !resultado.esAdministrador) {
        throw new Error(
          "Solo un administrador de la familia puede gestionar las pagas.",
        );
      }

      // Obtenemos familyId del usuario, aunque todavía no existan tareas.
      const uid = auth.currentUser?.uid;
      if (!uid) throw new Error("Debes iniciar sesión.");
      const usuarioDoc = await getDoc(doc(db, "users", uid));
      const familyId = usuarioDoc.data()?.familyId;
      if (typeof familyId !== "string") {
        throw new Error("No se ha encontrado tu familia.");
      }

      // Todos los hijos aparecen, incluso sin tareas ni pagos.
      const [hijosFamilia, pagosFamilia] = await Promise.all([
        obtenerHijosFamilia(),
        obtenerPagos(familyId),
      ]);

      setHijos(hijosFamilia);
      setTareas(resultado.tareas);
      setPagos(pagosFamilia);
      setError("");

      const idsPagados = new Set(pagosFamilia.map((p) => p.taskId));
      const disponibles = new Set(
        resultado.tareas
          .filter(
            (t) =>
              t.estado === "approved" &&
              t.recompensaCentimos > 0 &&
              !idsPagados.has(t.id),
          )
          .map((t) => t.id),
      );
      setTareasSeleccionadas((prev) =>
        prev.filter((id) => disponibles.has(id)),
      );
      setHijoSeleccionado((prev) =>
        prev && !hijosFamilia.some((h) => h.uid === prev) ? null : prev,
      );
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "No se pudieron cargar las pagas.",
      );
    } finally {
      cargandoRef.current = false;
      setCargando(false);
      setCargaInicial(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void cargarDatos();
    }, [cargarDatos]),
  );

  const pagosIds = useMemo(() => new Set(pagos.map((p) => p.taskId)), [pagos]);
  const aprobadas = useMemo(
    () => tareas.filter((t) => t.estado === "approved"),
    [tareas],
  );
  const pendientes = useMemo(
    () =>
      aprobadas.filter((t) => t.recompensaCentimos > 0 && !pagosIds.has(t.id)),
    [aprobadas, pagosIds],
  );
  const resumenHijos = useMemo(
    () =>
      hijos.map((hijo) => {
        const ganadas = aprobadas.filter((t) => t.assignedTo === hijo.uid);
        const sinPagar = pendientes.filter((t) => t.assignedTo === hijo.uid);
        const pagosHijo = pagos.filter((p) => p.childId === hijo.uid);
        const ganado = ganadas.reduce(
          (sum, t) => sum + t.recompensaCentimos,
          0,
        );
        const pagado = pagosHijo.reduce((sum, p) => sum + p.amountCentimos, 0);
        return {
          ...hijo,
          ganado,
          pagado,
          pendiente: sinPagar.reduce((sum, t) => sum + t.recompensaCentimos, 0),
          cantidadPendiente: sinPagar.length,
        };
      }),
    [hijos, aprobadas, pendientes, pagos],
  );

  const totalPendiente = resumenHijos.reduce((sum, h) => sum + h.pendiente, 0);
  const totalGanado = resumenHijos.reduce((sum, h) => sum + h.ganado, 0);
  const totalPagado = resumenHijos.reduce((sum, h) => sum + h.pagado, 0);
  const hijoActual = resumenHijos.find((h) => h.uid === hijoSeleccionado);
  const tareasHijo = pendientes.filter(
    (t) => t.assignedTo === hijoSeleccionado,
  );
  const pagosHijo = pagos
    .filter((p) => p.childId === hijoSeleccionado)
    .sort((a, b) => (b.paidAt?.getTime() ?? 0) - (a.paidAt?.getTime() ?? 0));
  const seleccionadas = tareasHijo.filter((t) =>
    tareasSeleccionadas.includes(t.id),
  );
  const totalSeleccionado = seleccionadas.reduce(
    (sum, t) => sum + t.recompensaCentimos,
    0,
  );

  const abrirHijo = (uid: string) => {
    if (procesandoRef.current || cargando) return;
    setHijoSeleccionado(uid);
    setTareasSeleccionadas([]);
    setError("");
    setMensaje("");
  };

  const volverAHijos = () => {
    setHijoSeleccionado(null);
    setTareasSeleccionadas([]);
    setError("");
    setMensaje("");
  };

  const seleccionarTarea = (id: string) => {
    if (procesandoRef.current || cargando) return;
    setTareasSeleccionadas((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= MAX_TAREAS_POR_PAGO) return prev;
      return [...prev, id];
    });
    setMensaje("");
  };

  const seleccionarTodas = () => {
    if (procesandoRef.current || cargando) return;
    setTareasSeleccionadas(
      tareasHijo.slice(0, MAX_TAREAS_POR_PAGO).map((t) => t.id),
    );
  };

  const confirmarPago = async () => {
    if (
      procesandoRef.current ||
      cargando ||
      seleccionadas.length === 0 ||
      !hijoActual
    )
      return;
    const ids = seleccionadas.map((t) => t.id);
    const cantidad = totalSeleccionado;
    procesandoRef.current = true;
    setProcesando(true);
    setError("");
    setMensaje("");

    try {
      await registrarPagosMultiples(ids, metodo);
      setTareasSeleccionadas([]);
      await cargarDatos();
      setMensaje(
        `Registrado un pago de ${formatearDinero(cantidad)} para ${hijoActual.nombre} (${ids.length} tareas).`,
      );
    } catch (e) {
      const motivo =
        e instanceof Error ? e.message : "No se pudo registrar el pago.";
      // Recuperar el estado del servidor antes de reintentar un pago.
      await cargarDatos();
      setError(motivo);
    } finally {
      procesandoRef.current = false;
      setProcesando(false);
    }
  };

  if (cargaInicial) {
    return (
      <View style={styles.centrado}>
        <ActivityIndicator size="large" color="#5EC287" />
        <Text>Cargando pagas...</Text>
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.contenido}
    >
      <Text style={styles.titulo}>GESTIONAR PAGAS</Text>

      <View style={styles.resumen}>
        <Text style={styles.etiqueta}>
          {hijoActual
            ? `Pendiente de ${hijoActual.nombre}`
            : "Pendiente de toda la familia"}
        </Text>
        <Text style={styles.importeGrande}>
          {formatearDinero(hijoActual ? hijoActual.pendiente : totalPendiente)}
        </Text>
      </View>

      <View style={styles.fila}>
        <Text style={styles.dato}>
          Ganado:{" "}
          {formatearDinero(hijoActual ? hijoActual.ganado : totalGanado)}
        </Text>
        <Text style={styles.dato}>
          Pagado:{" "}
          {formatearDinero(hijoActual ? hijoActual.pagado : totalPagado)}
        </Text>
      </View>

      <TouchableOpacity
        style={styles.botonActualizar}
        onPress={() => void cargarDatos()}
        disabled={cargando || procesando}
      >
        <Text style={styles.textoActualizar}>
          {cargando ? "Actualizando..." : "🔄 Actualizar datos"}
        </Text>
      </TouchableOpacity>

      {!!mensaje && <Text style={styles.exito}>{mensaje}</Text>}
      {!!error && <Text style={styles.error}>{error}</Text>}

      {hijoActual === undefined ? (
        <>
          <Text style={styles.seccion}>PAGAS DE MIS HIJOS</Text>
          {resumenHijos.length === 0 ? (
            <Text style={styles.vacio}>
              Todavía no hay hijos asociados a tu familia.
            </Text>
          ) : (
            resumenHijos.map((hijo) => (
              <TouchableOpacity
                key={hijo.uid}
                style={styles.tarjeta}
                onPress={() => abrirHijo(hijo.uid)}
                disabled={cargando || procesando}
              >
                <View style={styles.filaTarea}>
                  <Text style={styles.avatar}>{hijo.avatar}</Text>
                  <View style={styles.info}>
                    <Text style={styles.nombre}>{hijo.nombre}</Text>
                    <Text style={styles.secundario}>
                      {hijo.cantidadPendiente} tarea(s) pendientes de pago
                    </Text>
                  </View>
                  <View style={styles.importeDerecha}>
                    <Text style={styles.cantidad}>
                      {formatearDinero(hijo.pendiente)}
                    </Text>
                    <Text style={styles.acceder}>Ver detalles ›</Text>
                  </View>
                </View>
              </TouchableOpacity>
            ))
          )}
        </>
      ) : (
        <>
          <TouchableOpacity
            style={styles.volverHijos}
            onPress={volverAHijos}
            disabled={procesando}
          >
            <Text style={styles.textoVolverHijos}>← Volver a mis hijos</Text>
          </TouchableOpacity>

          <Text style={styles.seccion}>
            {hijoActual.avatar} TAREAS DE {hijoActual.nombre.toUpperCase()}
          </Text>
          <Text style={styles.ayuda}>
            Selecciona hasta {MAX_TAREAS_POR_PAGO} tareas aprobadas para
            registrar su pago conjunto.
          </Text>

          {tareasHijo.length === 0 && (
            <Text style={styles.vacio}>
              Este hijo no tiene tareas aprobadas pendientes de pago.
            </Text>
          )}

          {tareasHijo.length > 0 && (
            <TouchableOpacity
              style={styles.seleccionarTodas}
              onPress={seleccionarTodas}
              disabled={procesando || cargando}
            >
              <Text style={styles.textoActualizar}>
                Seleccionar hasta {MAX_TAREAS_POR_PAGO}
              </Text>
            </TouchableOpacity>
          )}

          {tareasHijo.map((tarea) => {
            const seleccionada = tareasSeleccionadas.includes(tarea.id);
            return (
              <TouchableOpacity
                key={tarea.id}
                style={[
                  styles.tarjeta,
                  seleccionada && styles.tarjetaSeleccionada,
                ]}
                onPress={() => seleccionarTarea(tarea.id)}
                disabled={cargando || procesando}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: seleccionada }}
              >
                <View style={styles.filaTarea}>
                  <Text style={styles.check}>{seleccionada ? "☑️" : "⬜"}</Text>
                  <View style={styles.info}>
                    <Text style={styles.nombre}>{tarea.titulo}</Text>
                    {!!tarea.descripcion && (
                      <Text style={styles.secundario}>{tarea.descripcion}</Text>
                    )}
                  </View>
                  <Text style={styles.cantidad}>
                    {formatearDinero(tarea.recompensaCentimos)}
                  </Text>
                </View>
              </TouchableOpacity>
            );
          })}

          {seleccionadas.length > 0 && (
            <View style={styles.confirmacion}>
              <Text style={styles.nombre}>Confirmar pago conjunto</Text>
              <Text style={styles.secundario}>
                {seleccionadas.length} tarea(s) de {hijoActual.nombre}
              </Text>
              <Text style={styles.totalSeleccionado}>
                {formatearDinero(totalSeleccionado)}
              </Text>
              <Text style={styles.aviso}>
                Confirma únicamente si ya has entregado esta cantidad.
              </Text>
              <Text style={styles.etiqueta}>Método de pago</Text>
              <View style={styles.metodos}>
                {METODOS.map((opcion) => (
                  <TouchableOpacity
                    key={opcion.valor}
                    style={[
                      styles.metodo,
                      metodo === opcion.valor && styles.metodoActivo,
                    ]}
                    onPress={() => setMetodo(opcion.valor)}
                    disabled={cargando || procesando}
                  >
                    <Text style={styles.textoMetodo}>{opcion.nombre}</Text>
                  </TouchableOpacity>
                ))}
              </View>
              <TouchableOpacity
                style={styles.boton}
                onPress={() => void confirmarPago()}
                disabled={procesando || cargando}
              >
                {procesando ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.textoBoton}>
                    Confirmar pago de {seleccionadas.length} tareas
                  </Text>
                )}
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.cancelar}
                onPress={() => setTareasSeleccionadas([])}
                disabled={procesando}
              >
                <Text>Cancelar selección</Text>
              </TouchableOpacity>
            </View>
          )}

          <Text style={styles.seccion}>HISTORIAL DE PAGOS</Text>
          {pagosHijo.length === 0 ? (
            <Text style={styles.vacio}>
              Todavía no hay pagos registrados para este hijo.
            </Text>
          ) : (
            pagosHijo.map((pago) => {
              const tarea = tareas.find((t) => t.id === pago.taskId);
              const metodoTexto =
                METODOS.find((m) => m.valor === pago.method)?.nombre ?? "Otro";
              return (
                <View key={pago.id} style={styles.pagoHistorial}>
                  <View style={styles.info}>
                    <Text style={styles.nombre}>
                      {tarea?.titulo ?? "Tarea pagada"}
                    </Text>
                    <Text style={styles.secundario}>
                      {metodoTexto}
                      {pago.paidAt
                        ? ` · ${pago.paidAt.toLocaleDateString("es-ES")}`
                        : ""}
                    </Text>
                  </View>
                  <Text style={styles.cantidad}>
                    {formatearDinero(pago.amountCentimos)}
                  </Text>
                </View>
              );
            })
          )}
        </>
      )}

      <TouchableOpacity
        style={styles.cancelar}
        onPress={() => router.back()}
        disabled={procesando}
      >
        <BarraNavegacion />
        <Text style={styles.textoVolverHijos}>Volver</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#FFFFFF" },
  centrado: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    gap: 12,
    padding: 20,
  },
  contenido: { padding: 20, paddingBottom: 55 },
  titulo: {
    fontSize: 25,
    fontWeight: "bold",
    textAlign: "center",
    color: "#2E7D32",
    marginBottom: 22,
  },
  resumen: {
    backgroundColor: "#E8F5E9",
    padding: 24,
    borderRadius: 16,
    alignItems: "center",
    marginBottom: 16,
  },
  etiqueta: { fontSize: 15, color: "#555", marginBottom: 8 },
  importeGrande: { fontSize: 36, fontWeight: "bold", color: "#2E7D32" },
  fila: {
    flexDirection: "row",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: 10,
    marginBottom: 14,
  },
  dato: { color: "#555", fontSize: 14 },
  botonActualizar: {
    padding: 13,
    borderWidth: 1,
    borderColor: "#5EC287",
    backgroundColor: "#F4FBF5",
    borderRadius: 10,
    alignItems: "center",
    marginBottom: 12,
  },
  textoActualizar: { color: "#2E7D32", fontWeight: "bold", fontSize: 14 },
  seccion: {
    fontSize: 18,
    fontWeight: "bold",
    marginTop: 16,
    marginBottom: 10,
    color: "#333",
  },
  tarjeta: {
    borderRadius: 12,
    padding: 15,
    backgroundColor: "#F3F8F4",
    borderWidth: 2,
    borderColor: "transparent",
    marginBottom: 12,
  },
  tarjetaSeleccionada: { borderColor: "#5EC287", backgroundColor: "#E8F5E9" },
  filaTarea: { flexDirection: "row", alignItems: "center", gap: 10 },
  info: { flex: 1 },
  avatar: { fontSize: 31, marginRight: 4 },
  check: { fontSize: 24 },
  nombre: { fontSize: 16, fontWeight: "bold", color: "#333", marginBottom: 5 },
  secundario: { fontSize: 13, color: "#666", marginTop: 2, lineHeight: 18 },
  cantidad: { fontSize: 16, fontWeight: "bold", color: "#2E7D32" },
  importeDerecha: { alignItems: "flex-end", gap: 4 },
  acceder: { fontSize: 12, color: "#5F8267" },
  ayuda: { fontSize: 13, color: "#777", marginBottom: 14, lineHeight: 19 },
  vacio: { textAlign: "center", color: "#777", paddingVertical: 20 },
  seleccionarTodas: {
    padding: 11,
    backgroundColor: "#E8F5E9",
    borderRadius: 10,
    alignItems: "center",
    marginBottom: 12,
  },
  confirmacion: {
    borderWidth: 1,
    borderColor: "#5EC287",
    borderRadius: 14,
    padding: 18,
    marginTop: 12,
    backgroundColor: "#FAFEFB",
  },
  totalSeleccionado: {
    fontSize: 32,
    fontWeight: "bold",
    color: "#2E7D32",
    textAlign: "center",
    marginVertical: 15,
  },
  aviso: { color: "#666", fontSize: 13, marginBottom: 16, lineHeight: 19 },
  metodos: { flexDirection: "row", gap: 8, marginBottom: 10 },
  metodo: {
    flex: 1,
    padding: 12,
    borderRadius: 10,
    backgroundColor: "#F0F0F0",
    alignItems: "center",
  },
  metodoActivo: {
    backgroundColor: "#C8E6C9",
    borderWidth: 1,
    borderColor: "#5EC287",
  },
  textoMetodo: { fontSize: 13, fontWeight: "600", color: "#333" },
  boton: {
    backgroundColor: "#5EC287",
    padding: 14,
    borderRadius: 10,
    alignItems: "center",
    marginTop: 8,
  },
  textoBoton: { color: "#FFFFFF", fontWeight: "bold", fontSize: 15 },
  cancelar: { padding: 16, alignItems: "center" },
  volverHijos: { paddingVertical: 10, alignSelf: "flex-start" },
  textoVolverHijos: { color: "#2E7D32", fontSize: 15, fontWeight: "600" },
  pagoHistorial: {
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E5EFE7",
    marginBottom: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  error: { color: "#C0392B", marginVertical: 12, textAlign: "center" },
  exito: { color: "#2E7D32", marginVertical: 12, textAlign: "center" },
});
