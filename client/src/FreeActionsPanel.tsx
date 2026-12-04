import { useEffect, useMemo, useState, type ReactNode } from "react";

import type {
  FreeActionOfferView,
  GameActionPayload,
  RoomSnapshot,
  StoryTileSnapshot,
  VisitorItemCardSnapshot,
} from "@hako/shared";

import { OptimizedImage } from "./OptimizedImage.tsx";
import {
  storyTileFrontAsset,
  storyTileThumbnailAsset,
} from "./storyTileAssets.ts";
import {
  visitorItemCardAsset,
  visitorItemCardThumbnailAsset,
} from "./visitorItemAssets.ts";

type FreeActionMode = "show" | "offer" | "request" | "discard" | null;

export function FreeActionsPanel({
  snapshot,
  busy,
  onAction,
}: {
  snapshot: RoomSnapshot;
  busy: boolean;
  onAction: (action: GameActionPayload) => void;
}) {
  const availability = snapshot.freeAction;
  const [mode, setMode] = useState<FreeActionMode>(null);
  const [selectedTileId, setSelectedTileId] = useState<string | null>(null);
  const [selectedPlayerId, setSelectedPlayerId] = useState<string | null>(null);
  const [selectedShadowId, setSelectedShadowId] = useState<string | null>(null);
  const [walkieTargetId, setWalkieTargetId] = useState<string | null>(null);
  const [walkieMessage, setWalkieMessage] = useState("");

  useEffect(() => {
    setMode(null);
    setSelectedTileId(null);
    setSelectedPlayerId(null);
    setSelectedShadowId(null);
    setWalkieTargetId(null);
    setWalkieMessage("");
  }, [snapshot.revision]);

  const ownTiles = useMemo(() => {
    const transferable = new Set(availability?.transferableTileIds ?? []);
    return snapshot.yourTiles.filter((tile) => transferable.has(tile.id));
  }, [availability?.transferableTileIds, snapshot.yourTiles]);

  const requestableKnownTiles = useMemo(() => {
    const eligible = new Set(
      availability?.eligibleVisitors.map((visitor) => visitor.playerId) ?? [],
    );
    return snapshot.knownTiles.filter(
      (entry) =>
        entry.ownerPlayerId !== null &&
        entry.ownerPlayerId !== snapshot.you.playerId &&
        eligible.has(entry.ownerPlayerId),
    );
  }, [availability?.eligibleVisitors, snapshot.knownTiles, snapshot.you.playerId]);

  if (!availability) {
    return null;
  }

  const pendingForYou = snapshot.tileOffers.filter(
    (offer) =>
      offer.status === "pending" &&
      (offer.canAccept || offer.canDecline),
  );
  const cancellable = snapshot.tileOffers.filter(
    (offer) => offer.status === "pending" && offer.canCancel,
  );
  const recentOutcomes = snapshot.tileOffers.filter(
    (offer) => offer.status !== "pending",
  ).slice(0, 2);
  const maryLocked =
    snapshot.p08Binding?.status === "active" &&
    snapshot.p08Binding.recipientPlayerId === snapshot.you.playerId &&
    snapshot.yourTiles.some((tile) => tile.id === "ST-ITEM-05");
  const hasWalkieAction =
    (availability.walkieCheckInTargets.length > 0 ||
      snapshot.walkieCheckIn !== null) &&
    snapshot.walkieCheckIn?.canSend !== false;

  function resetSelection(nextMode: FreeActionMode) {
    setMode(nextMode);
    setSelectedTileId(null);
    setSelectedPlayerId(null);
    setSelectedShadowId(null);
  }

  return (
    <section className="free-actions-panel" aria-label="访客免费行动">
      <div className="free-actions-heading">
        <div>
          <p className="eyebrow">FREE ACTIONS · 不消耗主动作</p>
          <h3>免费行动</h3>
          <p>{availability.message}</p>
        </div>
        <span
          className={`free-actions-state ${
            availability.canExchange ||
            availability.canDiscard ||
            hasWalkieAction
              ? "available"
              : ""
          }`}
        >
          {availability.canExchange ||
          availability.canDiscard ||
          hasWalkieAction
            ? "可操作"
            : "仅语音信息"}
        </span>
      </div>
      <p className="free-actions-target-count">
        免费行动目标：可转交 {availability.transferableTileIds.length} 张 ·
        本房间空 Shadow {availability.emptyShadowIds.length} 个 ·
        {snapshot.game?.currentVisitorId === snapshot.you.playerId
          ? "你是当前访客"
          : "当前为同房协助"}
      </p>

      <WalkieTalkiePanel
        snapshot={snapshot}
        busy={busy}
        targetId={walkieTargetId}
        message={walkieMessage}
        onTarget={setWalkieTargetId}
        onMessage={setWalkieMessage}
        onAction={onAction}
      />

      {maryLocked ? (
        <p className="free-actions-lock">
          My Dear Mary 生效：Doll Mary 不能主动给予、请求取得或丢弃。服务器会拒绝绕过锁定。
        </p>
      ) : null}

      <div className="free-action-buttons" role="group" aria-label="免费行动类型">
        <button
          className="secondary-button compact"
          disabled={busy || !availability.canExchange || ownTiles.length === 0}
          onClick={() => resetSelection("show")}
        >
          展示板块
        </button>
        <button
          className="secondary-button compact"
          disabled={busy || !availability.canExchange || ownTiles.length === 0}
          onClick={() => resetSelection("offer")}
        >
          给予板块
        </button>
        <button
          className="secondary-button compact"
          disabled={
            busy ||
            !availability.canExchange ||
            requestableKnownTiles.length === 0
          }
          onClick={() => resetSelection("request")}
        >
          请求取得
        </button>
        <button
          className="secondary-button compact"
          disabled={
            busy ||
            !availability.canDiscard ||
            availability.emptyShadowIds.length === 0
          }
          onClick={() => resetSelection("discard")}
        >
          丢弃到空 Shadow
        </button>
        <button
          className="text-button free-action-share"
          disabled={busy || !availability.canShareInformation}
          onClick={() =>
            onAction({
              type: "visitor.freeAction.shareInformation",
              actionId: newActionId(),
            })
          }
        >
          记录一次公开分享 · 不输入内容
        </button>
      </div>

      {mode && mode !== "request" && mode !== "discard" ? (
        <FreeActionStep title="1 · 选择你持有的 Story tile">
          <div className="free-action-tile-grid">
            {ownTiles.map((tile) => (
              <FreeActionTileButton
                key={tile.id}
                tile={tile}
                selected={selectedTileId === tile.id}
                onClick={() => setSelectedTileId(tile.id)}
              />
            ))}
          </div>
        </FreeActionStep>
      ) : null}

      {mode === "request" ? (
        <FreeActionStep title="1 · 选择同房访客曾向你展示的板块">
          <div className="free-action-tile-grid">
            {requestableKnownTiles.map((entry) => (
              <FreeActionTileButton
                key={`${entry.tile.id}-${entry.ownerPlayerId}`}
                tile={entry.tile}
                selected={selectedTileId === entry.tile.id}
                detail={`当前持有者：${playerName(
                  snapshot,
                  entry.ownerPlayerId,
                )}`}
                onClick={() => {
                  setSelectedTileId(entry.tile.id);
                  setSelectedPlayerId(entry.ownerPlayerId);
                }}
              />
            ))}
          </div>
        </FreeActionStep>
      ) : null}

      {mode === "show" || mode === "offer" ? (
        <FreeActionStep title="2 · 选择同房间存活访客">
          <div className="free-action-player-grid">
            {availability.eligibleVisitors.map((visitor) => (
              <button
                key={visitor.playerId}
                className={`free-action-choice${
                  selectedPlayerId === visitor.playerId ? " selected" : ""
                }`}
                disabled={busy || !visitor.connected}
                onClick={() => setSelectedPlayerId(visitor.playerId)}
              >
                <strong>{visitor.displayName}</strong>
                <span>{visitor.connected ? "同房间" : "断线，暂不可确认"}</span>
              </button>
            ))}
          </div>
        </FreeActionStep>
      ) : null}

      {mode === "discard" ? (
        <>
          <FreeActionStep title="1 · 选择一张自己的 Story tile">
            <div className="free-action-tile-grid">
              {ownTiles.map((tile) => (
                <FreeActionTileButton
                  key={tile.id}
                  tile={tile}
                  selected={selectedTileId === tile.id}
                  onClick={() => setSelectedTileId(tile.id)}
                />
              ))}
            </div>
          </FreeActionStep>
          <FreeActionStep title="2 · 选择当前房间的空 Shadow">
            <div className="free-action-player-grid">
              {availability.emptyShadowIds.map((shadowId) => (
                <button
                  key={shadowId}
                  className={`free-action-choice${
                    selectedShadowId === shadowId ? " selected" : ""
                  }`}
                  disabled={busy}
                  onClick={() => setSelectedShadowId(shadowId)}
                >
                  <strong>{shadowLabel(snapshot, shadowId)}</strong>
                  <span>面朝下放入</span>
                </button>
              ))}
            </div>
          </FreeActionStep>
        </>
      ) : null}

      {mode ? (
        <div className="free-action-confirm">
          <button
            className="primary-button compact"
            disabled={
              busy ||
              !selectedTileId ||
              ((mode === "show" || mode === "offer") && !selectedPlayerId) ||
              (mode === "request" && !selectedPlayerId) ||
              (mode === "discard" && !selectedShadowId)
            }
            onClick={() => {
              if (!selectedTileId) {
                return;
              }
              if (mode === "show" && selectedPlayerId) {
                onAction({
                  type: "visitor.freeAction.showTile",
                  tileId: selectedTileId,
                  recipientPlayerId: selectedPlayerId,
                  actionId: newActionId(),
                });
              } else if (mode === "offer" && selectedPlayerId) {
                onAction({
                  type: "visitor.freeAction.offerTile",
                  tileId: selectedTileId,
                  recipientPlayerId: selectedPlayerId,
                  actionId: newActionId(),
                });
              } else if (mode === "request" && selectedPlayerId) {
                onAction({
                  type: "visitor.freeAction.requestTile",
                  tileId: selectedTileId,
                  ownerPlayerId: selectedPlayerId,
                  actionId: newActionId(),
                });
              } else if (mode === "discard" && selectedShadowId) {
                onAction({
                  type: "visitor.freeAction.discardTile",
                  tileId: selectedTileId,
                  shadowId: selectedShadowId,
                  actionId: newActionId(),
                });
              }
              resetSelection(null);
            }}
          >
            {busy ? "提交中…" : freeActionConfirmLabel(mode)}
          </button>
          <button
            className="text-button"
            disabled={busy}
            onClick={() => resetSelection(null)}
          >
            取消选择
          </button>
        </div>
      ) : null}

      {pendingForYou.length > 0 ? (
        <FreeActionOffers
          title="等待你确认"
          offers={pendingForYou}
          snapshot={snapshot}
          busy={busy}
          onAction={onAction}
        />
      ) : null}

      {cancellable.length > 0 ? (
        <FreeActionOffers
          title="你发起、等待对方确认"
          offers={cancellable}
          snapshot={snapshot}
          busy={busy}
          onAction={onAction}
        />
      ) : null}

      {snapshot.knownTiles.length > 0 ? (
        <div className="free-known-tiles">
          <p className="eyebrow">同房展示给你的内容 · 仅你可见</p>
          <div>
            {snapshot.knownTiles.map((entry) => (
              <article key={`${entry.tile.id}-${entry.shownByPlayerId}`}>
                <OptimizedImage
                  src={storyTileFrontAsset(entry.tile.id)}
                  thumbnailSrc={storyTileThumbnailAsset(entry.tile.id)}
                  alt=""
                  loading="lazy"
                  width={256}
                  height={256}
                />
                <span>{entry.tile.displayName}</span>
                <small>
                  展示者 {playerName(snapshot, entry.shownByPlayerId)}
                  {entry.ownerPlayerId
                    ? ` · 当前持有者 ${playerName(snapshot, entry.ownerPlayerId)}`
                    : " · 已离开持有区"}
                </small>
              </article>
            ))}
          </div>
        </div>
      ) : null}

      {snapshot.lastFreeAction ? (
        <p className="free-action-result" aria-live="polite">
          <strong>免费行动结果：</strong>
          {snapshot.lastFreeAction.message}
        </p>
      ) : null}

      {recentOutcomes.length > 0 ? (
        <p className="free-action-history">
          最近请求：
          {recentOutcomes
            .map(
              (offer) =>
                `${offer.tile.displayName} · ${freeOfferStatusLabel(offer.status)}`,
            )
            .join("；")}
        </p>
      ) : null}
    </section>
  );
}

