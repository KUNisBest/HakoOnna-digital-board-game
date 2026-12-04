import {
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";

import type {
  GameActionPayload,
  HakoDiaryArchiveEntryView,
  PowerCardSnapshot,
  RoomSnapshot,
  StoryTileSnapshot,
} from "@hako/shared";

import { LazyCardInspectDialog as CardInspectDialog } from "./LazyCardInspectDialog.tsx";
import {
  powerInspectContent,
  storyTileInspectContent,
  visitorItemInspectContent,
  type CardInspectContent,
} from "./cardInspectCopy.ts";
import { FreeActionsPanel } from "./FreeActionsPanel.tsx";
import {
  diaryPowerStateLabel,
  powerSidebarStatus,
  sidebarSectionOrder,
} from "./gameSidebarModel.ts";
import {
  storyTileBackAsset,
  storyTileFrontAsset,
  storyTileLargeThumbnailAsset,
  storyTileThumbnailAsset,
} from "./storyTileAssets.ts";
import { OptimizedImage } from "./OptimizedImage.tsx";
import { VisitorItemsPanel } from "./VisitorItemsPanel.tsx";
import {
  visiblePowerCardAsset,
  visiblePowerCardThumbnailAsset,
  visitorItemCardAsset,
  visitorItemCardBackAsset,
  visitorItemCardBackThumbnailAsset,
  visitorItemCardThumbnailAsset,
} from "./visitorItemAssets.ts";

interface InspectTarget {
  content: CardInspectContent;
  imageUrl: string | undefined;
  status: string;
  action?: {
    label: string;
    canUse: boolean;
    reason: string;
    onSelect: () => void;
  };
  returnFocus: HTMLButtonElement;
}

export function GameSidebar({
  snapshot,
  busy,
  open,
  onClose,
  onAction,
  onUseDangerousItem,
  canUseDangerousItem,
}: {
  snapshot: RoomSnapshot;
  busy: boolean;
  open: boolean;
  onClose: () => void;
  onAction: (action: GameActionPayload) => void;
  onUseDangerousItem: (tileId: StoryTileSnapshot["id"]) => void;
  canUseDangerousItem: boolean;
}) {
  const headingId = useId();
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const [inspectTarget, setInspectTarget] = useState<InspectTarget | null>(
    null,
  );
  const isHako = snapshot.you.role === "hako-onna";
  const sectionOrder = sidebarSectionOrder(snapshot.you.role);
  const currentRoomId =
    snapshot.hakoPrivateInfo?.currentRoomId ??
    snapshot.board?.currentRoomId ??
    null;
  const currentRoomName =
    snapshot.board?.rooms.find((room) => room.roomId === currentRoomId)?.name ??
    "当前房间未公开";

  useEffect(() => {
    if (!open) {
      return;
    }
    closeButtonRef.current?.focus();
    const handleEscape = (event: globalThis.KeyboardEvent) => {
      if (
        event.key === "Escape" &&
        !document.querySelector('[data-testid="card-inspect-backdrop"]')
      ) {
        onCloseRef.current();
      }
    };
    document.addEventListener("keydown", handleEscape);
    return () => document.removeEventListener("keydown", handleEscape);
  }, [open]);

  const trapDrawerFocus = (event: KeyboardEvent<HTMLElement>) => {
    if (
      event.key !== "Tab" ||
      !open ||
      !window.matchMedia("(max-width: 760px)").matches
    ) {
      return;
    }
    const focusable = Array.from(
      event.currentTarget.querySelectorAll<HTMLElement>(
        'button:not(:disabled), [href], input:not(:disabled), [tabindex]:not([tabindex="-1"])',
      ),
    );
    const first = focusable[0];
    const last = focusable.at(-1);
    if (!first || !last) {
      return;
    }
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  const inspectVisitorCard = (
    card: RoomSnapshot["yourVisitorItemCards"][number],
    returnFocus: HTMLButtonElement,
  ) => {
    const option = snapshot.visitorItemAction?.cards.find(
      (candidate) => candidate.cardId === card.id,
    );
    setInspectTarget({
      content: visitorItemInspectContent(card),
      imageUrl: visitorItemCardAsset(card.id),
      status: option?.canUse ? "可立即使用" : "不可使用",
      returnFocus,
    });
  };

  const inspectPublicVisitorCard = (
    card: RoomSnapshot["visitorItemTable"][number]["card"],
    status: string,
    faceUp: boolean,
    returnFocus: HTMLButtonElement,
  ) => {
    setInspectTarget({
      content: visitorItemInspectContent(card),
      imageUrl: faceUp
        ? visitorItemCardAsset(card.id)
        : visitorItemCardBackAsset(),
      status,
      returnFocus,
    });
  };

  const inspectStoryTile = (
    tile: StoryTileSnapshot,
    options: {
      faceUp?: boolean;
      status?: string;
      canUse?: boolean;
      useDangerous?: boolean;
    },
    returnFocus: HTMLButtonElement,
  ) => {
    const faceUp = options.faceUp ?? true;
    setInspectTarget({
      content: storyTileInspectContent(tile, { faceUp }),
      imageUrl: faceUp
        ? storyTileFrontAsset(tile.id)
        : storyTileBackAsset(),
      status: options.status ?? (faceUp ? "正面 · 可查看" : "背面"),
      ...(options.canUse && options.useDangerous
        ? {
            action: {
              label: "加入物品使用",
              canUse: true,
              reason:
                "检视不会自动使用。确认后仍需选择目标并提交原来的服务器 actionId。",
              onSelect: () => {
                onUseDangerousItem(tile.id);
                setInspectTarget(null);
              },
            },
          }
        : {}),
      returnFocus,
    });
  };

  const inspectPower = (
    card: PowerCardSnapshot,
    status: string,
    returnFocus: HTMLButtonElement,
  ) => {
    setInspectTarget({
      content: powerInspectContent(card),
      imageUrl: visiblePowerCardAsset(card.id),
      status,
      returnFocus,
    });
  };

  const inspectDiaryPower = (
    entry: HakoDiaryArchiveEntryView,
    returnFocus: HTMLButtonElement,
  ) => {
    const location = diaryPowerStateLabel(entry.powerState);
    setInspectTarget({
      content: powerInspectContent(entry.power, {
        diaryId: entry.diaryId,
        diaryUnlocked: entry.unlocked,
      }),
      imageUrl: visiblePowerCardAsset(entry.power.id),
      status: `${entry.unlocked ? "Diary 已解锁" : "Diary 未解锁"} · ${location}${
        entry.activationBlockedByUnlockedCount
          ? ` · 暂不可激活（需 ${entry.power.requiredUnlockedPowers} 个已解锁 Power）`
          : ""
      }`,
      returnFocus,
    });
  };

  return (
    <aside
      id="game-sidebar"
      className={`game-sidebar${open ? " open" : ""}`}
      aria-labelledby={headingId}
      onKeyDown={trapDrawerFocus}
    >
      <header className="game-sidebar-header">
        <div>
          <p className="eyebrow">FIELD LEDGER · {snapshot.roomCode}</p>
          <h2 id={headingId}>物品与能力</h2>
        </div>
        <button
          ref={closeButtonRef}
          type="button"
          className="game-sidebar-close"
          aria-label="关闭物品与能力侧栏"
          onClick={onClose}
        >
          关闭
        </button>
      </header>

      {isHako ? (
        <>
          <section
            className="sidebar-section sidebar-identity"
            aria-labelledby={`${headingId}-weakness`}
          >
            <p className="sidebar-section-index" aria-hidden="true">01</p>
            <h3 id={`${headingId}-weakness`}>真实弱点</h3>
            {snapshot.hakoPrivateInfo ? (
              <StoryTileButton
                tile={snapshot.hakoPrivateInfo.weaknessTile}
                status="仅箱女可见 · 真实弱点"
                label={`查看真实弱点 ${snapshot.hakoPrivateInfo.weaknessTile.displayName}`}
                onInspect={inspectStoryTile}
              />
            ) : (
              <p className="sidebar-empty">当前没有可显示的服务器弱点信息。</p>
            )}
          </section>

          <PowerSlotSection
            side="left"
            sectionIndex="02"
            card={snapshot.hakoOnnaState?.power.setPowers.left ?? null}
            onInspect={inspectPower}
          />
          <PowerSlotSection
            side="right"
            sectionIndex="03"
            card={snapshot.hakoOnnaState?.power.setPowers.right ?? null}
            onInspect={inspectPower}
          />

          <section
            className="sidebar-section"
            aria-labelledby={`${headingId}-hako-hand`}
          >
            <p className="sidebar-section-index" aria-hidden="true">04</p>
            <h3 id={`${headingId}-hako-hand`}>手牌中的 Power</h3>
            {snapshot.hakoOnnaState?.power.hand.length ? (
              <div className="sidebar-card-list">
                {snapshot.hakoOnnaState.power.hand.map((card) => (
                  <PowerCardButton
                    key={card.id}
                    card={card}
                    status={powerSidebarStatus(card, "hand", {
                      ...(snapshot.p10State?.usedThisGame === true
                        ? { usedThisGame: true }
                        : {}),
                    })}
                    onInspect={inspectPower}
                  />
                ))}
              </div>
            ) : (
              <p className="sidebar-empty">
                {snapshot.you.canAct
                  ? "手牌为空。"
                  : "Power 手牌只在箱女回合向箱女显示。"}
              </p>
            )}
          </section>

          {snapshot.hakoPrivateInfo ? (
            <DiaryArchiveSection
              archive={snapshot.hakoPrivateInfo.diaryArchive}
              sectionIndex="05"
              onInspect={inspectDiaryPower}
            />
          ) : null}

          {snapshot.hakoPrivateInfo ? (
            <HakoSecretLocationSection
              privateInfo={snapshot.hakoPrivateInfo}
              sectionIndex="06"
              onInspect={inspectStoryTile}
            />
          ) : null}
        </>
      ) : (
        <>
          <section
            className="sidebar-section sidebar-identity"
            aria-labelledby={`${headingId}-identity`}
          >
            <p className="sidebar-section-index" aria-hidden="true">01</p>
            <h3 id={`${headingId}-identity`}>身份与当前房间</h3>
            <dl className="sidebar-identity-grid">
              <div>
                <dt>身份</dt>
                <dd>{roleName(snapshot.you.role)}</dd>
              </div>
              <div>
                <dt>当前房间</dt>
                <dd>{currentRoomName}</dd>
              </div>
            </dl>
          </section>

          <section
            className="sidebar-section"
            aria-labelledby={`${headingId}-visitor-items`}
          >
            <p className="sidebar-section-index" aria-hidden="true">02</p>
            <h3 id={`${headingId}-visitor-items`}>
              自己持有的 Visitor Item
            </h3>
            {snapshot.yourVisitorItemCards.length > 0 ? (
              <div className="sidebar-card-list">
                {snapshot.yourVisitorItemCards.map((card) => {
                  const availability = snapshot.visitorItemAction?.cards.find(
                    (candidate) => candidate.cardId === card.id,
                  );
                  return (
                    <button
                      key={card.id}
                      type="button"
                      className="sidebar-card-button"
                      aria-haspopup="dialog"
                      aria-label={`查看 Visitor Item ${visitorItemName(card)}`}
                      onClick={(event) =>
                        inspectVisitorCard(card, event.currentTarget)
                      }
                    >
                      <OptimizedImage
                        src={
                          card.id === "V13" &&
                          snapshot.infraredGoggles?.status === "facedown"
                            ? visitorItemCardBackAsset()
                            : visitorItemCardAsset(card.id)
                        }
                        thumbnailSrc={
                          card.id === "V13" &&
                          snapshot.infraredGoggles?.status === "facedown"
                            ? visitorItemCardBackThumbnailAsset()
                            : visitorItemCardThumbnailAsset(card.id)
                        }
                        alt=""
                        loading="lazy"
                        width={320}
                        height={480}
                      />
                      <span>
                        <small>{card.id} · VISITOR ITEM</small>
                        <strong>{visitorItemName(card)}</strong>
                        <em>
                          {availability?.canUse ? "可用" : "不可用"} · 点击查看
                        </em>
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <p className="sidebar-empty">当前没有 Visitor Item。</p>
            )}
          </section>

          <section
            className="sidebar-section"
            aria-labelledby={`${headingId}-story-tiles`}
          >
            <p className="sidebar-section-index" aria-hidden="true">03</p>
            <h3 id={`${headingId}-story-tiles`}>自己携带的故事板块</h3>
            {snapshot.yourTiles.length > 0 ? (
              <div className="sidebar-story-list">
                {snapshot.yourTiles.map((tile) => (
                  <StoryTileButton
                    key={tile.id}
                    tile={tile}
                    status={storyTileStatus(tile, snapshot)}
                    label={`查看自己携带的故事板块 ${tile.displayName}`}
                    canUse={
                      canUseDangerousItem && isDangerousStoryTile(tile)
                    }
                    useDangerous={isDangerousStoryTile(tile)}
                    onInspect={inspectStoryTile}
                  />
                ))}
              </div>
            ) : (
              <p className="sidebar-empty">当前没有携带故事板块。</p>
            )}
          </section>

          <section
            className="sidebar-section sidebar-actions"
            aria-labelledby={`${headingId}-actions`}
          >
            <p className="sidebar-section-index" aria-hidden="true">04</p>
            <h3 id={`${headingId}-actions`}>
              当前可执行的物品与故事板块动作
            </h3>
            <VisitorItemsPanel
              snapshot={snapshot}
              busy={busy}
              onAction={onAction}
            />
            <FreeActionsPanel
              snapshot={snapshot}
              busy={busy}
              onAction={onAction}
            />
          </section>
        </>
      )}

      <PublicVisitorItemsSection
        entries={snapshot.visitorItemTable}
        sectionIndex={isHako ? "07" : "05"}
        onInspect={inspectPublicVisitorCard}
      />

      <p className="sidebar-privacy-note">
        公开区只显示服务器原有 Visitor Item 公开范围；其他玩家的私有故事板块、
        箱女手牌与 Set Power ID 不会因此公开。
      </p>

      {inspectTarget ? (
        <CardInspectDialog
          content={inspectTarget.content}
          imageUrl={inspectTarget.imageUrl}
          status={inspectTarget.status}
          {...(inspectTarget.action
            ? { action: inspectTarget.action }
            : {})}
          busy={busy}
          onClose={() => setInspectTarget(null)}
          returnFocus={inspectTarget.returnFocus}
        />
      ) : null}
    </aside>
  );
}

function DiaryArchiveSection({
  archive,
  sectionIndex,
  onInspect,
}: {
  archive: NonNullable<RoomSnapshot["hakoPrivateInfo"]>["diaryArchive"];
  sectionIndex: string;
  onInspect: (
    entry: HakoDiaryArchiveEntryView,
    returnFocus: HTMLButtonElement,
  ) => void;
}) {
  const headingId = useId();
  return (
    <section
      className="sidebar-section diary-archive-section"
      aria-labelledby={headingId}
      data-testid="hako-diary-archive"
    >
      <p className="sidebar-section-index" aria-hidden="true">
        {sectionIndex}
      </p>
      <div className="diary-archive-heading">
        <h3 id={headingId}>Diary 解锁档案</h3>
        <strong>
          已解锁 {archive.unlockedCount} / {archive.totalCount}
        </strong>
      </div>
      <p className="diary-archive-note">
        D01–D10 与 P01–P10 固定对应；此处不显示牌堆顺序或其他隐藏卡。
      </p>
      <div className="diary-archive-list">
        {archive.entries.map((entry) => {
          const content = powerInspectContent(entry.power, {
            diaryId: entry.diaryId,
            diaryUnlocked: entry.unlocked,
          });
          const location = diaryPowerStateLabel(entry.powerState);
          return (
            <button
              key={entry.diaryId}
              type="button"
              className={`diary-archive-entry ${
                entry.unlocked ? "unlocked" : "locked"
              }`}
              aria-haspopup="dialog"
              aria-label={`查看 ${entry.diaryId} / ${entry.power.id} ${entry.power.officialName}，${
                entry.unlocked ? "Diary 已解锁" : "Diary 未解锁"
              }，${location}`}
              onClick={(event) =>
                onInspect(entry, event.currentTarget)
              }
            >
              <span className="diary-archive-number">
                <small>{entry.unlocked ? "UNLOCKED" : "LOCKED"}</small>
                <strong>{entry.diaryId}</strong>
                <em>{entry.power.id}</em>
              </span>
              <span className="diary-archive-copy">
                <small>
                  {location}
                  {entry.activationBlockedByUnlockedCount
                    ? ` · 需 ${entry.power.requiredUnlockedPowers} 个已解锁`
                    : ""}
                </small>
                <strong>{entry.power.officialName}</strong>
                <span>
                  {content.titleZh} · {content.ruleZh}
                </span>
              </span>
              <span
                className="diary-archive-status"
                aria-hidden="true"
              >
                {entry.unlocked ? "已解锁" : "锁定"}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

function HakoSecretLocationSection({
  privateInfo,
  sectionIndex,
  onInspect,
}: {
  privateInfo: NonNullable<RoomSnapshot["hakoPrivateInfo"]>;
  sectionIndex: string;
  onInspect: (
    tile: StoryTileSnapshot,
    options: {
      faceUp?: boolean;
      status?: string;
      canUse?: boolean;
      useDangerous?: boolean;
    },
    returnFocus: HTMLButtonElement,
  ) => void;
}) {
  const headingId = useId();
  const status = `秘密位置 · 仅你可见 · ${privateInfo.currentRoomName} · ${privateInfo.currentShadowLabel}`;
  return (
    <section
      className="sidebar-section hako-secret-location-section"
      aria-labelledby={headingId}
      data-testid="hako-private-location"
    >
      <p className="sidebar-section-index" aria-hidden="true">
        {sectionIndex}
      </p>
      <h3 id={headingId}>我的秘密位置</h3>
      <button
        type="button"
        className="hako-secret-location-card"
        aria-haspopup="dialog"
        aria-label={`查看箱女当前秘密位置：${privateInfo.currentRoomName}，${privateInfo.currentShadowLabel}`}
        onClick={(event) =>
          onInspect(
            privateInfo.hakoTile,
            { faceUp: true, status },
            event.currentTarget,
          )
        }
      >
        <OptimizedImage
          src={storyTileFrontAsset("ST-HAKO-01")}
          thumbnailSrc={storyTileLargeThumbnailAsset("ST-HAKO-01")}
          alt="箱女 ST-HAKO-01 当前秘密位置"
          loading="lazy"
          width={512}
          height={512}
        />
        <span className="hako-secret-location-copy">
          <small>ST-HAKO-01 · HAKO ONNA</small>
          <strong>{privateInfo.currentRoomName}</strong>
          <span>
            位置 {privateInfo.currentShadowPosition} ·{" "}
            {privateInfo.currentShadowLabel}
          </span>
          <em>秘密位置 · 仅你可见</em>
        </span>
      </button>
    </section>
  );
}

function PowerSlotSection({
  side,
  sectionIndex,
  card,
  onInspect,
}: {
  side: "left" | "right";
  sectionIndex: string;
  card: PowerCardSnapshot | null;
  onInspect: (
    card: PowerCardSnapshot,
    status: string,
    returnFocus: HTMLButtonElement,
  ) => void;
}) {
  const id = `set-power-${side}`;
  return (
    <section className="sidebar-section" aria-labelledby={id}>
      <p className="sidebar-section-index" aria-hidden="true">
        {sectionIndex}
      </p>
      <h3 id={id}>{side === "left" ? "左侧" : "右侧"} Set Power 槽</h3>
      {card ? (
        <PowerCardButton
          card={card}
          status={powerSidebarStatus(card, `set-${side}`)}
          onInspect={onInspect}
        />
      ) : (
        <p className="sidebar-empty">空槽</p>
      )}
    </section>
  );
}

function PowerCardButton({
  card,
  status,
  onInspect,
}: {
  card: PowerCardSnapshot;
  status: string;
  onInspect: (
    card: PowerCardSnapshot,
    status: string,
    returnFocus: HTMLButtonElement,
  ) => void;
}) {
  return (
    <button
      type="button"
      className="sidebar-card-button power-sidebar-card"
      aria-haspopup="dialog"
      aria-label={`查看 Power ${card.officialName}，${status}`}
      onClick={(event) => onInspect(card, status, event.currentTarget)}
    >
      <OptimizedImage
        src={visiblePowerCardAsset(card.id)}
        thumbnailSrc={visiblePowerCardThumbnailAsset(card.id)}
        alt=""
        loading="lazy"
        width={320}
        height={480}
      />
      <span>
        <small>
          {card.officialNumber} · {card.id}
        </small>
        <strong>{card.officialName}</strong>
        <em>{status}</em>
      </span>
    </button>
  );
}

function StoryTileButton({
  tile,
  status,
  label,
  canUse = false,
  useDangerous = false,
  onInspect,
}: {
  tile: StoryTileSnapshot;
  status: string;
  label: string;
  canUse?: boolean;
  useDangerous?: boolean;
  onInspect: (
    tile: StoryTileSnapshot,
    options: {
      faceUp?: boolean;
      status?: string;
      canUse?: boolean;
      useDangerous?: boolean;
    },
    returnFocus: HTMLButtonElement,
  ) => void;
}) {
  return (
    <button
      type="button"
      className="sidebar-card-button story-sidebar-card"
      aria-haspopup="dialog"
      aria-label={label}
      onClick={(event) =>
        onInspect(
          tile,
          { faceUp: true, status, canUse, useDangerous },
          event.currentTarget,
        )
      }
    >
      <OptimizedImage
        src={storyTileFrontAsset(tile.id)}
        thumbnailSrc={storyTileThumbnailAsset(tile.id)}
        alt=""
        loading="lazy"
        width={256}
        height={256}
      />
      <span>
        <small>{tile.id} · {storyCategoryShort(tile.category)}</small>
        <strong>{tile.displayName}</strong>
        <em>{status}</em>
      </span>
    </button>
  );
}

function PublicVisitorItemsSection({
  entries,
  sectionIndex,
  onInspect,
}: {
  entries: RoomSnapshot["visitorItemTable"];
  sectionIndex: string;
  onInspect: (
    card: RoomSnapshot["visitorItemTable"][number]["card"],
    status: string,
    faceUp: boolean,
    returnFocus: HTMLButtonElement,
  ) => void;
}) {
  const [expanded, setExpanded] = useState(true);
  const panelId = useId();
  const headingId = useId();

  return (
    <section
      className="sidebar-section public-visitor-section"
      aria-labelledby={headingId}
    >
      <p className="sidebar-section-index" aria-hidden="true">
        {sectionIndex}
      </p>
      <button
        id={headingId}
        type="button"
        className="sidebar-disclosure"
        aria-expanded={expanded}
        aria-controls={panelId}
        aria-label={`${expanded ? "收起" : "展开"}公开 Visitor Item 卡`}
        onClick={() => setExpanded((current) => !current)}
      >
        <span>公开 Visitor Item 卡</span>
        <span aria-hidden="true">{expanded ? "收起" : "展开"}</span>
      </button>
      <div id={panelId} hidden={!expanded}>
        {expanded ? (
          <>
            <p className="public-visitor-note">
              全桌可见持有者、卡名、编号与正反面；结果与私有故事板块不在此处公开。
            </p>
            {entries.length > 0 ? (
              <div className="sidebar-card-list public-visitor-list">
                {entries.map((entry) => {
                  const status = `${entry.faceUp ? "正面" : "背面"} · ${
                    entry.location === "hako-stolen-items"
                      ? "STOLEN ITEMS"
                      : "公开物品牌"
                  }`;
                  return (
                    <button
                      key={`${entry.location}:${entry.playerId}:${entry.card.id}`}
                      type="button"
                      className="sidebar-card-button public-visitor-card"
                      aria-haspopup="dialog"
                      aria-label={`查看 ${entry.playerName} 的公开 Visitor Item ${visitorItemName(entry.card)}`}
                      onClick={(event) =>
                        onInspect(
                          entry.card,
                          status,
                          entry.faceUp,
                          event.currentTarget,
                        )
                      }
                    >
                      <OptimizedImage
                        src={
                          entry.faceUp
                            ? visitorItemCardAsset(entry.card.id)
                            : visitorItemCardBackAsset()
                        }
                        thumbnailSrc={
                          entry.faceUp
                            ? visitorItemCardThumbnailAsset(entry.card.id)
                            : visitorItemCardBackThumbnailAsset()
                        }
                        alt=""
                        loading="lazy"
                        width={320}
                        height={480}
                      />
                      <span>
                        <small>
                          {entry.playerName} · {entry.card.id}
                        </small>
                        <strong>{visitorItemName(entry.card)}</strong>
                        <em>{status}</em>
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <p className="sidebar-empty">当前没有公开的访客持卡。</p>
            )}
          </>
        ) : null}
      </div>
    </section>
  );
}

function visitorItemName(
  card: RoomSnapshot["visitorItemTable"][number]["card"],
): string {
  return (
    card.houseRule?.houseRuleName ??
    card.officialName ??
    `${card.id} · 官方名称待补`
  );
}

function storyTileStatus(
  tile: StoryTileSnapshot,
  snapshot: RoomSnapshot,
): string {
  if (
    tile.id === "ST-ITEM-05" &&
    snapshot.p08Binding?.status === "active" &&
    snapshot.p08Binding.recipientPlayerId === snapshot.you.playerId
  ) {
    return "P08 锁定 · 不可主动转交";
  }
  return isDangerousStoryTile(tile)
    ? "危险物品 · 可加入使用流程"
    : "私有携带 · 点击查看";
}

function isDangerousStoryTile(tile: StoryTileSnapshot): boolean {
  return (
    tile.id === "ST-ITEM-08" ||
    tile.id === "ST-ITEM-09" ||
    tile.id === "ST-ITEM-10"
  );
}

function storyCategoryShort(
  category: StoryTileSnapshot["category"],
): string {
  if (category === "hako-onna") return "HAKO";
  if (category === "hakobito") return "HAKOBITO";
  return category.toUpperCase();
}

function roleName(role: RoomSnapshot["you"]["role"]): string {
  if (role === "visitor") return "访客";
  if (role === "hako-onna") return "箱女";
  return "箱人";
}
