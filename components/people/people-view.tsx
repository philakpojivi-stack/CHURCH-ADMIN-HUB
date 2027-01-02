"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, ChevronLeft, ChevronRight, Search, Users } from "lucide-react";

import { PageHeader } from "@/components/layout/page-header";
import { CreatePersonDialog } from "@/components/people/create-person-dialog";
import { ManageCategoriesDialog } from "@/components/people/manage-categories-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatDateShort, formatDateTime, getInitials } from "@/lib/format";
import { membershipStatusLabel, personFullName } from "@/lib/people";
import type { PersonCategory, PersonListItem } from "@/lib/people-types";
import { cn } from "@/lib/utils";

export type PeopleTotals = {
  active: number;
  archived: number;
  confirmedMembers: number;
};

function membershipBadgeClass(status: string | null): string {
  switch (status) {
    case "confirmed_member":
      return "border border-emerald-200 bg-emerald-50 text-emerald-700";
    case "inactive_member":
    case "transferred_out":
      return "border border-slate-200 bg-slate-50 text-slate-600";
    case null:
      return "bg-muted text-muted-foreground";
    default:
      return "bg-brand-lavender text-brand-purple";
  }
}

export function PeopleView({
  people,
  categories,
  totals,
  tab,
  query,
  page,
  pageSize,
  total,
  totalPages,
  canCreate,
  canManageCategories,
  canViewCells,
}: {
  people: PersonListItem[];
  categories: PersonCategory[];
  totals: PeopleTotals;
  tab: string;
  query: string;
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  canCreate: boolean;
  canManageCategories: boolean;
  canViewCells: boolean;
}) {
  const router = useRouter();
  const [search, setSearch] = useState(query);

  const categoryTabs = categories.filter(
    (category) => category.systemKey !== "confirmed_member",
  );
  const tabs: { key: string; label: string; count: number | null }[] = [
    { key: "all", label: "All people", count: totals.active },
    { key: "members", label: "Confirmed members", count: totals.confirmedMembers },
    ...categoryTabs.map((category) => ({
      key: category.id,
      label: category.name,
      count: null,
    })),
    { key: "archived", label: "Archived", count: totals.archived },
  ];
  const activeTab = tabs.find((entry) => entry.key === tab) ?? tabs[0];

  function buildHref(nextTab: string, nextQuery: string, nextPage = 1) {
    const params = new URLSearchParams();
    if (nextTab !== "all") params.set("tab", nextTab);
    if (nextQuery.trim()) params.set("q", nextQuery.trim());
    if (nextPage > 1) params.set("page", String(nextPage));
    const qs = params.toString();
    return qs ? `/people?${qs}` : "/people";
  }

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    router.push(buildHref(tab, search));
  }

  function selectTab(nextTab: string) {
    router.push(buildHref(nextTab, query));
  }

  const emptyMessage = query
    ? `No people match “${query}”. Try a different name, phone number or email address.`
    : tab === "archived"
      ? "No archived records."
      : tab === "members"
        ? "No confirmed members have been recorded yet."
        : tab !== "all"
          ? `No people are assigned to “${activeTab.label}” yet.`
          : "No people have been registered yet. Use “Add person” to create the first record.";

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <PageHeader
        title="People & Membership"
        description="The central people register for Christ Embassy Oreyo — one identity record per person, with categories, membership records and consent history."
        actions={
          <>
            {canViewCells ? (
              <Button asChild variant="outline">
                <Link href="/cell-ministry">
                  <Users className="size-4" />
                  Cell Ministry
                </Link>
              </Button>
            ) : null}
            {canManageCategories ? (
              <ManageCategoriesDialog categories={categories} />
            ) : null}
            {canCreate ? (
              <CreatePersonDialog
                categories={categories}
                onCreated={(personId) => router.push(`/people/${personId}`)}
              />
            ) : null}
          </>
        }
      />

      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
        <span>
          <span className="font-medium text-foreground">{totals.active}</span>{" "}
          active {totals.active === 1 ? "person" : "people"}
        </span>
        <span aria-hidden>·</span>
        <span>
          <span className="font-medium text-foreground">{totals.confirmedMembers}</span>{" "}
          confirmed {totals.confirmedMembers === 1 ? "member" : "members"}
        </span>
        <span aria-hidden>·</span>
        <span>
          <span className="font-medium text-foreground">{totals.archived}</span> archived
        </span>
      </div>

      <Card className="shadow-sm">
        <CardContent className="space-y-4 p-4">
          <form onSubmit={submitSearch} className="flex flex-col gap-2 sm:flex-row">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search by name, phone or email"
                aria-label="Search people"
                className="pl-9"
              />
            </div>
            <div className="flex gap-2">
              <Button type="submit" className="flex-1 sm:flex-none">
                Search
              </Button>
              {query ? (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setSearch("");
                    router.push(buildHref(tab, ""));
                  }}
                >
                  Clear
                </Button>
              ) : null}
            </div>
          </form>

          <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="People filters">
            {tabs.map((entry) => {
              const active = entry.key === tab;
              return (
                <button
                  key={entry.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => selectTab(entry.key)}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
                    active
                      ? "border-primary bg-primary text-primary-foreground shadow-sm"
                      : "border-border bg-white text-muted-foreground hover:border-primary/30 hover:text-foreground",
                  )}
                >
                  {entry.label}
                  {entry.count !== null ? (
                    <span
                      className={cn(
                        "rounded-full px-1.5 py-px text-[10px] font-semibold",
                        active ? "bg-white/20 text-white" : "bg-muted text-muted-foreground",
                      )}
                    >
                      {entry.count}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
        </CardContent>
      </Card>

      <Card className="overflow-hidden py-0 shadow-sm">
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/50 hover:bg-muted/50">
                  <TableHead className="pl-4">Person</TableHead>
                  <TableHead>Categories</TableHead>
                  <TableHead>Membership</TableHead>
                  <TableHead>Record</TableHead>
                  <TableHead className="pr-4 text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {people.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={5}
                      className="px-4 py-12 text-center text-sm text-muted-foreground"
                    >
                      <Users className="mx-auto mb-2 size-6 text-muted-foreground/60" />
                      {emptyMessage}
                    </TableCell>
                  </TableRow>
                ) : (
                  people.map((person) => {
                    const name = personFullName(person);
                    const showPreferred =
                      person.preferredName &&
                      person.preferredName.trim().toLowerCase() !==
                        person.firstName.trim().toLowerCase();
                    return (
                      <TableRow key={person.id} className="align-top">
                        <TableCell className="pl-4">
                          <div className="flex items-start gap-3">
                            <div className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full bg-brand-lavender text-xs font-semibold text-brand-purple">
                              {getInitials(name)}
                            </div>
                            <div className="min-w-0">
                              <Link
                                href={`/people/${person.id}`}
                                className="text-sm font-medium text-foreground underline-offset-4 hover:text-primary hover:underline"
                              >
                                {name}
                              </Link>
                              {showPreferred ? (
                                <p className="text-xs text-muted-foreground">
                                  Goes by {person.preferredName}
                                </p>
                              ) : null}
                              <p className="mt-0.5 text-xs text-muted-foreground">
                                {person.phone ?? person.email ?? "No contact details"}
                              </p>
                              {person.phone && person.email ? (
                                <p className="truncate text-xs text-muted-foreground">
                                  {person.email}
                                </p>
                              ) : null}
                            </div>
                          </div>
                        </TableCell>
                        <TableCell>
                          {person.categories.length === 0 ? (
                            <span className="text-xs text-muted-foreground">None yet</span>
                          ) : (
                            <div className="flex max-w-xs flex-wrap gap-1.5">
                              {person.categories.map((category) => (
                                <Badge
                                  key={category.assignmentId}
                                  variant="secondary"
                                  className={cn(
                                    "font-normal",
                                    category.systemKey === "confirmed_member"
                                      ? "border border-emerald-200 bg-emerald-50 text-emerald-700"
                                      : "bg-brand-lavender/80 text-brand-purple",
                                  )}
                                  title={`Since ${formatDateShort(category.effectiveDate)}`}
                                >
                                  {category.categoryName}
                                </Badge>
                              ))}
                            </div>
                          )}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant="secondary"
                            className={cn(
                              "font-medium",
                              membershipBadgeClass(person.currentMembership),
                            )}
                          >
                            {membershipStatusLabel(person.currentMembership)}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant="secondary"
                            className={cn(
                              "font-medium",
                              person.recordStatus === "active"
                                ? "border border-emerald-200 bg-emerald-50 text-emerald-700"
                                : "border border-slate-200 bg-slate-50 text-slate-600",
                            )}
                          >
                            {person.recordStatus === "active" ? "Active" : "Archived"}
                          </Badge>
                        </TableCell>
                        <TableCell className="pr-4 text-right">
                          <Button asChild size="sm" variant="outline">
                            <Link href={`/people/${person.id}`}>
                              Open
                              <ArrowRight className="size-3.5" />
                            </Link>
                          </Button>
                          <p className="mt-1 text-[10px] text-muted-foreground">
                            Updated {formatDateTime(person.updatedAt)}
                          </p>
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs text-muted-foreground">
          {total === 0 ? (
            "No matching records."
          ) : (
            <>
              Showing{" "}
              <span className="font-medium text-foreground">
                {(page - 1) * pageSize + 1}–{Math.min(page * pageSize, total)}
              </span>{" "}
              of <span className="font-medium text-foreground">{total}</span>{" "}
              {total === 1 ? "record" : "records"}
              {query ? (
                <>
                  {" "}
                  matching “
                  <span className="font-medium text-foreground">{query}</span>”
                </>
              ) : null}
              {totalPages > 1 ? ` · Page ${page} of ${totalPages}` : ""}.
            </>
          )}{" "}
          A person&apos;s membership status changes only through an explicit
          membership record — never automatically from attendance, forms or
          programmes.
        </p>
        {totalPages > 1 ? (
          <div className="flex shrink-0 items-center gap-2">
            {page <= 1 ? (
              <Button size="sm" variant="outline" disabled>
                <ChevronLeft className="size-3.5" />
                Previous
              </Button>
            ) : (
              <Button asChild size="sm" variant="outline">
                <Link href={buildHref(tab, query, page - 1)}>
                  <ChevronLeft className="size-3.5" />
                  Previous
                </Link>
              </Button>
            )}
            {page >= totalPages ? (
              <Button size="sm" variant="outline" disabled>
                Next
                <ChevronRight className="size-3.5" />
              </Button>
            ) : (
              <Button asChild size="sm" variant="outline">
                <Link href={buildHref(tab, query, page + 1)}>
                  Next
                  <ChevronRight className="size-3.5" />
                </Link>
              </Button>
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
}
