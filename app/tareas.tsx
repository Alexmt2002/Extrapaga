import { Ionicons } from "@expo/vector-icons";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";

import BarraNavegacion from "@/components/BarraNavegacion";
import {
  cambiarEstadoTarea,
  obtenerMisTareas,
  type AccionTarea,
  type ResultadoTareas,
  type Tarea,
} from "@/services/taskService";
import { colores } from "@/constants/colores";

type Filtro = "todas" | "pending" | "review" | "approved" | "rejected";

const FILTROS: { valor: Filtro; titulo: string }[] = [
  { valor: "todas", titulo: "Todas" },
  { valor: "pending", titulo: "Pendientes" },
  { valor: "review", titulo: "En revisión" },
  { valor: "approved", titulo: "Aprobadas" },
  { valor: "rejected", titulo: "Rechazadas" },
];

const ESTADOS: Record<
  Tarea["estado"],
  { titulo: string; fondo: string; texto: string }
> = {
  pending: { titulo: "Pendiente", fondo: "#FFF3DD", texto: "#996319" },
  review: { titulo: "En revisión", fondo: "#E7F0FE", texto: "#3565A3" },
  approved: { titulo: "Aprobada", fondo: "#E4F6EA", texto: "#217A4F" },
  rejected: { titulo: "Rechazada", fondo: "#FCE8E8", texto: "#B8454B" },
};

const dinero = (centimos: number) =>
  (centimos / 100).toLocaleString("es-ES", {
    style: "currency",
    currency: "EUR",
  });

