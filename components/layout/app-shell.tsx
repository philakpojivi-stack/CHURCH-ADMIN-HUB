"use client";

import { useState, useTransition, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Bell,
  ChevronDown,
  ChevronRight,
  KeyRound,
  LogOut,
  Menu,
} from "lucide-react";

import { BrandLogo } from "@/components/brand/logo";
import { ChangePasswordDialog } from "@/components/layout/change-password-dialog";
import { NAV_ICONS } from "@/components/layout/nav-icons";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from "@/components/ui/sheet";
import { findNavItem, type NavGroup } from "@/lib/navigation";
import { cn } from "@/lib/utils";
import { signOut } from "@/server/actions/auth";

export type ShellUser = {
  fullName: string;
  email: string;
  roles: string[];
};

function getInitials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function isActivePath(pathname: string, href: string) {
  if (href === "/dashboard") return pathname === "/dashboard";
  return pathname === href || pathname.startsWith(`${href}/`);
}

function SidebarContent({
  navGroups,
  pathname,
  user,
  onNavigate,
}: {
  navGroups: NavGroup[];
  pathname: string;
  user: ShellUser;
  onNavigate?: () => void;
}) {
  return (
    <div className="flex h-full flex-col">
      <div className="px-5 pb-4 pt-5">
        <BrandLogo variant="light" />
      </div>
      <div className="mx-5 h-px bg-white/10" />

      <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
        {navGroups.map((group) => (
          <div key={group.label}>
            <p className="px-3 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.18em] text-white/45">
              {group.label}
            </p>
            <ul className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = NAV_ICONS[item.icon];
                const active = isActivePath(pathname, item.href);
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      onClick={onNavigate}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "relative flex items-center gap-3 rounded-lg px-3 py-2 text-[13px] font-medium transition-colors",
                        active
                          ? "bg-white/10 text-white"
                          : "text-white/70 hover:bg-white/5 hover:text-white",
                      )}
                    >
                      {active ? (
                        <span className="absolute inset-y-1.5 left-0 w-0.5 rounded-full bg-brand-gold" />
                      ) : null}
                      <Icon
                        className={cn(
                          "size-4 shrink-0",
                          active ? "text-brand-gold" : "text-white/55",
                        )}
                      />
                      <span className="truncate">{item.title}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className="border-t border-white/10 px-5 py-4">
        <div className="flex items-center gap-3">
          <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-white/10 text-[11px] font-semibold text-white ring-1 ring-brand-gold/50">
            {getInitials(user.fullName)}
          </div>
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold text-white">{user.fullName}</p>
            <p className="truncate text-[11px] text-white/55">
              {user.roles[0] ?? "Administrator"}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

function UserMenu({ user }: { user: ShellUser }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [passwordDialogOpen, setPasswordDialogOpen] = useState(false);

  function handleSignOut() {
    startTransition(async () => {
      await signOut();
      router.replace("/login");
      router.refresh();
    });
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            className="h-10 gap-2 px-2 text-left"
            aria-label="Account menu"
          >
            <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-brand-purple text-[11px] font-semibold text-white">
              {getInitials(user.fullName)}
            </span>
            <span className="hidden min-w-0 flex-col sm:flex">
              <span className="max-w-[10rem] truncate text-xs font-semibold text-foreground">
                {user.fullName}
              </span>
              <span className="max-w-[10rem] truncate text-[11px] text-muted-foreground">
                {user.roles[0] ?? "Administrator"}
              </span>
            </span>
            <ChevronDown className="size-3.5 text-muted-foreground" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-64">
          <DropdownMenuLabel className="space-y-0.5 font-normal">
            <span className="block truncate text-sm font-semibold text-foreground">
              {user.fullName}
            </span>
            <span className="block truncate text-xs text-muted-foreground">
              {user.email}
            </span>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <div className="px-2 py-1.5 text-xs text-muted-foreground">
            <span className="block font-medium uppercase tracking-wide text-[10px] text-muted-foreground/80">
              Assigned roles
            </span>
            <span className="mt-0.5 block text-foreground">
              {user.roles.length > 0 ? user.roles.join(", ") : "No role assigned"}
            </span>
          </div>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            onClick={() => setPasswordDialogOpen(true)}
            className="gap-2"
          >
            <KeyRound className="size-4" />
            Change password
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={handleSignOut}
            disabled={pending}
            className="gap-2 text-destructive focus:text-destructive"
          >
            <LogOut className="size-4" />
            {pending ? "Signing out…" : "Sign out"}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <ChangePasswordDialog
        open={passwordDialogOpen}
        onOpenChange={setPasswordDialogOpen}
      />
    </>
  );
}

export function AppShell({
  user,
  navGroups,
  children,
}: {
  user: ShellUser;
  navGroups: NavGroup[];
  children: ReactNode;
}) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const currentTitle = findNavItem(pathname)?.title ?? "Workspace";
  const canViewNotifications = navGroups.some((group) =>
    group.items.some((item) => item.href === "/notifications"),
  );

  return (
    <div className="min-h-screen bg-brand-soft">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col bg-sidebar text-sidebar-foreground lg:flex">
        <SidebarContent navGroups={navGroups} pathname={pathname} user={user} />
      </aside>

      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent
          side="left"
          className="w-72 border-sidebar-border bg-sidebar p-0 text-sidebar-foreground [&>button]:text-white/80 [&>button]:hover:text-white"
        >
          <SheetTitle className="sr-only">Navigation</SheetTitle>
          <SheetDescription className="sr-only">
            Main navigation for Oreyo Church Admin Hub
          </SheetDescription>
          <SidebarContent
            navGroups={navGroups}
            pathname={pathname}
            user={user}
            onNavigate={() => setMobileOpen(false)}
          />
        </SheetContent>
      </Sheet>

      <div className="flex min-h-screen flex-col lg:pl-64">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-border/70 bg-white/90 px-4 backdrop-blur lg:px-8">
          <div className="flex min-w-0 items-center gap-2">
            <Button
              variant="ghost"
              size="icon"
              className="lg:hidden"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation"
            >
              <Menu className="size-5" />
            </Button>
            <BrandLogo className="lg:hidden" showSubtitle={false} />
            <div className="hidden items-center gap-2 text-sm text-muted-foreground lg:flex">
              <span className="font-medium text-brand-purple">Workspace</span>
              <ChevronRight className="size-4" />
              <span className="font-medium text-foreground">{currentTitle}</span>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            {canViewNotifications ? (
              <Button asChild variant="ghost" size="icon" aria-label="Notifications">
                <Link href="/notifications">
                  <Bell className="size-4.5" />
                </Link>
              </Button>
            ) : null}
            <UserMenu user={user} />
          </div>
        </header>

        <main className="flex-1 px-4 py-6 lg:px-8 lg:py-8">{children}</main>

        <footer className="px-4 pb-6 text-xs text-muted-foreground lg:px-8">
          Oreyo Church Admin Hub · Private administrative system · Christ Embassy Oreyo
        </footer>
      </div>
    </div>
  );
}
