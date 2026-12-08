import { GetCommand, PutCommand } from "@aws-sdk/lib-dynamodb";
import { db } from "../../shared/db.mjs";
import { bodyFrom, handle, HttpError, requiredText, response, userIdFrom } from "../../shared/http.mjs";

const tableName = process.env.WORKSPACES_TABLE;

export const handler = async (event) => handle(async () => {
  const userId = userIdFrom(event);
  if (event.routeKey === "GET /workspace") {
    const result = await db.send(new GetCommand({ TableName: tableName, Key: { userId } }));
    return response(200, result.Item ?? { userId, name: "Team workspace" });
  }
  if (event.routeKey === "PUT /workspace") {
    const body = bodyFrom(event);
    const name = requiredText(body.name, "El nombre del workspace", 80);
    const item = { userId, name, updatedAt: new Date().toISOString() };
    await db.send(new PutCommand({ TableName: tableName, Item: item }));
    return response(200, item);
  }
  throw new HttpError(404, "Ruta de workspace no encontrada.");
});
