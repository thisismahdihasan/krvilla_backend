import { defineConfig, env } from "prisma/config";

// Prisma reads the database address from the DATABASE_URL environment variable.
export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  datasource: {
    url: env("DATABASE_URL"),
  },
});
