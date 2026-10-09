import { SITE } from "@/consts";

export interface LeetcodeStats {
  username: string;
  profileUrl: string;
  totalSolved: number;
  easySolved: number;
  mediumSolved: number;
  hardSolved: number;
  ranking: number | null;
  reputation: number | null;
}

const QUERY = `
  query getUserProfile($username: String!) {
    matchedUser(username: $username) {
      username
      profile { ranking reputation }
      submitStatsGlobal {
        acSubmissionNum { difficulty count }
      }
    }
  }
`;

export async function getLeetcodeStats(
  username = SITE.usernames.leetcode
): Promise<LeetcodeStats | null> {
  try {
    const res = await fetch("https://leetcode.com/graphql", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Referer: `https://leetcode.com/${username}/`,
        "User-Agent": "myworld-xpar-in",
      },
      body: JSON.stringify({
        query: QUERY,
        variables: { username },
        operationName: "getUserProfile",
      }),
    });
    if (!res.ok) {
      console.warn(`[leetcode] HTTP ${res.status}`);
      return null;
    }
    const json: any = await res.json();
    const u = json?.data?.matchedUser;
    if (!u) return null;

    const counts: Record<string, number> = {};
    for (const row of u.submitStatsGlobal?.acSubmissionNum ?? []) {
      counts[row.difficulty] = row.count;
    }

    return {
      username: u.username,
      profileUrl: `https://leetcode.com/u/${u.username}/`,
      totalSolved: counts["All"] ?? 0,
      easySolved: counts["Easy"] ?? 0,
      mediumSolved: counts["Medium"] ?? 0,
      hardSolved: counts["Hard"] ?? 0,
      ranking: u.profile?.ranking ?? null,
      reputation: u.profile?.reputation ?? null,
    };
  } catch (err) {
    console.warn(`[leetcode] fetch failed`, err);
    return null;
  }
}
