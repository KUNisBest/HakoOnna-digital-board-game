import { useEffect, useMemo, useState } from "react";

import type {
  GameActionPayload,
  PowerCardSnapshot,
  RoomSnapshot,
  VisitorItemActionCardId,
  VisitorItemAnswer,
  VisitorItemCardSnapshot,
  VisitorItemUseRequest,
} from "@hako/shared";

import {
  visiblePowerCardAsset,
  visiblePowerCardThumbnailAsset,
  visitorItemCardBackAsset,
  visitorItemCardBackThumbnailAsset,
  visitorItemCardAsset,
  visitorItemCardThumbnailAsset,
} from "./visitorItemAssets.ts";
import {
  storyTileFrontAsset,
  storyTileThumbnailAsset,
} from "./storyTileAssets.ts";
import { OptimizedImage } from "./OptimizedImage.tsx";
import { UiIcon } from "./UiIcon.tsx";
import { LazyCardInspectDialog as CardInspectDialog } from "./LazyCardInspectDialog.tsx";
import {
  powerInspectContent,
  visitorItemInspectContent,
} from "./cardInspectCopy.ts";
import { VISITOR_ITEM_INSPECT_IDS } from "./visitorItemCopy.ts";

const VISITOR_ITEM_CARD_ID_SET = new Set<string>(
  VISITOR_ITEM_INSPECT_IDS,
);

function visitorItemInspectAsset(
  cardId: string,
  v13FaceUp: boolean,
): string | undefined {
  if (cardId === "V13" && !v13FaceUp) {
    return visitorItemCardBackAsset();
  }
  return visitorItemCardAsset(cardId);
}

