"use client";

import { useEffect, useState, useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Loader2, MessageCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { getWhatsappLinkAction } from "@/features/listings/contact-actions";
import { recordViewAction } from "@/features/listings/actions";
import { WhatsAppIcon } from "./share-button";

export function ContactSeller({ productId, whatsapp }: { productId: string; whatsapp: boolean }) {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();

  function openWhatsapp() {
    startTransition(async () => {
      const res = await getWhatsappLinkAction(productId);
      if (res.ok) {
        // On phones this opens the WhatsApp app; on laptops, WhatsApp Web.
        window.location.href = res.url;
      } else if (res.needsLogin) {
        router.push(`/login?next=${encodeURIComponent(pathname)}`);
      } else {
        toast.error(res.error);
      }
    });
  }

  return (
    <div className="space-y-2">
      <Button className="h-12 w-full text-[0.9375rem]" disabled title="In-app chat is launching in the next update">
        <MessageCircle data-icon="inline-start" />
        Message seller
      </Button>
      <p className="text-center text-xs text-muted-foreground">In-app chat and offers are launching very soon.</p>
      {whatsapp && (
        <Button variant="outline" className="h-12 w-full text-[0.9375rem]" onClick={openWhatsapp} disabled={pending}>
          {pending ? <Loader2 data-icon="inline-start" className="animate-spin" /> : <WhatsAppIcon className="size-4 text-[#25D366]" />}
          Chat on WhatsApp
        </Button>
      )}
    </div>
  );
}

/** Counts one view per listing per browser session. */
export function ViewCounter({ productId }: { productId: string }) {
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (done) return;
    const key = `cc:viewed:${productId}`;
    try {
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, "1");
    } catch {
      /* storage blocked: still count once per mount */
    }
    void recordViewAction(productId);
    queueMicrotask(() => setDone(true));
  }, [productId, done]);
  return null;
}
