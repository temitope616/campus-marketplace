"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { BellOff, BellRing, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { removePushSubscriptionAction, savePushSubscriptionAction } from "@/features/messaging/push-actions";
import { VAPID_PUBLIC_KEY } from "@/lib/push-public";
import { cn } from "@/lib/utils";

const noop = () => () => {};

function keyToBytes(base64: string) {
  const pad = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

async function registration() {
  return navigator.serviceWorker.register("/sw.js", { scope: "/" });
}

/**
 * "Turn on notifications" — subscribes this device to Web Push so CampusCycle can notify
 * the user (messages, offers, orders, verification) even when the site is closed.
 * variant="banner" hides itself once notifications are on.
 */
export function PushToggle({ variant = "card" }: { variant?: "card" | "banner" }) {
  const supported = useSyncExternalStore(noop, () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window, () => false);
  const isIos = useSyncExternalStore(noop, () => /iphone|ipad|ipod/i.test(navigator.userAgent), () => false);
  const standalone = useSyncExternalStore(noop, () => window.matchMedia("(display-mode: standalone)").matches, () => false);
  const [on, setOn] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!supported) return;
    let cancelled = false;
    registration()
      .then((reg) => reg.pushManager.getSubscription())
      .then((sub) => {
        if (cancelled) return;
        setOn(Boolean(sub) && Notification.permission === "granted");
        // Keep the server copy fresh (e.g. after a sign-in on a shared device).
        if (sub && Notification.permission === "granted") void savePushSubscriptionAction(sub.toJSON(), navigator.userAgent).catch(() => {});
      })
      .catch(() => !cancelled && setOn(false));
    return () => {
      cancelled = true;
    };
  }, [supported]);

  async function enable() {
    setBusy(true);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        toast.error("Notifications are blocked. Allow them for this site in your browser settings, then try again.");
        return;
      }
      const reg = await registration();
      await navigator.serviceWorker.ready;
      const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyToBytes(VAPID_PUBLIC_KEY) }));
      const res = await savePushSubscriptionAction(sub.toJSON(), navigator.userAgent);
      if (!res.ok) throw new Error(res.error);
      setOn(true);
      toast.success("Notifications are on for this device.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't turn on notifications.");
    } finally {
      setBusy(false);
    }
  }

  async function disable() {
    setBusy(true);
    try {
      const reg = await registration();
      const sub = await reg.pushManager.getSubscription();
      if (sub) {
        await removePushSubscriptionAction(sub.endpoint);
        await sub.unsubscribe();
      }
      setOn(false);
      toast.success("Notifications turned off for this device.");
    } finally {
      setBusy(false);
    }
  }

  if (variant === "banner" && (on !== false || (!supported && !isIos))) return null;

  if (!supported) {
    return (
      <p className={cn("text-sm text-muted-foreground", variant === "banner" && "mb-6 rounded-xl border border-border bg-card px-4 py-3")}>
        {isIos && !standalone
          ? "On iPhone: tap Share → “Add to Home Screen”, open CampusCycle from your home screen, then turn on notifications here."
          : "This browser can't show notifications. Try Chrome, Edge, Firefox or Safari."}
      </p>
    );
  }

  if (variant === "banner") {
    return (
      <div className="mb-6 flex flex-col gap-3 rounded-xl border border-primary/30 bg-brand-tint px-4 py-3 text-sm text-accent-foreground sm:flex-row sm:items-center sm:justify-between">
        <span className="flex items-start gap-3">
          <BellRing className="mt-0.5 size-4 shrink-0" />
          <span>
            <span className="block font-semibold">Get notified on your phone</span>
            Know straight away when someone messages you, makes an offer or pays — even when CampusCycle is closed.
          </span>
        </span>
        <Button size="sm" onClick={enable} disabled={busy} className="shrink-0">
          {busy && <Loader2 data-icon="inline-start" className="animate-spin" />}
          Turn on
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <p className="flex items-start gap-2 text-sm">
        {on ? <BellRing className="mt-0.5 size-4 shrink-0 text-primary" /> : <BellOff className="mt-0.5 size-4 shrink-0 text-muted-foreground" />}
        <span>
          <span className="block font-medium">{on ? "On for this device" : "Off for this device"}</span>
          <span className="text-muted-foreground">Messages, replies, offers, orders and verification updates — even when the site is closed.</span>
        </span>
      </p>
      {on === null ? (
        <Loader2 className="size-4 animate-spin text-muted-foreground" />
      ) : on ? (
        <Button variant="outline" size="sm" onClick={disable} disabled={busy}>
          Turn off
        </Button>
      ) : (
        <Button size="sm" onClick={enable} disabled={busy}>
          {busy && <Loader2 data-icon="inline-start" className="animate-spin" />}
          Turn on notifications
        </Button>
      )}
    </div>
  );
}
