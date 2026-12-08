import { accessToken, demoMode } from "./auth.js";
import { demoApi } from "./demo-api.js";

const apiUrl = import.meta.env.VITE_API_URL?.replace(/\/+$/, "");

async function request(path, { method = "GET", body } = {}) {
  if (!apiUrl) throw new Error("Falta VITE_API_URL. Configura la URL de API Gateway.");
  const token = await accessToken();
  const response = await fetch(`${apiUrl}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(body === undefined ? {} : { "Content-Type": "application/json" })
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) })
  });
  const text = await response.text();
  let data;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { message: text };
  }
  if (!response.ok) {
    throw new Error(data?.message || `La API respondió con HTTP ${response.status}.`);
  }
  return data;
}

const invoke = (demoMethod, liveRequest) => (...args) =>
  demoMode ? demoApi[demoMethod](...args) : liveRequest(...args);

export const api = {
  workspace: {
    get: invoke("getWorkspace", () => request("/workspace")),
    update: invoke("updateWorkspace", (name) => request("/workspace", { method: "PUT", body: { name } }))
  },
  projects: {
    list: invoke("listProjects", async () => (await request("/projects")).projects),
    create: invoke("createProject", async (project) => (await request("/projects", { method: "POST", body: project })).project),
    update: invoke("updateProject", async (projectId, updates) => (await request(`/projects/${encodeURIComponent(projectId)}`, { method: "PATCH", body: updates })).project)
  },
  tasks: {
    list: invoke("listTasks", async (projectId) => (await request(`/projects/${encodeURIComponent(projectId)}/tasks`)).tasks),
    createBatch: invoke("createTasks", async (projectId, tasks) => (await request(`/projects/${encodeURIComponent(projectId)}/tasks/batch`, { method: "POST", body: { tasks } })).tasks),
    create: invoke("createTask", async (projectId, task) => (await request(`/projects/${encodeURIComponent(projectId)}/tasks`, { method: "POST", body: task })).task),
    update: invoke("updateTask", async (projectId, taskId, updates) => (await request(`/projects/${encodeURIComponent(projectId)}/tasks/${encodeURIComponent(taskId)}`, { method: "PATCH", body: updates })).task),
    delete: invoke("deleteTask", async (projectId, taskId) => (await request(`/projects/${encodeURIComponent(projectId)}/tasks/${encodeURIComponent(taskId)}`, { method: "DELETE" })).task)
  },
  agents: {
    plan: invoke("plan", (objective) => request("/agents/plan", { method: "POST", body: { objective } }))
  },
  activity: {
    list: invoke("listActivity", async (projectId) => (await request(`/projects/${encodeURIComponent(projectId)}/activity`)).activity),
    create: invoke("createActivity", async (projectId, entry) => (await request(`/projects/${encodeURIComponent(projectId)}/activity`, { method: "POST", body: entry })).activity)
  },
  documents: {
    generate: invoke("generateBrief", async (project, tasks) => (await request(`/projects/${encodeURIComponent(project.projectId)}/brief`, { method: "POST", body: { project, tasks } })).markdown)
  }
};
