import { z } from "zod";

const trimmed = (maximum: number) => z.string().trim().min(1).max(maximum);

export function normalizePhone(value: string): string {
  const source = value.trim();
  const digits = source.replace(/\D/g, "");
  const plusCount = (source.match(/\+/g) ?? []).length;
  if (digits.length < 7 || digits.length > 15 || !/^[+\d\s().-]+$/.test(source) ||
      plusCount > 1 || (plusCount === 1 && !source.startsWith("+"))) {
    throw new Error("Phone number must contain 7 to 15 digits.");
  }
  return digits;
}

export const phoneSchema = z.string().trim().min(1).max(32).transform((value, context) => {
  try {
    return normalizePhone(value);
  } catch (error) {
    context.addIssue({ code: "custom", message: error instanceof Error ? error.message : "Invalid phone number." });
    return z.NEVER;
  }
});

export const passwordSchema = z.string()
  .min(8, "Password must be at least 8 characters.")
  .max(128, "Password must be at most 128 characters.")
  .regex(/[A-Z]/, "Password must contain an uppercase letter.")
  .regex(/[a-z]/, "Password must contain a lowercase letter.")
  .regex(/[0-9]/, "Password must contain a number.");

export const registerSchema = z.object({
  name: trimmed(120),
  email: z.string().trim().email().max(254).transform((email) => email.toLowerCase()),
  phone: phoneSchema,
  password: passwordSchema,
}).strict();

export const loginSchema = z.object({
  identifier: z.string().trim().min(1).max(254),
  password: z.string().min(1).max(128),
}).strict();

export const categoryCreateSchema = z.object({ name: trimmed(100) }).strict();
export const categoryPatchSchema = categoryCreateSchema;

export const productCreateSchema = z.object({
  name: trimmed(140),
  categoryId: z.string().uuid(),
  description: z.string().trim().max(2000).optional().nullable(),
  price: z.number().positive().max(9999999999.99).refine(
    (value) => Math.abs(value * 100 - Math.round(value * 100)) < 1e-8,
    "Price may have at most 2 decimal places.",
  ),
}).strict();
export const productPatchSchema = productCreateSchema.partial().refine((value) => Object.keys(value).length > 0, "Provide at least one editable field.");

export const cartQuantitySchema = z.object({ quantity: z.number().int().min(1).max(99) }).strict();

export const checkoutSchema = z.object({
  recipient: z.object({
    name: trimmed(120),
    phone: phoneSchema,
    state: trimmed(100),
    postalCode: z.string().trim().min(1).max(24),
  }).strict(),
}).strict();

export const orderStatusSchema = z.object({
  status: z.enum(["pending", "processing", "shipped", "delivered", "cancelled"]),
}).strict();

export function slugify(value: string): string {
  const slug = value.normalize("NFKD").toLowerCase().replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 100);
  return slug || "item";
}

export const ORDER_STATUSES = ["pending", "processing", "shipped", "delivered", "cancelled"] as const;
export type OrderStatus = typeof ORDER_STATUSES[number];

export function isAllowedStatusTransition(from: OrderStatus, to: OrderStatus): boolean {
  const transitions: Record<OrderStatus, readonly OrderStatus[]> = {
    pending: ["processing", "cancelled"],
    processing: ["shipped", "cancelled"],
    shipped: ["delivered"],
    delivered: [],
    cancelled: [],
  };
  return from === to || transitions[from].includes(to);
}
