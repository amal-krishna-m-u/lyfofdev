import { SITE } from "@/consts";

export const absolute = (path: string) => new URL(path, SITE.url).toString();

const PERSON_ID = `${SITE.url}/#person`;
const WEBSITE_ID = `${SITE.url}/#website`;

export const personRef = { "@id": PERSON_ID };

export const person = {
  "@type": "Person",
  "@id": PERSON_ID,
  name: SITE.author,
  alternateName: ["Amal Krishna", "Amalkrishna M U"],
  url: `${SITE.url}/`,
  image: absolute("/me.jpeg"),
  email: `mailto:${SITE.email}`,
  jobTitle: "Software Engineer",
  description: SITE.description,
  address: { "@type": "PostalAddress", addressLocality: "Bengaluru", addressCountry: "IN" },
  alumniOf: { "@type": "CollegeOrUniversity", name: "Cochin University of Science and Technology" },
  knowsAbout: [
    "Go", "Python", "TypeScript", "Redis", "PostgreSQL", "Microsoft Azure", "Databricks",
    "Distributed systems", "Real-time systems", "Retrieval-augmented generation",
  ],
  sameAs: [SITE.socials.github, SITE.socials.linkedin, SITE.socials.leetcode],
};

export const website = {
  "@type": "WebSite",
  "@id": WEBSITE_ID,
  url: `${SITE.url}/`,
  name: SITE.author,
  description: SITE.description,
  inLanguage: "en",
  author: personRef,
};

export const websiteRef = { "@id": WEBSITE_ID };

export function breadcrumbs(items: { name: string; path: string }[]) {
  return {
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: item.name,
      item: absolute(item.path),
    })),
  };
}
