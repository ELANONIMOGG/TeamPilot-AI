export class HttpError extends Error {
  constructor(statusCode, message) {
    super(message);
    this.statusCode = statusCode;
  }
}

export function response(statusCode, data) {
  return {
    statusCode,
    headers: { "content-type": "application/json; charset=utf-8" },
    body: JSON.stringify(data)
  };
}

export function userIdFrom(event) {
  const userId = event.requestContext?.authorizer?.jwt?.claims?.sub;
  if (!userId) throw new HttpError(401, "Se requiere una sesión autenticada.");
  return userId;
}

export function bodyFrom(event) {
  try {
    return event.body ? JSON.parse(event.body) : {};
  } catch {
    throw new HttpError(400, "El cuerpo de la solicitud debe ser JSON válido.");
  }
}

export async function handle(handler) {
  try {
    return await handler();
  } catch (error) {
    console.error("Service request failed", error);
    const statusCode = error instanceof HttpError ? error.statusCode : 500;
    return response(statusCode, {
      message: statusCode === 500 ? "Ocurrió un error interno del servicio." : error.message
    });
  }
}

export function requiredText(value, field, maxLength = 400) {
  if (typeof value !== "string" || !value.trim() || value.trim().length > maxLength) {
    throw new HttpError(400, `${field} es obligatorio y debe tener hasta ${maxLength} caracteres.`);
  }
  return value.trim();
}
