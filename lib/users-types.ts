import type { AccountStatus } from "@/lib/auth/types";

export type AdminUserRow = {
  id: string;
  fullName: string;
  email: string;
  phone: string | null;
  accountStatus: AccountStatus;
  lastLoginAt: string | null;
  createdAt: string;
  roles: { id: string; name: string }[];
  cellNames: string[];
};

export type RoleOption = {
  id: string;
  name: string;
  description: string | null;
};

export type PermissionOption = {
  id: string;
  key: string;
  module: string;
  description: string | null;
};

export type RolePermissionMatrix = {
  id: string;
  name: string;
  description: string | null;
  isSystemRole: boolean;
  permissionIds: string[];
};
