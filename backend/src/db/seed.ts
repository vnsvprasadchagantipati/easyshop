import "dotenv/config";
import { pool } from "./pool";
import { seedCatalog } from "./catalog-seed";

async function seed(): Promise<void> {
  await seedCatalog({
    query: (text, values) => pool.query(text, values),
  });
  console.log("Sample catalog seeded (existing rows and admin edits were left unchanged).");
}

seed()
  .catch((error: unknown) => {
    console.error("Catalog seed failed:", error);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
