import { GetCommand, PutCommand, QueryCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { randomUUID } from "node:crypto";
import { db } from "../../shared/db.mjs";
import { bodyFrom, handle, HttpError, requiredText, response, userIdFrom } from "../../shared/http.mjs";

const tableName = process.env.PROJECTS_TABLE;

export const handler = async (event) => handle(async () => {
  const userId = userIdFrom(event);
  const projectId = event.pathParameters?.projectId;

  if (event.routeKey === "GET /projects") {
    const result = await db.send(new QueryCommand({
      TableName: tableName,
      KeyConditionExpression: "userId = :userId",
      ExpressionAttributeValues: { ":userId": userId },
      ScanIndexForward: false
    }));
    return response(200, { projects: result.Items ?? [] });
  }

  if (event.routeKey === "POST /projects") {
    const body = bodyFrom(event);
    const now = new Date().toISOString();
    const requestedProjectId = body.projectId;
    const projectId = typeof requestedProjectId === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(requestedProjectId)
      ? requestedProjectId
      : randomUUID();
    const item = {
      userId,
      projectId,
      title: requiredText(body.title, "El título", 80),
      objective: requiredText(body.objective, "El objetivo"),
      deadline: requiredText(body.deadline, "La fecha objetivo", 10),
      duration: requiredText(body.duration, "La duración", 40),
      status: "active",
      createdAt: now,
      updatedAt: now
    };
    try {
      await db.send(new PutCommand({ TableName: tableName, Item: item, ConditionExpression: "attribute_not_exists(projectId)" }));
      return response(201, { project: item });
    } catch (error) {
      if (error.name !== "ConditionalCheckFailedException") throw error;
      const existing = await db.send(new GetCommand({ TableName: tableName, Key: { userId, projectId } }));
      if (existing.Item?.objective === item.objective && existing.Item?.title === item.title) {
        return response(200, { project: existing.Item });
      }
      throw new HttpError(409, "El identificador del proyecto ya está en uso.");
    }
  }

  if (event.routeKey === "PATCH /projects/{projectId}") {
    const body = bodyFrom(event);
    const current = await db.send(new GetCommand({ TableName: tableName, Key: { userId, projectId } }));
    if (!current.Item) throw new HttpError(404, "No se encontró el proyecto.");
    const updates = {};
    for (const key of ["title", "objective", "deadline", "duration"]) {
      if (body[key] !== undefined) updates[key] = requiredText(body[key], key, key === "objective" ? 400 : 80);
    }
    if (body.status !== undefined) {
      if (!["active", "archived"].includes(body.status)) throw new HttpError(400, "El estado del proyecto no es válido.");
      updates.status = body.status;
    }
    const names = { "#updatedAt": "updatedAt" };
    const values = { ":updatedAt": new Date().toISOString() };
    const clauses = ["#updatedAt = :updatedAt"];
    Object.entries(updates).forEach(([key, value], index) => {
      names[`#field${index}`] = key;
      values[`:value${index}`] = value;
      clauses.push(`#field${index} = :value${index}`);
    });
    const result = await db.send(new UpdateCommand({
      TableName: tableName,
      Key: { userId, projectId },
      UpdateExpression: `SET ${clauses.join(", ")}`,
      ExpressionAttributeNames: names,
      ExpressionAttributeValues: values,
      ReturnValues: "ALL_NEW"
    }));
    return response(200, { project: result.Attributes });
  }

  throw new HttpError(404, "Ruta de proyectos no encontrada.");
});
