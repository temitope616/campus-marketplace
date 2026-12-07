import { ContentPage } from "@/components/shared/content-page";
import { independenceStatement } from "@/lib/policy";

export const metadata = { title: "About" };

export default function AboutPage() {
  return (
    <ContentPage title="About CampusCycle" intro="Give useful things a second life.">
      <p>
        Every semester, graduating students leave behind laptops, textbooks, fans and furniture — while new students pay full price for
        the same things. CampusCycle connects them.
      </p>
      <p>
        It&apos;s a marketplace for LASU students: searchable, moderated, and designed so you can trade with verified students without
        sharing your phone number, and pay safely through an escrow wallet.
      </p>
      <p>CampusCycle started as a final-year Computer Science project. {independenceStatement}</p>
    </ContentPage>
  );
}
