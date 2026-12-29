import Link from "next/link";

import { BrandLogo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-brand-soft px-6 py-16 text-center">
      <BrandLogo />
      <p className="mt-10 text-xs font-semibold uppercase tracking-[0.2em] text-brand-purple">
        404
      </p>
      <h1 className="mt-2 text-2xl font-semibold tracking-tight text-brand-charcoal">
        Page not found
      </h1>
      <p className="mt-2 max-w-sm text-sm text-muted-foreground">
        The page you are looking for does not exist or is not available in this
        workspace.
      </p>
      <Button asChild className="mt-6">
        <Link href="/dashboard">Return to dashboard</Link>
      </Button>
    </div>
  );
}
