import { AppShell } from "@/components/layout/app-shell";
import { requireActiveUser } from "@/lib/auth/session";
import { filterNavForPermissions } from "@/lib/navigation";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireActiveUser();
  const navGroups = filterNavForPermissions(user.permissions);

  return (
    <AppShell
      user={{
        fullName: user.fullName,
        email: user.email,
        roles: user.roles.map((role) => role.name),
      }}
      navGroups={navGroups}
    >
      {children}
    </AppShell>
  );
}
