import Link from "next/link";
import { BadgeCheck, EyeOff, ShieldCheck } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { siteConfig } from "@/lib/site-config";
import { independenceShort } from "@/lib/policy";
import { ParticlePortrait } from "@/components/fx/particle-portrait";

const points = [
  { icon: BadgeCheck, text: "Trade with verified LASU Ojo campus students" },
  { icon: EyeOff, text: "Chat without sharing your phone number" },
  { icon: ShieldCheck, text: "Your payment is held until you confirm you received the item" },
];

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-svh flex-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <aside className="relative hidden flex-col justify-between bg-panel p-10 text-white lg:flex xl:p-14">
        <Link href="/" className="inline-flex items-center gap-2 font-heading text-lg font-semibold">
          <span className="flex size-8 items-center justify-center rounded-lg bg-white/10 ring-1 ring-white/15">
            <span className="size-2.5 rounded-full bg-panel-accent" />
          </span>
          CampusCycle
        </Link>
        <div className="max-w-md">
          <ParticlePortrait text="CampusCycle" className="mb-8 h-28 text-panel-accent" />
          <h2 className="text-3xl leading-tight font-semibold">{siteConfig.tagline}</h2>
          <p className="mt-3 text-white/70">
            The independent marketplace where {siteConfig.university.shortName} students buy and sell laptops, phones, textbooks
            and hostel essentials.
          </p>
          <ul className="mt-8 space-y-3.5">
            {points.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-3 text-sm text-white/85">
                <Icon className="size-4 text-panel-accent" aria-hidden="true" />
                {text}
              </li>
            ))}
          </ul>
        </div>
        <p className="text-xs text-white/50">{independenceShort}</p>
      </aside>

      <main className="flex flex-col px-4 py-6 sm:px-8">
        <div className="lg:hidden">
          <Logo />
          {/* Phones: the particle word, smaller, above the form. Touch and drag to scatter it. */}
          <ParticlePortrait text="CampusCycle" className="mt-5 h-14 text-primary" />
        </div>
        <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center py-10">{children}</div>
      </main>
    </div>
  );
}
