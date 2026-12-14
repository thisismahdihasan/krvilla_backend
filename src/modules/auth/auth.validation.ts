import { z } from "zod";
import { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from "../../lib/password";

export const loginBodySchema = z
  .object({
    email: z.email().trim().toLowerCase().meta({ example: "owner@example.com" }),
    // No minimum here: a wrong short password should get the same "wrong email or password" answer
    password: z.string().min(1).max(MAX_PASSWORD_LENGTH),
  })
  .meta({ id: "LoginBody" });

// The rule for every password a person chooses (also used for new admins and temporary passwords)
export const newPasswordSchema = z.string().min(MIN_PASSWORD_LENGTH).max(MAX_PASSWORD_LENGTH).meta({
  description: `${MIN_PASSWORD_LENGTH} to ${MAX_PASSWORD_LENGTH} characters`,
});

export const changePasswordBodySchema = z
  .object({
    currentPassword: z.string().min(1).max(MAX_PASSWORD_LENGTH),
    newPassword: newPasswordSchema,
  })
  .refine((body) => body.newPassword !== body.currentPassword, {
    message: "The new password must be different from the current one",
    path: ["newPassword"],
  })
  .meta({ id: "ChangePasswordBody" });

export const roleSchema = z.enum(["SUPER_ADMIN", "ADMIN"]).meta({ id: "AdminRole" });

export const currentUserSchema = z
  .object({
    id: z.string(),
    email: z.string(),
    name: z.string(),
    role: roleSchema,
    mustChangePassword: z.boolean().meta({
      description: "True after the super admin chose the password. Only change-password, me and logout work until it is changed.",
    }),
  })
  .meta({ id: "CurrentUser" });

export type LoginBody = z.infer<typeof loginBodySchema>;
export type ChangePasswordBody = z.infer<typeof changePasswordBodySchema>;
export type CurrentUser = z.infer<typeof currentUserSchema>;
