import Form from "next/form";
import { Search } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Keyword search. A plain GET form to /marketplace, so it works even before
 * JavaScript loads; next/form upgrades it to client-side navigation.
 */
export function SearchBar({
  className,
  defaultValue,
  size = "default",
}: {
  className?: string;
  defaultValue?: string;
  size?: "default" | "lg";
}) {
  return (
    <Form action="/marketplace" role="search" className={cn("relative w-full", className)}>
      <label htmlFor={`search-${size}`} className="sr-only">
        Search CampusCycle
      </label>
      <Search
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute top-1/2 -translate-y-1/2 text-muted-foreground",
          size === "lg" ? "left-4 size-5" : "left-3 size-4"
        )}
      />
      <input
        id={`search-${size}`}
        name="q"
        type="search"
        defaultValue={defaultValue}
        placeholder="Search laptops, textbooks, phones, hostel items…"
        autoComplete="off"
        enterKeyHint="search"
        className={cn(
          "w-full rounded-lg border border-input bg-card text-foreground placeholder:text-muted-foreground",
          "outline-none transition-[border-color,box-shadow] focus:border-ring focus:ring-3 focus:ring-ring/15",
          size === "lg" ? "h-13 pl-12 pr-28 text-base" : "h-10 pl-9 pr-3 text-sm"
        )}
      />
      {size === "lg" && (
        <button
          type="submit"
          className="absolute top-1/2 right-1.5 h-10 -translate-y-1/2 rounded-md bg-primary px-5 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary-hover focus-visible:ring-3 focus-visible:ring-ring/40 outline-none"
        >
          Search
        </button>
      )}
    </Form>
  );
}
