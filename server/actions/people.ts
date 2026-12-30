"use server";

import { revalidatePath } from "next/cache";
import type { SupabaseClient } from "@supabase/supabase-js";

import { zodToFieldErrors, type ActionResult } from "@/lib/action-result";
import { getActionUser } from "@/lib/auth/session";
import type { DuplicateCandidate } from "@/lib/people-types";
import { createClient } from "@/lib/supabase/server";
import { todayDateOnly } from "@/lib/validation/common";
import {
  assignCategorySchema,
  createCategorySchema,
  createPersonSchema,
  deleteCategorySchema,
  duplicateLookupSchema,
  recordConsentSchema,
  removeCategoryAssignmentSchema,
  updateCategorySchema,
  updateMembershipStatusSchema,
  updatePersonSchema,
  withdrawConsentSchema,
} from "@/lib/validation/people";

function clean(value: string | undefined | null): string | null {
  const trimmed = (value ?? "").trim();
  return trimmed === "" ? null : trimmed;
}

type RawDuplicate = {
  person_id: string;
  first_name: string;
  last_name: string;
  preferred_name: string | null;
  phone: string | null;
  email: string | null;
  date_of_birth: string | null;
  record_status: string;
  match_reasons: string[] | null;
  match_score: number;
};

async function lookupDuplicates(
  supabase: SupabaseClient,
  input: {
    firstName?: string;
    lastName?: string;
    phone?: string;
    email?: string;
  },
): Promise<{ duplicates?: DuplicateCandidate[]; error?: string }> {
  const { data, error } = await supabase.rpc("find_person_duplicates", {
    p_first_name: clean(input.firstName),
    p_last_name: clean(input.lastName),
    p_phone: clean(input.phone),
    p_email: clean(input.email),
  });

  if (error) {
    console.error("Duplicate lookup failed:", error.message);
    return { error: "Possible duplicates could not be checked right now." };
  }

  const rows = (data ?? []) as RawDuplicate[];
  return {
    duplicates: rows.map((row) => ({
      personId: row.person_id,
      firstName: row.first_name,
      lastName: row.last_name,
      preferredName: row.preferred_name,
      phone: row.phone,
      email: row.email,
      dateOfBirth: row.date_of_birth,
      recordStatus: row.record_status,
      matchReasons: row.match_reasons ?? [],
      matchScore: row.match_score,
    })),
  };
}

export type DuplicateCheckResult =
  | { ok: true; duplicates: DuplicateCandidate[] }
  | { ok: false; message: string };

export async function findPersonDuplicatesAction(
  input: unknown,
): Promise<DuplicateCheckResult> {
  const auth = await getActionUser("people.create");
  if (!auth.user) return { ok: false, message: auth.error };

  const parsed = duplicateLookupSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: true, duplicates: [] };
  }

  const supabase = await createClient();
  const result = await lookupDuplicates(supabase, parsed.data);
  if (result.error) return { ok: false, message: result.error };
  return { ok: true, duplicates: result.duplicates ?? [] };
}

export type CreatePersonResult =
  | { ok: true; message: string; personId: string; warning?: string }
  | {
      ok: false;
      code?: "possible_duplicates";
      message: string;
      fieldErrors?: Record<string, string>;
      duplicates?: DuplicateCandidate[];
    };

