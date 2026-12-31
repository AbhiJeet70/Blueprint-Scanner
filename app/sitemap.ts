import type { MetadataRoute } from "next";
import { SITE } from "@/lib/site";

/** The public pages, for search engines. Sign-in and saved lists are left out. */
export default function sitemap(): MetadataRoute.Sitemap {
  return ["/", "/scan", "/manuals", "/privacy"].map((path) => ({ url: new URL(path, SITE).href }));
}
