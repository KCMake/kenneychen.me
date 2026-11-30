import type { MetadataRoute } from "next";
import { site } from "@/content/site";

export const dynamic = "force-static";

export default function sitemap(): MetadataRoute.Sitemap {
  return ["", "/experiences", "/projects", "/photos"].map((path) => ({
    url: `${site.url}${path}`,
  }));
}
