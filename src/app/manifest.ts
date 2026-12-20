import type { MetadataRoute } from "next";

/** Lets students "Add to Home Screen" (required for push notifications on iPhone). */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "CampusCycle — LASU Ojo campus marketplace",
    short_name: "CampusCycle",
    description: "Buy and sell with verified LASU Ojo campus students.",
    start_url: "/dashboard",
    scope: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#146c46",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
