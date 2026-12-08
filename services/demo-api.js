const STORAGE_KEY = "team-pilot-microservices-demo-v1";
const PREVIOUS_STORAGE_KEY = "team-pilot-hackathon-v1";

function id() {
  return globalThis.crypto?.randomUUID?.() ?? `demo-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function dateAfter(days) {
  const today = new Date();
  return new Date(Date.UTC(today.getFullYear(), today.getMonth(), today.getDate() + days)).toISOString().slice(0, 10);
}

function seed() {
  const projectId = id();
  const createdAt = new Date().toISOString();
  return {
    workspace: { name: "Equipo de Miguel" },
    projects: [{
      projectId,
      title: "Semana Tech: un evento que conecta",
      objective: "Organizar un evento tecnológico para 100 estudiantes en tres semanas, con agenda, registro, difusión y voluntariado.",
      deadline: dateAfter(21),
      duration: "3 semanas",
      status: "active",
      createdAt,
      isSample: true
    }],
    tasks: [
      ["Confirmar el espacio y los recursos del evento", "Planning Agent", 1, "high"],
      ["Definir la agenda y confirmar a los ponentes", "Planning Agent", 3, "high"],
      ["Publicar el formulario de registro", "Task Agent", 4, "high"],
      ["Preparar la campaña de difusión para estudiantes", "Task Agent", 6, "medium"],
      ["Reclutar y asignar a los voluntarios", "Manager Agent", 8, "medium"],
      ["Revisar el checklist de operación del evento", "Manager Agent", 12, "low"]
    ].map(([title, owner, due, priority]) => ({
      taskId: id(), projectId, title, owner, dueDate: dateAfter(due), priority, done: false
    })),
    activity: [
      { activityId: id(), projectId, agent: "Planning Agent", text: "preparó la secuencia de las primeras tareas.", createdAt: new Date(Date.now() - 960000).toISOString() },
      { activityId: id(), projectId, agent: "Manager Agent", text: "definió el resultado esperado del evento.", createdAt: new Date(Date.now() - 1920000).toISOString() }
    ]
  };
}

function readDb() {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (raw) {
    const data = JSON.parse(raw);
    if (!data || !Array.isArray(data.projects) || !Array.isArray(data.tasks) || !Array.isArray(data.activity)) {
      throw new Error("Los datos locales de la demo no tienen el formato esperado. Borra el almacenamiento del sitio para reiniciarlo.");
    }
    return data;
  }
  const previous = localStorage.getItem(PREVIOUS_STORAGE_KEY);
  if (!previous) {
    const initial = seed();
    localStorage.setItem(STORAGE_KEY, JSON.stringify(initial));
    return initial;
  }
  const old = JSON.parse(previous);
  if (!old || !Array.isArray(old.tasks) || !Array.isArray(old.activity)) {
    throw new Error("Los datos locales de la demo no tienen el formato esperado. Borra el almacenamiento del sitio para reiniciarlo.");
  }
  const projectId = id();
  const oldProject = old.project ?? {};
  const migrated = {
    workspace: { name: "Equipo de Miguel" },
    projects: oldProject.title ? [{
      ...oldProject,
      projectId,
      status: "active",
      isSample: Boolean(oldProject.isSample),
      createdAt: new Date().toISOString()
    }] : [],
    tasks: old.tasks.map((task) => ({
      ...task,
      taskId: task.id ?? id(),
      projectId,
      owner: task.owner === "Alex Rivera" ? "Miguel Zamudio" : task.owner
    })),
    activity: old.activity.map((entry) => ({
      ...entry,
      activityId: id(),
      projectId,
      agent: entry.agent === "Alex Rivera" ? "Miguel Zamudio" : entry.agent,
      createdAt: new Date(entry.time ?? Date.now()).toISOString()
    }))
  };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(migrated));
  return migrated;
}

function writeDb(data) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
}

function projectTitle(objective) {
  const clean = objective.trim().replace(/[.!?]+$/, "");
  const title = clean.toLocaleLowerCase("es").startsWith("organizar ")
    ? clean.slice("Organizar ".length)
    : clean;
  const capitalized = title.charAt(0).toUpperCase() + title.slice(1);
  return capitalized.length > 58 ? `${capitalized.slice(0, 55).trimEnd()}…` : capitalized;
}

function propose(objective) {
  const normalized = objective.toLocaleLowerCase("es");
  const eventGoal = /evento|hackathon|conferencia|taller|feria|encuentro/.test(normalized);
  const hasRegistration = /registro|inscrip|estudiante|asistente|participante/.test(normalized);
  const timing = normalized.match(/(\d+)\s*(d[ií]as?|semanas?|mes(?:es)?)/);
  const amount = timing ? Number(timing[1]) : 3;
  const unit = timing?.[2] ?? "semanas";
  const days = timing
    ? unit.startsWith("mes") ? amount * 30 : unit.startsWith("sem") ? amount * 7 : amount
    : 21;
  const plans = eventGoal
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
      projectId: id(),
      title: projectTitle(objective),
      objective: objective.trim(),
      deadline: dateAfter(days),
      duration: timing ? `${amount} ${unit}` : "3 semanas",
      status: "active"
    },
    tasks: plans.map(([title, owner, due, priority]) => ({
      taskId: id(), title, owner, dueDate: dateAfter(Math.min(due, days)), priority, done: false
    })),
    agents: [
      { name: "Manager Agent", role: "Aterrizó el objetivo y definió el resultado esperado." },
      { name: "Planning Agent", role: "Ordenó las fases y propuso una secuencia de trabajo." },
      { name: "Task Agent", role: "Convirtió el plan en tareas y entregables revisables." }
    ]
  };
}

export const demoApi = {
  async getWorkspace() {
    return readDb().workspace;
  },
  async updateWorkspace(name) {
    const data = readDb();
    data.workspace = { ...data.workspace, name };
    writeDb(data);
    return data.workspace;
  },
  async listProjects() {
    return readDb().projects;
  },
  async createProject(input) {
    const data = readDb();
    const project = { ...input, projectId: input.projectId || id(), createdAt: new Date().toISOString(), isSample: false };
    data.projects.unshift(project);
    writeDb(data);
    return project;
  },
  async updateProject(projectId, updates) {
    const data = readDb();
    const project = data.projects.find((item) => item.projectId === projectId);
    if (!project) throw new Error("No se encontró el proyecto.");
    Object.assign(project, updates);
    writeDb(data);
    return project;
  },
  async listTasks(projectId) {
    return readDb().tasks.filter((task) => task.projectId === projectId);
  },
  async createTasks(projectId, tasks) {
    const data = readDb();
    const created = tasks.map((task) => ({ ...task, taskId: task.taskId || id(), projectId }));
    const known = new Set(data.tasks.map((task) => task.taskId));
    data.tasks.push(...created.filter((task) => !known.has(task.taskId)));
    writeDb(data);
    return created;
  },
  async createTask(projectId, task) {
    const data = readDb();
    const created = { ...task, taskId: id(), projectId };
    data.tasks.unshift(created);
    writeDb(data);
    return created;
  },
  async updateTask(projectId, taskId, updates) {
    const data = readDb();
    const task = data.tasks.find((item) => item.projectId === projectId && item.taskId === taskId);
    if (!task) throw new Error("No se encontró la tarea.");
    Object.assign(task, updates);
    writeDb(data);
    return task;
  },
  async deleteTask(projectId, taskId) {
    const data = readDb();
    const index = data.tasks.findIndex((item) => item.projectId === projectId && item.taskId === taskId);
    if (index < 0) throw new Error("No se encontró la tarea.");
    const [deleted] = data.tasks.splice(index, 1);
    writeDb(data);
    return deleted;
  },
  async plan(objective) {
    return propose(objective);
  },
  async listActivity(projectId) {
    return readDb().activity
      .filter((entry) => entry.projectId === projectId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },
  async createActivity(projectId, entry) {
    const data = readDb();
    const activity = {
      ...entry,
      activityId: id(),
      projectId,
      createdAt: new Date().toISOString()
    };
    data.activity.unshift(activity);
    writeDb(data);
    return activity;
  },
  async generateBrief(project, tasks) {
    const lines = tasks.map((task, index) => `${index + 1}. [${task.done ? "x" : " "}] ${task.title} — ${task.owner}`).join("\n");
    return `# ${project.title}\n\n## Objetivo\n${project.objective}\n\n## Fecha objetivo\n${project.deadline}\n\n## Plan de trabajo\n${lines || "Aún no hay tareas."}\n\n## Supervisión\nPreparado por TeamPilot AI. Las propuestas requieren revisión humana.`;
  }
};
