"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, useWatch, type UseFormRegisterReturn } from "react-hook-form";
import { Loader2, Pencil, Plus, ShieldCheck, UserPlus } from "lucide-react";
import { toast } from "sonner";

import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatDateTime, getInitials } from "@/lib/format";
import type { AdminUserRow, RoleOption } from "@/lib/users-types";
import { cn } from "@/lib/utils";
import {
  createRestrictedUserSchema,
  createUserSchema,
  MINISTRY_ACCOUNT_TYPE_OPTIONS,
  updateUserSchema,
  type CreateRestrictedUserInput,
  type CreateUserInput,
  type UpdateUserInput,
} from "@/lib/validation/users";
import {
  createRestrictedUserAction,
  createUserAction,
  updateUserAction,
} from "@/server/actions/users";

const SELECT_CLASSES =
  "h-9 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-60";

function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return <p className="text-xs text-destructive">{message}</p>;
}

function RoleCheckboxes({
  roles,
  selected,
  disabled,
  registration,
}: {
  roles: RoleOption[];
  selected: string[];
  disabled?: boolean;
  registration: UseFormRegisterReturn;
}) {
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      {roles.map((role) => {
        const checked = selected.includes(role.id);
        return (
          <label
            key={role.id}
            className={cn(
              "flex cursor-pointer items-start gap-2.5 rounded-lg border p-2.5 text-sm transition-colors",
              checked
                ? "border-primary/60 bg-brand-lavender/60"
                : "border-border hover:bg-muted/60",
              disabled && "cursor-not-allowed opacity-60",
            )}
          >
            <input
              type="checkbox"
              value={role.id}
              disabled={disabled}
              {...registration}
              className="mt-0.5 size-4 accent-[#4B238A]"
            />
            <span className="min-w-0">
              <span className="block text-[13px] font-medium leading-tight text-foreground">
                {role.name}
              </span>
              {role.description ? (
                <span className="mt-0.5 block text-[11px] leading-snug text-muted-foreground">
                  {role.description}
                </span>
              ) : null}
            </span>
          </label>
        );
      })}
    </div>
  );
}

function CreateUserForm({
  roles,
  onSuccess,
}: {
  roles: RoleOption[];
  onSuccess: () => void;
}) {
  const [isPending, startTransition] = useTransition();
  const form = useForm<CreateUserInput>({
    resolver: zodResolver(createUserSchema),
    defaultValues: {
      fullName: "",
      email: "",
      phone: "",
      password: "",
      roleIds: [],
    },
  });
  const selectedRoles = useWatch({ control: form.control, name: "roleIds" }) ?? [];
  const busy = isPending || form.formState.isSubmitting;

  function onSubmit(values: CreateUserInput) {
    startTransition(async () => {
      const result = await createUserAction(values);
      if (result.ok) {
        toast.success(result.message ?? "User account created.");
        onSuccess();
        return;
      }
      if (result.fieldErrors) {
        const fields = ["fullName", "email", "phone", "password", "roleIds"] as const;
        for (const [field, message] of Object.entries(result.fieldErrors)) {
          if ((fields as readonly string[]).includes(field)) {
            form.setError(field as (typeof fields)[number], { message });
          }
        }
      }
      toast.error(result.message);
    });
  }

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" noValidate>
      <div className="space-y-2">
        <Label htmlFor="create-full-name">Full name</Label>
        <Input
          id="create-full-name"
          autoComplete="off"
          placeholder="e.g. Grace Okoro"
          aria-invalid={Boolean(form.formState.errors.fullName)}
          {...form.register("fullName")}
        />
        <FieldError message={form.formState.errors.fullName?.message} />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="create-email">Email address</Label>
          <Input
            id="create-email"
            type="email"
            autoComplete="off"
            placeholder="name@example.com"
            aria-invalid={Boolean(form.formState.errors.email)}
            {...form.register("email")}
          />
          <FieldError message={form.formState.errors.email?.message} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="create-phone">Phone (optional)</Label>
          <Input
            id="create-phone"
            type="tel"
            autoComplete="off"
            placeholder="0801 234 5678"
            aria-invalid={Boolean(form.formState.errors.phone)}
            {...form.register("phone")}
          />
          <FieldError message={form.formState.errors.phone?.message} />
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor="create-password">Temporary password</Label>
        <Input
          id="create-password"
          type="text"
          autoComplete="off"
          placeholder="At least 8 chars with upper, lower and number"
          aria-invalid={Boolean(form.formState.errors.password)}
          {...form.register("password")}
        />
        <FieldError message={form.formState.errors.password?.message} />
        <p className="text-xs text-muted-foreground">
          Share this password securely. The account holder can change it later
          from the account menu or using &ldquo;Forgot password&rdquo;.
        </p>
      </div>

      <div className="space-y-2">
        <Label>Roles</Label>
        <RoleCheckboxes
          roles={roles}
          selected={selectedRoles}
          registration={form.register("roleIds")}
        />
        <FieldError message={form.formState.errors.roleIds?.message} />
      </div>

      <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
        <Button type="submit" disabled={busy} className="sm:min-w-36">
          {busy ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <ShieldCheck className="size-4" />
          )}
          {busy ? "Creating…" : "Create account"}
        </Button>
      </div>
    </form>
  );
}

