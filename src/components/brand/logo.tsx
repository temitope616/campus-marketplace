import Link from "next/link";
import { cn } from "@/lib/utils";

/**
 * CampusCycle mark: two arcs chasing each other around a centre point —
 * an item leaving one owner and arriving with the next.
 */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      aria-hidden="true"
      className={cn("size-8 shrink-0", className)}
    >
      <rect width="32" height="32" rx="8" className="fill-primary" />
      <path
        d="M9.2 18.6a7 7 0 0 1 11.6-8.1"
        fill="none"
        stroke="white"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
      <path d="M22.9 8.2l-1.4 4.6-4.4-1.9z" fill="white" />
      <path
        d="M22.8 13.4a7 7 0 0 1-11.6 8.1"
        fill="none"
        stroke="white"
        strokeOpacity="0.72"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
      <path d="M9.1 23.8l1.4-4.6 4.4 1.9z" fill="white" fillOpacity="0.72" />
    </svg>
  );
}

export function Logo({
  className,
  href = "/",
}: {
  className?: string;
  href?: string;
}) {
  return (
    <Link
      href={href}
      className={cn(
        "inline-flex items-center gap-2 rounded-md focus-visible:ring-3 focus-visible:ring-ring/40 outline-none",
        className
      )}
      aria-label="CampusCycle home"
    >
      <LogoMark />
      <span className="font-heading text-[1.15rem] font-semibold tracking-tight text-foreground">
        Campus<span className="text-primary">Cycle</span>
      </span>
    </Link>
  );
}
