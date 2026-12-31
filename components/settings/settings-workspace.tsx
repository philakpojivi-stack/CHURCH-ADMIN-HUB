"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Bell,
  Bot,
  CalendarClock,
  Church,
  Database,
  ExternalLink,
  GraduationCap,
  ListChecks,
  Loader2,
  Lock,
  Pencil,
  Plus,
  Save,
  ShieldCheck,
  Trash2,
} from "lucide-react";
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
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { FieldError, NATIVE_SELECT_CLASSES } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { PermissionMatrix } from "@/components/settings/permission-matrix";
import { formatDateTime } from "@/lib/format";
import { isSystemServiceType } from "@/lib/settings";
import type {
  AiSettings,
  AttendanceSettings,
  ChurchInformation,
  FoundationSchoolSettings,
  NotificationSettings,
  ServiceTypeSettingRow,
  SettingUpdatedAt,
} from "@/lib/settings-types";
import type {
  PermissionOption,
  RolePermissionMatrix,
} from "@/lib/users-types";
import {
  deleteServiceTypeAction,
  saveAiSettingsAction,
  saveAttendanceSettingsAction,
  saveChurchInformationAction,
  saveFoundationSchoolSettingsAction,
  saveNotificationSettingsAction,
  saveServiceTypeAction,
} from "@/server/actions/settings";

type TabKey =
  | "overview"
  | "church"
  | "service-types"
  | "notifications-ai"
  | "retention-access";

const TABS: Array<{ key: TabKey; label: string }> = [
  { key: "overview", label: "Overview" },
  { key: "church", label: "Church & Defaults" },
  { key: "service-types", label: "Service Types" },
  { key: "notifications-ai", label: "Notifications & AI" },
  { key: "retention-access", label: "Retention & Access" },
];

type Props = {
  churchInformation: ChurchInformation;
  attendanceSettings: AttendanceSettings;
  foundationSettings: FoundationSchoolSettings;
  notificationSettings: NotificationSettings;
  aiSettings: AiSettings;
  serviceTypes: ServiceTypeSettingRow[];
  updatedAt: SettingUpdatedAt;
  canManage: boolean;
  canConfigure: boolean;
  roles: RolePermissionMatrix[];
  permissions: PermissionOption[];
};

