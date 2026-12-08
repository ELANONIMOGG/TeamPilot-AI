import { randomUUID } from "node:crypto";
import { bodyFrom, handle, HttpError, requiredText, response, userIdFrom } from "../../shared/http.mjs";

function dateAfter(days) {
  const today = new Date();
  return new Date(Date.UTC(today.getFullYear(), today.getMonth(), today.getDate() + days)).toISOString().slice(0, 10);
}

function makeProjectTitle(objective) {
  const clean = objective.trim().replace(/[.!?]+$/, "");
  const title = clean.toLocaleLowerCase("es").startsWith("organizar ")
    ? clean.slice("Organizar ".length)
    : clean;
  const capitalized = title.charAt(0).toUpperCase() + title.slice(1);
  return capitalized.length > 58 ? `${capitalized.slice(0, 55).trimEnd()}…` : capitalized;
}

function createProposal(objective) {
  const normalized = objective.toLocaleLowerCase("es");
  const isEvent = /evento|hackathon|conferencia|taller|feria|encuentro/.test(normalized);
  const hasRegistration = /registro|inscrip|estudiante|asistente|participante/.test(normalized);
  const timing = normalized.match(/(\d+)\s*(d[ií]as?|semanas?|mes(?:es)?)/);
  const amount = timing ? Number(timing[1]) : 3;
  const unit = timing?.[2] ?? "semanas";
  const days = timing ? unit.startsWith("mes") ? amount * 30 : unit.startsWith("sem") ? amount * 7 : amount : 21;
  const plans = isEvent
    ? [
      ["Acordar el alcance, el público y el resultado del evento", "Manager Agent", 1, "high"],
      ["Confirmar el espacio, equipo y necesidades operativas", "Planning Agent", Math.max(2, Math.ceil(days * .2)), "high"],
      ["Definir la agenda y contactar a los ponentes", "Planning Agent", Math.max(3, Math.ceil(days * .35)), "high"],
      [hasRegistration ? "Preparar el formulario y el flujo de registro" : "Preparar la convocatoria y el flujo de asistentes", "Task Agent", Math.max(4, Math.ceil(days * .45)), "high"],
      ["Lanzar la difusión y el plan de comunicación", "Task Agent", Math.max(5, Math.ceil(days * .6)), "medium"],
      ["Asignar voluntarios y responsables por actividad", "Manager Agent", Math.max(6, Math.ceil(days * .7)), "medium"],
      ["Revisar riesgos, checklist y plan del día del evento", "Planning Agent", Math.max(7, Math.ceil(days * .85)), "medium"]
    ]
    : [
      ["Acordar el resultado y los criterios de éxito", "Manager Agent", 1, "high"],
      ["Dividir el objetivo en fases y priorizar el primer hito", "Planning Agent", Math.max(2, Math.ceil(days * .2)), "high"],
      ["Identificar recursos, responsables y dependencias", "Manager Agent", Math.max(3, Math.ceil(days * .35)), "high"],
      ["Preparar el primer entregable revisable", "Task Agent", Math.max(4, Math.ceil(days * .55)), "medium"],
      ["Recoger comentarios del equipo y ajustar el plan", "Planning Agent", Math.max(5, Math.ceil(days * .75)), "medium"],
      ["Revisar el avance y cerrar con próximos pasos", "Task Agent", Math.max(6, days), "low"]
    ];
  return {
    project: {
      projectId: randomUUID(),
      title: makeProjectTitle(objective),
      objective,
      deadline: dateAfter(days),
      duration: timing ? `${amount} ${unit}` : "3 semanas",
      status: "active"
    },
    tasks: plans.map(([title, owner, due, priority]) => ({
      taskId: randomUUID(),
      title,
      owner,
      dueDate: dateAfter(Math.min(due, days)),
      priority,
      done: false
    })),
    agents: [
      { name: "Manager Agent", role: "Aterrizó el objetivo y definió el resultado esperado." },
      { name: "Planning Agent", role: "Ordenó las fases y propuso una secuencia de trabajo." },
      { name: "Task Agent", role: "Convirtió el plan en tareas y entregables revisables." }
    ]
  };
}

export const handler = async (event) => handle(async () => {
  userIdFrom(event);
  if (event.routeKey !== "POST /agents/plan") throw new HttpError(404, "Ruta de agentes no encontrada.");
  const { objective } = bodyFrom(event);
  return response(200, createProposal(requiredText(objective, "El objetivo", 400)));
});
