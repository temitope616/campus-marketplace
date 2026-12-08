"use client";

import { useState } from "react";
import { Heart } from "lucide-react";
import { flyHeart } from "@/components/fx/fly-heart";
import { cn } from "@/lib/utils";
import { useFavourites } from "./favourites-provider";

const SPARKS = [0, 60, 120, 180, 240, 300];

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
  const [burst, setBurst] = useState(0);

  return (
    <button
      type="button"
      onClick={(event) => {
        event.preventDefault(); // cards are links
        event.stopPropagation();
        if (!saved) {
          setBurst((n) => n + 1);
          flyHeart(event.currentTarget);
        }
        void toggle(productId);
      }}
      aria-pressed={saved}
      aria-label={saved ? `Remove ${title} from favourites` : `Save ${title} to favourites`}
      className={cn(
        "relative flex items-center justify-center gap-2 rounded-full transition-[transform,background-color,box-shadow] duration-200 active:scale-85 focus-visible:ring-3 focus-visible:ring-ring/40 outline-none",
        variant === "overlay" && "size-9 bg-card/85 text-foreground shadow-card backdrop-blur-md hover:scale-110 hover:bg-card",
        variant === "outline" && "h-11 border border-border bg-card px-4 text-sm font-medium hover:bg-muted",
        className
      )}
    >
      <span className="relative flex">
        <Heart
          className={cn("size-[1.05rem] transition-colors duration-200", saved ? "cc-heart-pop fill-destructive text-destructive" : "text-foreground")}
          aria-hidden="true"
        />
        {burst > 0 && (
          <span key={burst} aria-hidden="true" className="cc-burst -m-2">
            {SPARKS.map((a) => (
              <i key={a} style={{ "--a": `${a}deg` } as React.CSSProperties} />
            ))}
          </span>
        )}
      </span>
      {variant === "outline" && (saved ? "Saved" : "Save")}
    </button>
  );
}
