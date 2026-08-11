import { defineConfig } from "prisma/config";
import "dotenv/config";

const url = process.env.DATABASE_URL || "file:dev.db";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  // Use the older engine for broadest compatibility
  engine: "classic",
  datasource: { url },
});
