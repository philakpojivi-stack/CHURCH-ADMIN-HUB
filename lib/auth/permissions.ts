import { DISCIPLESHIP_SCHOOL_MANAGER_ROLE_NAME } from "@/lib/access";

import type { AppUser } from "./types";

type PermissionSubject = Pick<AppUser, "permissions">;
type RoleSubject = Pick<AppUser, "roles">;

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

export function hasRole(subject: RoleSubject, roleName: string): boolean {
  return subject.roles.some((role) => role.name === roleName);
}

export function isDiscipleshipSchoolManager(subject: RoleSubject): boolean {
  return hasRole(subject, DISCIPLESHIP_SCHOOL_MANAGER_ROLE_NAME);
}

/**
 * Confirming student enrolments submitted by Cell Leaders is reserved for the
 * Discipleship and Foundation School Manager.
 */
export function canConfirmStudentEnrolment(
  subject: PermissionSubject & RoleSubject,
): boolean {
  return (
    hasPermission(subject, "foundation_school.manage_students") &&
    isDiscipleshipSchoolManager(subject)
  );
}

/**
 * Creating and editing Discipleship School classes and lessons is reserved
 * for the Discipleship and Foundation School Manager role.
 */
export function canManageDiscipleshipClasses(
  subject: PermissionSubject & RoleSubject,
): boolean {
  return (
    hasPermission(subject, "foundation_school.manage_classes") &&
    isDiscipleshipSchoolManager(subject)
  );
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
