import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { router, usePathname, type Href } from "expo-router";
import { onAuthStateChanged } from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";

import { auth, db } from "@/services/firebase";
import { colores } from "@/constants/colores";

type Destino = {
  titulo: string;
  ruta: Href;
  icono: keyof typeof Ionicons.glyphMap;
  iconoActivo: keyof typeof Ionicons.glyphMap;
};

export default function BarraNavegacion() {
  const pathname = usePathname();
  const [esAdministrador, setEsAdministrador] = useState<boolean | null>(null);

  useEffect(() => {
    let vigente = true;

    const desuscribir = onAuthStateChanged(auth, async (usuario) => {
      if (!usuario) {
        if (vigente) setEsAdministrador(null);
        return;
      }

      try {
        const perfil = await getDoc(doc(db, "users", usuario.uid));
        const familyId = perfil.data()?.familyId;

        if (!familyId) {
          if (vigente) setEsAdministrador(false);
          return;
        }

        const familia = await getDoc(doc(db, "families", familyId));
        const adminIds = familia.data()?.adminIds;

        if (vigente) {
          setEsAdministrador(
            Array.isArray(adminIds) && adminIds.includes(usuario.uid)
          );
        }
      } catch (error) {
        console.error("No se pudo cargar el rol de navegación:", error);
        if (vigente) setEsAdministrador(null);
      }
    });

    return () => {
      vigente = false;
      desuscribir();
    };
  }, []);

  const destinos: Destino[] = [
    {
      titulo: "Tareas",
      ruta: "/tareas",
      icono: "checkbox-outline",
      iconoActivo: "checkbox",
    },
    {
      titulo: esAdministrador ? "Pagas" : "Mi paga",
      ruta: esAdministrador ? "/gestionarPagas" : "/miPaga",
      icono: "wallet-outline",
      iconoActivo: "wallet",
    },
    {
      titulo: "Familia",
      ruta: "/miFamilia",
      icono: "people-outline",
      iconoActivo: "people",
    },
    {
      titulo: "Perfil",
      ruta: "/perfil",
      icono: "person-outline",
      iconoActivo: "person",
    },
  ];

  return (
    <View style={styles.barra}>
      {destinos.map((destino, indice) => {
        const activa = pathname === destino.ruta;
        const deshabilitada = indice === 1 && esAdministrador === null;
        return (
          <Pressable
            key={destino.titulo}
            onPress={() => {
              if (!activa && !deshabilitada) {
                router.navigate(destino.ruta);
              }
            }}
            disabled={deshabilitada}
            accessibilityRole="button"
            accessibilityLabel={`Ir a ${destino.titulo}`}
            accessibilityState={{ selected: activa, disabled: deshabilitada }}
            style={({ pressed }) => [
              styles.elemento,
              activa && styles.elementoActivo,
              pressed && !deshabilitada && styles.presionado,
            ]}
          >
            {deshabilitada ? (
              <ActivityIndicator size="small" color={colores.secundario} />
            ) : (
              <Ionicons
                name={activa ? destino.iconoActivo : destino.icono}
                size={23}
                color={activa ? colores.primario : colores.secundario}
              />
            )}
            <Text style={[styles.titulo, activa && styles.tituloActivo]}>
              {destino.titulo}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  barra: {
    flexDirection: "row",
    backgroundColor: colores.superficie,
    borderTopWidth: 1,
    borderTopColor: colores.borde,
    paddingTop: 8,
    paddingBottom: Platform.OS === "ios" ? 22 : 12,
    paddingHorizontal: 10,
    justifyContent: "space-around",
    alignItems: "center",
  },
  elemento: {
    flex: 1,
    minHeight: 52,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
  },
  elementoActivo: { backgroundColor: colores.primarioClaro },
  presionado: { opacity: 0.65 },
  titulo: { fontSize: 11, fontWeight: "500", color: colores.secundario },
  tituloActivo: { color: colores.primarioOscuro, fontWeight: "700" },
});