export async function createPersonAction(input: unknown): Promise<CreatePersonResult> {
  const auth = await getActionUser("people.create");
  if (!auth.user) return { ok: false, message: auth.error };

  const parsed = createPersonSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: "Please check the highlighted fields.",
      fieldErrors: zodToFieldErrors(parsed.error),
    };
  }

  const data = parsed.data;
  const supabase = await createClient();

  let categoryId: string | null = null;
  if (data.categoryId) {
    const { data: category, error: categoryError } = await supabase
      .from("person_categories")
      .select("id, system_key, category_name")
      .eq("id", data.categoryId)
      .maybeSingle();

    if (categoryError) {
      return { ok: false, message: `Could not verify the category: ${categoryError.message}` };
    }
    if (!category) {
      return {
        ok: false,
        message: "Please check the highlighted fields.",
        fieldErrors: { categoryId: "Select a valid category." },
      };
    }
    if (category.system_key === "confirmed_member") {
      return {
        ok: false,
        message: "Please check the highlighted fields.",
        fieldErrors: {
          categoryId:
            "“Confirmed member” is set from the Membership section on the person profile.",
        },
      };
    }
    categoryId = category.id as string;
  }

  // Always check on the server: the confirmation flag only lets the
  // administrator proceed after seeing the candidates.
  const duplicateCheck = await lookupDuplicates(supabase, data);
  if (duplicateCheck.error) {
    return { ok: false, message: duplicateCheck.error };
  }
  const duplicates = duplicateCheck.duplicates ?? [];
  if (duplicates.length > 0 && !data.confirmDuplicate) {
    return {
      ok: false,
      code: "possible_duplicates",
      message:
        "Possible duplicate records found. Review them before creating a new person.",
      duplicates,
    };
  }

  const { data: created, error: insertError } = await supabase
    .from("persons")
    .insert({
      first_name: data.firstName,
      middle_name: clean(data.middleName),
      last_name: data.lastName,
      preferred_name: clean(data.preferredName),
      phone: clean(data.phone),
      email: clean(data.email),
      date_of_birth: clean(data.dateOfBirth),
      address: clean(data.address),
      emergency_contact: clean(data.emergencyContact),
      notes: clean(data.notes),
    })
    .select("id")
    .single();

  if (insertError || !created) {
    return {
      ok: false,
      message: `Could not register the person: ${insertError?.message ?? "unknown error"}`,
    };
  }

  const personId = created.id as string;
  let warning: string | undefined;

  if (categoryId) {
    const { error: assignmentError } = await supabase
      .from("person_category_assignments")
      .insert({
        person_id: personId,
        category_id: categoryId,
        effective_date: todayDateOnly(),
        assigned_by: auth.user.id,
      });
    if (assignmentError) {
      console.error("Initial category assignment failed:", assignmentError.message);
      warning =
        "The person was registered, but the initial category could not be assigned. Assign it from the profile.";
    }
  }

  revalidatePath("/people");
  revalidatePath("/dashboard");

  return {
    ok: true,
    message: `${data.firstName} ${data.lastName} has been registered.`,
    personId,
    ...(warning ? { warning } : {}),
  };
}

export async function updatePersonAction(input: unknown): Promise<ActionResult> {
  const auth = await getActionUser("people.edit");
  if (!auth.user) return { ok: false, message: auth.error };

  const parsed = updatePersonSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: "Please check the highlighted fields.",
      fieldErrors: zodToFieldErrors(parsed.error),
    };
  }

  const data = parsed.data;
  const supabase = await createClient();

  const { data: updated, error } = await supabase
    .from("persons")
    .update({
      first_name: data.firstName,
      middle_name: clean(data.middleName),
      last_name: data.lastName,
      preferred_name: clean(data.preferredName),
      phone: clean(data.phone),
      email: clean(data.email),
      date_of_birth: clean(data.dateOfBirth),
      address: clean(data.address),
      emergency_contact: clean(data.emergencyContact),
      notes: clean(data.notes),
      record_status: data.recordStatus,
    })
    .eq("id", data.personId)
    .select("id");

  if (error) {
    return { ok: false, message: `Could not update the person: ${error.message}` };
  }
  if (!updated || updated.length === 0) {
    return { ok: false, message: "That person record could not be found." };
  }

  revalidatePath("/people");
  revalidatePath(`/people/${data.personId}`);
  revalidatePath("/dashboard");

  return {
    ok: true,
    message:
      data.recordStatus === "archived"
        ? "Person record archived. It is hidden from active lists."
        : "Person details updated.",
  };
}

// ---------------------------------------------------------------------------
// Categories
// ---------------------------------------------------------------------------

export async function createCategoryAction(input: unknown): Promise<ActionResult> {
  const auth = await getActionUser("people.manage_categories");
  if (!auth.user) return { ok: false, message: auth.error };

  const parsed = createCategorySchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: "Please check the highlighted fields.",
      fieldErrors: zodToFieldErrors(parsed.error),
    };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("person_categories").insert({
    category_name: parsed.data.categoryName,
    description: clean(parsed.data.description),
  });

  if (error) {
    if (error.code === "23505") {
      return {
        ok: false,
        message: "A category with this name already exists.",
        fieldErrors: { categoryName: "A category with this name already exists." },
      };
    }
    return { ok: false, message: `Could not create the category: ${error.message}` };
  }

  revalidatePath("/people", "layout");
  return { ok: true, message: `Category “${parsed.data.categoryName}” added.` };
}

