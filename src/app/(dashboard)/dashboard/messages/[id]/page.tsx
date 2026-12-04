import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getConversationForUser } from "@/features/messaging/queries";
import { requireUser } from "@/lib/session";
import { ChatThread } from "./chat-thread";

export const metadata: Metadata = { title: "Chat" };

export default async function ConversationPage({ params }: PageProps<"/dashboard/messages/[id]">) {
  const { id } = await params;
  const user = await requireUser(`/dashboard/messages/${id}`);
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const convo = await getConversationForUser(user.id, id);
  if (!convo) notFound();

  return (
    <ChatThread
      meId={user.id}
      conversation={{
        id: convo.id,
        role: convo.role,
        otherName: convo.otherName,
        otherImage: convo.otherImage,
        otherVerified: convo.otherVerified,
        productId: convo.productId,
        productTitle: convo.productTitle,
        productPrice: convo.productPrice,
        productImage: convo.productImage,
        productAvailable: convo.productStatus === "active" && !convo.productDeleted,
        productStatus: convo.productStatus,
        iBlocked: convo.iBlocked,
        blockedMe: convo.blockedMe,
      }}
      initialMessages={convo.messages}
    />
  );
}
