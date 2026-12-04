"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Ban, Check, Flag, HandCoins, Loader2, MoreVertical, SendHorizontal, ShieldCheck, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { UserAvatar } from "@/components/shared/user-avatar";
import { VerifiedBadge } from "@/components/shared/verified-badge";
import { ListingImage } from "@/components/listings/listing-image";
import {
  makeOfferAction,
  pollConversationAction,
  reportUserAction,
  respondToOfferAction,
  sendMessageAction,
  setBlockAction,
} from "@/features/messaging/actions";
import type { ChatMessage } from "@/features/messaging/queries";
import { formatNaira } from "@/lib/money";
import { cn } from "@/lib/utils";

type Convo = {
  id: string;
  role: "buyer" | "seller";
  otherName: string;
  otherImage: string | null;
  otherVerified: boolean;
  productId: string;
  productTitle: string;
  productPrice: number;
  productImage: string | null;
  productAvailable: boolean;
  productStatus: string;
  iBlocked: boolean;
  blockedMe: boolean;
};

const timeFmt = new Intl.DateTimeFormat("en-NG", { hour: "numeric", minute: "2-digit" });
const dayFmt = new Intl.DateTimeFormat("en-NG", { weekday: "short", day: "numeric", month: "short" });
const POLL_MS = 4000;

