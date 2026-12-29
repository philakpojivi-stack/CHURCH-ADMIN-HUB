import type { AppUser } from "./types";

type PermissionSubject = Pick<AppUser, "permissions">;

export function hasPermission(
  subject: PermissionSubject,
  permission: string,
): boolean {
  return subject.permissions.includes(permission);
}

export function hasAnyPermission(
  subject: PermissionSubject,
  permissions: readonly string[],
): boolean {
  return permissions.some((permission) => subject.permissions.includes(permission));
}

export function hasAllPermissions(
  subject: PermissionSubject,
  permissions: readonly string[],
): boolean {
  return permissions.every((permission) => subject.permissions.includes(permission));
}
