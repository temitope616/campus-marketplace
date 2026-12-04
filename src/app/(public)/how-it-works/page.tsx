import Link from "next/link";
import { ContentPage } from "@/components/shared/content-page";

export const metadata = { title: "How it works" };

export default function HowItWorksPage() {
  return (
    <ContentPage title="How CampusCycle works" intro="A marketplace for LASU students to buy and sell with each other — simply and safely.">
      <section>
        <h2>Selling</h2>
        <ul>
          <li>Create a free account and confirm your email.</li>
          <li>Verify you&apos;re a LASU student with your matric number and a photo of your student ID, course form or fees receipt.</li>
          <li>List your item with clear photos, a fair price and an honest description.</li>
          <li>Our team checks the listing (usually within a few hours), then it goes live.</li>
          <li>Answer buyers, agree a price, and meet in a public place on campus.</li>
        </ul>
      </section>
      <section>
        <h2>Buying</h2>
        <ul>
          <li>Search or browse by category, price and condition.</li>
          <li>Save items with the heart to watch their price.</li>
          <li>Contact the seller, agree where to meet, inspect the item, then pay.</li>
        </ul>
      </section>
      <section>
        <h2>Payments</h2>
        <p>
          CampusCycle doesn&apos;t hold your money. Buyers pay sellers directly when they meet. Sellers can optionally pay a small fee to
          feature a listing so more students see it.
        </p>
      </section>
      <p>
        Ready? <Link href="/marketplace" className="font-medium text-primary hover:underline">Browse the marketplace</Link> or{" "}
        <Link href="/sell" className="font-medium text-primary hover:underline">list an item</Link>.
      </p>
    </ContentPage>
  );
}
