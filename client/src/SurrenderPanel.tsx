import { useState } from "react";

import type {
  GameActionPayload,
  RoomSnapshot,
} from "@hako/shared";

interface SurrenderPanelProps {
  snapshot: RoomSnapshot;
  busy: boolean;
  onAction: (action: GameActionPayload) => void;
}

function actionId(operation: string): string {
  return `surrender-${operation}-${crypto.randomUUID()}`;
}

export function SurrenderPanel({
  snapshot,
  busy,
  onAction,
}: SurrenderPanelProps) {
  const [confirming, setConfirming] = useState(false);
  const request = snapshot.visitorSurrender;
  const canShow =
    request !== null ||
    (snapshot.you.role === "visitor" &&
      (snapshot.canStartSurrender ||
        snapshot.canApproveSurrender ||
        snapshot.canWithdrawSurrender ||
        snapshot.canCancelSurrender));

  if (!canShow) {
    return null;
  }

  if (!request) {
    return (
      <section className="surrender-panel" aria-label="一致放弃">
        <div className="surrender-heading">
          <div>
            <p className="eyebrow">一致放弃</p>
            <h3>结束本局</h3>
          </div>
          {!confirming ? (
            <button
              className="surrender-secondary"
              type="button"
              disabled={busy || !snapshot.canStartSurrender}
              onClick={() => setConfirming(true)}
            >
              放弃本局
            </button>
          ) : null}
        </div>
        {confirming ? (
          <div className="surrender-confirmation" role="alert">
            <strong>只有全部存活访客同意后，箱女才会获胜。</strong>
            <p>发起后可以正常继续游戏；每位存活访客都需要亲自确认。</p>
            <div className="surrender-buttons">
              <button
                className="surrender-danger"
                type="button"
                disabled={busy}
                onClick={() => {
                  setConfirming(false);
                  onAction({
                    type: "visitor.surrender.start",
                    actionId: actionId("start"),
                  });
                }}
              >
                确认发起
              </button>
              <button
                className="surrender-secondary"
                type="button"
                disabled={busy}
                onClick={() => setConfirming(false)}
              >
                返回
              </button>
            </div>
          </div>
        ) : (
          <p className="surrender-note">
            本入口不会单独改变胜负。未完成确认前，正常游戏动作继续可用。
          </p>
        )}
      </section>
    );
  }

  return (
    <section className="surrender-panel pending" aria-label="一致放弃请求">
      <div className="surrender-heading">
        <div>
          <p className="eyebrow">一致放弃请求</p>
          <h3>等待全部存活访客确认</h3>
        </div>
        <span className="surrender-count">
          {request.requiredPlayers.filter((player) => player.approved).length}
          /{request.requiredPlayers.length}
        </span>
      </div>
      <p className="surrender-note">
        由 {request.initiatedByPlayerName} 发起。没有倒计时；所有同意完成前，
        正常游戏动作仍可使用。
      </p>
      <ul className="surrender-voters">
        {request.requiredPlayers.map((player) => (
          <li
            key={player.playerId}
            className={player.approved ? "approved" : "waiting"}
          >
            <span>
              {player.displayName}
              {player.initiatedBy ? " · 发起者" : ""}
            </span>
            <strong>
              {player.approved
                ? "已同意"
                : player.connected
                  ? "尚未同意"
                  : "等待重连确认"}
            </strong>
          </li>
        ))}
      </ul>
      <p className="surrender-message">{request.message}</p>
      <div className="surrender-buttons">
        {snapshot.canApproveSurrender ? (
          <button
            className="surrender-danger"
            type="button"
            disabled={busy}
            onClick={() =>
              onAction({
                type: "visitor.surrender.approve",
                requestId: request.requestId,
                actionId: actionId("approve"),
              })
            }
          >
            同意放弃
          </button>
        ) : null}
        {snapshot.canWithdrawSurrender ? (
          <button
            className="surrender-secondary"
            type="button"
            disabled={busy}
            onClick={() =>
              onAction({
                type: "visitor.surrender.withdraw",
                requestId: request.requestId,
                actionId: actionId("withdraw"),
              })
            }
          >
            撤回同意
          </button>
        ) : null}
        {snapshot.canCancelSurrender ? (
          <button
            className="surrender-cancel"
            type="button"
            disabled={busy}
            onClick={() =>
              onAction({
                type: "visitor.surrender.cancel",
                requestId: request.requestId,
                actionId: actionId("cancel"),
              })
            }
          >
            取消整个请求
          </button>
        ) : null}
      </div>
    </section>
  );
}
