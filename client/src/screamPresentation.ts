import type { ScreamResultView } from "@hako/shared";

export interface ScreamPresentation {
  headline: "SCREAM";
  roomName: string;
  detail: string;
  announcement: string;
}

/**
 * 只使用全桌公开的 Scream 房间。Shadow、LOCATION、手牌和 Set Power
 * 不属于该视图，也不允许在此处扩展。
 */
export function screamPresentation(
  scream: ScreamResultView | null,
): ScreamPresentation | null {
  if (!scream) {
    return null;
  }
  return {
    headline: "SCREAM",
    roomName: scream.roomName,
    detail: "箱女发出了声音 · 全桌公开房间",
    announcement: `SCREAM · ${scream.roomName} · 箱女发出了声音`,
  };
}
