import Link from "next/link";
import { ArrowRight, BadgeCheck, EyeOff, Flag, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Container } from "@/components/shared/container";

const points = [
  { icon: BadgeCheck, title: "Student verification", body: "Sellers confirm their matric number and student ID before they can publish listings." },
  { icon: EyeOff, title: "Private by default", body: "Your phone number stays hidden. Talk in the app, share contacts only if you choose to." },
  { icon: Flag, title: "Report and block", body: "Flag suspicious listings or users in one tap. Our team reviews every report." },
  { icon: Users, title: "Meet in public", body: "Trade at busy spots on campus during the day, and check the item before you tap \"I've received it\"." },
];

export function TrustSafety() {
  return (
    <section className="bg-panel py-14 text-white sm:py-20">
      <Container className="cc-reveal grid gap-10 lg:grid-cols-[0.8fr_1.2fr] lg:gap-16">
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-[0.12em] text-panel-accent">Trust &amp; safety</p>
          <h2 className="text-2xl font-semibold sm:text-[1.75rem]">Built so students can trade with confidence</h2>
          <p className="mt-3 text-[0.9375rem] leading-relaxed text-white/70">
            Pay through CampusCycle and the seller only gets your money after you confirm you received the item. Nothing reaches a stranger before you have it.
          </p>
          <Button asChild variant="secondary" className="mt-6">
            <Link href="/safety">
              Read our safety tips
              <ArrowRight data-icon="inline-end" />
            </Link>
          </Button>
        </div>
        <ul className="grid gap-4 sm:grid-cols-2">
          {points.map(({ icon: Icon, title, body }) => (
            <li key={title} className="rounded-xl bg-white/[0.06] p-5 ring-1 ring-white/10">
              <Icon aria-hidden="true" className="size-5 text-panel-accent" />
              <p className="mt-3 font-semibold">{title}</p>
              <p className="mt-1.5 text-sm leading-relaxed text-white/70">{body}</p>
            </li>
          ))}
        </ul>
      </Container>
    </section>
  );
}
