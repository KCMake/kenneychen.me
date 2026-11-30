import type { Metadata } from "next";
import { HomeBanner } from "@/components/home/home-banner";
import { site } from "@/content/site";
import styles from "./home.module.css";

export const metadata: Metadata = {
  title: site.title,
  description: site.homeDescription,
};

const firstName = site.name.split(" ")[0];

export default function HomePage() {
  return (
    <section className={`page-content ${styles.home}`} aria-label={`About ${firstName}`}>
      <p>
        {site.bio.map((part, i) =>
          typeof part === "string" ? (
            part
          ) : (
            <a key={i} href={part.href} target="_blank" rel="noopener noreferrer">
              {part.text}
            </a>
          ),
        )}
      </p>
      <HomeBanner />
    </section>
  );
}
