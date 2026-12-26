export const SITE = {
  title: "Amal Krishna M U",
  headline: "Amal Krishna M U | Software engineer: Go, Python, AI and distributed systems",
  tagline: "Software engineer · 2.5+ years · Python, AI, distributed systems.",
  description:
    "Amal Krishna M U is a software engineer in Bengaluru, India, with 2.5+ years building backends, AI pipelines and real-time systems in Go, Python and TypeScript.",
  url: "https://lyfofdev.com",
  author: "Amal Krishna M U",
  email: "amalkrishnam3@gmail.com",
  location: "Bengaluru, India",
  marketplace: "https://marketplace.lyfofdev.com/",
  resume: "/Amalkrishna_M_U_Resume.pdf",
  socials: {
    github: "https://github.com/amal-krishna-m-u",
    leetcode: "https://leetcode.com/u/AmalKrishnaMU/",
    linkedin: "https://www.linkedin.com/in/amalkrishna-mu/",
    twitter: "",
    rss: "/rss.xml",
  },
  usernames: {
    github: "amal-krishna-m-u",
    leetcode: "AmalKrishnaMU",
  },
} as const;

export type Site = typeof SITE;
