import { BadgeCheck } from "lucide-react";
import { cn } from "@/lib/utils";

export function VerifiedBadge({ className, withLabel = false }: { className?: string; withLabel?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-1 text-primary", className)} title="Verified LASU student">
      <BadgeCheck className="size-3.5 shrink-0" aria-hidden="true" />
      {withLabel ? <span className="text-xs font-medium">Verified student</span> : <span className="sr-only">Verified student</span>}
    </span>
  );
}
