import { ContentPage } from "@/components/shared/content-page";
import { paymentRules } from "@/lib/policy";

export const metadata = { title: "Safety tips" };

export default function SafetyPage() {
  return (
    <ContentPage title="Stay safe on CampusCycle" intro="Most students are honest. These habits protect you from the few who aren't.">
      <section>
        <h2>Meeting up</h2>
        <ul>
          <li>Meet in busy, public places on campus during the day — near the main gate, faculty areas or the library.</li>
          <li>Bring a friend for expensive items like laptops and phones.</li>
          <li>Tell someone where you&apos;re going.</li>
        </ul>
      </section>
      <section>
        <h2>Paying</h2>
        <ul>
          <li>
            <strong>Safest:</strong> {paymentRules.secure} Only tap &quot;I&apos;ve received it&quot; after you&apos;ve checked the item works.
          </li>
          <li>{paymentRules.inPerson}</li>
          <li>Never send money outside CampusCycle to someone you haven&apos;t met, even for &quot;delivery&quot; or &quot;to hold the item&quot;.</li>
        </ul>
      </section>
      <section>
        <h2>Warning signs</h2>
        <ul>
          <li>Prices that seem too good to be true.</li>
          <li>Pressure to decide quickly or pay before meeting.</li>
          <li>Requests to move the chat elsewhere before you&apos;ve seen the item.</li>
          <li>Phones without boxes or receipts that the seller can&apos;t explain — they may be stolen.</li>
        </ul>
      </section>
      <section>
        <h2>If something goes wrong</h2>
        <p>Use the &quot;Report this listing&quot; link on any listing. Our team reviews every report and can suspend accounts. For crimes, contact campus security or the police.</p>
      </section>
    </ContentPage>
  );
}
