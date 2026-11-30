import { WorkRow, type Work } from "@/components/works/work-row";

export function ProjectList({ works }: { works: Work[] }) {
  return (
    <ul className="index-list">
      {works.map((work) => (
        <WorkRow key={work.title} work={work} />
      ))}
    </ul>
  );
}