export function VisitorItemsPanel({
  snapshot,
  busy,
  onAction,
}: {
  snapshot: RoomSnapshot;
  busy: boolean;
  onAction: (action: GameActionPayload) => void;
}) {
  const availability = snapshot.visitorItemAction;
  const question = snapshot.visitorItemQuestion;
  const result = snapshot.lastVisitorItemUse;
  const storyItemAction = snapshot.storyItemAction;
  const lastStoryItemUse = snapshot.lastStoryItemUse;
  const suitcaseState = snapshot.suitcaseState;
  const [selectedCardId, setSelectedCardId] =
    useState<VisitorItemActionCardId | null>(null);
  const [smartphoneSource, setSmartphoneSource] = useState<
    "set-left" | "set-right" | `hand-${number}` | null
  >(null);
  const [ouijaRoomId, setOuijaRoomId] = useState<string | null>(null);
  const [cameraRoomId, setCameraRoomId] = useState<string | null>(null);
  const [flashlightShadowId, setFlashlightShadowId] = useState<string | null>(
    null,
  );
  const [v10RoomId, setV10RoomId] = useState<string | null>(null);
  const [strangeCharmSlot, setStrangeCharmSlot] = useState<
    "left" | "right" | null
  >(null);
  const [zoomedPower, setZoomedPower] = useState<PowerCardSnapshot | null>(
    null,
  );
  const [inspectedCard, setInspectedCard] = useState<{
    card: VisitorItemCardSnapshot;
    returnFocus: HTMLButtonElement;
  } | null>(null);

  useEffect(() => {
    setSelectedCardId(null);
    setSmartphoneSource(null);
    setOuijaRoomId(null);
    setCameraRoomId(null);
    setFlashlightShadowId(null);
    setV10RoomId(null);
    setStrangeCharmSlot(null);
    setInspectedCard(null);
  }, [snapshot.revision]);

  const ownCards = useMemo(
    () =>
      snapshot.yourVisitorItemCards.filter(
        (card) => VISITOR_ITEM_CARD_ID_SET.has(card.id),
      ),
    [snapshot.yourVisitorItemCards],
  );
  const ouijaRooms = useMemo(
    () =>
      snapshot.board?.rooms.filter((room) =>
        availability?.ouijaBoardRoomIds.includes(room.roomId),
      ) ?? [],
    [availability?.ouijaBoardRoomIds, snapshot.board?.rooms],
  );
  const v10Rooms = useMemo(
    () =>
      snapshot.board?.rooms.filter((room) =>
        availability?.ventriloquistRoomIds.includes(room.roomId),
      ) ?? [],
    [availability?.ventriloquistRoomIds, snapshot.board?.rooms],
  );
  const cameraRooms = useMemo(
    () =>
      snapshot.board?.rooms.filter((room) =>
        availability?.cameraRoomIds.includes(room.roomId),
      ) ?? [],
    [availability?.cameraRoomIds, snapshot.board?.rooms],
  );
  const flashlightShadows = useMemo(
    () =>
      snapshot.board?.shadows.filter((shadow) =>
        availability?.flashlightShadowIds.includes(shadow.shadowId),
      ) ?? [],
    [availability?.flashlightShadowIds, snapshot.board?.shadows],
  );
  const inspection = snapshot.v10Inspection;
  const publicV10Result = snapshot.lastV10Result;
  const infraredGogglesFaceUp =
    snapshot.infraredGoggles?.status === "faceup";

  if (
    (!availability || ownCards.length === 0) &&
    !question &&
    !result &&
    !storyItemAction &&
    !lastStoryItemUse &&
    !inspection &&
    !publicV10Result &&
    !suitcaseState
  ) {
    return null;
  }

  const selectedOption = availability?.cards.find(
    (card) => card.cardId === selectedCardId,
  );
  const request = buildRequest({
    selectedCardId,
    smartphoneSource,
    ouijaRoomId,
    cameraRoomId,
    flashlightShadowId,
    v10RoomId,
  });
  const inspectedOption = inspectedCard
    ? availability?.cards.find(
        (card) => card.cardId === inspectedCard.card.id,
      )
    : undefined;

  const selectCard = (cardId: VisitorItemActionCardId) => {
    setSelectedCardId(cardId);
    setSmartphoneSource(null);
    setOuijaRoomId(null);
    setCameraRoomId(null);
    setFlashlightShadowId(null);
    setV10RoomId(null);
    setInspectedCard(null);
  };

  return (
    <section className="visitor-items-panel" aria-label="Visitor Item cards">
      {availability && ownCards.length > 0 ? (
        <>
          <div className="visitor-items-heading">
            <div>
              <p className="eyebrow">VISITOR ITEMS · 使用物品主动作</p>
              <h3>选择你持有的可用物品</h3>
              <p>{availability.message}</p>
            </div>
            <span>每回合最多一个主动作</span>
          </div>

          <div className="visitor-item-card-grid">
            {ownCards.map((card) => {
              const option = availability.cards.find(
                (candidate) => candidate.cardId === card.id,
              );
              const selected = selectedCardId === card.id;
              const canUse = Boolean(option?.canUse);
              const cardName =
                card.houseRule?.houseRuleName ??
                card.officialName ??
                card.id;
              const reason =
                option?.reason ??
                (card.id === "V08"
                  ? "Walkie Talkie 通过免费行动 Check In 使用。"
                  : card.id === "V13"
                    ? snapshot.infraredGoggles?.message ??
                      "Infrared Goggles 在 Peek 声明前选择使用。"
                    : "此卡当前不在可使用状态。");
              return (
                <article
                  key={card.id}
                  className={`visitor-item-card-option${
                    selected ? " selected" : ""
                  }${canUse ? "" : " unavailable"}`}
                >
                  <button
                    type="button"
                    className="visitor-item-card-art"
                    aria-label={`查看 ${cardName} 卡面`}
                    aria-haspopup="dialog"
                    onClick={(event) =>
                      setInspectedCard({
                        card,
                        returnFocus: event.currentTarget,
                      })
                    }
                  >
                    <VisitorItemCardArtwork
                      card={card}
                      src={visitorItemInspectAsset(
                        card.id,
                        infraredGogglesFaceUp,
                      )}
                      name={cardName}
                    />
                    <span className="visitor-item-card-inspect-cue">
                      查看卡面
                    </span>
                  </button>
                  <div className="visitor-item-card-copy">
                    <small>
                      {card.id} · VISITOR ITEM
                      {card.id === "V11" ||
                      card.id === "V04" ||
                      card.id === "V05" ||
                      card.id === "V06"
                        ? " · ONCE ONLY"
                        : ""}
                    </small>
                    {card.houseRule ? (
                      <b
                        className="private-house-rule-badge"
                        aria-label="私人房规"
                      >
                        <UiIcon
                          id="badge-private-house-rule"
                          size={118}
                        />
                        <span>
                          私人房规 · v{card.houseRule.houseRuleVersion}
                        </span>
                      </b>
                    ) : null}
                    <strong>
                      {cardName}
                    </strong>
                    <em>{reason}</em>
                    {!canUse ? (
                      <span className="ui-inline-state unavailable">
                        <UiIcon id="status-unavailable" size={18} />
                        当前不可用
                      </span>
                    ) : null}
                    <button
                      type="button"
                      className="visitor-item-select-button"
                      aria-pressed={selected}
                      disabled={busy || !canUse}
                      title={canUse ? undefined : reason}
                      onClick={() =>
                        selectCard(
                          card.id as VisitorItemActionCardId,
                        )
                      }
                    >
                      {selected ? "已选择 · 选择使用" : "选择使用"}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>

          {selectedCardId === "V01" ? (
            <div className="visitor-item-target">
              <p className="eyebrow">SMARTPHONE · 选择目标来源</p>
              <div className="visitor-item-target-grid">
                {availability.setPowerSlots.left ? (
                  <button
                    type="button"
                    className={
                      smartphoneSource === "set-left" ? "selected" : ""
                    }
                    aria-pressed={smartphoneSource === "set-left"}
                    onClick={() => setSmartphoneSource("set-left")}
                  >
                    <strong>左侧 Set Power</strong>
                    <span>牌面保密，位置公开</span>
                  </button>
                ) : null}
                {availability.setPowerSlots.right ? (
                  <button
                    type="button"
                    className={
                      smartphoneSource === "set-right" ? "selected" : ""
                    }
                    aria-pressed={smartphoneSource === "set-right"}
                    onClick={() => setSmartphoneSource("set-right")}
                  >
                    <strong>右侧 Set Power</strong>
                    <span>牌面保密，位置公开</span>
                  </button>
                ) : null}
                {Array.from(
                  { length: availability.handCardCount },
                  (_, position) => position,
                ).map((position) => {
                  const source = `hand-${position}` as const;
                  return (
                    <button
                      key={source}
                      type="button"
                      className={
                        smartphoneSource === source ? "selected" : ""
                      }
                      aria-pressed={smartphoneSource === source}
                      onClick={() => setSmartphoneSource(source)}
                    >
                      <strong>不透明手牌位置 {position + 1}</strong>
                      <span>服务器只返回最终查看的一张 Power</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}

          {selectedCardId === "V02" ? (
            <p className="visitor-item-question-preview">
              固定问题：<strong>“On which floor are you located?”</strong>
              回答只会发送给你；箱女界面会显示三个楼层。
            </p>
          ) : null}

          {selectedCardId === "V03" ? (
            <div className="visitor-item-target">
              <p className="eyebrow">OUIJA BOARD · 选择一个公开房间</p>
              <div className="visitor-item-room-grid">
                {ouijaRooms.map((room) => (
                  <button
                    key={room.roomId}
                    type="button"
                    className={
                      ouijaRoomId === room.roomId ? "selected" : ""
                    }
                    aria-pressed={ouijaRoomId === room.roomId}
                    onClick={() => setOuijaRoomId(room.roomId)}
                  >
                    <strong>{room.name}</strong>
                    <span>{room.subtitle}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {selectedCardId === "V04" ? (
            <div className="visitor-item-target">
              <p className="eyebrow">CAMERA · 选择一个公开房间</p>
              <p className="visitor-item-v10-boundary">
                服务器只返回该房间当前是否至少有一张 Diary；不会返回编号、
                Shadow、数量、叠放顺序或其他板块类型。
              </p>
              <div className="visitor-item-room-grid">
                {cameraRooms.map((room) => (
                  <button
                    key={room.roomId}
                    type="button"
                    className={
                      cameraRoomId === room.roomId ? "selected" : ""
                    }
                    aria-pressed={cameraRoomId === room.roomId}
                    onClick={() => setCameraRoomId(room.roomId)}
                  >
                    <strong>{room.name}</strong>
                    <span>{room.subtitle}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {selectedCardId === "V05" ? (
            <div className="visitor-item-target">
              <p className="eyebrow">FLASHLIGHT · 当前房间 Shadow</p>
              <p className="visitor-item-v10-boundary">
                返回该 Shadow 当前全部叠放板块，保持真实顺序。不会触发板块效果、
                改变朝向或让其他玩家获知内容。发现敌人不会死亡，但本次主行动结束。
              </p>
              <div className="visitor-item-target-grid">
                {flashlightShadows.map((shadow, index) => (
                  <button
                    key={shadow.shadowId}
                    type="button"
                    className={
                      flashlightShadowId === shadow.shadowId
                        ? "selected"
                        : ""
                    }
                    aria-pressed={
                      flashlightShadowId === shadow.shadowId
                    }
                    onClick={() =>
                      setFlashlightShadowId(shadow.shadowId)
                    }
                  >
                    <strong>
                      {shadow.label ?? `Shadow ${index + 1}`}
                    </strong>
                    <span>包含板块 · 点击选择私密查看</span>
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {selectedCardId === "V06" ? (
            <div className="visitor-item-target">
              <p className="eyebrow">CROWBAR · 相邻 Door Barrier</p>
              {availability?.crowbarBarrier ? (
                <p className="visitor-item-question-preview">
                  即将移除：
                  <strong>
                    {
                      snapshot.board?.rooms.find(
                        (room) =>
                          room.roomId ===
                          availability.crowbarBarrier?.fromRoomId,
                      )?.name
                    }{" "}
                    ↔{" "}
                    {
                      snapshot.board?.rooms.find(
                        (room) =>
                          room.roomId ===
                          availability.crowbarBarrier?.toRoomId,
                      )?.name
                    }
                  </strong>
                  。不需要、也不允许客户端提交 linkId。
                </p>
              ) : (
                <p className="visitor-item-question-preview">
                  当前房间连接上没有 Door Barrier，V06 不能使用。
                </p>
              )}
            </div>
          ) : null}

          {selectedCardId === "V07" ? (
            <p className="visitor-item-question-preview">
              官方效果：
              <strong>
                Take out the “Time of Despair” from the Hako Onna’s deck,
                and put it on the bottom of the deck.
              </strong>
              不需要选择房间、Shadow 或其他目标；不会公开完整 Power
              牌堆顺序。
            </p>
          ) : null}

          {selectedCardId === "V10" ? (
            <div className="visitor-item-target">
              <p className="eyebrow">
                VENTRILOQUIST DOLL · 选择一个公开房间
              </p>
              <p className="visitor-item-v10-boundary">
                使用者不必位于目标房间。箱女会私密查看该房间全部真实板块；
                只公开 <strong>I am Mary!</strong> 与已揭示的 Diary 编号。
              </p>
              <div className="visitor-item-room-grid">
                {v10Rooms.map((room) => (
                  <button
                    key={room.roomId}
                    type="button"
                    className={v10RoomId === room.roomId ? "selected" : ""}
                    aria-pressed={v10RoomId === room.roomId}
                    onClick={() => setV10RoomId(room.roomId)}
                  >
                    <strong>{room.name}</strong>
                    <span>{room.subtitle}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {selectedCardId === "V11" ? (
            <p className="visitor-item-question-preview">
              官方正文：
              <strong>
                Use once only. Place under the room you are in, and place an
                “Empty” tile facedown anywhere in the room. This “Empty” tile
                is now “inside the suitcase” and becomes an extra Shadow in
                that room.
              </strong>
              目标固定为你当前的服务器真实房间；客户端不提交房间、Shadow
              或 Empty。成功后 V11 不再属于玩家。
            </p>
          ) : null}

          {selectedOption ? (
            <div className="visitor-item-confirm">
              <p>
                {selectedCardId === "V01" && !smartphoneSource
                  ? "先选择 Set Power 位置或一张不公开的手牌位置。"
                  : selectedCardId === "V03" && !ouijaRoomId
                    ? "先选择一个公开房间。"
                    : selectedCardId === "V04" && !cameraRoomId
                      ? "先选择一个公开房间。"
                      : selectedCardId === "V05" &&
                          !flashlightShadowId
                        ? "先选择当前房间中一个有板块的 Shadow。"
                        : selectedCardId === "V06" &&
                            !availability?.crowbarAvailable
                          ? "当前房间连接上没有可移除的 Door Barrier。"
                    : selectedCardId === "V10" && !v10RoomId
                      ? "先选择一个公开房间。"
                      : "确认后只进入公开声明；箱女结束中断链后，服务器重新校验并结算。"}
              </p>
              <button
                type="button"
                className="primary-button compact"
                disabled={busy || !request}
                onClick={() => {
                  if (request && selectedCardId) {
                    onAction({
                      type: "visitor.action.declare",
                      action: {
                        type: "useVisitorItem",
                        cardId: selectedCardId,
                        request,
                      },
                      actionId: newActionId(),
                    });
                  }
                }}
              >
                {busy ? "提交中…" : "声明使用物品"}
              </button>
            </div>
          ) : null}
        </>
      ) : null}

      {question ? (
        <VisitorItemQuestionPanel
          question={question}
          busy={busy}
          onAnswer={(answer) =>
            onAction({
              type: "visitor.item.answer",
              pendingUseId: question.pendingUseId,
              answer,
              actionId: newActionId(),
            })
          }
        />
      ) : null}

      {storyItemAction ? (
        <section className="story-item-action" aria-label="Strange Charm">
          <div className="story-item-action-heading">
            <OptimizedImage
              src={storyTileFrontAsset("ST-ITEM-07") ?? undefined}
              thumbnailSrc={storyTileThumbnailAsset("ST-ITEM-07")}
              alt="Strange Charm 正面"
              width={256}
              height={256}
            />
            <div>
              <p className="eyebrow">STORY ITEM · MAIN ACTION</p>
              <h3>Strange Charm 神奇护符</h3>
              <p>
                May be picked up. May be used by placing it on one of Hako
                Onna&apos;s set powers. This item and that power are put out
                of play. Any effect of that power remains.
              </p>
              <small>{storyItemAction.message}</small>
            </div>
          </div>
          <div className="story-item-slot-grid">
            <button
              type="button"
              className={strangeCharmSlot === "left" ? "selected" : ""}
              aria-pressed={strangeCharmSlot === "left"}
              disabled={
                busy ||
                !storyItemAction.canUse ||
                !storyItemAction.setPowerSlots.left
              }
              onClick={() => setStrangeCharmSlot("left")}
            >
              <strong>左侧 Set Power</strong>
              <span>
                {storyItemAction.setPowerSlots.left
                  ? "已设置 · 内容保密"
                  : "空槽 · 不可选择"}
              </span>
            </button>
            <button
              type="button"
              className={strangeCharmSlot === "right" ? "selected" : ""}
              aria-pressed={strangeCharmSlot === "right"}
              disabled={
                busy ||
                !storyItemAction.canUse ||
                !storyItemAction.setPowerSlots.right
              }
              onClick={() => setStrangeCharmSlot("right")}
            >
              <strong>右侧 Set Power</strong>
              <span>
                {storyItemAction.setPowerSlots.right
                  ? "已设置 · 内容保密"
                  : "空槽 · 不可选择"}
              </span>
            </button>
          </div>
          <div className="story-item-confirm">
            <p>
              {strangeCharmSlot
                ? `确认后，Strange Charm 与${strangeCharmSlot === "left" ? "左侧" : "右侧"} Set Power 槽中的能力牌将永久移出游戏。该 Power 已经产生的效果保持。`
                : "选择一个非空 Set Power 槽。使用本身不可被箱女中断。"}
            </p>
            <button
              type="button"
              className="danger-button compact"
              disabled={busy || !storyItemAction.canUse || !strangeCharmSlot}
              onClick={() => {
                if (storyItemAction.canUse && strangeCharmSlot) {
                  onAction({
                    type: "visitor.action.declare",
                    action: {
                      type: "useStoryItem",
                      itemId: "ST-ITEM-07",
                      target: {
                        kind: "set-power-slot",
                        slot: strangeCharmSlot,
                      },
                    },
                    actionId: newActionId(),
                  });
                }
              }}
            >
              {busy ? "提交中…" : "确认移出游戏"}
            </button>
          </div>
        </section>
      ) : null}

      {lastStoryItemUse ? (
        <section
          className={`story-item-result outcome-${lastStoryItemUse.outcome}`}
          aria-live="polite"
        >
          <div>
            <p className="eyebrow">STRANGE CHARM · PUBLIC RESULT</p>
            <h3>{lastStoryItemUse.itemName}</h3>
            <p>{lastStoryItemUse.message}</p>
            <strong>
              已选择{lastStoryItemUse.slot === "left" ? "左侧" : "右侧"} Set
              Power 槽
            </strong>
          </div>
          {lastStoryItemUse.removedPower ? (
            <div className="story-item-removed-power">
              <small>HAKO ONNA ONLY · 被移出的 Power</small>
              <strong>{lastStoryItemUse.removedPower.officialName}</strong>
              <span>
                {lastStoryItemUse.removedPower.id} · 已永久移出游戏
              </span>
            </div>
          ) : null}
        </section>
      ) : null}

      {result && result.cardId !== "V10" ? (
        <div className="visitor-item-result" aria-live="polite">
          <div>
            <p className="eyebrow">VISITOR ITEM RESULT · 仅你可见</p>
            <h3>{result.cardName}</h3>
            <p>{result.message}</p>
            {result.cameraResult ? (
              <strong
                className={`visitor-item-answer${
                  result.cameraResult.hasDiary ? " affirmative" : ""
                }`}
              >
                {result.cameraResult.hasDiary ? "有 Diary" : "没有 Diary"}
              </strong>
            ) : null}
            {result.flashlightResult ? (
              <div className="flashlight-result">
                <div className="flashlight-result-summary">
                  <span>
                    {result.flashlightResult.roomName} ·{" "}
                    {result.flashlightResult.shadowId}
                  </span>
                  <strong>
                    {result.flashlightResult.enemyDetected
                      ? "发现敌人 · 你不会死亡"
                      : `检查到 ${result.flashlightResult.inspectedTiles.length} 张板块`}
                  </strong>
                </div>
                <div className="flashlight-tile-grid">
                  {result.flashlightResult.inspectedTiles.map(
                    (tile, index) => (
                      <article key={`${tile.id}-${index}`}>
                        {storyTileFrontAsset(tile.id) ? (
                          <OptimizedImage
                            src={storyTileFrontAsset(tile.id) ?? undefined}
                            thumbnailSrc={storyTileThumbnailAsset(tile.id)}
                            alt={`${tile.displayName} 正面`}
                            width={256}
                            height={256}
                          />
                        ) : null}
                        <div>
                          <small>
                            STACK {index + 1} ·{" "}
                            {tile.faceUp ? "正面" : "背面"}
                          </small>
                          <strong>{tile.displayName}</strong>
                          <span>
                            {tile.category} · {tile.id}
                          </span>
                        </div>
                      </article>
                    ),
                  )}
                </div>
                {result.flashlightResult.enemyDetected ? (
                  <p className="flashlight-danger-note">
                    发现敌人不会死亡、不会生成 Hakobito；本次物品主行动立即结束，
                    仍可在规则允许时执行免费行动。
                  </p>
                ) : null}
              </div>
            ) : null}
            {result.crowbarResult ? (
              <div className="crowbar-result">
                <span>已移除 Door Barrier</span>
                <strong>
                  {
                    snapshot.board?.rooms.find(
                      (room) =>
                        room.roomId ===
                        result.crowbarResult?.removedBarrier.fromRoomId,
                    )?.name
                  }{" "}
                  ↔{" "}
                  {
                    snapshot.board?.rooms.find(
                      (room) =>
                        room.roomId ===
                        result.crowbarResult?.removedBarrier.toRoomId,
                    )?.name
                  }
                </strong>
              </div>
            ) : null}
            {result.answer &&
            !result.cameraResult &&
            !result.flashlightResult &&
            !result.crowbarResult ? (
              <strong className="visitor-item-answer">
                {answerLabel(result.answer)}
              </strong>
            ) : null}
          </div>
          {result.viewedPower ? (
            <button
              type="button"
              className="visitor-item-viewed-power"
              onClick={() => setZoomedPower(result.viewedPower)}
            >
              <OptimizedImage
                src={visiblePowerCardAsset(result.viewedPower.id)}
                thumbnailSrc={visiblePowerCardThumbnailAsset(
                  result.viewedPower.id,
                )}
                alt={`${result.viewedPower.officialName} 正面`}
                width={320}
                height={480}
              />
              <span>
                <small>Smartphone 查看结果</small>
                <strong>{result.viewedPower.officialName}</strong>
                <em>点击放大查看</em>
              </span>
            </button>
          ) : null}
        </div>
      ) : null}

      {publicV10Result ? <V10PublicResult result={publicV10Result} /> : null}

      {suitcaseState ? <SuitcasePublicState state={suitcaseState} /> : null}

      {inspection ? <V10InspectionPanel inspection={inspection} /> : null}

      {inspectedCard ? (
        <CardInspectDialog
          content={visitorItemInspectContent(inspectedCard.card)}
          imageUrl={visitorItemInspectAsset(
            inspectedCard.card.id,
            infraredGogglesFaceUp,
          )}
          status={
            inspectedOption?.canUse ? "可立即使用" : "不可使用"
          }
          action={{
            label: "选择使用",
            canUse: Boolean(inspectedOption?.canUse),
            reason:
              inspectedOption?.reason ??
              (inspectedCard.card.id === "V08"
                ? "Walkie Talkie 通过免费行动 Check In 使用。"
                : inspectedCard.card.id === "V13"
                  ? snapshot.infraredGoggles?.message ??
                    "Infrared Goggles 在 Peek 声明前选择使用。"
                  : "此卡当前不在可使用状态。"),
            onSelect: () =>
              selectCard(
                inspectedCard.card.id as VisitorItemActionCardId,
              ),
          }}
          busy={busy}
          onClose={() => setInspectedCard(null)}
          returnFocus={inspectedCard.returnFocus}
        />
      ) : null}

      {zoomedPower ? (
        <CardInspectDialog
          content={powerInspectContent(zoomedPower)}
          imageUrl={visiblePowerCardAsset(zoomedPower.id)}
          status={`Smartphone 私密查看 · ${zoomedPower.unlocked ? "已解锁" : "未解锁"}`}
          onClose={() => setZoomedPower(null)}
          returnFocus={null}
        />
      ) : null}
    </section>
  );
}

function VisitorItemCardArtwork({
  card,
  src,
  name,
}: {
  card: VisitorItemCardSnapshot;
  src: string | undefined;
  name: string;
}) {
  const [imageFailed, setImageFailed] = useState(false);

  useEffect(() => {
    setImageFailed(false);
  }, [src]);

  if (src && !imageFailed) {
    return (
      <OptimizedImage
        src={src}
        thumbnailSrc={
          src === visitorItemCardBackAsset()
            ? visitorItemCardBackThumbnailAsset()
            : visitorItemCardThumbnailAsset(card.id)
        }
        alt={name}
        width={320}
        height={480}
        onError={() => setImageFailed(true)}
      />
    );
  }

  return (
    <div
      className="visitor-item-card-placeholder"
      role="img"
      aria-label={`${name} 卡图暂时无法显示`}
    >
      <span>{card.id}</span>
      <strong>
        {card.houseRule ? "PRIVATE HOUSE RULE" : "VISITOR ITEM"}
      </strong>
      <em>卡图暂时无法显示</em>
    </div>
  );
}

function VisitorItemQuestionPanel({
  question,
  busy,
  onAnswer,
}: {
  question: NonNullable<RoomSnapshot["visitorItemQuestion"]>;
  busy: boolean;
  onAnswer: (answer: VisitorItemAnswer) => void;
}) {
  return (
    <section className="visitor-item-question">
      <div>
        <p className="eyebrow">HAKO ONNA ONLY · PRIVATE ANSWER</p>
        <h3>{question.cardName}</h3>
        <p className="visitor-item-question-text">
          “{question.question}”
        </p>
        <small>
          {question.p09Active
            ? "False Answers 正在 Set Power 槽中：你可以说真话或选择相反答案。该状态只在此界面显示。"
            : "当前只能提交服务器给出的真实答案；False Answers 未生效。"}
        </small>
      </div>
      <div className="visitor-item-answer-grid">
        {question.options.map((answer) => (
          <button
            key={answerLabel(answer)}
            type="button"
            disabled={busy}
            onClick={() => onAnswer(answer)}
          >
            <strong>{answerButtonLabel(answer)}</strong>
            <span>
              {answersEqual(answer, question.trueAnswer)
                ? "真实答案"
                : question.p09Active
                  ? "False Answers 谎言"
                  : "不可提交"}
            </span>
          </button>
        ))}
      </div>
      <p className="visitor-item-question-truth">
        服务器真实答案：<strong>{answerLabel(question.trueAnswer)}</strong>
        {question.p09Active ? " · 可选择说真话或撒谎" : " · 当前唯一合法选项"}
      </p>
    </section>
  );
}

function buildRequest(args: {
  selectedCardId: VisitorItemActionCardId | null;
  smartphoneSource:
    | "set-left"
    | "set-right"
    | `hand-${number}`
    | null;
  ouijaRoomId: string | null;
  cameraRoomId: string | null;
  flashlightShadowId: string | null;
  v10RoomId: string | null;
}): VisitorItemUseRequest | null {
  if (args.selectedCardId === "V01") {
    if (args.smartphoneSource === "set-left") {
      return { kind: "smartphone-set-power", slot: "left" };
    }
    if (args.smartphoneSource === "set-right") {
      return { kind: "smartphone-set-power", slot: "right" };
    }
    if (args.smartphoneSource?.startsWith("hand-")) {
      return {
        kind: "smartphone-hand",
        position: Number(args.smartphoneSource.slice(5)),
      };
    }
    return null;
  }
  if (args.selectedCardId === "V02") {
    return { kind: "dowsing-rod" };
  }
  if (args.selectedCardId === "V03" && args.ouijaRoomId) {
    return { kind: "ouija-board", roomId: args.ouijaRoomId };
  }
  if (args.selectedCardId === "V04" && args.cameraRoomId) {
    return { kind: "camera", roomId: args.cameraRoomId };
  }
  if (args.selectedCardId === "V05" && args.flashlightShadowId) {
    return {
      kind: "flashlight",
      shadowId: args.flashlightShadowId,
    };
  }
  if (args.selectedCardId === "V06") {
    return { kind: "crowbar" };
  }
  if (args.selectedCardId === "V07") {
    return { kind: "letter-from-black-dream" };
  }
  if (args.selectedCardId === "V10" && args.v10RoomId) {
    return { kind: "ventriloquist-doll", roomId: args.v10RoomId };
  }
  if (args.selectedCardId === "V11") {
    return { kind: "suitcase" };
  }
  return null;
}

function SuitcasePublicState({
  state,
}: {
  state: NonNullable<RoomSnapshot["suitcaseState"]>;
}) {
  return (
    <section
      className="visitor-item-result suitcase-public-state"
      aria-live="polite"
    >
      <OptimizedImage
        src={visitorItemCardAsset("V11")}
        thumbnailSrc={visitorItemCardThumbnailAsset("V11")}
        alt="Suitcase 正面"
        width={320}
        height={480}
      />
      <div>
        <p className="eyebrow">SUITCASE · PUBLIC ROOM STATE</p>
        <h3>{state.roomName}</h3>
        <p>
          {state.sourcePlayerName} 在该房间使用了 Suitcase。卡片留在房间下方，
          房间内新增一个面朝下 Empty 的额外 Shadow。
        </p>
        <strong>额外 Shadow · {state.shadowId}</strong>
      </div>
    </section>
  );
}

function V10PublicResult({
  result,
}: {
  result: NonNullable<RoomSnapshot["lastV10Result"]>;
}) {
  return (
    <section className="visitor-item-result v10-public-result" aria-live="polite">
      <div>
        <p className="eyebrow">VENTRILOQUIST DOLL · PUBLIC RESULT</p>
        <h3>{result.roomName}</h3>
        {result.maryAnnouncement ? (
          <strong className="v10-mary-announcement">
            {result.maryAnnouncement}
          </strong>
        ) : null}
        {result.revealedDiaryNumbers.length > 0 ? (
          <div className="v10-diary-result">
            <span>已揭示 Diary</span>
            <strong>
              {result.revealedDiaryNumbers
                .map((number) => `Page ${number}`)
                .join(" · ")}
            </strong>
          </div>
        ) : null}
        {result.replacementRecords.length > 0 ? (
          <div className="v10-diary-result">
            <span>Diary 补位</span>
            <strong>
              已处理 {result.replacementRecords.length} /{" "}
              {result.revealedDiaryTileIds.length}
            </strong>
          </div>
        ) : null}
        <p>{result.message}</p>
      </div>
    </section>
  );
}

function V10InspectionPanel({
  inspection,
}: {
  inspection: NonNullable<RoomSnapshot["v10Inspection"]>;
}) {
  return (
    <section className="v10-inspection">
      <div className="v10-inspection-heading">
        <div>
          <p className="eyebrow">HAKO ONNA ONLY · V10 PRIVATE INSPECTION</p>
          <h3>{inspection.roomName} 全部板块</h3>
          <p>
            以下内容只发送给箱女。普通访客不会收到 Shadow、板块或其他检查详情。
          </p>
        </div>
        {inspection.maryAnnouncement ? (
          <strong className="v10-mary-announcement">
            {inspection.maryAnnouncement}
          </strong>
        ) : null}
      </div>
      <div className="v10-shadow-grid">
        {inspection.shadows.map((shadow, shadowIndex) => (
          <article key={shadow.shadowId} className="v10-shadow-card">
            <header>
              <span>Shadow {shadowIndex + 1}</span>
              <strong>{shadow.label ?? "未确认位置名称"}</strong>
            </header>
            {shadow.tiles.length === 0 ? (
              <p className="v10-empty-shadow">空 Shadow</p>
            ) : (
              <div className="v10-stack">
                {shadow.tiles.map((tile, tileIndex) => {
                  const image = storyTileFrontAsset(tile.id);
                  const special =
                    tile.id === "ST-ITEM-05" || tile.category === "diary";
                  return (
                    <div
                      key={tile.id}
                      className={`v10-inspected-tile${
                        special ? " special" : ""
                      }`}
                    >
                      {image ? (
                        <OptimizedImage
                          src={image}
                          thumbnailSrc={storyTileThumbnailAsset(tile.id)}
                          alt={`${tile.displayName} 正面`}
                          width={256}
                          height={256}
                        />
                      ) : null}
                      <div>
                        <small>
                          STACK {tileIndex + 1} · {tile.category}
                        </small>
                        <strong>{tile.displayName}</strong>
                        <span>{tile.id} · {tile.faceUp ? "正面" : "背面"}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </article>
        ))}
      </div>
      <div
        className={`v10-diary-result${
          inspection.diaryTiles.length === 0 ? " empty" : ""
        }`}
      >
        <span>本次公开揭示</span>
        <strong>
          {inspection.diaryTiles.length > 0
            ? inspection.diaryTiles
                .map((tile) => tile.displayName)
                .join(" · ")
            : "没有 Diary tile"}
        </strong>
      </div>
    </section>
  );
}

function answerLabel(answer: VisitorItemAnswer): string {
  if (answer.kind === "yes-no") {
    return answer.value ? "Yes" : "No";
  }
  return answer.floor === "basement"
    ? "Basement"
    : answer.floor === "first"
      ? "1st floor"
      : "2nd floor";
}

function answerButtonLabel(answer: VisitorItemAnswer): string {
  return answer.kind === "floor" ? answerLabel(answer) : answerLabel(answer);
}

function answersEqual(
  left: VisitorItemAnswer,
  right: VisitorItemAnswer,
): boolean {
  return left.kind === right.kind
    ? left.kind === "floor"
      ? right.kind === "floor" && left.floor === right.floor
      : right.kind === "yes-no" && left.value === right.value
    : false;
}

function newActionId(): string {
  return globalThis.crypto?.randomUUID?.() ?? `item-${Date.now()}-${Math.random()}`;
}
