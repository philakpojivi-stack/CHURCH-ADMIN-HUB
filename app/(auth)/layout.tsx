import { BrandLogo } from "@/components/brand/logo";

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="grid min-h-screen bg-white lg:grid-cols-[1.05fr_1fr]">
      {/* Brand panel */}
      <div className="relative hidden overflow-hidden bg-[#2e1659] p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-24 -top-24 size-96 rounded-full border border-brand-gold/20"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-32 -left-20 size-[28rem] rounded-full border border-white/10"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute bottom-1/3 right-16 size-2.5 rounded-full bg-brand-gold/80"
        />

        <BrandLogo variant="light" className="relative" />

        <div className="relative max-w-md space-y-5">
          <div className="h-0.5 w-12 rounded-full bg-brand-gold" />
          <h1 className="text-3xl font-semibold leading-tight tracking-tight text-white">
            Church administration, organised and accountable.
          </h1>
          <p className="text-sm leading-relaxed text-white/70">
            The central workspace for Christ Embassy Oreyo — people records,
            attendance, ministry administration, programmes, reporting and
            permission-aware AI assistance in one secure platform.
          </p>
          <div className="flex flex-wrap gap-x-6 gap-y-2 pt-2 text-[11px] font-medium uppercase tracking-[0.18em] text-white/55">
            <span>Centralised</span>
            <span>Accountable</span>
            <span>Accurate</span>
            <span>Coordinated</span>
            <span>Intelligent</span>
          </div>
        </div>

        <p className="relative text-xs text-white/45">
          Private application for authorised church administrators.
        </p>
      </div>

      {/* Form panel */}
      <div className="flex min-h-screen flex-col justify-center px-6 py-10 sm:px-10 lg:px-16">
        <div className="mx-auto w-full max-w-md">
          <div className="mb-8 lg:hidden">
            <BrandLogo />
          </div>
          {children}
          <p className="mt-10 flex items-start gap-2 border-t border-border/70 pt-4 text-xs leading-relaxed text-muted-foreground">
            <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-brand-gold" />
            Authorised administrators only. Accounts are provisioned by a system
            administrator — there is no public sign-up.
          </p>
        </div>
      </div>
    </div>
  );
}
