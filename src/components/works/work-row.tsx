import { ArrowUpRight, Github } from "lucide-react";
import { IndexDisclosure } from "@/components/index-disclosure";
import styles from "./work-row.module.css";

export type Work = {
  title: string;
  tech: string;
  description: string;
  repo: string;
  link: string;
};

function repoTitle(url: string) {
  try {
    const host = new URL(url).hostname.replace(/^www\./, "");
    return host === "github.com" ? "GitHub Repository" : "Git Repository";
  } catch {
    return "Git Repository";
  }
}

export function WorkRow({ work }: { work: Work }) {
  const repoLabel = work.repo ? repoTitle(work.repo) : "";
  return (
    <IndexDisclosure
      label={work.title}
      row={
        <>
          <span className="index-name">{work.title}</span>
          <span className="index-meta index-actions">
            {work.repo ? (
              <a
                className={`index-repo-link ${styles.link} ${styles.repo}`}
                href={work.repo}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`${repoLabel}: ${work.title}`}
                title={repoLabel}
              >
                <Github size={14} aria-hidden="true" />
              </a>
            ) : null}
            {work.link ? (
              <a
                className={`index-live-link ${styles.link} ${styles.live}`}
                href={work.link}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`Visit ${work.title}`}
              >
                <ArrowUpRight size={15} aria-hidden="true" />
              </a>
            ) : null}
          </span>
        </>
      }
    >
      <p>{work.description}</p>
      <p className="index-technologies">
        <strong>Built with </strong>
        {work.tech}.
      </p>
    </IndexDisclosure>
  );
}
