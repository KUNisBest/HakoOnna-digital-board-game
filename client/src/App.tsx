import {
  lazy,
  Suspense,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type FormEvent,
} from "react";

import {
  createRoom,
  cancelP04Preview,
  cancelHakobitoMovePreview,
  cancelHakoMovePreview,
  joinRoom,
  performAction,
  previewHakoStart,
  previewHakobitoMove,
  previewHakoMove,
  previewP04Room,
  reconnectRoom,
  socket,
  startGame,
} from "./socket.ts";
import type {
  ClientSession,
  DangerousItemId,
  DoorBarrierCandidate,
  DoorBarrierView,
  GameEndReason,
  GameActionPayload,
  HakoSetupView,
  HakoMovePreview,
  HakoStartPreview,
  HakoTurnSubPhase,
  HakoTurnView,
  HakobitoTurnView,
  MapRoomSnapshot,
  MapShadowSnapshot,
  MapTileSnapshot,
  PeekResultView,
  P04RoomPreview,
  PowerCardSnapshot,
  PublicBoardView,
  RoomSnapshot,
  SetupSubPhase,
  StoryTileSnapshot,
  VisitorDeclaredAction,
  VisitorItemCardSnapshot,
  VisitorItemPoolMode,
  VisitorItemSetupView,
} from "@hako/shared";

import { mapTileAsset } from "./mapAssets.ts";
import {
  storyTileBackAsset,
  storyTileFrontAsset,
  storyTileThumbnailAsset,
  storyTileThumbnailAssetFor,
} from "./storyTileAssets.ts";
import {
  BOARD_ASSET_REFERENCES,
  MARKER_ASSET_REFERENCES,
  tableAssetThumbnail,
  visitorPawnThumbnailFor,
  visitorPawnAssetFor,
} from "./tableAssets.ts";
import { UiIcon } from "./UiIcon.tsx";
import { OptimizedImage } from "./OptimizedImage.tsx";
import { LazyCardInspectDialog as CardInspectDialog } from "./LazyCardInspectDialog.tsx";
import {
  powerInspectContent,
  storyTileInspectContent,
  visitorItemInspectContent,
} from "./cardInspectCopy.ts";
import {
  p08BindingUiAsset,
  p08InterruptUiAsset,
  p10StatusUiAsset,
} from "./uiAssets.ts";
import {
  powerInitialCandidateStatus,
  powerSidebarStatus,
} from "./gameSidebarModel.ts";
import {
  ReplacementPanel,
  ReplacementStatusPanel,
} from "./ReplacementPanel.tsx";
import { SurrenderPanel } from "./SurrenderPanel.tsx";
import {
  visiblePowerCardAsset,
  visiblePowerCardThumbnailAsset,
  visitorItemCardAsset,
  visitorItemCardBackAsset,
  visitorItemCardBackThumbnailAsset,
  visitorItemCardThumbnailAsset,
} from "./visitorItemAssets.ts";
import { screamPresentation } from "./screamPresentation.ts";

const GameSidebar = lazy(() =>
  import("./GameSidebar.tsx").then((module) => ({
    default: module.GameSidebar,
  })),
);

const SESSION_KEY = "hako-onna-session-v1";

type ScreenState = "restoring" | "entry" | "room";

