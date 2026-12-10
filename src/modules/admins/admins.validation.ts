import { z } from "zod";
import { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from "../../lib/password";

export const createAdminBodySchema = z
  .object({
    name: z.string().trim().min(1).max(100).meta({ example: "Rahim" }),
    email: z.email().trim().toLowerCase().meta({ example: "rahim@example.com" }),
    password: z.string().min(MIN_PASSWORD_LENGTH).max(MAX_PASSWORD_LENGTH),
  })
  .meta({ id: "CreateAdminBody" });

export const adminIdParamsSchema = z.object({ id: z.string().min(1) });

export const updateAdminStatusBodySchema = z
  .object({
    status: z.enum(["APPROVED", "DISABLED"]).meta({ description: "DISABLED stops the admin from logging in" }),
  })
  .meta({ id: "UpdateAdminStatusBody" });

export const adminSchema = z
  .object({
    id: z.string(),
    name: z.string(),
    email: z.string(),
    status: z.enum(["APPROVED", "DISABLED"]),
    createdAt: z.date().meta({ type: "string", format: "date-time" }),
  })
  .meta({ id: "Admin" });

export type CreateAdminBody = z.infer<typeof createAdminBodySchema>;
export type UpdateAdminStatusBody = z.infer<typeof updateAdminStatusBodySchema>;
