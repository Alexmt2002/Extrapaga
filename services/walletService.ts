
import {
  obtenerMisTareas,
  type Tarea,
} from "./taskService";

import { auth } from "./firebase";
import {
  obtenerPagos,
  type Pago,
} from "./paymentService";


export type ResumenPaga = {
  totalGanadoCentimos: number;
  totalPagadoCentimos: number;
  pendienteCentimos: number;
  tareasAprobadas: number;
  tareasEnRevision: number;
  recompensas: Tarea[];
  pagos: Pago[];
};


export const obtenerResumenPaga =
  async (): Promise<ResumenPaga> => {

    const resultado = await obtenerMisTareas();

    if (!resultado.tieneFamilia) {
      throw new Error("Todavía no perteneces a una familia.");
    }

    if (resultado.esAdministrador) {
      throw new Error("Este monedero es para los hijos.");
    }

    const user = auth.currentUser;

    if (!user) {
      throw new Error("Debes iniciar sesión.");
    }

    const tareas = resultado.tareas;

    const recompensas = tareas.filter(
      (tarea) => tarea.estado === "approved"
    );

    const totalGanadoCentimos = recompensas.reduce(
      (total, tarea) => total + tarea.recompensaCentimos,
      0
    );

    const familyId = tareas[0]?.familyId;

    const pagos = familyId
      ? await obtenerPagos(familyId, user.uid)
      : [];

    const totalPagadoCentimos = pagos.reduce(
      (total, pago) => total + pago.amountCentimos,
      0
    );

    return {
      totalGanadoCentimos,
      totalPagadoCentimos,
      pendienteCentimos:
        totalGanadoCentimos - totalPagadoCentimos,
      tareasAprobadas: recompensas.length,
      tareasEnRevision: tareas.filter(
        (tarea) => tarea.estado === "review"
      ).length,
      recompensas,
      pagos,
    };
  };


// Convertir céntimos a euros
export const formatearDinero = (
  centimos: number
): string => {
  return (centimos / 100).toLocaleString("es-ES", {
    style: "currency",
    currency: "EUR",
  });
};