export function SettingsWorkspace({
  churchInformation,
  attendanceSettings,
  foundationSettings,
  notificationSettings,
  aiSettings,
  serviceTypes,
  updatedAt,
  canManage,
  canConfigure,
  roles,
  permissions,
}: Props) {
  const router = useRouter();
  const [tab, setTab] = useState<TabKey>("overview");
  const [serviceDialogOpen, setServiceDialogOpen] = useState(false);
  const [editingService, setEditingService] =
    useState<ServiceTypeSettingRow | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const activeTypes = serviceTypes.filter((type) => type.isActive);
  const defaultTypeName = serviceTypes.find(
    (type) => type.id === attendanceSettings.defaultServiceTypeId,
  )?.name;

  async function handleDeleteServiceType(row: ServiceTypeSettingRow) {
    if (
      !window.confirm(
        `Delete the custom service type "${row.name}"? This cannot be undone. Service types already used by a session cannot be deleted.`,
      )
    ) {
      return;
    }
    setDeletingId(row.id);
    try {
      const result = await deleteServiceTypeAction({ id: row.id });
      if (!result.ok) {
        toast.error(result.message);
        return;
      }
      toast.success(result.message ?? "Service type deleted.");
      router.refresh();
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="space-y-6">
      {!canManage ? (
        <Card className="border-amber-200 bg-amber-50/70">
          <CardContent className="flex items-start gap-3 p-4 text-sm text-amber-900">
            <Lock className="mt-0.5 size-4 shrink-0" />
            <p>
              You have view-only access to system settings
              (<code className="font-mono text-xs">settings.view</code>).
              Changes require the{" "}
              <code className="font-mono text-xs">settings.manage</code>{" "}
              permission.
            </p>
          </CardContent>
        </Card>
      ) : null}

      <div className="flex flex-wrap gap-1 rounded-xl border border-border/70 bg-white p-1 shadow-sm">
        {TABS.map((entry) => (
          <button
            key={entry.key}
            type="button"
            onClick={() => setTab(entry.key)}
            aria-current={tab === entry.key ? "page" : undefined}
            className={`rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
              tab === entry.key
                ? "bg-primary text-primary-foreground shadow-xs"
                : "text-muted-foreground hover:bg-muted hover:text-foreground"
            }`}
          >
            {entry.label}
          </button>
        ))}
      </div>

      {tab === "overview" && (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <SummaryCard
              label="Church profile"
              value={churchInformation.churchName || "Not configured"}
              hint={
                churchInformation.churchName
                  ? churchInformation.city || churchInformation.country || "Saved"
                  : "Add church information"
              }
            />
            <SummaryCard
              label="Active service types"
              value={String(activeTypes.length)}
              hint={`${serviceTypes.length} total · ${
                serviceTypes.filter((type) => isSystemServiceType(type.systemKey))
                  .length
              } seeded`}
            />
            <SummaryCard
              label="Default service type"
              value={defaultTypeName ?? "None"}
              hint="Used to prefill new session forms"
            />
            <SummaryCard
              label="Foundation School default"
              value={foundationSettings.defaultClassLevel}
              hint={`Student status: ${foundationSettings.defaultStudentStatus}`}
            />
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card className="shadow-sm">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Church className="size-4 text-brand-purple" />
                  Church identity and defaults
                </CardTitle>
                <CardDescription>
                  Configure the church profile and the default values used by
                  attendance and Foundation School forms.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                <SummaryRow
                  label="Church name"
                  value={churchInformation.churchName || "Not configured"}
                />
                <SummaryRow
                  label="Contact email"
                  value={churchInformation.email || "Not configured"}
                />
                <SummaryRow
                  label="Attendance defaults"
                  value={
                    [
                      attendanceSettings.defaultStartTime &&
                      attendanceSettings.defaultEndTime
                        ? `${attendanceSettings.defaultStartTime}–${attendanceSettings.defaultEndTime}`
                        : null,
                      attendanceSettings.defaultVenue || null,
                    ]
                      .filter(Boolean)
                      .join(" · ") || "Not configured"
                  }
                />
                <SummaryRow
                  label="Last updated"
                  value={
                    updatedAt.church_information
                      ? formatDateTime(updatedAt.church_information)
                      : "Not yet saved"
                  }
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setTab("church")}
                >
                  Open church & defaults
                </Button>
              </CardContent>
            </Card>

            <Card className="shadow-sm">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <ListChecks className="size-4 text-brand-purple" />
                  Related configuration workspaces
                </CardTitle>
                <CardDescription>
                  Some governance settings are managed in their dedicated
                  workspaces.
                </CardDescription>
              </CardHeader>
              <CardContent className="grid gap-2 sm:grid-cols-2">
                <WorkspaceLink
                  href="/people"
                  title="Membership categories"
                  description="Add, rename or remove custom person categories."
                />
                <WorkspaceLink
                  href="/users"
                  title="Users & roles"
                  description="Provision administrators and assign roles."
                />
                <WorkspaceLink
                  href="/audit-logs"
                  title="Audit logs"
                  description="Review append-only administrative history."
                />
                <WorkspaceLink
                  href="/attendance/sessions"
                  title="Service sessions"
                  description="Create sessions using the configured defaults."
                />
                <WorkspaceLink
                  href="/foundation-school"
                  title="Foundation School"
                  description="Manage cohorts, students, lessons and completions."
                />
                <WorkspaceLink
                  href="/ai-assistant"
                  title="AI Assistant"
                  description="Permission-aware queries and draft reports."
                />
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {tab === "church" && (
        <div className="space-y-6">
          <ChurchInformationForm
            initial={churchInformation}
            canManage={canManage}
            updatedAt={updatedAt.church_information ?? null}
          />
          <div className="grid gap-6 lg:grid-cols-2">
            <AttendanceDefaultsForm
              initial={attendanceSettings}
              serviceTypes={serviceTypes}
              canManage={canManage}
              updatedAt={updatedAt.attendance_settings ?? null}
            />
            <FoundationDefaultsForm
              initial={foundationSettings}
              canManage={canManage}
              updatedAt={updatedAt.foundation_school_settings ?? null}
            />
          </div>
        </div>
      )}

      {tab === "service-types" && (
        <div className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2 className="text-base font-semibold text-brand-charcoal">
                Service types
              </h2>
              <p className="max-w-2xl text-sm text-muted-foreground">
                Seeded service types have protected system keys and cannot be
                deleted. Custom types can be renamed, deactivated or deleted
                while unused by any session.
              </p>
            </div>
            {canManage ? (
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  setEditingService(null);
                  setServiceDialogOpen(true);
                }}
              >
                <Plus className="size-4" />
                New service type
              </Button>
            ) : null}
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            {serviceTypes.map((type) => {
              const systemManaged = isSystemServiceType(type.systemKey);
              const deleting = deletingId === type.id;
              return (
                <Card key={type.id} className="shadow-sm">
                  <CardHeader className="pb-2">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <CardTitle className="text-base">{type.name}</CardTitle>
                      <div className="flex flex-wrap gap-1.5">
                        <Badge
                          variant="secondary"
                          className={
                            type.isActive
                              ? "border border-emerald-200 bg-emerald-50 text-emerald-700"
                              : "bg-muted text-muted-foreground"
                          }
                        >
                          {type.isActive ? "Active" : "Inactive"}
                        </Badge>
                        <Badge variant="outline">
                          {systemManaged ? "Seeded" : "Custom"}
                        </Badge>
                      </div>
                    </div>
                    {type.description ? (
                      <CardDescription>{type.description}</CardDescription>
                    ) : null}
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                      <span>
                        {type.systemKey ? (
                          <>
                            System key:{" "}
                            <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-[11px]">
                              {type.systemKey}
                            </code>
                          </>
                        ) : (
                          "Custom service type"
                        )}
                      </span>
                      <span>Updated {formatDateTime(type.updatedAt)}</span>
                    </div>
                    {canManage ? (
                      <div className="flex flex-wrap gap-2">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setEditingService(type);
                            setServiceDialogOpen(true);
                          }}
                        >
                          <Pencil className="size-3.5" />
                          Edit
                        </Button>
                        {!systemManaged ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="text-destructive hover:text-destructive"
                            disabled={deleting}
                            onClick={() => handleDeleteServiceType(type)}
                          >
                            {deleting ? (
                              <Loader2 className="size-3.5 animate-spin" />
                            ) : (
                              <Trash2 className="size-3.5" />
                            )}
                            Delete
                          </Button>
                        ) : null}
                      </div>
                    ) : null}
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </div>
      )}

      {tab === "notifications-ai" && (
        <div className="grid gap-6 lg:grid-cols-2">
          <NotificationSettingsForm
            initial={notificationSettings}
            canManage={canManage}
            updatedAt={updatedAt.notification_settings ?? null}
          />
          <AiSettingsForm
            initial={aiSettings}
            canManage={canManage}
            updatedAt={updatedAt.ai_settings ?? null}
          />
        </div>
      )}

      {tab === "retention-access" && (
        <div className="space-y-6">
          <div className="grid gap-6 lg:grid-cols-2">
          <Card className="shadow-sm">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Database className="size-4 text-brand-purple" />
                Data retention policy
              </CardTitle>
              <CardDescription>
                Deliberate safeguards applied throughout the database.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <ul className="space-y-2 text-sm leading-relaxed text-muted-foreground">
                <li>
                  • Audit logs are append-only. Application sessions cannot
                  insert, update or delete audit rows.
                </li>
                <li>
                  • People are archived rather than deleted; membership history
                  and consent history are retained.
                </li>
                <li>
                  • Attendance registers are locked once complete. Reopening a
                  register requires verification permission and is audited.
                </li>
                <li>
                  • Baptism, Foundation School, programme, task and AI records
                  are retained; there are no application delete grants on those
                  records.
                </li>
                <li>
                  • Documents are stored in a private bucket with version
                  history and are archived rather than hard-deleted.
                </li>
                <li>
                  • Automated purging is intentionally disabled. Any approved
                  retention schedule must be applied through a reviewed
                  migration with an explicit audit trail.
                </li>
              </ul>
            </CardContent>
          </Card>

          <Card className="shadow-sm">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <ShieldCheck className="size-4 text-brand-purple" />
                Access governance
              </CardTitle>
              <CardDescription>
                Review who can access and change records.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <p className="text-sm leading-relaxed text-muted-foreground">
                Role assignments and account suspension are managed from User
                Management. The permission matrix below controls what each role
                can do and requires the{" "}
                <code className="font-mono text-xs">system.configure</code>{" "}
                permission to edit. Every security-sensitive mutation is
                captured in the audit log, including settings changes made here.
              </p>
              <div className="flex flex-wrap gap-2">
                <Button asChild size="sm" variant="outline">
                  <Link href="/users">Manage users & roles</Link>
                </Button>
                <Button asChild size="sm" variant="outline">
                  <Link href="/audit-logs">Open audit logs</Link>
                </Button>
                <Button asChild size="sm" variant="outline">
                  <Link href="/people">Membership categories</Link>
                </Button>
              </div>
              <p className="rounded-lg border border-border/70 bg-muted/40 p-3 text-xs leading-relaxed text-muted-foreground">
                Backups, restore drills and launch readiness are operational
                procedures documented in the repository under{" "}
                <code className="font-mono">docs/operations/</code>.
              </p>
            </CardContent>
          </Card>
          </div>

          <PermissionMatrix
            key={`${canConfigure ? "edit" : "view"}|${roles
              .map((role) => `${role.id}:${role.permissionIds.join(",")}`)
              .join("|")}|${permissions.length}`}
            roles={roles}
            permissions={permissions}
            canConfigure={canConfigure}
          />
        </div>
      )}

      {canManage ? (
        <ServiceTypeDialog
          key={editingService?.id ?? (serviceDialogOpen ? "new" : "closed")}
          open={serviceDialogOpen}
          onOpenChange={setServiceDialogOpen}
          serviceType={editingService}
        />
      ) : null}
    </div>
  );
}

function SummaryCard({
  label,
  value,
  hint,
}: {
  label: string;
  value: string;
  hint: string;
}) {
  return (
    <Card className="shadow-sm">
      <CardContent className="p-4">
        <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
          {label}
        </p>
        <p className="mt-1 truncate text-lg font-semibold text-brand-charcoal">
          {value}
        </p>
        <p className="mt-1 text-xs text-muted-foreground">{hint}</p>
      </CardContent>
    </Card>
  );
}

function SummaryRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 pb-2 last:border-b-0">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-medium text-foreground">{value}</span>
    </div>
  );
}

