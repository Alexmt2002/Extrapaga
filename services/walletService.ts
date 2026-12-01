
import {
  obtenerMisTareas,
  type Tarea,
} from "./taskService";

export type ResumenPaga = {
  totalGanadoCentimos: number;
  tareasAprobadas: number;
  tareasEnRevision: number;
  recompensas: Tarea[];
};

export const obtenerResumenPaga =
  async (): Promise<ResumenPaga> => {

    // Aprovechamos las tareas que ya consultamos
    // desde taskService.ts
    const resultado = await obtenerMisTareas();

    if (!resultado.tieneFamilia) {
      throw new Error(
        "Debes pertenecer a una familia para ver tu paga."
      );
    }

    if (resultado.esAdministrador) {
      throw new Error(
        "El monedero personal es para los hijos."
      );
    }

    const tareas = resultado.tareas;

    // Solo las tareas aprobadas generan dinero
    const recompensas = tareas.filter(
      (tarea) => tarea.estado === "approved"
    );

    // Calcular total en céntimos
    const totalGanadoCentimos = recompensas.reduce(
      (total, tarea) =>
        total + tarea.recompensaCentimos,
      0
    );

    // Contar tareas pendientes de revisión
    const tareasEnRevision = tareas.filter(
      (tarea) => tarea.estado === "review"
    ).length;

    return {
      totalGanadoCentimos,
      tareasAprobadas: recompensas.length,
      tareasEnRevision,
      recompensas,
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
