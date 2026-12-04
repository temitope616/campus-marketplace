"use client";

import { Heart } from "lucide-react";
import { cn } from "@/lib/utils";
import { useFavourites } from "./favourites-provider";

export function FavouriteButton({
  productId,
  title,
  variant = "overlay",
  className,
}: {
  productId: string;
  title: string;
  variant?: "overlay" | "outline";
  className?: string;
}) {
  const { isSaved, toggle } = useFavourites();
  const saved = isSaved(productId);

  return (
    <button
      type="button"
      onClick={(event) => {
        event.preventDefault(); // cards are links
        event.stopPropagation();
        void toggle(productId);
      }}
      aria-pressed={saved}
      aria-label={saved ? `Remove ${title} from favourites` : `Save ${title} to favourites`}
      className={cn(
        "flex items-center justify-center gap-2 rounded-full transition-[transform,background-color] active:scale-90 focus-visible:ring-3 focus-visible:ring-ring/40 outline-none",
        variant === "overlay" && "size-9 bg-card/90 text-foreground shadow-card backdrop-blur hover:bg-card",
        variant === "outline" && "h-11 border border-border bg-card px-4 text-sm font-medium hover:bg-muted",
        className
      )}
    >
      <Heart
        className={cn("size-[1.05rem] transition-colors", saved ? "cc-heart-pop fill-destructive text-destructive" : "text-foreground")}
        aria-hidden="true"
      />
      {variant === "outline" && (saved ? "Saved" : "Save")}
    </button>
  );
}
