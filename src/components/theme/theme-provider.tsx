"use client";

import { ThemeProvider as NextThemesProvider } from "next-themes";

/** Light / dark / system theme. Adds the `dark` class to <html> without a flash on load. */
export function ThemeProvider({ children }: { children: React.ReactNode }) {
  return (
    <NextThemesProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
      {children}
    </NextThemesProvider>
  );
}
