import type { Lane } from "./lanes";

// Feed URLs are left empty on purpose: fill in and confirm each one on the Sources page.
export const STARTER_SOURCES: { name: string; lane: Lane }[] = [
  { name: "Import AI (Jack Clark)", lane: "ai" },
  { name: "Ben's Bites", lane: "ai" },
  { name: "Latent Space", lane: "ai" },
  { name: "Anthropic blog", lane: "ai" },
  { name: "OpenAI blog", lane: "ai" },
  { name: "Google DeepMind blog", lane: "ai" },
  { name: "Data Engineering Weekly", lane: "data" },
  { name: "Databricks engineering blog", lane: "data" },
  { name: "Snowflake engineering blog", lane: "data" },
  { name: "Martin Kleppmann's writing", lane: "data" },
  { name: "The Pragmatic Engineer (Gergely Orosz)", lane: "delivery" },
  { name: "Irrational Exuberance (Will Larson)", lane: "people" },
  { name: "LeadDev", lane: "people" },
];
