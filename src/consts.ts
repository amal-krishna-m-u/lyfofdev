export const SITE = {
  title: "Amal Krishna M U",
  tagline: "Software engineer · Python, AI, distributed systems.",
  description:
    "Portfolio, projects, writing, and open source by Amal Krishna M U.",
  url: "https://myworld.xpar.in",
  author: "Amal Krishna M U",
  email: "founder@xpar.in",
  location: "Bengaluru, India",
  socials: {
    github: "https://github.com/amal-krishna-m-u",
    leetcode: "https://leetcode.com/u/AmalKrishnaMU/",
    linkedin: "https://www.linkedin.com/in/amal-krishna-m-u/",
    twitter: "",
    rss: "/rss.xml",
  },
  usernames: {
    github: "amal-krishna-m-u",
    leetcode: "AmalKrishnaMU",
  },
} as const;

export type Site = typeof SITE;