export function ChatThread({ meId, conversation: c, initialMessages }: { meId: string; conversation: Convo; initialMessages: ChatMessage[] }) {
  const router = useRouter();
  const [msgs, setMsgs] = useState(initialMessages);
  const [text, setText] = useState("");
  const [offerOpen, setOfferOpen] = useState(false);
  const [offer, setOffer] = useState("");
  const [reportOpen, setReportOpen] = useState(false);
  const [sending, startSend] = useTransition();
  const bottomRef = useRef<HTMLDivElement>(null);
  const lastSeen = useRef(initialMessages.at(-1)?.createdAt ?? new Date(0).toISOString());
  const blocked = c.iBlocked || c.blockedMe;

  const merge = useCallback((incoming: ChatMessage[]) => {
    if (incoming.length === 0) return;
    setMsgs((prev) => {
      const map = new Map(prev.map((m) => [m.id, m]));
      for (const m of incoming) map.set(m.id, m);
      return [...map.values()].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    });
    const latest = incoming.at(-1)!.createdAt;
    if (latest > lastSeen.current) lastSeen.current = latest;
  }, []);

  // Poll for new messages while the tab is visible (also marks the chat as read).
  useEffect(() => {
    let stopped = false;
    async function tick() {
      if (document.visibilityState !== "visible") return;
      const res = await pollConversationAction(c.id, lastSeen.current);
      if (stopped || !res.ok) return;
      merge(res.messages);
      // Offer statuses can change (accepted, declined, replaced).
      const statuses = new Map(res.offers.map((o) => [o.id, o.status]));
      setMsgs((prev) => {
        let changed = false;
        const next = prev.map((m) => {
          const s = statuses.get(m.id);
          if (m.kind === "offer" && s && s !== m.offerStatus) {
            changed = true;
            return { ...m, offerStatus: s };
          }
          return m;
        });
        return changed ? next : prev;
      });
    }
    void tick();
    const timer = setInterval(tick, POLL_MS);
    const onVisible = () => void tick();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      stopped = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [c.id, merge]);

  // Keep the newest message in view.
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: "end" });
  }, [msgs.length]);

  function send() {
    const value = text.trim();
    if (!value) return;
    startSend(async () => {
      const res = await sendMessageAction(c.id, value);
      if (res.ok) {
        setText("");
        merge([res.message]);
      } else toast.error(res.error);
    });
  }

  function sendOffer() {
    startSend(async () => {
      const res = await makeOfferAction(c.id, offer);
      if (res.ok) {
        setOffer("");
        setOfferOpen(false);
        setMsgs((prev) => prev.map((m) => (m.kind === "offer" && m.offerStatus === "pending" ? { ...m, offerStatus: "withdrawn" } : m)));
        merge([res.message]);
      } else toast.error(res.error);
    });
  }

  function respond(id: string, decision: "accepted" | "declined") {
    startSend(async () => {
      const res = await respondToOfferAction(id, decision);
      if (res.ok) {
        setMsgs((prev) => prev.map((m) => (m.id === id ? { ...m, offerStatus: decision } : m)));
        const poll = await pollConversationAction(c.id, lastSeen.current);
        if (poll.ok) merge(poll.messages);
      } else toast.error(res.error);
    });
  }

  function toggleBlock() {
    startSend(async () => {
      const res = await setBlockAction(c.id, !c.iBlocked);
      if (res.ok) {
        toast.success(res.message);
        router.refresh();
      } else toast.error(res.error);
    });
  }

  return (
    <div className="-mx-4 -my-6 flex h-[calc(100svh-4rem)] flex-col sm:mx-0 sm:my-0 sm:h-[calc(100svh-9rem)] sm:overflow-hidden sm:rounded-xl sm:border sm:border-border sm:bg-card sm:shadow-card md:-mt-4">
      {/* Header */}
      <div className="flex items-center gap-3 border-b border-border bg-card px-3 py-2.5 sm:px-4">
        <Button asChild variant="ghost" size="icon-sm" aria-label="Back to messages">
          <Link href="/dashboard/messages">
            <ArrowLeft className="size-4" />
          </Link>
        </Button>
        <UserAvatar name={c.otherName} image={c.otherImage} className="size-9" />
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-1 truncate text-sm font-semibold">
            {c.otherName} {c.otherVerified && <VerifiedBadge />}
          </p>
          <p className="text-xs text-muted-foreground">{c.role === "buyer" ? "Seller" : "Interested buyer"}</p>
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon-sm" aria-label="Chat options">
              <MoreVertical className="size-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={toggleBlock}>
              <Ban /> {c.iBlocked ? "Unblock user" : "Block user"}
            </DropdownMenuItem>
            <DropdownMenuItem variant="destructive" onSelect={() => setReportOpen(true)}>
              <Flag /> Report user
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {/* Listing context */}
      <Link href={`/listings/${c.productId}`} className="flex items-center gap-3 border-b border-border bg-muted/50 px-4 py-2.5 hover:bg-muted">
        <div className="relative size-11 shrink-0 overflow-hidden rounded-md bg-muted">
          <ListingImage publicId={c.productImage} alt="" sizes="44px" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">{c.productTitle}</p>
          <p className="text-xs text-muted-foreground">
            <span className="font-semibold text-foreground tabular">{formatNaira(c.productPrice)}</span>
            {!c.productAvailable && <span> · {c.productStatus === "sold" ? "Sold" : "No longer available"}</span>}
          </p>
        </div>
      </Link>

      {/* Messages */}
      <div className="flex-1 space-y-2 overflow-y-auto bg-background px-3 py-4 sm:px-5" aria-live="polite">
        <p className="mx-auto mb-3 flex max-w-sm items-start gap-2 rounded-lg bg-muted px-3 py-2 text-xs text-muted-foreground">
          <ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-primary" />
          Meet in a public place on campus and inspect the item before paying. Never send money in advance.
        </p>
        {msgs.map((m, i) => {
          const mine = m.senderId === meId;
          const prev = msgs[i - 1];
          const newDay = !prev || new Date(prev.createdAt).toDateString() !== new Date(m.createdAt).toDateString();
          return (
            <div key={m.id}>
              {newDay && <p className="my-3 text-center text-[0.6875rem] font-medium text-muted-foreground">{dayFmt.format(new Date(m.createdAt))}</p>}
              {m.kind === "system" ? (
                <p className="cc-pop-in mx-auto my-2 max-w-sm rounded-lg bg-brand-tint px-3 py-2 text-center text-xs text-accent-foreground">{m.body}</p>
              ) : m.kind === "offer" ? (
                <div className={cn("cc-pop-in flex", mine ? "justify-end" : "justify-start")}>
                  <div className="w-64 rounded-2xl border border-border bg-card p-3.5 shadow-card">
                    <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                      <HandCoins className="size-3.5" /> {mine ? "You offered" : "Offer"}
                    </p>
                    <p className="mt-1 text-2xl font-semibold tabular">{formatNaira(m.offerAmount ?? 0)}</p>
                    <p className="text-xs text-muted-foreground">Asking {formatNaira(c.productPrice)}</p>
                    {m.offerStatus === "pending" && c.role === "seller" && !blocked ? (
                      <div className="mt-3 grid grid-cols-2 gap-2">
                        <Button size="sm" variant="outline" onClick={() => respond(m.id, "declined")} disabled={sending}>
                          <X data-icon="inline-start" /> Decline
                        </Button>
                        <Button size="sm" onClick={() => respond(m.id, "accepted")} disabled={sending}>
                          <Check data-icon="inline-start" /> Accept
                        </Button>
                      </div>
                    ) : (
                      <p
                        className={cn(
                          "mt-2 inline-block rounded-md px-2 py-0.5 text-xs font-semibold",
                          m.offerStatus === "accepted" && "bg-brand-tint text-accent-foreground",
                          m.offerStatus === "declined" && "bg-destructive/10 text-destructive",
                          m.offerStatus === "pending" && "bg-warning-tint text-warning",
                          m.offerStatus === "withdrawn" && "bg-muted text-muted-foreground"
                        )}
                      >
                        {m.offerStatus === "pending" ? "Waiting for seller" : m.offerStatus === "withdrawn" ? "Replaced by a new offer" : m.offerStatus === "accepted" ? "Accepted" : "Declined"}
                      </p>
                    )}
                    {m.offerStatus === "accepted" && mine && c.productAvailable && (
                      <Button asChild size="sm" className="mt-2 w-full">
                        <Link href={`/checkout/${c.productId}?offer=${m.id}`}>Buy at this price</Link>
                      </Button>
                    )}
                    <p className="mt-2 text-right text-[0.6875rem] text-muted-foreground">{timeFmt.format(new Date(m.createdAt))}</p>
                  </div>
                </div>
              ) : (
                <div className={cn("cc-pop-in flex", mine ? "justify-end" : "justify-start")}>
                  <div
                    className={cn(
                      "max-w-[80%] rounded-2xl px-3.5 py-2 text-sm leading-relaxed whitespace-pre-wrap break-words sm:max-w-[70%]",
                      mine ? "rounded-br-md bg-primary text-primary-foreground" : "rounded-bl-md border border-border bg-card"
                    )}
                  >
                    {m.body}
                    <span className={cn("ml-2 inline-block translate-y-0.5 text-[0.6875rem]", mine ? "text-primary-foreground/70" : "text-muted-foreground")}>
                      {timeFmt.format(new Date(m.createdAt))}
                    </span>
                  </div>
                </div>
              )}
            </div>
          );
        })}
        <div ref={bottomRef} />
      </div>

      {/* Composer */}
      {blocked ? (
        <p className="border-t border-border bg-card px-4 py-4 text-center text-sm text-muted-foreground">
          {c.iBlocked ? "You blocked this user. Unblock them to send messages." : "You can't reply to this conversation."}
        </p>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
          className="flex items-end gap-2 border-t border-border bg-card p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
        >
          {c.role === "buyer" && c.productAvailable && (
            <Button type="button" variant="outline" size="icon" onClick={() => setOfferOpen(true)} aria-label="Make an offer" title="Make an offer">
              <HandCoins className="size-4" />
            </Button>
          )}
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                send();
              }
            }}
            rows={1}
            maxLength={2000}
            placeholder="Type a message…"
            aria-label="Message"
            className="max-h-32 min-h-10 flex-1 resize-none rounded-xl border border-input bg-background px-3.5 py-2.5 text-sm outline-none focus:border-ring focus:ring-3 focus:ring-ring/15"
          />
          <Button type="submit" size="icon" disabled={sending || !text.trim()} aria-label="Send">
            {sending ? <Loader2 className="size-4 animate-spin" /> : <SendHorizontal className="size-4" />}
          </Button>
        </form>
      )}

      <Dialog open={offerOpen} onOpenChange={setOfferOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Make an offer</DialogTitle>
            <DialogDescription>Asking price: {formatNaira(c.productPrice)}</DialogDescription>
          </DialogHeader>
          <div className="relative">
            <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm text-muted-foreground">₦</span>
            <input
              value={offer}
              onChange={(e) => setOffer(e.target.value)}
              inputMode="numeric"
              autoFocus
              placeholder="Your offer"
              aria-label="Offer amount"
              className="h-12 w-full rounded-lg border border-input bg-card pr-3 pl-7 text-lg tabular outline-none focus:border-ring focus:ring-3 focus:ring-ring/15"
            />
          </div>
          <div className="flex gap-2">
            {[0.9, 0.85, 0.8].map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setOffer(String(Math.round((c.productPrice * f) / 100) * 100))}
                className="flex-1 rounded-lg bg-muted px-2 py-2 text-xs font-medium hover:bg-secondary"
              >
                {formatNaira(Math.round((c.productPrice * f) / 100) * 100)}
              </button>
            ))}
          </div>
          <Button onClick={sendOffer} disabled={sending || !offer.trim()} className="h-11">
            {sending && <Loader2 data-icon="inline-start" className="animate-spin" />}
            Send offer
          </Button>
        </DialogContent>
      </Dialog>

      <ReportUserDialog open={reportOpen} onOpenChange={setReportOpen} conversationId={c.id} />
    </div>
  );
}

