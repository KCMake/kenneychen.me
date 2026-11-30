export const site = {
  name: "Kenney Chen",            // drives the signature, aria labels and font checks
  spaceBeforeLetter: 6,          // the space renders before letter index 6 ("C")
  domainSuffix: ".me",          // shown after the name; "" hides it and its hover/drop
  url: "https://kenneychen.me",
  footerDomainText: "kenneychen.me",
  title: "Kenney Chen",
  description: "Kenney Chen's portfolio. Projects, experience and photography.", // TODO
  homeDescription:
    "Kenney Chen is a Computer Engineering student at Georgia Tech. Explore his experience, projects, and photography.",
  bio: [ // TODO: Kenney's own sentence. Links render bold.
    "Currently building ",
    { text: "Cogni", href: "https://cogni.getnow.workers.dev" },
    " and studying Computer Engineering at ",
    { text: "Georgia Tech", href: "https://www.gatech.edu" },
    ".",
  ],
  social: [ // order matches the original: X, GitHub, LinkedIn, Email
    // { label: "X", href: "https://x.com/TODO" },
    { label: "GitHub", href: "https://github.com/KCMake" },
    { label: "LinkedIn", href: "https://linkedin.com/in/kenneychen" },
    { label: "Email", href: "mailto:kchen755@gatech.edu" },
  ],
  webring: null as null | { name: string; prev: string; home: string; next: string },
  hero: { // Generated artwork (Higgsfield), see README. Caption is the piece's title.
    caption: "Koi, yin and yang",
    asciiLabel: "Colored ASCII art of a white-and-red koi and a gold koi circling each other on black",
    focalY: 0.45, // shared by CSS object-position and the ASCII crop
    blackIsEmpty: true, // the black backdrop draws no characters, so the koi sit on the page
  },
};

export type Site = typeof site;
