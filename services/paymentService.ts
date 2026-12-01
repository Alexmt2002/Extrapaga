import { getIdToken, reload } from "firebase/auth";

import {
    collection,
    doc,
    getDocsFromServer,
    query,
    runTransaction,
    serverTimestamp,
    where,
    type Timestamp
} from "firebase/firestore";
import { auth, db } from "./firebase";


export type MetodoPago = "efectivo" | "bizum" | "otro";

export type Pago = {
  id: string;
  taskId: string;
  familyId: string;
  childId: string;
  amountCentimos: number;
  paidBy: string;
  method: MetodoPago;
  paidAt?: Date;
};

// Consultar los pagos de una familia.
// Para el hijo, filtrar también por su UID.
export const obtenerPagos = async (
  familyId: string,
  childId?: string,
): Promise<Pago[]> => {
  const user = auth.currentUser;

  if (!user) {
    throw new Error("Debes iniciar sesión.");
  }

  await getIdToken(user, true);

  // Un hijo solo consulta sus pagos.
  // Un administrador puede consultar los de su familia.
  const consulta = childId
    ? query(
        collection(db, "payments"),
        where("familyId", "==", familyId),
        where("childId", "==", childId),
      )
    : query(collection(db, "payments"), where("familyId", "==", familyId));

  const resultado = await getDocsFromServer(consulta);

  return resultado.docs.map((documento) => {
    const datos = documento.data();

    return {
      id: documento.id,
      taskId: datos.taskId,
      familyId: datos.familyId,
      childId: datos.childId,
      amountCentimos: datos.amountCentimos,
      paidBy: datos.paidBy,
      method: datos.method,
      paidAt: (datos.paidAt as Timestamp | undefined)?.toDate(),
    };
  });
};

// Registrar el pago completo de una tarea aprobada.
export const registrarPagoTarea = async (
  tareaId: string,
  metodo: MetodoPago,
) => {
  const user = auth.currentUser;

  if (!user) {
    throw new Error("Debes iniciar sesión.");
  }

  if (!["efectivo", "bizum", "otro"].includes(metodo)) {
    throw new Error("Método de pago no válido.");
  }

  await reload(user);

  if (!user.emailVerified) {
    throw new Error("Debes verificar tu correo.");
  }

  await getIdToken(user, true);

  const usuarioRef = doc(db, "users", user.uid);
  const tareaRef = doc(db, "tasks", tareaId);
  const pagoRef = doc(db, "payments", tareaId);

  await runTransaction(db, async (transaction) => {
    // Todas las lecturas se realizan antes de escribir.
    const usuarioDoc = await transaction.get(usuarioRef);
    const tareaDoc = await transaction.get(tareaRef);
    const pagoDoc = await transaction.get(pagoRef);

    if (!usuarioDoc.exists() || !tareaDoc.exists()) {
      throw new Error("No se ha encontrado la tarea.");
    }

    const usuario = usuarioDoc.data();
    const tarea = tareaDoc.data();

    if (!usuario.familyId || usuario.familyId !== tarea.familyId) {
      throw new Error("La tarea no pertenece a tu familia.");
    }

    if (tarea.estado !== "approved") {
      throw new Error("Solo puedes pagar tareas aprobadas.");
    }

    if (pagoDoc.exists()) {
      throw new Error("Esta tarea ya está pagada.");
    }

    if (
      !Number.isInteger(tarea.recompensaCentimos) ||
      tarea.recompensaCentimos <= 0
    ) {
      throw new Error("La tarea no tiene una recompensa válida.");
    }

    const familiaRef = doc(db, "families", tarea.familyId);
    const familiaDoc = await transaction.get(familiaRef);

    if (!familiaDoc.exists()) {
      throw new Error("No existe la familia.");
    }

    const administradores = familiaDoc.data().adminIds ?? [];

    if (!administradores.includes(user.uid)) {
      throw new Error("Solo un administrador puede registrar pagos.");
    }

    // Un único documento por tarea.
    // No ejecutamos escrituras externas a la transacción.
    transaction.set(pagoRef, {
      taskId: tareaId,
      familyId: tarea.familyId,
      childId: tarea.assignedTo,
      amountCentimos: tarea.recompensaCentimos,
      paidBy: user.uid,
      method: metodo,
      paidAt: serverTimestamp(),
    });
  });
};

