import Link from "next/link";
import { ContentPage } from "@/components/shared/content-page";
import { FeeRules } from "@/components/shared/fee-rules";
import { independenceStatement, paymentRules } from "@/lib/policy";

export const metadata = { title: "How it works" };

export default function HowItWorksPage() {
  return (
    <ContentPage title="How CampusCycle works" intro="An independent marketplace where LASU Ojo campus students buy and sell with each other — simply and safely.">
      <section>
        <h2>Selling</h2>
        <ul>
          <li>Create a free account and confirm your email.</li>
          <li>Verify you&apos;re a LASU student with your matric number and a photo of your student ID, course form or school fees receipt.</li>
          <li>List your item with clear photos, a fair price and an honest description.</li>
          <li>Our team checks the listing (usually within a few hours), then it goes live.</li>
          <li>Chat with buyers. When a buyer pays through CampusCycle, hand the item over in person, or, if they chose delivery, tap &quot;Request a rider&quot; when it&apos;s ready and CampusCycle books a Chowdeck rider to collect it.</li>
          <li>Once the buyer confirms they received it (or a day after the rider delivers it), the money — minus our commission — lands in your CampusCycle balance. Withdraw it to your bank any time.</li>
        </ul>
      </section>
      <section>
        <h2>Buying</h2>
        <ul>
          <li>Search or browse by category, price and condition. Save items with the heart to watch their price.</li>
          <li>Message the seller or make an offer — your phone number stays private.</li>
          <li>Buy one piece or several, or add items from different sellers to your cart and pay for them together.</li>
          <li>Top up your wallet and pay through CampusCycle with your 4-digit transaction PIN. Choose to meet on campus or get it delivered by Chowdeck.</li>
          <li>Meetup: the seller taps &quot;I&apos;ve sent the package out&quot;; check the item, then tap &quot;I&apos;ve received it&quot;. Delivery: track the rider from your order, and give them your delivery PIN once you have the item. If something is wrong, report it and we hold the money while we look into it.</li>
        </ul>
      </section>
      <section>
        <h2>Two ways to pay</h2>
        <ul>
          <li>
            <strong>Recommended:</strong> {paymentRules.secure}
          </li>
          <li>{paymentRules.inPerson}</li>
        </ul>
      </section>
      <section id="fees">
        <h2>Fees — who pays what</h2>
        <p className="mb-3 text-muted-foreground">This is the only fee rule on CampusCycle. You always see the exact amount before you pay.</p>
        <FeeRules />
      </section>
      <section>
        <h2>About us</h2>
        <p>{independenceStatement}</p>
      </section>
      <p>
        Ready? <Link href="/marketplace" className="font-medium text-primary hover:underline">Browse the marketplace</Link> or{" "}
        <Link href="/sell" className="font-medium text-primary hover:underline">list an item</Link>.
      </p>
    </ContentPage>
  );
}
