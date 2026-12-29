/**
 * Ensures post-login redirect targets stay within this application.
 * Only same-origin absolute paths are accepted.
 */
export function sanitizeNextPath(value: string | null | undefined): string {
  if (!value) return "/dashboard";
  if (!value.startsWith("/") || value.startsWith("//") || value.includes("\\")) {
    return "/dashboard";
  }
  if (value.startsWith("/auth") || value.startsWith("/login")) {
    return "/dashboard";
  }
  return value;
}
