import type { RequestHandler } from "express";
import { ApiError } from "./errors";

export function requireRole(role: "customer" | "admin"): RequestHandler {
  return (req, _res, next) => {
    if (!req.authUser) {
      next(new ApiError(401, "UNAUTHENTICATED", "Authentication is required."));
      return;
    }
    if (req.authUser.role !== role) {
      next(new ApiError(403, "FORBIDDEN", `${role === "admin" ? "Administrator" : "Customer"} access is required.`));
      return;
    }
    next();
  };
}
