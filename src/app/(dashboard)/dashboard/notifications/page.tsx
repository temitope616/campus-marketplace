import type { Metadata } from "next";
import Link from "next/link";
import { BadgeCheck, Bell, CircleCheck, CircleX, HandCoins, MessageCircle, type LucideIcon } from "lucide-react";
import { PageHeader } from "@/components/dashboard/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { TimeAgo } from "@/components/shared/time-ago";
import { getNotifications } from "@/features/messaging/queries";
import { requireUser } from "@/lib/session";
import { cn } from "@/lib/utils";
import { MarkAllRead, NotificationLink } from "./notification-controls";

export const metadata: Metadata = { title: "Notifications" };

const icons: Partial<Record<string, LucideIcon>> = {
  message: MessageCircle,
  offer: HandCoins,
  listing_approved: CircleCheck,
  listing_rejected: CircleX,
  listing_removed: CircleX,
  verification_approved: BadgeCheck,
  verification_rejected: CircleX,
};

export default async function NotificationsPage() {
  const user = await requireUser("/dashboard/notifications");
  const items = await getNotifications(user.id);
  const unread = items.filter((n) => !n.readAt).length;

  return (
    <>
      <PageHeader title="Notifications" description={unread ? `${unread} unread` : "You're all caught up."} action={unread > 0 ? <MarkAllRead /> : undefined} />
      {items.length === 0 ? (
        <EmptyState icon={Bell} title="No notifications yet" description="Messages, offers and updates about your listings will show up here." />
      ) : (
        <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card shadow-card">
          {items.map((n) => {
            const Icon = icons[n.type] ?? Bell;
            const bad = n.type.endsWith("rejected") || n.type === "listing_removed";
            const content = (
              <div className={cn("flex gap-3 p-4 transition-colors", !n.readAt && "bg-brand-tint/40")}>
                <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-full", bad ? "bg-destructive/10 text-destructive" : "bg-brand-tint text-primary")}>
                  <Icon className="size-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className={cn("text-sm", !n.readAt ? "font-semibold" : "font-medium")}>{n.title}</p>
                  {n.body && <p className="mt-0.5 line-clamp-2 text-sm text-muted-foreground">{n.body}</p>}
                  <TimeAgo date={n.createdAt} className="mt-1 block text-xs text-muted-foreground" />
                </div>
                {!n.readAt && <span className="mt-1.5 size-2 shrink-0 rounded-full bg-primary" aria-label="Unread" />}
              </div>
            );
            return (
              <li key={n.id}>
                {n.link ? (
                  <NotificationLink id={n.id} href={n.link} unread={!n.readAt}>
                    {content}
                  </NotificationLink>
                ) : (
                  content
                )}
              </li>
            );
          })}
        </ul>
      )}
      <p className="mt-4 text-center text-xs text-muted-foreground">
        Manage email notifications in <Link href="/dashboard/settings" className="font-medium text-primary hover:underline">Settings</Link>.
      </p>
    </>
  );
}
