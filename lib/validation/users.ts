import { z } from "zod";

import { emailSchema, passwordSchema } from "./auth";

const phoneSchema = z
  .string()
  .trim()
  .max(30, "Phone number is too long.")
  .regex(/^[0-9+()\-\s]*$/, "Phone number contains invalid characters.")
  .optional()
  .or(z.literal(""));

export const roleIdsSchema = z
  .array(z.string().uuid("Select a valid role."))
  .min(1, "Assign at least one role.")
  .max(10, "Too many roles selected.");

export const createUserSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, "Enter the user's full name.")
    .max(120, "Name is too long."),
  email: emailSchema,
  phone: phoneSchema,
  password: passwordSchema,
  roleIds: roleIdsSchema,
});

export const createRestrictedUserSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, "Enter the user's full name.")
    .max(120, "Name is too long."),
  email: emailSchema,
  phone: phoneSchema,
  password: passwordSchema,
  cellName: z
    .string()
    .trim()
    .max(120, "Cell name is too long.")
    .refine(
      (value) => value === "" || value.length >= 2,
      "Enter a cell name of at least 2 characters.",
    )
    .optional(),
});

export const updateUserSchema = z.object({
  userId: z.string().uuid("Invalid user reference."),
  fullName: z
    .string()
    .trim()
    .min(2, "Enter the user's full name.")
    .max(120, "Name is too long."),
  phone: phoneSchema,
  accountStatus: z.enum(["active", "suspended"]),
  roleIds: roleIdsSchema,
});

export const rolePermissionUpdateSchema = z.object({
  roleId: z.string().uuid("Invalid role reference."),
  permissionIds: z
    .array(z.string().uuid("Invalid permission reference."))
    .max(200, "Too many permissions selected."),
});

export type CreateUserInput = z.infer<typeof createUserSchema>;
export type CreateRestrictedUserInput = z.infer<typeof createRestrictedUserSchema>;
export type UpdateUserInput = z.infer<typeof updateUserSchema>;
export type RolePermissionUpdateInput = z.infer<typeof rolePermissionUpdateSchema>;
