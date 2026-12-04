import { cacheLife } from "next/cache";

/**
 * The current year, prerendered and refreshed daily.
 * (With Cache Components enabled, reading the clock must happen inside a cache scope.)
 */
export async function CurrentYear() {
  "use cache";
  cacheLife("days");
  return <>{new Date().getFullYear()}</>;
}
