"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { getMyFavouriteIdsAction } from "@/features/favourites/actions";
import { toggleFavouriteAction } from "@/features/listings/actions";

type Ctx = { isSaved: (id: string) => boolean; toggle: (id: string) => Promise<void>; ready: boolean };

const FavouritesContext = createContext<Ctx | null>(null);

/** Keeps every heart icon on the page in sync with the user's saved items. */
export function FavouritesProvider({ children }: { children: React.ReactNode }) {
  const [ids, setIds] = useState<Set<string>>(new Set());
  const [ready, setReady] = useState(false);
  const router = useRouter();

  useEffect(() => {
    let cancelled = false;
    getMyFavouriteIdsAction()
      .then((res) => {
        if (!cancelled) {
          setIds(new Set(res.ids));
          setReady(true);
        }
      })
      .catch(() => setReady(true));
    return () => {
      cancelled = true;
    };
  }, []);

  const toggle = useCallback(
    async (id: string) => {
      const wasSaved = ids.has(id);
      // Optimistic update: the heart responds instantly.
      setIds((prev) => {
        const next = new Set(prev);
        if (wasSaved) next.delete(id);
        else next.add(id);
        return next;
      });
      const res = await toggleFavouriteAction(id);
      if (!res.ok) {
        setIds((prev) => {
          const next = new Set(prev);
          if (wasSaved) next.add(id);
          else next.delete(id);
          return next;
        });
        if (res.needsLogin) {
          router.push(`/login?next=${encodeURIComponent(window.location.pathname)}`);
        } else {
          toast.error(res.error);
        }
        return;
      }
      toast.success(res.favourited ? "Saved to your favourites" : "Removed from favourites", { duration: 2000 });
    },
    [ids, router]
  );

  const value = useMemo(() => ({ isSaved: (id: string) => ids.has(id), toggle, ready }), [ids, toggle, ready]);
  return <FavouritesContext value={value}>{children}</FavouritesContext>;
}

export function useFavourites(): Ctx {
  const ctx = useContext(FavouritesContext);
  if (!ctx) throw new Error("useFavourites must be used inside FavouritesProvider");
  return ctx;
}
