import type { Metadata } from "next";

import { PeopleView } from "@/components/people/people-view";
import { hasPermission } from "@/lib/auth/permissions";
import { requirePermission } from "@/lib/auth/session";
import { getCurrentMembership } from "@/lib/people";
import type {
  MembershipRecord,
  MembershipStatus,
  PersonCategory,
  PersonListItem,
} from "@/lib/people-types";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "People",
};

const CATEGORY_ORDER = [
  "first_time_attendee",
  "returning_visitor",
  "evangelism_contact",
  "interested_person",
  "confirmed_member",
  "foundation_school_student",
  "baptism_candidate",
  "foundation_school_graduate",
];

type RawCategory = {
  id: string;
  category_name: string;
  description: string | null;
  system_key: string | null;
};

type RawAssignment = {
  id: string;
  effective_date: string;
  notes: string | null;
  created_at: string;
  person_categories: RawCategory | RawCategory[] | null;
};

type RawMembership = {
  membership_status: string;
  created_at: string;
};

type RawPerson = {
  id: string;
  first_name: string;
  middle_name: string | null;
  last_name: string;
  preferred_name: string | null;
  phone: string | null;
  email: string | null;
  date_of_birth: string | null;
  record_status: string;
  updated_at: string;
  person_category_assignments: RawAssignment[] | null;
  membership_records: RawMembership[] | null;
};

const PAGE_SIZE = 25;

type Supabase = Awaited<ReturnType<typeof createClient>>;

function single<T>(value: T | T[] | null | undefined): T | null {
  if (value == null) return null;
  return Array.isArray(value) ? (value[0] ?? null) : value;
}

function buildPeopleListQuery(
  supabase: Supabase,
  options: {
    select: string;
    tab: string;
    categoryFilterId: string | null;
    tokens: string[];
  },
) {
  let listQuery = supabase
    .from("persons")
    .select(options.select, { count: "exact" })
    .order("last_name", { ascending: true })
    .order("first_name", { ascending: true })
    .order("created_at", {
      referencedTable: "membership_records",
      ascending: false,
    });

  if (options.tab === "archived") {
    listQuery = listQuery.eq("record_status", "archived");
  } else {
    listQuery = listQuery.eq("record_status", "active");
  }
  if (options.categoryFilterId) {
    listQuery = listQuery.eq(
      "person_category_assignments.category_id",
      options.categoryFilterId,
    );
  }

  for (const token of options.tokens) {
    listQuery = listQuery.or(
      [
        `first_name.ilike.%${token}%`,
        `middle_name.ilike.%${token}%`,
        `last_name.ilike.%${token}%`,
        `preferred_name.ilike.%${token}%`,
        `phone.ilike.%${token}%`,
        `email.ilike.%${token}%`,
      ].join(","),
    );
  }

  return listQuery;
}

function buildPeopleCountQuery(
  supabase: Supabase,
  options: {
    tab: string;
    categoryFilterId: string | null;
    tokens: string[];
  },
) {
  let countQuery = supabase
    .from("persons")
    .select(
      options.categoryFilterId
        ? "id, person_category_assignments!inner(id)"
        : "id",
      { count: "exact", head: true },
    );

  if (options.tab === "archived") {
    countQuery = countQuery.eq("record_status", "archived");
  } else {
    countQuery = countQuery.eq("record_status", "active");
  }
  if (options.categoryFilterId) {
    countQuery = countQuery.eq(
      "person_category_assignments.category_id",
      options.categoryFilterId,
    );
  }

  for (const token of options.tokens) {
    countQuery = countQuery.or(
      [
        `first_name.ilike.%${token}%`,
        `middle_name.ilike.%${token}%`,
        `last_name.ilike.%${token}%`,
        `preferred_name.ilike.%${token}%`,
        `phone.ilike.%${token}%`,
        `email.ilike.%${token}%`,
      ].join(","),
    );
  }

  return countQuery;
}

