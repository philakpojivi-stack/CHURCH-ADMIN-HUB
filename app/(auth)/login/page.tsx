import type { Metadata } from "next";

import { LoginForm } from "@/components/auth/login-form";
import { sanitizeNextPath } from "@/lib/auth/redirect";

export const metadata: Metadata = {
  title: "Sign in",
};

function errorMessageFor(code: string | undefined): string | null {
  switch (code) {
    case "suspended":
      return "This account has been suspended. Contact a system administrator.";
    case "link-invalid":
      return "That verification link is invalid or has expired. Request a new one.";
    default:
      return null;
  }
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; next?: string }>;
}) {
  const params = await searchParams;
  const nextPath = sanitizeNextPath(params.next);

  return (
    <div>
      <div className="mb-7 space-y-1.5">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-purple">
          Administrator access
        </p>
        <h2 className="text-2xl font-semibold tracking-tight text-brand-charcoal">
          Sign in to your workspace
        </h2>
        <p className="text-sm text-muted-foreground">
          Use the account provided by your system administrator.
        </p>
      </div>
      <LoginForm nextPath={nextPath} initialError={errorMessageFor(params.error)} />
    </div>
  );
}
