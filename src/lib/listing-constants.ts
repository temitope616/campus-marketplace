export const conditions = ["brand_new", "like_new", "fairly_used", "used"] as const;
export type Condition = (typeof conditions)[number];

export const conditionLabels: Record<Condition, string> = {
  brand_new: "Brand new",
  like_new: "Like new",
  fairly_used: "Fairly used",
  used: "Used",
};

export const conditionHints: Record<Condition, string> = {
  brand_new: "Unused, in original packaging",
  like_new: "Used a few times, no visible wear",
  fairly_used: "Normal signs of use, works perfectly",
  used: "Visible wear or minor faults (describe them)",
};

export const sortOptions = [
  { value: "newest", label: "Newest first" },
  { value: "price_asc", label: "Price: low to high" },
  { value: "price_desc", label: "Price: high to low" },
] as const;
export type SortOption = (typeof sortOptions)[number]["value"];

export const listingStatusLabels = {
  draft: "Draft",
  pending: "In review",
  active: "Live",
  paused: "Paused",
  sold: "Sold",
  rejected: "Not approved",
  removed: "Removed",
} as const;
export type ListingStatus = keyof typeof listingStatusLabels;

export const MAX_PRICE = 50_000_000;
export const PAGE_SIZE = 24;

export const reportReasons = [
  { value: "scam", label: "Looks like a scam" },
  { value: "prohibited_item", label: "Prohibited item" },
  { value: "counterfeit", label: "Fake or counterfeit" },
  { value: "wrong_category", label: "Wrong category or misleading" },
  { value: "offensive", label: "Offensive content" },
  { value: "spam", label: "Spam or duplicate" },
  { value: "other", label: "Something else" },
] as const;
