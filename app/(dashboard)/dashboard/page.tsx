import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight, ShieldCheck } from "lucide-react";

import { PageHeader } from "@/components/layout/page-header";
import { NAV_ICONS } from "@/components/layout/nav-icons";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { hasPermission } from "@/lib/auth/permissions";
import { requireActiveUser } from "@/lib/auth/session";
import { formatDateLong } from "@/lib/format";
import { NAV_GROUPS, type NavItem } from "@/lib/navigation";

export const metadata: Metadata = {
  title: "Dashboard",
};

const LIVE_ROUTES = new Set([
  "/people",
  "/administration",
  "/users",
  "/audit-logs",
]);

function ModuleCard({ item }: { item: NavItem }) {
  const Icon = NAV_ICONS[item.icon];
  const live = LIVE_ROUTES.has(item.href);

  return (
    <Link
      href={item.href}
      className="group flex flex-col gap-3 rounded-xl border border-border/80 bg-white p-4 shadow-sm transition-all hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-md"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex size-10 items-center justify-center rounded-lg bg-brand-lavender text-brand-purple">
          <Icon className="size-4.5" />
        </div>
        <Badge
          variant="secondary"
          className={
            live
              ? "border border-emerald-200 bg-emerald-50 font-medium text-emerald-700"
              : "bg-muted font-medium text-muted-foreground"
          }
        >
          {live ? "Live" : "Planned"}
        </Badge>
      </div>
      <div className="space-y-1">
        <p className="flex items-center justify-between text-sm font-semibold text-foreground">
          {item.title}
          <ArrowUpRight className="size-3.5 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-primary" />
        </p>
        <p className="text-xs leading-relaxed text-muted-foreground">
          {item.description}
        </p>
      </div>
    </Link>
  );
}

export default async function DashboardPage() {
  const user = await requireActiveUser();
  const firstName = user.fullName.trim().split(/\s+/)[0] ?? user.fullName;
  const today = formatDateLong(new Date());

  const allItems = NAV_GROUPS.flatMap((group) => group.items);
  const permitted = allItems.filter(
    (item) =>
      item.href !== "/dashboard" &&
      (!item.permission || hasPermission(user, item.permission)),
  );

  const governance = permitted.filter((item) => LIVE_ROUTES.has(item.href));
  const modules = permitted.filter((item) => !LIVE_ROUTES.has(item.href));

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      <PageHeader
        title={`Welcome back, ${firstName}`}
        description={`${today} · Signed in as ${user.roles.map((role) => role.name).join(", ") || "Administrator"}.`}
      />

      <Card className="overflow-hidden border-primary/10 border-l-4 border-l-brand-gold shadow-sm">
        <CardContent className="flex flex-col gap-4 p-6 sm:flex-row sm:items-center">
          <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-brand-lavender text-brand-purple">
            <ShieldCheck className="size-5" />
          </div>
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-semibold text-brand-charcoal">
                Core administration workspace is live
              </h2>
              <Badge
                variant="secondary"
                className="bg-brand-lavender font-medium text-brand-purple"
              >
                Stage 2 · Core Administration
              </Badge>
            </div>
            <p className="max-w-3xl text-sm leading-relaxed text-muted-foreground">
              People &amp; Membership and General Administration now run on the
              foundation of private sign-in, role-based permissions, PostgreSQL
              Row Level Security and append-only audit logging. Categories,
              membership history, consent records, administrative records,
              meetings and minutes, and correspondence tracking are live. The
              remaining ministry modules will be delivered in the approved
              implementation sequence.
            </p>
          </div>
        </CardContent>
      </Card>

      {governance.length > 0 ? (
        <section className="space-y-3">
          <div>
            <h2 className="text-sm font-semibold uppercase tracking-wide text-brand-purple">
              Live workspaces
            </h2>
            <p className="text-xs text-muted-foreground">
              Available now in your permission scope.
            </p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {governance.map((item) => (
              <ModuleCard key={item.href} item={item} />
            ))}
          </div>
        </section>
      ) : null}

      {modules.length > 0 ? (
        <section className="space-y-3">
          <div>
            <h2 className="text-sm font-semibold uppercase tracking-wide text-brand-purple">
              Module workspace
            </h2>
            <p className="text-xs text-muted-foreground">
              Routes are protected and ready. Modules marked “Planned” will be
              implemented in later stages.
            </p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {modules.map((item) => (
              <ModuleCard key={item.href} item={item} />
            ))}
          </div>
        </section>
      ) : null}

      <Card className="bg-white/70 shadow-sm">
        <CardHeader>
          <CardTitle className="text-base">Your access scope</CardTitle>
          <CardDescription>
            Permissions are enforced by server-side checks and PostgreSQL Row
            Level Security — the interface is not the security boundary.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-1.5">
          {user.permissions.map((permission) => (
            <code
              key={permission}
              className="rounded bg-muted px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground"
            >
              {permission}
            </code>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