function WalkieTalkiePanel({
  snapshot,
  busy,
  targetId,
  message,
  onTarget,
  onMessage,
  onAction,
}: {
  snapshot: RoomSnapshot;
  busy: boolean;
  targetId: string | null;
  message: string;
  onTarget: (playerId: string) => void;
  onMessage: (message: string) => void;
  onAction: (action: GameActionPayload) => void;
}) {
  const targets = snapshot.freeAction?.walkieCheckInTargets ?? [];
  const checkIn = snapshot.walkieCheckIn;
  if (targets.length === 0 && !checkIn) {
    return null;
  }

  return (
    <section className="walkie-panel" aria-label="Walkie Talkie Check In">
      <div className="walkie-heading">
        <div>
          <p className="eyebrow">WALKIE TALKIE · PRIVATE CHECK IN</p>
          <h4>跨房间私密联络</h4>
          <p>
            {checkIn?.message ??
              "卡面不要求同房。只有双方当前持有 Walkie Talkie 时才能邀请、确认与展示合法持有物。"}
          </p>
        </div>
        {checkIn ? (
          <span className={`walkie-status status-${checkIn.status}`}>
            {walkieStatusLabel(checkIn.status)}
          </span>
        ) : null}
      </div>

      {!checkIn && targets.length > 0 ? (
        <div className="walkie-invite">
          <div className="walkie-targets">
            {targets.map((target) => (
              <button
                key={target.playerId}
                type="button"
                className={targetId === target.playerId ? "selected" : ""}
                disabled={busy || !target.connected}
                aria-pressed={targetId === target.playerId}
                onClick={() => onTarget(target.playerId)}
              >
                <strong>{target.displayName}</strong>
                <span>{target.connected ? "持有 Walkie Talkie" : "已离线"}</span>
              </button>
            ))}
          </div>
          <button
            type="button"
            className="primary-button compact"
            disabled={busy || !targetId}
            onClick={() =>
              targetId &&
              onAction({
                type: "visitor.freeAction.offerWalkieCheckIn",
                targetPlayerId: targetId,
                actionId: newActionId(),
              })
            }
          >
            发起 Check In
          </button>
        </div>
      ) : null}

      {checkIn ? (
        <>
          {checkIn.status === "pending" ? (
            <div className="walkie-pending-actions">
              {checkIn.canAccept ? (
                <button
                  type="button"
                  className="primary-button compact"
                  disabled={busy}
                  onClick={() =>
                    onAction({
                      type: "visitor.freeAction.respondWalkieCheckIn",
                      checkInId: checkIn.checkInId,
                      accept: true,
                      actionId: newActionId(),
                    })
                  }
                >
                  接受并打开私密会话
                </button>
              ) : null}
              {checkIn.canDecline ? (
                <button
                  type="button"
                  className="secondary-button compact"
                  disabled={busy}
                  onClick={() =>
                    onAction({
                      type: "visitor.freeAction.respondWalkieCheckIn",
                      checkInId: checkIn.checkInId,
                      accept: false,
                      actionId: newActionId(),
                    })
                  }
                >
                  拒绝
                </button>
              ) : null}
              {checkIn.canCancel ? (
                <button
                  type="button"
                  className="text-button"
                  disabled={busy}
                  onClick={() =>
                    onAction({
                      type: "visitor.freeAction.cancelWalkieCheckIn",
                      checkInId: checkIn.checkInId,
                      actionId: newActionId(),
                    })
                  }
                >
                  取消邀请
                </button>
              ) : null}
            </div>
          ) : null}

          {(checkIn.status === "active" || checkIn.status === "ended") ? (
            <div className="walkie-shared-items">
              {checkIn.participants.map((participant) => (
                <article key={participant.playerId}>
                  <strong>
                    {participant.displayName}
                    {participant.playerId === snapshot.you.playerId
                      ? " · 你"
                      : ""}
                  </strong>
                  {participant.visitorItemCards.length === 0 &&
                  participant.storyItems.length === 0 ? (
                    <span>当前没有可展示的持有物。</span>
                  ) : null}
                  <div className="walkie-item-list">
                    {participant.visitorItemCards.map((card) => (
                      <WalkieCards key={card.id} card={card} />
                    ))}
                    {participant.storyItems.map((tile) => (
                      <div
                        className="walkie-story-item"
                        key={`${participant.playerId}-${tile.id}`}
                      >
                        <OptimizedImage
                          src={storyTileFrontAsset(tile.id)}
                          thumbnailSrc={storyTileThumbnailAsset(tile.id)}
                          alt=""
                          loading="lazy"
                          width={256}
                          height={256}
                        />
                        <span>{tile.displayName}</span>
                      </div>
                    ))}
                  </div>
                </article>
              ))}
            </div>
          ) : null}

          {checkIn.messages.length > 0 ? (
            <ol className="walkie-messages" aria-label="私密 Check In 消息">
              {checkIn.messages.map((entry) => (
                <li
                  key={entry.messageId}
                  className={
                    entry.senderPlayerId === snapshot.you.playerId
                      ? "mine"
                      : ""
                  }
                >
                  <strong>
                    {snapshot.players.find(
                      (player) => player.playerId === entry.senderPlayerId,
                    )?.displayName ?? "参与者"}
                  </strong>
                  <p>{entry.text}</p>
                </li>
              ))}
            </ol>
          ) : null}

          {checkIn.canSend ? (
            <div className="walkie-compose">
              <label htmlFor="walkie-message">
                仅双方可读的短消息
                <span>{message.length}/500</span>
              </label>
              <textarea
                id="walkie-message"
                value={message}
                maxLength={500}
                rows={3}
                onChange={(event) => onMessage(event.target.value)}
                placeholder="例如：我在书房，持有 Key Ring。"
              />
              <button
                type="button"
                className="primary-button compact"
                disabled={busy || !message.trim()}
                onClick={() => {
                  if (!message.trim()) {
                    return;
                  }
                  onAction({
                    type: "visitor.freeAction.sendWalkieMessage",
                    checkInId: checkIn.checkInId,
                    text: message.trim(),
                    actionId: newActionId(),
                  });
                  onMessage("");
                }}
              >
                发送私密消息
              </button>
            </div>
          ) : null}

          {checkIn.canEnd ? (
            <button
              type="button"
              className="text-button"
              disabled={busy}
              onClick={() =>
                onAction({
                  type: "visitor.freeAction.endWalkieCheckIn",
                  checkInId: checkIn.checkInId,
                  actionId: newActionId(),
                })
              }
            >
              结束 Check In
            </button>
          ) : null}
        </>
      ) : null}
    </section>
  );
}

