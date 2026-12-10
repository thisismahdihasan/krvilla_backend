import { z } from "zod";
import { MAX_PASSWORD_LENGTH } from "../../lib/password";

export const loginBodySchema = z
  .object({
    email: z.email().trim().toLowerCase().meta({ example: "owner@example.com" }),
    // No minimum here: a wrong short password should get the same "wrong email or password" answer
    password: z.string().min(1).max(MAX_PASSWORD_LENGTH),
  })
  .meta({ id: "LoginBody" });

export const roleSchema = z.enum(["SUPER_ADMIN", "ADMIN"]).meta({ id: "AdminRole" });

export const currentUserSchema = z
  .object({
    id: z.string(),
    email: z.string(),
    name: z.string(),
    role: roleSchema,
  })
  .meta({ id: "CurrentUser" });

export type LoginBody = z.infer<typeof loginBodySchema>;
export type CurrentUser = z.infer<typeof currentUserSchema>;