function WorkspaceLink({
  href,
  title,
  description,
}: {
  href: string;
  title: string;
  description: string;
}) {
  return (
    <Link
      href={href}
      className="group rounded-lg border border-border/70 p-3 transition-colors hover:border-primary/30 hover:bg-brand-lavender/30"
    >
      <p className="flex items-center justify-between text-sm font-medium text-foreground">
        {title}
        <ExternalLink className="size-3.5 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
      </p>
      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
        {description}
      </p>
    </Link>
  );
}

function ChurchInformationForm({
  initial,
  canManage,
  updatedAt,
}: {
  initial: ChurchInformation;
  canManage: boolean;
  updatedAt: string | null;
}) {
  const router = useRouter();
  const [form, setForm] = useState<ChurchInformation>(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  function update<K extends keyof ChurchInformation>(
    key: K,
    value: ChurchInformation[K],
  ) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErrors({});
    try {
      const result = await saveChurchInformationAction(form);
      if (!result.ok) {
        if (result.fieldErrors) setErrors(result.fieldErrors);
        toast.error(result.message);
        return;
      }
      toast.success(result.message ?? "Church information saved.");
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="shadow-sm">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Church className="size-4 text-brand-purple" />
          Church information
        </CardTitle>
        <CardDescription>
          Official church name and contact details for administrative use.
          {updatedAt ? ` Last saved ${formatDateTime(updatedAt)}.` : ""}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="church-name">Church name</Label>
            <Input
              id="church-name"
              value={form.churchName}
              disabled={!canManage}
              aria-invalid={Boolean(errors.churchName)}
              onChange={(e) => update("churchName", e.target.value)}
              placeholder="e.g. Christ Embassy Oreyo"
            />
            <FieldError message={errors.churchName} />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="church-address-1">Address line 1</Label>
              <Input
                id="church-address-1"
                value={form.addressLine1}
                disabled={!canManage}
                aria-invalid={Boolean(errors.addressLine1)}
                onChange={(e) => update("addressLine1", e.target.value)}
              />
              <FieldError message={errors.addressLine1} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="church-address-2">Address line 2</Label>
              <Input
                id="church-address-2"
                value={form.addressLine2}
                disabled={!canManage}
                aria-invalid={Boolean(errors.addressLine2)}
                onChange={(e) => update("addressLine2", e.target.value)}
              />
              <FieldError message={errors.addressLine2} />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="church-city">City</Label>
              <Input
                id="church-city"
                value={form.city}
                disabled={!canManage}
                aria-invalid={Boolean(errors.city)}
                onChange={(e) => update("city", e.target.value)}
              />
              <FieldError message={errors.city} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="church-state">State / region</Label>
              <Input
                id="church-state"
                value={form.state}
                disabled={!canManage}
                aria-invalid={Boolean(errors.state)}
                onChange={(e) => update("state", e.target.value)}
              />
              <FieldError message={errors.state} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="church-country">Country</Label>
              <Input
                id="church-country"
                value={form.country}
                disabled={!canManage}
                aria-invalid={Boolean(errors.country)}
                onChange={(e) => update("country", e.target.value)}
              />
              <FieldError message={errors.country} />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="church-phone">Phone</Label>
              <Input
                id="church-phone"
                value={form.phone}
                disabled={!canManage}
                aria-invalid={Boolean(errors.phone)}
                onChange={(e) => update("phone", e.target.value)}
              />
              <FieldError message={errors.phone} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="church-email">Email</Label>
              <Input
                id="church-email"
                type="email"
                value={form.email}
                disabled={!canManage}
                aria-invalid={Boolean(errors.email)}
                onChange={(e) => update("email", e.target.value)}
              />
              <FieldError message={errors.email} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="church-website">Website</Label>
              <Input
                id="church-website"
                type="url"
                value={form.website}
                disabled={!canManage}
                aria-invalid={Boolean(errors.website)}
                onChange={(e) => update("website", e.target.value)}
                placeholder="https://example.org"
              />
              <FieldError message={errors.website} />
            </div>
          </div>

          {canManage ? (
            <div className="flex justify-end">
              <Button type="submit" disabled={busy}>
                {busy ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Save className="size-4" />
                )}
                Save church information
              </Button>
            </div>
          ) : null}
        </form>
      </CardContent>
    </Card>
  );
}

