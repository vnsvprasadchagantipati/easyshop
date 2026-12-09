import "dotenv/config";
import bcrypt from "bcryptjs";
import { pool } from "../db/pool";
import { normalizePhone, passwordSchema } from "../validation";

async function bootstrap(): Promise<void> {
  const name = process.env.BOOTSTRAP_ADMIN_NAME?.trim();
  const rawEmail = process.env.BOOTSTRAP_ADMIN_EMAIL?.trim();
  const rawPhone = process.env.BOOTSTRAP_ADMIN_PHONE?.trim();
  const password = process.env.BOOTSTRAP_ADMIN_PASSWORD;
  if (!name || !rawEmail || !rawPhone || !password) {
    throw new Error("Set BOOTSTRAP_ADMIN_NAME, BOOTSTRAP_ADMIN_EMAIL, BOOTSTRAP_ADMIN_PHONE, and BOOTSTRAP_ADMIN_PASSWORD for this one-time command.");
  }
  if (name.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)) {
    throw new Error("Admin name or email is invalid.");
  }
  passwordSchema.parse(password);
  const email = rawEmail.toLowerCase();
  const phone = normalizePhone(rawPhone);
  const existing = await pool.query("SELECT id FROM users WHERE email = $1 OR phone = $2", [email, phone]);
  if (existing.rowCount) throw new Error("An account already uses this email or phone; bootstrap will not alter existing accounts.");

  const passwordHash = await bcrypt.hash(password, 12);
  await pool.query(
    `INSERT INTO users (name, email, phone, password_hash, role)
     VALUES ($1, $2, $3, $4, 'admin')`,
    [name, email, phone, passwordHash],
  );
  console.log("Admin account created. Remove the bootstrap credentials from the environment.");
}

bootstrap()
  .catch((error: unknown) => {
    console.error("Admin bootstrap failed:", error instanceof Error ? error.message : "Unexpected error.");
    process.exitCode = 1;
  })
  .finally(() => pool.end());
