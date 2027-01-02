import type { ReactNode } from "react";
import Link from "next/link";

/**
 * Links a person to the People register when the signed-in user can open it.
 * Ministry users without `people.view` still see the name as plain text.
 */
export function PersonReference({
  personId,
  canViewPeople,
  children,
}: {
  personId: string;
  canViewPeople: boolean;
  children: ReactNode;
}) {
  if (!canViewPeople || !personId) {
    return <span className="font-medium">{children}</span>;
  }

  return (
    <Link
      href={`/people/${personId}`}
      className="font-medium text-primary hover:underline"
    >
      {children}
    </Link>
  );
}
