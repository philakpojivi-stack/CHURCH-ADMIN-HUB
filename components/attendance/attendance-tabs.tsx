"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { cn } from "@/lib/utils";

const TABS = [
  { href: "/attendance", label: "Overview", exact: true },
  { href: "/attendance/sessions", label: "Sessions" },
  { href: "/attendance/register", label: "Register" },
  { href: "/attendance/reports", label: "Reports" },
];

export function AttendanceTabs() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Attendance workspace"
      className="flex w-full flex-wrap gap-1 rounded-xl border border-border/70 bg-white p-1 shadow-sm sm:w-fit"
    >
      {TABS.map((tab) => {
        const active = tab.exact
          ? pathname === tab.href
          : pathname === tab.href || pathname.startsWith(`${tab.href}/`);
        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "rounded-lg px-3 py-1.5 text-sm font-medium transition-colors",
              active
                ? "bg-brand-purple text-white shadow-sm"
                : "text-muted-foreground hover:bg-brand-lavender/70 hover:text-brand-purple",
            )}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
