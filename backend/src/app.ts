import "dotenv/config";
import express, { type RequestHandler } from "express";
import cookieParser from "cookie-parser";
import cors from "cors";
import { apiRouter } from "./routes";
import { ApiError, errorHandler, requestId } from "./http/errors";

export const app = express();
app.disable("x-powered-by");
app.use((_req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Cache-Control", "no-store");
  next();
});
app.use(requestId);
const allowedOrigin = process.env.APP_ORIGIN;
if (allowedOrigin) {
  app.use(cors({
    origin: allowedOrigin,
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type"],
  }));
}
app.use(express.json({ limit: "64kb", strict: true }));
app.use(cookieParser());

const originGuard: RequestHandler = (req, _res, next) => {
  if (!["POST", "PUT", "PATCH", "DELETE"].includes(req.method)) {
    next();
    return;
  }
  const origin = req.get("origin");
  if (!origin) {
    next();
    return;
  }
  const expected = process.env.APP_ORIGIN;
  if (!expected || origin !== expected) {
    next(new ApiError(403, "ORIGIN_FORBIDDEN", "Request origin is not allowed."));
    return;
  }
  next();
};

app.use("/api/v1", originGuard, apiRouter);
app.get("/health", (_req, res) => res.status(200).json({ data: { status: "ok" } }));
app.use((_req, _res, next) => next(new ApiError(404, "NOT_FOUND", "Route not found.")));
app.use(errorHandler);