export default function Tareas() {
  const [datos, setDatos] = useState<ResultadoTareas | null>(null);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState("");
  const [mensaje, setMensaje] = useState("");
  const [filtro, setFiltro] = useState<Filtro>("todas");
  const [procesandoId, setProcesandoId] = useState<string | null>(null);
  const procesandoRef = useRef(false);
  const cargandoRef = useRef(false);

  const cargarTareas = useCallback(async () => {
    if (cargandoRef.current) return;
    cargandoRef.current = true;
    setCargando(true);
    try {
      const resultado = await obtenerMisTareas();
      setDatos(resultado);
      setError("");
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "No se pudieron cargar las tareas.",
      );
    } finally {
      cargandoRef.current = false;
      setCargando(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void cargarTareas();
    }, [cargarTareas]),
  );

  const gestionarTarea = async (id: string, accion: AccionTarea) => {
    if (procesandoRef.current) return;
    procesandoRef.current = true;
    setProcesandoId(id);
    setMensaje("");
    setError("");
    try {
      // Mantener la operación ya probada en taskService: no crear
      // transacciones adicionales ni escribir varias veces la tarea.
      await cambiarEstadoTarea(id, accion);
      setMensaje(
        accion === "terminar"
          ? "La tarea se ha enviado a revisión."
          : accion === "aprobar"
            ? "La tarea se ha aprobado correctamente."
            : "La tarea se ha rechazado.",
      );
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "No se pudo actualizar la tarea.",
      );
    } finally {
      procesandoRef.current = false;
      setProcesandoId(null);
      // Leer el estado real tanto después de un éxito como de un error.
      await cargarTareas();
    }
  };

  const tareas = datos?.tareas ?? [];
  const tareasFiltradas = useMemo(
    () => tareas.filter((t) => filtro === "todas" || t.estado === filtro),
    [tareas, filtro],
  );
  const pendientes = tareas.filter((t) => t.estado === "pending").length;
  const revision = tareas.filter((t) => t.estado === "review").length;
  const aprobadas = tareas.filter((t) => t.estado === "approved").length;
  const esAdministrador = datos?.esAdministrador ?? false;

  const renderTarea = ({ item }: { item: Tarea }) => {
    const estado = ESTADOS[item.estado];
    const trabajando = procesandoId === item.id;
    return (
      <View style={styles.tarjeta}>
        <View style={styles.tarjetaSuperior}>
          <View style={styles.tareaTituloContenedor}>
            <Text style={styles.tareaTitulo}>{item.titulo}</Text>
            <Text style={styles.importe}>
              {dinero(item.recompensaCentimos)}
            </Text>
          </View>
        </View>

        {!!item.descripcion && (
          <Text style={styles.descripcion}>{item.descripcion}</Text>
        )}

        <View style={styles.filaMeta}>
          <View
            style={[styles.estadoPildora, { backgroundColor: estado.fondo }]}
          >
            <Text style={[styles.estadoTexto, { color: estado.texto }]}>
              {estado.titulo}
            </Text>
          </View>
          {!!item.createdAt && (
            <Text style={styles.fecha}>
              {item.createdAt.toLocaleDateString("es-ES")}
            </Text>
          )}
        </View>

        {esAdministrador && (
          <View style={styles.asignadoFila}>
            <Text style={styles.avatar}>{item.avatarAsignado || "👤"}</Text>
            <Text style={styles.asignadoTexto}>
              Asignada a{" "}
              <Text style={styles.asignadoNombre}>
                {item.nombreAsignado || "Perfil pendiente"}
              </Text>
            </Text>
          </View>
        )}

        {!esAdministrador &&
          (item.estado === "pending" || item.estado === "rejected") && (
            <Pressable
              style={[
                styles.botonAccion,
                styles.botonVerde,
                procesandoId !== null && styles.desactivado,
              ]}
              onPress={() => void gestionarTarea(item.id, "terminar")}
              disabled={procesandoId !== null}
              accessibilityRole="button"
              accessibilityLabel={`Marcar como terminada: ${item.titulo}`}
            >
              {trabajando ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <>
                  <Ionicons
                    name="checkmark-circle-outline"
                    size={19}
                    color="#fff"
                  />
                  <Text style={styles.botonAccionTexto}>He terminado</Text>
                </>
              )}
            </Pressable>
          )}

        {esAdministrador && item.estado === "review" && (
          <View style={styles.botonesRevision}>
            <Pressable
              style={[
                styles.botonAccion,
                styles.botonVerde,
                styles.botonMedio,
                procesandoId !== null && styles.desactivado,
              ]}
              onPress={() => void gestionarTarea(item.id, "aprobar")}
              disabled={procesandoId !== null}
              accessibilityRole="button"
            >
              {trabajando ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <>
                  <Ionicons name="checkmark" size={18} color="#fff" />
                  <Text style={styles.botonAccionTexto}>Aprobar</Text>
                </>
              )}
            </Pressable>
            <Pressable
              style={[
                styles.botonAccion,
                styles.botonRojo,
                styles.botonMedio,
                procesandoId !== null && styles.desactivado,
              ]}
              onPress={() => void gestionarTarea(item.id, "rechazar")}
              disabled={procesandoId !== null}
              accessibilityRole="button"
            >
              <Ionicons name="close" size={18} color="#fff" />
              <Text style={styles.botonAccionTexto}>Rechazar</Text>
            </Pressable>
          </View>
        )}
        {!esAdministrador && item.estado === "review" && (
          <Text style={styles.nota}>
            Esperando la revisión de tu padre o tutor.
          </Text>
        )}
        {!esAdministrador && item.estado === "approved" && (
          <Text style={styles.notaExito}>
            ¡Buen trabajo! Has ganado esta recompensa.
          </Text>
        )}
      </View>
    );
  };

  if (cargando && datos === null) {
    return (
      <View style={styles.pantalla}>
        <View style={styles.centro}>
          <ActivityIndicator size="large" color={colores.primario} />
          <Text style={styles.subtitulo}>Cargando tareas...</Text>
        </View>
        <BarraNavegacion />
      </View>
    );
  }

  return (
    <View style={styles.pantalla}>
      <FlatList
        data={tareasFiltradas}
        renderItem={renderTarea}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.lista}
        refreshing={cargando}
        onRefresh={() => void cargarTareas()}
        ListHeaderComponent={
          <View style={styles.cabecera}>
            <View style={styles.cabeceraFila}>
              <View style={styles.flex}>
                <Text style={styles.marca}>EXTRAPAGA</Text>
                <Text style={styles.titulo}>
                  {esAdministrador ? "Tareas familiares" : "Mis tareas"}
                </Text>
                <Text style={styles.subtitulo}>
                  {esAdministrador
                    ? "Organiza y revisa las tareas de tu familia"
                    : "Sigue tus tareas y consigue recompensas"}
                </Text>
              </View>
              <View style={styles.iconoCabecera}>
                <Ionicons
                  name="clipboard-outline"
                  size={25}
                  color={colores.primario}
                />
              </View>
            </View>

            {datos?.tieneFamilia && (
              <>
                <View style={styles.estadisticas}>
                  <View style={styles.estadistica}>
                    <Text style={styles.estadisticaNumero}>{pendientes}</Text>
                    <Text style={styles.estadisticaEtiqueta}>Pendientes</Text>
                  </View>
                  <View style={styles.estadistica}>
                    <Text style={styles.estadisticaNumero}>{revision}</Text>
                    <Text style={styles.estadisticaEtiqueta}>En revisión</Text>
                  </View>
                  <View style={styles.estadistica}>
                    <Text style={styles.estadisticaNumero}>{aprobadas}</Text>
                    <Text style={styles.estadisticaEtiqueta}>Aprobadas</Text>
                  </View>
                </View>

                <View style={styles.accesos}>
                  {esAdministrador ? (
                    <>
                      <Pressable
                        style={styles.accesoPrincipal}
                        onPress={() => router.push("/creartareas")}
                      >
                        <Ionicons
                          name="add-circle-outline"
                          size={20}
                          color="#fff"
                        />
                        <Text style={styles.accesoPrincipalTexto}>
                          Crear tarea
                        </Text>
                      </Pressable>
                      <Pressable
                        style={styles.accesoSecundario}
                        onPress={() => router.push("/gestionarPagas")}
                      >
                        <Ionicons
                          name="wallet-outline"
                          size={20}
                          color={colores.primario}
                        />
                        <Text style={styles.accesoSecundarioTexto}>Pagas</Text>
                      </Pressable>
                    </>
                  ) : (
                    <Pressable
                      style={styles.accesoPrincipal}
                      onPress={() => router.push("/miPaga")}
                    >
                      <Ionicons name="wallet-outline" size={20} color="#fff" />
                      <Text style={styles.accesoPrincipalTexto}>
                        Ver mi paga
                      </Text>
                    </Pressable>
                  )}
                </View>

                <View style={styles.filtrosHeader}>
                  <Text style={styles.seccion}>Lista de tareas</Text>
                  <Pressable
                    onPress={() => void cargarTareas()}
                    disabled={cargando || procesandoId !== null}
                    style={styles.actualizar}
                  >
                    {cargando ? (
                      <ActivityIndicator
                        size="small"
                        color={colores.primario}
                      />
                    ) : (
                      <Ionicons
                        name="refresh-outline"
                        size={17}
                        color={colores.primario}
                      />
                    )}
                    <Text style={styles.actualizarTexto}>Actualizar</Text>
                  </Pressable>
                </View>
                <View style={styles.filtros}>
                  {FILTROS.map((f) => (
                    <Pressable
                      key={f.valor}
                      style={[
                        styles.filtro,
                        filtro === f.valor && styles.filtroActivo,
                      ]}
                      onPress={() => setFiltro(f.valor)}
                    >
                      <Text
                        style={[
                          styles.filtroTexto,
                          filtro === f.valor && styles.filtroTextoActivo,
                        ]}
                      >
                        {f.titulo}
                      </Text>
                    </Pressable>
                  ))}
                </View>
                <Text style={styles.contador}>
                  {tareasFiltradas.length}{" "}
                  {tareasFiltradas.length === 1 ? "tarea" : "tareas"}
                </Text>
              </>
            )}
            {!!mensaje && (
              <View style={styles.alertaExito}>
                <Text style={styles.alertaExitoTexto}>{mensaje}</Text>
              </View>
            )}
            {!!error && (
              <View style={styles.alertaError}>
                <Text style={styles.alertaErrorTexto}>{error}</Text>
                <Pressable onPress={() => void cargarTareas()}>
                  <Text style={styles.reintentar}>Reintentar</Text>
                </Pressable>
              </View>
            )}
            {datos && !datos.tieneFamilia && (
              <View style={styles.sinFamilia}>
                <Ionicons
                  name="people-outline"
                  size={28}
                  color={colores.primario}
                />
                <Text style={styles.vacioTitulo}>
                  Todavía no perteneces a una familia
                </Text>
                <Text style={styles.vacioTexto}>
                  Únete a una familia para ver tus tareas.
                </Text>
                <Pressable
                  style={styles.accesoPrincipal}
                  onPress={() => router.push("/configurarFamilia")}
                >
                  <Text style={styles.accesoPrincipalTexto}>
                    Configurar familia
                  </Text>
                </Pressable>
              </View>
            )}
          </View>
        }
        ListEmptyComponent={
          datos?.tieneFamilia ? (
            <View style={styles.vacio}>
              <Ionicons
                name="file-tray-outline"
                size={35}
                color={colores.secundario}
              />
              <Text style={styles.vacioTitulo}>
                No hay tareas en este apartado
              </Text>
              <Text style={styles.vacioTexto}>
                {filtro !== "todas"
                  ? "Prueba con otro filtro."
                  : esAdministrador
                    ? "Crea una tarea para empezar."
                    : "Cuando te asignen una tarea, aparecerá aquí."}
              </Text>
            </View>
          ) : null
        }
      />
      <BarraNavegacion />
    </View>
  );
}

