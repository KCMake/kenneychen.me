import { IndexDisclosure } from "@/components/index-disclosure";
import type { Experience } from "@/data/experiences";

/** "Present" for current roles, otherwise the distinct years in the period. */
export function experienceYears(experience: Experience) {
  if (experience.context === "Current" || /present/i.test(experience.period)) return "Present";
  const years = [...new Set(experience.period.match(/\b\d{4}\b/g) ?? [])];
  return years.join(" – ");
}

function ExperienceGroup({ id, title, items }: { id: string; title: string; items: Experience[] }) {
  const headingId = `${id}-heading`;
  return (
    <section aria-labelledby={headingId}>
      <h2 className="index-heading" id={headingId}>
        {title}
      </h2>
      <ul className="index-list">
        {items.map((item) => (
          <IndexDisclosure
            key={item.id}
            label={`${item.company}, ${experienceYears(item)}, ${item.role}`}
            rowClassName="experience-row"
            row={
              <>
                <span className="index-name">
                  <span className="experience-company-full">{item.company}</span>
                  <span className="experience-company-short">{item.companyShort ?? item.company}</span>
                </span>
                <span className="index-meta experience-years">{experienceYears(item)}</span>
                <span className="index-role">{item.role}</span>
              </>
            }
          >
            <p className="experience-role-detail">
              <strong>{item.role}</strong>
            </p>
            <p>{item.description}</p>
            {item.href ? (
              <p className="index-detail-links">
                <a href={item.href} target="_blank" rel="noopener noreferrer">
                  {item.context === "Leadership" ? "Visit Organization Site" : "Visit Company Site"}
                </a>
              </p>
            ) : null}
          </IndexDisclosure>
        ))}
      </ul>
    </section>
  );
}

export function ExperienceIndex({ experiences }: { experiences: Experience[] }) {
  const work = experiences.filter((item) => item.context !== "Leadership");
  const leadership = experiences.filter((item) => item.context === "Leadership");
  return (
    <div className="index-groups">
      {work.length > 0 && <ExperienceGroup id="experience" title="Experience" items={work} />}
      {leadership.length > 0 && <ExperienceGroup id="leadership" title="Leadership" items={leadership} />}
    </div>
  );
}
