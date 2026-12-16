import { ExternalLink, ImageOff, MessageCircle } from "lucide-react";
import { cn } from "@/lib/utils";

/** A private verification photo (signed link that expires after 10 minutes). */
export function PrivatePhoto({ url, label }: { url: string | null; label: string }) {
  return (
    <figure className="min-w-0">
      {url ? (
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className={cn(
            "group relative block overflow-hidden rounded-lg border border-border bg-muted",
            "aspect-square sm:aspect-[4/3]"
          )}
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- signed, expiring private URL */}
          <img src={url} alt={label} loading="lazy" className="size-full object-cover" />
          <span className="absolute right-1.5 bottom-1.5 hidden items-center gap-1 rounded bg-foreground/80 px-1.5 py-0.5 text-xs text-background sm:inline-flex">
            Open <ExternalLink className="size-3" />
          </span>
        </a>
      ) : (
        <div className="flex aspect-square flex-col items-center justify-center gap-1 rounded-lg bg-muted p-2 text-center text-[11px] text-muted-foreground sm:aspect-[4/3]">
          <ImageOff className="size-4" /> No photo
        </div>
      )}
      <figcaption className="mt-1 truncate text-center text-xs text-muted-foreground">{label}</figcaption>
    </figure>
  );
}

/** +2348031234567 → clickable WhatsApp chat link. */
export function WhatsAppLink({ number }: { number: string }) {
  const local = number.startsWith("+234") ? "0" + number.slice(4) : number;
  return (
    <a
      href={`https://wa.me/${number.replace(/\D/g, "")}`}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
    >
      <MessageCircle className="size-3.5" /> {local}
    </a>
  );
}
