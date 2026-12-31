"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Lock, Save, ShieldCheck } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  SUPER_ADMIN_ROLE_NAME,
  groupPermissionsByModule,
} from "@/lib/access";
import type {
  PermissionOption,
  RolePermissionMatrix,
} from "@/lib/users-types";
import { cn } from "@/lib/utils";
import { saveRolePermissionsAction } from "@/server/actions/access";

function toDraft(roles: RolePermissionMatrix[]): Record<string, string[]> {
  return Object.fromEntries(
    roles.map((role) => [role.id, [...role.permissionIds]]),
  );
}

function sameSet(a: readonly string[], b: readonly string[]): boolean {
  if (a.length !== b.length) return false;
  const set = new Set(a);
  return b.every((value) => set.has(value));
}

export function PermissionMatrix({
  roles,
  permissions,
  canConfigure,
}: {
  roles: RolePermissionMatrix[];
  permissions: PermissionOption[];
  canConfigure: boolean;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [selectedRoleId, setSelectedRoleId] = useState(roles[0]?.id ?? "");
  const [draft, setDraft] = useState<Record<string, string[]>>(() =>
    toDraft(roles),
  );

  const groups = useMemo(
    () => groupPermissionsByModule(permissions),
    [permissions],
  );
  const selectedRole =
    roles.find((role) => role.id === selectedRoleId) ?? roles[0] ?? null;

  if (!selectedRole) {
    return (
      <Card className="shadow-sm">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <ShieldCheck className="size-4 text-brand-purple" />
            Permission matrix
          </CardTitle>
          <CardDescription>No roles are configured.</CardDescription>
        </CardHeader>
      </Card>
    );
  }

  const selectedIds = draft[selectedRole.id] ?? [];
  const selectedSet = new Set(selectedIds);
  const locked =
    !canConfigure || selectedRole.name === SUPER_ADMIN_ROLE_NAME;
  const dirty = !sameSet(selectedIds, selectedRole.permissionIds);

  function toggle(permissionId: string, checked: boolean) {
    if (locked) return;
    setDraft((current) => {
      const next = new Set(current[selectedRole.id] ?? []);
      if (checked) next.add(permissionId);
      else next.delete(permissionId);
      return { ...current, [selectedRole.id]: [...next] };
    });
  }

  function toggleModule(modulePermissionIds: string[], checked: boolean) {
    if (locked) return;
    setDraft((current) => {
      const next = new Set(current[selectedRole.id] ?? []);
      for (const id of modulePermissionIds) {
        if (checked) next.add(id);
        else next.delete(id);
      }
      return { ...current, [selectedRole.id]: [...next] };
    });
  }

  function resetSelected() {
    setDraft((current) => ({
      ...current,
      [selectedRole.id]: [...selectedRole.permissionIds],
    }));
  }

  function save() {
    if (locked || !dirty) return;
    const roleId = selectedRole.id;
    const permissionIds = draft[roleId] ?? [];
    startTransition(async () => {
      const result = await saveRolePermissionsAction({ roleId, permissionIds });
      if (!result.ok) {
        toast.error(result.message);
        return;
      }
      toast.success(result.message ?? "Permissions updated.");
      router.refresh();
    });
  }

  return (
    <Card className="shadow-sm">
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <CardTitle className="flex items-center gap-2 text-base">
              <ShieldCheck className="size-4 text-brand-purple" />
              Roles & permission matrix
            </CardTitle>
            <CardDescription>
              Choose a role and tick the permissions it should grant. Changes are
              captured in the audit log. The Super Administrator role always
              keeps every permission and is locked.
            </CardDescription>
          </div>
          {!canConfigure ? (
            <Badge
              variant="secondary"
              className="border border-amber-200 bg-amber-50 font-medium text-amber-800"
            >
              <Lock className="size-3" />
              View only · needs system.configure
            </Badge>
          ) : null}
        </div>
      </CardHeader>
      <CardContent className="space-y-5">
        <div
          className="flex flex-wrap gap-1.5"
          role="tablist"
          aria-label="Roles"
        >
          {roles.map((role) => {
            const active = role.id === selectedRole.id;
            const count = (draft[role.id] ?? []).length;
            return (
              <button
                key={role.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSelectedRoleId(role.id)}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
                  active
                    ? "border-primary bg-primary text-primary-foreground shadow-sm"
                    : "border-border bg-white text-muted-foreground hover:border-primary/30 hover:text-foreground",
                )}
              >
                {role.name}
                <span
                  className={cn(
                    "rounded-full px-1.5 py-px text-[10px] font-semibold",
                    active
                      ? "bg-white/20 text-white"
                      : "bg-muted text-muted-foreground",
                  )}
                >
                  {count}/{permissions.length}
                </span>
                {role.name === SUPER_ADMIN_ROLE_NAME ? (
                  <Lock className="size-3" />
                ) : null}
              </button>
            );
          })}
        </div>

        <div className="rounded-lg border border-border/70 bg-muted/30 p-3">
          <p className="text-sm font-medium text-foreground">
            {selectedRole.name}
          </p>
          <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
            {selectedRole.description ??
              "No description has been provided for this role."}
          </p>
          {selectedRole.name === SUPER_ADMIN_ROLE_NAME ? (
            <p className="mt-2 text-xs font-medium text-brand-purple">
              Locked to full access: this role always has all{" "}
              {permissions.length} permissions.
            </p>
          ) : null}
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          {groups.map((group) => {
            const groupIds = group.permissions.map((permission) => permission.id);
            const grantedCount = groupIds.filter((id) =>
              selectedSet.has(id),
            ).length;
            const allGranted = grantedCount === groupIds.length;
            return (
              <section
                key={group.module}
                className="rounded-xl border border-border/80 bg-white p-4"
              >
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-foreground">
                      {group.label}
                    </h3>
                    <p className="text-[11px] text-muted-foreground">
                      {grantedCount} of {groupIds.length} granted
                    </p>
                  </div>
                  {!locked ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-7 px-2 text-xs"
                      onClick={() => toggleModule(groupIds, !allGranted)}
                    >
                      {allGranted ? "Clear module" : "Select module"}
                    </Button>
                  ) : null}
                </div>
                <ul className="space-y-2.5">
                  {group.permissions.map((permission) => {
                    const id = `perm-${selectedRole.id}-${permission.id}`;
                    const checked = selectedSet.has(permission.id);
                    return (
                      <li key={permission.id} className="flex items-start gap-2.5">
                        <Checkbox
                          id={id}
                          checked={checked}
                          disabled={locked}
                          onCheckedChange={(value) =>
                            toggle(permission.id, value === true)
                          }
                          className="mt-0.5"
                        />
                        <label htmlFor={id} className="min-w-0 cursor-pointer">
                          <span className="block font-mono text-xs font-medium text-foreground">
                            {permission.key}
                          </span>
                          {permission.description ? (
                            <span className="mt-0.5 block text-xs leading-snug text-muted-foreground">
                              {permission.description}
                            </span>
                          ) : null}
                        </label>
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}
        </div>

        {canConfigure && selectedRole.name !== SUPER_ADMIN_ROLE_NAME ? (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/70 pt-4">
            <p className="text-xs text-muted-foreground">
              {dirty
                ? "You have unsaved changes for this role."
                : "No unsaved changes for this role."}
            </p>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={resetSelected}
                disabled={!dirty || isPending}
              >
                Reset
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={save}
                disabled={!dirty || isPending}
              >
                {isPending ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <Save className="size-3.5" />
                )}
                Save permissions
              </Button>
            </div>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
