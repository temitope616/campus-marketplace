import type { Metadata } from "next";
import Link from "next/link";
import { MessageCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/dashboard/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { TimeAgo } from "@/components/shared/time-ago";
import { UserAvatar } from "@/components/shared/user-avatar";
import { ListingImage } from "@/components/listings/listing-image";
import { getInbox } from "@/features/messaging/queries";
import { formatNaira } from "@/lib/money";
import { requireUser } from "@/lib/session";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Messages" };

export default async function MessagesPage({ searchParams }: PageProps<"/dashboard/messages">) {
  const user = await requireUser("/dashboard/messages");
  const [params, inbox] = await Promise.all([searchParams, getInbox(user.id)]);
  const tab = params.tab === "buying" || params.tab === "selling" ? params.tab : "all";
  const items = inbox.filter((i) => tab === "all" || (tab === "buying" ? i.role === "buyer" : i.role === "seller"));

  return (
    <>
      <PageHeader title="Messages" description="Chats with buyers and sellers." />

      {inbox.length === 0 ? (
        <EmptyState
          icon={MessageCircle}
          title="No messages yet"
          description="When you message a seller, or a buyer messages you about your listing, the chat appears here."
          action={
            <Button asChild>
              <Link href="/marketplace">Find something to buy</Link>
            </Button>
          }
        />
      ) : (
        <>
          <nav className="mb-4 flex gap-1.5" aria-label="Filter chats">
            {[
              { key: "all", label: "All" },
              { key: "buying", label: "Buying" },
              { key: "selling", label: "Selling" },
            ].map((t) => (
              <Link
                key={t.key}
                href={t.key === "all" ? "/dashboard/messages" : `/dashboard/messages?tab=${t.key}`}
                aria-current={tab === t.key ? "page" : undefined}
                className={cn(
                  "inline-flex h-9 items-center rounded-full border px-3.5 text-sm font-medium transition-colors",
                  tab === t.key ? "border-primary bg-brand-tint text-accent-foreground" : "border-border hover:bg-muted"
                )}
              >
                {t.label}
              </Link>
            ))}
          </nav>

          <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card shadow-card">
            {items.map((c) => (
              <li key={c.id}>
                <Link href={`/dashboard/messages/${c.id}`} className={cn("flex gap-3 p-3 transition-colors hover:bg-muted/60 sm:p-4", c.unread && "bg-brand-tint/40")}>
                  <div className="relative shrink-0">
                    <div className="relative size-14 overflow-hidden rounded-lg bg-muted">
                      <ListingImage publicId={c.productImage} alt="" sizes="56px" />
                    </div>
                    <UserAvatar name={c.otherName} image={c.otherImage} className="absolute -right-1.5 -bottom-1.5 size-7 ring-2 ring-card" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <p className={cn("truncate text-sm", c.unread ? "font-semibold" : "font-medium")}>{c.otherName}</p>
                      <TimeAgo date={c.lastMessageAt} className="shrink-0 text-xs text-muted-foreground" />
                    </div>
                    <p className="truncate text-xs text-muted-foreground">
                      {c.role === "buyer" ? "Buying" : "Selling"} · {c.productTitle} · {formatNaira(c.productPrice)}
                    </p>
                    <p className={cn("mt-0.5 flex items-center gap-2 truncate text-sm", c.unread ? "font-medium text-foreground" : "text-muted-foreground")}>
                      {c.unread && <span className="size-2 shrink-0 rounded-full bg-primary" aria-label="Unread" />}
                      <span className="truncate">
                        {c.lastSenderId === user.id ? "You: " : ""}
                        {c.lastMessage}
                      </span>
                    </p>
                  </div>
                </Link>
              </li>
            ))}
            {items.length === 0 && <li className="p-6 text-center text-sm text-muted-foreground">No chats here.</li>}
          </ul>
        </>
      )}
    </>
  );
}