function WalkieCards({ card }: { card: VisitorItemCardSnapshot }) {
  return (
    <div className="walkie-visitor-card">
      <OptimizedImage
        src={visitorItemCardAsset(card.id)}
        thumbnailSrc={visitorItemCardThumbnailAsset(card.id)}
        alt=""
        loading="lazy"
        width={320}
        height={480}
      />
      <span>{card.officialName ?? `${card.id} · pending`}</span>
    </div>
  );
}

function walkieStatusLabel(status: string): string {
  switch (status) {
    case "pending":
      return "等待确认";
    case "active":
      return "私密会话";
    case "declined":
      return "已拒绝";
    case "cancelled":
      return "已取消";
    case "ended":
      return "已结束";
    default:
      return "已失效";
  }
}

function FreeActionStep({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="free-action-step">
      <strong>{title}</strong>
      {children}
    </div>
  );
}

function FreeActionTileButton({
  tile,
  selected,
  detail,
  onClick,
}: {
  tile: StoryTileSnapshot;
  selected: boolean;
  detail?: string;
  onClick: () => void;
}) {
  return (
    <button
      className={`free-action-choice free-action-tile${
        selected ? " selected" : ""
      }`}
      onClick={onClick}
    >
      <OptimizedImage
        src={storyTileFrontAsset(tile.id)}
        thumbnailSrc={storyTileThumbnailAsset(tile.id)}
        alt=""
        loading="lazy"
        width={256}
        height={256}
      />
      <span>{tile.displayName}</span>
      {detail ? <small>{detail}</small> : null}
    </button>
  );
}

