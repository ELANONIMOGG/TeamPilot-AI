import { PutCommand, QueryCommand } from "@aws-sdk/lib-dynamodb";
import { randomUUID } from "node:crypto";
import { db } from "../../shared/db.mjs";
import { bodyFrom, handle, HttpError, requiredText, response, userIdFrom } from "../../shared/http.mjs";

const tableName = process.env.ACTIVITY_TABLE;

export const handler = async (event) => handle(async () => {
  const userId = userIdFrom(event);
  const projectId = requiredText(event.pathParameters?.projectId, "El proyecto", 80);
  const userProjectId = `${userId}#${projectId}`;

  if (event.routeKey === "GET /projects/{projectId}/activity") {
    const result = await db.send(new QueryCommand({
      TableName: tableName,
      KeyConditionExpression: "userProjectId = :partition",
      ExpressionAttributeValues: { ":partition": userProjectId },
      ScanIndexForward: false,
      Limit: 100
    }));
    return response(200, { activity: result.Items ?? [] });
  }

  if (event.routeKey === "POST /projects/{projectId}/activity") {
    const body = bodyFrom(event);
    const item = {
      userProjectId,
      createdAtId: `${new Date().toISOString()}#${randomUUID()}`,
      activityId: randomUUID(),
      projectId,
      agent: requiredText(body.agent, "El agente", 80),
      text: requiredText(body.text, "La descripción", 300),
      createdAt: new Date().toISOString()
    };
    await db.send(new PutCommand({ TableName: tableName, Item: item }));
    return response(201, { activity: item });
  }

  throw new HttpError(404, "Ruta de actividad no encontrada.");
});
