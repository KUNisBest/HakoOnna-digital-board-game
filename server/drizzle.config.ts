import { defineConfig } from "drizzle-kit";

export default defineConfig({
  dialect: "sqlite",
  schema: "./src/persistence/schema.ts",
  out: "./migrations",
  dbCredentials: {
    url: "./data/hako-onna.sqlite",
  },
  strict: true,
  verbose: true,
});
