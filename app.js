import { api } from "./services/api.js";
import {
  authConfigured,
  currentUser,
  demoMode,
  confirmRegistration,
  login,
  logout,
  register
} from "./services/auth.js";

const AGENT_ROLES = [
  { name: "Manager Agent", initial: "M", role: "Alcance & prioridades", detail: "Aterriza el objetivo y define criterios de éxito.", color: "manager" },
  { name: "Planning Agent", initial: "P", role: "Fases & cronograma", detail: "Ordena hitos, dependencias y fechas.", color: "planning" },
  { name: "Task Agent", initial: "T", role: "Tareas & responsables", detail: "Propone trabajo editable para el equipo.", color: "task-agent" },
  { name: "Documentation Agent", initial: "D", role: "Brief & entregables", detail: "Genera documentos desde el contexto vigente.", color: "docs-agent" }
];
const ROUTES = {
  dashboard: "Inicio",
  projects: "Proyectos",
  tasks: "Tareas",
  agents: "Agentes",
  documents: "Documentos",
  activity: "Actividad",
  workspace: "Workspace"
};
const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const state = {
  user: null,
  workspace: null,
  projects: [],
  activeProjectId: null,
  tasks: [],
  activity: [],
  filter: "all",
  route: "dashboard",
  pendingProposal: null,
  currentDocument: "",
  authMode: "login",
  toastTimer: null
};

function messageOf(error) {
  return error instanceof Error ? error.message : "Ocurrió un error inesperado.";
}

function dateAfter(days) {
  const date = new Date();
  return new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate() + days)).toISOString().slice(0, 10);
}

function displayDate(value) {
  if (!value) return "Sin fecha";
  const date = new Date(`${value.slice(0, 10)}T12:00:00`);
  return new Intl.DateTimeFormat("es", { day: "numeric", month: "short" }).format(date);
}

function displayTime(value) {
  const time = new Date(value).getTime();
  if (!Number.isFinite(time)) return "Fecha desconocida";
  const minutes = Math.max(0, Math.floor((Date.now() - time) / 60000));
  if (minutes < 1) return "Ahora";
  if (minutes < 60) return `Hace ${minutes} min`;
  if (minutes < 1440) return `Hace ${Math.floor(minutes / 60)} h`;
  return new Intl.DateTimeFormat("es", { day: "numeric", month: "short" }).format(time);
}

