import type { MetadataRoute } from "next";

// Crawler traffic rendered pages on Vercel until the free Fluid Active CPU ran out (2026-12-05).
// Search engines keep the tender, bidder and PE pages; nobody gets the API proxy or the
// unbounded filter/page query strings, and AI-training crawlers get nothing.
const AI_CRAWLERS = [
  "GPTBot",
  "ClaudeBot",
  "CCBot",
  "Bytespider",
  "Amazonbot",
  "meta-externalagent",
  "PerplexityBot",
  "Google-Extended",
  "Applebot-Extended",
];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: AI_CRAWLERS, disallow: "/" },
      { userAgent: "*", allow: "/", disallow: ["/api/", "/*?"] },
    ],
  };
}