export default async function PeoplePage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; tab?: string; page?: string }>;
}) {
  const currentUser = await requirePermission("people.view");
  const params = await searchParams;
  const query = (typeof params.q === "string" ? params.q : "").trim().slice(0, 100);
  const rawTab = typeof params.tab === "string" ? params.tab : "all";
  const rawPage = typeof params.page === "string" ? params.page.trim() : "";
  const requestedPage = /^\d+$/.test(rawPage)
    ? Math.min(Math.max(Number.parseInt(rawPage, 10), 1), 100000)
    : 1;

  const supabase = await createClient();

  const { data: categoryRows, error: categoriesError } = await supabase
    .from("person_categories")
    .select("id, category_name, description, system_key")
    .order("category_name", { ascending: true });

  if (categoriesError) {
    console.error("Failed to load person categories:", categoriesError.message);
  }

  const categories: PersonCategory[] = ((categoryRows ?? []) as RawCategory[])
    .map((row) => ({
      id: row.id,
      name: row.category_name,
      description: row.description,
      systemKey: row.system_key,
    }))
    .sort((a, b) => {
      const rankA = a.systemKey ? CATEGORY_ORDER.indexOf(a.systemKey) : -1;
      const rankB = b.systemKey ? CATEGORY_ORDER.indexOf(b.systemKey) : -1;
      const normalizedA = rankA === -1 ? CATEGORY_ORDER.length : rankA;
      const normalizedB = rankB === -1 ? CATEGORY_ORDER.length : rankB;
      return normalizedA - normalizedB || a.name.localeCompare(b.name);
    });

  const confirmedCategory = categories.find(
    (category) => category.systemKey === "confirmed_member",
  );

  let tab = "all";
  let categoryFilterId: string | null = null;
  if (rawTab === "members") {
    tab = "members";
    categoryFilterId =
      confirmedCategory?.id ?? "00000000-0000-0000-0000-000000000000";
  } else if (rawTab === "archived") {
    tab = "archived";
  } else if (rawTab !== "all") {
    const matched = categories.find((category) => category.id === rawTab);
    if (matched) {
      tab = matched.id;
      categoryFilterId = matched.id;
    }
  }

  const assignmentsSelect = categoryFilterId
    ? "person_category_assignments!inner"
    : "person_category_assignments";
  const select = `id, first_name, middle_name, last_name, preferred_name, phone, email, date_of_birth,
       record_status, updated_at,
       ${assignmentsSelect} (
         id, effective_date, notes, created_at,
         person_categories ( id, category_name, description, system_key )
       ),
       membership_records ( membership_status, created_at )`;

  const tokens = query
    .split(/\s+/)
    .map((token) => token.replace(/[(),%_*\\"]/g, ""))
    .filter(Boolean)
    .slice(0, 4);

  const countQuery = (status: "active" | "archived") =>
    supabase
      .from("persons")
      .select("id", { count: "exact", head: true })
      .eq("record_status", status);

  const confirmedCountQuery = confirmedCategory
    ? supabase
        .from("person_category_assignments")
        .select("id, persons!inner(record_status)", { count: "exact", head: true })
        .eq("category_id", confirmedCategory.id)
        .eq("persons.record_status", "active")
    : Promise.resolve({ count: 0, error: null });

  const fetchPage = (pageNumber: number) =>
    buildPeopleListQuery(supabase, {
      select,
      tab,
      categoryFilterId,
      tokens,
    }).range((pageNumber - 1) * PAGE_SIZE, pageNumber * PAGE_SIZE - 1);

  const filteredCountOptions = { tab, categoryFilterId, tokens };
  const [initialListResult, activeCountResult, archivedCountResult, confirmedCountResult] =
    await Promise.all([
      fetchPage(requestedPage),
      countQuery("active"),
      countQuery("archived"),
      confirmedCountQuery,
    ]);

  let listResult = initialListResult;
  let page = requestedPage;
  let totalFiltered = listResult.count ?? 0;

  // A page number past the end makes PostgREST return a 416 range error with no
  // count, so recover the true total, clamp the page and fetch its records.
  if (listResult.error) {
    const totalResult = await buildPeopleCountQuery(
      supabase,
      filteredCountOptions,
    );
    if (totalResult.error) {
      console.error(
        "Failed to count filtered people:",
        totalResult.error.message,
      );
    } else {
      totalFiltered = totalResult.count ?? 0;
      const countedPages = Math.max(1, Math.ceil(totalFiltered / PAGE_SIZE));
      page = totalFiltered === 0 ? 1 : Math.min(requestedPage, countedPages);
      listResult = await fetchPage(page);
    }
  } else if (totalFiltered === 0) {
    page = 1;
  }

  const totalPages = Math.max(1, Math.ceil(totalFiltered / PAGE_SIZE));

  if (listResult.error) {
    console.error("Failed to load people:", listResult.error.message);
  }
  if (activeCountResult.error) {
    console.error("Failed to count active people:", activeCountResult.error.message);
  }
  if (archivedCountResult.error) {
    console.error("Failed to count archived people:", archivedCountResult.error.message);
  }
  if (confirmedCountResult.error) {
    console.error(
      "Failed to count confirmed members:",
      confirmedCountResult.error.message,
    );
  }

  const rows = (listResult.data ?? []) as unknown as RawPerson[];
  const people: PersonListItem[] = rows.map((row) => {
    const assignments = (row.person_category_assignments ?? []).flatMap(
      (assignment) => {
        const category = single(assignment.person_categories);
        if (!category) return [];
        return [
          {
            assignmentId: assignment.id,
            categoryId: category.id,
            categoryName: category.category_name,
            systemKey: category.system_key,
            effectiveDate: assignment.effective_date,
            notes: assignment.notes,
            assignedAt: assignment.created_at,
          },
        ];
      },
    );

    const memberships: MembershipRecord[] = (row.membership_records ?? []).map(
      (record, index) => ({
        id: `${row.id}:${index}`,
        status: record.membership_status as MembershipStatus,
        confirmationDate: null,
        confirmationAuthority: null,
        notes: null,
        recordedAt: record.created_at,
      }),
    );

    return {
      id: row.id,
      firstName: row.first_name,
      middleName: row.middle_name,
      lastName: row.last_name,
      preferredName: row.preferred_name,
      phone: row.phone,
      email: row.email,
      dateOfBirth: row.date_of_birth,
      recordStatus: row.record_status,
      categories: assignments,
      currentMembership: getCurrentMembership(memberships)?.status ?? null,
      updatedAt: row.updated_at,
    };
  });

  return (
    <PeopleView
      key={`${tab}|${query}|${page}`}
      people={people}
      categories={categories}
      totals={{
        active: activeCountResult.count ?? 0,
        archived: archivedCountResult.count ?? 0,
        confirmedMembers: confirmedCountResult.count ?? 0,
      }}
      tab={tab}
      query={query}
      page={page}
      pageSize={PAGE_SIZE}
      total={totalFiltered}
      totalPages={totalPages}
      canCreate={hasPermission(currentUser, "people.create")}
      canManageCategories={hasPermission(currentUser, "people.manage_categories")}
      canViewCells={
        hasPermission(currentUser, "cells.view") ||
        hasPermission(currentUser, "cells.view_all")
      }
    />
  );
}
