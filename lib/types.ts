export type ProductType = "ebook" | "course" | "bundle" | "download";
export type Category = string;

export type Lesson = { title: string; video_url: string; minutes?: number };
export type Part = { title: string; file: string };
/** A buyer-only download (e.g. an Excel calculator); file is inside private/bonus/. */
export type Bonus = { title: string; text?: string; file: string };
export type Highlight = { title: string; text: string };

/** One language version of a book. A book is either one PDF (file_path) or chapter files (parts). */
export type Edition = {
  lang: "hi" | "en";
  label: string;
  pages?: number;
  file_path?: string; // PDF file name inside private/books/
  parts?: Part[];
  coming_soon?: boolean;
};

export type Product = {
  id: string;
  slug: string;
  type: ProductType;
  category: Category;
  accent: string;
  title: string;
  subtitle: string | null;
  description: string | null;
  price: number;
  mrp: number | null;
  badge: string | null;
  cover_color: string | null;
  cover_url: string | null;
  gallery: string[];
  pages: number | null;
  level: string | null;
  highlights: Highlight[];
  learn: string[];
  /** "What's inside": a heading and a short explanation for each main part of the book. */
  inside: Highlight[];
  chapters: string[];
  lessons: Lesson[];
  bundle_items: string[];
  /** All Access style: the bundle covers every published ebook, including ones added later. */
  include_all?: boolean;
  /** Coupons (including the site-wide offer) do not apply to this product — e.g. the ₹99 wallpaper. */
  no_coupon?: boolean;
  access_days: number | null; // null = lifetime access
  variant_of?: string; // another plan of that product (e.g. 6-month pass); kept out of book lists
  editions: Edition[];
  bonus: Bonus[];
  /** Files no longer sold with this product. Buyers who already paid for them keep them (see bonusFor in lib/data.ts). */
  past_bonus: Bonus[];
  /** ISO time the files stopped being included; null = every owner still gets them (nobody is cut off by mistake). */
  past_bonus_before: string | null;
  /** When the owner first showed this book on the site (ms). Missing for books older than this field. For "new this month". */
  published_at?: number;
  sort_order: number;
  is_published: boolean;
};