function makeElement(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function selectedProject() {
  return state.projects.find((project) => project.projectId === state.activeProjectId) ?? null;
}

function setAppNotice(message, tone = "warning") {
  const notice = $("#app-notice");
  notice.textContent = message;
  notice.classList.toggle("hidden", !message);
  notice.dataset.tone = tone;
}

function showToast(message) {
  const toast = $("#toast");
  toast.textContent = message;
  toast.classList.remove("hidden");
  window.clearTimeout(state.toastTimer);
  state.toastTimer = window.setTimeout(() => toast.classList.add("hidden"), 3500);
}

function showAuthError(message) {
  $("#auth-error").textContent = message;
  $("#auth-error").classList.remove("hidden");
}

function setAuthNotice(message) {
  const notice = $("#auth-notice");
  notice.textContent = message;
  notice.classList.toggle("hidden", !message);
}

function updateAuthMode() {
  const confirmMode = state.authMode === "confirm";
  const signUpMode = state.authMode === "signup";
  $("#auth-fields").classList.toggle("hidden", demoMode);
  $("#auth-submit").classList.toggle("hidden", demoMode);
  $("#auth-name-field").classList.toggle("hidden", !signUpMode);
  $("#auth-code-field").classList.toggle("hidden", !confirmMode);
  $("#auth-password-field").classList.toggle("hidden", confirmMode);
  $("#auth-password").required = !confirmMode;
  $("#auth-name").required = signUpMode;
  $("#auth-email").readOnly = confirmMode;
  $("#auth-title").textContent = confirmMode
    ? "Confirma tu cuenta"
    : signUpMode ? "Crea tu cuenta" : "Bienvenido a TeamPilot";
  $("#auth-description").textContent = confirmMode
    ? "Escribe el código de confirmación que Cognito envió a tu correo."
    : signUpMode ? "Crea el acceso privado de tu equipo."
      : "Inicia sesión para abrir tu espacio de trabajo.";
  $("#auth-submit").textContent = confirmMode
    ? "Confirmar cuenta" : signUpMode ? "Crear cuenta" : "Iniciar sesión";
  $("#auth-mode-toggle").textContent = signUpMode
    ? "Ya tengo una cuenta" : "Crear una cuenta nueva";
  $("#auth-mode-toggle").classList.toggle("hidden", demoMode || !authConfigured || confirmMode);
  $("#demo-login-button").classList.toggle("hidden", !demoMode);
}

function showAuthScreen(message = "") {
  $("#app-shell").classList.add("hidden");
  $("#auth-screen").classList.remove("hidden");
  $("#auth-form").reset();
  state.authMode = "login";
  updateAuthMode();
  setAuthNotice(message);
  $("#auth-error").classList.add("hidden");
}

function setIdentity(user) {
  state.user = user;
  const name = user.name || "Miguel Zamudio";
  const initial = name.trim().charAt(0).toUpperCase() || "M";
  $$("[data-user-name]").forEach((element) => { element.textContent = name; });
  $$("[data-user-initial]").forEach((element) => { element.textContent = initial; });
  $$("[data-user-email]").forEach((element) => { element.textContent = user.email || ""; });
}

async function enterWorkspace(user) {
  setIdentity(user);
  $("#auth-screen").classList.add("hidden");
  $("#app-shell").classList.remove("hidden");
  setAppNotice("");
  try {
    await refreshWorkspace();
    render();
  } catch (error) {
    setAppNotice(`No se pudo cargar el workspace: ${messageOf(error)}`);
    render();
  }
}

async function refreshWorkspace() {
  const [workspace, projects] = await Promise.all([
    api.workspace.get(),
    api.projects.list()
  ]);
  if (!Array.isArray(projects)) throw new Error("El servicio de proyectos devolvió una respuesta inválida.");
  state.workspace = workspace;
  state.projects = projects.sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""));
  const currentExists = projects.some((project) => project.projectId === state.activeProjectId);
  if (!currentExists) {
    state.activeProjectId =
      projects.find((project) => project.status === "active")?.projectId ??
      projects[0]?.projectId ??
      null;
  }
  await refreshActiveProject();
}

async function refreshActiveProject() {
  const project = selectedProject();
  if (!project) {
    state.tasks = [];
    state.activity = [];
    return;
  }
  const [tasks, activity] = await Promise.all([
    api.tasks.list(project.projectId),
    api.activity.list(project.projectId)
  ]);
  if (!Array.isArray(tasks) || !Array.isArray(activity)) {
    throw new Error("Un servicio devolvió datos de proyecto en un formato inesperado.");
  }
  state.tasks = tasks;
  state.activity = activity;
}

async function recordActivity(agent, text, projectId = selectedProject()?.projectId) {
  if (!projectId) return;
  try {
    const activity = await api.activity.create(projectId, { agent, text });
    if (projectId === state.activeProjectId) state.activity.unshift(activity);
  } catch (error) {
    setAppNotice(`La acción se guardó, pero no se pudo registrar en Actividad: ${messageOf(error)}`);
  }
}