const styles = StyleSheet.create({
  pantalla: { flex: 1, backgroundColor: colores.fondo },
  flex: { flex: 1 },
  centro: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12 },
  lista: {
    paddingHorizontal: 18,
    paddingTop: 21,
    paddingBottom: 30,
    flexGrow: 1,
  },
  cabecera: { marginBottom: 8 },
  cabeceraFila: { flexDirection: "row", alignItems: "center", gap: 12 },
  marca: {
    color: colores.primario,
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 2,
    marginBottom: 6,
  },
  titulo: { fontSize: 27, fontWeight: "800", color: colores.texto },
  subtitulo: {
    fontSize: 13,
    color: colores.secundario,
    marginTop: 6,
    lineHeight: 19,
  },
  iconoCabecera: {
    width: 52,
    height: 52,
    borderRadius: 16,
    backgroundColor: colores.primarioClaro,
    justifyContent: "center",
    alignItems: "center",
  },
  estadisticas: {
    flexDirection: "row",
    gap: 9,
    marginTop: 22,
    marginBottom: 17,
  },
  estadistica: {
    flex: 1,
    paddingVertical: 15,
    paddingHorizontal: 5,
    borderRadius: 15,
    backgroundColor: colores.superficie,
    alignItems: "center",
    borderWidth: 1,
    borderColor: colores.borde,
  },
  estadisticaNumero: {
    color: colores.primarioOscuro,
    fontSize: 23,
    fontWeight: "800",
  },
  estadisticaEtiqueta: {
    color: colores.secundario,
    fontSize: 11,
    marginTop: 5,
    textAlign: "center",
  },
  accesos: { flexDirection: "row", gap: 10, marginBottom: 25 },
  accesoPrincipal: {
    flex: 1,
    minHeight: 48,
    borderRadius: 13,
    backgroundColor: colores.primario,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 7,
    padding: 10,
  },
  accesoPrincipalTexto: { color: "#FFFFFF", fontSize: 14, fontWeight: "700" },
  accesoSecundario: {
    flex: 1,
    minHeight: 48,
    borderRadius: 13,
    backgroundColor: colores.primarioClaro,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 7,
    padding: 10,
  },
  accesoSecundarioTexto: {
    color: colores.primarioOscuro,
    fontSize: 14,
    fontWeight: "700",
  },
  filtrosHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  seccion: { fontSize: 17, fontWeight: "800", color: colores.texto },
  actualizar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingVertical: 8,
    paddingHorizontal: 9,
  },
  actualizarTexto: { color: colores.primario, fontWeight: "700", fontSize: 13 },
  filtros: { flexDirection: "row", flexWrap: "wrap", gap: 7, marginBottom: 12 },
  filtro: {
    borderWidth: 1,
    borderColor: colores.borde,
    backgroundColor: colores.superficie,
    borderRadius: 99,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  filtroActivo: {
    backgroundColor: colores.primario,
    borderColor: colores.primario,
  },
  filtroTexto: { color: colores.secundario, fontSize: 12, fontWeight: "700" },
  filtroTextoActivo: { color: "#FFFFFF" },
  contador: { color: colores.secundario, fontSize: 12, marginBottom: 13 },
  tarjeta: {
    backgroundColor: colores.superficie,
    padding: 17,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colores.borde,
    marginBottom: 13,
  },
  tarjetaSuperior: { marginBottom: 3 },
  tareaTituloContenedor: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 12,
  },
  tareaTitulo: {
    flex: 1,
    color: colores.texto,
    fontSize: 16,
    fontWeight: "800",
  },
  importe: { color: colores.primarioOscuro, fontSize: 16, fontWeight: "800" },
  descripcion: {
    color: colores.secundario,
    fontSize: 13,
    lineHeight: 20,
    marginTop: 8,
  },
  filaMeta: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 15,
    gap: 10,
  },
  estadoPildora: {
    borderRadius: 100,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  estadoTexto: { fontSize: 12, fontWeight: "700" },
  fecha: { fontSize: 12, color: colores.secundario },
  asignadoFila: {
    flexDirection: "row",
    alignItems: "center",
    borderTopWidth: 1,
    borderTopColor: colores.borde,
    paddingTop: 13,
    marginTop: 14,
    gap: 9,
  },
  avatar: { fontSize: 24 },
  asignadoTexto: { color: colores.secundario, fontSize: 13, flex: 1 },
  asignadoNombre: { fontWeight: "700", color: colores.texto },
  botonAccion: {
    minHeight: 43,
    borderRadius: 11,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 7,
    paddingHorizontal: 12,
    marginTop: 15,
  },
  botonVerde: { backgroundColor: colores.primario },
  botonRojo: { backgroundColor: colores.peligro },
  botonAccionTexto: { color: "#FFFFFF", fontWeight: "700", fontSize: 13 },
  botonesRevision: { flexDirection: "row", gap: 9 },
  botonMedio: { flex: 1 },
  desactivado: { opacity: 0.6 },
  nota: { marginTop: 12, fontSize: 12, color: colores.secundario },
  notaExito: { marginTop: 12, fontSize: 12, color: colores.primario },
  alertaExito: {
    backgroundColor: colores.primarioClaro,
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
  },
  alertaExitoTexto: { color: colores.primarioOscuro, fontSize: 13 },
  alertaError: {
    backgroundColor: "#FCE8E8",
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
  },
  alertaErrorTexto: { color: colores.peligro, fontSize: 13 },
  reintentar: {
    color: colores.peligro,
    fontSize: 13,
    fontWeight: "700",
    marginTop: 6,
  },
  sinFamilia: {
    padding: 20,
    backgroundColor: colores.superficie,
    borderRadius: 16,
    alignItems: "center",
    gap: 12,
    marginTop: 15,
  },
  vacio: { alignItems: "center", padding: 28, gap: 9 },
  vacioTitulo: {
    fontSize: 15,
    color: colores.texto,
    fontWeight: "700",
    textAlign: "center",
  },
  vacioTexto: {
    fontSize: 13,
    color: colores.secundario,
    textAlign: "center",
    lineHeight: 19,
  },
});