function AttendanceDefaultsForm({
  initial,
  serviceTypes,
  canManage,
  updatedAt,
}: {
  initial: AttendanceSettings;
  serviceTypes: ServiceTypeSettingRow[];
  canManage: boolean;
  updatedAt: string | null;
}) {
  const router = useRouter();
  const [form, setForm] = useState<AttendanceSettings>(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErrors({});
    try {
      const result = await saveAttendanceSettingsAction(form);
      if (!result.ok) {
        if (result.fieldErrors) setErrors(result.fieldErrors);
        toast.error(result.message);
        return;
      }
      toast.success(result.message ?? "Attendance defaults saved.");
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="shadow-sm">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <CalendarClock className="size-4 text-brand-purple" />
          Attendance defaults
        </CardTitle>
        <CardDescription>
          Prefill new service sessions. Existing sessions are never changed.
          {updatedAt ? ` Last saved ${formatDateTime(updatedAt)}.` : ""}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="attendance-default-type">
              Default service type
            </Label>
            <select
              id="attendance-default-type"
              className={NATIVE_SELECT_CLASSES}
              value={form.defaultServiceTypeId}
              disabled={!canManage}
              aria-invalid={Boolean(errors.defaultServiceTypeId)}
              onChange={(e) =>
                setForm((current) => ({
                  ...current,
                  defaultServiceTypeId: e.target.value,
                }))
              }
            >
              <option value="">No default (use Sunday Service if present)</option>
              {serviceTypes.map((type) => (
                <option key={type.id} value={type.id}>
                  {type.name}
                  {type.isActive ? "" : " (inactive)"}
                </option>
              ))}
            </select>
            <FieldError message={errors.defaultServiceTypeId} />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="attendance-default-start">
                Default start time
              </Label>
              <Input
                id="attendance-default-start"
                type="time"
                value={form.defaultStartTime}
                disabled={!canManage}
                aria-invalid={Boolean(errors.defaultStartTime)}
                onChange={(e) =>
                  setForm((current) => ({
                    ...current,
                    defaultStartTime: e.target.value,
                  }))
                }
              />
              <FieldError message={errors.defaultStartTime} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="attendance-default-end">Default end time</Label>
              <Input
                id="attendance-default-end"
                type="time"
                value={form.defaultEndTime}
                disabled={!canManage}
                aria-invalid={Boolean(errors.defaultEndTime)}
                onChange={(e) =>
                  setForm((current) => ({
                    ...current,
                    defaultEndTime: e.target.value,
                  }))
                }
              />
              <FieldError message={errors.defaultEndTime} />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="attendance-default-venue">Default venue</Label>
            <Input
              id="attendance-default-venue"
              value={form.defaultVenue}
              disabled={!canManage}
              aria-invalid={Boolean(errors.defaultVenue)}
              onChange={(e) =>
                setForm((current) => ({
                  ...current,
                  defaultVenue: e.target.value,
                }))
              }
              placeholder="e.g. Main Auditorium"
            />
            <FieldError message={errors.defaultVenue} />
          </div>

          {canManage ? (
            <div className="flex justify-end">
              <Button type="submit" disabled={busy}>
                {busy ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Save className="size-4" />
                )}
                Save attendance defaults
              </Button>
            </div>
          ) : null}
        </form>
      </CardContent>
    </Card>
  );
}

