import { describe, expect, it } from "vitest";

import {
  changePasswordSchema,
  forgotPasswordSchema,
  loginSchema,
  passwordSchema,
  resetPasswordSchema,
} from "@/lib/validation/auth";
import {
  createRestrictedUserSchema,
  createUserSchema,
  updateUserSchema,
} from "@/lib/validation/users";

const ROLE_A = "11111111-1111-4111-8111-111111111111";
const ROLE_B = "22222222-2222-4222-8222-222222222222";

describe("auth validation", () => {
  it("normalises email addresses on login", () => {
    const parsed = loginSchema.parse({
      email: "  Admin@Example.COM ",
      password: "secret",
    });
    expect(parsed.email).toBe("admin@example.com");
  });

  it("rejects invalid emails and empty passwords", () => {
    const badEmail = loginSchema.safeParse({ email: "not-an-email", password: "x" });
    expect(badEmail.success).toBe(false);

    const emptyPassword = loginSchema.safeParse({
      email: "admin@example.com",
      password: "",
    });
    expect(emptyPassword.success).toBe(false);
  });

  it("enforces the password policy", () => {
    expect(passwordSchema.safeParse("short1A").success).toBe(false);
    expect(passwordSchema.safeParse("alllowercase1").success).toBe(false);
    expect(passwordSchema.safeParse("ALLUPPERCASE1").success).toBe(false);
    expect(passwordSchema.safeParse("NoNumberHere").success).toBe(false);
    expect(passwordSchema.safeParse("GoodPass1").success).toBe(true);
    expect(passwordSchema.safeParse(`Aa1${"x".repeat(70)}`).success).toBe(false);
  });

  it("requires matching passwords on reset", () => {
    const mismatch = resetPasswordSchema.safeParse({
      password: "GoodPass1",
      confirmPassword: "Different1",
    });
    expect(mismatch.success).toBe(false);
    if (!mismatch.success) {
      expect(mismatch.error.issues[0]?.path).toEqual(["confirmPassword"]);
    }

    expect(
      resetPasswordSchema.safeParse({
        password: "GoodPass1",
        confirmPassword: "GoodPass1",
      }).success,
    ).toBe(true);
  });

  it("validates forgot-password email", () => {
    expect(forgotPasswordSchema.safeParse({ email: "bad" }).success).toBe(false);
    expect(
      forgotPasswordSchema.safeParse({ email: "leader@example.com" }).success,
    ).toBe(true);
  });

  it("validates signed-in password changes", () => {
    expect(
      changePasswordSchema.safeParse({
        currentPassword: "Temporary1",
        password: "NewPassword1",
        confirmPassword: "NewPassword1",
      }).success,
    ).toBe(true);

    const mismatch = changePasswordSchema.safeParse({
      currentPassword: "Temporary1",
      password: "NewPassword1",
      confirmPassword: "Different1",
    });
    expect(mismatch.success).toBe(false);
    if (!mismatch.success) {
      expect(mismatch.error.issues[0]?.path).toEqual(["confirmPassword"]);
    }

    const unchanged = changePasswordSchema.safeParse({
      currentPassword: "SamePassword1",
      password: "SamePassword1",
      confirmPassword: "SamePassword1",
    });
    expect(unchanged.success).toBe(false);
    if (!unchanged.success) {
      expect(unchanged.error.issues[0]?.path).toEqual(["password"]);
    }

    expect(
      changePasswordSchema.safeParse({
        currentPassword: "",
        password: "NewPassword1",
        confirmPassword: "NewPassword1",
      }).success,
    ).toBe(false);
    expect(
      changePasswordSchema.safeParse({
        currentPassword: "Temporary1",
        password: "weak",
        confirmPassword: "weak",
      }).success,
    ).toBe(false);
  });
});

