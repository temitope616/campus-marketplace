import { ContentPage } from "@/components/shared/content-page";

export const metadata = { title: "Prohibited items" };

export default function ProhibitedItemsPage() {
  return (
    <ContentPage title="Prohibited items" intro="To keep CampusCycle safe and legal, these can't be listed. Listings that break these rules are removed and repeat offenders are suspended.">
      <ul>
        <li>Weapons, ammunition, explosives and items designed to harm.</li>
        <li>Drugs, alcohol, tobacco, vapes and prescription medicine.</li>
        <li>Exam questions, answers, &quot;expo&quot;, assignments for sale or anything that enables academic dishonesty.</li>
        <li>Fake or forged documents, ID cards, certificates or receipts.</li>
        <li>Counterfeit or replica branded goods.</li>
        <li>Stolen items, or phones and laptops you can&apos;t prove are yours.</li>
        <li>Live animals.</li>
        <li>Adult content and services.</li>
        <li>Accounts, SIM cards registered to someone else, or personal data.</li>
        <li>Anything illegal under Nigerian law or against LASU regulations.</li>
      </ul>
    </ContentPage>
  );
}
