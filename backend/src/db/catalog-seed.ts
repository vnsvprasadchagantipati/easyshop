import { slugify } from "../validation";

export const sampleCatalog = [
  { category: "Home & Living", products: [
    { name: "Ceramic Desk Planter", description: "A compact glazed planter for a desk or shelf.", price: "18.50" },
    { name: "Linen Cushion Cover", description: "Soft woven cushion cover for everyday use.", price: "24.00" },
  ] },
  { category: "Accessories", products: [
    { name: "Canvas Everyday Tote", description: "Reusable canvas tote with reinforced handles.", price: "16.75" },
    { name: "Insulated Travel Bottle", description: "Reusable bottle for hot or cold drinks.", price: "29.90" },
  ] },
  { category: "Stationery", products: [
    { name: "Hardcover Notebook", description: "Lay-flat notebook with 160 ruled pages.", price: "12.00" },
  ] },
];

type Queryable = {
  query: (text: string, values?: any[]) => Promise<{ rows: any[] }>;
};

export async function seedCatalog(db: Queryable): Promise<void> {
  for (const entry of sampleCatalog) {
    const categorySlug = slugify(entry.category);
    const productSlugs = entry.products.map((product) => slugify(product.name));

    // Product slugs are stable even if an administrator renamed the category
    // and changed its slug before this seed logic existed.
    const associatedCategory = await db.query(
      `SELECT category_id AS id
         FROM products
        WHERE slug = ANY($1::text[])
        GROUP BY category_id
        ORDER BY count(*) DESC, category_id
        LIMIT 1`,
      [productSlugs],
    );

    let category = associatedCategory.rows[0];
    if (!category) {
      const insertedCategory = await db.query(
        `INSERT INTO categories (name, slug) VALUES ($1, $2)
         ON CONFLICT (slug) DO NOTHING
         RETURNING id`,
        [entry.category, categorySlug],
      );
      category = insertedCategory.rows[0] ?? (await db.query(
        "SELECT id FROM categories WHERE slug = $1", [categorySlug],
      )).rows[0];
    }

    if (!category) throw new Error(`Could not resolve seeded category ${entry.category}.`);

    for (const item of entry.products) {
      await db.query(
        `INSERT INTO products (category_id, slug, name, description, price)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (slug) DO NOTHING`,
        [category.id, slugify(item.name), item.name, item.description, item.price],
      );
    }
  }
}

/**
 * Category slugs are stable identifiers. Renaming a category changes only its
 * display name so future seed runs can continue to find it by its stable key.
 */
export function renameCategory(db: Queryable, categoryId: string, name: string) {
  return db.query(
    `UPDATE categories SET name = $1, updated_at = now()
      WHERE id = $2
      RETURNING id, name, slug, created_at AS "createdAt", updated_at AS "updatedAt"`,
    [name, categoryId],
  );
}

export type CatalogQueryDatabase = Queryable;
