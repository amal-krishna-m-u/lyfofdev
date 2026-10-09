import { SITE } from "@/consts";

export interface Repo {
  name: string;
  fullName: string;
  description: string | null;
  url: string;
  homepage: string | null;
  stars: number;
  forks: number;
  language: string | null;
  topics: string[];
  updatedAt: string;
  archived: boolean;
}

export interface GithubProfile {
  login: string;
  name: string | null;
  bio: string | null;
  avatarUrl: string;
  followers: number;
  publicRepos: number;
  htmlUrl: string;
}

const token = import.meta.env.GITHUB_TOKEN;
const authHeaders: Record<string, string> = token
  ? { Authorization: `Bearer ${token}` }
  : {};

async function gh<T>(path: string): Promise<T | null> {
  try {
    const res = await fetch(`https://api.github.com${path}`, {
      headers: {
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "myworld-xpar-in",
        ...authHeaders,
      },
    });
    if (!res.ok) {
      console.warn(`[github] ${path} → ${res.status}`);
      return null;
    }
    return (await res.json()) as T;
  } catch (err) {
    console.warn(`[github] ${path} failed`, err);
    return null;
  }
}

export async function getGithubProfile(
  user = SITE.usernames.github
): Promise<GithubProfile | null> {
  const data = await gh<any>(`/users/${user}`);
  if (!data) return null;
  return {
    login: data.login,
    name: data.name,
    bio: data.bio,
    avatarUrl: data.avatar_url,
    followers: data.followers,
    publicRepos: data.public_repos,
    htmlUrl: data.html_url,
  };
}

export async function getTopRepos(
  user = SITE.usernames.github,
  limit = 6
): Promise<Repo[]> {
  const data = await gh<any[]>(
    `/users/${user}/repos?per_page=100&sort=updated&type=owner`
  );
  if (!data) return [];
  return data
    .filter((r) => !r.fork && !r.private)
    .sort((a, b) => (b.stargazers_count ?? 0) - (a.stargazers_count ?? 0))
    .slice(0, limit)
    .map((r) => ({
      name: r.name,
      fullName: r.full_name,
      description: r.description,
      url: r.html_url,
      homepage: r.homepage,
      stars: r.stargazers_count ?? 0,
      forks: r.forks_count ?? 0,
      language: r.language,
      topics: r.topics ?? [],
      updatedAt: r.updated_at,
      archived: r.archived,
    }));
}