function currentRoute() {
  const route = window.location.hash.replace(/^#\/?/, "").split("/")[0];
  return Object.hasOwn(ROUTES, route) ? route : "dashboard";
}

function navigate(route) {
  if (!Object.hasOwn(ROUTES, route)) return;
  state.route = route;
  if (window.location.hash !== `#/${route}`) {
    window.location.hash = `/${route}`;
    return;
  }
  renderRoute();
}

function openDialog(id) {
  const dialog = document.getElementById(id);
  if (dialog && !dialog.open) dialog.showModal();
}

function closeDialog(id) {
  document.getElementById(id)?.close();
}

function renderWorkspace() {
  const workspaceName = state.workspace?.name || "Equipo de Miguel";
  $("#workspace-picker-name").textContent = workspaceName;
  $("#workspace-name-badge").textContent = workspaceName;
  $("#workspace-picker-plan").textContent = demoMode ? "DEMO · datos locales" : "AWS · sesión privada";
  $("#workspace-avatar").textContent = workspaceName.trim().charAt(0).toUpperCase() || "W";
  $("#workspace-name-input").value = workspaceName;
}

function renderProjectBanner() {
  const project = selectedProject();
  if (!project) {
    $("#project-title").textContent = "Tu próximo gran objetivo";
    $("#project-objective").textContent = "Describe lo que tu equipo quiere lograr y los agentes lo convertirán en un plan revisable.";
    $("#project-status").textContent = "SIN PROYECTO ACTIVO";
    $("#project-deadline").textContent = "CREA TU PRIMER PLAN";
    $("#project-due").textContent = "Define una fecha objetivo al crear tu plan";
    return;
  }
  $("#project-title").textContent = project.title;
  $("#project-objective").textContent = project.objective;
  $("#project-status").textContent = project.status === "archived" ? "PROYECTO ARCHIVADO" : "PROYECTO ACTIVO";
  $("#project-deadline").textContent = `PLAN DE ${(project.duration || "TRABAJO").toLocaleUpperCase("es")}`;
  $("#project-due").textContent = `Fecha objetivo: ${displayDate(project.deadline)}`;
}

function renderStats() {
  const openTasks = state.tasks.filter((task) => !task.done).length;
  const doneTasks = state.tasks.length - openTasks;
  const percent = state.tasks.length ? Math.round((doneTasks / state.tasks.length) * 100) : 0;
  $("#stat-projects").textContent = String(state.projects.filter((project) => project.status !== "archived").length).padStart(2, "0");
  $("#stat-project-caption").textContent = state.projects.length ? `${state.projects.length} en el workspace` : "Empieza con un objetivo";
  $("#stat-tasks").textContent = String(openTasks).padStart(2, "0");
  $("#stat-task-caption").textContent = openTasks ? `${openTasks} pendientes · ${doneTasks} completadas` : "Sin tareas pendientes";
  $("#progress-percent").textContent = `${percent}%`;
  $("#progress-fill").style.width = `${percent}%`;
  $("#progress-caption").textContent = state.tasks.length
    ? percent === 100 ? "Objetivo completado. Gran trabajo." : `${doneTasks} de ${state.tasks.length} pasos completados.`
    : "Tu equipo puede con esto.";
  $("#nav-project-count").textContent = String(state.projects.filter((project) => project.status !== "archived").length);
  $("#nav-task-count").textContent = String(openTasks);
  $$(".task-filters [data-count]").forEach((element) => {
    const filter = element.dataset.count;
    element.textContent = filter === "all" ? state.tasks.length
      : filter === "todo" ? openTasks : doneTasks;
  });
}

function createTaskRow(task) {
  const row = makeElement("article", `task-row${task.done ? " done" : ""}`);
  const check = makeElement("button", "task-check", "✓");
  check.type = "button";
  check.dataset.action = "toggle-task";
  check.dataset.taskId = task.taskId;
  check.setAttribute("aria-label", task.done ? `Marcar como pendiente: ${task.title}` : `Marcar como completada: ${task.title}`);
  const copy = makeElement("div", "task-copy");
  copy.append(makeElement("p", "task-title", task.title));
  const meta = makeElement("div", "task-meta");
  meta.append(makeElement("span", "task-owner", task.owner));
  copy.append(meta);
  const controls = makeElement("div", "task-more");
  const due = makeElement("span", `task-due${task.done ? " complete" : task.priority === "high" ? " urgent" : ""}`, task.done ? "Completada" : displayDate(task.dueDate));
  const remove = makeElement("button", "task-delete", "×");
  remove.type = "button";
  remove.dataset.action = "delete-task";
  remove.dataset.taskId = task.taskId;
  remove.setAttribute("aria-label", `Eliminar tarea: ${task.title}`);
  controls.append(due, remove);
  row.append(check, copy, controls);
  return row;
}

function setTaskFilter(filter) {
  state.filter = filter;
  $$(".filter-chip").forEach((button) => {
    const selected = button.dataset.filter === filter;
    button.classList.toggle("selected", selected);
    button.setAttribute("aria-pressed", String(selected));
  });
  renderTaskLists();
}

function renderTaskList(containerId, emptyId, limit) {
  const container = document.getElementById(containerId);
  const empty = document.getElementById(emptyId);
  if (!container || !empty) return;
  container.replaceChildren();
  const filtered = state.tasks.filter((task) =>
    state.filter === "todo" ? !task.done : state.filter === "done" ? task.done : true
  );
  const tasks = limit ? filtered.slice(0, limit) : filtered;
  tasks.forEach((task) => container.append(createTaskRow(task)));
  container.classList.toggle("hidden", tasks.length === 0);
  empty.classList.toggle("hidden", tasks.length > 0);
  renderStats();
}

function renderTaskLists() {
  renderTaskList("dashboard-task-list", "dashboard-empty-tasks", 5);
  renderTaskList("full-task-list", "full-empty-tasks");
}

function renderActivityList(containerId, limit) {
  const list = document.getElementById(containerId);
  if (!list) return;
  list.replaceChildren();
  const entries = limit ? state.activity.slice(0, limit) : state.activity;
  if (!entries.length) {
    list.append(makeElement("p", "activity-empty", "Las decisiones y cambios del equipo aparecerán aquí."));
    return;
  }
  entries.forEach((entry) => {
    const row = makeElement("article", "activity-row");
    const icon = makeElement("span", `activity-icon${entry.agent === "Miguel Zamudio" ? " user" : ""}`, entry.agent === "Miguel Zamudio" ? "M" : "✳");
    const copy = makeElement("div", "activity-copy");
    const text = makeElement("p");
    text.append(makeElement("strong", "", entry.agent), document.createTextNode(` ${entry.text}`));
    copy.append(text, makeElement("span", "activity-time", displayTime(entry.createdAt)));
    row.append(icon, copy);
    list.append(row);
  });
}

function renderAgentPreview() {
  const list = $("#dashboard-agent-list");
  list.replaceChildren();
  AGENT_ROLES.forEach((agent) => {
    const row = makeElement("article", "agent-row");
    row.append(makeElement("span", `agent-avatar ${agent.color}`, agent.initial));
    const copy = makeElement("span", "agent-copy");
    copy.append(makeElement("strong", "", agent.name.replace(" Agent", "")), makeElement("small", "", agent.role));
    row.append(copy, makeElement("span", "agent-state", "Ready"));
    list.append(row);
  });
}

function renderProjects() {
  const list = $("#projects-list");
  list.replaceChildren();
  if (!state.projects.length) {
    const empty = makeElement("article", "panel-card project-empty-card");
    empty.append(makeElement("span", "empty-icon", "▤"), makeElement("strong", "", "Todavía no hay proyectos."), makeElement("p", "", "Describe un objetivo y deja que el equipo de agentes prepare la primera propuesta."));
    const button = makeElement("button", "button button-primary", "＋ Crear proyecto");
    button.type = "button";
    button.dataset.action = "new-plan";
    empty.append(button);
    list.append(empty);
    return;
  }
  state.projects.forEach((project) => {
    const card = makeElement("article", "panel-card project-card");
    const heading = makeElement("div", "project-card-heading");
    heading.append(makeElement("span", `project-status-pill ${project.status === "archived" ? "archived" : ""}`, project.status === "archived" ? "Archivado" : "Activo"));
    const title = makeElement("h2", "", project.title);
    const objective = makeElement("p", "", project.objective);
    const meta = makeElement("div", "project-card-meta");
    meta.append(makeElement("span", "", `Fecha objetivo · ${displayDate(project.deadline)}`), makeElement("span", "", `Plan · ${project.duration || "—"}`));
    const actions = makeElement("div", "project-card-actions");
    const open = makeElement("button", "button button-secondary button-compact", project.projectId === state.activeProjectId ? "Proyecto abierto" : "Abrir proyecto");
    open.type = "button";
    open.dataset.action = "select-project";
    open.dataset.projectId = project.projectId;
    const statusButton = makeElement("button", "text-action", project.status === "archived" ? "Reactivar" : "Archivar");
    statusButton.type = "button";
    statusButton.dataset.action = project.status === "archived" ? "activate-project" : "archive-project";
    statusButton.dataset.projectId = project.projectId;
    actions.append(open, statusButton);
    heading.append(title, objective, meta, actions);
    card.append(heading);
    list.append(card);
  });
}

function renderDocuments() {
  const list = $("#documents-list");
  list.replaceChildren();
  const docs = state.activity.filter((entry) => entry.agent === "Documentation Agent");
  if (!docs.length) {
    list.append(makeElement("p", "activity-empty", "Aún no se han generado documentos para este proyecto."));
    return;
  }
  docs.forEach((entry) => {
    const row = makeElement("div", "document-history-row");
    const details = makeElement("div", "document-history-copy");
    details.append(makeElement("strong", "", "Brief del proyecto"), makeElement("small", "", `Generado ${displayTime(entry.createdAt)}`));
    const download = makeElement("button", "button button-secondary button-compact", "Volver a generar");
    download.type = "button";
    download.dataset.action = "generate-brief";
    row.append(makeElement("span", "document-history-icon", "▤"), details, download);
    list.append(row);
  });
}

function renderWorkspacePage() {
  renderWorkspace();
  $("#workspace-name-input").value = state.workspace?.name ?? "Equipo de Miguel";
}

function renderRoute() {
  state.route = currentRoute();
  $$(".route-view").forEach((view) => view.classList.toggle("hidden", view.dataset.view !== state.route));
  $$(".nav-link").forEach((link) => {
    const selected = link.dataset.route === state.route;
    link.classList.toggle("active", selected);
    if (selected) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  });
  $("#route-breadcrumb").textContent = ROUTES[state.route];
  $("#profile-menu").classList.add("hidden");
  $("#profile-button").setAttribute("aria-expanded", "false");
}

function render() {
  if (!state.user) return;
  renderWorkspace();
  renderProjectBanner();
  renderStats();
  renderTaskLists();
  renderAgentPreview();
  renderActivityList("dashboard-activity-list", 4);
  renderActivityList("agent-activity-list", 8);
  renderActivityList("full-activity-list");
  renderProjects();
  renderDocuments();
  renderWorkspacePage();
  renderRoute();
}

function populateProposal(draft) {
  $("#discard-proposal").disabled = false;
  $("#pending-proposal-banner").classList.add("hidden");
  $("#proposal-objective").textContent = draft.project.objective;
  const agentList = $("#agent-run-list");
  agentList.replaceChildren();
  draft.agents.forEach((agent) => {
    const row = makeElement("div", "agent-run");
    row.append(makeElement("span", "agent-run-avatar", agent.name.charAt(0)));
    const copy = makeElement("span", "agent-run-copy");
    copy.append(makeElement("strong", "", agent.name), makeElement("small", "", agent.role));
    row.append(copy, makeElement("span", "agent-run-check", "✓"));
    agentList.append(row);
  });
  const docs = makeElement("div", "agent-run");
  docs.append(makeElement("span", "agent-run-avatar docs-avatar", "D"));
  const docsCopy = makeElement("span", "agent-run-copy");
  docsCopy.append(makeElement("strong", "", "Documentation Agent"), makeElement("small", "", "Generará el brief cuando lo solicites."));
  docs.append(docsCopy, makeElement("span", "agent-run-check", "✓"));
  agentList.append(docs);

  $("#proposal-task-count").textContent = `${draft.tasks.length} tareas sugeridas`;
  const tasks = $("#proposal-tasks");
  tasks.replaceChildren();
  draft.tasks.forEach((task, index) => {
    const row = makeElement("div", "proposal-task");
    row.append(makeElement("span", "proposal-task-number", String(index + 1).padStart(2, "0")));
    row.append(makeElement("strong", "", task.title));
    row.append(makeElement("small", "", task.owner.replace(" Agent", "")));
    tasks.append(row);
  });
  $("#proposal-error").classList.add("hidden");
}

async function generatePlan(event) {
  event.preventDefault();
  const objective = $("#goal-input").value.trim();
  const error = $("#plan-error");
  if (objective.length < 12) {
    error.textContent = "Cuéntanos un poco más: añade el resultado que quiere lograr tu equipo.";
    error.classList.remove("hidden");
    $("#goal-input").focus();
    return;
  }
  const submit = $("#generate-plan-button");
  submit.disabled = true;
  submit.textContent = "Los agentes están trabajando…";
  error.classList.add("hidden");
  try {
    const proposal = await api.agents.plan(objective);
    state.pendingProposal = proposal;
    populateProposal(proposal);
    closeDialog("plan-dialog");
    openDialog("proposal-dialog");
  } catch (requestError) {
    error.textContent = `No se pudo generar la propuesta: ${messageOf(requestError)}`;
    error.classList.remove("hidden");
  } finally {
    submit.disabled = false;
    submit.textContent = "✳ Generar plan con agentes";
  }
}

async function approveProposal() {
  const draft = state.pendingProposal;
  if (!draft) {
    $("#proposal-error").textContent = "No hay una propuesta pendiente.";
    $("#proposal-error").classList.remove("hidden");
    return;
  }
  const approve = $("#approve-proposal");
  approve.disabled = true;
  approve.textContent = "Guardando en los servicios…";
  $("#proposal-error").classList.add("hidden");
  try {
    if (!draft.createdProject) {
      draft.createdProject = await api.projects.create(draft.project);
      state.projects.unshift(draft.createdProject);
    }
    const project = draft.createdProject;
    const tasks = await api.tasks.createBatch(project.projectId, draft.tasks);
    if (!Array.isArray(tasks)) throw new Error("El servicio de tareas no confirmó la lista guardada.");
    state.activeProjectId = project.projectId;
    state.tasks = tasks;
    state.activity = [];
    closeDialog("proposal-dialog");
    state.pendingProposal = null;
    navigate("dashboard");
    for (const agent of draft.agents) {
      await recordActivity(agent.name, "aportó una parte del plan aprobado.", project.projectId);
    }
    render();
    showToast("Plan aprobado y guardado en los microservicios.");
  } catch (error) {
    $("#proposal-error").textContent = `${draft.createdProject ? "El proyecto se creó; vuelve a intentar guardar sus tareas. " : ""}${messageOf(error)}`;
    $("#proposal-error").classList.remove("hidden");
    if (draft.createdProject) $("#discard-proposal").disabled = true;
  } finally {
    approve.disabled = false;
    approve.textContent = draft.createdProject ? "Reintentar guardado →" : "Aprobar plan →";
  }
}

async function discardProposal() {
  if (state.pendingProposal?.createdProject) {
    showToast("El proyecto ya se creó; reintenta guardar las tareas.");
    return;
  }
  state.pendingProposal = null;
  $("#pending-proposal-banner").classList.add("hidden");
  closeDialog("proposal-dialog");
  showToast("Propuesta descartada; no se guardó ningún proyecto.");
}

async function addTask(event) {
  event.preventDefault();
  const project = selectedProject();
  const title = $("#task-input").value.trim();
  const error = $("#task-error");
  if (!project) {
    error.textContent = "Primero crea o abre un proyecto.";
    error.classList.remove("hidden");
    return;
  }
  if (!title) {
    error.textContent = "Escribe un nombre para la tarea.";
    error.classList.remove("hidden");
    return;
  }
  const save = $("#task-form").querySelector('[type="submit"]');
  save.disabled = true;
  try {
    const task = await api.tasks.create(project.projectId, {
      title,
      owner: $("#task-owner").value,
      dueDate: dateAfter(2),
      priority: "medium"
    });
    state.tasks.unshift(task);
    await recordActivity("Miguel Zamudio", `añadió “${task.title}” al plan.`);
    render();
    $("#task-form").reset();
    error.classList.add("hidden");
    closeDialog("task-dialog");
    showToast("Tarea guardada en el servicio de tareas.");
  } catch (requestError) {
    error.textContent = `No se pudo guardar la tarea: ${messageOf(requestError)}`;
    error.classList.remove("hidden");
  } finally {
    save.disabled = false;
  }
}

async function toggleTask(taskId) {
  const project = selectedProject();
  const task = state.tasks.find((item) => item.taskId === taskId);
  if (!project || !task) return;
  try {
    const updated = await api.tasks.update(project.projectId, task.taskId, { done: !task.done });
    state.tasks = state.tasks.map((item) => item.taskId === updated.taskId ? updated : item);
    await recordActivity("Miguel Zamudio", `${updated.done ? "completó" : "reabrió"} “${updated.title}”.`);
    render();
  } catch (error) {
    showToast(`No se pudo actualizar la tarea: ${messageOf(error)}`);
  }
}

async function deleteTask(taskId) {
  const project = selectedProject();
  const task = state.tasks.find((item) => item.taskId === taskId);
  if (!project || !task) return;
  try {
    await api.tasks.delete(project.projectId, taskId);
    state.tasks = state.tasks.filter((item) => item.taskId !== taskId);
    await recordActivity("Miguel Zamudio", `quitó “${task.title}” del plan.`);
    render();
    showToast("Tarea eliminada.");
  } catch (error) {
    showToast(`No se pudo eliminar la tarea: ${messageOf(error)}`);
  }
}

async function selectProject(projectId) {
  if (!state.projects.some((project) => project.projectId === projectId)) {
    showToast("No se encontró ese proyecto en el workspace.");
    return;
  }
  state.activeProjectId = projectId;
  try {
    await refreshActiveProject();
    navigate("dashboard");
    render();
  } catch (error) {
    showToast(`No se pudo abrir el proyecto: ${messageOf(error)}`);
  }
}

async function setProjectStatus(projectId, status) {
  try {
    const updated = await api.projects.update(projectId, { status });
    state.projects = state.projects.map((project) => project.projectId === projectId ? updated : project);
    if (status === "active") {
      state.activeProjectId = projectId;
    } else if (state.activeProjectId === projectId) {
      state.activeProjectId = state.projects.find((project) => project.status === "active")?.projectId ?? null;
    }
    await refreshActiveProject();
    await recordActivity("Miguel Zamudio", `${status === "archived" ? "archivó" : "reactivó"} “${updated.title}”.`, projectId);
    render();
    showToast(status === "archived" ? "Proyecto archivado." : "Proyecto reactivado.");
  } catch (error) {
    showToast(`No se pudo cambiar el proyecto: ${messageOf(error)}`);
  }
}

async function generateBrief() {
  const project = selectedProject();
  if (!project) {
    showToast("Abre o crea un proyecto antes de generar su brief.");
    return;
  }
  try {
    const markdown = await api.documents.generate(project, state.tasks);
    if (typeof markdown !== "string" || !markdown.trim()) throw new Error("El servicio de documentos devolvió un brief vacío.");
    state.currentDocument = markdown;
    $("#document-content").textContent = `Proyecto: ${project.title}\n\nObjetivo: ${project.objective}\n\nFecha objetivo: ${displayDate(project.deadline)}\n\n${state.tasks.length} tareas incluidas.`;
    await recordActivity("Documentation Agent", "preparó un brief con el objetivo, fecha y tareas del proyecto.");
    renderActivityList("full-activity-list");
    renderDocuments();
    openDialog("document-dialog");
  } catch (error) {
    showToast(`No se pudo generar el brief: ${messageOf(error)}`);
  }
}

function downloadBrief() {
  if (!state.currentDocument) {
    showToast("Genera un brief antes de descargarlo.");
    return;
  }
  const blob = new Blob([state.currentDocument], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  const filename = (selectedProject()?.title || "team-pilot-brief")
    .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  link.href = url;
  link.download = `${filename || "team-pilot-brief"}.md`;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  showToast("Brief descargado.");
}

async function saveWorkspace(event) {
  event.preventDefault();
  const input = $("#workspace-name-input");
  const error = $("#workspace-error");
  const name = input.value.trim();
  if (!name) {
    error.textContent = "El nombre del workspace no puede quedar vacío.";
    error.classList.remove("hidden");
    return;
  }
  try {
    state.workspace = await api.workspace.update(name);
    error.classList.add("hidden");
    renderWorkspace();
    showToast("Workspace actualizado.");
  } catch (requestError) {
    error.textContent = `No se pudo guardar: ${messageOf(requestError)}`;
    error.classList.remove("hidden");
  }
}

async function logoutUser() {
  try {
    await logout();
    state.user = null;
    showAuthScreen(demoMode ? "La sesión de demo se cerró. Pulsa «Entrar como Miguel» para volver." : "Sesión cerrada.");
  } catch (error) {
    showToast(`No se pudo cerrar la sesión: ${messageOf(error)}`);
  }
}

function setTodayLabel() {
  const date = new Intl.DateTimeFormat("es", { weekday: "long", day: "numeric", month: "long" }).format(new Date());
  $("#today-label").textContent = date.charAt(0).toUpperCase() + date.slice(1);
}

async function handleAuthSubmit(event) {
  event.preventDefault();
  const error = $("#auth-error");
  error.classList.add("hidden");
  const email = $("#auth-email").value.trim();
  try {
    if (state.authMode === "confirm") {
      await confirmRegistration(email, $("#auth-code").value.trim());
      state.authMode = "login";
      updateAuthMode();
      setAuthNotice("Cuenta confirmada. Inicia sesión con tu correo y contraseña.");
      return;
    }
    if (state.authMode === "signup") {
      const result = await register($("#auth-name").value.trim(), email, $("#auth-password").value);
      state.authMode = result.nextStep.signUpStep === "CONFIRM_SIGN_UP" ? "confirm" : "login";
      updateAuthMode();
      setAuthNotice(state.authMode === "confirm" ? "Revisa tu correo para obtener el código de confirmación." : "Cuenta creada. Ahora inicia sesión.");
      return;
    }
    const user = await login(email, $("#auth-password").value);
    await enterWorkspace(user);
  } catch (authError) {
    showAuthError(messageOf(authError));
  }
}

document.addEventListener("click", async (event) => {
  const routeElement = event.target.closest("[data-route]");
  if (routeElement) {
    event.preventDefault();
    navigate(routeElement.dataset.route);
    return;
  }
  const filter = event.target.closest("[data-filter]");
  if (filter) {
    setTaskFilter(filter.dataset.filter);
    return;
  }
  const actionElement = event.target.closest("[data-action]");
  if (actionElement) {
    const { action, taskId, projectId } = actionElement.dataset;
    if (action === "new-plan") openDialog("plan-dialog");
    else if (action === "add-task") {
      if (!selectedProject()) {
        showToast("Crea un proyecto antes de añadir tareas.");
        navigate("projects");
      } else openDialog("task-dialog");
    } else if (action === "generate-brief") await generateBrief();
    else if (action === "resume-proposal") openDialog("proposal-dialog");
    else if (action === "download-brief") downloadBrief();
    else if (action === "toggle-task") await toggleTask(taskId);
    else if (action === "delete-task") await deleteTask(taskId);
    else if (action === "select-project") await selectProject(projectId);
    else if (action === "archive-project") await setProjectStatus(projectId, "archived");
    else if (action === "activate-project") await setProjectStatus(projectId, "active");
    else if (action === "logout") await logoutUser();
  }
});

document.querySelectorAll("[data-close]").forEach((button) => {
  button.addEventListener("click", () => closeDialog(button.dataset.close));
});
$("#plan-form").addEventListener("submit", generatePlan);
$("#task-form").addEventListener("submit", addTask);
$("#workspace-form").addEventListener("submit", saveWorkspace);
$("#approve-proposal").addEventListener("click", approveProposal);
$("#discard-proposal").addEventListener("click", discardProposal);
$("#download-brief").addEventListener("click", downloadBrief);
$("#profile-button").addEventListener("click", () => {
  const menu = $("#profile-menu");
  const expanded = $("#profile-button").getAttribute("aria-expanded") === "true";
  menu.classList.toggle("hidden", expanded);
  $("#profile-button").setAttribute("aria-expanded", String(!expanded));
});
$("#workspace-picker").addEventListener("click", () => navigate("workspace"));
$("#topbar-workspace").addEventListener("click", () => navigate("workspace"));
$("#auth-form").addEventListener("submit", handleAuthSubmit);
$("#auth-mode-toggle").addEventListener("click", () => {
  state.authMode = state.authMode === "signup" ? "login" : "signup";
  updateAuthMode();
  setAuthNotice("");
  $("#auth-error").classList.add("hidden");
});
$("#demo-login-button").addEventListener("click", async () => {
  try {
    const user = await login("", "");
    await enterWorkspace(user);
  } catch (error) {
    showAuthError(messageOf(error));
  }
});
$("#proposal-dialog").addEventListener("close", () => {
  if (state.pendingProposal) $("#pending-proposal-banner").classList.remove("hidden");
});
window.addEventListener("hashchange", () => {
  state.route = currentRoute();
  if (state.user) renderRoute();
});
document.addEventListener("click", (event) => {
  if (!event.target.closest("#profile-button, #profile-menu")) {
    $("#profile-menu").classList.add("hidden");
    $("#profile-button").setAttribute("aria-expanded", "false");
  }
});

async function boot() {
  setTodayLabel();
  updateAuthMode();
  state.route = currentRoute();
  if (!demoMode && !authConfigured) {
    showAuthScreen("Falta configurar Cognito. Copia las salidas de backend al archivo .env.local y reinicia Vite.");
    return;
  }
  try {
    const user = await currentUser();
    if (!user) {
      showAuthScreen(demoMode ? "Modo demo local. No crea cuentas ni sincroniza datos con AWS." : "");
      return;
    }
    await enterWorkspace(user);
  } catch (error) {
    showAuthScreen(`No se pudo iniciar: ${messageOf(error)}`);
  }
}

boot();