function FreeActionOffers({
  title,
  offers,
  snapshot,
  busy,
  onAction,
}: {
  title: string;
  offers: FreeActionOfferView[];
  snapshot: RoomSnapshot;
  busy: boolean;
  onAction: (action: GameActionPayload) => void;
}) {
  return (
    <div className="free-action-offers">
      <p className="eyebrow">{title}</p>
      {offers.map((offer) => (
        <article key={offer.offerId}>
          <OptimizedImage
            src={storyTileFrontAsset(offer.tile.id)}
            thumbnailSrc={storyTileThumbnailAsset(offer.tile.id)}
            alt=""
            width={256}
            height={256}
          />
          <div>
            <strong>{offer.tile.displayName}</strong>
            <span>
              {offer.kind === "offer"
                ? `${playerName(snapshot, offer.fromPlayerId)} 想交给你`
                : `${playerName(snapshot, offer.toPlayerId)} 请求取得`}
            </span>
            <small>{offer.message}</small>
          </div>
          <div className="free-action-offer-buttons">
            {offer.canAccept ? (
              <button
                className="primary-button compact"
                disabled={busy}
                onClick={() =>
                  onAction({
                    type:
                      offer.kind === "offer"
                        ? "visitor.freeAction.respondToTileOffer"
                        : "visitor.freeAction.respondToTileRequest",
                    offerId: offer.offerId,
                    accept: true,
                    actionId: newActionId(),
                  })
                }
              >
                接受
              </button>
            ) : null}
            {offer.canDecline ? (
              <button
                className="secondary-button compact"
                disabled={busy}
                onClick={() =>
                  onAction({
                    type:
                      offer.kind === "offer"
                        ? "visitor.freeAction.respondToTileOffer"
                        : "visitor.freeAction.respondToTileRequest",
                    offerId: offer.offerId,
                    accept: false,
                    actionId: newActionId(),
                  })
                }
              >
                拒绝
              </button>
            ) : null}
            {offer.canCancel ? (
              <button
                className="text-button"
                disabled={busy}
                onClick={() =>
                  onAction({
                    type: "visitor.freeAction.cancelTileOffer",
                    offerId: offer.offerId,
                    actionId: newActionId(),
                  })
                }
              >
                取消请求
              </button>
            ) : null}
          </div>
        </article>
      ))}
    </div>
  );
}

