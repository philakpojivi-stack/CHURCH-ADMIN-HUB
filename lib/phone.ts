/**
 * Normalises a phone number for tel: and sms: links. Returns null when the
 * value does not contain enough digits to dial or message.
 */
export function dialablePhone(phone: string | null | undefined): string | null {
  if (!phone) return null;
  const trimmed = phone.trim();
  if (!trimmed) return null;
  const digits = trimmed.replace(/\D/g, "");
  if (digits.length < 7) return null;
  return trimmed.startsWith("+") ? `+${digits}` : digits;
}

/** Builds a tel: or sms: href that opens the phone's calling/texting app. */
export function phoneHref(
  phone: string | null | undefined,
  scheme: "tel" | "sms",
): string | null {
  const dialable = dialablePhone(phone);
  return dialable ? `${scheme}:${dialable}` : null;
}