export async function updateCategoryAction(input: unknown): Promise<ActionResult> {
  const auth = await getActionUser("people.manage_categories");
  if (!auth.user) return { ok: false, message: auth.error };

  const parsed = updateCategorySchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: "Please check the highlighted fields.",
      fieldErrors: zodToFieldErrors(parsed.error),
    };
  }

  const supabase = await createClient();
  const { data: updated, error } = await supabase
    .from("person_categories")
    .update({
      category_name: parsed.data.categoryName,
      description: clean(parsed.data.description),
    })
    .eq("id", parsed.data.categoryId)
    .select("id");

  if (error) {
    if (error.code === "23505") {
      return {
        ok: false,
        message: "A category with this name already exists.",
        fieldErrors: { categoryName: "A category with this name already exists." },
      };
    }
    return { ok: false, message: `Could not update the category: ${error.message}` };
  }
  if (!updated || updated.length === 0) {
    return { ok: false, message: "That category could not be found." };
  }

  revalidatePath("/people", "layout");
  return { ok: true, message: "Category updated." };
}

export async function deleteCategoryAction(input: unknown): Promise<ActionResult> {
  const auth = await getActionUser("people.manage_categories");
  if (!auth.user) return { ok: false, message: auth.error };

  const parsed = deleteCategorySchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: "Invalid category reference." };
  }

  const supabase = await createClient();
  const { data: deleted, error } = await supabase
    .from("person_categories")
    .delete()
    .eq("id", parsed.data.categoryId)
    .select("id");

  if (error) {
    if (error.code === "23503") {
      return {
        ok: false,
        message:
          "This category is assigned to one or more people and cannot be deleted. Remove the assignments first.",
      };
    }
    return { ok: false, message: `Could not delete the category: ${error.message}` };
  }
  if (!deleted || deleted.length === 0) {
    return {
      ok: false,
      message:
        "The category could not be deleted. Standard categories are kept and can be renamed instead.",
    };
  }

  revalidatePath("/people", "layout");
  return { ok: true, message: "Category deleted." };
}

// ---------------------------------------------------------------------------
// Person category assignments
// ---------------------------------------------------------------------------

export async function assignCategoryAction(input: unknown): Promise<ActionResult> {
  const auth = await getActionUser("people.manage_categories");
  if (!auth.user) return { ok: false, message: auth.error };

  const parsed = assignCategorySchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: "Please check the highlighted fields.",
      fieldErrors: zodToFieldErrors(parsed.error),
    };
  }

  const data = parsed.data;
  const supabase = await createClient();

  const { data: category, error: categoryError } = await supabase
    .from("person_categories")
    .select("id, system_key")
    .eq("id", data.categoryId)
    .maybeSingle();

  if (categoryError) {
    return { ok: false, message: `Could not verify the category: ${categoryError.message}` };
  }
  if (!category) {
    return {
      ok: false,
      message: "Please check the highlighted fields.",
      fieldErrors: { categoryId: "Select a valid category." },
    };
  }
  if (category.system_key === "confirmed_member") {
    return {
      ok: false,
      message: "Please check the highlighted fields.",
      fieldErrors: {
        categoryId:
          "“Confirmed member” is set from the Membership section, not assigned manually.",
      },
    };
  }

  const { data: existing } = await supabase
    .from("person_category_assignments")
    .select("id")
    .eq("person_id", data.personId)
    .eq("category_id", data.categoryId)
    .maybeSingle();

  if (existing) {
    return {
      ok: false,
      message: "Please check the highlighted fields.",
      fieldErrors: { categoryId: "This category is already assigned to this person." },
    };
  }

  const { error } = await supabase.from("person_category_assignments").insert({
    person_id: data.personId,
    category_id: data.categoryId,
    effective_date: data.effectiveDate || todayDateOnly(),
    notes: clean(data.notes),
    assigned_by: auth.user.id,
  });

  if (error) {
    if (error.code === "23505") {
      return {
        ok: false,
        message: "This category is already assigned to this person.",
      };
    }
    if (error.code === "23503") {
      return { ok: false, message: "That person or category could not be found." };
    }
    return { ok: false, message: `Could not assign the category: ${error.message}` };
  }

  revalidatePath("/people", "layout");
  return { ok: true, message: "Category assigned." };
}

