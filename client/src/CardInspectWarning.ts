import { createElement, type ReactElement } from "react";

export function CardInspectWarning({
  warning,
}: {
  warning: string | null;
}): ReactElement | null {
  if (!warning) {
    return null;
  }

  return createElement(
    "p",
    { className: "visitor-item-inspect-warning" },
    warning,
  );
}
