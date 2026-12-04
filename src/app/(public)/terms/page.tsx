import { ContentPage } from "@/components/shared/content-page";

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
        <p>
          CampusCycle is a platform that connects buyers and sellers. We are not a party to sales between users, we don&apos;t own the items
          listed, and we don&apos;t hold payments for items. Buyers and sellers are responsible for their own transactions.
        </p>
      </section>
      <section>
        <h2>3. Listings</h2>
        <ul>
          <li>Only list items you own and have the right to sell.</li>
          <li>Describe items honestly, including faults, and use real photos of the actual item.</li>
          <li>Don&apos;t list prohibited items (see the Prohibited items page).</li>
          <li>We may review, reject or remove any listing.</li>
        </ul>
      </section>
      <section>
        <h2>4. Conduct</h2>
        <p>No scams, harassment, spam, impersonation or attempts to misuse the platform. We may suspend or ban accounts that break these terms.</p>
      </section>
      <section>
        <h2>5. Paid features</h2>
        <p>Featured listing fees are for increased visibility only and don&apos;t guarantee a sale. Fees for features already delivered are not refundable.</p>
      </section>
      <section>
        <h2>6. Liability</h2>
        <p>CampusCycle is provided as is. To the extent permitted by law, we are not liable for losses arising from transactions between users.</p>
      </section>
      <section>
        <h2>7. Changes</h2>
        <p>We may update these terms. Continued use after changes means you accept them.</p>
      </section>
    </ContentPage>
  );
}
