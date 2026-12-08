import { DeleteCommand, GetCommand, PutCommand, QueryCommand, TransactWriteCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { randomUUID } from "node:crypto";
import { db } from "../../shared/db.mjs";
import { bodyFrom, handle, HttpError, requiredText, response, userIdFrom } from "../../shared/http.mjs";

const tableName = process.env.TASKS_TABLE;
const partition = (userId, projectId) => `${userId}#${projectId}`;

export const handler = async (event) => handle(async () => {
  const userId = userIdFrom(event);
  const projectId = requiredText(event.pathParameters?.projectId, "El proyecto", 80);
  const userProjectId = partition(userId, projectId);

  if (event.routeKey === "GET /projects/{projectId}/tasks") {
    const result = await db.send(new QueryCommand({
      TableName: tableName,
      KeyConditionExpression: "userProjectId = :partition",
      ExpressionAttributeValues: { ":partition": userProjectId }
    }));
    return response(200, { tasks: result.Items ?? [] });
  }

  if (event.routeKey === "POST /projects/{projectId}/tasks/batch") {
    const { tasks } = bodyFrom(event);
    if (!Array.isArray(tasks) || tasks.length < 1 || tasks.length > 80) {
      throw new HttpError(400, "Envía entre 1 y 80 tareas para guardar.");
    }
    const now = new Date().toISOString();
    const items = tasks.map((task) => ({
      userProjectId,
      projectId,
      taskId: task.taskId === undefined ? randomUUID() : task.taskId,
      title: requiredText(task.title, "El título de la tarea", 120),
      owner: requiredText(task.owner, "El responsable", 80),
      dueDate: requiredText(task.dueDate, "La fecha de la tarea", 10),
      priority: task.priority === undefined ? "medium" : task.priority,
      done: task.done === undefined ? false : task.done,
      createdAt: now,
      updatedAt: now
    }));
    if (items.some((task) => !["high", "medium", "low"].includes(task.priority))) {
      throw new HttpError(400, "La prioridad de una tarea no es válida.");
    }
    if (items.some((task) => typeof task.done !== "boolean")) {
      throw new HttpError(400, "El estado done debe ser booleano.");
    }
    if (items.some((task) => typeof task.taskId !== "string" || task.taskId.length > 80)) {
      throw new HttpError(400, "El identificador de una tarea no es válido.");
    }
    if (new Set(items.map((task) => task.taskId)).size !== items.length) {
      throw new HttpError(400, "El lote contiene identificadores de tarea repetidos.");
    }
    await db.send(new TransactWriteCommand({
      TransactItems: items.map((Item) => ({
        Put: { TableName: tableName, Item }
      }))
    }));
    return response(201, { tasks: items });
  }

  if (event.routeKey === "POST /projects/{projectId}/tasks") {
    const body = bodyFrom(event);
    const now = new Date().toISOString();
    const item = {
      userProjectId,
      projectId,
      taskId: randomUUID(),
      title: requiredText(body.title, "El título de la tarea", 120),
      owner: requiredText(body.owner, "El responsable", 80),
      dueDate: requiredText(body.dueDate, "La fecha de la tarea", 10),
      priority: body.priority === undefined ? "medium" : body.priority,
      done: false,
      createdAt: now,
      updatedAt: now
    };
    if (!["high", "medium", "low"].includes(item.priority)) {
      throw new HttpError(400, "La prioridad de una tarea no es válida.");
    }
    await db.send(new PutCommand({ TableName: tableName, Item: item, ConditionExpression: "attribute_not_exists(taskId)" }));
    return response(201, { task: item });
  }

  const taskId = event.pathParameters?.taskId;
  if (!taskId) throw new HttpError(400, "Falta el identificador de la tarea.");
  const key = { userProjectId, taskId };

  if (event.routeKey === "PATCH /projects/{projectId}/tasks/{taskId}") {
    const body = bodyFrom(event);
    const updates = {};
    if (body.title !== undefined) updates.title = requiredText(body.title, "El título", 120);
    if (body.owner !== undefined) updates.owner = requiredText(body.owner, "El responsable", 80);
    if (body.done !== undefined) {
      if (typeof body.done !== "boolean") throw new HttpError(400, "El estado done debe ser booleano.");
      updates.done = body.done;
    }
    if (body.dueDate !== undefined) updates.dueDate = requiredText(body.dueDate, "La fecha", 10);
    if (body.priority !== undefined) {
      if (!["high", "medium", "low"].includes(body.priority)) throw new HttpError(400, "La prioridad de la tarea no es válida.");
      updates.priority = body.priority;
    }
    const names = { "#updatedAt": "updatedAt" };
    const values = { ":updatedAt": new Date().toISOString() };
    const clauses = ["#updatedAt = :updatedAt"];
    Object.entries(updates).forEach(([keyName, value], index) => {
      names[`#field${index}`] = keyName;
      values[`:value${index}`] = value;
      clauses.push(`#field${index} = :value${index}`);
    });
    try {
      const result = await db.send(new UpdateCommand({
        TableName: tableName,
        Key: key,
        UpdateExpression: `SET ${clauses.join(", ")}`,
        ExpressionAttributeNames: names,
        ExpressionAttributeValues: values,
        ConditionExpression: "attribute_exists(taskId)",
        ReturnValues: "ALL_NEW"
      }));
      return response(200, { task: result.Attributes });
    } catch (error) {
      if (error.name === "ConditionalCheckFailedException") throw new HttpError(404, "No se encontró la tarea.");
      throw error;
    }
  }

  if (event.routeKey === "DELETE /projects/{projectId}/tasks/{taskId}") {
    try {
      const result = await db.send(new DeleteCommand({
        TableName: tableName,
        Key: key,
        ConditionExpression: "attribute_exists(taskId)",
        ReturnValues: "ALL_OLD"
      }));
      if (!result.Attributes) throw new HttpError(404, "No se encontró la tarea.");
      return response(200, { task: result.Attributes });
    } catch (error) {
      if (error.name === "ConditionalCheckFailedException") throw new HttpError(404, "No se encontró la tarea.");
      throw error;
    }
  }

  throw new HttpError(404, "Ruta de tareas no encontrada.");
});
