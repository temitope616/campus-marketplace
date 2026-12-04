import { ContentPage } from "@/components/shared/content-page";
import { getPlatformSettings } from "@/features/settings/queries";

export const metadata = { title: "Contact" };

export default async function ContactPage() {
  const settings = await getPlatformSettings();
  return (
    <ContentPage title="Contact us" intro="Questions, problems or feedback — we'd like to hear from you.">
      <section>
        <h2>Report a listing or user</h2>
        <p>The fastest way is the &quot;Report this listing&quot; link on the listing page. Reports go straight to our moderation team.</p>
      </section>
      <section>
        <h2>Everything else</h2>
        {settings.contactEmail || settings.contactPhone ? (
          <ul>
            {settings.contactEmail && (
              <li>
                Email: <a href={`mailto:${settings.contactEmail}`} className="font-medium text-primary hover:underline">{settings.contactEmail}</a>
              </li>
            )}
            {settings.contactPhone && <li>Phone / WhatsApp: {settings.contactPhone}</li>}
          </ul>
        ) : (
          <p>Our support contact details will be published here soon. In the meantime, use the report link on any listing.</p>
        )}
      </section>
    </ContentPage>
  );
}