export function App() {
  const [screen, setScreen] = useState<ScreenState>("restoring");
  const [session, setSession] = useState<ClientSession | null>(null);
  const [snapshot, setSnapshot] = useState<RoomSnapshot | null>(null);
  const [displayName, setDisplayName] = useState("");
  const [roomCode, setRoomCode] = useState("");
  const [visitorItemPoolMode, setVisitorItemPoolMode] =
    useState<VisitorItemPoolMode>("house-unused-pool");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [connectionNotice, setConnectionNotice] = useState("");
  const [selectedCard, setSelectedCard] = useState<number | null>(null);
  const [selectedDangerousItemId, setSelectedDangerousItemId] =
    useState<DangerousItemId | null>(null);
  const [visitorDraft, setVisitorDraft] =
    useState<VisitorDeclaredAction | null>(null);
  const [forcedPeekShadowId, setForcedPeekShadowId] =
    useState<string | null>(null);
  const [useForcedPeekGoggles, setUseForcedPeekGoggles] =
    useState(false);
  const [p07SheetOpen, setP07SheetOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [compactLayout, setCompactLayout] = useState(() =>
    window.matchMedia("(max-width: 1050px)").matches,
  );
  const [hakoStartPreview, setHakoStartPreview] =
    useState<HakoStartPreview | null>(null);
  const [p04Preview, setP04Preview] = useState<P04RoomPreview | null>(null);
  const sessionRef = useRef<ClientSession | null>(null);
  const boundSessionRef = useRef(false);
  const sidebarToggleRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    const onSnapshot = (next: RoomSnapshot) => {
      setSnapshot(next);
      setScreen("room");
    };
    const onReplaced = () => {
      clearSavedSession();
      sessionRef.current = null;
      boundSessionRef.current = false;
      setSession(null);
      setSnapshot(null);
      setError("此席位已在另一个窗口重新连接。");
      setScreen("entry");
    };
    const onDisconnect = () => {
      setConnectionNotice("连接中断，正在尝试恢复……");
    };
    const onConnect = () => {
      setConnectionNotice("");
      const activeSession = sessionRef.current;
      if (!boundSessionRef.current || !activeSession) {
        return;
      }
      void reconnectRoom(activeSession)
        .then((result) => {
          saveSession(result.session);
          sessionRef.current = result.session;
          setSession(result.session);
          setSnapshot(result.snapshot);
          setScreen("room");
        })
        .catch(() => {
          clearSavedSession();
          sessionRef.current = null;
          boundSessionRef.current = false;
          setSession(null);
          setSnapshot(null);
          setError("断线后无法恢复席位，请重新创建或加入房间。");
          setScreen("entry");
        });
    };

    socket.on("room.snapshot", onSnapshot);
    socket.on("session.replaced", onReplaced);
    socket.on("disconnect", onDisconnect);
    socket.on("connect", onConnect);

    const saved = readSavedSession();
    if (!saved) {
      setScreen("entry");
    } else {
      sessionRef.current = saved;
      reconnectRoom(saved)
        .then((result) => {
          saveSession(result.session);
          sessionRef.current = result.session;
          boundSessionRef.current = true;
          setSession(result.session);
          setSnapshot(result.snapshot);
          setScreen("room");
        })
        .catch(() => {
          clearSavedSession();
          sessionRef.current = null;
          boundSessionRef.current = false;
          setError("上次的房间席位已失效，请重新创建或加入房间。");
          setScreen("entry");
        });
    }

    return () => {
      socket.off("room.snapshot", onSnapshot);
      socket.off("session.replaced", onReplaced);
      socket.off("disconnect", onDisconnect);
      socket.off("connect", onConnect);
    };
  }, []);

  useEffect(() => {
    const media = window.matchMedia("(max-width: 1050px)");
    const update = () => setCompactLayout(media.matches);
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    if (snapshot?.game?.phase !== "VISITOR_NOISE_STEP") {
      setSelectedCard(null);
    }
    if (
      snapshot?.game?.phase !== "VISITOR_MAIN_ACTION" ||
      snapshot.visitorAction !== null
    ) {
      setSelectedDangerousItemId(null);
      setVisitorDraft(null);
    }
    if (snapshot?.game?.phase !== "FORCED_PEEK") {
      setForcedPeekShadowId(null);
      setUseForcedPeekGoggles(false);
    }
    if (snapshot?.game?.phase !== "P06_INTERRUPT_WINDOW") {
      setP07SheetOpen(false);
    }
  }, [
    snapshot?.game?.phase,
    snapshot?.visitorAction,
    snapshot?.revision,
  ]);

  useEffect(() => {
    if (
      snapshot?.status !== "setup" ||
      snapshot.setup?.status !== "hako" ||
      snapshot.setup.step !== "HAKO_START"
    ) {
      setHakoStartPreview(null);
    }
  }, [snapshot?.status, snapshot?.setup]);

  useEffect(() => {
    if (
      snapshot?.hakoOnnaState?.power.pendingP04?.stage !==
      "PENDING_P04_REARRANGE"
    ) {
      setP04Preview(null);
    }
  }, [snapshot?.hakoOnnaState?.power.pendingP04?.stage, snapshot?.revision]);

  const actorName = useMemo(() => {
    const actorId = snapshot?.game?.actorId;
    return snapshot?.players.find((player) => player.playerId === actorId)
      ?.displayName;
  }, [snapshot]);
  const visitorIds = useMemo(
    () =>
      snapshot?.players
        .filter((player) => player.role === "visitor")
        .map((player) => player.playerId) ?? [],
    [snapshot?.players],
  );

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await withBusy(async () => {
      const result = await createRoom(displayName, visitorItemPoolMode);
      adoptSession(result.session, result.snapshot);
    });
  }

  async function handleJoin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await withBusy(async () => {
      const result = await joinRoom(roomCode, displayName);
      adoptSession(result.session, result.snapshot);
    });
  }

  async function handleStart() {
    await withBusy(async () => {
      const next = await startGame();
      setSnapshot(next);
    });
  }

  async function handleAction(action: GameActionPayload) {
    await withBusy(async () => {
      const result = await performAction(action);
      setSnapshot(result.snapshot);
      if (!result.duplicate) {
        setSelectedCard(null);
        if (action.type === "item.useDangerous") {
          setSelectedDangerousItemId(null);
        }
        if (action.type === "visitor.action.declare") {
          setSelectedDangerousItemId(null);
          setVisitorDraft(null);
        }
        if (action.type === "power.p06.peek") {
          setForcedPeekShadowId(null);
          setUseForcedPeekGoggles(false);
        }
        if (
          action.type === "power.p07.stealVisitorItem" ||
          action.type === "power.p07.stealRandomTile"
        ) {
          setP07SheetOpen(false);
        }
      }
    });
  }

  async function handleHakoPreview(roomId: string) {
    await withBusy(async () => {
      await previewHakoMove(roomId);
    });
  }

  async function handleHakoStartPreview(roomId: string) {
    await withBusy(async () => {
      const preview = await previewHakoStart(roomId);
      setHakoStartPreview(preview);
    });
  }

  async function handleHakoPreviewCancel() {
    await withBusy(async () => {
      await cancelHakoMovePreview();
    });
  }

  async function handleP04Preview(roomId: string) {
    await withBusy(async () => {
      const preview = await previewP04Room(roomId);
      setP04Preview(preview);
    });
  }

  async function handleP04PreviewCancel() {
    await withBusy(async () => {
      await cancelP04Preview();
      setP04Preview(null);
    });
  }

  async function handleHakobitoPreview(roomId: string) {
    await withBusy(async () => {
      await previewHakobitoMove(roomId);
    });
  }

  async function handleHakobitoPreviewCancel() {
    await withBusy(async () => {
      await cancelHakobitoMovePreview();
    });
  }

  function handleLeave() {
    clearSavedSession();
    sessionRef.current = null;
    boundSessionRef.current = false;
    socket.disconnect();
    setSession(null);
    setSnapshot(null);
    setSelection(0);
    setError("");
    setConnectionNotice("");
    setScreen("entry");
  }

  async function withBusy(work: () => Promise<void>) {
    if (busy) {
      return;
    }
    setBusy(true);
    setError("");
    try {
      await work();
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "操作失败，请重试。",
      );
    } finally {
      setBusy(false);
    }
  }

  function adoptSession(
    nextSession: ClientSession,
    nextSnapshot: RoomSnapshot,
  ) {
    saveSession(nextSession);
    sessionRef.current = nextSession;
    boundSessionRef.current = true;
    setSession(nextSession);
    setSnapshot(nextSnapshot);
    setScreen("room");
  }

  function setSelection(position: number) {
    setSelectedCard((current) =>
      current === position ? null : position,
    );
  }

  if (screen === "restoring") {
    return (
      <main className="boot-screen">
        <div className="moon-mark" aria-hidden="true" />
        <p className="eyebrow">HAKO ONNA</p>
        <h1>正在寻找旧房间</h1>
        <p className="muted">如果服务器刚重启，旧房间不会保留。</p>
      </main>
    );
  }

  if (screen === "entry" || !session || !snapshot) {
    return (
      <main className="entry-shell">
        <section className="brand-panel">
          <div className="moon-mark" aria-hidden="true" />
          <p className="eyebrow">PRIVATE TABLE · 第 4 版</p>
          <h1>箱女</h1>
          <p className="subtitle">杂音卡联机原型</p>
          <p className="lore">
            六张牌面朝下。数字越接近十一，房子越清楚谁醒着。
          </p>
        </section>

        <section className="entry-card">
          <label htmlFor="display-name">你的称呼</label>
          <input
            id="display-name"
            value={displayName}
            onChange={(event) => setDisplayName(event.target.value)}
            maxLength={20}
            autoComplete="nickname"
            placeholder="例如：小夜"
          />

          {error ? <p className="error-banner">{error}</p> : null}

          <form onSubmit={handleCreate}>
            <fieldset className="setup-mode-picker">
              <legend>未选 Visitor Item 处理</legend>
              <label
                className={
                  visitorItemPoolMode === "house-unused-pool"
                    ? "setup-mode-option selected"
                    : "setup-mode-option"
                }
              >
                <input
                  type="radio"
                  name="visitor-item-pool-mode"
                  value="house-unused-pool"
                  checked={visitorItemPoolMode === "house-unused-pool"}
                  onChange={() => setVisitorItemPoolMode("house-unused-pool")}
                />
                <span>
                  <strong>私人房规模式（默认）</strong>
                  <small>未选 Visitor Item 保留为 V13 未使用牌池</small>
                </span>
              </label>
              <label
                className={
                  visitorItemPoolMode === "standard"
                    ? "setup-mode-option selected"
                    : "setup-mode-option"
                }
              >
                <input
                  type="radio"
                  name="visitor-item-pool-mode"
                  value="standard"
                  checked={visitorItemPoolMode === "standard"}
                  onChange={() => setVisitorItemPoolMode("standard")}
                />
                <span>
                  <strong>标准模式</strong>
                  <small>未选 Visitor Item 移出游戏</small>
                </span>
              </label>
            </fieldset>
            <button
              className="primary-button"
              type="submit"
              disabled={busy || !displayName.trim()}
            >
              创建私人房间
            </button>
          </form>

          <div className="divider">
            <span>或者加入</span>
          </div>

          <form onSubmit={handleJoin} className="join-form">
            <input
              value={roomCode}
              onChange={(event) =>
                setRoomCode(
                  event.target.value
                    .toUpperCase()
                    .replace(/[^A-Z2-9]/g, "")
                    .slice(0, 6),
                )
              }
              maxLength={6}
              inputMode="text"
              aria-label="六位房间码"
              placeholder="六位房间码"
            />
            <button
              className="secondary-button"
              type="submit"
              disabled={
                busy || !displayName.trim() || roomCode.length !== 6
              }
            >
              加入
            </button>
          </form>
          <p className="fine-print">
            仅供私人联机。角色在开局时由服务器随机分配。
          </p>
        </section>
      </main>
    );
  }

  const game = snapshot.game;
  const currentActor = snapshot.players.find(
    (player) => player.playerId === game?.actorId,
  );
  const actorStateIcon = snapshot.you.canAct
    ? "status-current-actor"
    : currentActor && !currentActor.connected
      ? "status-disconnected-waiting"
      : "status-waiting-for-player";
  const safeAttemptShadowId = snapshot.safeAttempt?.shadowId ?? null;
  const canUseDangerous =
    Boolean(snapshot.you.canAct) &&
    game?.phase === "VISITOR_MAIN_ACTION" &&
    snapshot.visitorAction === null &&
    !snapshot.board?.mainActionUsed &&
    !snapshot.pendingPeek &&
    !snapshot.pendingReplacement &&
    !snapshot.pendingInfraredReward &&
    !snapshot.safeAttempt &&
    snapshot.p10State?.status !== "active";
  const canDeclareMainAction =
    Boolean(snapshot.you.canAct) &&
    game?.phase === "VISITOR_MAIN_ACTION" &&
    snapshot.visitorAction === null &&
    !snapshot.board?.mainActionUsed &&
    !snapshot.pendingPeek &&
    !snapshot.pendingReplacement &&
    !snapshot.pendingInfraredReward &&
    !snapshot.safeAttempt;
  const canChooseForcedPeek =
    Boolean(snapshot.you.canAct) &&
    game?.phase === "FORCED_PEEK" &&
    snapshot.forcedPeek?.status === "pending" &&
    !snapshot.pendingPeek &&
    !snapshot.pendingReplacement &&
    !snapshot.pendingInfraredReward &&
    !snapshot.safeAttempt;
  const canUseInfraredGoggles =
    snapshot.yourVisitorItemCards.some((card) => card.id === "V13") &&
    snapshot.infraredGoggles?.ownerPlayerId === snapshot.you.playerId &&
    snapshot.infraredGoggles.status === "faceup";
  const shadowNameFor = (shadowId: string) =>
    snapshot.board?.shadows.find(
      (shadow) => shadow.shadowId === shadowId,
    )?.label ?? null;

  return (
    <main className="game-shell">
      <header className="game-header">
        <div>
          <p className="eyebrow">ROOM {snapshot.roomCode}</p>
          <h1>
            {snapshot.status === "lobby"
              ? "等待者"
              : snapshot.status === "setup"
                ? "秘密设置"
                : "杂音之间"}
          </h1>
        </div>
        <div className="header-actions">
          {connectionNotice ? (
            <span className="connection-notice">{connectionNotice}</span>
          ) : null}
          <button className="text-button" onClick={handleLeave}>
            离开
          </button>
        </div>
      </header>

      {error ? <p className="error-banner floating">{error}</p> : null}

      {snapshot.status === "lobby" ? (
        <Lobby
          snapshot={snapshot}
          onStart={handleStart}
          busy={busy}
        />
      ) : snapshot.status === "setup" ? (
        <HakoSetupStage
          snapshot={snapshot}
          preview={hakoStartPreview}
          busy={busy}
          onPreview={(roomId) => void handleHakoStartPreview(roomId)}
          onCancelPreview={() => setHakoStartPreview(null)}
          onAction={(action) => void handleAction(action)}
        />
      ) : game ? (
        <section className="game-layout">
          <button
            ref={sidebarToggleRef}
            type="button"
            className="game-sidebar-toggle"
            aria-expanded={sidebarOpen}
            aria-controls="game-sidebar"
            onClick={() => setSidebarOpen(true)}
          >
            物品与能力
          </button>
          {!compactLayout || sidebarOpen ? (
            <Suspense
              fallback={
                <aside
                  id="game-sidebar"
                  className={`game-sidebar game-sidebar-loading${
                    sidebarOpen ? " open" : ""
                  }`}
                  aria-live="polite"
                >
                  <p className="eyebrow">FIELD LEDGER</p>
                  <h2>物品与能力</h2>
                  <p>正在载入侧栏…</p>
                </aside>
              }
            >
              <GameSidebar
                snapshot={snapshot}
                busy={busy}
                open={sidebarOpen}
                onClose={() => {
                  setSidebarOpen(false);
                  sidebarToggleRef.current?.focus();
                }}
                onAction={(action) => void handleAction(action)}
                onUseDangerousItem={(tileId) => {
                  if (isDangerousItemId(tileId)) {
                    setSelectedDangerousItemId(tileId);
                  }
                }}
                canUseDangerousItem={canUseDangerous}
              />
            </Suspense>
          ) : null}
          {sidebarOpen ? (
            <button
              type="button"
              className="game-sidebar-backdrop"
              aria-label="关闭物品与能力侧栏"
              onClick={() => {
                setSidebarOpen(false);
                sidebarToggleRef.current?.focus();
              }}
            />
          ) : null}

          <section className="table-stage">
            {game.phase === "GAME_OVER" ? (
              <div className="outcome-banner">
                <p className="eyebrow">GAME OVER</p>
                <h2>
                  {game.winner === "hako-onna"
                    ? "箱女获胜"
                    : "访客获胜"}
                </h2>
                <p>
                  {endReasonDescription(game.endReason, game.winner)}
                </p>
              </div>
            ) : null}
            <div className="turn-heading">
              {game.phase !== "GAME_OVER" ? (
                <UiIcon
                  id={actorStateIcon}
                  size={54}
                  className="turn-heading-marker"
                />
              ) : null}
              <p className="eyebrow">{phaseLabel(game.phase)}</p>
              <h2>
                {game.phase === "GAME_OVER"
                  ? "游戏结束"
                  : game.phase === "FIRE_EXTINGUISHER_RESPONSE"
                    ? snapshot.fireExtinguisherResponse?.canRespond
                      ? "轮到你响应"
                      : "等待声音响应"
                  : snapshot.you.canAct
                  ? "轮到你"
                  : `等待 ${actorName ?? "下一位玩家"}`}
              </h2>
              <p>
                {game.phase === "VISITOR_NOISE_STEP"
                  ? snapshot.p08Binding?.status === "active" &&
                    snapshot.p08Binding.recipientPlayerId ===
                      game.currentVisitorId
                    ? `My Dear Mary：本回合必须避开两次声音（${snapshot.p08Binding.completedNoiseSuccesses}/2）。第一次成功后仍需继续翻牌。`
                    : "选择一张面朝下的牌。公开总和达到 11 时，你会发出声音。"
                  : game.phase === "VISITOR_MAIN_ACTION"
                    ? snapshot.p10State?.status === "active"
                      ? snapshot.board?.availableMoves.length
                        ? "The Phone Rings 生效。只能向 Living Room 前进一步，杂音步骤与免费行动规则不受影响。"
                        : "The Phone Rings 生效，但当前没有通往 Living Room 的合法路线。请结束回合，不能穿越 Door Barrier 或伪造移动。"
                    : snapshot.pendingReplacement
                      ? `被移除板块需要逐张补位：当前 ${snapshot.pendingReplacement.currentStep} / ${snapshot.pendingReplacement.totalSteps}。请选择 Empty、一张合法自有板块，或明确不补位。`
                    : snapshot.pendingPeek
                      ? "暗格中的板块已只向你揭示。请决定是否拿走。"
                      : snapshot.safeAttempt
                        ? "你已查看 Safe。现在可以输入服务器要求的三个数字。"
                      : game.pendingTrigger === "time-overdue"
                      ? "Time Overdue 已待处理。完成本回合后进入箱女回合。"
                      : "你避开了声音。移动到高亮房间，或点击当前房间的暗格。"
                    : game.phase === "P06_INTERRUPT_WINDOW"
                      ? snapshot.you.role === "hako-onna"
                        ? "访客已经公开声明行动和目标。你可以在结算前决定是否使用已设置的 Open This、I Want Her、My Dear Mary 或 The Phone Rings；两张中断型 Set Power 可在同一次中断中依次使用。"
                        : "访客已经公开声明行动与目标。当前有合法中断时，等待箱女选择；没有时服务器会直接继续。"
                      : game.phase === "VISITOR_ACTION_DECLARED"
                        ? snapshot.visitorAction?.status === "resolved"
                          ? "已声明行动完成。处理必要结果后结束访客回合。"
                          : "中断窗口已关闭。服务器会按公开声明重新校验并结算原行动。"
                        : game.phase === "VISITOR_ITEM_ANSWER"
                          ? snapshot.you.role === "hako-onna"
                            ? "Visitor Item card 正在等待你的私有回答。真实答案与 P09 权限只发送给你。"
                            : "正在等待箱女回答物品问题。真实楼层、Yes/No 与谎言标记不会发送给其他玩家。"
                        : game.phase === "FORCED_PEEK"
                          ? snapshot.forcedPeek?.status === "pending"
                            ? "Open This 取消了原行动。被中断访客只能在自己当前房间选择有板块的 Shadow。"
                            : "强制 Peek 已完成，结果只向调查者显示。"
                    : game.phase === "GAME_OVER"
                      ? endReasonDescription(game.endReason, game.winner)
                      : game.phase === "FIRE_EXTINGUISHER_RESPONSE"
                        ? snapshot.fireExtinguisherResponse?.canRespond
                          ? "你持有 Fire Extinguisher。可以取消箱女回合并重置杂音，或放弃响应。"
                          : "有人发出了声音，正在等待 Fire Extinguisher 响应。"
                      : snapshot.you.role === "hakobito"
                        ? "Hakobito 与箱女同时行动。你可以秘密移动一次，或明确选择本轮不移动。"
                        : "箱女行动。所有 Hakobito 完成后才能结束回合。"}
              </p>
            </div>

            <ScreamEventBanner scream={snapshot.lastScream} />

            {snapshot.hakobitoState?.status === "eliminated" &&
            snapshot.board ? (
              <HakobitoTurnPanel
                state={snapshot.hakobitoState}
                board={snapshot.board}
                subPhase={snapshot.powerTable?.currentSubPhase ?? null}
                busy={busy}
                onPreview={() => undefined}
                onCancelPreview={() => undefined}
                onMove={() => undefined}
                onFinish={() => undefined}
              />
            ) : null}

            {snapshot.p08Binding ? (
              <P08StatusPanel
                binding={snapshot.p08Binding}
                players={snapshot.players}
                viewerId={snapshot.you.playerId}
                currentVisitorId={game.currentVisitorId}
              />
            ) : null}

            {snapshot.p10State ? (
              <P10StatusPanel
                state={snapshot.p10State}
                players={snapshot.players}
                chain={snapshot.interruptChain}
              />
            ) : null}

            <SurrenderPanel
              snapshot={snapshot}
              busy={busy}
              onAction={(action) => void handleAction(action)}
            />

            {snapshot.pendingReplacement ? (
              <ReplacementPanel
                key={snapshot.pendingReplacement.pendingReplacementId}
                pending={snapshot.pendingReplacement}
                busy={busy}
                onChoose={(choice) =>
                  void handleAction({
                    type: "peek.replacement.choose",
                    pendingReplacementId:
                      snapshot.pendingReplacement?.pendingReplacementId ??
                      "",
                    choice,
                    actionId: newActionId(),
                  })
                }
              />
            ) : snapshot.pendingReplacementStatus ? (
              <ReplacementStatusPanel
                status={snapshot.pendingReplacementStatus}
              />
            ) : null}

            {snapshot.lastPublicEnemyReveal ? (
              <PublicEnemyRevealPanel
                reveal={snapshot.lastPublicEnemyReveal}
              />
            ) : null}

            {snapshot.infraredGoggles ? (
              <InfraredGogglesStatusPanel
                goggles={snapshot.infraredGoggles}
              />
            ) : null}

            {snapshot.pendingInfraredReward ? (
              <InfraredRewardPanel
                reward={snapshot.pendingInfraredReward}
                busy={busy}
                onTake={(cardId) =>
                  void handleAction({
                    type: "visitor.item.takeUnused",
                    pendingPeekId:
                      snapshot.pendingInfraredReward?.pendingPeekId ?? "",
                    cardId,
                    actionId: newActionId(),
                  })
                }
                onDecline={() =>
                  void handleAction({
                    type: "visitor.item.declineUnused",
                    pendingPeekId:
                      snapshot.pendingInfraredReward?.pendingPeekId ?? "",
                    actionId: newActionId(),
                  })
                }
              />
            ) : null}

            {game.phase === "HAKO_TURN" &&
            snapshot.powerTable &&
            !snapshot.hakoOnnaState ? (
              <HakoPublicProgress
                table={snapshot.powerTable}
                scream={snapshot.lastScream}
                rooms={snapshot.board?.rooms ?? []}
              />
            ) : null}

            {snapshot.visitorAction ||
            game.phase === "P06_INTERRUPT_WINDOW" ||
            game.phase === "VISITOR_ITEM_ANSWER" ||
            game.phase === "FORCED_PEEK" ? (
              <VisitorActionStatusPanel
                snapshot={snapshot}
                busy={busy}
                onInterrupt={() =>
                  void handleAction({
                    type: "power.p06.interrupt",
                    actionId: newActionId(),
                  })
                }
                onDecline={() =>
                  void handleAction({
                    type: "power.p06.decline",
                    actionId: newActionId(),
                  })
                }
                onOpenP07={() => setP07SheetOpen(true)}
                onP08Interrupt={() =>
                  void handleAction({
                    type: "power.p08.interrupt",
                    actionId: newActionId(),
                  })
                }
                onP10Interrupt={() =>
                  void handleAction({
                    type: "power.p10.interrupt",
                    actionId: newActionId(),
                  })
                }
              />
            ) : null}

            {snapshot.you.role === "hako-onna" ? (
              <StolenItemsPanel item={snapshot.hakoStolenItem} />
            ) : null}

            {snapshot.lastP07Interrupt ? (
              <P07InterruptResultPanel
                result={snapshot.lastP07Interrupt}
                players={snapshot.players}
              />
            ) : null}

            {snapshot.lastP08Interrupt ? (
              <P08InterruptResultPanel
                result={snapshot.lastP08Interrupt}
                players={snapshot.players}
              />
            ) : null}

            {game.phase === "VISITOR_NOISE_STEP" ? (
              <div className="noise-board" aria-label="三列两行杂音卡">
                {game.noise.cards.map((card) => {
                  const selectable =
                    snapshot.you.canAct &&
                    game.phase === "VISITOR_NOISE_STEP" &&
                    card.selectable;
                  return (
                    <button
                      key={card.position}
                      className={[
                        "noise-card",
                        card.status,
                        card.value !== null ? `value-${card.value}` : "",
                        selectedCard === card.position ? "selected" : "",
                      ]
                        .filter(Boolean)
                        .join(" ")}
                      onClick={() => {
                        if (selectable) {
                          setSelection(card.position);
                        }
                      }}
                      disabled={!selectable}
                      aria-pressed={selectedCard === card.position}
                      aria-label={cardLabel(
                        card.status,
                        card.position,
                        card.value,
                      )}
                    >
                      <span className="card-index">
                        {String(card.position + 1).padStart(2, "0")}
                      </span>
                      {card.status === "face-down" ? (
                        <>
                          <span className="card-eye" aria-hidden="true">
                            ◉
                          </span>
                          <span className="card-caption">NOISE</span>
                        </>
                      ) : card.status === "revealed" ? (
                        <>
                          <strong className="card-value">{card.value}</strong>
                          <span className="card-caption">公开</span>
                        </>
                      ) : (
                        <>
                          <span className="empty-mark" aria-hidden="true">
                            ×
                          </span>
                          <span className="card-caption">已取走</span>
                        </>
                      )}
                    </button>
                  );
                })}
              </div>
            ) : snapshot.board ? (
              <>
                {game.phase === "FIRE_EXTINGUISHER_RESPONSE" ? (
                  <FireExtinguisherResponsePanel
                    response={snapshot.fireExtinguisherResponse}
                    busy={busy}
                    onUse={() =>
                      void handleAction({
                        type: "fireExtinguisher.use",
                        actionId: newActionId(),
                      })
                    }
                    onDecline={() =>
                      void handleAction({
                        type: "fireExtinguisher.decline",
                        actionId: newActionId(),
                      })
                    }
                  />
                ) : null}
                {snapshot.hakoOnnaState ? (
                  <HakoTurnPanel
                    state={snapshot.hakoOnnaState}
                    board={snapshot.board}
                    p04Preview={
                      p04Preview ?? snapshot.hakoOnnaState.p04Preview
                    }
                    p10Used={snapshot.p10State?.usedThisGame ?? false}
                    busy={busy}
                    onScream={() =>
                      void handleAction({
                        type: "hako.scream",
                        actionId: newActionId(),
                      })
                    }
                    onAdvance={() =>
                      void handleAction({
                        type: "hako.advanceSubPhase",
                        actionId: newActionId(),
                      })
                    }
                    onSet={(cardId, slot) =>
                      void handleAction({
                        type: "power.set",
                        cardId,
                        slot,
                        actionId: newActionId(),
                      })
                    }
                    onTakeBack={(cardId) =>
                      void handleAction({
                        type: "power.takeBack",
                        cardId,
                        actionId: newActionId(),
                      })
                    }
                    onActivate={(cardId, doorLinkId) =>
                      void handleAction({
                        type: "power.activate",
                        cardId,
                        ...(doorLinkId ? { doorLinkId } : {}),
                        actionId: newActionId(),
                      })
                    }
                    onEnd={() =>
                      void handleAction({
                        type: "turn.endHakoOnna",
                        actionId: newActionId(),
                      })
                    }
                    onPreview={(roomId) => void handleHakoPreview(roomId)}
                    onCancelPreview={() =>
                      void handleHakoPreviewCancel()
                    }
                    onP04Preview={(roomId) =>
                      void handleP04Preview(roomId)
                    }
                    onP04CancelPreview={() =>
                      void handleP04PreviewCancel()
                    }
                    onP04Resolve={(roomId, moves, flipFaceDown) =>
                      void handleAction({
                        type: "power.p04.resolve",
                        roomId,
                        moves,
                        flipFaceDown,
                        actionId: newActionId(),
                      })
                    }
                    onMove={(preview, shadowId, flipFaceDown) =>
                      void handleAction({
                        type: "hako.move",
                        roomId: preview.roomId,
                        shadowId,
                        flipFaceDown,
                        actionId: newActionId(),
                      })
                    }
                  />
                ) : null}
                {snapshot.hakobitoState?.status === "active" ? (
                  <HakobitoTurnPanel
                    state={snapshot.hakobitoState}
                    board={snapshot.board}
                    subPhase={snapshot.powerTable?.currentSubPhase ?? null}
                    busy={busy}
                    onPreview={(roomId) =>
                      void handleHakobitoPreview(roomId)
                    }
                    onCancelPreview={() =>
                      void handleHakobitoPreviewCancel()
                    }
                    onMove={(preview, shadowId, flipFaceDown) =>
                      void handleAction({
                        type: "hakobito.move",
                        roomId: preview.roomId,
                        shadowId,
                        flipFaceDown,
                        actionId: newActionId(),
                      })
                    }
                    onFinish={() =>
                      void handleAction({
                        type: "hakobito.finish",
                        actionId: newActionId(),
                      })
                    }
                  />
                ) : null}
                <MapBoard
                  board={snapshot.board}
                  canMove={
                    canDeclareMainAction || canChooseForcedPeek
                  }
                  busy={busy}
                  visitorIds={visitorIds}
                  doorBarrier={snapshot.powerTable?.doorBarrier ?? null}
                  screamRoomId={snapshot.lastScream?.roomId ?? null}
                  forcedLivingRoom={
                    snapshot.p10State?.status === "active" &&
                    game.phase === "VISITOR_MAIN_ACTION"
                  }
                  onMove={(roomId) => {
                    if (canDeclareMainAction) {
                      setVisitorDraft({ type: "move", roomId });
                    }
                  }}
                  onPeek={(shadowId) => {
                    if (canChooseForcedPeek) {
                      setForcedPeekShadowId(shadowId);
                      setUseForcedPeekGoggles(false);
                    } else if (canDeclareMainAction) {
                      setVisitorDraft({
                        type: "peek",
                        shadowId,
                        useInfraredGoggles: false,
                      });
                    }
                  }}
                />
                <TableAssetReference />
              </>
            ) : null}

            {snapshot.lastPowerInterruptResult ? (
              <PowerInterruptResultPanel
                result={snapshot.lastPowerInterruptResult}
                players={snapshot.players}
              />
            ) : null}

            {snapshot.pendingPeek ? (
              <PeekResultPanel
                result={snapshot.pendingPeek}
                shadowLabel={shadowNameFor(
                  snapshot.pendingPeek.shadowId,
                )}
                pending
                busy={busy}
                onTake={() =>
                  void handleAction({
                    type: "shadow.take",
                    actionId: newActionId(),
                  })
                }
                onLeave={() =>
                  void handleAction({
                    type: "shadow.leave",
                    actionId: newActionId(),
                  })
                }
              />
            ) : snapshot.lastPeek ? (
              <PeekResultPanel
                result={snapshot.lastPeek}
                shadowLabel={shadowNameFor(snapshot.lastPeek.shadowId)}
                pending={false}
                busy={busy}
                onTake={() => undefined}
                onLeave={() => undefined}
              />
            ) : null}

            {safeAttemptShadowId && snapshot.lastPeek ? (
              <SafeAttemptPanel
                shadowId={safeAttemptShadowId}
                busy={busy}
                onSubmit={(numbers) =>
                  void handleAction({
                    type: "safe.attempt",
                    shadowId: safeAttemptShadowId,
                    numbers,
                    actionId: newActionId(),
                  })
                }
              />
            ) : null}

            {snapshot.lastDangerousItemUse ? (
              <section
                className={`item-use-result outcome-${snapshot.lastDangerousItemUse.outcome}`}
                aria-live="polite"
              >
                <p className="eyebrow">危险物品结果 · 仅你保留详细记录</p>
                <strong>{snapshot.lastDangerousItemUse.itemName}</strong>
                <p>{snapshot.lastDangerousItemUse.message}</p>
              </section>
            ) : null}

            {snapshot.lastFireExtinguisherResult ? (
              <section className="item-use-result fire-result" aria-live="polite">
                <p className="eyebrow">声音响应结果</p>
                <strong>Fire Extinguisher 已使用</strong>
                <p>{snapshot.lastFireExtinguisherResult.message}</p>
              </section>
            ) : null}

            {selectedDangerousItemId ? (
              <DangerousItemUseSheet
                itemId={selectedDangerousItemId}
                itemName={
                  snapshot.yourItems.find(
                    (tile) => tile.id === selectedDangerousItemId,
                  )?.displayName ?? "危险物品"
                }
                targets={snapshot.dangerousItemTargets.filter(
                  (target) => target.itemId === selectedDangerousItemId,
                )}
                rooms={snapshot.board?.rooms ?? []}
                busy={busy}
                onClose={() => setSelectedDangerousItemId(null)}
                onConfirm={(shadowId) => {
                  setVisitorDraft({
                    type: "useItem",
                    itemId: selectedDangerousItemId,
                    shadowId,
                  });
                  setSelectedDangerousItemId(null);
                }}
              />
            ) : null}

            {p07SheetOpen ? (
              <P07StealSheet
                items={snapshot.interruptVisitorItems}
                canStealItem={snapshot.game?.allowedActions.includes(
                  "power.p07.stealVisitorItem",
                ) ?? false}
                canStealTile={snapshot.game?.allowedActions.includes(
                  "power.p07.stealRandomTile",
                ) ?? false}
                stolenItem={snapshot.hakoStolenItem}
                busy={busy}
                onClose={() => setP07SheetOpen(false)}
                onConfirm={(mode, cardId) => {
                  if (mode === "visitor-item" && cardId) {
                    void handleAction({
                      type: "power.p07.stealVisitorItem",
                      cardId,
                      actionId: newActionId(),
                    });
                    return;
                  }
                  if (mode === "random-tile") {
                    void handleAction({
                      type: "power.p07.stealRandomTile",
                      actionId: newActionId(),
                    });
                  }
                }}
              />
            ) : null}

            {canUseInfraredGoggles &&
            visitorDraft?.type === "peek" ? (
              <PeekGogglesChoice
                checked={visitorDraft.useInfraredGoggles === true}
                title="本次 Peek 使用 Infrared Goggles？"
                detail="V13 会在服务器揭示任何板块前翻为背面；只有实际揭示 Diary 时才能取得一张未使用 Visitor Item card。"
                onChange={(checked) =>
                  setVisitorDraft((draft) =>
                    draft?.type === "peek"
                      ? {
                          ...draft,
                          useInfraredGoggles: checked,
                        }
                      : draft,
                  )
                }
              />
            ) : null}

            {canUseInfraredGoggles &&
            game.phase === "FORCED_PEEK" &&
            snapshot.forcedPeek?.status === "pending" &&
            !snapshot.pendingInfraredReward ? (
              <PeekGogglesChoice
                checked={useForcedPeekGoggles}
                title="强制 Peek 使用 Infrared Goggles？"
                detail="Open This 仍只执行一次 Peek。同房且目标含 Diary 时 V13 视为未结算并死亡；同房非 Diary 正常使用。"
                onChange={setUseForcedPeekGoggles}
              />
            ) : null}

            <div className="action-deck">
              <div className="selection-copy">
                <span>当前行动</span>
                <strong>
                  {game.phase === "VISITOR_NOISE_STEP"
                    ? snapshot.p08Binding?.status === "active" &&
                      snapshot.p08Binding.recipientPlayerId ===
                        game.currentVisitorId
                      ? `必避声音 ${snapshot.p08Binding.completedNoiseSuccesses}/2`
                      : selectedCard === null
                        ? "尚未选择卡牌"
                        : `第 ${selectedCard + 1} 张`
                    : game.phase === "VISITOR_MAIN_ACTION"
                      ? snapshot.p10State?.status === "active"
                        ? snapshot.board?.availableMoves.length
                          ? "P10：选择向 Living Room 的高亮房间"
                          : "P10：合法路线被阻塞"
                      : snapshot.pendingPeek
                        ? "处理暗格结果"
                        : snapshot.pendingReplacement
                          ? `逐项补位 ${snapshot.pendingReplacement.currentStep} / ${snapshot.pendingReplacement.totalSteps}`
                        : snapshot.pendingInfraredReward
                          ? "选择 V13 的未使用卡奖励"
                        : snapshot.safeAttempt
                          ? "输入 Safe 组合"
                          : snapshot.board?.mainActionUsed
                            ? "主动作已完成"
                            : visitorDraft
                              ? visitorActionDraftLabel(
                                  visitorDraft,
                                  snapshot,
                                )
                              : "选择移动、查看暗格或物品"
                      : game.phase === "P06_INTERRUPT_WINDOW"
                        ? snapshot.visitorAction
                          ? "等待箱女决定是否中断"
                          : "等待中断窗口"
                      : game.phase === "VISITOR_ACTION_DECLARED"
                        ? snapshot.visitorAction?.status === "resolved"
                          ? "已声明行动已结算"
                          : "已声明行动等待执行"
                      : game.phase === "VISITOR_ITEM_ANSWER"
                        ? snapshot.you.role === "hako-onna"
                          ? "选择 Visitor Item card 的私有回答"
                          : "等待箱女选择回答"
                      : game.phase === "FORCED_PEEK"
                        ? snapshot.forcedPeek?.status === "pending"
                          ? forcedPeekShadowId
                            ? shadowNumberLabel(forcedPeekShadowId)
                            : "选择当前房间 Shadow"
                          : "Open This 强制 Peek 已结算"
                      : game.phase === "FIRE_EXTINGUISHER_RESPONSE"
                        ? snapshot.fireExtinguisherResponse?.canRespond
                          ? "响应声音"
                          : "等待声音响应"
                      : game.phase === "GAME_OVER"
                        ? "本局已结束"
                        : snapshot.you.role === "hakobito"
                          ? "Hakobito 秘密行动"
                          : "箱女行动"}
                </strong>
              </div>
              {snapshot.you.canAct &&
              game.phase === "VISITOR_NOISE_STEP" ? (
                <>
                  <button
                    className="primary-button compact"
                    disabled={busy || selectedCard === null}
                    onClick={() =>
                      selectedCard !== null &&
                      void handleAction({
                        type: "noise.flip",
                        cardPosition: selectedCard,
                        actionId: newActionId(),
                      })
                    }
                  >
                    翻开
                  </button>
                  <button
                    className="secondary-button compact"
                    disabled={
                      busy || selectedCard === null || !game.noise.canPass
                    }
                    title={
                      game.noise.canPass
                        ? "取走牌并直接跳过回合"
                        : game.noise.passBlockedByRequiredNoise
                          ? "My Dear Mary 要求先完成本回合所需避噪"
                          : "已有 0 点杂音牌公开，不能跳过"
                    }
                    onClick={() =>
                      selectedCard !== null &&
                      void handleAction({
                        type: "noise.pass",
                        cardPosition: selectedCard,
                        actionId: newActionId(),
                      })
                    }
                  >
                    取走并跳过
                  </button>
                </>
              ) : snapshot.you.canAct &&
                game.phase === "VISITOR_MAIN_ACTION" ? (
                snapshot.pendingReplacement ? (
                  <span className="waiting-chip">
                    请完成当前补位 {snapshot.pendingReplacement.currentStep} /{" "}
                    {snapshot.pendingReplacement.totalSteps}
                  </span>
                ) : snapshot.pendingInfraredReward ? (
                  <span className="waiting-chip">
                    请先取得或放弃 V13 奖励
                  </span>
                ) : snapshot.pendingPeek ? (
                  <span className="waiting-chip">请处理暗格结果</span>
                ) : snapshot.board?.mainActionUsed ? (
                  <button
                    className="primary-button compact"
                    disabled={busy}
                    onClick={() =>
                      void handleAction({
                        type: "turn.endVisitor",
                        actionId: newActionId(),
                      })
                    }
                  >
                    结束访客回合
                  </button>
                ) : visitorDraft ? (
                  <>
                    <button
                      className="primary-button compact"
                      disabled={busy}
                      onClick={() =>
                        void handleAction({
                          type: "visitor.action.declare",
                          action: visitorDraft,
                          actionId: newActionId(),
                        })
                      }
                    >
                      声明行动
                    </button>
                    <button
                      className="secondary-button compact"
                      disabled={busy}
                      onClick={() =>
                        void handleAction({
                          type: "turn.endVisitor",
                          actionId: newActionId(),
                        })
                      }
                    >
                      结束回合
                    </button>
                  </>
                ) : (
                  <button
                    className="secondary-button compact"
                    disabled={busy}
                    onClick={() =>
                      void handleAction({
                        type: "turn.endVisitor",
                        actionId: newActionId(),
                      })
                    }
                  >
                    结束访客回合
                  </button>
                )
              ) : snapshot.you.canAct &&
                game.phase === "P06_INTERRUPT_WINDOW" ? (
                <span className="waiting-chip">
                  {snapshot.you.role === "hako-onna"
                    ? "在上方选择中断 Power，或结束中断窗口"
                    : "行动已公开声明，等待箱女决定"}
                </span>
              ) : snapshot.you.canAct &&
                game.phase === "VISITOR_ACTION_DECLARED" ? (
                snapshot.pendingReplacement ? (
                  <span className="waiting-chip">
                    请完成当前补位 {snapshot.pendingReplacement.currentStep} /{" "}
                    {snapshot.pendingReplacement.totalSteps}
                  </span>
                ) : snapshot.pendingInfraredReward ? (
                  <span className="waiting-chip">
                    请先取得或放弃 V13 奖励
                  </span>
                ) : snapshot.pendingPeek ? (
                  <span className="waiting-chip">请处理暗格结果</span>
                ) : snapshot.safeAttempt ? (
                  <span className="waiting-chip">请完成 Safe 组合</span>
                ) : snapshot.visitorAction?.status === "declared" ? (
                  <button
                    className="primary-button compact"
                    disabled={busy}
                    onClick={() =>
                      void handleAction({
                        type: "visitor.action.resolve",
                        actionId: newActionId(),
                      })
                    }
                  >
                    执行已声明行动
                  </button>
                ) : snapshot.board?.mainActionUsed ? (
                  <button
                    className="primary-button compact"
                    disabled={busy}
                    onClick={() =>
                      void handleAction({
                        type: "turn.endVisitor",
                        actionId: newActionId(),
                      })
                    }
                  >
                    结束访客回合
                  </button>
                ) : (
                  <span className="waiting-chip">等待服务器状态</span>
                )
              ) : game.phase === "VISITOR_ITEM_ANSWER" ? (
                <span className="waiting-chip">
                  {snapshot.you.role === "hako-onna"
                    ? "在上方私有回答界面选择合法答案"
                    : "等待箱女回答；其他玩家不会收到回答"}
                </span>
              ) : snapshot.you.canAct &&
                game.phase === "FORCED_PEEK" ? (
                snapshot.pendingReplacement ? (
                  <span className="waiting-chip">
                    请完成当前补位 {snapshot.pendingReplacement.currentStep} /{" "}
                    {snapshot.pendingReplacement.totalSteps}
                  </span>
                ) : snapshot.pendingInfraredReward ? (
                  <span className="waiting-chip">
                    请先取得或放弃 V13 奖励
                  </span>
                ) : snapshot.pendingPeek ? (
                  <span className="waiting-chip">请处理强制 Peek 结果</span>
                ) : snapshot.safeAttempt ? (
                  <span className="waiting-chip">请完成 Safe 组合</span>
                ) : snapshot.forcedPeek?.status === "pending" ? (
                  <button
                    className="danger-button compact"
                    disabled={busy || !forcedPeekShadowId}
                    onClick={() =>
                      forcedPeekShadowId &&
                      void handleAction({
                        type: "power.p06.peek",
                        shadowId: forcedPeekShadowId,
                        useInfraredGoggles: useForcedPeekGoggles,
                        actionId: newActionId(),
                      })
                    }
                  >
                    执行强制 Peek
                  </button>
                ) : (
                  <button
                    className="primary-button compact"
                    disabled={busy}
                    onClick={() =>
                      void handleAction({
                        type: "turn.endVisitor",
                        actionId: newActionId(),
                      })
                    }
                  >
                    结束访客回合
                  </button>
                )
              ) : snapshot.you.canAct && game.phase === "HAKO_TURN" ? (
                snapshot.hakoOnnaState ? (
                  <span className="waiting-chip">
                    当前：{hakoSubPhaseLabel(snapshot.hakoOnnaState.power.currentSubPhase)}
                  </span>
                ) : (
                  <span className="waiting-chip">
                    在上方完成移动或选择本轮不移动
                  </span>
                )
              ) : game.phase === "FIRE_EXTINGUISHER_RESPONSE" ? (
                <span className="waiting-chip">
                  {snapshot.fireExtinguisherResponse?.canRespond
                    ? "在上方选择使用或放弃响应"
                    : "等待合法持有者响应，不公开持有者身份"}
                </span>
              ) : (
                <span className="waiting-chip">
                  {game.phase === "GAME_OVER"
                    ? "游戏已结束"
                    : `等待 ${currentActor?.displayName ?? "当前玩家"}`}
                </span>
              )}
            </div>

            {game.phase === "VISITOR_NOISE_STEP" &&
            game.noise.passBlockedByZero ? (
              <p className="rule-note">
                数值 0 已经公开：本局不能再用取走杂音牌的方式跳过回合。
              </p>
            ) : null}
          </section>

          <aside className="log-panel">
            <p className="rail-title">房内记录</p>
            <ol>
              {[...snapshot.log].reverse().map((entry, index) => (
                <li key={`${snapshot.log.length - index}-${entry}`}>
                  {entry}
                </li>
              ))}
            </ol>
          </aside>
        </section>
      ) : null}
    </main>
  );
}

