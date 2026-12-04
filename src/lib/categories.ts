/**
 * Initial category list — plain data, shared by the database seed and the UI shell.
 * After seeding, admins manage categories in the dashboard (the DB is the source of truth).
 * `icon` must be a Lucide icon name present in src/lib/category-icons.ts.
 */
export const initialCategories = [
  { slug: "laptops-computers", name: "Laptops & Computers", icon: "Laptop" },
  { slug: "phones-accessories", name: "Phones & Accessories", icon: "Smartphone" },
  { slug: "textbooks", name: "Textbooks & Study", icon: "BookOpen" },
  { slug: "clothing", name: "Clothing", icon: "Shirt" },
  { slug: "shoes", name: "Shoes", icon: "Footprints" },
  { slug: "bags-accessories", name: "Bags & Accessories", icon: "Backpack" },
  { slug: "hostel-appliances", name: "Hostel Appliances", icon: "Refrigerator" },
  { slug: "furniture", name: "Furniture", icon: "Sofa" },
  { slug: "electronics", name: "Electronics", icon: "Headphones" },
  { slug: "beauty", name: "Beauty & Care", icon: "Sparkles" },
  { slug: "sports", name: "Sports & Fitness", icon: "Dumbbell" },
  { slug: "other", name: "Other", icon: "Package" },
] as const;