function FoundationDefaultsForm({
  initial,
  canManage,
  updatedAt,
}: {
  initial: FoundationSchoolSettings;
  canManage: boolean;
  updatedAt: string | null;
}) {
  const router = useRouter();
  const [form, setForm] =
    useState<FoundationSchoolSettings>(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErrors({});
    try {
      const result = await saveFoundationSchoolSettingsAction(form);
      if (!result.ok) {
        if (result.fieldErrors) setErrors(result.fieldErrors);
        toast.error(result.message);
        return;
      }
      toast.success(result.message ?? "Foundation School defaults saved.");
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="shadow-sm">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <GraduationCap className="size-4 text-brand-purple" />
          Foundation School defaults
        </CardTitle>
        <CardDescription>
          Prefill new class cohorts and student enrolments.
          {updatedAt ? ` Last saved ${formatDateTime(updatedAt)}.` : ""}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="fs-default-level">Default class level</Label>
            <Input
              id="fs-default-level"
              value={form.defaultClassLevel}
              disabled={!canManage}
              aria-invalid={Boolean(errors.defaultClassLevel)}
              onChange={(e) =>
                setForm((current) => ({
                  ...current,
                  defaultClassLevel: e.target.value,
                }))
              }
              placeholder="e.g. Standard"
            />
            <FieldError message={errors.defaultClassLevel} />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="fs-default-student-status">
              Default student status
            </Label>
            <select
              id="fs-default-student-status"
              className={NATIVE_SELECT_CLASSES}
              value={form.defaultStudentStatus}
              disabled={!canManage}
              onChange={(e) =>
                setForm((current) => ({
                  ...current,
                  defaultStudentStatus:
                    e.target.value === "active" ? "active" : "enrolled",
                }))
              }
            >
              <option value="enrolled">Enrolled</option>
              <option value="active">Active</option>
            </select>
          </div>

          <p className="text-xs leading-relaxed text-muted-foreground">
            Enrolment numbers are always generated by the database
            (FS-YYYY-####). Defaults only prefill new forms and never alter
            existing records.
          </p>

          {canManage ? (
            <div className="flex justify-end">
              <Button type="submit" disabled={busy}>
                {busy ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Save className="size-4" />
                )}
                Save Foundation defaults
              </Button>
            </div>
          ) : null}
        </form>
      </CardContent>
    </Card>
  );
}

function NotificationSettingsForm({
  initial,
  canManage,
  updatedAt,
}: {
  initial: NotificationSettings;
  canManage: boolean;
  updatedAt: string | null;
}) {
  const router = useRouter();
  const [form, setForm] = useState<NotificationSettings>(initial);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const result = await saveNotificationSettingsAction(form);
      if (!result.ok) {
        toast.error(result.message);
        return;
      }
      toast.success(result.message ?? "Notification settings saved.");
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="shadow-sm">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Bell className="size-4 text-brand-purple" />
          Notification settings
        </CardTitle>
        <CardDescription>
          Control automatic in-app notifications.
          {updatedAt ? ` Last saved ${formatDateTime(updatedAt)}.` : ""}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={submit} className="space-y-4">
          <label className="flex items-start gap-3 rounded-lg border border-border/70 p-3">
            <Checkbox
              checked={form.taskAssignmentEnabled}
              disabled={!canManage}
              onCheckedChange={(value) =>
                setForm({ taskAssignmentEnabled: value === true })
              }
              aria-label="Notify assignees when a task is assigned"
            />
            <span className="space-y-1">
              <span className="block text-sm font-medium text-foreground">
                Task assignment notifications
              </span>
              <span className="block text-xs leading-relaxed text-muted-foreground">
                Create an in-app notification for the assignee whenever a task
                is created with an assignee or reassigned. Existing
                notifications are retained if disabled.
              </span>
            </span>
          </label>

          {canManage ? (
            <div className="flex justify-end">
              <Button type="submit" disabled={busy}>
                {busy ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Save className="size-4" />
                )}
                Save notification settings
              </Button>
            </div>
          ) : null}
        </form>
      </CardContent>
    </Card>
  );
}