function HakoSetupStage({
  snapshot,
  preview,
  busy,
  onPreview,
  onCancelPreview,
  onAction,
}: {
  snapshot: RoomSnapshot;
  preview: HakoStartPreview | null;
  busy: boolean;
  onPreview: (roomId: string) => void;
  onCancelPreview: () => void;
  onAction: (action: GameActionPayload) => void;
}) {
  const board = snapshot.board;
  const setup = snapshot.setup;
  const isHako = snapshot.you.role === "hako-onna";
  const visitorSetup =
    setup?.status === "visitor-items" ? setup : null;
  return (
    <section className="setup-stage">
      <div className="setup-heading">
        <p className="eyebrow">
          SETUP
          {visitorSetup
            ? ` · STEP ${visitorSetup.stepNumber} / ${visitorSetup.totalSteps}`
            : isHako && setup?.status === "hako"
            ? ` · STEP ${setup.stepNumber} / ${setup.totalSteps}`
            : ""}
        </p>
        <h2>
          {visitorSetup
            ? "访客初始物品"
            : isHako && setup?.status === "hako"
            ? setupStepLabel(setup.step)
            : "箱女正在秘密布置"}
        </h2>
        <p>
          {visitorSetup
            ? visitorSetup.message
            : isHako && setup?.status === "hako"
            ? "设置只由服务器按顺序推进。当前步骤完成后才会出现下一步；所有选择都会在断线重连后恢复。"
            : "所有访客保持闭眼。这里只显示公开房间、GRUDGE、Shadow 位置名称和楼梯标记。"}
        </p>
      </div>

      <div className="setup-layout">
        <aside className="setup-players">
          <p className="rail-title">在场者</p>
          {snapshot.players.map((player) => (
            <div className="player-row" key={player.playerId}>
              <span
                className="presence-dot"
                data-online={player.connected}
              />
              <div>
                <strong>{player.displayName}</strong>
                <small>
                  {roleLabel(player.role)}
                  {player.playerId === snapshot.you.playerId
                    ? " · 你"
                    : ""}
                </small>
              </div>
            </div>
          ))}
        </aside>

        <div className="setup-table">
          {visitorSetup ? (
            <VisitorItemSetupPanel
              key={visitorSetup.currentChooserPlayerId ?? "visitor-items"}
              setup={visitorSetup}
              busy={busy}
              onAction={onAction}
            />
          ) : isHako && setup?.status === "hako" ? (
            <>
              <HakoSetupProgress current={setup.step} />
              <HakoSetupStepPanel
                key={setup.step}
                setup={setup}
                snapshot={snapshot}
                preview={preview}
                busy={busy}
                onPreview={onPreview}
                onCancelPreview={onCancelPreview}
                onAction={onAction}
              />
            </>
          ) : (
            <section className="setup-waiting" aria-live="polite">
              <span className="setup-eye" aria-hidden="true">
                ◉
              </span>
              <strong>访客闭眼等待</strong>
              <p>
                箱女正在秘密布置。完成全部设置前不会进入正常访客回合，
                也不会显示当前具体设置步骤。
              </p>
            </section>
          )}

          {board ? (
            <MapBoard
              board={board}
              canMove={false}
              busy={busy}
              visitorIds={[]}
              doorBarrier={null}
              screamRoomId={null}
              forcedLivingRoom={false}
              onMove={() => undefined}
              onPeek={() => undefined}
            />
          ) : null}
        </div>

        <aside className="log-panel setup-log">
          <p className="rail-title">房内记录</p>
          <ol>
            {[...snapshot.log].reverse().map((entry, index) => (
              <li key={`${snapshot.log.length - index}-${entry}`}>
                {entry}
              </li>
            ))}
          </ol>
        </aside>
      </div>
    </section>
  );
}

function VisitorItemSetupPanel({
  setup,
  busy,
  onAction,
}: {
  setup: VisitorItemSetupView;
  busy: boolean;
  onAction: (action: GameActionPayload) => void;
}) {
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);
  const [inspectedCard, setInspectedCard] = useState<{
    card: VisitorItemCardSnapshot;
    returnFocus: HTMLButtonElement;
  } | null>(null);
  const selectedCard =
    setup.remainingCards.find((card) => card.id === selectedCardId) ?? null;
  const poolModeLabel =
    setup.poolMode === "house-unused-pool"
      ? "私人房规：未选卡保留为 V13 未使用牌池"
      : "标准：未选卡移出游戏";
  const renderCardArt = (card: VisitorItemCardSnapshot) => {
    const asset = visitorItemCardAsset(card.id);
    return asset ? (
      <OptimizedImage
        src={asset}
        thumbnailSrc={visitorItemCardThumbnailAsset(card.id)}
        alt={`${visitorItemCardName(card)} 正面`}
        loading="lazy"
        width={320}
        height={480}
      />
    ) : (
      <span className="visitor-item-setup-placeholder" aria-hidden="true">
        {card.id}
      </span>
    );
  };

  return (
    <section className="visitor-item-setup" aria-live="polite">
      <div className="visitor-item-setup-heading">
        <p className="eyebrow">VISITOR ITEMS · PUBLIC SELECTION</p>
        <h3>每名访客依次公开选择一张基础物品</h3>
        <p>
          本节只使用 V01–V06。V07–V13 留在一边，不进入正式初始发牌。
          完成全部选择后，才会开始箱女秘密设置。
        </p>
        <div className="visitor-item-setup-meta">
          <span>{poolModeLabel}</span>
          {setup.currentChooserPosition ? (
            <strong>
              当前第 {setup.currentChooserPosition} / {setup.order.length} 名访客
            </strong>
          ) : null}
        </div>
      </div>

      <ol className="visitor-item-order" aria-label="公开选择顺序">
        {setup.order.map((entry, index) => (
          <li
            key={entry.playerId}
            className={
              entry.status === "choosing"
                ? "choosing"
                : entry.status === "completed"
                  ? "completed"
                  : "waiting"
            }
          >
            <span>{index + 1}</span>
            <div>
              <strong>{entry.playerName}</strong>
              <small>
                {entry.selectedCard
                  ? `已选择 ${visitorItemCardName(entry.selectedCard)}`
                  : entry.status === "choosing"
                    ? setup.currentChooserConnected
                      ? "正在选择"
                      : "等待重连"
                    : "等待"}
              </small>
            </div>
            {entry.selectedCard?.houseRule ? (
              <em className="house-rule-badge">私人房规</em>
            ) : null}
          </li>
        ))}
      </ol>

      <div className="visitor-item-remaining-heading">
        <h4>剩余基础 Visitor Item cards</h4>
        <span>{setup.remainingCards.length} 张</span>
      </div>
      <div className="visitor-item-setup-grid">
        {setup.remainingCards.map((card) => (
          <article
            className={`visitor-item-setup-card${
              selectedCardId === card.id ? " selected" : ""
            }`}
            key={card.id}
          >
            <button
              type="button"
              className="visitor-item-setup-card-art"
              aria-haspopup="dialog"
              aria-label={`查看 Visitor Item 候选 ${visitorItemCardName(card)}`}
              onClick={(event) =>
                setInspectedCard({
                  card,
                  returnFocus: event.currentTarget,
                })
              }
            >
              {renderCardArt(card)}
              <span>查看卡面</span>
            </button>
            <span className="visitor-item-setup-card-copy">
              <strong>{visitorItemCardName(card)}</strong>
              <small>{card.id} · 基础 Visitor Item</small>
              {card.houseRule ? (
                <em className="house-rule-badge">私人房规</em>
              ) : null}
            </span>
            {setup.canChoose ? (
              <button
                type="button"
                className="visitor-item-setup-select"
                aria-pressed={selectedCardId === card.id}
                disabled={busy}
                onClick={() => setSelectedCardId(card.id)}
              >
                {selectedCardId === card.id ? "已选择" : "选择此卡"}
              </button>
            ) : null}
          </article>
        ))}
      </div>

      {setup.canChoose ? (
        <div className="setup-step-actions">
          <span>
            {selectedCard
              ? `已选择 ${visitorItemCardName(selectedCard)}。`
              : "选择一张卡，再单独确认。"}
          </span>
          <button
            className="danger-button compact"
            type="button"
            disabled={busy || !selectedCard}
            onClick={() =>
              selectedCard &&
              onAction({
                type: "setup.visitorItem.choose",
                cardId:
                  selectedCard.id as Extract<
                    GameActionPayload,
                    { type: "setup.visitorItem.choose" }
                  >["cardId"],
                actionId: newActionId(),
              })
            }
          >
            {busy ? "服务器发牌中…" : "确认选择"}
          </button>
        </div>
      ) : (
        <p className="visitor-item-waiting">
          {setup.currentChooserConnected
            ? `等待 ${setup.currentChooserPlayerName ?? "当前访客"} 选择。`
            : `等待 ${setup.currentChooserPlayerName ?? "当前访客"} 重连后继续选择。`}
        </p>
      )}
      {inspectedCard ? (
        <CardInspectDialog
          content={visitorItemInspectContent(inspectedCard.card)}
          imageUrl={visitorItemCardAsset(inspectedCard.card.id)}
          status="初始 Visitor Item 候选"
          action={{
            label: "选择此卡",
            canUse: setup.canChoose,
            reason: setup.canChoose
              ? "选择只会更新本地候选，仍需在页面上单独点击“确认选择”才会提交服务器。"
              : "当前不是你的公开选择顺序，只能查看。",
            onSelect: () => {
              setSelectedCardId(inspectedCard.card.id);
              setInspectedCard(null);
            },
          }}
          busy={busy}
          onClose={() => setInspectedCard(null)}
          returnFocus={inspectedCard.returnFocus}
        />
      ) : null}
    </section>
  );
}

function HakoSetupProgress({ current }: { current: SetupSubPhase }) {
  const steps: SetupSubPhase[] = [
    "VISITOR_ITEMS",
    "SAFE_COMBINATION",
    "WEAKNESS",
    "BONES",
    "HAKO_START",
    "INITIAL_POWER",
  ];
  const currentIndex = steps.indexOf(current);
  return (
    <ol className="setup-progress" aria-label="箱女秘密设置进度">
      {steps.map((step, index) => (
        <li
          key={step}
          className={
            index < currentIndex
              ? "complete"
              : index === currentIndex
                ? "current"
                : "future"
          }
        >
          <span>{index + 1}</span>
          <strong>{setupStepShortLabel(step)}</strong>
        </li>
      ))}
    </ol>
  );
}

function HakoSetupStepPanel({
  setup,
  snapshot,
  preview,
  busy,
  onPreview,
  onCancelPreview,
  onAction,
}: {
  setup: HakoSetupView;
  snapshot: RoomSnapshot;
  preview: HakoStartPreview | null;
  busy: boolean;
  onPreview: (roomId: string) => void;
  onCancelPreview: () => void;
  onAction: (action: GameActionPayload) => void;
}) {
  const [safeNumbers, setSafeNumbers] = useState<number[]>([]);
  const [weaknessTileId, setWeaknessTileId] = useState<
    Extract<GameActionPayload, { type: "setup.weakness" }>["weaknessTileId"] | null
  >(null);
  const [bonesShadowId, setBonesShadowId] = useState<string | null>(null);
  const [initialPowerId, setInitialPowerId] = useState<string | null>(null);
  const [inspectedPower, setInspectedPower] = useState<{
    card: PowerCardSnapshot;
    returnFocus: HTMLButtonElement;
  } | null>(null);
  const roomLabel = (roomId: string) =>
    snapshot.board?.rooms.find((room) => room.roomId === roomId)?.name ??
    roomId;

  if (setup.step === "SAFE_COMBINATION") {
    return (
      <section className="setup-step-panel">
        <div className="setup-step-heading">
          <p className="eyebrow">SAFE · HAKO ONNA ONLY</p>
          <h3>秘密选择三张 Combination</h3>
          <p>
            三个数字互不相同，顺序无关。未选数字会在后续与 Diary、Item
            一起洗入 Shadow。
          </p>
        </div>
        <div className="safe-number-grid" role="group" aria-label="Safe 三数字">
          {setup.safeCombinationOptions.map((number) => {
            const selected = safeNumbers.includes(number);
            return (
              <button
                key={number}
                type="button"
                className={selected ? "selected" : ""}
                aria-pressed={selected}
                disabled={busy || (!selected && safeNumbers.length >= 3)}
                onClick={() =>
                  setSafeNumbers((current) =>
                    current.includes(number)
                      ? current.filter((candidate) => candidate !== number)
                      : current.length < 3
                        ? [...current, number]
                        : current,
                  )
                }
              >
                {number}
              </button>
            );
          })}
        </div>
        <div className="setup-step-actions">
          <span>已选 {safeNumbers.length} / 3</span>
          <button
            className="danger-button compact"
            type="button"
            disabled={busy || safeNumbers.length !== 3}
            onClick={() =>
              onAction({
                type: "setup.safeCombination",
                numbers: [
                  safeNumbers[0] ?? 0,
                  safeNumbers[1] ?? 0,
                  safeNumbers[2] ?? 0,
                ],
                actionId: newActionId(),
              })
            }
          >
            {busy ? "服务器设置中…" : "确认 Safe 密码"}
          </button>
        </div>
      </section>
    );
  }

  if (setup.step === "WEAKNESS") {
    return (
      <section className="setup-step-panel">
        <div className="setup-step-heading">
          <p className="eyebrow">WEAKNESS · HAKO ONNA ONLY</p>
          <h3>秘密选择真正弱点</h3>
          <p>
            选择恰好一张并放在 Hako Onna board 的 Weakness 槽；另外两张会与
            初始 Shadow 牌堆一起洗混。
          </p>
        </div>
        <div className="setup-card-choice-grid">
          {setup.weaknessOptions.map((tile) => (
            <button
              key={tile.id}
              type="button"
              className={weaknessTileId === tile.id ? "selected" : ""}
              aria-pressed={weaknessTileId === tile.id}
              disabled={busy}
              onClick={() => {
                if (isWeaknessTileId(tile.id)) {
                  setWeaknessTileId(tile.id);
                }
              }}
            >
              <StoryTileArt
                src={storyTileFrontAsset(tile.id)}
                alt={`${tile.displayName} Weakness 板块`}
                missingAlt={`${tile.displayName} Weakness 图片缺失`}
              />
              <strong>{tile.displayName}</strong>
              <small>真正弱点候选</small>
            </button>
          ))}
        </div>
        <div className="setup-step-actions">
          <span>
            {weaknessTileId
              ? "选中的弱点只保存在服务器与箱女私有快照中。"
              : "选择一张 Weakness。"}
          </span>
          <button
            className="danger-button compact"
            type="button"
            disabled={busy || !weaknessTileId}
            onClick={() =>
              weaknessTileId &&
              onAction({
                type: "setup.weakness",
                weaknessTileId,
                actionId: newActionId(),
              })
            }
          >
            {busy ? "服务器设置中…" : "确认真正弱点"}
          </button>
        </div>
      </section>
    );
  }

  if (setup.step === "BONES") {
    return (
      <section className="setup-step-panel">
        <div className="setup-step-heading">
          <p className="eyebrow">BONES · HAKO ONNA ONLY</p>
          <h3>秘密放置 Bones</h3>
          <p>
            可选择除 Safe 所在 Shadow 外的任意 Shadow。若目标已有板块，
            服务器会把原板块移到空 Shadow，再放入 Bones。
          </p>
        </div>
        <p className="setup-private-note">
          Safe Shadow 已由服务器排除；这里只显示合法目标。
        </p>
        <div className="setup-bones-grid">
          {setup.bonesCandidates.map((candidate) => (
            <button
              key={candidate.shadowId}
              type="button"
              className={
                bonesShadowId === candidate.shadowId ? "selected" : ""
              }
              aria-pressed={bonesShadowId === candidate.shadowId}
              disabled={busy}
              onClick={() => setBonesShadowId(candidate.shadowId)}
            >
              <span>{candidate.roomName}</span>
              <strong>{candidate.label ?? shadowNumberLabel(candidate.shadowId)}</strong>
              <small>{shadowNumberLabel(candidate.shadowId)}</small>
            </button>
          ))}
        </div>
        <div className="setup-step-actions">
          <span>
            {bonesShadowId
              ? `已选 ${roomLabel(
                  setup.bonesCandidates.find(
                    (candidate) => candidate.shadowId === bonesShadowId,
                  )?.roomId ?? "",
                )}。`
              : "选择一个合法 Shadow。"}
          </span>
          <button
            className="danger-button compact"
            type="button"
            disabled={busy || !bonesShadowId}
            onClick={() =>
              bonesShadowId &&
              onAction({
                type: "setup.bones",
                shadowId: bonesShadowId,
                actionId: newActionId(),
              })
            }
          >
            {busy ? "服务器设置中…" : "确认 Bones 位置"}
          </button>
        </div>
      </section>
    );
  }

  if (setup.step === "HAKO_START") {
    return (
      <HakoStartSetupPanel
        snapshot={snapshot}
        preview={preview}
        busy={busy}
        onPreview={onPreview}
        onCancelPreview={onCancelPreview}
        onChoose={(roomId, shadowId, tileId) => {
          onCancelPreview();
          onAction({
            type: "setup.hakoStart.choose",
            roomId,
            shadowId,
            tileId,
            actionId: newActionId(),
          });
        }}
      />
    );
  }

  return (
    <section className="setup-step-panel">
      <div className="setup-step-heading">
        <p className="eyebrow">INITIAL POWER · HAKO ONNA ONLY</p>
        <h3>从三张私有候选选择初始手牌</h3>
        <p>
          P04 Moving Things 在开局明确不可选。两张未选牌会洗回牌堆，
          Time of Despair 随后放到牌堆底部。
        </p>
      </div>
      <div className="setup-power-grid">
        {setup.initialPowerCandidates.map((card) => {
          const disabled =
            setup.initialPowerDisabledCardIds.includes(card.id);
          return (
            <article
              key={card.id}
              className={`setup-power-card${
                initialPowerId === card.id ? " selected" : ""
              }${disabled ? " unavailable" : ""}`}
            >
              <button
                type="button"
                className="power-card-inspect-trigger"
                aria-haspopup="dialog"
                aria-label={`查看初始 Power 候选 ${card.officialName}`}
                onClick={(event) =>
                  setInspectedPower({
                    card,
                    returnFocus: event.currentTarget,
                  })
                }
              >
                <PowerCardHeading
                  card={card}
                  unlockedPowerCount={0}
                />
              </button>
              <p>{card.officialText}</p>
              <button
                type="button"
                className="setup-power-choice"
                aria-pressed={initialPowerId === card.id}
                disabled={busy || disabled}
                onClick={() => setInitialPowerId(card.id)}
              >
                {disabled ? "开局不可选 · P04" : "选择为初始手牌"}
              </button>
            </article>
          );
        })}
      </div>
      <div className="setup-step-actions">
        <span>
          {initialPowerId
            ? "确认后进入正常游戏阶段。"
            : "选择一张非 P04 候选。"}
        </span>
        <button
          className="danger-button compact"
          type="button"
          disabled={busy || !initialPowerId}
          onClick={() =>
            initialPowerId &&
            onAction({
              type: "setup.initialPower",
              cardId: initialPowerId,
              actionId: newActionId(),
            })
          }
        >
          {busy ? "服务器设置中…" : "确认初始 Power"}
        </button>
      </div>
      {inspectedPower ? (
        <CardInspectDialog
          content={powerInspectContent(inspectedPower.card)}
          imageUrl={visiblePowerCardAsset(inspectedPower.card.id)}
          status={powerInitialCandidateStatus(
            inspectedPower.card,
            setup.initialPowerDisabledCardIds.includes(
              inspectedPower.card.id,
            ),
          )}
          onClose={() => setInspectedPower(null)}
          returnFocus={inspectedPower.returnFocus}
        />
      ) : null}
    </section>
  );
}