function playerName(snapshot: RoomSnapshot, playerId: string | null): string {
  if (!playerId) {
    return "无";
  }
  return (
    snapshot.players.find((player) => player.playerId === playerId)
      ?.displayName ?? "未知访客"
  );
}

function shadowLabel(snapshot: RoomSnapshot, shadowId: string): string {
  const shadow = snapshot.board?.shadows.find(
    (candidate) => candidate.shadowId === shadowId,
  );
  if (shadow?.label) {
    return shadow.label;
  }
  const number = shadowId.split("-shadow-")[1] ?? shadowId;
  return `Shadow ${number}`;
}

function freeActionConfirmLabel(mode: Exclude<FreeActionMode, null>): string {
  switch (mode) {
    case "show":
      return "确认展示";
    case "offer":
      return "发起给予请求";
    case "request":
      return "发起取得请求";
    case "discard":
      return "确认面朝下丢弃";
  }
}

function freeOfferStatusLabel(status: FreeActionOfferView["status"]): string {
  switch (status) {
    case "accepted":
      return "已转移";
    case "declined":
      return "已拒绝";
    case "cancelled":
      return "已取消";
    case "invalid":
      return "已失效";
    case "pending":
      return "等待确认";
  }
}

function newActionId(): string {
  return globalThis.crypto?.randomUUID?.() ?? `free-${Date.now()}-${Math.random()}`;
}
