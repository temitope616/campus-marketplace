import Link from "next/link";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Container } from "@/components/shared/container";
import { VenomButton } from "@/components/fx/venom-button";

export function CtaSection() {
  return (
    <section className="py-14 sm:py-20">
      <Container className="cc-reveal">
        <div className="relative isolate flex flex-col items-start gap-6 overflow-hidden rounded-2xl border border-border bg-card p-8 shadow-card sm:p-10 md:flex-row md:items-center md:justify-between">
          <span aria-hidden="true" className="cc-liquid-blob" />
          <div className="max-w-xl">
            <h2 className="text-2xl font-semibold sm:text-[1.75rem]">Got something you no longer use?</h2>
            <p className="mt-2 text-[0.9375rem] leading-relaxed text-muted-foreground">
              Listing is free. Snap a few photos, set your price and reach students across LASU today. You only pay a small
              commission when it sells.
            </p>
          </div>
          <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
            <VenomButton href="/sell">
              <Plus aria-hidden="true" className="size-4" />
              Start selling
            </VenomButton>
            <Button asChild size="lg" variant="outline">
              <Link href="/marketplace">Explore marketplace</Link>
            </Button>
          </div>
        </div>
      </Container>
    </section>
  );
}
