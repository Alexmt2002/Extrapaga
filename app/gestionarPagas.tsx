import {
    obtenerPagos,
    registrarPagosMultiples,
    type MetodoPago,
    type Pago,
} from "@/services/paymentService";
import { obtenerMisTareas, type Tarea } from "@/services/taskService";
import { formatearDinero } from "@/services/walletService";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useRef, useState } from "react";
import {
    ActivityIndicator,
    ScrollView,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from "react-native";

const METODOS: { valor: MetodoPago; nombre: string }[] = [
  { valor: "efectivo", nombre: "Efectivo" },
  { valor: "bizum", nombre: "Bizum" },
  { valor: "otro", nombre: "Otro" },
];

export default function GestionarPagas() {
  const [tareas, setTareas] = useState<Tarea[]>([]);
  const [pagos, setPagos] = useState<Pago[]>([]);
  const [cargando, setCargando] = useState(true);
  const [cargaInicial, setCargaInicial] = useState(true);
  const [error, setError] = useState("");
  const [mensaje, setMensaje] = useState("");
  const [metodo, setMetodo] = useState<MetodoPago>("efectivo");
  const [tareasSeleccionadas, setTareasSeleccionadas] = useState<string[]>([]);
  const [procesando, setProcesando] = useState(false);
  const procesandoRef = useRef(false);

  const cargarDatos = useCallback(async () => {
    setCargando(true);
    try {
      const resultado = await obtenerMisTareas();
      if (!resultado.tieneFamilia || !resultado.esAdministrador) {
        throw new Error("Solo un administrador puede gestionar pagas.");
      }
      const familyId = resultado.tareas[0]?.familyId;
      const pagosFamilia = familyId ? await obtenerPagos(familyId) : [];
      setTareas(resultado.tareas);
      setPagos(pagosFamilia);
      setError("");
      const pagados = new Set(pagosFamilia.map((p) => p.taskId));
      const disponibles = new Set(
        resultado.tareas
          .filter(
            (t) =>
              t.estado === "approved" &&
              t.recompensaCentimos > 0 &&
              !pagados.has(t.id),
          )
          .map((t) => t.id),
      );
      setTareasSeleccionadas((prev) =>
        prev.filter((id) => disponibles.has(id)),
      );
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "No se pudieron cargar las pagas.",
      );
    } finally {
      setCargando(false);
      setCargaInicial(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void cargarDatos();
    }, [cargarDatos]),
  );

  const pagosIds = new Set(pagos.map((p) => p.taskId));
  const aprobadas = tareas.filter((t) => t.estado === "approved");
  const pendientes = aprobadas.filter(
    (t) => !pagosIds.has(t.id) && t.recompensaCentimos > 0,
  );
  const totalGanado = aprobadas.reduce(
    (sum, t) => sum + t.recompensaCentimos,
    0,
  );
  const totalPagado = pagos.reduce((sum, p) => sum + p.amountCentimos, 0);
  const seleccionadas = pendientes.filter((t) =>
    tareasSeleccionadas.includes(t.id),
  );
  const totalSeleccionado = seleccionadas.reduce(
    (sum, t) => sum + t.recompensaCentimos,
    0,
  );

  const seleccionarTarea = (tarea: Tarea) => {
    if (procesandoRef.current || cargando) return;
    if (tareasSeleccionadas.includes(tarea.id)) {
      setTareasSeleccionadas((prev) => prev.filter((id) => id !== tarea.id));
      setError("");
      return;
    }
    if (
      seleccionadas.length &&
      seleccionadas[0].assignedTo !== tarea.assignedTo
    ) {
      setError(
        "Para pagar a otro hijo, desmarca primero las tareas seleccionadas.",
      );
      return;
    }
    if (seleccionadas.length >= 5) {
      setError("Puedes seleccionar hasta 5 tareas por pago.");
      return;
    }
    setError("");
    setMensaje("");
    setTareasSeleccionadas((prev) => [...prev, tarea.id]);
  };

  const confirmarPago = async () => {
    if (procesandoRef.current || cargando || seleccionadas.length === 0) return;
    const ids = seleccionadas.map((t) => t.id);
    procesandoRef.current = true;
    setProcesando(true);
    setError("");
    setMensaje("");
    try {
      await registrarPagosMultiples(ids, metodo);
      setTareasSeleccionadas([]);
      await cargarDatos();
      setMensaje(
        `Pago de ${formatearDinero(totalSeleccionado)} registrado para ${ids.length} tarea(s).`,
      );
    } catch (e) {
      const errorPago =
        e instanceof Error ? e.message : "No se pudieron registrar los pagos.";
      await cargarDatos();
      setError(errorPago);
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
        <Text style={styles.etiqueta}>Pendiente de entregar</Text>
        <Text style={styles.importeGrande}>
          {formatearDinero(Math.max(0, totalGanado - totalPagado))}
        </Text>
      </View>
      <View style={styles.fila}>
        <Text>Ganado: {formatearDinero(totalGanado)}</Text>
        <Text>Pagado: {formatearDinero(totalPagado)}</Text>
      </View>
      <TouchableOpacity
        style={styles.botonActualizar}
        onPress={() => void cargarDatos()}
        disabled={cargando || procesando}
      >
        <Text style={styles.textoActualizar}>
          {cargando ? "Actualizando..." : "🔄 Actualizar"}
        </Text>
      </TouchableOpacity>
      {!!mensaje && <Text style={styles.exito}>{mensaje}</Text>}
      {!!error && <Text style={styles.error}>{error}</Text>}
      <Text style={styles.seccion}>TAREAS POR PAGAR</Text>
      <Text style={styles.ayuda}>
        Selecciona hasta 5 tareas del mismo hijo para pagarlas juntas.
      </Text>
      {pendientes.length === 0 && (
        <Text style={styles.vacio}>
          No hay tareas aprobadas pendientes de pago.
        </Text>
      )}
      {pendientes.map((tarea) => {
        const seleccionada = tareasSeleccionadas.includes(tarea.id);
        return (
          <TouchableOpacity
            key={tarea.id}
            disabled={procesando || cargando}
            onPress={() => seleccionarTarea(tarea)}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: seleccionada }}
            style={[styles.tarjeta, seleccionada && styles.tarjetaSeleccionada]}
          >
            <View style={styles.filaTarea}>
              <Text style={styles.check}>{seleccionada ? "☑️" : "⬜"}</Text>
              <View style={{ flex: 1 }}>
                <Text style={styles.nombre}>{tarea.titulo}</Text>
                <Text style={styles.secundario}>
                  {tarea.avatarAsignado} {tarea.nombreAsignado}
                </Text>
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
            Para: {seleccionadas[0].nombreAsignado}
          </Text>
          <Text style={styles.secundario}>
            {seleccionadas.length} tarea(s) seleccionada(s)
          </Text>
          <Text style={styles.totalSeleccionado}>
            {formatearDinero(totalSeleccionado)}
          </Text>
          <Text style={styles.secundario}>
            Confirma únicamente cuando hayas entregado esta cantidad al hijo.
          </Text>
          <Text style={styles.etiqueta}>Método de pago</Text>
          <View style={styles.metodos}>
            {METODOS.map((opcion) => (
              <TouchableOpacity
                key={opcion.valor}
                disabled={procesando || cargando}
                style={[
                  styles.metodo,
                  metodo === opcion.valor && styles.metodoActivo,
                ]}
                onPress={() => setMetodo(opcion.valor)}
              >
                <Text style={styles.textoMetodo}>{opcion.nombre}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <TouchableOpacity
            style={styles.boton}
            disabled={procesando || cargando}
            onPress={() => void confirmarPago()}
          >
            {procesando ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.textoBoton}>
                Confirmar pago de {seleccionadas.length} tarea(s)
              </Text>
            )}
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.cancelar}
            disabled={procesando}
            onPress={() => setTareasSeleccionadas([])}
          >
            <Text>Cancelar selección</Text>
          </TouchableOpacity>
        </View>
      )}
      <TouchableOpacity
        style={styles.cancelar}
        onPress={() => router.back()}
        disabled={procesando}
      >
        <Text style={styles.volver}>Volver</Text>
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
  },
  contenido: { padding: 20, paddingBottom: 50 },
  titulo: {
    fontSize: 25,
    fontWeight: "bold",
    textAlign: "center",
    color: "#2E7D32",
    marginBottom: 24,
  },
  resumen: {
    backgroundColor: "#E8F5E9",
    padding: 24,
    borderRadius: 16,
    alignItems: "center",
    marginBottom: 18,
  },
  etiqueta: { fontSize: 15, color: "#555", marginBottom: 8 },
  importeGrande: { fontSize: 36, fontWeight: "bold", color: "#2E7D32" },
  fila: {
    flexDirection: "row",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: 12,
    marginBottom: 14,
  },
  botonActualizar: {
    padding: 13,
    borderWidth: 1,
    borderColor: "#5EC287",
    borderRadius: 10,
    alignItems: "center",
    marginBottom: 14,
  },
  textoActualizar: { color: "#2E7D32", fontWeight: "bold" },
  seccion: {
    fontSize: 18,
    fontWeight: "bold",
    marginTop: 16,
    marginBottom: 8,
    color: "#333",
  },
  ayuda: { fontSize: 13, color: "#777", marginBottom: 16 },
  tarjeta: {
    borderRadius: 12,
    padding: 16,
    backgroundColor: "#F3F8F4",
    borderWidth: 2,
    borderColor: "transparent",
    marginBottom: 12,
  },
  tarjetaSeleccionada: { borderColor: "#5EC287", backgroundColor: "#E8F5E9" },
  filaTarea: { flexDirection: "row", alignItems: "center", gap: 12 },
  check: { fontSize: 24 },
  nombre: { fontSize: 17, fontWeight: "bold", color: "#333", marginBottom: 6 },
  secundario: { fontSize: 14, color: "#666", marginBottom: 10 },
  cantidad: { fontSize: 17, fontWeight: "bold", color: "#2E7D32" },
  boton: {
    backgroundColor: "#5EC287",
    padding: 14,
    borderRadius: 10,
    alignItems: "center",
    marginTop: 8,
  },
  textoBoton: { color: "#fff", fontWeight: "bold", fontSize: 15 },
  confirmacion: {
    padding: 18,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#5EC287",
    marginTop: 20,
  },
  totalSeleccionado: {
    fontSize: 32,
    fontWeight: "bold",
    color: "#2E7D32",
    textAlign: "center",
    marginVertical: 16,
  },
  metodos: { flexDirection: "row", gap: 8, marginBottom: 12 },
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
  textoMetodo: { fontSize: 13, fontWeight: "600" },
  cancelar: { padding: 16, alignItems: "center" },
  volver: { color: "#2E7D32", fontSize: 16 },
  error: { color: "#C0392B", marginVertical: 12, textAlign: "center" },
  exito: { color: "#2E7D32", marginVertical: 12, textAlign: "center" },
  vacio: { textAlign: "center", color: "#777", paddingVertical: 20 },
});
