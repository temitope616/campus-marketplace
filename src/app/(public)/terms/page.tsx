import { ContentPage } from "@/components/shared/content-page";
import { feeRules, independenceStatement } from "@/lib/policy";

export const metadata = { title: "Terms of use" };

export default function TermsPage() {
  return (
    <ContentPage title="Terms of use" updated="December 2026" intro="By using CampusCycle you agree to these terms. Please read them.">
      <section>
        <h2>1. Who can use CampusCycle</h2>
        <p>You must provide accurate information. Selling requires verification as a Lagos State University student. One account per person.</p>
      </section>
      <section>
        <h2>2. What CampusCycle is</h2>
        <p>{independenceStatement}</p>
        <p>
          CampusCycle connects student buyers and sellers. We don&apos;t own the items listed. When you pay through CampusCycle, we hold
          the money until the buyer confirms they received the item, then pay the seller. If you pay a seller directly, that
          transaction is between you and the seller and we can&apos;t refund it.
        </p>
      </section>
      <section>
        <h2>3. Fees</h2>
        <ul>
          {feeRules.map((r) => (
            <li key={r.who}>
              <strong>{r.who}:</strong> {r.what}. {r.detail}
            </li>
          ))}
        </ul>
        <p>The current commission is shown on the How it works page and before every order.</p>
      </section>
      <section>
        <h2>4. Listings</h2>
        <ul>
          <li>Only list items you own and have the right to sell.</li>
          <li>Describe items honestly, including faults, and use real photos of the actual item.</li>
          <li>Don&apos;t list prohibited items (see the Prohibited items page).</li>
          <li>We may review, reject or remove any listing.</li>
        </ul>
      </section>
      <section>
        <h2>5. Conduct</h2>
        <p>No scams, harassment, spam, impersonation or attempts to misuse the platform. We may suspend or ban accounts that break these terms.</p>
      </section>
      <section>
        <h2>6. Paid features</h2>
        <p>Featured listing fees (optional, paid only by sellers who choose them) are for increased visibility only and don&apos;t guarantee a sale. Fees for features already delivered are not refundable.</p>
      </section>
      <section>
        <h2>7. Liability</h2>
        <p>CampusCycle is provided as is. To the extent permitted by law, we are not liable for losses arising from transactions between users.</p>
      </section>
      <section>
        <h2>8. Changes</h2>
        <p>We may update these terms. Continued use after changes means you accept them.</p>
      </section>
    </ContentPage>
  );
}
