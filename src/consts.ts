export const SITE = {
  title: "Amal Krishna M U",
  tagline: "Software engineer · 2+ years · Python, AI, distributed systems.",
  description:
    "Software engineer with 2+ years in production — Python, AI, and distributed systems. Writing and work by Amal Krishna M U.",
  url: "https://lyfofdev.com",
  author: "Amal Krishna M U",
  email: "amalkrishnam3@gmail.com",
  location: "Bengaluru, India",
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
