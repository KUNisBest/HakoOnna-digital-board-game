import type {
  PlayerRole,
  PowerCardSnapshot,
} from "@hako/shared";

export const VISITOR_SIDEBAR_SECTIONS = Object.freeze([
  "identity-room",
  "visitor-items",
  "story-tiles",
  "actions",
  "public-visitor-items",
] as const);

export const HAKO_SIDEBAR_SECTIONS = Object.freeze([
  "true-weakness",
  "set-power-left",
  "set-power-right",
  "power-hand",
  "public-visitor-items",
] as const);

export function sidebarSectionOrder(
  role: PlayerRole,
): readonly string[] {
  return role === "hako-onna"
    ? HAKO_SIDEBAR_SECTIONS
    : VISITOR_SIDEBAR_SECTIONS;
}

export function powerSidebarStatus(
  card: PowerCardSnapshot,
  location: "hand" | "set-left" | "set-right",
  options: { usedThisGame?: boolean } = {},
): string {
  if (card.id === "P10" && options.usedThisGame) {
    return "本局已使用 · 已收回";
  }
  if (card.effectStatus === "conflict") {
    return "官方资料冲突";
  }
  if (card.effectStatus === "pending") {
    return "官方资料待补";
  }
  if (location !== "hand") {
    return "已设置";
  }
  return card.unlocked
    ? "已解锁 · 手牌"
    : `未解锁 · 需要 ${card.requiredUnlockedPowers} 个已解锁 Power`;
}

export function powerInitialCandidateStatus(
  card: PowerCardSnapshot,
  disabled: boolean,
): string {
  if (disabled) {
    return "已禁用 · 不可作为初始 Power";
  }
  if (card.effectStatus === "conflict") {
    return "官方资料冲突";
  }
  if (card.effectStatus === "pending") {
    return "官方资料待补";
  }
  return "初始 Power 候选";
}
