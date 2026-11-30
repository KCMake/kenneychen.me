import { site } from "@/content/site";
import { FadeLinks } from "@/components/fade-links";

/** Renders only when `site.webring` is set. */
export function Webring() {
  const ring = site.webring;
  if (!ring) return null;

  return (
    <FadeLinks
      className="webring"
      ariaLabel={ring.name}
      links={[
        {
          label: "previous",
          href: ring.prev,
          ariaLabel: `Previous site in ${ring.name}`,
          title: "Previous site",
        },
        {
          label: "webring",
          href: ring.home,
          className: "webring-home",
          newTab: true,
          ariaLabel: `${ring.name} home`,
          title: ring.name,
        },
        {
          label: "next",
          href: ring.next,
          ariaLabel: `Next site in ${ring.name}`,
          title: "Next site",
        },
      ]}
    />
  );
}
