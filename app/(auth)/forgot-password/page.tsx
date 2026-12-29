import type { Metadata } from "next";

import { ForgotPasswordForm } from "@/components/auth/forgot-password-form";

export const metadata: Metadata = {
  title: "Forgot password",
};

export default function ForgotPasswordPage() {
  return (
    <div>
      <div className="mb-7 space-y-1.5">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-purple">
          Account recovery
        </p>
        <h2 className="text-2xl font-semibold tracking-tight text-brand-charcoal">
          Forgot your password?
        </h2>
        <p className="text-sm text-muted-foreground">
          Enter your administrator email address and we will send you a secure
          link to set a new password.
        </p>
      </div>
      <ForgotPasswordForm />
    </div>
  );
}
