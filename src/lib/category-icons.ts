import {
  Backpack,
  BookOpen,
  Dumbbell,
  Footprints,
  Headphones,
  Laptop,
  Package,
  Refrigerator,
  Shirt,
  Smartphone,
  Sofa,
  Sparkles,
  Tv,
  Bike,
  Gamepad2,
  Music,
  Utensils,
  Watch,
  type LucideIcon,
} from "lucide-react";

/** Icons admins can pick for a category. Unknown names fall back to Package. */
export const categoryIcons: Record<string, LucideIcon> = {
  Laptop,
  Smartphone,
  BookOpen,
  Shirt,
  Footprints,
  Backpack,
  Refrigerator,
  Sofa,
  Headphones,
  Sparkles,
  Dumbbell,
  Package,
  Tv,
  Bike,
  Gamepad2,
  Music,
  Utensils,
  Watch,
};

export function getCategoryIcon(name: string | null | undefined): LucideIcon {
  return (name && categoryIcons[name]) || Package;
}
