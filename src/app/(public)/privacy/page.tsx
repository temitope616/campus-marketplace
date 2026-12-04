import { ContentPage } from "@/components/shared/content-page";

export const metadata = { title: "Privacy policy" };

export default function PrivacyPage() {
  return (
    <ContentPage title="Privacy policy" updated="December 2026" intro="How CampusCycle collects and uses your personal data, in line with the Nigeria Data Protection Act 2023.">
      <section>
        <h2>What we collect</h2>
        <ul>
          <li>Account details: name, email, password (stored only as a secure hash), and optionally phone number and department.</li>
          <li>Verification details: matric number and a photo of a student document.</li>
          <li>Content you create: listings, photos, messages and reports.</li>
          <li>Basic technical data needed to keep the service secure, such as IP address for rate limiting.</li>
        </ul>
      </section>
      <section>
        <h2>How we use it</h2>
        <ul>
          <li>To run your account and show your listings.</li>
          <li>To verify that sellers are LASU students.</li>
          <li>To prevent fraud and abuse, and to moderate content.</li>
          <li>To send essential emails (confirmation, password reset, listing updates).</li>
        </ul>
      </section>
      <section>
        <h2>What others see</h2>
        <p>
          Other users see your name, profile photo, verification badge and listings. Your email, phone number and matric number are never
          shown publicly. Your phone number is only used for WhatsApp contact if you turn that on.
        </p>
      </section>
      <section>
        <h2>Verification documents</h2>
        <p>Your document photo is stored privately, viewed only by CampusCycle admins through expiring links, and deleted once a decision is made.</p>
      </section>
      <section>
        <h2>Your rights</h2>
        <p>You can view and edit your profile at any time, and request deletion of your account from Settings. You may also ask what data we hold about you.</p>
      </section>
      <section>
        <h2>Service providers</h2>
        <p>We use trusted providers to run CampusCycle: database hosting (Neon), image storage (Cloudinary), website hosting (Vercel), email delivery and payment processing (Paystack). They process data only to provide their service.</p>
      </section>
    </ContentPage>
  );
}
