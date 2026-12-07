"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CircleCheck, Eye, MoreHorizontal, Pause, Pencil, Play, Sparkles, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { deleteListingAction, setListingStatusAction } from "@/features/listings/actions";
import type { MyListing } from "@/features/listings/queries";

export function ListingActionsMenu({ listing }: { listing: Pick<MyListing, "id" | "title" | "status"> }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [confirm, setConfirm] = useState<null | "delete" | "sold">(null);

  function run(fn: () => Promise<{ ok: true; message?: string } | { ok: false; error: string }>) {
    startTransition(async () => {
      const res = await fn();
      if (res.ok) {
        toast.success(res.message ?? "Done");
        router.refresh();
      } else toast.error(res.error);
      setConfirm(null);
    });
  }

  const s = listing.status;
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon-sm" disabled={pending} aria-label={`Actions for ${listing.title}`}>
            <MoreHorizontal className="size-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-48">
          {(s === "active" || s === "sold") && (
            <DropdownMenuItem asChild>
              <Link href={`/listings/${listing.id}`}>
                <Eye /> View listing
              </Link>
            </DropdownMenuItem>
          )}
          {s !== "sold" && s !== "removed" && (
            <DropdownMenuItem asChild>
              <Link href={`/dashboard/listings/${listing.id}/edit`}>
                <Pencil /> Edit
              </Link>
            </DropdownMenuItem>
          )}
          {s === "active" && (
            <DropdownMenuItem asChild>
              <Link href={`/dashboard/listings/${listing.id}/promote`}>
                <Sparkles /> Feature this listing
              </Link>
            </DropdownMenuItem>
          )}
          {s === "active" && (
            <DropdownMenuItem onSelect={() => run(() => setListingStatusAction(listing.id, "pause"))}>
              <Pause /> Pause
            </DropdownMenuItem>
          )}
          {s === "paused" && (
            <DropdownMenuItem onSelect={() => run(() => setListingStatusAction(listing.id, "resume"))}>
              <Play /> Resume
            </DropdownMenuItem>
          )}
          {(s === "active" || s === "paused") && (
            <DropdownMenuItem onSelect={() => setConfirm("sold")}>
              <CircleCheck /> Mark as sold
            </DropdownMenuItem>
          )}
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" onSelect={() => setConfirm("delete")}>
            <Trash2 /> Delete
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <AlertDialog open={confirm !== null} onOpenChange={(open) => !open && !pending && setConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{confirm === "delete" ? "Delete this listing?" : "Mark as sold?"}</AlertDialogTitle>
            <AlertDialogDescription>
              {confirm === "delete"
                ? `“${listing.title}” will be removed from CampusCycle. This can't be undone.`
                : `“${listing.title}” will show as sold and buyers won't be able to contact you about it.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pending}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={pending}
              className={confirm === "delete" ? "bg-destructive text-white hover:bg-destructive/90" : undefined}
              onClick={(event) => {
                event.preventDefault();
                run(() => (confirm === "delete" ? deleteListingAction(listing.id) : setListingStatusAction(listing.id, "sold")));
              }}
            >
              {confirm === "delete" ? "Delete" : "Mark as sold"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
