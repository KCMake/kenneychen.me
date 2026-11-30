import type { Metadata } from "next";
import { site } from "@/content/site";
import { PhotographyGallery } from "@/components/photos/photography-gallery";
import { sortPhotos, type Photo } from "@/lib/photos";
import photography from "@/data/photography.json";

export const metadata: Metadata = {
  title: `Photos - ${site.name}`,
  description: `Photography by ${site.name}.`,
};

export default function PhotosPage() {
  return (
    <section className="page-content page-content--gallery" aria-label="Photos">
      <PhotographyGallery photos={sortPhotos(photography as Photo[])} />
    </section>
  );
}
