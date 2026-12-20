import type { LucideIcon } from "lucide-react";
import { initialCategories } from "./categories";
import { getCategoryIcon } from "./category-icons";

export const siteConfig = {
  name: "CampusCycle",
  tagline: "Give useful things a second life.",
  description:
    "CampusCycle is an independent marketplace where LASU Ojo campus students buy and sell new and fairly used laptops, phones, textbooks, hostel appliances and more — safely, within Ojo campus.",
  university: {
    name: "Lagos State University",
    shortName: "LASU",
    /** CampusCycle serves ONE campus only. */
    campus: "Ojo campus",
  },
  currency: "NGN",
  // Contact email/phone are admin-editable in platform_settings.
} as const;

export type CategoryLink = {
  slug: string;
  name: string;
  icon: LucideIcon;
};

/**
 * Categories for the navigation shell. Mirrors the initial database seed;
 * pages that list products read live categories from the database.
 */
export const defaultCategories: CategoryLink[] = initialCategories.map((c) => ({
  slug: c.slug,
  name: c.name,
  icon: getCategoryIcon(c.icon),
}));

export const mainNav = [
  { href: "/marketplace", label: "Marketplace" },
  { href: "/how-it-works", label: "How it works" },
  { href: "/safety", label: "Safety" },
] as const;

export const footerNav = {
  Marketplace: [
    { href: "/marketplace", label: "Browse listings" },
    { href: "/sell", label: "Start selling" },
    { href: "/how-it-works", label: "How it works" },
  ],
  "Trust & safety": [
    { href: "/safety", label: "Safety tips" },
    { href: "/prohibited-items", label: "Prohibited items" },
    { href: "/contact", label: "Report a problem" },
  ],
  Company: [
    { href: "/about", label: "About CampusCycle" },
    { href: "/terms", label: "Terms of use" },
    { href: "/privacy", label: "Privacy policy" },
  ],
} as const;