describe("user management validation", () => {
  const baseUser = {
    fullName: "Grace Okoro",
    email: "Grace@Example.com",
    phone: "",
    password: "Temporary1",
    roleIds: [ROLE_A],
  };

  it("accepts a valid new administrator and normalises fields", () => {
    const parsed = createUserSchema.parse(baseUser);
    expect(parsed.email).toBe("grace@example.com");
    expect(parsed.phone).toBe("");
    expect(parsed.roleIds).toEqual([ROLE_A]);
  });

  it("requires at least one role", () => {
    const result = createUserSchema.safeParse({ ...baseUser, roleIds: [] });
    expect(result.success).toBe(false);
  });

  it("rejects duplicate or malformed role identifiers", () => {
    expect(
      createUserSchema.safeParse({ ...baseUser, roleIds: ["not-a-uuid"] }).success,
    ).toBe(false);
  });

  it("rejects weak names, emails, phones and passwords", () => {
    expect(createUserSchema.safeParse({ ...baseUser, fullName: "A" }).success).toBe(false);
    expect(createUserSchema.safeParse({ ...baseUser, email: "nope" }).success).toBe(false);
    expect(
      createUserSchema.safeParse({ ...baseUser, phone: "call-me-maybe" }).success,
    ).toBe(false);
    expect(
      createUserSchema.safeParse({ ...baseUser, password: "weak" }).success,
    ).toBe(false);
  });

  it("allows an empty or valid phone number", () => {
    expect(createUserSchema.safeParse({ ...baseUser, phone: "" }).success).toBe(true);
    expect(
      createUserSchema.safeParse({ ...baseUser, phone: "+234 801-234-5678" }).success,
    ).toBe(true);
  });

  it("accepts restricted ministry accounts with an optional cell name", () => {
    const parsed = createRestrictedUserSchema.parse({
      fullName: "  Grace Okoro  ",
      email: "Grace@Example.com",
      phone: "",
      password: "Temporary1",
      cellName: "  Grace Fellowship Cell  ",
    });
    expect(parsed.fullName).toBe("Grace Okoro");
    expect(parsed.email).toBe("grace@example.com");
    expect(parsed.cellName).toBe("Grace Fellowship Cell");
    expect(parsed.accountType).toBe("cell_leader");

    expect(
      createRestrictedUserSchema.safeParse({
        fullName: "Grace Okoro",
        email: "grace@example.com",
        phone: "",
        password: "Temporary1",
      }).success,
    ).toBe(true);

    expect(
      createRestrictedUserSchema.safeParse({
        fullName: "Grace Okoro",
        email: "grace@example.com",
        phone: "",
        password: "Temporary1",
        cellName: "A",
      }).success,
    ).toBe(false);

    expect(
      createRestrictedUserSchema.safeParse({
        fullName: "A",
        email: "not-an-email",
        phone: "",
        password: "weak",
      }).success,
    ).toBe(false);
  });

  it("accepts the Cell Ministry Manager ministry account type", () => {
    const parsed = createRestrictedUserSchema.parse({
      fullName: "Paul Adeyemi",
      email: "paul@example.com",
      phone: "",
      password: "Temporary1",
      accountType: "cell_ministry_manager",
    });
    expect(parsed.accountType).toBe("cell_ministry_manager");
    expect(
      createRestrictedUserSchema.parse({
        fullName: "Ruth Adebayo",
        email: "ruth@example.com",
        phone: "",
        password: "Temporary1",
        accountType: "discipleship_foundation_manager",
      }).accountType,
    ).toBe("discipleship_foundation_manager");
    expect(
      createRestrictedUserSchema.safeParse({
        fullName: "Paul Adeyemi",
        email: "paul@example.com",
        phone: "",
        password: "Temporary1",
        accountType: "super_user",
      }).success,
    ).toBe(false);
  });

  it("validates administrator updates", () => {
    const valid = updateUserSchema.safeParse({
      userId: ROLE_A,
      fullName: "Grace Okoro",
      phone: "",
      accountStatus: "suspended",
      roleIds: [ROLE_A, ROLE_B],
    });
    expect(valid.success).toBe(true);

    expect(
      updateUserSchema.safeParse({
        userId: "bad",
        fullName: "Grace Okoro",
        phone: "",
        accountStatus: "deleted",
        roleIds: [ROLE_A],
      }).success,
    ).toBe(false);
  });
});