function CreateRestrictedUserForm({ onSuccess }: { onSuccess: () => void }) {
  const [isPending, startTransition] = useTransition();
  const form = useForm<CreateRestrictedUserInput>({
    resolver: zodResolver(createRestrictedUserSchema),
    defaultValues: {
      fullName: "",
      email: "",
      phone: "",
      password: "",
      accountType: "cell_leader",
      cellName: "",
    },
  });
  const accountType =
    useWatch({ control: form.control, name: "accountType" }) ?? "cell_leader";
  const selectedType =
    MINISTRY_ACCOUNT_TYPE_OPTIONS.find((option) => option.value === accountType) ??
    MINISTRY_ACCOUNT_TYPE_OPTIONS[0];
  const isCellLeader = accountType === "cell_leader";
  const busy = isPending || form.formState.isSubmitting;

  function onSubmit(values: CreateRestrictedUserInput) {
    startTransition(async () => {
      const result = await createRestrictedUserAction(values);
      if (result.ok) {
        toast.success(result.message ?? "Ministry user account created.");
        onSuccess();
        return;
      }
      if (result.fieldErrors) {
        const fields = [
          "fullName",
          "email",
          "phone",
          "password",
          "accountType",
          "cellName",
        ] as const;
        for (const [field, message] of Object.entries(result.fieldErrors)) {
          if ((fields as readonly string[]).includes(field)) {
            form.setError(field as (typeof fields)[number], { message });
          }
        }
      }
      toast.error(result.message);
    });
  }

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" noValidate>
      <div className="space-y-2">
        <Label>Account type</Label>
        <div className="grid gap-2 sm:grid-cols-2">
          {MINISTRY_ACCOUNT_TYPE_OPTIONS.map((option) => {
            const checked = accountType === option.value;
            return (
              <label
                key={option.value}
                className={cn(
                  "flex cursor-pointer items-start gap-2.5 rounded-lg border p-2.5 text-sm transition-colors",
                  checked
                    ? "border-primary/60 bg-brand-lavender/60"
                    : "border-border hover:bg-muted/60",
                )}
              >
                <input
                  type="radio"
                  value={option.value}
                  {...form.register("accountType")}
                  className="mt-0.5 size-4 accent-[#4B238A]"
                />
                <span className="min-w-0">
                  <span className="block text-[13px] font-medium leading-tight text-foreground">
                    {option.label}
                  </span>
                  <span className="mt-0.5 block text-[11px] leading-snug text-muted-foreground">
                    {option.description}
                  </span>
                </span>
              </label>
            );
          })}
        </div>
        <FieldError message={form.formState.errors.accountType?.message} />
      </div>

      <div className="space-y-2">
        <Label htmlFor="restricted-full-name">Full name</Label>
        <Input
          id="restricted-full-name"
          autoComplete="off"
          placeholder="e.g. Grace Okoro"
          aria-invalid={Boolean(form.formState.errors.fullName)}
          {...form.register("fullName")}
        />
        <FieldError message={form.formState.errors.fullName?.message} />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="restricted-email">Email address</Label>
          <Input
            id="restricted-email"
            type="email"
            autoComplete="off"
            placeholder="name@example.com"
            aria-invalid={Boolean(form.formState.errors.email)}
            {...form.register("email")}
          />
          <FieldError message={form.formState.errors.email?.message} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="restricted-phone">Phone (optional)</Label>
          <Input
            id="restricted-phone"
            type="tel"
            autoComplete="off"
            placeholder="0801 234 5678"
            aria-invalid={Boolean(form.formState.errors.phone)}
            {...form.register("phone")}
          />
          <FieldError message={form.formState.errors.phone?.message} />
        </div>
      </div>

      {isCellLeader ? (
        <div className="space-y-2">
          <Label htmlFor="restricted-cell-name">Cell name (optional)</Label>
          <Input
            id="restricted-cell-name"
            autoComplete="off"
            placeholder="e.g. Grace Fellowship Cell"
            aria-invalid={Boolean(form.formState.errors.cellName)}
            {...form.register("cellName")}
          />
          <FieldError message={form.formState.errors.cellName?.message} />
          <p className="text-xs text-muted-foreground">
            Gives the account a recognisable name for your oversight. This creates
            the user&apos;s first cell straight away; they can add more cells after
            signing in.
          </p>
        </div>
      ) : null}

      <div className="space-y-2">
        <Label htmlFor="restricted-password">Temporary password</Label>
        <Input
          id="restricted-password"
          type="text"
          autoComplete="off"
          placeholder="At least 8 chars with upper, lower and number"
          aria-invalid={Boolean(form.formState.errors.password)}
          {...form.register("password")}
        />
        <FieldError message={form.formState.errors.password?.message} />
        <p className="text-xs text-muted-foreground">
          Share this password securely. The account holder can change it later
          from the account menu or using &ldquo;Forgot password&rdquo;.
        </p>
      </div>

      <div className="space-y-2">
        <Label>Role</Label>
        <div className="rounded-lg border border-border bg-muted/40 px-2.5 py-2 text-sm">
          <span className="font-medium text-foreground">{selectedType.roleName}</span>
          <span className="ml-2 text-xs text-muted-foreground">
            {accountType === "cell_leader"
              ? "Restricted ministry user"
              : accountType === "cell_ministry_manager"
                ? "Cell Ministry-only oversight account"
                : "Foundation School, Baptism, Evangelism & Discipleship oversight account"}
          </span>
        </div>
      </div>

      <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
        <Button type="submit" disabled={busy} className="sm:min-w-44">
          {busy ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <UserPlus className="size-4" />
          )}
          {busy ? "Creating…" : `Create ${selectedType.label}`}
        </Button>
      </div>
    </form>
  );
}

