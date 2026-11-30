import type { Metadata } from "next";
import { site } from "@/content/site";
import { ExperienceIndex } from "@/components/experiences/experience-index";
import { experiences } from "@/data/experiences";

export const metadata: Metadata = {
  title: `Experience - ${site.name}`,
  description: `${site.name}'s engineering and leadership experience.`,
};

export default function ExperiencesPage() {
  return (
    <section className="page-content page-content--index" aria-label="Experience">
      <ExperienceIndex experiences={experiences} />
    </section>
  );
}