function HakoStartSetupPanel({
  snapshot,
  preview,
  busy,
  onPreview,
  onCancelPreview,
  onChoose,
}: {
  snapshot: RoomSnapshot;
  preview: HakoStartPreview | null;
  busy: boolean;
  onPreview: (roomId: string) => void;
  onCancelPreview: () => void;
  onChoose: (roomId: string, shadowId: string, tileId: string) => void;
}) {
  const [selected, setSelected] = useState<{
    shadowId: string;
    tileId: string;
  } | null>(null);
  const board = snapshot.board;
  const setup = snapshot.hakoStartSetup;

  useEffect(() => {
    setSelected(null);
  }, [preview?.roomId]);

  if (!board || !setup) {
    return null;
  }

  if (!preview) {
    return (
      <section className="hako-start-panel">
        <div className="hako-start-panel-head">
          <div>
            <p className="eyebrow">HAKO ONNA ONLY</p>
            <h3>选择一个 GRUDGE 房间</h3>
          </div>
          <span>预览不会广播</span>
        </div>
        <div className="grudge-room-options">
          {setup.candidateRoomIds.map((roomId) => {
            const room = board.rooms.find(
              (candidate) => candidate.roomId === roomId,
            );
            return (
              <button
                key={roomId}
                type="button"
                disabled={busy}
                onClick={() => onPreview(roomId)}
              >
                <span className="grudge-stamp">GRUDGE</span>
                <strong>{room?.name ?? roomId}</strong>
                <small>查看该房间全部 Shadow 中的真实板块</small>
              </button>
            );
          })}
        </div>
      </section>
    );
  }

  return (
    <section className="hako-start-panel">
      <div className="hako-start-panel-head">
        <div>
          <p className="eyebrow">PRIVATE SETUP PREVIEW</p>
          <h3>{preview.roomName}</h3>
        </div>
        <button
          className="text-button"
          type="button"
          disabled={busy}
          onClick={onCancelPreview}
        >
          返回房间选择
        </button>
      </div>
      <p className="setup-private-note">
        以下板块只对你可见。选择一个非空 Shadow 中的板块；它会进入
        LOCATION，Hako Onna 随后进入同一 Shadow。
      </p>
      <div className="setup-shadow-grid">
        {preview.shadows.map((shadow) => {
          const index = shadow.shadowId.split("-shadow-")[1] ?? "";
          const selectable = shadow.tiles.length > 0;
          return (
            <article
              className={`setup-shadow-card${
                selected?.shadowId === shadow.shadowId
                  ? " selected"
                  : ""
              }`}
              key={shadow.shadowId}
            >
              <span className="setup-shadow-id">
                Shadow {index}
              </span>
              <strong>
                {shadow.label ?? `Shadow ${index}`}
              </strong>
              {shadow.labelVerification === "pending" ? (
                <small>位置名称待确认</small>
              ) : null}
              {selectable ? (
                <div className="setup-tile-options">
                  {shadow.tiles.map((tile) => {
                    const isSelected =
                      selected?.shadowId === shadow.shadowId &&
                      selected.tileId === tile.id;
                    return (
                      <button
                        type="button"
                        key={tile.id}
                        className={isSelected ? "selected" : ""}
                        disabled={busy}
                        aria-pressed={isSelected}
                        onClick={() =>
                          setSelected({
                            shadowId: shadow.shadowId,
                            tileId: tile.id,
                          })
                        }
                      >
                        <StoryTileArt
                          src={storyTileFrontAsset(tile.id)}
                          alt={`${tile.displayName} 正面`}
                          missingAlt={`${tile.displayName} 正面图片缺失`}
                        />
                        <span>{tile.displayName}</span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <span className="setup-shadow-empty">空 Shadow</span>
              )}
            </article>
          );
        })}
      </div>
      <div className="setup-confirm">
        <p>
          {selected
            ? "选择已就绪。确认后服务器会原子移动板块并放置 Hako Onna。"
            : "先选择一个非空 Shadow 中的板块。"}
        </p>
        <button
          className="danger-button compact"
          type="button"
          disabled={busy || !selected}
          onClick={() =>
            selected &&
            onChoose(
              preview.roomId,
              selected.shadowId,
              selected.tileId,
            )
          }
        >
          {busy ? "服务器设置中…" : "确认秘密起点"}
        </button>
      </div>
    </section>
  );
}

function HakoTurnPanel({
  state,
  board,
  p04Preview,
  p10Used,
  busy,
  onScream,
  onAdvance,
  onSet,
  onTakeBack,
  onActivate,
  onEnd,
  onPreview,
  onCancelPreview,
  onP04Preview,
  onP04CancelPreview,
  onP04Resolve,
  onMove,
}: {
  state: HakoTurnView;
  board: PublicBoardView;
  p04Preview: P04RoomPreview | null;
  p10Used: boolean;
  busy: boolean;
  onScream: () => void;
  onAdvance: () => void;
  onSet: (cardId: string, slot: "left" | "right") => void;
  onTakeBack: (cardId: string) => void;
  onActivate: (cardId: string, doorLinkId?: string) => void;
  onEnd: () => void;
  onPreview: (roomId: string) => void;
  onCancelPreview: () => void;
  onP04Preview: (roomId: string) => void;
  onP04CancelPreview: () => void;
  onP04Resolve: (
    roomId: string,
    moves: Array<{
      sourceShadowId: string;
      tileId: string;
      targetShadowId: string;
    }>,
    flipFaceDown: string[],
  ) => void;
  onMove: (
    preview: HakoMovePreview,
    shadowId: string,
    flipFaceDown: string[],
  ) => void;
}) {
  const power = state.power;
  const [barrierPower, setBarrierPower] =
    useState<PowerCardSnapshot | null>(null);
  const [inspectedPower, setInspectedPower] = useState<{
    card: PowerCardSnapshot;
    status: string;
    returnFocus: HTMLButtonElement;
  } | null>(null);
  const roomLabel = (roomId: string) =>
    board.rooms.find((room) => room.roomId === roomId)?.name ?? roomId;

  return (
    <section className="hako-console power-console" aria-label="箱女 Power 回合控制台">
      <div className="hako-console-head">
        <div>
          <p className="eyebrow">HAKO ONNA ONLY · TURN {power.turnNumber}</p>
          <h3>{hakoSubPhaseLabel(power.currentSubPhase)}</h3>
          <strong>
            {roomLabel(state.currentRoomId)} · {power.unlockedPowerIds.length} 个已解锁 Power
          </strong>
        </div>
        <span>
          牌堆 {power.drawPileCount} · 手牌 {power.hand.length}
        </span>
      </div>

      {state.locationTiles.length > 0 ? (
        <section className="hako-location">
          <p className="eyebrow">LOCATION · 仅箱女可见</p>
          <div>
            {state.locationTiles.map((entry) => (
              <article key={`${entry.tile.id}-${entry.faceUp}`}>
                <StoryTileArt
                  src={storyTileFrontAsset(entry.tile.id)}
                  alt={`${entry.tile.displayName} 正面`}
                  missingAlt={`${entry.tile.displayName} 正面图片缺失`}
                />
                <span>
                  <strong>{entry.tile.displayName}</strong>
                  <small>{entry.faceUp ? "正面" : "背面"}</small>
                </span>
              </article>
            ))}
          </div>
        </section>
      ) : (
        <p className="hako-location-empty">
          LOCATION 当前为空。
        </p>
      )}

      <HakoSubPhaseTrack current={power.currentSubPhase} />

      {power.pendingP04 ? (
        <P04RearrangePanel
          state={state}
          board={board}
          preview={p04Preview}
          busy={busy}
          onPreview={onP04Preview}
          onCancelPreview={onP04CancelPreview}
          onResolve={onP04Resolve}
        />
      ) : null}

      {!power.pendingP04 && power.currentSubPhase === "SCREAM" ? (
        <div className="power-phase-card">
          <p>
            按规则书第 16 页，Scream 会向所有访客公开你所在的具体房间，
            但不会公开 Shadow。随后抽取一张 Power，并按 Diary 解锁情况处理。
          </p>
          <div className="power-phase-actions">
            <button
              className="danger-button compact"
              type="button"
              disabled={busy || power.screamUsed}
              onClick={onScream}
            >
              {busy ? "处理中…" : "Scream 并抽 Power"}
            </button>
            <button
              className="secondary-button compact"
              type="button"
              disabled={busy}
              onClick={onAdvance}
            >
              跳过 Scream
            </button>
          </div>
          {power.lastScream ? (
            <div className="power-private-result">
              <strong>{roomLabel(power.lastScream.roomId)}</strong>
              <span>
                {power.lastScream.drawnCard
                  ? `抽到 ${power.lastScream.drawnCard.officialName} · ${screamOutcomeLabel(power.lastScream.outcome)}`
                  : screamOutcomeLabel(power.lastScream.outcome)}
              </span>
              {power.lastScream.drawnCard ? (
                <button
                  type="button"
                  className="text-button power-result-inspect"
                  aria-haspopup="dialog"
                  aria-label={`查看 Scream 抽到的 Power ${power.lastScream.drawnCard.officialName}`}
                  onClick={(event) =>
                    setInspectedPower({
                      card: power.lastScream!.drawnCard!,
                      status: screamOutcomeLabel(power.lastScream!.outcome),
                      returnFocus: event.currentTarget,
                    })
                  }
                >
                  查看抽到的卡
                </button>
              ) : null}
              {power.lastScream.bonusCards.length > 0 ? (
                <div className="power-result-links">
                  <small>Time of Despair 额外入手：</small>
                  {power.lastScream.bonusCards.map((card) => (
                    <button
                      key={card.id}
                      type="button"
                      className="text-button"
                      aria-haspopup="dialog"
                      aria-label={`查看额外获得的 Power ${card.officialName}`}
                      onClick={(event) =>
                        setInspectedPower({
                          card,
                          status: "Time of Despair 额外获得",
                          returnFocus: event.currentTarget,
                        })
                      }
                    >
                      {card.officialName}
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}

      {!power.pendingP04 && power.currentSubPhase === "POWER_SET" ? (
        <div className="power-phase-card">
          <p>
            本次子阶段只能二选一：从手牌设置一张 Power，或收回一张已设置
            Power。完成后自动进入 Activate。
          </p>
          <PowerSetSlots
            slots={power.setPowers}
            busy={busy}
            mode="take-back"
            unlockedPowerCount={power.unlockedPowerIds.length}
            onTakeBack={onTakeBack}
            onInspect={(card, slot, returnFocus) =>
              setInspectedPower({
                card,
                status: powerSidebarStatus(card, `set-${slot}`),
                returnFocus,
              })
            }
          />
          <div className="power-hand">
            <p className="power-section-title">私有手牌</p>
            {power.hand.length > 0 ? (
              power.hand.map((card) => (
                <article
                  className={`power-card${
                    card.id === "P10" && p10Used ? " power-card-used" : ""
                  }`}
                  key={card.id}
                >
                  <PowerCardHeading
                    card={card}
                    unlockedPowerCount={power.unlockedPowerIds.length}
                    onInspect={(returnFocus) =>
                      setInspectedPower({
                        card,
                        status: powerSidebarStatus(card, "hand", {
                          usedThisGame: card.id === "P10" && p10Used,
                        }),
                        returnFocus,
                      })
                    }
                  />
                  <p>{card.officialText}</p>
                  <div className="power-card-actions">
                    <button
                      type="button"
                      disabled={
                        busy ||
                        power.setPowers.left !== null ||
                        (card.id === "P10" && p10Used)
                      }
                      onClick={() => onSet(card.id, "left")}
                    >
                      设置到左槽
                    </button>
                    <button
                      type="button"
                      disabled={
                        busy ||
                        power.setPowers.right !== null ||
                        (card.id === "P10" && p10Used)
                      }
                      onClick={() => onSet(card.id, "right")}
                    >
                      设置到右槽
                    </button>
                  </div>
                  {card.id === "P10" && p10Used ? (
                    <small className="power-card-used-note">
                      本局已经使用；卡牌保留在手中，服务器禁止再次设置或激活。
                    </small>
                  ) : null}
                </article>
              ))
            ) : (
              <p className="power-empty">手牌为空。</p>
            )}
          </div>
          <div className="power-phase-actions">
            <button
              className="secondary-button compact"
              type="button"
              disabled={busy}
              onClick={onAdvance}
            >
              不设置，进入 Activate
            </button>
          </div>
        </div>
      ) : null}

      {!power.pendingP04 && power.currentSubPhase === "POWER_ACTIVATE" ? (
        <div className="power-phase-card">
          <p>
            规则书第 18 页允许本回合激活已设置的两张 Power 1–4。P04
            会先进入私密房间重排，完成后再继续其他 Power 或进入 Move。
          </p>
          <PowerSetSlots
            slots={power.setPowers}
            busy={busy}
            mode="activate"
            unlockedPowerCount={power.unlockedPowerIds.length}
            onInspect={(card, slot, returnFocus) =>
              setInspectedPower({
                card,
                status: powerSidebarStatus(card, `set-${slot}`),
                returnFocus,
              })
            }
            onActivate={(cardId) => {
              const card =
                power.setPowers.left?.id === cardId
                  ? power.setPowers.left
                  : power.setPowers.right;
              if (card?.id === "P03") {
                if (power.p03BlockedThisTurn || !power.doorBarrierOptions.length) {
                  return;
                }
                setBarrierPower(card);
                return;
              }
              onActivate(cardId);
            }}
            p03Blocked={power.p03BlockedThisTurn}
          />
          {power.activatedPowerIds.length > 0 ? (
            <p className="power-activation-note">
              已激活：
              {power.activatedPowerIds
                .map((cardId) =>
                  cardId === "P01"
                    ? "Close to You"
                    : cardId === "P02"
                      ? "I Will Reach You"
                      : cardId === "P03"
                        ? "Locked Door"
                        : "Moving Things",
                )
                .join("、")}
            </p>
          ) : null}
          <div className="power-phase-actions">
            <button
              className="secondary-button compact"
              type="button"
              disabled={busy}
              onClick={onAdvance}
            >
              进入 Move
            </button>
          </div>
        </div>
      ) : null}

      {!power.pendingP04 && power.currentSubPhase === "MOVE" ? (
        <div className="power-phase-card power-move-phase">
          <div className="power-movement-summary">
            <strong>
              移动 {state.movesUsed} / {state.moveLimit}
            </strong>
            <span>
              {power.activatedPowerIds.includes("P01")
                ? "Close to You：可选择同楼层任意房间。"
                : "只能选择同房间或门、内部门、楼梯相连的房间。"}
            </span>
          </div>
          <SecretMovePanel
            roleLabel="HAKO ONNA ONLY"
            currentRoomId={state.currentRoomId}
            currentShadowId={state.currentShadowId}
            legalRoomIds={state.legalRoomIds}
            canMove={state.canMove}
            moveUsed={state.moveUsed}
            movesUsed={state.movesUsed}
            moveLimit={state.moveLimit}
            ready={false}
            preview={state.preview}
            board={board}
            busy={busy}
            completedText={
              state.movesUsed >= state.moveLimit
                ? "本次移动次数已用完"
                : "本回合仍可继续移动"
            }
            notice={
              state.allHakobitoReady
                ? null
                : "等待所有 Hakobito 完成本回合行动后，才能结束箱女回合。"
            }
            onPreview={onPreview}
            onCancelPreview={onCancelPreview}
            onMove={onMove}
          />
          <div className="power-phase-actions">
            <button
              className="secondary-button compact"
              type="button"
              disabled={busy || state.hakoMoveFinished}
              onClick={onAdvance}
            >
              {state.hakoMoveFinished ? "移动阶段已完成" : "完成移动阶段"}
            </button>
          </div>
        </div>
      ) : null}

      {!power.pendingP04 && power.currentSubPhase === "HAKO_TURN_END" ? (
        <div className="power-phase-card">
          <p>
            {state.allHakobitoReady
              ? "所有 Hakobito 已完成行动，可以结束箱女回合。"
              : "仍在等待 Hakobito 完成或声明本轮不移动。"}
          </p>
          <button
            className="danger-button compact"
            type="button"
            disabled={busy || !state.allHakobitoReady}
            onClick={onEnd}
          >
            结束箱女回合并重置杂音
          </button>
        </div>
      ) : null}

      {barrierPower ? (
        <DoorBarrierSheet
          options={power.doorBarrierOptions}
          rooms={board.rooms}
          busy={busy}
          onClose={() => setBarrierPower(null)}
          onConfirm={(linkId) => {
            onActivate(barrierPower.id, linkId);
            setBarrierPower(null);
          }}
        />
      ) : null}
      {inspectedPower ? (
        <CardInspectDialog
          content={powerInspectContent(inspectedPower.card)}
          imageUrl={visiblePowerCardAsset(inspectedPower.card.id)}
          status={inspectedPower.status}
          onClose={() => setInspectedPower(null)}
          returnFocus={inspectedPower.returnFocus}
        />
      ) : null}
    </section>
  );
}

function P04RearrangePanel({
  state,
  board,
  preview,
  busy,
  onPreview,
  onCancelPreview,
  onResolve,
}: {
  state: HakoTurnView;
  board: PublicBoardView;
  preview: P04RoomPreview | null;
  busy: boolean;
  onPreview: (roomId: string) => void;
  onCancelPreview: () => void;
  onResolve: (
    roomId: string,
    moves: Array<{
      sourceShadowId: string;
      tileId: string;
      targetShadowId: string;
    }>,
    flipFaceDown: string[],
  ) => void;
}) {
  const pending = state.power.pendingP04;
  const [selectedTile, setSelectedTile] = useState<{
    sourceShadowId: string;
    tileId: string;
  } | null>(null);
  const [moves, setMoves] = useState<
    Array<{
      sourceShadowId: string;
      tileId: string;
      targetShadowId: string;
    }>
  >([]);
  const [flipFaceDown, setFlipFaceDown] = useState<string[]>([]);

  useEffect(() => {
    setSelectedTile(null);
    setMoves([]);
    setFlipFaceDown([]);
  }, [preview?.roomId]);

  if (!pending) {
    return null;
  }

  const roomLabel = (roomId: string) =>
    board.rooms.find((room) => room.roomId === roomId)?.name ?? roomId;
  const shadowNumber = (shadowId: string) =>
    shadowId.includes("-suitcase-")
      ? "Suitcase"
      : (shadowId.split("-shadow-")[1] ?? shadowId);
  const movedTileIds = new Set(moves.map((move) => move.tileId));
  const selectedTargets = selectedTile
    ? preview?.shadows.filter(
        (shadow) => shadow.shadowId !== selectedTile.sourceShadowId,
      ) ?? []
    : [];

  return (
    <section className="p04-panel" aria-label="Moving Things 私密重排">
      <div className="p04-panel-head">
        <div>
          <p className="eyebrow">P04 · MOVING THINGS · HAKO ONNA ONLY</p>
          <h3>
            {pending.stage === "PENDING_P04_ROOM"
              ? "选择一个房间"
              : preview
                ? roomLabel(preview.roomId)
                : "正在恢复私密预览"}
          </h3>
          <p>
            官方规则允许查看任意一个房间。板块只能移到同一房间内的其他
            Shadow；可以同时把正面板块翻回背面。访客不会收到房间、板块或草稿。
          </p>
        </div>
        {pending.stage === "PENDING_P04_REARRANGE" ? (
          <button
            className="text-button"
            type="button"
            disabled={busy}
            onClick={onCancelPreview}
          >
            取消预览
          </button>
        ) : null}
      </div>

      {pending.stage === "PENDING_P04_ROOM" ? (
        <div className="p04-room-grid">
          {board.rooms.map((room) => (
            <button
              key={room.roomId}
              type="button"
              disabled={busy}
              onClick={() => onPreview(room.roomId)}
            >
              <span>PRIVATE ROOM</span>
              <strong>{room.name}</strong>
              <small>查看全部 Shadow 与真实板块</small>
            </button>
          ))}
        </div>
      ) : null}

      {pending.stage === "PENDING_P04_REARRANGE" && !preview ? (
        <p className="p04-loading">服务器正在恢复该房间的私密预览…</p>
      ) : null}

      {preview ? (
        <>
          <div className="p04-help">
            <strong>移动流程</strong>
            <span>先点一个板块，再点目标 Shadow；手机上无需拖拽。</span>
          </div>

          {selectedTile ? (
            <div className="p04-target-builder" aria-live="polite">
              <span>
                已选{" "}
                {preview.shadows
                  .flatMap((shadow) => shadow.tiles)
                  .find((tile) => tile.tile.id === selectedTile.tileId)?.tile
                  .displayName ?? "板块"}
              </span>
              <div>
                {selectedTargets.map((shadow) => (
                  <button
                    key={shadow.shadowId}
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setMoves((current) => [
                        ...current,
                        {
                          sourceShadowId: selectedTile.sourceShadowId,
                          tileId: selectedTile.tileId,
                          targetShadowId: shadow.shadowId,
                        },
                      ]);
                      setSelectedTile(null);
                    }}
                  >
                    移至 {shadow.label ?? `Shadow ${shadowNumber(shadow.shadowId)}`}
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          <div className="p04-shadow-grid">
            {preview.shadows.map((shadow) => (
              <article className="p04-shadow-card" key={shadow.shadowId}>
                <div className="p04-shadow-heading">
                  <span>Shadow {shadowNumber(shadow.shadowId)}</span>
                  <strong>
                    {shadow.label ?? `Shadow ${shadowNumber(shadow.shadowId)}`}
                  </strong>
                  {shadow.labelVerification === "pending" ? (
                    <small>位置名称待确认</small>
                  ) : null}
                </div>
                {shadow.tiles.length > 0 ? (
                  <div className="p04-tile-list">
                    {shadow.tiles.map((entry) => {
                      const selected =
                        selectedTile?.sourceShadowId === shadow.shadowId &&
                        selectedTile.tileId === entry.tile.id;
                      const alreadyMoved = movedTileIds.has(entry.tile.id);
                      return (
                        <button
                          key={entry.tile.id}
                          type="button"
                          className={selected ? "selected" : ""}
                          disabled={busy || alreadyMoved}
                          aria-pressed={selected}
                          onClick={() =>
                            setSelectedTile({
                              sourceShadowId: shadow.shadowId,
                              tileId: entry.tile.id,
                            })
                          }
                        >
                          <StoryTileArt
                            src={storyTileFrontAsset(entry.tile.id)}
                            alt={`${entry.tile.displayName} 正面`}
                            missingAlt={`${entry.tile.displayName} 正面图片缺失`}
                          />
                          <span>{entry.tile.displayName}</span>
                          <small>
                            {entry.faceUp ? "正面" : "背面"}
                            {alreadyMoved ? " · 已计划移动" : ""}
                          </small>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <span className="p04-shadow-empty">空 Shadow</span>
                )}
              </article>
            ))}
          </div>

          {moves.length > 0 ? (
            <section className="p04-draft">
              <p className="eyebrow">待提交移动 · 尚未改变棋盘</p>
              {moves.map((move, index) => (
                <div key={`${move.tileId}-${index}`}>
                  <span>
                    {shadowNumber(move.sourceShadowId)} →{" "}
                    {shadowNumber(move.targetShadowId)} ·{" "}
                    {preview.shadows
                      .flatMap((shadow) => shadow.tiles)
                      .find((entry) => entry.tile.id === move.tileId)?.tile
                      .displayName ?? move.tileId}
                  </span>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      setMoves((current) =>
                        current.filter((_, candidate) => candidate !== index),
                      )
                    }
                  >
                    撤销
                  </button>
                </div>
              ))}
            </section>
          ) : null}

          <fieldset className="p04-flip-list">
            <legend>可翻回背面的正面板块</legend>
            {preview.shadows.some((shadow) =>
              shadow.tiles.some((entry) => entry.faceUp),
            ) ? (
              preview.shadows.flatMap((shadow) =>
                shadow.tiles
                  .filter((entry) => entry.faceUp)
                  .map((entry) => (
                    <label key={entry.tile.id}>
                      <input
                        type="checkbox"
                        checked={flipFaceDown.includes(entry.tile.id)}
                        disabled={busy}
                        onChange={(event) =>
                          setFlipFaceDown((current) =>
                            event.target.checked
                              ? [...current, entry.tile.id]
                              : current.filter(
                                  (tileId) => tileId !== entry.tile.id,
                                ),
                          )
                        }
                      />
                      <span>
                        {entry.tile.displayName} · Shadow{" "}
                        {shadowNumber(shadow.shadowId)}
                      </span>
                    </label>
                  )),
              )
            ) : (
              <p>该房间目前没有正面板块。</p>
            )}
          </fieldset>

          <div className="p04-confirm">
            <p>
              {moves.length} 次移动，{flipFaceDown.length} 个翻面。
              可以零操作并直接确认；非法组合会让整次操作失败。
            </p>
            <button
              className="danger-button compact"
              type="button"
              disabled={busy}
              onClick={() => onResolve(preview.roomId, moves, flipFaceDown)}
            >
              {busy ? "服务器结算中…" : "确认 Moving Things"}
            </button>
          </div>
        </>
      ) : null}
    </section>
  );
}

function PowerSetSlots({
  slots,
  busy,
  mode,
  p03Blocked = false,
  unlockedPowerCount,
  onTakeBack,
  onActivate,
  onInspect,
}: {
  slots: HakoTurnView["power"]["setPowers"];
  busy: boolean;
  mode: "take-back" | "activate";
  p03Blocked?: boolean;
  unlockedPowerCount: number;
  onTakeBack?: (cardId: string) => void;
  onActivate?: (cardId: string) => void;
  onInspect?: (
    card: PowerCardSnapshot,
    slot: "left" | "right",
    returnFocus: HTMLButtonElement,
  ) => void;
}) {
  return (
    <div className="power-slot-row">
      {(["left", "right"] as const).map((slot) => {
        const card = slots[slot];
        return (
          <article className="power-slot" key={slot}>
            <span className="power-slot-label">
              SET POWER · {slot === "left" ? "左" : "右"}
            </span>
            {card ? (
              <>
                <PowerCardHeading
                  card={card}
                  unlockedPowerCount={unlockedPowerCount}
                  {...(onInspect
                    ? {
                        onInspect: (returnFocus: HTMLButtonElement) =>
                          onInspect(card, slot, returnFocus),
                      }
                    : {})}
                />
                <p>{card.officialText}</p>
                <button
                  type="button"
                  disabled={
                    busy ||
                    (mode === "activate" &&
                      card.id === "P03" &&
                      p03Blocked) ||
                    (mode === "activate" &&
                      (card.id === "P05" ||
                        card.id === "P09" ||
                        card.id === "P06" ||
                        card.id === "P07" ||
                        card.id === "P08" ||
                        card.id === "P10"))
                  }
                  onClick={() =>
                    mode === "take-back"
                      ? onTakeBack?.(card.id)
                      : onActivate?.(card.id)
                  }
                >
                  {mode === "take-back"
                    ? "收回手牌"
                    : card.id === "P06"
                      ? "访客回合中断"
                      : card.id === "P07"
                        ? "访客回合中断"
                      : card.id === "P08"
                        ? "访客回合中断"
                      : card.id === "P10"
                        ? "访客回合中断"
                      : card.id === "P05"
                        ? "Made Noise 自动"
                      : card.id === "P09"
                        ? "Passive · 设置后持续生效"
                    : card.id === "P03" && p03Blocked
                      ? "连续回合禁用"
                      : card.effectStatus !== "implemented"
                        ? "尝试激活（待实现）"
                        : "激活 Power"}
                </button>
              </>
            ) : (
              <span className="power-slot-empty">空槽</span>
            )}
          </article>
        );
      })}
    </div>
  );
}

function PowerCardHeading({
  card,
  unlockedPowerCount,
  onInspect,
}: {
  card: PowerCardSnapshot;
  unlockedPowerCount: number;
  onInspect?: (returnFocus: HTMLButtonElement) => void;
}) {
  const content = (
    <>
      <div>
        <span>
          {card.officialNumber} · PRINT {card.printedNumber}
        </span>
        <strong>{card.officialName}</strong>
      </div>
      <em
        className={`power-status status-${card.effectStatus}`}
        title={card.unlocked ? "对应 Diary 已解锁" : "对应 Diary 尚未解锁"}
      >
        {card.effectStatus === "implemented"
          ? unlockedPowerCount >= card.requiredUnlockedPowers
            ? "READY"
            : `NEEDS ${card.requiredUnlockedPowers}`
          : card.effectStatus.toUpperCase()}
      </em>
    </>
  );
  return onInspect ? (
    <button
      type="button"
      className="power-card-heading power-card-inspect-trigger"
      aria-haspopup="dialog"
      aria-label={`查看 Power ${card.officialName}`}
      onClick={(event) => onInspect(event.currentTarget)}
    >
      {content}
    </button>
  ) : (
    <div className="power-card-heading">{content}</div>
  );
}

function StolenItemsPanel({
  item,
}: {
  item: RoomSnapshot["hakoStolenItem"];
}) {
  return (
    <section className="stolen-items-panel" aria-label="Stolen Items">
      <div>
        <p className="eyebrow">STOLEN ITEMS · 仅箱女可见</p>
        <h3>I Want Her 槽位</h3>
      </div>
      <strong>{item ? stolenItemLabel(item) : "空"}</strong>
    </section>
  );
}

function P07InterruptResultPanel({
  result,
  players,
}: {
  result: NonNullable<RoomSnapshot["lastP07Interrupt"]>;
  players: RoomSnapshot["players"];
}) {
  const interrupted = players.find(
    (player) => player.playerId === result.interruptedPlayerId,
  );
  return (
    <section className="p07-result-panel" aria-live="polite">
      <p className="eyebrow">I WANT HER · 中断已结算</p>
      <h3>{interrupted?.displayName ?? "一名访客"}的原行动已取消</h3>
      <p>{result.message}</p>
      {result.stolenItem ? (
        <div className="p07-result-objects">
          <span>
            新抢取
            <strong>{stolenItemLabel(result.stolenItem)}</strong>
          </span>
          <span>
            返还给被中断访客
            <strong>
              {result.returnedItem
                ? stolenItemLabel(result.returnedItem)
                : "无（原槽为空）"}
            </strong>
          </span>
        </div>
      ) : null}
    </section>
  );
}

function P08StatusPanel({
  binding,
  players,
  viewerId,
  currentVisitorId,
}: {
  binding: NonNullable<RoomSnapshot["p08Binding"]>;
  players: RoomSnapshot["players"];
  viewerId: string;
  currentVisitorId: string | null;
}) {
  const recipient = players.find(
    (player) => player.playerId === binding.recipientPlayerId,
  );
  const isRecipient = binding.recipientPlayerId === viewerId;
  const isCurrent = binding.recipientPlayerId === currentVisitorId;
  const stateIcon = p08BindingUiAsset(binding);
  return (
    <section
      className={`p08-binding-panel status-${binding.status}`}
      aria-live="polite"
    >
      <div>
        <p className="eyebrow">
          {stateIcon ? <UiIcon id={stateIcon} size={54} /> : null}
          MY DEAR MARY · 面朝上
        </p>
        <h3>{recipient?.displayName ?? "一名访客"}受到 P08 绑定</h3>
        <p>{binding.message}</p>
      </div>
      <div className="p08-progress" aria-label="额外避噪进度">
        <span>{isCurrent ? "本回合避噪" : "每回合要求"}</span>
        <strong>
          {isCurrent ? binding.completedNoiseSuccesses : 0}
          <small> / {binding.requiredNoiseSuccesses}</small>
        </strong>
        <em>
          {binding.maryLinkStatus === "stolen"
            ? "Mary 已被抢走，双避噪仍继续"
            : isRecipient
              ? "Doll Mary 已锁定"
              : isCurrent
                ? "第一次成功后仍需继续"
                : "轮到其回合时重新计数"}
        </em>
      </div>
    </section>
  );
}

function P08InterruptResultPanel({
  result,
  players,
}: {
  result: NonNullable<RoomSnapshot["lastP08Interrupt"]>;
  players: RoomSnapshot["players"];
}) {
  const recipient = players.find(
    (player) => player.playerId === result.recipientPlayerId,
  );
  const stateIcon = p08InterruptUiAsset(result);
  return (
    <section className="p08-result-panel" aria-live="polite">
      <p className="eyebrow">
        <UiIcon id={stateIcon} size={54} />
        MY DEAR MARY · 中断已结算
      </p>
      <h3>
        {result.outcome === "bound"
          ? `${recipient?.displayName ?? "一名访客"}收到 P08`
          : "没有持有 Mary 的访客"}
      </h3>
      <p>{result.message}</p>
      <div className="p08-result-meta">
        <span>
          <UiIcon id="status-confirmed" size={18} />
          服务器已确认
        </span>
        <span>实体卡：{result.cardLocation === "recipient" ? "接收者面前" : "箱女手牌"}</span>
        <span>
          原行动：
          {result.originalActionCancelled
            ? "已取消"
            : result.originalActionState === "paused-for-required-noise"
              ? "暂停，待额外避噪"
              : "未取消，可重新评估"}
        </span>
      </div>
    </section>
  );
}

function P10StatusPanel({
  state,
  players,
  chain,
}: {
  state: NonNullable<RoomSnapshot["p10State"]>;
  players: RoomSnapshot["players"];
  chain: RoomSnapshot["interruptChain"];
}) {
  const trigger = players.find(
    (player) => player.playerId === state.triggeredByPlayerId,
  );
  const completedBy = players.find(
    (player) => player.playerId === state.completedByPlayerId,
  );
  const stateIcon = p10StatusUiAsset(state);
  return (
    <section
      className={`p10-status-panel status-${state.status}`}
      aria-live="polite"
      aria-label="The Phone Rings 状态"
    >
      <div className="p10-status-copy">
        <p className="eyebrow">
          <UiIcon id={stateIcon} size={58} />
          THE PHONE RINGS ·{" "}
          {state.status === "active"
            ? "持续生效"
            : state.status === "complete"
              ? "已经结束"
              : "尚未使用"}
        </p>
        <h3>
          {state.status === "active"
            ? "所有访客必须向 Living Room 移动"
            : state.status === "inactive"
              ? "尚未触发，访客保持普通行动"
            : state.completedAtActivation
              ? "激活时已有人到达 Living Room"
            : `${completedBy?.displayName ?? "一名访客"}到达 Living Room`}
        </h3>
        <p>{state.message}</p>
        <small>
          使用时机：{trigger?.displayName ?? "箱女"}在访客公开声明后的中断窗口使用。
          本局已经消耗，不能再次设置或生效。
        </small>
        {chain.length > 0 ? (
          <div className="interrupt-chain" aria-label="P10 中断链">
            <span>最近中断顺序</span>
            {chain.map((entry, index) => (
              <strong key={`${entry.cardId}-${entry.actionId}`}>
                {index + 1}. {interruptPowerLabel(entry.cardId)}
              </strong>
            ))}
          </div>
        ) : null}
      </div>
      <div className="p10-status-target">
        <span>本局状态</span>
        <strong>{state.usedThisGame ? "USED" : "READY"}</strong>
        <em>
          {state.status === "active"
            ? "目标房间"
            : state.status === "complete"
              ? "结束条件已满足"
              : "尚未激活"}
        </em>
        <b>{state.targetRoomName}</b>
      </div>
    </section>
  );
}

function P07StealSheet({
  items,
  canStealItem,
  canStealTile,
  stolenItem,
  busy,
  onClose,
  onConfirm,
}: {
  items: VisitorItemCardSnapshot[];
  canStealItem: boolean;
  canStealTile: boolean;
  stolenItem: RoomSnapshot["hakoStolenItem"];
  busy: boolean;
  onClose: () => void;
  onConfirm: (
    mode: "visitor-item" | "random-tile",
    cardId?: string,
  ) => void;
}) {
  const [mode, setMode] = useState<
    "visitor-item" | "random-tile"
  >(canStealItem ? "visitor-item" : "random-tile");
  const [cardId, setCardId] = useState<string | null>(
    items[0]?.id ?? null,
  );
  const canConfirm =
    (mode === "visitor-item" && canStealItem && cardId !== null) ||
    (mode === "random-tile" && canStealTile);

  return (
    <div className="power-sheet-backdrop">
      <section
        className="power-sheet p07-sheet"
        role="dialog"
        aria-modal="true"
        aria-label="I Want Her 抢取方式"
      >
        <div className="power-sheet-head">
          <div>
            <p className="eyebrow">I WANT HER · 仅箱女可见</p>
            <h3>选择抢取方式</h3>
            <p>
              物品牌可指定公开卡；故事板块必须由服务器随机抽取。
              当前槽位中的对象会在成功结算后交给被中断访客。
            </p>
          </div>
          <button className="text-button" type="button" onClick={onClose}>
            取消
          </button>
        </div>

        <div className="p07-current-slot">
          <span>当前 STOLEN ITEMS</span>
          <strong>{stolenItem ? stolenItemLabel(stolenItem) : "空"}</strong>
        </div>

        <div className="p07-mode-grid">
          <button
            type="button"
            className={mode === "visitor-item" ? "selected" : ""}
            aria-pressed={mode === "visitor-item"}
            disabled={!canStealItem}
            onClick={() => setMode("visitor-item")}
          >
            <strong>抢一张 Visitor Item card</strong>
            <span>
              {canStealItem
                ? "从被中断访客当前持有的公开物品牌中选择。"
                : "该访客当前没有可抢的 Visitor Item card。"}
            </span>
          </button>
          <button
            type="button"
            className={mode === "random-tile" ? "selected" : ""}
            aria-pressed={mode === "random-tile"}
            disabled={!canStealTile}
            onClick={() => setMode("random-tile")}
          >
            <strong>随机抽取一张故事板块</strong>
            <span>
              {canStealTile
                ? "由服务器从该访客私有持有中随机选择，不显示候选。"
                : "该访客当前没有可随机抢取的故事板块。"}
            </span>
          </button>
        </div>

        {mode === "visitor-item" ? (
          <div className="p07-card-options">
            {items.map((item) => (
              <button
                type="button"
                key={item.id}
                className={cardId === item.id ? "selected" : ""}
                aria-pressed={cardId === item.id}
                onClick={() => setCardId(item.id)}
              >
                <span>{item.id}</span>
                <strong>{visitorItemCardName(item)}</strong>
              </button>
            ))}
          </div>
        ) : (
          <p className="p07-random-note">
            随机结果只会在结算后向箱女和被中断访客显示。
          </p>
        )}

        <button
          className="danger-button compact"
          type="button"
          disabled={busy || !canConfirm}
          onClick={() => onConfirm(mode, cardId ?? undefined)}
        >
          {busy ? "服务器结算中…" : "确认使用 I Want Her"}
        </button>
      </section>
    </div>
  );
}

function DoorBarrierSheet({
  options,
  rooms,
  busy,
  onClose,
  onConfirm,
}: {
  options: DoorBarrierCandidate[];
  rooms: MapRoomSnapshot[];
  busy: boolean;
  onClose: () => void;
  onConfirm: (linkId: string) => void;
}) {
  const [selectedLinkId, setSelectedLinkId] = useState<string | null>(
    options[0]?.linkId ?? null,
  );
  const roomLabel = (roomId: string) =>
    rooms.find((room) => room.roomId === roomId)?.name ?? roomId;
  return (
    <div className="power-sheet-backdrop">
      <section className="power-sheet" role="dialog" aria-modal="true">
        <div className="power-sheet-head">
          <div>
            <p className="eyebrow">LOCKED DOOR · 仅箱女可见</p>
            <h3>选择放置 Door Barrier 的门</h3>
            <p>楼梯不能放置 Door Barrier。具体连接由服务器重新校验。</p>
          </div>
          <button className="text-button" type="button" onClick={onClose}>
            取消
          </button>
        </div>
        <div className="door-barrier-options">
          {options.map((option) => (
            <button
              key={option.linkId}
              type="button"
              className={selectedLinkId === option.linkId ? "selected" : ""}
              aria-pressed={selectedLinkId === option.linkId}
              onClick={() => setSelectedLinkId(option.linkId)}
            >
              <span>
                {roomLabel(option.fromRoomId)} ↔ {roomLabel(option.toRoomId)}
              </span>
              <small>
                {option.kind === "internal" ? "房间内部门" : "房间间门"}
              </small>
            </button>
          ))}
        </div>
        <button
          className="danger-button compact"
          type="button"
          disabled={busy || !selectedLinkId}
          onClick={() => selectedLinkId && onConfirm(selectedLinkId)}
        >
          放置 Door Barrier
        </button>
      </section>
    </div>
  );
}

function HakoPublicProgress({
  table,
  scream,
  rooms,
}: {
  table: NonNullable<RoomSnapshot["powerTable"]>;
  scream: RoomSnapshot["lastScream"];
  rooms: MapRoomSnapshot[];
}) {
  const roomLabel = (roomId: string) =>
    rooms.find((room) => room.roomId === roomId)?.name ?? roomId;
  return (
    <section className="hako-public-progress" aria-label="箱女公开回合进度">
      <HakoSubPhaseTrack
        current={table.currentSubPhase ?? "SCREAM"}
        compact
      />
      <div className="hako-public-meta">
        <span>SET POWER 槽：{table.filledSetPowerSlots} / 2</span>
        {table.secretPowerPending ? (
          <span className="secret-power-public">
            箱女正在处理秘密 Power，完成后才会进入公开移动。
          </span>
        ) : null}
        {scream ? <span>Scream：{scream.roomName}</span> : null}
        {table.doorBarrier ? (
          <span className="door-barrier-public">
            Door Barrier：
            {roomLabel(table.doorBarrier.fromRoomId)} ↔{" "}
            {roomLabel(table.doorBarrier.toRoomId)}
          </span>
        ) : null}
      </div>
    </section>
  );
}

function ScreamEventBanner({
  scream,
}: {
  scream: RoomSnapshot["lastScream"];
}) {
  const presentation = screamPresentation(scream);
  const bannerRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!presentation) {
      return;
    }
    const frame = window.requestAnimationFrame(() => {
      bannerRef.current?.scrollIntoView({
        block: "start",
        behavior: window.matchMedia(
          "(prefers-reduced-motion: reduce)",
        ).matches
          ? "auto"
          : "smooth",
      });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [presentation?.headline, presentation?.roomName]);

  if (!presentation) {
    return null;
  }
  return (
    <section
      ref={bannerRef}
      className="scream-event-banner"
      role="status"
      aria-live="polite"
      aria-atomic="true"
      aria-label={presentation.announcement}
    >
      <span className="scream-event-mark" aria-hidden="true">
        {presentation.headline}
      </span>
      <div>
        <strong>{presentation.roomName}</strong>
        <p>{presentation.detail}</p>
      </div>
    </section>
  );
}

function VisitorActionStatusPanel({
  snapshot,
  busy,
  onInterrupt,
  onDecline,
  onOpenP07,
  onP08Interrupt,
  onP10Interrupt,
}: {
  snapshot: RoomSnapshot;
  busy: boolean;
  onInterrupt: () => void;
  onDecline: () => void;
  onOpenP07: () => void;
  onP08Interrupt: () => void;
  onP10Interrupt: () => void;
}) {
  const game = snapshot.game;
  const declaration = snapshot.visitorAction;
  const forced = snapshot.forcedPeek;
  if (
    !game ||
    (!declaration &&
      game.phase !== "P06_INTERRUPT_WINDOW" &&
      game.phase !== "VISITOR_ITEM_ANSWER" &&
      game.phase !== "FORCED_PEEK")
  ) {
    return null;
  }
  const actor = snapshot.players.find(
    (player) => player.playerId === declaration?.playerId,
  );
  const hakoDecision =
    snapshot.you.canAct &&
    snapshot.you.role === "hako-onna" &&
    game.phase === "P06_INTERRUPT_WINDOW";
  const canInterrupt = game.allowedActions.includes(
    "power.p06.interrupt",
  );
  const canUseP07 =
    game.allowedActions.includes("power.p07.stealVisitorItem") ||
    game.allowedActions.includes("power.p07.stealRandomTile");
  const canUseP08 = game.allowedActions.includes("power.p08.interrupt");
  const canUseP10 = game.allowedActions.includes("power.p10.interrupt");
  const isInterruptedVisitor =
    forced?.playerId === snapshot.you.playerId;

  return (
    <section
      className={`visitor-action-panel phase-${game.phase.toLowerCase()}`}
      aria-live="polite"
    >
      <div className="visitor-action-panel-copy">
        <p className="eyebrow">
          {game.phase === "P06_INTERRUPT_WINDOW"
            ? "VISITOR ACTION · INTERRUPT POWER"
            : game.phase === "VISITOR_ITEM_ANSWER"
              ? "DOWSING ROD / OUIJA BOARD · PRIVATE ANSWER"
            : game.phase === "FORCED_PEEK"
              ? "OPEN THIS · 强制调查"
              : "DECLARED ACTION"}
        </p>
        <h3>
          {game.phase === "P06_INTERRUPT_WINDOW"
            ? "等待箱女决定是否中断"
            : game.phase === "VISITOR_ITEM_ANSWER"
              ? "箱女正在准备私有回答"
            : game.phase === "FORCED_PEEK"
              ? "你的行动被 Open This 中断"
              : declaration?.status === "resolved"
                ? "声明行动已结算"
                : "声明行动尚未结算"}
        </h3>
        {declaration ? (
          <p>
            <strong>{actor?.displayName ?? "一名访客"}</strong>
            {" · "}
            {visitorActionViewLabel(declaration)}
          </p>
        ) : null}
        <small>
          {game.phase === "P06_INTERRUPT_WINDOW"
            ? snapshot.interruptChain.length > 0
              ? "第一张中断 Power 已结算；若另一张 Set Power 仍有合法目标，可以继续使用。完成后由箱女结束中断窗口。"
              : "目标已经公开。若没有适用的中断 Power，服务器会自动关闭窗口并继续结算。"
            : game.phase === "VISITOR_ITEM_ANSWER"
              ? snapshot.you.role === "hako-onna"
                ? "真实答案、P09 可选范围与最终提交均由服务器校验。普通玩家只会看到问题正在等待回答。"
                : "回答结果只发送给物品使用者；公开日志不会记录真实楼层、Yes/No 或谎言标记。"
            : game.phase === "FORCED_PEEK" && forced?.status === "pending"
              ? isInterruptedVisitor
                ? "只能在自己当前房间选择有板块的 Shadow。原 Move、Peek 或物品行动不会执行。"
                : "等待被中断访客选择其当前房间中的一个 Shadow。具体结果不会发送给你。"
              : declaration?.message ?? ""}
        </small>
        {snapshot.interruptChain.length > 0 ? (
          <div className="interrupt-chain" aria-label="已结算中断链">
            <span>中断顺序</span>
            {snapshot.interruptChain.map((entry, index) => (
              <strong key={`${entry.cardId}-${entry.actionId}`}>
                {index + 1}. {interruptPowerLabel(entry.cardId)}
              </strong>
            ))}
          </div>
        ) : null}
      </div>

      {hakoDecision ? (
        <div className="visitor-action-panel-actions">
          {canInterrupt ? (
            <button
              className="danger-button compact"
              type="button"
              disabled={busy}
              onClick={onInterrupt}
            >
              使用 Open This
            </button>
          ) : null}
          {canUseP07 ? (
            <button
              className="danger-button compact"
              type="button"
              disabled={busy}
              onClick={onOpenP07}
            >
              使用 I Want Her
            </button>
          ) : null}
          {canUseP08 ? (
            <button
              className="danger-button compact"
              type="button"
              disabled={busy}
              onClick={onP08Interrupt}
            >
              使用 My Dear Mary
            </button>
          ) : null}
          {canUseP10 ? (
            <button
              className="danger-button compact"
              type="button"
              disabled={busy}
              onClick={onP10Interrupt}
            >
              使用 The Phone Rings
            </button>
          ) : null}
          <button
            className="secondary-button compact"
            type="button"
            disabled={busy}
            onClick={onDecline}
          >
            {snapshot.interruptChain.length > 0 ? "结束中断链" : "不中断"}
          </button>
        </div>
      ) : (
        <span className="visitor-action-waiting">
          {game.phase === "P06_INTERRUPT_WINDOW"
            ? "等待中断窗口关闭"
            : game.phase === "VISITOR_ITEM_ANSWER"
              ? snapshot.you.role === "hako-onna"
                ? "在私有回答界面提交答案"
                : "等待箱女选择"
            : game.phase === "FORCED_PEEK" && forced?.status === "pending"
              ? "等待被中断访客选择"
              : "按行动区继续"}
        </span>
      )}
    </section>
  );
}

function visitorActionViewLabel(
  declaration: NonNullable<RoomSnapshot["visitorAction"]>,
): string {
  const target = declaration.shadowLabel
    ? declaration.shadowId?.includes("-suitcase-")
      ? `Suitcase · ${declaration.shadowLabel}`
      : `Shadow ${declaration.shadowId?.split("-shadow-")[1] ?? ""} · ${declaration.shadowLabel}`
    : declaration.shadowId
      ? shadowNumberLabel(declaration.shadowId)
      : null;
  if (declaration.kind === "move") {
    return `声明移动到 ${declaration.roomName}`;
  }
  if (declaration.kind === "peek") {
    return `声明查看 ${declaration.roomName} 的 ${target ?? "一个 Shadow"}${
      declaration.useInfraredGoggles
        ? "，并使用 Infrared Goggles"
        : ""
    }`;
  }
  if (declaration.storyItemId) {
    return `声明使用 ${declaration.itemName ?? "Strange Charm"}，选择${
      declaration.setPowerSlot === "left" ? "左侧" : "右侧"
    } Set Power 槽`;
  }
  if (declaration.visitorItemCardId) {
    return declaration.visitorItemCardId === "V03"
      ? `声明使用 Ouija Board 询问 ${declaration.roomName}`
      : declaration.visitorItemCardId === "V10"
        ? `声明使用 Ventriloquist Doll 检查 ${declaration.roomName}`
        : `声明使用 ${declaration.itemName ?? declaration.visitorItemCardId}`;
  }
  return `声明使用 ${declaration.itemName ?? "物品"} 对 ${declaration.roomName} 的 ${target ?? "一个 Shadow"}`;
}

function interruptPowerLabel(cardId: "P06" | "P07" | "P08" | "P10") {
  return cardId === "P06"
    ? "Open This"
    : cardId === "P07"
      ? "I Want Her"
      : cardId === "P08"
        ? "My Dear Mary"
        : "The Phone Rings";
}

function visitorActionDraftLabel(
  action: VisitorDeclaredAction,
  snapshot: RoomSnapshot,
): string {
  if (action.type === "move") {
    const room = snapshot.board?.rooms.find(
      (candidate) => candidate.roomId === action.roomId,
    );
    return room ? `移动到 ${room.name}` : "已选择移动目标";
  }
  if (action.type === "useVisitorItem") {
    if (action.cardId === "V01") {
      return action.request.kind === "smartphone-set-power"
        ? `使用 Smartphone 查看${action.request.slot === "left" ? "左" : "右"}侧 Set Power`
        : "使用 Smartphone 查看一张不透明手牌";
    }
    if (action.cardId === "V02") {
      return "使用 Dowsing Rod 询问箱女所在楼层";
    }
    if (action.cardId === "V03") {
      const roomId =
        action.request.kind === "ouija-board"
          ? action.request.roomId
          : null;
      return `使用 Ouija Board 询问 ${
        snapshot.board?.rooms.find((room) => room.roomId === roomId)?.name ??
        "所选房间"
      }`;
    }
    if (action.cardId === "V04") {
      const roomId =
        action.request.kind === "camera" ? action.request.roomId : null;
      return `使用 Camera 检查 ${
        snapshot.board?.rooms.find((room) => room.roomId === roomId)?.name ??
        "所选房间"
      }`;
    }
    if (action.cardId === "V05") {
      return "使用 Flashlight 私密查看当前房间的一个 Shadow";
    }
    if (action.cardId === "V06") {
      return "使用 Crowbar 移除当前房间相邻的 Door Barrier";
    }
    if (action.cardId === "V07") {
      return "使用 Letter from the Black Dream 将 Time of Despair 移到牌堆底部";
    }
    if (action.cardId === "V10") {
      const roomId =
        action.request.kind === "ventriloquist-doll"
          ? action.request.roomId
          : null;
      return `使用 Ventriloquist Doll 检查 ${
        snapshot.board?.rooms.find((room) => room.roomId === roomId)?.name ??
        "所选房间"
      }`;
    }
    return "使用 Suitcase 在当前房间创建额外 Shadow";
  }
  if (action.type === "useStoryItem") {
    return `使用 Strange Charm 选择${
      action.target.slot === "left" ? "左侧" : "右侧"
    } Set Power 槽`;
  }
  const shadow = snapshot.board?.shadows.find(
    (candidate) => candidate.shadowId === action.shadowId,
  );
  const room = snapshot.board?.rooms.find(
    (candidate) => candidate.roomId === shadow?.roomId,
  );
  const shadowLabel = shadow?.label
    ? `${shadowNumberLabel(action.shadowId)} · ${shadow.label}`
    : shadowNumberLabel(action.shadowId);
  if (action.type === "peek") {
    return `查看 ${room?.name ?? "当前房间"} 的 ${shadowLabel}${
      action.useInfraredGoggles ? "，使用 Infrared Goggles" : ""
    }`;
  }
  const itemName =
    snapshot.yourItems.find((tile) => tile.id === action.itemId)
      ?.displayName ?? "物品";
  return `使用 ${itemName} 对 ${room?.name ?? "当前房间"} 的 ${shadowLabel}`;
}

function visitorItemCardName(card: VisitorItemCardSnapshot): string {
  return (
    card.houseRule?.houseRuleName ??
    card.officialName ??
    `${card.id} · 官方内容 pending`
  );
}

function stolenItemLabel(
  item: NonNullable<RoomSnapshot["hakoStolenItem"]>,
): string {
  return item.kind === "visitor-item"
    ? `Visitor Item card · ${visitorItemCardName(item.card)}`
    : `故事板块 · ${item.tile.displayName}`;
}

function HakoSubPhaseTrack({
  current,
  compact = false,
}: {
  current: HakoTurnSubPhase;
  compact?: boolean;
}) {
  const phases: HakoTurnSubPhase[] = [
    "SCREAM",
    "POWER_SET",
    "POWER_ACTIVATE",
    "MOVE",
    "HAKO_TURN_END",
  ];
  const currentIndex = phases.indexOf(current);
  return (
    <ol className={`hako-subphase-track${compact ? " compact" : ""}`}>
      {phases.map((phase, index) => (
        <li
          key={phase}
          className={
            index < currentIndex
              ? "complete"
              : index === currentIndex
                ? "current"
                : "future"
          }
        >
          <span>{index + 1}</span>
          <strong>{hakoSubPhaseLabel(phase)}</strong>
        </li>
      ))}
    </ol>
  );
}

function HakobitoTurnPanel({
  state,
  board,
  subPhase,
  busy,
  onPreview,
  onCancelPreview,
  onMove,
  onFinish,
}: {
  state: HakobitoTurnView;
  board: PublicBoardView;
  subPhase: HakoTurnSubPhase | null;
  busy: boolean;
  onPreview: (roomId: string) => void;
  onCancelPreview: () => void;
  onMove: (
    preview: HakoMovePreview,
    shadowId: string,
    flipFaceDown: string[],
  ) => void;
  onFinish: () => void;
}) {
  if (state.status === "eliminated") {
    return (
      <section
        className="hako-console hakobito-eliminated-panel"
        aria-label="Hakobito 已被危险物品消除"
      >
        <p className="eyebrow">HAKOBITO ELIMINATED · 永久旁观</p>
        <h3>你的 Hakobito 已被危险物品消除</h3>
        <p>{state.message}</p>
        <p className="hako-waiting-note">
          你不再拥有移动、预览或结束行动权限，也不会阻塞箱女结束回合。
          你仍然跟随箱女阵营的最终胜负。
        </p>
      </section>
    );
  }

  return (
    <SecretMovePanel
      roleLabel="HAKOBITO ONLY"
      currentRoomId={state.currentRoomId}
      currentShadowId={state.currentShadowId}
      legalRoomIds={state.legalRoomIds}
      canMove={state.canMove}
      moveUsed={state.moveUsed}
      ready={state.ready}
      preview={state.preview}
      board={board}
      busy={busy}
      completedText={
        state.moveUsed ? "本次移动已完成" : "本轮选择不移动"
      }
      notice={
        subPhase === "MOVE"
          ? null
          : "等待箱女完成 Scream、Set Power 与 Activate Power。"
      }
      onPreview={onPreview}
      onCancelPreview={onCancelPreview}
      onMove={onMove}
      onFinish={onFinish}
    />
  );
}

function SecretMovePanel({
  roleLabel,
  currentRoomId,
  currentShadowId,
  legalRoomIds,
  canMove,
  moveUsed,
  movesUsed = moveUsed ? 1 : 0,
  moveLimit = 1,
  ready,
  preview,
  board,
  busy,
  completedText,
  notice,
  onPreview,
  onCancelPreview,
  onMove,
  onFinish,
}: {
  roleLabel: string;
  currentRoomId: string;
  currentShadowId: string;
  legalRoomIds: string[];
  canMove: boolean;
  moveUsed: boolean;
  movesUsed?: number;
  moveLimit?: number;
  ready: boolean;
  preview: HakoMovePreview | null;
  board: PublicBoardView;
  busy: boolean;
  completedText: string;
  notice?: string | null;
  onPreview: (roomId: string) => void;
  onCancelPreview: () => void;
  onMove: (
    preview: HakoMovePreview,
    shadowId: string,
    flipFaceDown: string[],
  ) => void;
  onFinish?: () => void;
}) {
  const [selectedShadowId, setSelectedShadowId] = useState<string | null>(
    null,
  );
  const [flipFaceDown, setFlipFaceDown] = useState<string[]>([]);

  useEffect(() => {
    setSelectedShadowId(null);
    setFlipFaceDown([]);
  }, [preview?.roomId]);

  const roomLabel = (roomId: string) =>
    board.rooms.find((room) => room.roomId === roomId)?.name ?? roomId;
  const shadowNumber = (shadowId: string) =>
    shadowId.includes("-suitcase-")
      ? "Suitcase"
      : (shadowId.split("-shadow-")[1] ?? shadowId);
  const shadowLabel = (shadowId: string) =>
    board.shadows.find((shadow) => shadow.shadowId === shadowId)?.label ??
    null;
  const faceUpTiles =
    preview?.shadows.flatMap((shadow) =>
      shadow.faceUp
        ? shadow.tiles.map((tile) => ({ ...tile, shadowId: shadow.shadowId }))
        : [],
    ) ?? [];

  return (
    <section className="hako-console" aria-label={`${roleLabel} 秘密移动控制台`}>
      <div className="hako-console-head">
        <div>
          <p className="eyebrow">{roleLabel} · 秘密移动</p>
          <h3>你的位置</h3>
          <strong>
            {roomLabel(currentRoomId)} · Shadow{" "}
            {shadowNumber(currentShadowId)}
          </strong>
        </div>
        <span className={moveUsed || ready ? "hako-move-used" : ""}>
          {ready
            ? completedText
            : moveUsed
              ? `${completedText} · ${movesUsed}/${moveLimit}`
              : `本回合可移动 ${moveLimit} 次`}
        </span>
      </div>

      {notice ? <p className="hako-waiting-note">{notice}</p> : null}

      {canMove && !moveUsed && !ready && !preview ? (
        <div className="hako-target-list">
          <p>选择要私下查看的房间。预览不会公开，也不会改变棋盘。</p>
          {legalRoomIds.map((roomId) => (
            <button
              key={roomId}
              type="button"
              className={
                roomId === currentRoomId ? "current" : undefined
              }
              disabled={busy}
              onClick={() => onPreview(roomId)}
            >
              <span>{roomLabel(roomId)}</span>
              <small>
                {roomId === currentRoomId ? "当前房间" : "直接相连"}
              </small>
            </button>
          ))}
          {onFinish ? (
            <button
              className="hako-finish-without-move"
              type="button"
              disabled={busy}
              onClick={onFinish}
            >
              <span>本轮不移动</span>
              <small>保持当前位置并完成本次 Hakobito 行动</small>
            </button>
          ) : null}
        </div>
      ) : null}

      {preview ? (
        <div className="hako-preview">
          <div className="hako-preview-head">
            <div>
              <p className="eyebrow">PRIVATE PREVIEW</p>
              <h3>{roomLabel(preview.roomId)}</h3>
            </div>
            <button
              className="text-button"
              type="button"
              disabled={busy}
              onClick={onCancelPreview}
            >
              取消预览
            </button>
          </div>

          <div className="hako-shadow-grid">
            {preview.shadows.map((shadow) => (
              <button
                key={shadow.shadowId}
                type="button"
                className={[
                  "hako-shadow-option",
                  selectedShadowId === shadow.shadowId ? "selected" : "",
                ]
                  .filter(Boolean)
                  .join(" ")}
                disabled={busy}
                aria-pressed={selectedShadowId === shadow.shadowId}
                onClick={() => setSelectedShadowId(shadow.shadowId)}
              >
                <span className="hako-shadow-label">
                  Shadow {shadowNumber(shadow.shadowId)}
                  {shadowLabel(shadow.shadowId)
                    ? ` · ${shadowLabel(shadow.shadowId)}`
                    : ""}
                  {shadow.faceUp ? " · 正面" : ""}
                </span>
                {shadow.tiles.length > 0 ? (
                  <span className="hako-shadow-tiles">
                    {shadow.tiles.map((tile) => (
                      <span
                        className={`hako-shadow-tile category-${tile.category}`}
                        key={tile.id}
                      >
                        <StoryTileArt
                          src={storyTileFrontAsset(tile.id)}
                          alt={`${tile.displayName} 正面`}
                          missingAlt={`${tile.displayName} 正面图片缺失`}
                        />
                        <strong>{tile.displayName}</strong>
                      </span>
                    ))}
                  </span>
                ) : (
                  <span className="hako-shadow-empty">空 Shadow</span>
                )}
              </button>
            ))}
          </div>

          {faceUpTiles.length > 0 ? (
            <fieldset className="hako-flip-list">
              <legend>可将目标房间的正面板块翻回背面</legend>
              {faceUpTiles.map((tile) => (
                <label key={`${tile.shadowId}-${tile.id}`}>
                  <input
                    type="checkbox"
                    checked={flipFaceDown.includes(tile.id)}
                    disabled={busy}
                    onChange={(event) =>
                      setFlipFaceDown((current) =>
                        event.target.checked
                          ? [...current, tile.id]
                          : current.filter((tileId) => tileId !== tile.id),
                      )
                    }
                  />
                  <span>
                    {tile.displayName} · Shadow {shadowNumber(tile.shadowId)}
                  </span>
                </label>
              ))}
            </fieldset>
          ) : null}

          <div className="hako-preview-actions">
            <button
              className="primary-button compact"
              type="button"
              disabled={busy || selectedShadowId === null}
              onClick={() => {
                if (selectedShadowId) {
                  onMove(preview, selectedShadowId, flipFaceDown);
                }
              }}
            >
              {busy ? "提交中…" : "确认秘密移动"}
            </button>
            <span>选中目标后再确认。服务端会重新校验。</span>
          </div>
        </div>
      ) : null}
    </section>
  );
}

function MapBoard({
  board,
  canMove,
  busy,
  visitorIds,
  doorBarrier,
  screamRoomId,
  forcedLivingRoom,
  onMove,
  onPeek,
}: {
  board: PublicBoardView;
  canMove: boolean;
  busy: boolean;
  visitorIds: readonly string[];
  doorBarrier: DoorBarrierView | null;
  screamRoomId: string | null;
  forcedLivingRoom: boolean;
  onMove: (roomId: string) => void;
  onPeek: (shadowId: string) => void;
}) {
  // 服务端已经给出地图位置和比例；前端只负责按实际板块尺寸渲染。
  const firstFloor = board.tiles.filter((tile) => tile.floor === "first");
  const detached = board.tiles.filter((tile) => tile.floor !== "first");
  const columns = firstFloor.map((tile) => tile.column);
  const rows = firstFloor.map((tile) => tile.row);
  const minColumn = Math.min(...columns);
  const minRow = Math.min(...rows);
  const maxColumn = Math.max(...columns);
  const maxRow = Math.max(...rows);
  const currentRoom = board.rooms.find(
    (room) => room.roomId === board.currentRoomId,
  );
  const currentRoomShadows = board.shadows.filter(
    (shadow) => shadow.roomId === board.currentRoomId,
  );
  const floorStyle: CSSProperties = {
    gridTemplateColumns: `repeat(${maxColumn - minColumn + 1}, minmax(0, 1fr))`,
    gridTemplateRows: `repeat(${maxRow - minRow + 1}, auto)`,
  };

  return (
    <section className="map-board" aria-label="宅邸地图">
      <div className="map-status">
        <div>
          <span>当前位置</span>
          <strong>{currentRoom?.name ?? "箱女席位"}</strong>
        </div>
        <p>
          {forcedLivingRoom && board.availableMoves.length > 0
            ? "The Phone Rings：只能选择使通往 Living Room 最短距离减少的相邻房间。"
            : forcedLivingRoom && !board.mainActionUsed
              ? "The Phone Rings 当前没有合法路线；Door Barrier 与地图连接已由服务器排除。"
            : canMove && !board.mainActionUsed && board.availableMoves.length > 0
            ? "高亮房间可通过门或楼梯到达。"
            : canMove && !board.mainActionUsed
              ? "点击当前房间中有板块的 Shadow 选择目标。"
            : "访客位置已同步。"}
        </p>
      </div>
      {currentRoom && currentRoomShadows.length > 0 ? (
        <section
          className="current-room-shadows"
          aria-label={`${currentRoom.name} 的 Shadow 位置名称`}
        >
          <strong>{currentRoom.name} · Shadow 位置</strong>
          <div>
            {currentRoomShadows.map((shadow) => {
              const index =
                shadow.kind === "suitcase"
                  ? "Suitcase"
                  : (shadow.shadowId.split("-shadow-")[1] ?? "");
              return (
                <span key={shadow.shadowId}>
                  <em>{shadow.label ?? `Shadow ${index}`}</em>
                  <small>
                    {shadow.occupied ? "有板块" : "空"}
                    {shadow.selectable ? " · 可调查" : ""}
                  </small>
                </span>
              );
            })}
          </div>
        </section>
      ) : null}

      <div className="map-floor">
        <p className="map-floor-title">1F · 主楼层</p>
        <div className="map-floor-grid" style={floorStyle}>
          {firstFloor.map((tile) => (
            <MapTileCard
              key={tile.tileId}
              tile={tile}
              board={board}
              canMove={canMove}
              busy={busy}
              visitorIds={visitorIds}
              doorBarrier={doorBarrier}
              screamRoomId={screamRoomId}
              onMove={onMove}
              onPeek={onPeek}
              style={{
                gridColumn: tile.column - minColumn + 1,
                gridRow: tile.row - minRow + 1,
              }}
            />
          ))}
        </div>
      </div>

      <div className="map-detached">
        {detached.map((tile) => (
          <MapTileCard
            key={tile.tileId}
            tile={tile}
            board={board}
            canMove={canMove}
            busy={busy}
            visitorIds={visitorIds}
            doorBarrier={doorBarrier}
            screamRoomId={screamRoomId}
            onMove={onMove}
            onPeek={onPeek}
          />
        ))}
      </div>
    </section>
  );
}

function MapTileCard({
  tile,
  board,
  canMove,
  busy,
  visitorIds,
  doorBarrier,
  screamRoomId,
  onMove,
  onPeek,
  style,
}: {
  tile: MapTileSnapshot;
  board: PublicBoardView;
  canMove: boolean;
  busy: boolean;
  visitorIds: readonly string[];
  doorBarrier: DoorBarrierView | null;
  screamRoomId: string | null;
  onMove: (roomId: string) => void;
  onPeek: (shadowId: string) => void;
  style?: CSSProperties;
}) {
  const rooms = board.rooms.filter((room) => room.tileId === tile.tileId);
  const asset = mapTileAsset(tile.tileId);
  const floorLabel =
    tile.floor === "second"
      ? "2F"
      : tile.floor === "basement"
        ? "B"
        : null;
  const printedMarkers = rooms.flatMap((room) =>
    room.markers
      .filter((marker) => marker.kind !== "room-name")
      .map((marker) => ({ ...marker, roomId: room.roomId })),
  );

  return (
    <article
      className="map-tile"
      style={{ ...style, aspectRatio: tile.aspectRatio }}
    >
      {asset ? (
        <img
          src={asset}
          alt=""
          draggable={false}
          loading="lazy"
          decoding="async"
        />
      ) : (
        <div className="map-asset-missing">{tile.title}</div>
      )}
      {floorLabel ? <span className="map-floor-badge">{floorLabel}</span> : null}
      <div className="map-room-layer">
        {rooms.map((room) => (
          <MapRoomZone
            key={room.roomId}
            room={room}
            board={board}
            canMove={canMove}
            busy={busy}
            visitorIds={visitorIds}
            doorBarrier={doorBarrier}
            screamRoomId={screamRoomId}
            onMove={onMove}
          />
        ))}
      </div>
      <div className="map-marker-layer">
        {printedMarkers.map((marker) => (
          <span
            className={`map-printed-marker marker-${marker.kind}`}
            key={marker.markerId}
            style={{
              left: `${marker.x}%`,
              top: `${marker.y}%`,
            }}
            aria-label={`${marker.label} 公开房间标记`}
          >
            {marker.label}
          </span>
        ))}
      </div>
      <div className="map-shadow-layer">
        {board.shadows
          .filter((shadow) => shadow.mapTileId === tile.tileId)
          .map((shadow) => {
            const room = rooms.find(
              (candidate) => candidate.roomId === shadow.roomId,
            );
            return (
              <MapShadowMarker
                key={shadow.shadowId}
                shadow={shadow}
                roomName={room?.name ?? shadow.roomId}
                busy={busy}
                onPeek={onPeek}
              />
            );
          })}
      </div>
    </article>
  );
}

function MapShadowMarker({
  shadow,
  roomName,
  busy,
  onPeek,
}: {
  shadow: MapShadowSnapshot;
  roomName: string;
  busy: boolean;
  onPeek: (shadowId: string) => void;
}) {
  const index = shadow.shadowId.split("-shadow-")[1] ?? "";
  const isSuitcase = shadow.kind === "suitcase";
  const revealedTile = shadow.revealedTile;
  const shadowName = shadow.label ? `，${shadow.label}` : "";
  const markerLabel = revealedTile
    ? `${roomName} ${isSuitcase ? "Suitcase 额外暗格" : `${index} 号暗格`}${shadowName}，已公开的 ${revealedTile.displayName}`
    : shadow.occupied
      ? `${roomName} ${isSuitcase ? "Suitcase 额外暗格" : `${index} 号暗格`}${shadowName}，面朝下有一张故事板块${shadow.selectable ? "，可以调查" : ""}`
      : `${roomName} ${isSuitcase ? "Suitcase 额外暗格" : `${index} 号暗格`}${shadowName}，空`;
  // 空 Shadow 也显示，方便辨认槽位；规则禁止对空位执行 Peek。
  return (
    <button
      type="button"
      className={[
        "map-shadow-marker",
        shadow.kind === "suitcase" ? "suitcase" : "",
        shadow.occupied ? "occupied" : "empty",
        shadow.selectable ? "selectable" : "",
      ]
        .filter(Boolean)
        .join(" ")}
      style={{
        left: `${shadow.x}%`,
        top: `${shadow.y}%`,
      }}
      disabled={!shadow.selectable || busy}
      onClick={() => {
        if (shadow.selectable) {
          onPeek(shadow.shadowId);
        }
      }}
      aria-label={markerLabel}
    >
      {shadow.occupied ? (
        <span
          className={
            revealedTile ? "map-shadow-public" : "map-shadow-back"
          }
          aria-hidden="true"
        >
          <StoryTileArt
            src={
              revealedTile
                ? storyTileFrontAsset(revealedTile.id)
                : storyTileBackAsset()
            }
            alt=""
            missingAlt={
              revealedTile
                ? `${revealedTile.displayName} 正面图片加载失败`
                : "故事板块背面图片加载失败"
            }
            className="map-shadow-back-image"
          />
          {shadow.label ? (
            <span className="map-shadow-name">
              {isSuitcase ? "SUITCASE" : shadow.label}
            </span>
          ) : null}
        </span>
      ) : (
        <span aria-hidden="true">○</span>
      )}
      {isSuitcase && !shadow.occupied ? (
        <span className="map-shadow-name">SUITCASE</span>
      ) : null}
    </button>
  );
}

function MapRoomZone({
  room,
  board,
  canMove,
  busy,
  visitorIds,
  doorBarrier,
  screamRoomId,
  onMove,
}: {
  room: MapRoomSnapshot;
  board: PublicBoardView;
  canMove: boolean;
  busy: boolean;
  visitorIds: readonly string[];
  doorBarrier: DoorBarrierView | null;
  screamRoomId: string | null;
  onMove: (roomId: string) => void;
}) {
  const occupants = board.occupants.filter(
    (occupant) => occupant.roomId === room.roomId,
  );
  const available = canMove && board.availableMoves.includes(room.roomId);
  const current = board.currentRoomId === room.roomId;
  const barrierHere =
    doorBarrier?.fromRoomId === room.roomId ||
    doorBarrier?.toRoomId === room.roomId;
  const pawnAssetFor = (playerId: string) =>
    visitorPawnAssetFor(playerId, visitorIds);

  return (
    <button
      type="button"
      className={[
        "map-room-zone",
        `room-${room.area}`,
        available ? "move-target" : "",
        current ? "current-room" : "",
        screamRoomId === room.roomId ? "scream-room" : "",
      ]
        .filter(Boolean)
        .join(" ")}
      disabled={!available || busy}
      onClick={() => {
        if (available) {
          onMove(room.roomId);
        }
      }}
      aria-label={`${room.name}${
        screamRoomId === room.roomId ? "，Scream 公开房间" : ""
      }${available ? "，可移动" : ""}`}
    >
      <span className="map-room-name">{room.name}</span>
      <small>{room.subtitle}</small>
      {available ? (
        <span className="map-legal-target">
          <UiIcon id="status-legal-target" size={18} />
          可移动目标
        </span>
      ) : null}
      {occupants.length > 0 ? (
        <span className="map-occupants">
          {occupants.map((occupant) => (
            <span
              className={`map-pawn${
                pawnAssetFor(occupant.playerId) ? " with-asset" : ""
              }`}
              key={occupant.playerId}
            >
              {pawnAssetFor(occupant.playerId) ? (
                <OptimizedImage
                  src={pawnAssetFor(occupant.playerId)}
                  thumbnailSrc={visitorPawnThumbnailFor(
                    occupant.playerId,
                    visitorIds,
                  )}
                  alt=""
                  aria-hidden="true"
                  width={96}
                  height={126}
                />
              ) : (
                occupant.displayName.slice(0, 1)
              )}
              <em>{occupant.displayName}</em>
            </span>
          ))}
        </span>
      ) : null}
      {barrierHere ? (
        <span className="map-door-barrier-chip">
          <OptimizedImage
            src={
              MARKER_ASSET_REFERENCES.find((asset) => asset.id === "M01")?.src
            }
            thumbnailSrc={tableAssetThumbnail("M01")}
            alt=""
            aria-hidden="true"
            width={128}
            height={128}
          />
          Door sealed
        </span>
      ) : null}
    </button>
  );
}

function TableAssetReference() {
  const [expanded, setExpanded] = useState(false);
  return (
    <details
      className="table-asset-reference"
      onToggle={(event) => setExpanded(event.currentTarget.open)}
    >
      <summary>
        <span>桌面板块与标记</span>
        <small>内部 provisional 母版 · 不含隐藏状态</small>
      </summary>
      {expanded ? (
        <>
          <section aria-labelledby="board-reference-title">
            <h3 id="board-reference-title">长方形板块</h3>
            <div className="board-reference-grid">
              {BOARD_ASSET_REFERENCES.map((asset) => (
                <figure key={asset.id} className={`board-reference ${asset.id}`}>
                  <OptimizedImage
                    src={asset.src}
                    thumbnailSrc={tableAssetThumbnail(asset.id)}
                    alt={`${asset.label} 电子母版`}
                    loading="lazy"
                  />
                  <figcaption>
                    <strong>{asset.label}</strong>
                    <span>{asset.note}</span>
                  </figcaption>
                </figure>
              ))}
            </div>
          </section>
          <section aria-labelledby="marker-reference-title">
            <h3 id="marker-reference-title">棋子与状态标记</h3>
            <div className="marker-reference-grid">
              {MARKER_ASSET_REFERENCES.map((asset) => (
                <figure key={asset.id} className="marker-reference">
                  <OptimizedImage
                    src={asset.src}
                    thumbnailSrc={tableAssetThumbnail(asset.id)}
                    alt={`${asset.label} 电子母版`}
                    loading="lazy"
                  />
                  <figcaption>
                    <strong>{asset.label}</strong>
                    <span>{asset.note}</span>
                  </figcaption>
                </figure>
              ))}
            </div>
          </section>
        </>
      ) : null}
    </details>
  );
}

function PeekResultPanel({
  result,
  shadowLabel,
  pending,
  busy,
  onTake,
  onLeave,
}: {
  result: PeekResultView;
  shadowLabel: string | null;
  pending: boolean;
  busy: boolean;
  onTake: () => void;
  onLeave: () => void;
}) {
  const [previewTile, setPreviewTile] = useState<{
    tile: StoryTileSnapshot;
    returnFocus: HTMLButtonElement;
  } | null>(null);
  const resultsByTileId = new Map(
    result.results.map((entry) => [entry.tileId, entry]),
  );
  const portableCount = result.portableTileIds.length;
  // 该面板只会收到当前查看者自己的 pendingPeek/lastPeek，不展示他人结果。
  return (
    <section
      className={`peek-result${pending ? " pending" : ""}`}
      aria-live="polite"
    >
      <div className="peek-copy">
        <p className="eyebrow">
          <UiIcon
            id={pending ? "step-portable" : "step-complete"}
            size={34}
          />
          {pending ? "暗格结果 · 仅你可见" : "最近一次暗格"}
          {shadowLabel ? ` · ${shadowLabel}` : ""}
        </p>
        <strong>{result.message}</strong>
        {result.visitorsWinRoute ? (
          <p className="peek-route">
            {result.visitorsWinRoute === "secret-exit"
              ? "胜利路线：Secret Exit / Key Ring"
              : "胜利路线：Bones / Doll Mary"}
            {result.visitorDied ? " · 胜利优先" : ""}
          </p>
        ) : result.visitorDied ? (
          <p className="peek-death">同次结算发现敌人：访客死亡。</p>
        ) : null}
        <div className="peek-settlement-summary" aria-label="本次同时结算">
          {result.results.map((entry) => {
            const tile = result.tiles.find(
              (candidate) => candidate.id === entry.tileId,
            );
            return (
              <span
                key={entry.tileId}
                className={`peek-effect effect-${entry.effect}${
                  entry.publiclyRevealed ? " public" : " private"
                }`}
              >
                <UiIcon
                  id={
                    entry.publiclyRevealed
                      ? "status-public-result"
                      : "status-private-result"
                  }
                  size={18}
                />
                <b>{tile?.displayName ?? entry.tileId}</b>
                <small>
                  {peekEffectLabel(entry.effect)} ·{" "}
                  {entry.publiclyRevealed
                    ? "公开揭示"
                    : "仅你可见"}
                  {entry.replacedByEmptyTileId
                    ? " · 原位补 Empty"
                    : entry.replacement?.replacementKind === "own-tile"
                      ? " · 自有板块补位"
                      : entry.replacement?.replacementKind === "none"
                        ? " · 明确不补位"
                    : ""}
                </small>
              </span>
            );
          })}
        </div>
        <div className="peek-tiles">
          {result.tiles.map((tile) => (
            <button
              className={`peek-tile category-${tile.category}`}
              key={tile.id}
              type="button"
              onClick={(event) =>
                setPreviewTile({
                  tile,
                  returnFocus: event.currentTarget,
                })
              }
              aria-label={`放大查看 ${tile.displayName} 正面`}
            >
              <StoryTileArt
                src={storyTileFrontAsset(tile.id)}
                alt={`${tile.displayName} 正面`}
                missingAlt={`${tile.displayName} 正面图片缺失`}
                className="peek-tile-art"
              />
              <span className="peek-tile-copy">
                <span>{tileCategoryLabel(tile.category)}</span>
                <strong>{tile.displayName}</strong>
                <small className="peek-tile-effect">
                  {peekEffectLabel(
                    resultsByTileId.get(tile.id)?.effect ??
                      "conditional",
                  )}
                </small>
                {tile.effectText ? <p>{tile.effectText}</p> : null}
              </span>
            </button>
          ))}
        </div>
      </div>
      {pending ? (
        <div className="peek-actions">
          <button
            className="primary-button compact"
            type="button"
            disabled={busy}
            onClick={onTake}
          >
            {portableCount > 1
              ? `拿走整组 ${portableCount} 张便携板块`
              : "拿走便携板块"}
          </button>
          <button
            className="secondary-button compact"
            type="button"
            disabled={busy}
            onClick={onLeave}
          >
            {portableCount > 1
              ? `全部 ${portableCount} 张留在原处`
              : "留在原处"}
          </button>
        </div>
      ) : null}
      {previewTile ? (
        <TileLightbox
          tile={previewTile.tile}
          returnFocus={previewTile.returnFocus}
          onClose={() => setPreviewTile(null)}
        />
      ) : null}
    </section>
  );
}

function peekEffectLabel(
  effect: PeekResultView["results"][number]["effect"],
): string {
  switch (effect) {
    case "enemy-revealed":
      return "发现敌人";
    case "diary-revealed":
      return "Diary 已解锁";
    case "safe-found":
      return "发现 Safe";
    case "secret-exit":
      return "Secret Exit";
    case "bones":
      return "Bones";
    case "empty":
      return "Empty";
    case "portable":
      return "Portable 组";
    case "conditional":
      return "条件未满足";
  }
}

function PeekGogglesChoice({
  checked,
  title,
  detail,
  onChange,
}: {
  checked: boolean;
  title: string;
  detail: string;
  onChange: (checked: boolean) => void;
}) {
  return (
    <section
      className={`peek-goggles-choice${checked ? " selected" : ""}`}
      aria-label="Infrared Goggles Peek 选择"
    >
      <OptimizedImage
        src={visitorItemCardAsset("V13")}
        thumbnailSrc={visitorItemCardThumbnailAsset("V13")}
        alt="V13 Infrared Goggles 正面"
        width={320}
        height={480}
      />
      <div>
        <p className="eyebrow">V13 · BEFORE LOOKING</p>
        <strong>{title}</strong>
        <p>{detail}</p>
        <button
          type="button"
          className={checked ? "primary-button compact" : "secondary-button compact"}
          aria-pressed={checked}
          onClick={() => onChange(!checked)}
        >
          {checked ? "已选择：使用并翻为背面" : "本次不使用 V13"}
        </button>
      </div>
    </section>
  );
}

function InfraredGogglesStatusPanel({
  goggles,
}: {
  goggles: NonNullable<RoomSnapshot["infraredGoggles"]>;
}) {
  const faceup = goggles.status === "faceup";
  return (
    <section className="infrared-status-panel" aria-live="polite">
      <OptimizedImage
        src={
          faceup
            ? visitorItemCardAsset("V13")
            : visitorItemCardBackAsset()
        }
        thumbnailSrc={
          faceup
            ? visitorItemCardThumbnailAsset("V13")
            : visitorItemCardBackThumbnailAsset()
        }
        alt={faceup ? "Infrared Goggles 正面" : "Infrared Goggles 背面"}
        width={320}
        height={480}
      />
      <div>
        <p className="eyebrow">PUBLIC TABLE STATE · V13</p>
        <strong>
          {goggles.ownerPlayerName} ·{" "}
          {faceup ? "正面朝上" : "背面朝上"}
        </strong>
        <p>{goggles.message}</p>
        <small>
          {goggles.location === "hako-stolen-items"
            ? "位于 STOLEN ITEMS；所有权已转移，背面状态保持。"
            : "位于访客物品牌；翻面不改变所有权。"}
        </small>
      </div>
    </section>
  );
}

function PublicEnemyRevealPanel({
  reveal,
}: {
  reveal: NonNullable<RoomSnapshot["lastPublicEnemyReveal"]>;
}) {
  const image = storyTileFrontAsset(reveal.tile.id);
  return (
    <section className="public-enemy-reveal-panel" aria-live="polite">
      <UiIcon
        id="banner-hako-onna-revealed"
        size={360}
        className="public-enemy-reveal-banner"
      />
      <div className="public-enemy-reveal-card">
        {image ? (
          <OptimizedImage
            src={image}
            thumbnailSrc={storyTileThumbnailAsset(reveal.tile.id)}
            alt="Hako Onna 板块正面"
            width={256}
            height={256}
          />
        ) : (
          <span className="public-enemy-reveal-placeholder">
            HAKO
          </span>
        )}
        <div>
          <p className="eyebrow">PUBLIC REVEAL · SAME ROOM</p>
          <h3>箱女公开 ST-HAKO-01</h3>
          <strong>
            {reveal.sourcePlayerName} · {reveal.roomName}
          </strong>
          <p>{reveal.message}</p>
          <small>
            {reveal.shadowId}
            {reveal.shadowLabel ? ` · ${reveal.shadowLabel}` : ""}
          </small>
        </div>
      </div>
    </section>
  );
}

function InfraredRewardPanel({
  reward,
  busy,
  onTake,
  onDecline,
}: {
  reward: NonNullable<RoomSnapshot["pendingInfraredReward"]>;
  busy: boolean;
  onTake: (cardId: string) => void;
  onDecline: () => void;
}) {
  const [selectedCardId, setSelectedCardId] = useState<string | null>(
    null,
  );

  useEffect(() => {
    setSelectedCardId(null);
  }, [reward.pendingPeekId]);

  return (
    <section
      className="infrared-reward-panel"
      aria-labelledby="infrared-reward-title"
    >
      <div className="infrared-reward-heading">
        <OptimizedImage
          src={visitorItemCardAsset("V13")}
          thumbnailSrc={visitorItemCardThumbnailAsset("V13")}
          alt="V13 Infrared Goggles 正面"
          width={320}
          height={480}
        />
        <div>
          <p className="eyebrow">
            <UiIcon id="step-diary-reward" size={32} />
            PRIVATE REWARD · ONLY YOU
          </p>
          <h3 id="infrared-reward-title">
            取得一张未使用 Visitor Item card
          </h3>
          <p>{reward.message}</p>
          <small>
            已发现 Diary Page {reward.diaryNumbers.join("、")}。
            本次 Peek 最多取得一张；候选不会发送给其他玩家。
            {reward.portableTileIds.length > 0
              ? ` 本步完成后还需一次性处理 ${reward.portableTileIds.length} 张 Portable。`
              : ""}
          </small>
        </div>
      </div>
      <div className="infrared-reward-grid">
        {reward.candidates.map((card) => {
          const selected = selectedCardId === card.id;
          const asset = visitorItemCardAsset(card.id);
          return (
            <button
              key={card.id}
              type="button"
              className={selected ? "selected" : ""}
              aria-pressed={selected}
              disabled={busy}
              onClick={() => setSelectedCardId(card.id)}
            >
              {asset ? (
                <OptimizedImage
                  src={asset}
                  thumbnailSrc={visitorItemCardThumbnailAsset(card.id)}
                  alt={`${card.officialName ?? card.id} 正面`}
                  width={320}
                  height={480}
                />
              ) : (
                <span className="infrared-reward-placeholder">
                  {card.id}
                </span>
              )}
              <span>
                <small>{card.id} · VISITOR ITEM</small>
                <strong>
                  {card.officialName ??
                    `Visitor Item ${card.id}（内容待确认）`}
                </strong>
              </span>
            </button>
          );
        })}
      </div>
      <div className="infrared-reward-actions">
        <button
          type="button"
          className="primary-button compact"
          disabled={busy || !selectedCardId}
          onClick={() =>
            selectedCardId && onTake(selectedCardId)
          }
        >
          取得所选卡
        </button>
        <button
          type="button"
          className="secondary-button compact"
          disabled={busy}
          onClick={onDecline}
        >
          放弃奖励
        </button>
      </div>
    </section>
  );
}

function FireExtinguisherResponsePanel({
  response,
  busy,
  onUse,
  onDecline,
}: {
  response: RoomSnapshot["fireExtinguisherResponse"];
  busy: boolean;
  onUse: () => void;
  onDecline: () => void;
}) {
  const canRespond = response?.canRespond ?? false;
  return (
    <section className="fire-response-panel" aria-live="assertive">
      <div>
        <p className="eyebrow">MADE NOISE · 声音响应</p>
        <h3>
          {canRespond ? "你持有 Fire Extinguisher" : "等待声音响应"}
        </h3>
        <p>
          {canRespond
            ? "使用后会取消本次箱女回合、立即重置杂音，并由刚才发出声音的访客重新开始。"
            : "桌面上有人可以响应时，游戏会等待其使用或放弃。公开状态不会显示持有者身份。"}
        </p>
      </div>
      {canRespond ? (
        <div className="fire-response-actions">
          <button
            className="danger-button compact"
            type="button"
            disabled={busy}
            onClick={onUse}
          >
            {busy ? "提交中…" : "使用灭火器"}
          </button>
          <button
            className="secondary-button compact"
            type="button"
            disabled={busy}
            onClick={onDecline}
          >
            放弃响应
          </button>
        </div>
      ) : null}
    </section>
  );
}

function PowerInterruptResultPanel({
  result,
  players,
}: {
  result: NonNullable<RoomSnapshot["lastPowerInterruptResult"]>;
  players: RoomSnapshot["players"];
}) {
  const playerName = (playerId: string) =>
    players.find((player) => player.playerId === playerId)?.displayName ??
    "一名访客";

  return (
    <section
      className="power-interrupt-result"
      aria-live="polite"
      aria-labelledby="power-interrupt-title"
    >
      <div className="power-interrupt-heading">
        <p className="eyebrow">MADE NOISE · POWER INTERRUPT · 已结算</p>
        <h3 id="power-interrupt-title">I’m Behind You</h3>
        <p>{result.message}</p>
      </div>

      {result.revealedEnemies.length > 0 ? (
        <div className="power-interrupt-reveals">
          {result.revealedEnemies.map((enemy) => (
            <article key={`${enemy.tile.id}-${enemy.roomId}`}>
              <StoryTileArt
                src={storyTileFrontAsset(enemy.tile.id)}
                alt={`P05 揭示的 ${enemy.tile.displayName}`}
                missingAlt={`${enemy.tile.displayName} 正面图片缺失`}
              />
              <div>
                <span>{enemy.roomName}</span>
                <strong>{enemy.tile.displayName}</strong>
                <small>
                  {enemy.victimPlayerIds.map(playerName).join("、")}
                </small>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <p className="power-interrupt-empty">
          没有访客与箱女或符合条件的 Hakobito 同房，因此没有敌人板块被公开。
        </p>
      )}

      {result.victims.length > 0 ? (
        <div className="power-interrupt-victims">
          <p className="rail-title">死亡与 Hakobito 转化</p>
          <ul>
            {result.victims.map((victim) => (
              <li key={victim.playerId}>
                <strong>{playerName(victim.playerId)}</strong>
                <span>死亡并转为 Hakobito</span>
                {victim.discardedTiles.length > 0 ||
                victim.discardedVisitorItemCards.length > 0 ? (
                  <span className="public-discarded-heading">
                    <UiIcon
                      id="panel-discarded-items-public"
                      size={48}
                    />
                    <small>
                      公开移出物品：
                      {[
                        ...victim.discardedTiles.map(
                          (tile) => tile.displayName,
                        ),
                        ...victim.discardedVisitorItemCards.map(
                          visitorItemCardName,
                        ),
                      ].join("、")}
                    </small>
                  </span>
                ) : (
                  <small>没有携带物品需要公开移出</small>
                )}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <p className="power-interrupt-footnote">
        已解锁 Power：{result.unlockedPowerCount} · 敌人板块只在本次中断结果中揭示，
        棋盘状态保持面朝下，未公开 Shadow 或 LOCATION。
      </p>
    </section>
  );
}

function DangerousItemUseSheet({
  itemId,
  itemName,
  targets,
  rooms,
  busy,
  onClose,
  onConfirm,
}: {
  itemId: DangerousItemId;
  itemName: string;
  targets: RoomSnapshot["dangerousItemTargets"];
  rooms: MapRoomSnapshot[];
  busy: boolean;
  onClose: () => void;
  onConfirm: (shadowId: string) => void;
}) {
  const [selectedShadowId, setSelectedShadowId] = useState<string | null>(
    null,
  );
  const selectedTarget = targets.find(
    (target) => target.shadowId === selectedShadowId,
  );
  const roomLabel = (roomId: string) =>
    rooms.find((room) => room.roomId === roomId)?.name ?? roomId;
  const targetNumber = (shadowId: string) =>
    shadowId.split("-shadow-")[1] ?? shadowId;

  return (
    <div
      className="dangerous-use-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) {
          onClose();
        }
      }}
    >
      <section
        className="dangerous-use-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="dangerous-use-title"
      >
        <div className="dangerous-use-head">
          <div>
            <p className="eyebrow">DANGEROUS ITEM · 仅你可见</p>
            <h3 id="dangerous-use-title">对当前房间的 Shadow 使用 {itemName}</h3>
            <p>
              先选择目标并加入公开行动声明。箱女结束中断窗口后，
              服务器才会按物品 ID 与真实位置判定。目标 Shadow 可能包含多个板块，
              使用后可能一次移出多个目标，且不会补 Empty。
            </p>
          </div>
          <button
            className="text-button"
            type="button"
            disabled={busy}
            onClick={onClose}
          >
            取消
          </button>
        </div>

        {targets.length > 0 ? (
          <div className="dangerous-target-list">
            {targets.map((target) => (
              <button
                key={`${itemId}-${target.shadowId}`}
                type="button"
                className={
                  selectedShadowId === target.shadowId ? "selected" : ""
                }
                aria-pressed={selectedShadowId === target.shadowId}
                disabled={busy}
                onClick={() => setSelectedShadowId(target.shadowId)}
              >
                <span>{roomLabel(target.roomId)}</span>
                <strong>Shadow {targetNumber(target.shadowId)}</strong>
                <small>面朝下，具体板块仅由服务器判定</small>
              </button>
            ))}
          </div>
        ) : (
          <p className="dangerous-empty">
            当前房间没有可作为目标的有板块 Shadow。
          </p>
        )}

        <div className="dangerous-confirm">
          <p>
            {selectedTarget
              ? `已选择 ${roomLabel(selectedTarget.roomId)} · Shadow ${targetNumber(selectedTarget.shadowId)}。`
              : "先选择一个 Shadow，再进行最终确认。"}
          </p>
          <button
            className="danger-button compact"
            type="button"
            disabled={busy || !selectedTarget}
            onClick={() => {
              if (selectedTarget) {
                onConfirm(selectedTarget.shadowId);
              }
            }}
          >
            {busy ? "处理中…" : "加入行动声明"}
          </button>
        </div>
      </section>
    </div>
  );
}

function SafeAttemptPanel({
  shadowId,
  busy,
  onSubmit,
}: {
  shadowId: string;
  busy: boolean;
  onSubmit: (numbers: [number, number, number]) => void;
}) {
  const [digits, setDigits] = useState(["", "", ""]);
  const inputs = [
    useRef<HTMLInputElement | null>(null),
    useRef<HTMLInputElement | null>(null),
    useRef<HTMLInputElement | null>(null),
  ];
  const complete = digits.every((digit) => /^[1-6]$/.test(digit));

  return (
    <form
      className="safe-attempt"
      onSubmit={(event) => {
        event.preventDefault();
        if (!complete || busy) {
          return;
        }
        onSubmit([
          Number(digits[0]),
          Number(digits[1]),
          Number(digits[2]),
        ]);
      }}
      aria-label={`Safe 三位组合，目标 ${shadowId}`}
    >
      <div className="safe-copy">
        <p className="eyebrow">
          <UiIcon id="step-safe" size={34} />
          SAFE · 仅你可见
        </p>
        <strong>输入三个 Combination 数字</strong>
        <p>顺序无关。密码错误会立即结束本回合，不能在本回合重试。</p>
      </div>
      <div className="safe-dial" role="group" aria-label="三位 Safe 组合">
        {digits.map((digit, index) => (
          <input
            key={index}
            ref={inputs[index]}
            value={digit}
            inputMode="numeric"
            pattern="[1-6]"
            maxLength={1}
            autoFocus={index === 0}
            aria-label={`Safe 第 ${index + 1} 位数字`}
            onChange={(event) => {
              const value = event.target.value.replace(/[^1-6]/g, "").slice(-1);
              setDigits((current) =>
                current.map((entry, entryIndex) =>
                  entryIndex === index ? value : entry,
                ),
              );
              if (value && index < 2) {
                inputs[index + 1]?.current?.focus();
              }
            }}
            onKeyDown={(event) => {
              if (event.key === "Backspace" && !digit && index > 0) {
                inputs[index - 1]?.current?.focus();
              }
            }}
          />
        ))}
      </div>
      <button
        className="primary-button compact safe-submit"
        type="submit"
        disabled={busy || !complete}
      >
        {busy ? "提交中…" : "尝试打开"}
      </button>
    </form>
  );
}

function StoryTileArt({
  src,
  alt,
  missingAlt,
  className,
}: {
  src: string | undefined;
  alt: string;
  missingAlt?: string;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    const accessibleLabel = missingAlt ?? alt;
    return (
      <span
        className={["story-tile-art", "missing", className]
          .filter(Boolean)
          .join(" ")}
        {...(accessibleLabel
          ? { role: "img", "aria-label": accessibleLabel }
          : { "aria-hidden": true })}
      >
        <span aria-hidden="true">!</span>
        <small aria-hidden="true">图片缺失</small>
      </span>
    );
  }

  return (
    <OptimizedImage
      className={["story-tile-art", className].filter(Boolean).join(" ")}
      src={src}
      thumbnailSrc={storyTileThumbnailAssetFor(src)}
      alt={alt}
      width={256}
      height={256}
      draggable={false}
      onError={() => setFailed(true)}
    />
  );
}

function TileLightbox({
  tile,
  returnFocus,
  onClose,
}: {
  tile: StoryTileSnapshot;
  returnFocus: HTMLButtonElement | null;
  onClose: () => void;
}) {
  return (
    <CardInspectDialog
      content={storyTileInspectContent(tile, { faceUp: true })}
      imageUrl={storyTileFrontAsset(tile.id)}
      status="已揭示 · 仅按当前结果查看"
      onClose={onClose}
      returnFocus={returnFocus}
    />
  );
}

function Lobby({
  snapshot,
  onStart,
  busy,
}: {
  snapshot: RoomSnapshot;
  onStart: () => Promise<void>;
  busy: boolean;
}) {
  const missing = Math.max(0, 3 - snapshot.players.length);
  return (
    <section className="lobby-layout">
      <div className="room-code-panel">
        <p className="eyebrow">邀请同伴</p>
        <button
          className="room-code"
          title="复制房间码"
          onClick={() => void navigator.clipboard.writeText(snapshot.roomCode)}
        >
          {snapshot.roomCode}
        </button>
        <p>把六位房间码发给伙伴。第 4 版需要 3 至 5 人。</p>
      </div>

      <div className="lobby-list">
        <p className="rail-title">已入席</p>
        {snapshot.players.map((player) => (
          <div className="lobby-player" key={player.playerId}>
            <span className="presence-dot" data-online={player.connected} />
            <strong>{player.displayName}</strong>
            <span>{player.isHost ? "房主" : "等待分配"}</span>
          </div>
        ))}
        {Array.from({ length: Math.max(0, 3 - snapshot.players.length) }).map(
          (_, index) => (
            <div className="lobby-player vacant" key={`vacant-${index}`}>
              <span className="presence-dot" data-online={false} />
              <strong>空席</strong>
              <span>等待加入</span>
            </div>
          ),
        )}
      </div>

      <div className="lobby-action">
        <span className="lobby-setting">
          {snapshot.visitorItemPoolMode === "house-unused-pool"
            ? "未选 Visitor Item：保留为私人房规未使用池"
            : "未选 Visitor Item：移出游戏"}
        </span>
        <p>
          {missing > 0
            ? `至少还需要 ${missing} 名玩家。`
            : "人数已满足。开始后，服务器将随机分配箱女与访客。"}
        </p>
        {snapshot.you.isHost ? (
          <button
            className="primary-button"
            disabled={busy || !snapshot.canStart}
            onClick={() => void onStart()}
          >
            {busy ? "正在进入宅邸…" : "开始游戏"}
          </button>
        ) : (
          <p className="waiting-chip">等待房主开始</p>
        )}
      </div>
    </section>
  );
}

function readSavedSession(): ClientSession | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw) as Partial<ClientSession>;
    if (
      typeof parsed.roomCode === "string" &&
      typeof parsed.playerId === "string" &&
      typeof parsed.reconnectToken === "string"
    ) {
      return {
        roomCode: parsed.roomCode,
        playerId: parsed.playerId,
        reconnectToken: parsed.reconnectToken,
      };
    }
  } catch {
    clearSavedSession();
  }
  return null;
}

function saveSession(session: ClientSession): void {
  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
}

function clearSavedSession(): void {
  localStorage.removeItem(SESSION_KEY);
}

function roleLabel(
  role: "unassigned" | "hako-onna" | "visitor" | "hakobito",
): string {
  switch (role) {
    case "hako-onna":
      return "箱女";
    case "visitor":
      return "访客";
    case "hakobito":
      return "Hakobito";
    default:
      return "未分配";
  }
}

function phaseLabel(phase: string): string {
  switch (phase) {
    case "VISITOR_NOISE_STEP":
      return "访客 · 杂音";
    case "VISITOR_MAIN_ACTION":
      return "访客 · 主动作";
    case "P06_INTERRUPT_WINDOW":
      return "访客 · 中断 Power 窗口";
    case "VISITOR_ACTION_DECLARED":
      return "访客 · 已声明";
    case "VISITOR_ITEM_ANSWER":
      return "箱女 · 私有回答";
    case "FORCED_PEEK":
      return "Open This · 强制 Peek";
    case "FIRE_EXTINGUISHER_RESPONSE":
      return "声音响应";
    case "HAKO_TURN":
      return "箱女回合";
    case "GAME_OVER":
      return "游戏结束";
    default:
      return phase;
  }
}

function endReasonDescription(
  endReason: GameEndReason | null,
  winner: "visitors" | "hako-onna" | null,
): string {
  switch (endReason) {
    case "visitors-escaped":
      return "访客打开 Secret Exit，成功逃脱。";
    case "hako-onna-defeated":
      return "访客用真实弱点对应的危险物品击败了箱女。";
    case "hako-onna-given-rest":
      return "访客以 Doll Mary 与 Bones 让箱女安息。";
    case "all-visitors-dead":
      return "所有访客均已死亡，箱女获胜。";
    case "visitors-no-longer-can-win":
      return "箱子已经不可能被击败、访客无法逃脱且无法让箱女安息，箱女获胜。";
    case "visitors-surrendered":
      return "全部存活访客一致放弃，箱女获胜。";
    case null:
      return winner === "hako-onna"
        ? "箱女获胜。"
        : "访客完成了服务器确认的胜利条件。";
  }
}

function hakoSubPhaseLabel(phase: HakoTurnSubPhase): string {
  switch (phase) {
    case "SCREAM":
      return "Scream";
    case "POWER_SET":
      return "Set / Take back Power";
    case "POWER_ACTIVATE":
      return "Activate a Power";
    case "MOVE":
      return "Move";
    case "HAKO_TURN_END":
      return "Hako Turn End";
  }
}

function setupStepLabel(phase: SetupSubPhase): string {
  switch (phase) {
    case "VISITOR_ITEMS":
      return "访客初始物品";
    case "SAFE_COMBINATION":
      return "秘密选择 Safe 三数字";
    case "WEAKNESS":
      return "秘密选择真正 Weakness";
    case "BONES":
      return "秘密放置 Bones";
    case "HAKO_START":
      return "选择 GRUDGE 秘密起点";
    case "INITIAL_POWER":
      return "秘密选择初始 Power";
  }
}

function setupStepShortLabel(phase: SetupSubPhase): string {
  switch (phase) {
    case "VISITOR_ITEMS":
      return "物品";
    case "SAFE_COMBINATION":
      return "Safe";
    case "WEAKNESS":
      return "Weakness";
    case "BONES":
      return "Bones";
    case "HAKO_START":
      return "GRUDGE";
    case "INITIAL_POWER":
      return "Power";
  }
}

function shadowNumberLabel(shadowId: string): string {
  return shadowId.includes("-suitcase-")
    ? "Suitcase 额外 Shadow"
    : `Shadow ${shadowId.split("-shadow-")[1] ?? shadowId}`;
}

function screamOutcomeLabel(
  outcome: NonNullable<HakoTurnView["power"]["lastScream"]>["outcome"],
): string {
  switch (outcome) {
    case "kept":
      return "对应 Diary 已解锁，已加入手牌";
    case "returned-to-bottom":
      return "对应 Diary 未解锁，已放回牌堆底部";
    case "time-of-despair":
      return "Time of Despair：放回底部并抽两张";
    case "empty-deck":
      return "牌堆为空";
  }
}

function isDangerousItemId(tileId: string): tileId is DangerousItemId {
  return (
    tileId === "ST-ITEM-08" ||
    tileId === "ST-ITEM-09" ||
    tileId === "ST-ITEM-10"
  );
}

function isWeaknessTileId(
  tileId: string,
): tileId is Extract<
  GameActionPayload,
  { type: "setup.weakness" }
>["weaknessTileId"] {
  return (
    tileId === "ST-WEAKNESS-01" ||
    tileId === "ST-WEAKNESS-02" ||
    tileId === "ST-WEAKNESS-03"
  );
}

function tileCategoryLabel(category: string): string {
  switch (category) {
    case "empty":
      return "EMPTY";
    case "diary":
      return "DIARY";
    case "combination":
      return "NUMBER";
    case "item":
      return "ITEM";
    case "weakness":
      return "WEAKNESS";
    case "hako-onna":
    case "hakobito":
      return "DANGER";
    default:
      return "TILE";
  }
}

function cardLabel(
  status: string,
  position: number,
  value: number | null,
): string {
  if (status === "face-down") {
    return `第 ${position + 1} 张面朝下的杂音卡`;
  }
  if (status === "revealed") {
    return `第 ${position + 1} 张公开杂音卡，数值 ${value ?? "未知"}`;
  }
  return `第 ${position + 1} 张杂音卡已取走`;
}

function newActionId(): string {
  return typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}
