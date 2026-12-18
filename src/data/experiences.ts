// `context` decides the group ("Leadership" gets its own list) and "Current"
// shows "Present" as the years. Leave `href` empty when there's no site to link.
export type Experience = {
  id: string;
  role: string;
  company: string;
  companyShort?: string; // shown on narrow screens, e.g. "GT"
  href: string;
  context: "Current" | "Previously" | "Leadership";
  period: string; // "Aug 2026 – Present" or "Jan – Jul 2026"
  description: string;
};

export const experiences: Experience[] = [
  {
    id: "cogni",
    role: "Co-Founder",
    company: "Cogni",
    href: "https://github.com/KCMake/cogni",
    context: "Current",
    period: "Oct 2026 – Present",
    description:
      "Building Cogni, an open-source memory for AI coding agents that checks itself. Notes are stored with the code that supports them and re-checked against the syntax tree before an agent relies on them, so outdated notes are flagged instead of trusted. A command line tool and MCP server for Python, TypeScript, JavaScript and Go, tested on 49 open-source projects.",
  },
  {
    id: "osho",
    role: "AI Solutions Architect",
    company: "Osho Sushi & Hibachi",
    companyShort: "Osho",
    href: "",
    context: "Previously",
    period: "May – Aug 2026",
    description:
      "I built and ran an AI voice-ordering system that takes restaurant phone orders end to end, with Twilio, Deepgram, GPT-4o and ElevenLabs on a FastAPI backend with PostgreSQL and Redis. Across three restaurants it handled 400+ calls in two months at 95% order accuracy and about 1.3 s latency, freeing roughly 7 staff-hours a week.",
  },
  {
    id: "hong-kong-city",
    role: "Shift Manager, Cook & Cashier",
    company: "Hong Kong City",
    companyShort: "HK City",
    href: "",
    context: "Previously",
    period: "2016 – May 2026",
    description:
      "At my family's restaurant I ran point of sale for shifts of about 200 guests, trained staff, and led the UberEats and DoorDash integration, which grew delivery orders 60% year over year.",
  },
  {
    id: "buildforge",
    role: "Founder & Director",
    company: "BuildForge",
    href: "",
    context: "Leadership",
    period: "Aug 2023 – Present",
    description:
      "Founded and lead a 5,000+ member international STEM and robotics Discord community. We've run two virtual hackathons and a weekly free mentorship program, and members have shared more than 250 projects.",
  },
  {
    id: "pep-georgia",
    role: "Head Coordinator",
    company: "Passion Exploration Project Georgia",
    companyShort: "PEP Georgia",
    href: "",
    context: "Leadership",
    period: "Aug 2023 – Jul 2026",
    description:
      "Directed 20 volunteers in partnership with CPACS and FCS Church, launched AMC 8 tutoring for 60+ students, and raised $3k+ for food drives and senior and refugee aid, serving 800+ people across Metro Atlanta.",
  },
  {
    id: "acba",
    role: "Head Basketball Coach",
    company: "Atlanta Contemporary Basketball Association",
    companyShort: "ACBA",
    href: "",
    context: "Leadership",
    period: "Dec 2023 – May 2026",
    description:
      "Coached 50+ youth players, led my 5th-grade team to back-to-back championships, and ran summer clinics.",
  },
  {
    id: "vex-1961z",
    role: "CAD & Programming Lead",
    company: "VEX Robotics Team 1961Z",
    companyShort: "VEX 1961Z",
    href: "",
    context: "Leadership",
    period: "Aug 2024 – May 2026",
    description: "Led CAD and programming for a nine-member team that became a state qualifier and quarterfinalist.",
  },
];
