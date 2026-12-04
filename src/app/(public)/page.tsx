import { Hero } from "@/components/home/hero";
import { CategoryGrid } from "@/components/home/category-grid";
import { RecentListings } from "@/components/home/recent-listings";
import { HowItWorks } from "@/components/home/how-it-works";
import { Benefits } from "@/components/home/benefits";
import { TrustSafety } from "@/components/home/trust-safety";
import { CtaSection } from "@/components/home/cta-section";

export default function HomePage() {
  return (
    <>
      <Hero />
      <CategoryGrid />
      <RecentListings />
      <HowItWorks />
      <Benefits />
      <TrustSafety />
      <CtaSection />
    </>
  );
}
