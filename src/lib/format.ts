import { formatDistanceToNowStrict } from "date-fns";

/** "5 min ago", "3 days ago". */
export function timeAgo(date: Date | string): string {
  const d = typeof date === "string" ? new Date(date) : date;
  const diff = Date.now() - d.getTime();
  if (diff < 60_000) return "just now";
  return `${formatDistanceToNowStrict(d)} ago`
    .replace(" minutes", " min")
    .replace(" minute", " min")
    .replace(" seconds", " sec");
}

const shortDate = new Intl.DateTimeFormat("en-NG", { day: "numeric", month: "short", year: "numeric" });
export function formatDate(date: Date | string): string {
  return shortDate.format(typeof date === "string" ? new Date(date) : date);
}

export function pluralize(count: number, singular: string, plural = `${singular}s`): string {
  return `${count.toLocaleString("en-NG")} ${count === 1 ? singular : plural}`;
}

/** "HP EliteBook 840 G5!!" → "hp-elitebook-840-g5" */
export function slugify(text: string): string {
  return (
    text
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "item"
  );
}
