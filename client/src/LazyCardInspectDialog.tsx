import {
  lazy,
  Suspense,
  type ComponentProps,
} from "react";

import type { CardInspectDialog as CardInspectDialogComponent } from "./CardInspectDialog.tsx";

const CardInspectDialog = lazy(() =>
  import("./CardInspectDialog.tsx").then((module) => ({
    default: module.CardInspectDialog,
  })),
);

type CardInspectDialogProps = ComponentProps<
  typeof CardInspectDialogComponent
>;

export function LazyCardInspectDialog(props: CardInspectDialogProps) {
  return (
    <Suspense
      fallback={
        <div
          className="card-inspect-module-loading"
          role="status"
          aria-live="polite"
        >
          正在载入卡牌检视器…
        </div>
      }
    >
      <CardInspectDialog {...props} />
    </Suspense>
  );
}
