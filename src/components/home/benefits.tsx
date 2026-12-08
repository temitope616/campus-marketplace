import { Leaf, MapPin, PiggyBank, Wallet } from "lucide-react";
import { Container, SectionHeading } from "@/components/shared/container";
import { AsciiCycle } from "@/components/fx/ascii-cycle";

const benefits = [
  {
    icon: PiggyBank,
    title: "Pay less for the same thing",
    body: "A fairly used textbook or kettle does the job at a fraction of the shop price.",
  },
  {
    icon: Wallet,
    title: "Turn clutter into cash",
    body: "Sell what you've outgrown — last semester's books, the fan you replaced, the shoes that don't fit.",
  },
  {
    icon: MapPin,
    title: "Close to you",
    body: "Sellers are on or around campus, so you can meet the same day for free — or choose Chowdeck delivery if you can't.",
  },
  {
    icon: Leaf,
    title: "Less waste",
    body: "Every item reused is one less thrown away when students graduate or move out.",
  },
];

export function Benefits() {
  return (
    <section className="border-t border-border py-14 sm:py-20">
      <Container className="cc-reveal grid gap-10 lg:grid-cols-[0.9fr_1.1fr] lg:gap-16">
        <div className="min-w-0 self-start">
          <SectionHeading
            eyebrow="Why second-hand"
            title="Good for your pocket. Good for campus."
            description="Students arrive needing the same things graduating students leave behind. CampusCycle closes that loop."
          />
          <AsciiCycle className="mx-auto mt-6 w-fit max-w-full overflow-hidden lg:mx-0" />
        </div>
        <ul className="grid gap-x-8 gap-y-8 sm:grid-cols-2">
          {benefits.map(({ icon: Icon, title, body }) => (
            <li key={title}>
              <Icon aria-hidden="true" className="size-5 text-primary" />
              <p className="mt-3 font-semibold">{title}</p>
              <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{body}</p>
            </li>
          ))}
        </ul>
      </Container>
    </section>
  );
}
