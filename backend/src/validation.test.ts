import test from "node:test";
import assert from "node:assert/strict";
import type { Request, Response } from "express";
import {
  CatalogQueryDatabase, renameCategory, sampleCatalog, seedCatalog,
} from "./db/catalog-seed";
import { requireRole } from "./http/authorization";
import { escapeLikeLiteral } from "./search";
import {
  cartQuantitySchema, checkoutSchema, isAllowedStatusTransition, loginSchema, normalizePhone,
  passwordSchema, productCreateSchema, registerSchema,
} from "./validation";

test("registration normalizes email and enforces the password policy", () => {
  const parsed = registerSchema.parse({
    name: " Demo Customer ", email: "Customer@Example.test",
    phone: "+1 (202) 555-0144", password: "GoodPass1",
  });
  assert.equal(parsed.name, "Demo Customer");
  assert.equal(parsed.email, "customer@example.test");
  assert.equal(parsed.phone, "12025550144");
  assert.equal(registerSchema.safeParse({
    name: "Demo", email: "demo@example.test", phone: "2025550144", password: "lowercase1",
  }).success, false);
  assert.equal(registerSchema.safeParse({
    name: "Demo", email: "demo@example.test", phone: "2025550144", password: "GoodPass1", role: "admin",
  }).success, false);
  assert.equal(passwordSchema.safeParse("Short1A").success, false);
  assert.equal(passwordSchema.safeParse("NoNumberHere").success, false);
});

test("phone normalization is locale-neutral but bounds the digit count", () => {
  assert.equal(normalizePhone("202 555 0144"), "2025550144");
  assert.equal(normalizePhone("+1 (202) 555-0144"), "12025550144");
  assert.throws(() => normalizePhone("123"));
  assert.throws(() => normalizePhone("+1234567890123456"));
});

test("login accepts an identifier and password without exposing account-existence rules", () => {
  assert.deepEqual(loginSchema.parse({ identifier: "CUSTOMER@example.test", password: "wrong" }), {
    identifier: "CUSTOMER@example.test", password: "wrong",
  });
  assert.equal(loginSchema.safeParse({ identifier: "", password: "x" }).success, false);
});

test("checkout requires only confirmed recipient fields", () => {
  const result = checkoutSchema.parse({
    recipient: { name: "Recipient", phone: "2025550144", state: "CA", postalCode: "90210" },
  });
  assert.equal(result.recipient.phone, "2025550144");
  assert.equal(checkoutSchema.safeParse({ recipient: { name: "A", phone: "123", state: "CA", postalCode: "1" } }).success, false);
  assert.equal(checkoutSchema.safeParse({
    recipient: { name: "Recipient", phone: "2025550144", state: "CA", postalCode: "90210", street: "not in contract" },
  }).success, false);
  assert.equal(checkoutSchema.safeParse({
    recipient: { name: "Recipient", phone: "2025550144", state: "CA", postalCode: "90210" },
    payment: { cardNumber: "not collected" },
  }).success, false);
});

test("cart quantities must be positive bounded integers", () => {
  assert.deepEqual(cartQuantitySchema.parse({ quantity: 3 }), { quantity: 3 });
  assert.equal(cartQuantitySchema.safeParse({ quantity: 0 }).success, false);
  assert.equal(cartQuantitySchema.safeParse({ quantity: 1.5 }).success, false);
  assert.equal(cartQuantitySchema.safeParse({ quantity: 100 }).success, false);
});

test("product prices must be positive and limited to cents", () => {
  const valid = productCreateSchema.parse({
    name: "Product", categoryId: "9b0fbe0e-5a8e-4df4-b46f-35311eb8e85d", price: 19.99,
  });
  assert.equal(valid.price, 19.99);
  assert.equal(productCreateSchema.safeParse({
    name: "Product", categoryId: "9b0fbe0e-5a8e-4df4-b46f-35311eb8e85d", price: 0,
  }).success, false);
  assert.equal(productCreateSchema.safeParse({
    name: "Product", categoryId: "9b0fbe0e-5a8e-4df4-b46f-35311eb8e85d", price: 1.234,
  }).success, false);
});

test("proposed demo order transitions allow forward progress and terminal states", () => {
  assert.equal(isAllowedStatusTransition("pending", "processing"), true);
  assert.equal(isAllowedStatusTransition("processing", "cancelled"), true);
  assert.equal(isAllowedStatusTransition("shipped", "delivered"), true);
  assert.equal(isAllowedStatusTransition("delivered", "processing"), false);
  assert.equal(isAllowedStatusTransition("cancelled", "pending"), false);
});

