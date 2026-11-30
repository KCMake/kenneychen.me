import type { Metadata } from "next";
import { site } from "@/content/site";
import { ProjectList } from "@/components/works/project-list";
import type { Work } from "@/components/works/work-row";
import works from "@/data/works.json";

export const metadata: Metadata = {
  title: `Projects - ${site.name}`,
  description: `Projects by ${site.name}, including web apps, hardware and software experiments.`,
};

export default function ProjectsPage() {
  return (
    <section className="page-content page-content--index" aria-label="Projects">
      <ProjectList works={works as Work[]} />
    </section>
  );
}
