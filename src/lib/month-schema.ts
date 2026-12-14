import { z } from "zod";

// A month as text like "2026-12". Rent charges, utility bills and reports all use it.
export const monthSchema = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Month must look like 2026-12")
  .meta({ example: "2026-12" });
