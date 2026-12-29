import type { Metadata } from "next";

import { ResetPasswordForm } from "@/components/auth/reset-password-form";

export const metadata: Metadata = {
  title: "Reset password",
};

export default function ResetPasswordPage() {
  return (
    <div>
      <div className="mb-7 space-y-1.5">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-purple">
          Account recovery
        </p>
        <h2 className="text-2xl font-semibold tracking-tight text-brand-charcoal">
          Set a new password
        </h2>
        <p className="text-sm text-muted-foreground">
          Choose a strong password for your administrator account.
        </p>
      </div>
      <ResetPasswordForm />
    </div>
  );
}