function ReportUserDialog({ open, onOpenChange, conversationId }: { open: boolean; onOpenChange: (o: boolean) => void; conversationId: string }) {
  const [reason, setReason] = useState("");
  const [details, setDetails] = useState("");
  const [pending, start] = useTransition();
  const reasons = [
    { value: "scam", label: "Trying to scam me" },
    { value: "harassment", label: "Harassment or threats" },
    { value: "spam", label: "Spam" },
    { value: "offensive", label: "Offensive language" },
    { value: "other", label: "Something else" },
  ];
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Report this user</DialogTitle>
          <DialogDescription>Our team will review the conversation. They won&apos;t know you reported them.</DialogDescription>
        </DialogHeader>
        <div className="space-y-1">
          {reasons.map((r) => (
            <label key={r.value} className="flex h-10 cursor-pointer items-center gap-3 rounded-md px-2 text-sm hover:bg-muted">
              <input type="radio" name="reason" checked={reason === r.value} onChange={() => setReason(r.value)} className="accent-[var(--primary)]" />
              {r.label}
            </label>
          ))}
        </div>
        <textarea
          value={details}
          onChange={(e) => setDetails(e.target.value)}
          rows={3}
          maxLength={1000}
          placeholder="Details (optional)"
          aria-label="Details"
          className="w-full rounded-lg border border-input bg-card px-3 py-2 text-sm outline-none focus:border-ring focus:ring-3 focus:ring-ring/15"
        />
        <Button
          variant="destructive"
          disabled={!reason || pending}
          onClick={() =>
            start(async () => {
              const res = await reportUserAction(conversationId, { reason, details });
              if (res.ok) {
                toast.success(res.message);
                onOpenChange(false);
              } else toast.error(res.error);
            })
          }
        >
          {pending && <Loader2 data-icon="inline-start" className="animate-spin" />}
          Send report
        </Button>
      </DialogContent>
    </Dialog>
  );
}
