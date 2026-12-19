/** The twelve life systems: fixed identity, colour and spatial location in the Life Core. */
export const SYSTEMS = [
  { key: "health", label: "Health", code: "HLT", route: "/health", color: "#47D993" },
  { key: "recovery", label: "Recovery", code: "REC", route: "/health", color: "#6FD6C6" },
  { key: "fitness", label: "Fitness", code: "FIT", route: "/performance", color: "#8FE36B" },
  { key: "finance", label: "Finance", code: "FIN", route: "/finance", color: "#D9FF43" },
  { key: "business", label: "Business", code: "BUS", route: "/business", color: "#E8B85A" },
  { key: "productivity", label: "Productivity", code: "PRD", route: "/productivity", color: "#6F9FFF" },
  { key: "learning", label: "Learning", code: "LRN", route: "/productivity", color: "#9C8CFF" },
  { key: "social", label: "Social", code: "SOC", route: "/social", color: "#E08FB4" },
  { key: "mind", label: "Mental Wellbeing", code: "MND", route: "/wellbeing", color: "#B89CFF" },
  { key: "habits", label: "Habits", code: "HAB", route: "/habits", color: "#5FC8FF" },
  { key: "environment", label: "Environment", code: "ENV", route: "/longevity", color: "#7FA88C" },
  { key: "goals", label: "Personal Goals", code: "GOL", route: "/goals", color: "#F2F2F2" },
] as const;

export type SystemKey = (typeof SYSTEMS)[number]["key"];

export const SYSTEM_BY_KEY = Object.fromEntries(SYSTEMS.map((s) => [s.key, s])) as Record<SystemKey, (typeof SYSTEMS)[number]>;

/** Deterministic 3D anchor for each system: two interleaved rings at different heights around the core. */
export function systemAnchor(i: number): [number, number, number] {
  const ring = i % 2;
  const a = (i / SYSTEMS.length) * Math.PI * 2 + ring * 0.18;
  const r = ring ? 5.2 : 6.4;
  const y = ring ? 1.5 : -1.2;
  return [Math.cos(a) * r, y + Math.sin(a * 2) * 0.6, Math.sin(a) * r];
}

/** Known structural relationships between systems (the domain model, not statistical claims). */
export const SYSTEM_LINKS: [SystemKey, SystemKey][] = [
  ["health", "recovery"],
  ["recovery", "fitness"],
  ["fitness", "health"],
  ["finance", "business"],
  ["business", "productivity"],
  ["productivity", "learning"],
  ["mind", "social"],
  ["mind", "recovery"],
  ["habits", "health"],
  ["habits", "productivity"],
  ["goals", "finance"],
  ["goals", "business"],
  ["goals", "learning"],
  ["environment", "mind"],
  ["social", "goals"],
  ["habits", "mind"],
];

export type SystemStatus = "on_track" | "improving" | "stable" | "attention" | "insufficient" | "no_target";
export const STATUS_META: Record<SystemStatus, { label: string; color: string; glyph: string }> = {
  on_track: { label: "On track", color: "#47D993", glyph: "●" },
  improving: { label: "Improving", color: "#6F9FFF", glyph: "▲" },
  stable: { label: "Stable", color: "#9299A3", glyph: "■" },
  attention: { label: "Needs attention", color: "#E8B85A", glyph: "◆" },
  insufficient: { label: "Insufficient data", color: "#59616D", glyph: "○" },
  no_target: { label: "Target not configured", color: "#59616D", glyph: "◇" },
};
