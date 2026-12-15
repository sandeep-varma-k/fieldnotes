export const LANES = ["delivery", "people", "ai", "data"] as const;
export type Lane = (typeof LANES)[number];

export const LANE_LABELS: Record<Lane, string> = {
  delivery: "Software delivery and engineering",
  people: "People leadership",
  ai: "AI",
  data: "Data",
};

export const ALIAS_TYPES = ["person", "company", "team", "project", "other"] as const;
export type AliasType = (typeof ALIAS_TYPES)[number];