export const registrarPagosMultiples = async (
  tareaIds: string[],
  metodo: MetodoPago,
) => {
  const user = auth.currentUser;

  if (!user) {
    throw new Error("Debes iniciar sesión.");
  }

  // Evitar IDs duplicados
  const ids = [...new Set(tareaIds)];

  if (ids.length === 0 || ids.length !== tareaIds.length) {
    throw new Error("Selecciona tareas válidas y sin duplicados.");
  }

  // Límite inicial prudente para las reglas de Firestore
  if (ids.length > 5) {
    throw new Error("Puedes pagar hasta 5 tareas a la vez.");
  }

  if (!["efectivo", "bizum", "otro"].includes(metodo)) {
    throw new Error("Método de pago no válido.");
  }

  await reload(user);

  if (!user.emailVerified) {
    throw new Error("Debes verificar tu correo.");
  }

  await getIdToken(user, true);

  const usuarioRef = doc(db, "users", user.uid);

  const tareaRefs = ids.map((id) => doc(db, "tasks", id));

  const pagoRefs = ids.map((id) => doc(db, "payments", id));

  await runTransaction(db, async (transaction) => {
    // PRIMERO: todas las lecturas
    const usuarioDoc = await transaction.get(usuarioRef);

    const tareasDocs = await Promise.all(
      tareaRefs.map((ref) => transaction.get(ref)),
    );

    const pagosDocs = await Promise.all(
      pagoRefs.map((ref) => transaction.get(ref)),
    );

    if (!usuarioDoc.exists()) {
      throw new Error("No existe tu perfil.");
    }

    const familyId = usuarioDoc.data().familyId;

    if (!familyId) {
      throw new Error("No perteneces a ninguna familia.");
    }

    const familiaDoc = await transaction.get(doc(db, "families", familyId));

    if (!familiaDoc.exists()) {
      throw new Error("La familia no existe.");
    }

    const adminIds = familiaDoc.data().adminIds ?? [];

    if (!adminIds.includes(user.uid)) {
      throw new Error("No tienes permisos de administrador.");
    }

    let hijoId: string | null = null;

    // SEGUNDO: validar todas las tareas
    for (let i = 0; i < tareasDocs.length; i++) {
      const tareaDoc = tareasDocs[i];

      if (!tareaDoc.exists()) {
        throw new Error("Una de las tareas ya no existe.");
      }

      const tarea = tareaDoc.data();

      if (tarea.familyId !== familyId) {
        throw new Error("Hay tareas de otra familia.");
      }

      if (tarea.estado !== "approved") {
        throw new Error("Todas las tareas deben estar aprobadas.");
      }

      if (
        !Number.isInteger(tarea.recompensaCentimos) ||
        tarea.recompensaCentimos <= 0
      ) {
        throw new Error("Una tarea tiene una recompensa inválida.");
      }

      if (pagosDocs[i].exists()) {
        throw new Error("Una de las tareas seleccionadas ya está pagada.");
      }

      // Solo agrupar tareas de un mismo hijo
      if (hijoId === null) {
        hijoId = tarea.assignedTo;
      } else if (hijoId !== tarea.assignedTo) {
        throw new Error("Selecciona tareas de un solo hijo por pago.");
      }
    }

    // TERCERO: escribir todos los pagos
    for (let i = 0; i < tareasDocs.length; i++) {
      const tarea = tareasDocs[i].data()!;

      transaction.set(pagoRefs[i], {
        taskId: ids[i],
        familyId,
        childId: tarea.assignedTo,
        amountCentimos: tarea.recompensaCentimos,
        paidBy: user.uid,
        method: metodo,
        paidAt: serverTimestamp(),
      });
    }
  });
};
