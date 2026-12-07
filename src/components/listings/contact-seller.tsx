"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Loader2, MessageCircle, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { getWhatsappLinkAction } from "@/features/listings/contact-actions";
import { recordViewAction } from "@/features/listings/actions";
import { startConversationAction } from "@/features/messaging/actions";
import { WhatsAppIcon } from "./share-button";

const quickMessages = ["Hi, is this still available?", "Can I come and see it today?", "What's your last price?", "Does it have any faults?"];

export function ContactSeller({
  productId,
  title,
  whatsapp,
  conversationId,
  loggedIn,
  negotiable,
  securePay = false,
}: {
  productId: string;
  title: string;
  whatsapp: boolean;
  conversationId: string | null;
  loggedIn: boolean;
  negotiable: boolean;
  securePay?: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState(quickMessages[0]);
  const [offer, setOffer] = useState("");

  const toLogin = () => router.push(`/login?next=${encodeURIComponent(pathname)}`);

  function send() {
    startTransition(async () => {
      const res = await startConversationAction({ productId, message, offer: negotiable ? offer : undefined });
      if (res.ok) {
        router.push(`/dashboard/messages/${res.conversationId}`);
      } else if (res.needsLogin) toLogin();
      else toast.error(res.error);
    });
  }

  function openWhatsapp() {
    startTransition(async () => {
      const res = await getWhatsappLinkAction(productId);
      if (res.ok) window.location.href = res.url; // phones open the WhatsApp app
      else if (res.needsLogin) toLogin();
      else toast.error(res.error);
    });
  }

  return (
    <div className="space-y-2">
      {securePay && (
        <Button asChild className="h-12 w-full text-[0.9375rem]">
          <Link href={`/checkout/${productId}`}>
            <ShieldCheck data-icon="inline-start" /> Buy securely
          </Link>
        </Button>
      )}
      {conversationId ? (
        <Button asChild variant={securePay ? "outline" : "default"} className="h-12 w-full text-[0.9375rem]">
          <Link href={`/dashboard/messages/${conversationId}`}>
            <MessageCircle data-icon="inline-start" /> Continue chat
          </Link>
        </Button>
      ) : (
        <Button variant={securePay ? "outline" : "default"} className="h-12 w-full text-[0.9375rem]" onClick={() => (loggedIn ? setOpen(true) : toLogin())}>
          <MessageCircle data-icon="inline-start" /> Message seller
        </Button>
      )}
      {whatsapp && (
        <Button variant="outline" className="h-12 w-full text-[0.9375rem]" onClick={openWhatsapp} disabled={pending}>
          {pending && !open ? <Loader2 data-icon="inline-start" className="animate-spin" /> : <WhatsAppIcon className="size-4 text-[#25D366]" />}
          Chat on WhatsApp
        </Button>
      )}

      <Dialog open={open} onOpenChange={(o) => !pending && setOpen(o)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Message the seller</DialogTitle>
            <DialogDescription className="line-clamp-1">About: {title}</DialogDescription>
          </DialogHeader>
          <div className="flex flex-wrap gap-1.5">
            {quickMessages.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => setMessage(q)}
                className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${message === q ? "border-primary bg-brand-tint text-accent-foreground" : "border-border hover:bg-muted"}`}
              >
                {q}
              </button>
            ))}
          </div>
          <textarea
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            rows={3}
            maxLength={2000}
            aria-label="Your message"
            className="w-full rounded-lg border border-input bg-card px-3 py-2 text-sm outline-none focus:border-ring focus:ring-3 focus:ring-ring/15"
          />
          {negotiable && (
            <label className="block space-y-1.5">
              <span className="text-sm font-medium">
                Make an offer <span className="font-normal text-muted-foreground">(optional)</span>
              </span>
              <div className="relative">
                <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm text-muted-foreground">₦</span>
                <input
                  value={offer}
                  onChange={(e) => setOffer(e.target.value)}
                  inputMode="numeric"
                  placeholder="e.g. 20000"
                  className="h-11 w-full rounded-lg border border-input bg-card pr-3 pl-7 text-sm tabular outline-none focus:border-ring focus:ring-3 focus:ring-ring/15"
                />
              </div>
            </label>
          )}
          <Button onClick={send} disabled={pending || !message.trim()} className="h-11 w-full">
            {pending && <Loader2 data-icon="inline-start" className="animate-spin" />}
            Send message
          </Button>
          <p className="text-center text-xs text-muted-foreground">{securePay ? "Pay through CampusCycle to stay protected — never send money outside the app before you have the item." : "Only pay after you have inspected the item in person."}</p>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/** Counts one view per listing per browser session. */
export function ViewCounter({ productId }: { productId: string }) {
  useEffect(() => {
    const key = `cc:viewed:${productId}`;
    try {
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, "1");
    } catch {
      /* storage blocked: count anyway */
    }
    void recordViewAction(productId);
  }, [productId]);
  return null;
}