export async function removeCategoryAction(input: unknown): Promise<ActionResult> {
  const auth = await getActionUser("people.manage_categories");
  if (!auth.user) return { ok: false, message: auth.error };

  const parsed = removeCategoryAssignmentSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: "Invalid category assignment." };
  }

  const supabase = await createClient();
  const { data: deleted, error } = await supabase
    .from("person_category_assignments")
    .delete()
    .eq("id", parsed.data.assignmentId)
    .eq("person_id", parsed.data.personId)
    .select("id");

  if (error) {
    return { ok: false, message: `Could not remove the category: ${error.message}` };
  }
  if (!deleted || deleted.length === 0) {
    return {
      ok: false,
      message:
        "The category could not be removed. “Confirmed member” is maintained automatically from membership records.",
    };
  }

  revalidatePath("/people", "layout");
  return { ok: true, message: "Category removed." };
}

// ---------------------------------------------------------------------------
// Membership status (append-only history; trigger keeps confirmed category)
// ---------------------------------------------------------------------------

export async function updateMembershipStatusAction(
  input: unknown,
): Promise<ActionResult> {
  const auth = await getActionUser("membership.update_status");
  if (!auth.user) return { ok: false, message: auth.error };

  const parsed = updateMembershipStatusSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: "Please check the highlighted fields.",
      fieldErrors: zodToFieldErrors(parsed.error),
    };
  }

  const data = parsed.data;
  const supabase = await createClient();

  const { data: latest, error: latestError } = await supabase
    .from("membership_records")
    .select("membership_status")
    .eq("person_id", data.personId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (latestError) {
    return {
      ok: false,
      message: `Could not check the current membership status: ${latestError.message}`,
    };
  }
  if (latest?.membership_status === data.membershipStatus) {
    return {
      ok: false,
      message: "Please check the highlighted fields.",
      fieldErrors: {
        membershipStatus: "This person already has that membership status.",
      },
    };
  }

  const isConfirmed = data.membershipStatus === "confirmed_member";
  const { error } = await supabase.from("membership_records").insert({
    person_id: data.personId,
    membership_status: data.membershipStatus,
    confirmation_date: isConfirmed ? clean(data.confirmationDate) : null,
    confirmation_authority: isConfirmed ? clean(data.confirmationAuthority) : null,
    notes: clean(data.notes),
  });

  if (error) {
    if (error.code === "23503") {
      return { ok: false, message: "That person record could not be found." };
    }
    return {
      ok: false,
      message: `Could not record the membership status: ${error.message}`,
    };
  }

  revalidatePath("/people", "layout");
  revalidatePath("/dashboard");
  return { ok: true, message: "Membership status updated." };
}

// ---------------------------------------------------------------------------
// Consent records
// ---------------------------------------------------------------------------

export async function recordConsentAction(input: unknown): Promise<ActionResult> {
  const auth = await getActionUser("people.edit");
  if (!auth.user) return { ok: false, message: auth.error };

  const parsed = recordConsentSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: "Please check the highlighted fields.",
      fieldErrors: zodToFieldErrors(parsed.error),
    };
  }

  const data = parsed.data;
  const supabase = await createClient();

  const { error } = await supabase.from("consent_records").insert({
    person_id: data.personId,
    consent_type: data.consentType,
    consent_status: data.consentStatus,
    withdrawal_date:
      data.consentStatus === "withdrawn" ? clean(data.withdrawalDate) : null,
    notes: clean(data.notes),
  });

  if (error) {
    if (error.code === "23503") {
      return { ok: false, message: "That person record could not be found." };
    }
    return { ok: false, message: `Could not save the consent record: ${error.message}` };
  }

  revalidatePath(`/people/${data.personId}`);
  return { ok: true, message: "Consent record saved." };
}

export async function withdrawConsentAction(input: unknown): Promise<ActionResult> {
  const auth = await getActionUser("people.edit");
  if (!auth.user) return { ok: false, message: auth.error };

  const parsed = withdrawConsentSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: "Please check the highlighted fields.",
      fieldErrors: zodToFieldErrors(parsed.error),
    };
  }

  const { personId, consentId, withdrawalDate } = parsed.data;
  const supabase = await createClient();

  const { data: updated, error } = await supabase
    .from("consent_records")
    .update({
      consent_status: "withdrawn",
      withdrawal_date: withdrawalDate,
    })
    .eq("id", consentId)
    .eq("person_id", personId)
    .neq("consent_status", "withdrawn")
    .select("id");

  if (error) {
    return {
      ok: false,
      message: `Could not withdraw the consent record: ${error.message}`,
    };
  }
  if (!updated || updated.length === 0) {
    return {
      ok: false,
      message: "That consent record could not be found or was already withdrawn.",
    };
  }

  revalidatePath(`/people/${personId}`);
  return { ok: true, message: "Consent recorded as withdrawn." };
}
