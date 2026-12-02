import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import {
    ActivityIndicator,
    FlatList,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from "react-native";

import {
    formatearDinero,
    obtenerResumenPaga,
    type ResumenPaga,
} from "@/services/walletService";

import type { Tarea } from "@/services/taskService";
import BarraNavegacion from "@/components/BarraNavegacion";

export default function MiPaga() {
  const [resumen, setResumen] = useState<ResumenPaga | null>(null);

  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");

  const cargarPaga = useCallback(async () => {
    setCargando(true);
    setError("");

    try {
      const datos = await obtenerResumenPaga();
      setResumen(datos);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo cargar tu paga.");
    } finally {
      setCargando(false);
    }
  }, []);

  // Actualizar al entrar o volver al monedero
  useFocusEffect(
    useCallback(() => {
      cargarPaga();
    }, [cargarPaga]),
  );

  const renderRecompensa = ({ item }: { item: Tarea }) => (
    <View style={styles.recompensa}>
      <View style={styles.icono}>
        <Text style={styles.iconoTexto}>✓</Text>
      </View>

      <View style={styles.infoRecompensa}>
        <Text style={styles.nombreTarea}>{item.titulo}</Text>

        <Text style={styles.estadoRecompensa}>Tarea aprobada</Text>
      </View>

      <Text style={styles.importe}>
        +{formatearDinero(item.recompensaCentimos)}
      </Text>
    </View>
  );

  if (cargando && resumen === null && !error) {
    return (
      <View style={styles.centrado}>
        <ActivityIndicator size="large" color="#5EC287" />
        <Text>Cargando monedero...</Text>
      </View>
    );
  }

  if (error && resumen === null) {
    return (
      <View style={styles.centrado}>
        <Text style={styles.error}>{error}</Text>

        <TouchableOpacity style={styles.boton} onPress={cargarPaga}>
          <Text style={styles.textoBoton}>Reintentar</Text>
        </TouchableOpacity>

        <TouchableOpacity onPress={() => router.back()}>
          <Text style={styles.volver}>Volver</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <FlatList
        data={resumen?.recompensas ?? []}
        keyExtractor={(item) => item.id}
        renderItem={renderRecompensa}
        contentContainerStyle={styles.contenido}
        refreshing={cargando}
        onRefresh={cargarPaga}
        ListHeaderComponent={
          <View>
            <Text style={styles.titulo}>MI PAGA</Text>

            <View style={styles.tarjetaPrincipal}>
              <Text style={styles.etiqueta}>Pendiente de cobrar</Text>

              <Text style={styles.total}>
                {formatearDinero(resumen?.pendienteCentimos ?? 0)}
              </Text>

              <View style={styles.estadisticas}>
                <View style={styles.tarjetaEstadistica}>
                  <Text style={styles.textoEstadistica}>Total ganado</Text>
                  <Text style={styles.numero}>
                    {formatearDinero(resumen?.totalGanadoCentimos ?? 0)}
                  </Text>
                </View>

                <View style={styles.tarjetaEstadistica}>
                  <Text style={styles.textoEstadistica}>Total pagado</Text>
                  <Text style={styles.numero}>
                    {formatearDinero(resumen?.totalPagadoCentimos ?? 0)}
                  </Text>
                </View>
              </View>

              <Text style={styles.aclaracion}>
                Dinero ganado con tareas aprobadas
              </Text>
            </View>

            <View style={styles.estadisticas}>
              <View style={styles.tarjetaEstadistica}>
                <Text style={styles.numero}>
                  {resumen?.tareasAprobadas ?? 0}
                </Text>
                <Text style={styles.textoEstadistica}>Tareas aprobadas</Text>
              </View>

              <View style={styles.tarjetaEstadistica}>
                <Text style={styles.numero}>
                  {resumen?.tareasEnRevision ?? 0}
                </Text>
                <Text style={styles.textoEstadistica}>En revisión</Text>
              </View>
            </View>

            <TouchableOpacity
              style={styles.botonActualizar}
              disabled={cargando}
              onPress={cargarPaga}
            >
              {cargando ? (
                <ActivityIndicator color="#2E7D32" />
              ) : (
                <Text style={styles.textoActualizar}>
                  🔄 Actualizar mi paga
                </Text>
              )}
            </TouchableOpacity>

            {!!error && <Text style={styles.error}>{error}</Text>}

            <Text style={styles.seccion}>PAGOS RECIBIDOS</Text>

            {resumen?.pagos.length === 0 ? (
              <Text style={styles.vacio}>
                Todavía no tienes pagos registrados.
              </Text>
            ) : (
              resumen?.pagos.map((pago) => (
                <View key={pago.id} style={styles.recompensa}>
                  <View style={styles.infoRecompensa}>
                    <Text style={styles.nombreTarea}>Pago recibido</Text>

                    <Text style={styles.estadoRecompensa}>
                      {pago.method === "efectivo"
                        ? "Efectivo"
                        : pago.method === "bizum"
                          ? "Bizum"
                          : "Otro método"}
                      {pago.paidAt
                        ? ` · ${pago.paidAt.toLocaleDateString("es-ES")}`
                        : ""}
                    </Text>
                  </View>

                  <Text style={styles.importe}>
                    {formatearDinero(pago.amountCentimos)}
                  </Text>
                </View>
              ))
            )}

            <Text style={styles.seccion}>RECOMPENSAS GANADAS</Text>
          </View>
        }
        ListEmptyComponent={
          <Text style={styles.vacio}>
            Todavía no tienes tareas aprobadas. Cuando tus padres aprueben una
            tarea, aparecerá aquí su recompensa.
          </Text>
        }
        ListFooterComponent={
          <Text style={styles.nota}>
            Los pagos realizados por tus padres se registrarán en una próxima
            funcionalidad.
          </Text>
        }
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
    gap: 15,
    padding: 24,
  },
  contenido: {
    padding: 20,
    paddingBottom: 45,
    flexGrow: 1,
  },
  titulo: {
    fontSize: 26,
    fontWeight: "bold",
    color: "#2E7D32",
    textAlign: "center",
    marginBottom: 25,
  },
  tarjetaPrincipal: {
    backgroundColor: "#E8F5E9",
    borderRadius: 18,
    padding: 25,
    alignItems: "center",
  },
  etiqueta: {
    color: "#555",
    fontSize: 15,
    textAlign: "center",
  },
  total: {
    fontSize: 40,
    fontWeight: "bold",
    color: "#2E7D32",
    marginVertical: 10,
  },
  aclaracion: {
    fontSize: 12,
    color: "#666",
    textAlign: "center",
  },
  estadisticas: {
    flexDirection: "row",
    gap: 12,
    marginTop: 20,
  },
  tarjetaEstadistica: {
    flex: 1,
    backgroundColor: "#F3F8F4",
    padding: 18,
    borderRadius: 14,
    alignItems: "center",
  },
  numero: {
    fontSize: 26,
    fontWeight: "bold",
    color: "#2E7D32",
  },
  textoEstadistica: {
    color: "#666",
    fontSize: 13,
    textAlign: "center",
    marginTop: 6,
  },
  botonActualizar: {
    backgroundColor: "#E8F5E9",
    borderWidth: 1,
    borderColor: "#5EC287",
    borderRadius: 10,
    padding: 14,
    alignItems: "center",
    marginTop: 22,
  },
  textoActualizar: {
    color: "#2E7D32",
    fontSize: 15,
    fontWeight: "bold",
  },
  seccion: {
    fontSize: 17,
    fontWeight: "bold",
    color: "#333",
    marginTop: 30,
    marginBottom: 14,
  },
  recompensa: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 15,
    borderBottomWidth: 1,
    borderBottomColor: "#E8EEE9",
    gap: 12,
  },
  icono: {
    backgroundColor: "#E8F5E9",
    width: 42,
    height: 42,
    borderRadius: 21,
    justifyContent: "center",
    alignItems: "center",
  },
  iconoTexto: {
    color: "#2E7D32",
    fontSize: 22,
    fontWeight: "bold",
  },
  infoRecompensa: {
    flex: 1,
  },
  nombreTarea: {
    fontSize: 15,
    fontWeight: "600",
    color: "#333",
  },
  estadoRecompensa: {
    color: "#777",
    fontSize: 12,
    marginTop: 4,
  },
  importe: {
    fontSize: 16,
    fontWeight: "bold",
    color: "#2E7D32",
  },
  boton: {
    backgroundColor: "#5EC287",
    borderRadius: 10,
    padding: 15,
  },
  textoBoton: {
    color: "#FFFFFF",
    fontWeight: "bold",
  },
  volver: {
    color: "#2E7D32",
    fontSize: 16,
  },
  vacio: {
    color: "#777",
    fontSize: 15,
    textAlign: "center",
    marginTop: 20,
    lineHeight: 23,
  },
  nota: {
    color: "#888",
    fontSize: 12,
    textAlign: "center",
    marginTop: 28,
  },
  error: {
    color: "#C0392B",
    textAlign: "center",
    paddingVertical: 12,
  },
});
