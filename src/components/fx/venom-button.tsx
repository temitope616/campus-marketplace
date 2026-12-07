import Link from "next/link";
import { cn } from "@/lib/utils";

const drops = [
  { x: "18%", dx: "-6px", dy: "22px", s: "18px", d: "0ms" },
  { x: "42%", dx: "4px", dy: "30px", s: "22px", d: "40ms" },
  { x: "66%", dx: "-3px", dy: "18px", s: "16px", d: "80ms" },
  { x: "84%", dx: "8px", dy: "-20px", s: "18px", d: "20ms" },
  { x: "30%", dx: "-4px", dy: "-16px", s: "14px", d: "60ms" },
];

/**
 * "Venom" call-to-action: a liquid button. On hover, droplets stretch out of the
 * button and snap back, merged by the SVG goo filter (#cc-goo in FxDefs).
 * Pure CSS — no JavaScript. Static for reduced-motion users.
 */
export function VenomButton({ href, className, children }: { href: string; className?: string; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className={cn(
        "cc-venom group relative inline-flex h-12 items-center justify-center rounded-lg px-6 text-[0.9375rem] font-medium text-primary-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
        className
      )}
    >
      <span aria-hidden="true" className="cc-venom-goo">
        <span className="cc-venom-body" />
        {drops.map((d, i) => (
          <span
            key={i}
            className="cc-venom-drop"
            style={{ "--x": d.x, "--dx": d.dx, "--dy": d.dy, "--s": d.s, "--d": d.d } as React.CSSProperties}
          />
        ))}
      </span>
      <span className="relative inline-flex items-center gap-2">{children}</span>
    </Link>
  );
}
