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

/**
 * Registration scope for Baptism candidates and Foundation School students.
 * Roles that can open the central People register may register any active
 * person; restricted ministry roles may only register people linked to a Cell
 * Ministry member in a cell they can access (Cell Leaders: own cell,
 * Discipleship and Foundation School Manager: every cell).
 */
export function canRegisterMinistryPerson(
  subject: PermissionSubject,
  options: { linkedToAccessibleCell: boolean },
): boolean {
  return hasPermission(subject, "people.view") || options.linkedToAccessibleCell;
}
