import type { ErrorRequestHandler, RequestHandler } from "express";
import { randomUUID } from "node:crypto";
import { ZodError } from "zod";

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly fields?: Record<string, string>,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export function asyncRoute(
  handler: (req: Parameters<RequestHandler>[0], res: Parameters<RequestHandler>[1], next: Parameters<RequestHandler>[2]) => Promise<unknown>,
): RequestHandler {
  return (req, res, next) => {
    Promise.resolve(handler(req, res, next)).catch(next);
  };
}

export const requestId: RequestHandler = (req, res, next) => {
  const id = randomUUID();
  res.locals.requestId = id;
  res.setHeader("X-Request-Id", id);
  next();
};

export const errorHandler: ErrorRequestHandler = (error: unknown, _req, res, _next) => {
  const requestIdValue = res.locals.requestId as string | undefined;
  if (error instanceof ApiError) {
    res.status(error.status).json({
      error: {
        code: error.code,
        message: error.message,
        ...(error.fields ? { fields: error.fields } : {}),
        ...(requestIdValue ? { requestId: requestIdValue } : {}),
      },
    });
    return;
  }

  if (error instanceof ZodError) {
    const fields: Record<string, string> = {};
    for (const issue of error.issues) {
      const key = issue.path.join(".") || "request";
      if (!fields[key]) fields[key] = issue.message;
    }
    res.status(422).json({
      error: { code: "VALIDATION_ERROR", message: "Request validation failed.", fields, ...(requestIdValue ? { requestId: requestIdValue } : {}) },
    });
    return;
  }

  const pgCode = (error as { code?: string })?.code;
  if (pgCode === "23505") {
    res.status(409).json({
      error: { code: "CONFLICT", message: "A resource with these details already exists.", ...(requestIdValue ? { requestId: requestIdValue } : {}) },
    });
    return;
  }
  if (pgCode === "23503") {
    res.status(404).json({
      error: { code: "NOT_FOUND", message: "A referenced resource was not found.", ...(requestIdValue ? { requestId: requestIdValue } : {}) },
    });
    return;
  }

  if ((error as { type?: string })?.type === "entity.parse.failed") {
    res.status(400).json({
      error: { code: "BAD_REQUEST", message: "Malformed JSON request body.", ...(requestIdValue ? { requestId: requestIdValue } : {}) },
    });
    return;
  }
  if ((error as { type?: string })?.type === "entity.too.large") {
    res.status(413).json({
      error: { code: "PAYLOAD_TOO_LARGE", message: "Request body exceeds the allowed size.", ...(requestIdValue ? { requestId: requestIdValue } : {}) },
    });
    return;
  }

  console.error("Unhandled API error", { requestId: requestIdValue, error });
  res.status(500).json({
    error: { code: "INTERNAL_ERROR", message: "An unexpected error occurred.", ...(requestIdValue ? { requestId: requestIdValue } : {}) },
  });
};

export function assertFound<T>(value: T | null | undefined, message = "Resource not found."): T {
  if (value === null || value === undefined) throw new ApiError(404, "NOT_FOUND", message);
  return value;
}

export function validate<T>(schema: { parse(value: unknown): T }, value: unknown): T {
  return schema.parse(value);
}
