import { bodyFrom, handle, HttpError, requiredText, response, userIdFrom } from "../../shared/http.mjs";

export const handler = async (event) => handle(async () => {
  userIdFrom(event);
  if (event.routeKey !== "POST /projects/{projectId}/brief") throw new HttpError(404, "Ruta de documentos no encontrada.");
  const { project, tasks } = bodyFrom(event);
  const projectId = event.pathParameters?.projectId;
  if (!project || project.projectId !== projectId || !Array.isArray(tasks)) {
    throw new HttpError(400, "El brief necesita el proyecto y su lista de tareas.");
  }
  const title = requiredText(project.title, "El título", 80);
  const objective = requiredText(project.objective, "El objetivo", 400);
  const taskLines = tasks.map((task, index) => {
    const taskTitle = requiredText(task.title, "El título de la tarea", 120);
    const owner = requiredText(task.owner, "El responsable", 80);
    return `${index + 1}. [${task.done ? "x" : " "}] ${taskTitle} — ${owner}`;
  }).join("\n");
  const markdown = `# ${title}\n\n## Objetivo\n${objective}\n\n## Fecha objetivo\n${requiredText(project.deadline, "La fecha objetivo", 10)}\n\n## Plan de trabajo\n${taskLines || "Aún no hay tareas."}\n\n## Supervisión\nPreparado por TeamPilot AI. Las propuestas requieren revisión humana.`;
  return response(200, { markdown });
});
