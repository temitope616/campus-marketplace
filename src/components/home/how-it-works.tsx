import { Camera, Handshake, MessageCircle, Search, ShieldCheck, UserCheck } from "lucide-react";
import { Container, SectionHeading } from "@/components/shared/container";

const selling = [
  { icon: UserCheck, title: "Verify you're a student", body: "Sign up and confirm your matric number once. Buyers see your verified badge." },
  { icon: Camera, title: "List in minutes", body: "Add clear photos, a fair price in naira, the condition and where on campus to meet." },
  { icon: Handshake, title: "Sell and get paid", body: "Agree a price in chat and hand over the item. Your money (minus our commission) arrives once the buyer confirms." },
];

const buying = [
  { icon: Search, title: "Find what you need", body: "Search and filter by category, price and condition — no more scrolling WhatsApp groups." },
  { icon: MessageCircle, title: "Message the seller", body: "Ask questions or make an offer without giving out your phone number." },
  { icon: ShieldCheck, title: "Pay safely", body: "Pay through CampusCycle. The seller only gets the money after you confirm you received the item." },
];

function Steps({ heading, steps }: { heading: string; steps: typeof selling }) {
  return (
    <div className="rounded-2xl border border-border bg-card p-6 shadow-card sm:p-8">
      <h3 className="text-lg font-semibold">{heading}</h3>
      <ol className="mt-6 space-y-6">
        {steps.map(({ icon: Icon, title, body }, index) => (
          <li key={title} className="flex gap-4">
            <div className="flex flex-col items-center">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-brand-tint text-primary">
                <Icon aria-hidden="true" className="size-[1.125rem]" />
              </span>
              {index < steps.length - 1 && <span className="mt-2 w-px flex-1 bg-border" aria-hidden="true" />}
            </div>
            <div className="pb-1">
              <p className="text-[0.9375rem] font-semibold">
                <span className="mr-1.5 text-muted-foreground tabular">{index + 1}.</span>
                {title}
              </p>
              <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{body}</p>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}

export function HowItWorks() {
  return (
    <section className="py-14 sm:py-20" id="how-it-works">
      <Container className="cc-reveal">
        <SectionHeading
          eyebrow="How CampusCycle works"
          title="Simple for sellers. Safe for buyers."
          description="Listing is free and buyers pay no service fee. When you pay through CampusCycle, we hold the money until the item is in your hands."
        />
        <div className="mt-10 grid gap-5 lg:grid-cols-2">
          <Steps heading="Selling" steps={selling} />
          <Steps heading="Buying" steps={buying} />
        </div>
      </Container>
    </section>
  );
}
