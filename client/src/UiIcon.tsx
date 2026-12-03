import type { CSSProperties } from "react";

import { uiAsset, uiAssetLabel, type UiAssetId } from "./uiAssets.ts";

export function UiIcon({
  id,
  size = 32,
  className,
  decorative = true,
}: {
  id: UiAssetId;
  size?: number;
  className?: string;
  decorative?: boolean;
}) {
  const style: CSSProperties = {
    width: `${size}px`,
  };
  return (
    <img
      className={["ui-icon", className].filter(Boolean).join(" ")}
      src={uiAsset(id)}
      alt={decorative ? "" : uiAssetLabel(id)}
      aria-hidden={decorative ? "true" : undefined}
      style={style}
      draggable={false}
    />
  );
}
