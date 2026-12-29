import { Layers } from "lucide-react";

import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export function ModulePlaceholder({
  title,
  description,
  stage,
  permission,
  plannedFeatures,
}: {
  title: string;
  description: string;
  stage: string;
  permission: string;
  plannedFeatures: string[];
}) {
  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <PageHeader title={title} description={description} />

      <Card className="border-primary/10 shadow-sm">
        <CardContent className="flex flex-col gap-4 p-6 sm:flex-row sm:items-center">
          <div className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-brand-lavender text-brand-purple">
            <Layers className="size-5" />
          </div>
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-semibold text-brand-charcoal">
                Module route protected and ready
              </h2>
              <Badge
                variant="secondary"
                className="bg-brand-lavender text-brand-purple"
              >
                Planned · {stage}
              </Badge>
            </div>
            <p className="text-sm leading-relaxed text-muted-foreground">
              This workspace route is in place with server-side authorisation
              and Row Level Security. The module itself is scheduled for{" "}
              {stage} of the implementation plan.
            </p>
          </div>
        </CardContent>
      </Card>

      <Card className="shadow-sm">
        <CardHeader>
          <CardTitle className="text-base">Planned capabilities</CardTitle>
          <CardDescription>
            From the approved development blueprint for this module.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ul className="grid gap-2.5 sm:grid-cols-2">
            {plannedFeatures.map((feature) => (
              <li
                key={feature}
                className="flex items-start gap-2.5 text-sm text-muted-foreground"
              >
                <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-brand-gold" />
                <span>{feature}</span>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>

      <p className="text-xs text-muted-foreground">
        Access gate:{" "}
        <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-[11px] text-foreground">
          {permission}
        </code>{" "}
        — enforced on the server, in server actions and in PostgreSQL policies.
      </p>
    </div>
  );
}
