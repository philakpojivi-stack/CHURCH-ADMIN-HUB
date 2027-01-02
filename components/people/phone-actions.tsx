import { MessageSquare, Phone } from "lucide-react";

import { Button } from "@/components/ui/button";
import { phoneHref } from "@/lib/phone";
import { cn } from "@/lib/utils";

/**
 * Call and Text links that open the phone's dialer or messaging app via
 * tel: / sms: links. Renders nothing when the number is missing or invalid.
 */
export function PhoneActions({
  phone,
  className,
}: {
  phone: string | null | undefined;
  className?: string;
}) {
  const telHref = phoneHref(phone, "tel");
  const smsHref = phoneHref(phone, "sms");
  if (!telHref || !smsHref) return null;

  return (
    <div className={cn("flex flex-wrap items-center gap-1", className)}>
      <Button asChild variant="outline" size="xs">
        <a href={telHref} aria-label={`Call ${phone}`}>
          <Phone />
          Call
        </a>
      </Button>
      <Button asChild variant="outline" size="xs">
        <a href={smsHref} aria-label={`Text ${phone}`}>
          <MessageSquare />
          Text
        </a>
      </Button>
    </div>
  );
}