function EditUserForm({
  user,
  roles,
  currentUserId,
  onSuccess,
}: {
  user: AdminUserRow;
  roles: RoleOption[];
  currentUserId: string;
  onSuccess: () => void;
}) {
  const [isPending, startTransition] = useTransition();
  const isSelf = user.id === currentUserId;
  const form = useForm<UpdateUserInput>({
    resolver: zodResolver(updateUserSchema),
    defaultValues: {
      userId: user.id,
      fullName: user.fullName,
      phone: user.phone ?? "",
      accountStatus: user.accountStatus,
      roleIds: user.roles.map((role) => role.id),
    },
  });
  const selectedRoles = useWatch({ control: form.control, name: "roleIds" }) ?? [];
  const busy = isPending || form.formState.isSubmitting;

  function onSubmit(values: UpdateUserInput) {
    startTransition(async () => {
      const result = await updateUserAction(values);
      if (result.ok) {
        toast.success(result.message ?? "User account updated.");
        onSuccess();
        return;
      }
      if (result.fieldErrors) {
        const fields = ["fullName", "phone", "accountStatus", "roleIds"] as const;
        for (const [field, message] of Object.entries(result.fieldErrors)) {
          if ((fields as readonly string[]).includes(field)) {
            form.setError(field as (typeof fields)[number], { message });
          }
        }
      }
      toast.error(result.message);
    });
  }

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" noValidate>
      <div className="space-y-2">
        <Label htmlFor="edit-full-name">Full name</Label>
        <Input
          id="edit-full-name"
          aria-invalid={Boolean(form.formState.errors.fullName)}
          {...form.register("fullName")}
        />
        <FieldError message={form.formState.errors.fullName?.message} />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label>Email address</Label>
          <Input value={user.email} disabled readOnly />
        </div>
        <div className="space-y-2">
          <Label htmlFor="edit-phone">Phone (optional)</Label>
          <Input
            id="edit-phone"
            type="tel"
            aria-invalid={Boolean(form.formState.errors.phone)}
            {...form.register("phone")}
          />
          <FieldError message={form.formState.errors.phone?.message} />
        </div>
      </div>

      {isSelf ? (
        <>
          {/* Account status and roles stay in the form's defaultValues; they
              are not re-registered here so the self-edit form keeps validating
              while the server blocks self role/status changes. */}
          <div className="space-y-2">
            <Label>Account status</Label>
            <p className="rounded-lg border border-border bg-muted/40 px-2.5 py-2 text-sm text-muted-foreground">
              Active — your own account
            </p>
          </div>
          <div className="space-y-2">
            <Label>Roles</Label>
            <div className="flex flex-wrap gap-1.5 rounded-lg border border-border bg-muted/40 px-2.5 py-2">
              {user.roles.map((role) => (
                <Badge
                  key={role.id}
                  variant="secondary"
                  className="bg-brand-lavender/80 font-normal text-brand-purple"
                >
                  {role.name}
                </Badge>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">
              You cannot change your own roles or account status while signed
              in.
            </p>
          </div>
        </>
      ) : (
        <>
          <div className="space-y-2">
            <Label htmlFor="edit-status">Account status</Label>
            <select
              id="edit-status"
              className={SELECT_CLASSES}
              {...form.register("accountStatus")}
            >
              <option value="active">Active — can sign in and use permitted modules</option>
              <option value="suspended">Suspended — sign-in and data access blocked</option>
            </select>
          </div>

          <div className="space-y-2">
            <Label>Roles</Label>
            <RoleCheckboxes
              roles={roles}
              selected={selectedRoles}
              registration={form.register("roleIds")}
            />
            <FieldError message={form.formState.errors.roleIds?.message} />
          </div>
        </>
      )}

      <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
        <Button type="submit" disabled={busy} className="sm:min-w-36">
          {busy ? <Loader2 className="size-4 animate-spin" /> : <Pencil className="size-4" />}
          {busy ? "Saving…" : "Save changes"}
        </Button>
      </div>
    </form>
  );
}

export function UsersView({
  users,
  roles,
  canManage,
  currentUserId,
}: {
  users: AdminUserRow[];
  roles: RoleOption[];
  canManage: boolean;
  currentUserId: string;
}) {
  const router = useRouter();
  const [createOpen, setCreateOpen] = useState(false);
  const [restrictedOpen, setRestrictedOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<AdminUserRow | null>(null);

  const activeCount = users.filter((user) => user.accountStatus === "active").length;

  function refresh() {
    router.refresh();
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <PageHeader
        title="User Management"
        description="Provision private user accounts for administrators and ministry users, assign approved roles and manage access status. There is no public sign-up."
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          <span className="font-medium text-foreground">{users.length}</span>{" "}
          user account{users.length === 1 ? "" : "s"} ·{" "}
          <span className="font-medium text-foreground">{activeCount}</span> active
        </p>
        {canManage ? (
          <div className="flex flex-wrap items-center gap-2">
            <Dialog open={restrictedOpen} onOpenChange={setRestrictedOpen}>
              <DialogTrigger asChild>
                <Button size="sm" variant="outline">
                  <UserPlus className="size-4" />
                  Add ministry user
                </Button>
              </DialogTrigger>
              <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
                <DialogHeader>
                  <DialogTitle>Add ministry user account</DialogTitle>
                  <DialogDescription>
                    Create a Cell Leader account (own cell plus Evangelism,
                    Baptism and Foundation School), a Cell Ministry Manager
                    account that sees and manages Cell Ministry for every cell
                    only, or a Discipleship &amp; Foundation School Manager
                    account that oversees Foundation School, Baptism and
                    Evangelism and tracks Discipleship Class progress. Accounts
                    are active immediately.
                  </DialogDescription>
                </DialogHeader>
                <CreateRestrictedUserForm
                  onSuccess={() => {
                    setRestrictedOpen(false);
                    refresh();
                  }}
                />
              </DialogContent>
            </Dialog>
            <Dialog open={createOpen} onOpenChange={setCreateOpen}>
              <DialogTrigger asChild>
                <Button size="sm">
                  <Plus className="size-4" />
                  Add user account
                </Button>
              </DialogTrigger>
              <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
                <DialogHeader>
                  <DialogTitle>Add user account</DialogTitle>
                  <DialogDescription>
                    Create a private account for an administrator or ministry user.
                    Assign roles such as Cell Leader (own cell plus ministry
                    modules), Cell Ministry Manager (Cell Ministry oversight for
                    every cell only) or Discipleship and Foundation School
                    Manager (Foundation School, Baptism, Evangelism and
                    Discipleship progress). The account is active immediately.
                  </DialogDescription>
                </DialogHeader>
                <CreateUserForm
                  roles={roles}
                  onSuccess={() => {
                    setCreateOpen(false);
                    refresh();
                  }}
                />
              </DialogContent>
            </Dialog>
          </div>
        ) : null}
      </div>

      <Card className="overflow-hidden py-0 shadow-sm">
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/50 hover:bg-muted/50">
                  <TableHead className="pl-4">User</TableHead>
                  <TableHead>Roles</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Last sign-in</TableHead>
                  <TableHead className="pr-4 text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {users.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="py-10 text-center text-sm text-muted-foreground">
                      No user accounts have been provisioned yet.
                    </TableCell>
                  </TableRow>
                ) : (
                  users.map((user) => (
                    <TableRow key={user.id}>
                      <TableCell className="pl-4">
                        <div className="flex items-center gap-3">
                          <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-brand-purple text-xs font-semibold text-white">
                            {getInitials(user.fullName)}
                          </div>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-foreground">
                              {user.fullName}
                              {user.id === currentUserId ? (
                                <span className="ml-2 rounded bg-brand-lavender px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-brand-purple">
                                  You
                                </span>
                              ) : null}
                            </p>
                            <p className="truncate text-xs text-muted-foreground">
                              {user.email}
                            </p>
                            {user.cellNames.length > 0 ? (
                              <div className="mt-1 flex flex-wrap items-center gap-1">
                                {user.cellNames.map((name) => (
                                  <span
                                    key={name}
                                    className="rounded bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground"
                                  >
                                    Cell: {name}
                                  </span>
                                ))}
                              </div>
                            ) : null}
                          </div>
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="flex max-w-xs flex-wrap gap-1.5">
                          {user.roles.map((role) => (
                            <Badge
                              key={role.id}
                              variant="secondary"
                              className="bg-brand-lavender/80 font-normal text-brand-purple"
                            >
                              {role.name}
                            </Badge>
                          ))}
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant="secondary"
                          className={cn(
                            "font-medium",
                            user.accountStatus === "active"
                              ? "border border-emerald-200 bg-emerald-50 text-emerald-700"
                              : "border border-red-200 bg-red-50 text-red-700",
                          )}
                        >
                          {user.accountStatus === "active" ? "Active" : "Suspended"}
                        </Badge>
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                        {formatDateTime(user.lastLoginAt)}
                      </TableCell>
                      <TableCell className="pr-4 text-right">
                        {canManage ? (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setEditingUser(user)}
                          >
                            <Pencil className="size-3.5" />
                            Edit
                          </Button>
                        ) : (
                          <span className="text-xs text-muted-foreground">View only</span>
                        )}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <Dialog
        open={editingUser !== null}
        onOpenChange={(open) => {
          if (!open) setEditingUser(null);
        }}
      >
        {editingUser ? (
          <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
            <DialogHeader>
              <DialogTitle>Edit user account</DialogTitle>
              <DialogDescription>
                Update profile details, roles or access status for {editingUser.fullName}.
              </DialogDescription>
            </DialogHeader>
            <EditUserForm
              key={editingUser.id}
              user={editingUser}
              roles={roles}
              currentUserId={currentUserId}
              onSuccess={() => {
                setEditingUser(null);
                refresh();
              }}
            />
          </DialogContent>
        ) : null}
      </Dialog>
    </div>
  );
}
