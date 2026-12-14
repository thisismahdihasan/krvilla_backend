import { z } from "zod";
import { newPasswordSchema } from "../auth/auth.validation";

export const createAdminBodySchema = z
  .object({
    name: z.string().trim().min(1).max(100).meta({ example: "Rahim" }),
    email: z.email().trim().toLowerCase().meta({ example: "rahim@example.com" }),
    password: newPasswordSchema.meta({ description: "The first password. The admin must change it at their first login." }),
  })
  .meta({ id: "CreateAdminBody" });

export const adminIdParamsSchema = z.object({ id: z.string().min(1) });

export const updateAdminStatusBodySchema = z
  .object({
    status: z.enum(["APPROVED", "DISABLED"]).meta({ description: "DISABLED stops the admin from logging in" }),
  })
  .meta({ id: "UpdateAdminStatusBody" });

export const temporaryPasswordBodySchema = z
  .object({
    temporaryPassword: newPasswordSchema.meta({ description: "Give it to the admin. They must change it at their next login." }),
  })
  .meta({ id: "TemporaryPasswordBody" });

export const adminSchema = z
  .object({
    id: z.string(),
    name: z.string(),
    email: z.string(),
    status: z.enum(["APPROVED", "DISABLED"]),
    mustChangePassword: z.boolean().meta({ description: "True until the admin replaces the password the super admin chose" }),
    createdAt: z.date().meta({ type: "string", format: "date-time" }),
  })
  .meta({ id: "Admin" });

export type CreateAdminBody = z.infer<typeof createAdminBodySchema>;
export type UpdateAdminStatusBody = z.infer<typeof updateAdminStatusBodySchema>;
export type TemporaryPasswordBody = z.infer<typeof temporaryPasswordBodySchema>;