function AiSettingsForm({
  initial,
  canManage,
  updatedAt,
}: {
  initial: AiSettings;
  canManage: boolean;
  updatedAt: string | null;
}) {
  const router = useRouter();
  const [form, setForm] = useState<AiSettings>(initial);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const result = await saveAiSettingsAction(form);
      if (!result.ok) {
        toast.error(result.message);
        return;
      }
      toast.success(result.message ?? "AI settings saved.");
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="shadow-sm">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Bot className="size-4 text-brand-purple" />
          AI Assistant settings
        </CardTitle>
        <CardDescription>
          Constrain optional synthesis and advisory output.
          {updatedAt ? ` Last saved ${formatDateTime(updatedAt)}.` : ""}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={submit} className="space-y-4">
          <label className="flex items-start gap-3 rounded-lg border border-border/70 p-3">
            <Checkbox
              checked={form.synthesisEnabled}
              disabled={!canManage}
              onCheckedChange={(value) =>
                setForm((current) => ({
                  ...current,
                  synthesisEnabled: value === true,
                }))
              }
              aria-label="Allow optional external AI synthesis"
            />
            <span className="space-y-1">
              <span className="block text-sm font-medium text-foreground">
                Allow optional external AI synthesis
              </span>
              <span className="block text-xs leading-relaxed text-muted-foreground">
                When a server-side API key is configured, aggregated non-PII
                facts may be sent to the configured provider for summarisation.
                When disabled (or no key is configured), answers use
                deterministic verified summaries only.
              </span>
            </span>
          </label>

          <label className="flex items-start gap-3 rounded-lg border border-border/70 p-3">
            <Checkbox
              checked={form.recommendationsEnabled}
              disabled={!canManage}
              onCheckedChange={(value) =>
                setForm((current) => ({
                  ...current,
                  recommendationsEnabled: value === true,
                }))
              }
              aria-label="Include recommended next actions"
            />
            <span className="space-y-1">
              <span className="block text-sm font-medium text-foreground">
                Include recommended next actions
              </span>
              <span className="block text-xs leading-relaxed text-muted-foreground">
                Show advisory recommendations alongside verified facts. Never
                affects the underlying record counts or permission checks.
              </span>
            </span>
          </label>

          <p className="text-xs leading-relaxed text-muted-foreground">
            The assistant never executes unrestricted SQL and always answers
            within the signed-in administrator&apos;s permissions. Draft reports
            still require human approval with{" "}
            <code className="font-mono">reports.generate</code>.
          </p>

          {canManage ? (
            <div className="flex justify-end">
              <Button type="submit" disabled={busy}>
                {busy ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Save className="size-4" />
                )}
                Save AI settings
              </Button>
            </div>
          ) : null}
        </form>
      </CardContent>
    </Card>
  );
}

