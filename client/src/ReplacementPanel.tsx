import { useState } from "react";

import type {
  PendingReplacementStatusView,
  PendingReplacementView,
  StoryTileCategory,
} from "@hako/shared";

import { OptimizedImage } from "./OptimizedImage.tsx";
import {
  storyTileFrontAsset,
  storyTileThumbnailAsset,
} from "./storyTileAssets.ts";
import { UiIcon } from "./UiIcon.tsx";

type DraftChoice =
  | { kind: "empty" }
  | { kind: "own-tile"; tileId: string }
  | { kind: "none" }
  | null;

export function ReplacementPanel({
  pending,
  busy,
  onChoose,
}: {
  pending: PendingReplacementView;
  busy: boolean;
  onChoose: (
    choice:
      | { kind: "empty" }
      | { kind: "own-tile"; tileId: string }
      | { kind: "none" },
  ) => void;
}) {
  const [draft, setDraft] = useState<DraftChoice>(null);
  const [choosingOwnTile, setChoosingOwnTile] = useState(false);
  const selectedTile =
    draft?.kind === "own-tile"
      ? pending.ownTileCandidates.find(
          (tile) => tile.id === draft.tileId,
        ) ?? null
      : null;

  return (
    <section className="replacement-panel" aria-live="polite">
      <div className="replacement-heading">
        <div>
          <p className="eyebrow">
            <UiIcon id="step-replacement" size={28} />
            REPLACEMENT · 补位 {pending.currentStep} / {pending.totalSteps}
          </p>
          <h3>{pending.roomName} · {pending.playerName}</h3>
          <p>
            被移除的公开类别：
            <strong>{storyCategoryLabel(pending.removedTileCategory)}</strong>
          </p>
        </div>
        <span
          className={
            pending.playerConnected
              ? "replacement-presence"
              : "replacement-presence offline"
          }
        >
          <UiIcon
            id={
              pending.playerConnected
                ? "status-waiting-for-player"
                : "status-disconnected-waiting"
            }
            size={18}
          />
          {pending.playerConnected ? "在线" : "等待重连"}
        </span>
      </div>

      <p className="replacement-message">{pending.message}</p>

      {!pending.playerConnected ? (
        <div className="replacement-waiting">
          补位保持等待。其他玩家不能代替你选择。
        </div>
      ) : (
        <>
          <div className="replacement-choice-grid">
            <button
              type="button"
              className={draft?.kind === "empty" ? "selected" : ""}
              disabled={busy || !pending.canChooseEmpty}
              onClick={() => {
                setChoosingOwnTile(false);
                setDraft({ kind: "empty" });
              }}
            >
              <span className="replacement-choice-icon">
                <UiIcon id="choice-empty-tile" size={40} />
                <small>01</small>
              </span>
              <strong>使用 Empty 补位</strong>
              <small>
                {pending.emptyAvailable
                  ? "服务器会从真实补给中消耗一张 Empty。"
                  : "Empty 补给已耗尽，不能选择。"}
              </small>
            </button>
            <button
              type="button"
              className={draft?.kind === "own-tile" ? "selected" : ""}
              disabled={busy || !pending.canChooseOwnTile}
              onClick={() => {
                setChoosingOwnTile(true);
                setDraft(null);
              }}
            >
              <span className="replacement-choice-icon">
                <UiIcon id="choice-own-story-tile" size={40} />
                <small>02</small>
              </span>
              <strong>使用我的板块补位</strong>
              <small>
                {pending.ownTileCandidates.length > 0
                  ? "仅列出你持有且当前允许放弃的合法 Story tile。"
                  : "当前没有可放弃的合法自有板块。"}
              </small>
            </button>
            <button
              type="button"
              className={draft?.kind === "none" ? "selected" : ""}
              disabled={busy}
              onClick={() => {
                setChoosingOwnTile(false);
                setDraft({ kind: "none" });
              }}
            >
              <span className="replacement-choice-icon">
                <UiIcon id="choice-skip-replacement" size={40} />
                <small>03</small>
              </span>
              <strong>不补位</strong>
              <small>原位置保持空缺，并作为本次明确选择记录。</small>
            </button>
          </div>

          {choosingOwnTile ? (
            <div className="replacement-own-list">
              <div className="replacement-subheading">
                <strong>选择一张自己的 Story tile</strong>
                <small>
                  同一次 Peek 刚拿走的板块不会出现在这里。
                </small>
              </div>
              {pending.ownTileCandidates.length === 0 ? (
                <p className="replacement-empty">没有可用的自有板块。</p>
              ) : (
                <div className="replacement-own-grid">
                  {pending.ownTileCandidates.map((tile) => {
                    const image = storyTileFrontAsset(tile.id);
                    return (
                      <button
                        type="button"
                        key={tile.id}
                        className={
                          draft?.kind === "own-tile" &&
                          draft.tileId === tile.id
                            ? "selected"
                            : ""
                        }
                        disabled={busy}
                        onClick={() =>
                          setDraft({
                            kind: "own-tile",
                            tileId: tile.id,
                          })
                        }
                      >
                        {image ? (
                          <OptimizedImage
                            src={image}
                            thumbnailSrc={storyTileThumbnailAsset(tile.id)}
                            alt=""
                            width={256}
                            height={256}
                          />
                        ) : (
                          <span className="replacement-tile-placeholder">
                            ?
                          </span>
                        )}
                        <span>
                          <strong>{tile.displayName}</strong>
                          <small>
                            {storyCategoryLabel(tile.category)}
                          </small>
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          ) : null}

          <div className="replacement-confirm">
            <div>
              <span>最终确认</span>
              <strong>{draftLabel(draft, selectedTile?.displayName)}</strong>
            </div>
            <button
              type="button"
              className="primary-button compact"
              disabled={
                busy ||
                !draft ||
                (draft.kind === "empty" && !pending.emptyAvailable)
              }
              onClick={() => draft && onChoose(draft)}
            >
              确认本次补位
            </button>
          </div>
        </>
      )}
    </section>
  );
}

export function ReplacementStatusPanel({
  status,
}: {
  status: PendingReplacementStatusView;
}) {
  return (
    <section
      className={
        status.waitingPlayerConnected
          ? "replacement-status-panel"
          : "replacement-status-panel offline"
      }
      aria-live="polite"
    >
      <p className="eyebrow">
        <UiIcon
          id={
            status.waitingPlayerConnected
              ? "step-replacement"
              : "status-disconnected-waiting"
          }
          size={26}
        />
        WAITING · 补位 {status.currentStep} / {status.totalSteps}
      </p>
      <strong>{status.message}</strong>
      <p>
        {status.waitingPlayerConnected
          ? "其他游戏动作保持阻塞，等待该访客完成当前补位。"
          : "该访客掉线。服务器不会自动代替其选择。"}
      </p>
    </section>
  );
}

function draftLabel(
  draft: DraftChoice,
  selectedTileName?: string,
): string {
  if (!draft) {
    return "请选择一种处理方式";
  }
  if (draft.kind === "empty") {
    return "消耗一张真实 Empty，面朝下补位";
  }
  if (draft.kind === "own-tile") {
    return selectedTileName
      ? `使用「${selectedTileName}」面朝下补位`
      : "选择一张自有板块";
  }
  return "确认不补位，原位置保持空缺";
}

function storyCategoryLabel(category: StoryTileCategory): string {
  switch (category) {
    case "diary":
      return "Diary";
    case "empty":
      return "Empty";
    case "combination":
      return "Combination";
    case "hakobito":
      return "Hakobito";
    case "item":
      return "Item";
    case "weakness":
      return "Weakness";
    case "hako-onna":
      return "Hako Onna";
  }
}
