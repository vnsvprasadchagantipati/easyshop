import { createHmac, randomBytes } from "node:crypto";
import type { RequestHandler } from "express";
import { pool } from "../db/pool";
import { ApiError } from "./errors";
import { requireRole } from "./authorization";
import type { AuthenticatedUser } from "./auth-types";

export const SESSION_COOKIE = "easyshop_session";
export const SESSION_DURATION_MS = 7 * 24 * 60 * 60 * 1000;

function sessionSecret(): string {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("SESSION_SECRET must contain at least 32 characters.");
  }
  return secret;
}

export function hashSessionToken(token: string): string {
  return createHmac("sha256", sessionSecret()).update(token).digest("hex");
}

export function createSessionToken(): string {
  return randomBytes(32).toString("base64url");
}

export function sessionCookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production" || process.env.SESSION_COOKIE_SECURE === "true",
    sameSite: "strict" as const,
    path: "/api/v1",
    maxAge: SESSION_DURATION_MS,
  };
}

export const requireAuth: RequestHandler = (req, _res, next) => {
  const token = req.cookies?.[SESSION_COOKIE] as string | undefined;
  if (!token || token.length > 128) {
    next(new ApiError(401, "UNAUTHENTICATED", "Authentication is required."));
    return;
  }
  pool.query(
    `SELECT u.id, u.name, u.email, u.phone, u.role
       FROM sessions s JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = $1 AND s.expires_at > now()`,
    [hashSessionToken(token)],
  ).then((result) => {
    if (!result.rows[0]) {
      next(new ApiError(401, "UNAUTHENTICATED", "Authentication is required."));
      return;
    }
    req.authUser = result.rows[0] as AuthenticatedUser;
    next();
  }).catch(next);
};

export const requireCustomer = requireRole("customer");
export const requireAdmin = requireRole("admin");
