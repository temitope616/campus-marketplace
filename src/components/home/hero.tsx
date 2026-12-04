import Link from "next/link";
import { ArrowRight, BadgeCheck, MessageCircle, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Container } from "@/components/shared/container";
import { SearchBar } from "@/components/layout/search-bar";
import { defaultCategories, siteConfig } from "@/lib/site-config";

const assurances = [
  { icon: BadgeCheck, label: "Verified LASU students" },
  { icon: MessageCircle, label: "Chat without sharing your number" },
  { icon: ShieldCheck, label: "Moderated listings" },
];

export function Hero() {
  const featured = defaultCategories.slice(0, 6);

  return (
    <section className="border-b border-border">
      <Container className="grid items-center gap-12 py-12 sm:py-16 lg:grid-cols-[1.15fr_1fr] lg:gap-16 lg:py-20">
        <div className="cc-hero-in">
          <p className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-3 py-1 text-xs font-medium text-muted-foreground">
            <span className="size-1.5 rounded-full bg-primary" aria-hidden="true" />
            The student marketplace for {siteConfig.university.shortName}
          </p>

          <h1 className="mt-5 text-[2.25rem] leading-[1.08] font-semibold sm:text-5xl lg:text-[3.25rem]">
            Buy and sell on campus.
            <span className="block text-primary">Give useful things a second life.</span>
          </h1>

          <p className="mt-5 max-w-xl text-base leading-relaxed text-muted-foreground sm:text-lg">
            Find affordable laptops, phones, textbooks and hostel essentials from fellow{" "}
            {siteConfig.university.shortName} students — or turn the things you no longer need into
            cash.
          </p>

          <SearchBar size="lg" className="mt-8 max-w-xl" />

          <div className="mt-4 flex flex-col gap-3 sm:flex-row">
            <Button asChild size="lg">
              <Link href="/marketplace">
                Explore marketplace
                <ArrowRight data-icon="inline-end" />
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline">
              <Link href="/sell">Start selling</Link>
            </Button>
          </div>

          <ul className="mt-8 flex flex-col gap-2.5 text-sm text-muted-foreground sm:flex-row sm:flex-wrap sm:gap-x-6">
            {assurances.map(({ icon: Icon, label }) => (
              <li key={label} className="flex items-center gap-2">
                <Icon aria-hidden="true" className="size-4 text-primary" />
                {label}
              </li>
            ))}
          </ul>
        </div>

        {/* Visual: what students trade here. Category tiles, not fake listings. */}
        <div className="relative cc-reveal">
          <div className="rounded-2xl bg-panel p-5 text-white shadow-raised sm:p-7">
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium text-white/70">What students trade here</p>
              <span className="rounded-full bg-white/10 px-2.5 py-1 text-xs text-white/80">
                ₦ Naira
              </span>
            </div>
            <ul className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
              {featured.map(({ slug, name, icon: Icon }) => (
                <li key={slug}>
                  <Link
                    href={`/marketplace?category=${slug}`}
                    className="group flex h-full flex-col justify-between gap-6 rounded-xl bg-white/[0.06] p-4 ring-1 ring-white/10 transition-colors hover:bg-white/[0.11]"
                  >
                    <Icon aria-hidden="true" className="size-6 text-panel-accent" />
                    <span className="text-sm leading-snug font-medium">{name}</span>
                  </Link>
                </li>
              ))}
            </ul>
            <div className="mt-5 flex items-center justify-between rounded-xl bg-white/[0.06] px-4 py-3 ring-1 ring-white/10">
              <p className="text-sm text-white/80">Graduating? Sell what you won&apos;t carry home.</p>
              <ArrowRight aria-hidden="true" className="size-4 text-white/60" />
            </div>
          </div>
        </div>
      </Container>
    </section>
  );
}
