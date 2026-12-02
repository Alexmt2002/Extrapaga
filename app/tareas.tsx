import { router, useFocusEffect } from "expo-router";
import { useCallback, useRef, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  StyleSheet,
  Text,
  TouchableOpacity,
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

export default function Tareas() {
  const [datos, setDatos] = useState<ResultadoTareas | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");

  const cargarTareas = useCallback(async () => {
    setCargando(true);
    setError("");

    try {
      const resultado = await obtenerMisTareas();
      setDatos(resultado);
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "No se pudieron cargar las tareas.",
      );
    } finally {
      setCargando(false);
    }
  }, []);

  const [procesandoId, setProcesandoId] = useState<string | null>(null);

  const [mensajeAccion, setMensajeAccion] = useState("");

  const procesandoRef = useRef(false);

  // Se ejecuta al entrar o volver a esta pantalla
  useFocusEffect(
    useCallback(() => {
      cargarTareas();
    }, [cargarTareas]),
  );

  const gestionarTarea = async (tareaId: string, accion: AccionTarea) => {
    // Evitar ejecuciones simultáneas
    if (procesandoRef.current) {
      console.log("Acción duplicada bloqueada");
      return;
    }

    procesandoRef.current = true;
    setProcesandoId(tareaId);
    setMensajeAccion("");

    try {
      console.log("Cambiando estado:", tareaId, accion);

      await cambiarEstadoTarea(tareaId, accion);

      console.log("Estado actualizado correctamente");

      setMensajeAccion(
        accion === "terminar"
          ? "Tarea enviada a revisión."
          : accion === "aprobar"
            ? "Tarea aprobada correctamente."
            : "Tarea rechazada correctamente.",
      );

      // Recargar tareas después de actualizar
      try {
        const resultado = await obtenerMisTareas();
        setDatos(resultado);
      } catch (error) {
        console.error("Error al recargar tareas:", error);

        setMensajeAccion(
          "El cambio se guardó, pero no se pudo recargar el listado.",
        );
      }
    } catch (error) {
      console.error("Error al cambiar estado:", error);

      setMensajeAccion(
        error instanceof Error
          ? error.message
          : "No se pudo actualizar la tarea.",
      );

      // Recuperar el estado real si la escritura falló
      try {
        const resultado = await obtenerMisTareas();
        setDatos(resultado);
      } catch (recargaError) {
        console.error("No se pudo recuperar el listado:", recargaError);
      }
    } finally {
      procesandoRef.current = false;
      setProcesandoId(null);
    }
  };

  const renderTarea = ({ item }: { item: Tarea }) => {
    const recompensa = (item.recompensaCentimos / 100)
      .toFixed(2)
      .replace(".", ",");

    return (
      <View style={styles.tarjeta}>
        <View style={styles.fila}>
          <Text style={styles.nombreTarea}>{item.titulo}</Text>

          <Text style={styles.recompensa}>{recompensa} €</Text>
        </View>

        {!!item.descripcion && (
          <Text style={styles.descripcion}>{item.descripcion}</Text>
        )}

        {item.fechaLimite && (
          <View style={{ marginTop: 12 }}>
            <Text style={{ color: "#666", fontSize: 14 }}>
              📅 Fecha límite: {item.fechaLimite.toLocaleDateString("es-ES")}
            </Text>

            {item.fechaLimite.getTime() < Date.now() &&
              (item.estado === "pending" || item.estado === "rejected") && (
                <Text
                  style={{
                    color: "#C0392B",
                    fontWeight: "bold",
                    marginTop: 5,
                  }}
                >
                  ⚠️ Fuera de plazo
                </Text>
              )}
          </View>
        )}

        <View style={styles.filaInferior}>
          <Text style={styles.estado}>
            {item.estado === "pending"
              ? "Pendiente"
              : item.estado === "review"
                ? "En revisión"
                : item.estado === "approved"
                  ? "Aprobada"
                  : "Rechazada"}
          </Text>

          {item.createdAt && (
            <Text style={styles.fecha}>
              {item.createdAt.toLocaleDateString("es-ES")}
            </Text>
          )}
        </View>

        {datos?.esAdministrador && (
          <View style={styles.personaAsignada}>
            <Text style={styles.avatarAsignado}>{item.avatarAsignado}</Text>

            <Text style={styles.nombreAsignado}>
              Asignada a: {item.nombreAsignado}
            </Text>
          </View>
        )}

        {/* Botón para el hijo */}
        {!datos?.esAdministrador &&
          (item.estado === "pending" || item.estado === "rejected") && (
            <TouchableOpacity
              style={styles.botonTerminar}
              disabled={procesandoId !== null}
              onPress={() => gestionarTarea(item.id, "terminar")}
            >
              <Text style={styles.textoAccion}>He terminado</Text>
            </TouchableOpacity>
          )}

        {/* Botones para el padre administrador */}
        {datos?.esAdministrador && item.estado === "review" && (
          <View style={styles.botonesRevision}>
            <TouchableOpacity
              style={[styles.botonRevision, styles.botonAprobar]}
              disabled={procesandoId !== null}
              onPress={() => gestionarTarea(item.id, "aprobar")}
            >
              <Text style={styles.textoAccion}>Aprobar</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.botonRevision, styles.botonRechazar]}
              disabled={procesandoId !== null}
              onPress={() => gestionarTarea(item.id, "rechazar")}
            >
              <Text style={styles.textoAccion}>Rechazar</Text>
            </TouchableOpacity>
          </View>
        )}

        {procesandoId === item.id && (
          <ActivityIndicator
            size="small"
            color="#5EC287"
            style={{ marginTop: 12 }}
          />
        )}
      </View>
    );
  };

  if (cargando && datos === null) {
    return (
      <View style={styles.centrado}>
        <ActivityIndicator size="large" color="#5EC287" />
        <Text style={styles.descripcion}>Cargando tareas...</Text>
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.centrado}>
        <Text style={styles.error}>{error}</Text>

        <TouchableOpacity style={styles.boton} onPress={cargarTareas}>
          <Text style={styles.textoBoton}>Reintentar</Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (!datos?.tieneFamilia) {
    return (
      <View style={styles.centrado}>
        <Text style={styles.titulo}>MIS TAREAS</Text>

        <Text style={styles.descripcion}>
          Todavía no perteneces a una familia.
        </Text>

        <TouchableOpacity
          style={styles.boton}
          onPress={() => router.push("/configurarFamilia")}
        >
          <Text style={styles.textoBoton}>Configurar familia</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {mensajeAccion !== "" && (
        <Text style={styles.mensajeAccion}>{mensajeAccion}</Text>
      )}

      <FlatList
        data={datos.tareas}
        keyExtractor={(item) => item.id}
        renderItem={renderTarea}
        contentContainerStyle={styles.lista}
        ListHeaderComponent={
          <View style={styles.encabezado}>
            <Text style={styles.titulo}>
              {datos.esAdministrador ? "TAREAS DE MI FAMILIA" : "MIS TAREAS"}
            </Text>

            <TouchableOpacity
              style={styles.botonActualizar}
              onPress={cargarTareas}
              disabled={cargando}
            >
              {cargando ? (
                <ActivityIndicator size="small" color="#2E7D32" />
              ) : (
                <Text style={styles.textoActualizar}>🔄 Actualizar tareas</Text>
              )}
            </TouchableOpacity>

            <Text style={styles.subtitulo}>{datos.tareas.length} tareas</Text>

            {/* El monedero solo aparece para los hijos */}
            {!datos.esAdministrador && (
              <TouchableOpacity
                style={styles.botonMiPaga}
                onPress={() => router.push("/miPaga")}
              >
                <Text style={styles.textoMiPaga}>💰 Ver mi paga</Text>
              </TouchableOpacity>
            )}

            {datos.esAdministrador && (
              <TouchableOpacity
                style={styles.boton}
                onPress={() => router.push("/creartareas")}
              >
                <Text style={styles.textoBoton}>+ Crear nueva tarea</Text>
                {datos.esAdministrador && (
                  <TouchableOpacity
                    style={styles.boton}
                    onPress={() => router.push("/gestionarPagas")}
                  >
                    <Text style={styles.textoBoton}>💰 Gestionar pagas</Text>
                  </TouchableOpacity>
                )}
              </TouchableOpacity>
            )}
          </View>
        }
        ListEmptyComponent={
          <Text style={styles.vacio}>
            {datos.esAdministrador
              ? "Todavía no hay tareas en tu familia."
              : "Todavía no tienes tareas asignadas."}
          </Text>
        }
        refreshing={cargando}
        onRefresh={cargarTareas}
      />
      <BarraNavegacion />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#FFFFFF",
  },
  centrado: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 25,
    backgroundColor: "#FFFFFF",
  },
  lista: {
    padding: 20,
    paddingBottom: 40,
    flexGrow: 1,
  },
  encabezado: {
    marginBottom: 25,
    alignItems: "center",
  },
  titulo: {
    color: "#2E7D32",
    fontSize: 25,
    fontWeight: "bold",
    textAlign: "center",
    marginBottom: 10,
  },
  subtitulo: {
    color: "#777",
    fontSize: 15,
  },
  tarjeta: {
    backgroundColor: "#F1F8F2",
    borderRadius: 14,
    padding: 18,
    marginBottom: 15,
  },
  fila: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: 12,
  },
  nombreTarea: {
    flex: 1,
    fontSize: 18,
    fontWeight: "bold",
    color: "#2E7D32",
  },
  recompensa: {
    fontSize: 17,
    fontWeight: "bold",
    color: "#2E7D32",
  },
  descripcion: {
    color: "#666",
    fontSize: 15,
    marginTop: 10,
    lineHeight: 22,
  },
  filaInferior: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 16,
  },
  estado: {
    color: "#357A4A",
    fontSize: 14,
    fontWeight: "600",
  },
  fecha: {
    color: "#888",
    fontSize: 13,
  },
  asignado: {
    color: "#777",
    fontSize: 13,
    marginTop: 12,
  },
  boton: {
    backgroundColor: "#5EC287",
    padding: 15,
    borderRadius: 10,
    alignItems: "center",
    marginTop: 15,
    minWidth: 180,
  },
  textoBoton: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "bold",
  },
  vacio: {
    textAlign: "center",
    color: "#777",
    marginTop: 40,
    fontSize: 16,
  },
  error: {
    color: "#C0392B",
    fontSize: 15,
    textAlign: "center",
  },

  personaAsignada: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 15,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: "#DDEBDD",
  },
  avatarAsignado: {
    fontSize: 25,
    marginRight: 10,
  },
  nombreAsignado: {
    fontSize: 14,
    color: "#555",
    fontWeight: "500",
  },

  botonTerminar: {
    backgroundColor: "#5EC287",
    padding: 13,
    borderRadius: 10,
    alignItems: "center",
    marginTop: 15,
  },
  textoAccion: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "bold",
  },
  botonesRevision: {
    flexDirection: "row",
    gap: 10,
    marginTop: 15,
  },
  botonRevision: {
    flex: 1,
    padding: 13,
    borderRadius: 10,
    alignItems: "center",
  },
  botonAprobar: {
    backgroundColor: "#5EC287",
  },
  botonRechazar: {
    backgroundColor: "#C75B5B",
  },
  mensajeAccion: {
    color: "#2E7D32",
    textAlign: "center",
    padding: 12,
    fontSize: 14,
  },

  botonActualizar: {
    backgroundColor: "#E8F5E9",
    borderWidth: 1,
    borderColor: "#5EC287",
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 10,
    alignItems: "center",
    marginTop: 15,
    width: "100%",
    maxWidth: 400,
  },
  textoActualizar: {
    color: "#2E7D32",
    fontSize: 15,
    fontWeight: "bold",
  },

  botonMiPaga: {
    backgroundColor: "#5EC287",
    borderRadius: 12,
    paddingVertical: 15,
    paddingHorizontal: 20,
    alignItems: "center",
    marginTop: 18,
    width: "100%",
    maxWidth: 400,
  },
  textoMiPaga: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "bold",
  },
});
