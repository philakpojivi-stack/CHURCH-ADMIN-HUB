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

export const MINISTRY_ACCOUNT_TYPE_VALUES = [
  "cell_leader",
  "cell_ministry_manager",
  "discipleship_foundation_manager",
] as const;

export type MinistryAccountType = (typeof MINISTRY_ACCOUNT_TYPE_VALUES)[number];

export const MINISTRY_ACCOUNT_TYPE_OPTIONS: {
  value: MinistryAccountType;
  label: string;
  roleName: string;
  description: string;
}[] = [
  {
    value: "cell_leader",
    label: "Cell Leader",
    roleName: "Cell Leader",
    description:
      "Own cell plus Evangelism, Baptism and Discipleship Schools. Registers own cell members for Baptism candidates and Discipleship Schools enrolment. No administrator, People, Attendance, User Management or Settings access.",
  },
  {
    value: "cell_ministry_manager",
    label: "Cell Ministry Manager",
    roleName: "Cell Ministry Manager",
    description:
      "Cell Ministry only for every cell: view and manage cells, members, confirmations, verifications and attendance summaries. No access to any other module.",
  },
  {
    value: "discipleship_foundation_manager",
    label: "Discipleship & Foundation School Manager",
    roleName: "Discipleship and Foundation School Manager",
    description:
      "Oversees Discipleship Schools, Baptism and Evangelism, registers cell members for New Members School, Foundation School, School of Discipleship and Baptism, and tracks their completion. No People, Attendance, User Management or Settings access.",
  },
];

export const createRestrictedUserSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, "Enter the user's full name.")
    .max(120, "Name is too long."),
  email: emailSchema,
  phone: phoneSchema,
  password: passwordSchema,
  accountType: z
    .enum(MINISTRY_ACCOUNT_TYPE_VALUES)
    .optional()
    .default("cell_leader"),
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
export type CreateRestrictedUserInput = z.input<typeof createRestrictedUserSchema>;
export type UpdateUserInput = z.infer<typeof updateUserSchema>;
export type RolePermissionUpdateInput = z.infer<typeof rolePermissionUpdateSchema>;