function ServiceTypeDialog({
  open,
  onOpenChange,
  serviceType,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  serviceType: ServiceTypeSettingRow | null;
}) {
  const router = useRouter();
  const [name, setName] = useState(serviceType?.name ?? "");
  const [description, setDescription] = useState(
    serviceType?.description ?? "",
  );
  const [isActive, setIsActive] = useState(serviceType?.isActive ?? true);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErrors({});
    try {
      const result = await saveServiceTypeAction({
        id: serviceType?.id ?? "",
        name,
        description,
        isActive,
      });
      if (!result.ok) {
        if (result.fieldErrors) setErrors(result.fieldErrors);
        toast.error(result.message);
        return;
      }
      toast.success(result.message ?? "Service type saved.");
      onOpenChange(false);
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {serviceType ? "Edit service type" : "New custom service type"}
          </DialogTitle>
          <DialogDescription>
            {serviceType && isSystemServiceType(serviceType.systemKey)
              ? "This is a seeded service type. Its system key is locked, but you can rename it, edit its description or deactivate it. Seeded types cannot be deleted."
              : "Custom service types can be selected when creating sessions. They can be deleted only while unused by any session."}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="service-type-name">Name</Label>
            <Input
              id="service-type-name"
              value={name}
              aria-invalid={Boolean(errors.name)}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Youth Service"
            />
            <FieldError message={errors.name} />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="service-type-description">Description</Label>
            <Textarea
              id="service-type-description"
              rows={3}
              value={description}
              aria-invalid={Boolean(errors.description)}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Short description shown in settings"
            />
            <FieldError message={errors.description} />
          </div>

          <label className="flex items-start gap-3 rounded-lg border border-border/70 p-3">
            <Checkbox
              checked={isActive}
              onCheckedChange={(value) => setIsActive(value === true)}
              aria-label="Service type is active"
            />
            <span className="space-y-1">
              <span className="block text-sm font-medium text-foreground">
                Active service type
              </span>
              <span className="block text-xs leading-relaxed text-muted-foreground">
                Inactive types stay available on existing sessions and reports,
                but cannot be chosen for new sessions.
              </span>
            </span>
          </label>

          {serviceType?.systemKey ? (
            <p className="text-xs text-muted-foreground">
              System key:{" "}
              <code className="rounded bg-muted px-1.5 py-0.5 font-mono">
                {serviceType.systemKey}
              </code>
            </p>
          ) : null}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={busy}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Save className="size-4" />
              )}
              {serviceType ? "Save changes" : "Create service type"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
