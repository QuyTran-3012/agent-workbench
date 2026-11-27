import { defineConfig } from "prisma/config"

const isGenerate = process.argv.some(arg => arg.includes("generate"))
const databaseUrl = process.env.DATABASE_URL
const shadowDatabaseUrl = process.env.SHADOW_DATABASE_URL?.trim()

if (!databaseUrl && !isGenerate) {
  throw new Error("DATABASE_URL is required for database operations in prisma.config.ts")
}

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  datasource: {
    url: databaseUrl || "",
    ...(shadowDatabaseUrl ? { shadowDatabaseUrl } : {}),
  },
})