test("server-side role guards separate customer and admin operations", () => {
  const guard = requireRole("admin");
  let denied: unknown;
  let passed = false;
  guard(
    { authUser: { id: "c1", name: "Customer", email: "c@example.test", phone: "1234567", role: "customer" } } as Request,
    {} as Response,
    (error?: unknown) => { denied = error; },
  );
  assert.equal((denied as { status?: number }).status, 403);
  guard(
    { authUser: { id: "a1", name: "Admin", email: "a@example.test", phone: "7654321", role: "admin" } } as Request,
    {} as Response,
    (error?: unknown) => { passed = error === undefined; },
  );
  assert.equal(passed, true);
  denied = undefined;
  guard({} as Request, {} as Response, (error?: unknown) => { denied = error; });
  assert.equal((denied as { status?: number }).status, 401);
});

test("product search escapes LIKE wildcards and escape characters literally", () => {
  assert.equal(escapeLikeLiteral("%"), "\\%");
  assert.equal(escapeLikeLiteral("_"), "\\_");
  assert.equal(escapeLikeLiteral("\\"), "\\\\");
  assert.equal(escapeLikeLiteral("sale%_\\item"), "sale\\%\\_\\\\item");
});

class InMemoryCatalogDb implements CatalogQueryDatabase {
  categories: Array<{ id: string; name: string; slug: string }> = [];
  products: Array<{ id: string; categoryId: string; slug: string; name: string }> = [];
  private nextId = 1;

  async query(sql: string, values: any[] = []): Promise<{ rows: any[] }> {
    if (sql.includes("SELECT category_id AS id")) {
      const productSlugs = values[0] as string[];
      const counts = new Map<string, number>();
      for (const product of this.products) {
        if (productSlugs.includes(product.slug)) {
          counts.set(product.categoryId, (counts.get(product.categoryId) ?? 0) + 1);
        }
      }
      const categoryId = [...counts.entries()]
        .sort((left, right) => right[1] - left[1] || left[0].localeCompare(right[0]))[0]?.[0];
      return { rows: categoryId ? [{ id: categoryId }] : [] };
    }

    if (sql.startsWith("INSERT INTO categories")) {
      const [name, slug] = values as [string, string];
      if (this.categories.some((category) => category.slug === slug)) return { rows: [] };
      const category = { id: `category-${this.nextId++}`, name, slug };
      this.categories.push(category);
      return { rows: [{ id: category.id }] };
    }

    if (sql.startsWith("SELECT id FROM categories WHERE slug")) {
      const [slug] = values as [string];
      const category = this.categories.find((candidate) => candidate.slug === slug);
      return { rows: category ? [{ id: category.id }] : [] };
    }

    if (sql.startsWith("INSERT INTO products")) {
      const [categoryId, slug, name] = values as [string, string, string];
      if (!this.products.some((product) => product.slug === slug)) {
        this.products.push({ id: `product-${this.nextId++}`, categoryId, slug, name });
      }
      return { rows: [] };
    }

    if (sql.startsWith("UPDATE categories SET name = $1")) {
      const [name, id] = values as [string, string];
      const category = this.categories.find((candidate) => candidate.id === id);
      if (!category) return { rows: [] };
      category.name = name;
      return { rows: [{ ...category }] };
    }

    throw new Error(`Unexpected seed-test query: ${sql}`);
  }
}

test("seeding reuses a sample category renamed before the fix and after future renames", async () => {
  const db = new InMemoryCatalogDb();
  await seedCatalog(db);

  const notebookSlug = "hardcover-notebook";
  const seededNotebook = db.products.find((product) => product.slug === notebookSlug);
  assert.ok(seededNotebook);
  const originalCategoryId = seededNotebook.categoryId;
  const renamedCategory = db.categories.find((category) => category.id === originalCategoryId);
  assert.ok(renamedCategory);

  // Simulate the old PATCH behavior, which changed the slug before this fix.
  renamedCategory.name = "Paper Goods";
  renamedCategory.slug = "paper-goods";
  await seedCatalog(db);

  assert.equal(db.categories.length, sampleCatalog.length);
  assert.equal(db.products.find((product) => product.slug === notebookSlug)?.categoryId, originalCategoryId);
  assert.equal(db.categories.find((category) => category.id === originalCategoryId)?.slug, "paper-goods");

  // Current category edits preserve the stable slug used by subsequent seeds.
  await renameCategory(db, originalCategoryId, "Writing Supplies");
  assert.equal(db.categories.find((category) => category.id === originalCategoryId)?.slug, "paper-goods");
  await seedCatalog(db);

  assert.equal(db.categories.length, sampleCatalog.length);
  assert.equal(db.products.length, sampleCatalog.reduce((sum, entry) => sum + entry.products.length, 0));
  assert.equal(db.products.find((product) => product.slug === notebookSlug)?.categoryId, originalCategoryId);
});
