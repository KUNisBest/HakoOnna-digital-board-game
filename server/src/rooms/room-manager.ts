import {
  createHash,
  randomBytes,
  randomInt,
  randomUUID,
} from "node:crypto";

import type {
  ActionResult,
  ClientSession,
  CreateRoomPayload,
  DangerousItemUseResultView,
  FireExtinguisherResponseView,
  FireExtinguisherResultView,
  FreeActionAvailabilityView,
  FreeActionOfferView,
  GameEndReason,
  GameActionPayload,
  HakoMovePreview,
  HakoPrivateView,
  HakoSetupView,
  HakoStartPreview,
  HakoTurnView,
  HakobitoMovePreview,
  HakobitoTurnView,
  InfraredGogglesStateView,
  JoinRoomPayload,
  P04RoomPreview,
  P06ForcedPeekView,
  PendingInfraredRewardView,
  P08BindingView,
  P08InterruptResultView,
  PeekResultView,
  PowerInterruptResultView,
  PublicBoardView,
  PublicEnemyRevealView,
  ReconnectPayload,
  ReconnectResponse,
  RoomDescription,
  RoomSnapshot,
  SafeAttemptView,
  SessionResponse,
  SetupSubPhase,
  SetupView,
  StoryItemActionAvailabilityView,
  StoryItemUseResultView,
  StoryTileSnapshot,
  VisitorActionDeclarationView,
  VisitorDeclaredAction,
  VisitorItemActionAvailabilityView,
  VisitorItemAnswer,
  VisitorItemPoolMode,
  VisitorItemQuestionView,
  VisitorItemSetupView,
  VisitorItemTableEntryView,
  VisitorItemUseResultView,
  VisitorItemCardSnapshot,
  VisitorSurrenderView,
  V10InspectionView,
  V10PublicResultView,
} from "@hako/shared";

import {
  HAKO_START_ROOM_IDS,
  availableMoves,
  boardLinks,
  connectedRoomIds,
  createBoard,
  moveVisitor,
  movesTowardRoom,
  placeVisitors,
  publicBoardRooms,
  publicBoardTiles,
  roomName,
  roomIdsForFloor,
  roomFloor,
  type BoardState,
} from "../game/board.ts";
import {
  BASIC_POWER_IDS,
  activateP06Interrupt,
  activateP07Interrupt,
  activateP08Interrupt,
  activateP10Interrupt,
  activatePowerCard,
  advancePowerSubPhase,
  beginHakoPowerTurn,
  blockedVisitorLinkIds,
  chooseInitialPower,
  clearP04PreviewRoom,
  completeP04Resolution,
  completeP10ThePhoneRings,
  createPowerState,
  finishPowerTurn,
  grantP08Interrupt,
  hakoMoveRules,
  hakoPowerTurnView,
  moveTimeOfDespairToBottom,
  powerCardSnapshot,
  p10StateView,
  publicPowerTableView,
  publicScreamView,
  returnP08BindingToHand,
  setP04PreviewRoom,
  screamPower,
  setPowerCard,
  removeSetPowerForStrangeCharm,
  syncHakoMoveCompletion,
  takeBackPowerCard,
  unlockedPowerIdsFromDiary,
  type PowerState,
} from "../game/powers.ts";
import { resolveP05PowerInterrupt } from "../game/power-interrupts.ts";
import {
  applyDangerousItemUse,
  applyP04Rearrange,
  addKnownTile,
  attemptSafe,
  assertVisitorCanRelinquishTile,
  bonesCandidateSlots,
  BASIC_VISITOR_ITEM_CARD_IDS,
  canUseInfraredGoggles,
  carriedItems,
  carriedTiles,
  choosePendingReplacement,
  chooseSafeCombination,
  chooseWeakness,
  chooseVisitorItemCard,
  clearVisitorItemUseForPlayer,
  clearVisitorSurrender,
  clearVisitorActionState,
  clearHakobitoPreview,
  clearHakoPreview,
  createHakobitoFromDeath,
  createFreeActionOffer,
  createHakobitoMovePreview,
  createHakoStartPreview,
  createPendingStorySetupState,
  createPendingPortableDecision,
  createPendingReplacement,
  createWalkieCheckIn,
  createP04RoomPreview,
  createPendingVisitorItemUse,
  createPendingInfraredReward,
  createHakoMovePreview,
  currentFireExtinguisherResponder,
  dangerousItemTargets,
  declareVisitorAction,
  cancelFreeActionOffer,
  canVisitorRelinquishTile,
  declineP06Interrupt,
  declineUnusedVisitorItemCard,
  declineFireExtinguisher,
  discardCarriedTiles,
  discardFreeActionTile,
  discardVisitorItemCards,
  endWalkieCheckIn,
  evaluateVisitorVictoryPossibility,
  hakoTurnView,
  hakobitoTurnView,
  forcedPeekView,
  hakoStolenItemView,
  isAllHakobitoReady,
  isFreeActionStoryTile,
  knownTileViews,
  interruptVisitorActionWithP06,
  infraredGogglesView,
  initializeVisitorItemSelection,
  lastDangerousItemUse,
  lastVisitorItemUseView,
  lastV10PublicResult,
  lastPeekView,
  markInfraredGogglesUsed,
  moveHakoOnna,
  moveHakobito,
  markP06ForcedPeekResolved,
  markInterruptOriginalActionCancelled,
  markVisitorActionResolved,
  openFireExtinguisherResponse,
  peekShadow,
  pendingInfraredRewardView,
  pendingReplacementStatusView,
  pendingReplacementView,
  planDangerousItemUse,
  pendingPeekView,
  placeBones,
  placeHakoStart,
  p07InterruptResultView,
  p07RandomStoryTileCandidates,
  p08BindingView,
  powerInterruptChainView,
  publicShadows,
  reconcileFreeActionOffers,
  resetPeekState,
  resetHakoMoveState,
  reconcileP08Binding,
  reconcileWalkieCheckIns,
  recordPowerInterrupt,
  reconcileVisitorSurrender,
  recordLastStoryItemUse,
  recordStrangeCharmOutOfPlay,
  resolveP08MyDearMary,
  resolveLetterFromBlackDreamVisitorItemUse,
  resolveCameraVisitorItemUse,
  resolveCrowbarVisitorItemUse,
  resolveFlashlightVisitorItemUse,
  respondToFreeActionOffer,
  resolvePendingPeek,
  resolveP07Steal,
  resolveSmartphoneVisitorItemUse,
  resolveSuitcaseVisitorItemUse,
  resolveVentriloquistDollInspection,
  recordFireExtinguisherResult,
  safeAttemptView,
  sendWalkieMessage,
  setHakoPreviewRoom,
  setHakobitoPreviewRoom,
  finishHakobitoTurn,
  findMaryHolderPlayerId,
  shadowSlotsForRoom,
  storyTileSnapshot,
  STRANGE_CHARM_TILE_ID,
  submitVisitorItemAnswer,
  suitcaseStateView,
  takeUnusedVisitorItemCard,
  cancelWalkieCheckIn,
  respondToWalkieCheckIn,
  useFireExtinguisher,
  validateVisitorItemUseRequest,
  visitorActionView,
  visitorItemCardSnapshot,
  visitorItemCards,
  visitorItemQuestionView,
  v10InspectionView,
  walkieCheckInViewForPlayer,
  weaknessTileOptions,
  type StoryState,
  type FreeActionOfferState,
} from "../game/story.ts";
import {
  RuleError,
  cancelHakoTurnWithFireExtinguisher,
  createNoiseGame,
  eliminateVisitor,
  eliminateVisitors,
  endHakoOnnaTurn,
  endVisitorTurn,
  enterHakoTurnAfterFireExtinguisher,
  flipNoiseCard,
  isVisitorTurnPhase,
  passWithNoiseCard,
  publicNoiseView,
  setVisitorNoiseRequirement,
  visitorsWin,
  type EndTurnCommand,
  type GameEvent,
  type NoiseActionCommand,
  type NoiseGameState,
  type ShuffleCards,
} from "../rules/noise.ts";
import type { RoomRepository } from "../persistence/room-repository.ts";
import type {
  PlayerRecord,
  RoomRecord,
} from "./room-record.ts";
import {
  classifyRoomForCleanup,
  type RoomRetentionCandidate,
  type RoomRetentionPolicy,
} from "./room-retention.ts";

export interface ConnectedPlayer {
  playerId: string;
  socketId: string;
}

type RoomCodeFactory = () => string;
type HakoSelector = (playerIds: string[]) => string;
const FIRE_EXTINGUISHER_TILE_ID = "ST-ITEM-06";

export interface RoomManagerOptions {
  roomCodeFactory?: RoomCodeFactory;
  shuffleCards?: ShuffleCards;
  selectHakoOnna?: HakoSelector;
  shuffleRooms?: (tileIds: string[]) => string[];
  shuffleStoryTiles?: <T>(values: T[]) => T[];
  shufflePowers?: <T>(values: T[]) => T[];
  /** 仅测试可跳过人工起点设置；生产默认 false。 */
  autoCompleteHakoStartSetup?: boolean;
  /** 仅测试/夹具可自动完成访客初始物品选择；生产默认 false。 */
  autoCompleteVisitorItemSetup?: boolean;
  /** 测试可注入稳定的访客选择顺序；生产使用加密随机洗牌。 */
  selectVisitorItemOrder?: (visitorIds: string[]) => string[];
  /** 测试可注入确定性的故事状态；生产环境始终使用 createStoryState。 */
  storyStateFactory?: (board: BoardState) => StoryState;
  /** 测试可注入确定性的 Power 手牌与牌堆。 */
  powerStateFactory?: () => PowerState;
  /** 仅测试/浏览器夹具使用，在自动完成设置后注入私有 Visitor 持有物。 */
  gameStateFixture?: (context: {
    board: BoardState;
    story: StoryState;
    hakoOnnaId: string;
    visitorIds: string[];
    game: NoiseGameState;
    players: PlayerRecord[];
  }) => void;
  /** 测试可注入确定性 P07 随机故事板块选择；返回值必须来自候选列表。 */
  selectRandomStoryTile?: (tileIds: readonly string[]) => string;
  /** 既有单元测试可继续直达动作；生产默认关闭，必须先公开声明。 */
  allowLegacyUnannouncedVisitorActions?: boolean;
  /** 提供仓储时，所有权威状态变更必须先可靠落盘再返回。 */
  repository?: RoomRepository;
  now?: () => number;
}

export class RoomError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = "RoomError";
    this.code = code;
  }
}

export class RoomManager {
  readonly #rooms = new Map<string, RoomRecord>();
  readonly #roomCodeFactory: RoomCodeFactory;
  readonly #shuffleCards: ShuffleCards | undefined;
  readonly #selectHakoOnna: HakoSelector;
  readonly #shuffleRooms: ((tileIds: string[]) => string[]) | undefined;
  readonly #shuffleStoryTiles: (<T>(values: T[]) => T[]) | undefined;
  readonly #storyStateFactory: ((board: BoardState) => StoryState) | undefined;
  readonly #shufflePowers: (<T>(values: T[]) => T[]) | undefined;
  readonly #powerStateFactory: (() => PowerState) | undefined;
  readonly #selectRandomStoryTile:
    | ((tileIds: readonly string[]) => string)
    | undefined;
  readonly #gameStateFixture: RoomManagerOptions["gameStateFixture"];
  readonly #allowLegacyUnannouncedVisitorActions: boolean;
  readonly #autoCompleteHakoStartSetup: boolean;
  readonly #autoCompleteVisitorItemSetup: boolean;
  readonly #selectVisitorItemOrder: ((visitorIds: string[]) => string[]) | undefined;
  readonly #repository: RoomRepository | undefined;
  readonly #now: () => number;

  constructor(options: RoomManagerOptions = {}) {
    this.#roomCodeFactory = options.roomCodeFactory ?? generateRoomCode;
    this.#shuffleCards = options.shuffleCards;
    this.#selectHakoOnna =
      options.selectHakoOnna ?? ((playerIds) => randomItem(playerIds));
    this.#shuffleRooms = options.shuffleRooms;
    this.#shuffleStoryTiles = options.shuffleStoryTiles;
    this.#storyStateFactory = options.storyStateFactory;
    this.#shufflePowers = options.shufflePowers;
    this.#powerStateFactory = options.powerStateFactory;
    this.#selectRandomStoryTile = options.selectRandomStoryTile;
    this.#gameStateFixture = options.gameStateFixture;
    this.#allowLegacyUnannouncedVisitorActions =
      options.allowLegacyUnannouncedVisitorActions ?? false;
    this.#autoCompleteHakoStartSetup =
      options.autoCompleteHakoStartSetup ?? false;
    this.#autoCompleteVisitorItemSetup =
      options.autoCompleteVisitorItemSetup ?? false;
    this.#selectVisitorItemOrder = options.selectVisitorItemOrder;
    this.#repository = options.repository;
    this.#now = options.now ?? Date.now;
    if (this.#repository) {
      for (const room of this.#repository.loadRooms()) {
        this.#assertRestoredRoom(room);
        room.players = room.players.map((player) => ({
          ...player,
          connected: false,
          socketId: null,
        }));
        this.#rooms.set(room.code, room);
      }
    }
  }

  createRoom(
    payload: CreateRoomPayload,
    socketId: string,
  ): SessionResponse {
    return this.#createAndPersistRoom((room) => {
      const player = this.#createPlayer(payload.displayName, socketId);
      room.hostPlayerId = player.id;
      room.visitorItemPoolMode =
        payload.visitorItemPoolMode ?? "house-unused-pool";
      room.players.push(player);
      this.#touch(room);
      return {
        session: sessionFor(room, player),
        snapshot: this.#snapshotFor(room, player.id),
      };
    });
  }

  joinRoom(payload: JoinRoomPayload, socketId: string): SessionResponse {
    const room = this.#requireRoom(payload.roomCode);
    return this.#commitRoomMutation(room, () => {
      if (room.status !== "lobby") {
        throw new RoomError("GAME_ALREADY_STARTED", "游戏已经开始，不能再加入。");
      }
      if (room.players.length >= 5) {
        throw new RoomError("ROOM_FULL", "房间最多容纳 5 名玩家。");
      }
      const duplicateName = room.players.some(
        (player) =>
          player.displayName.toLocaleLowerCase() ===
          payload.displayName.toLocaleLowerCase(),
      );
      if (duplicateName) {
        throw new RoomError("DISPLAY_NAME_TAKEN", "房间内已有同名玩家。");
      }

      const player = this.#createPlayer(payload.displayName, socketId);
      room.players.push(player);
      this.#appendLog(room, `${player.displayName} 加入了房间。`);
      this.#touch(room);

      return {
        session: sessionFor(room, player),
        snapshot: this.#snapshotFor(room, player.id),
      };
    });
  }

  reconnect(
    payload: ReconnectPayload,
    socketId: string,
  ): ReconnectResponse {
    const room = this.#requireRoom(payload.roomCode);
    return this.#commitRoomMutation(room, () => {
      const player = this.#requirePlayer(room, payload.playerId);
      if (player.reconnectToken !== payload.reconnectToken) {
        throw new RoomError("INVALID_RECONNECT_TOKEN", "重连凭据无效。");
      }

      const previousSocketId = player.socketId;
      player.socketId = socketId;
      player.connected = true;
      this.#appendLog(room, `${player.displayName} 已重新连接。`);
      this.#touch(room);

      return {
        session: sessionFor(room, player),
        snapshot: this.#snapshotFor(room, player.id),
        replacedSocketId:
          previousSocketId && previousSocketId !== socketId
            ? previousSocketId
            : null,
      };
    });
  }

  startGame(roomCode: string, playerId: string): RoomSnapshot {
    const room = this.#requireRoom(roomCode);
    return this.#commitRoomMutation(room, () => {
      return this.#startGameInMemory(room, playerId);
    });
  }

  #startGameInMemory(room: RoomRecord, playerId: string): RoomSnapshot {
    this.#requirePlayer(room, playerId);
    if (room.hostPlayerId !== playerId) {
      throw new RoomError("HOST_ONLY", "只有房主可以开始游戏。");
    }
    if (room.status !== "lobby") {
      throw new RoomError("GAME_ALREADY_STARTED", "游戏已经开始。");
    }
    if (room.players.length < 3 || room.players.length > 5) {
      throw new RoomError(
        "INVALID_PLAYER_COUNT",
        "第 4 版需要 3 至 5 名玩家（1 名箱女和 2 至 4 名访客）。",
      );
    }
    if (room.players.some((player) => !player.connected)) {
      throw new RoomError(
        "PLAYER_DISCONNECTED",
        "所有玩家重新连接后才能开始游戏。",
      );
    }

    const playerIds = room.players.map((player) => player.id);
    const hakoOnnaId = this.#selectHakoOnna([...playerIds]);
    if (!playerIds.includes(hakoOnnaId)) {
      throw new RoomError("INVALID_HAKO_SELECTION", "箱女角色分配无效。");
    }

    for (const player of room.players) {
      player.role =
        player.id === hakoOnnaId ? "hako-onna" : "visitor";
    }
    const visitorOrder = playerIds.filter((id) => id !== hakoOnnaId);
    const board = createBoard({
      ...(this.#shuffleRooms ? { shuffle: this.#shuffleRooms } : {}),
    });
    placeVisitors(board, visitorOrder);
    room.game = createNoiseGame({
      hakoOnnaId,
      visitorOrder,
      ...(this.#shuffleCards
        ? { shuffleCards: this.#shuffleCards }
        : {}),
    });
    room.board = board;
    room.story = this.#storyStateFactory
      ? this.#storyStateFactory(board)
      : createPendingStorySetupState(board);
    initializeVisitorItemSelection({
      story: room.story,
      order: this.#visitorItemSelectionOrder(visitorOrder),
      poolMode: room.visitorItemPoolMode,
    });
    room.powers = this.#powerStateFactory
      ? this.#powerStateFactory()
      : createPowerState(
          {
            deferInitialSelection: true,
            ...(this.#shufflePowers
              ? { shuffle: this.#shufflePowers }
              : {}),
          },
        );
    room.revision = 0;
    room.processedActions = {};
    if (this.#autoCompleteVisitorItemSetup) {
      this.#completeVisitorItemSetupForTests(room);
    }
    if (this.#autoCompleteHakoStartSetup) {
      this.#completeSetupForTests(room);
    }
    this.#gameStateFixture?.({
      board: room.board,
      story: room.story,
      hakoOnnaId,
      visitorIds: [...visitorOrder],
      game: room.game,
      players: room.players,
    });
    room.status = determineSetupPhase(room.story, room.powers)
      ? "setup"
      : "playing";
    this.#appendLog(
      room,
      this.#autoCompleteVisitorItemSetup
        ? this.#autoCompleteHakoStartSetup
          ? "游戏开始，杂音牌已按 3×2 面朝下排列。"
          : "访客初始物品已由测试夹具分配，箱女开始秘密布置。"
        : "游戏开始：访客依次公开选择初始 Visitor Item card。",
    );
    this.#touch(room);
    return this.#snapshotFor(room, playerId);
  }

  performAction(
    roomCode: string,
    playerId: string,
    action: GameActionPayload,
  ): ActionResult {
    const room = this.#requireRoom(roomCode);
    return this.#commitRoomMutation(room, () => {
      const result = this.#performActionInMemory(room, playerId, action);
      if (result.duplicate) {
        return result;
      }
      this.#finalizeAfterStateChange(room);
      return {
        snapshot: this.#snapshotFor(room, playerId),
        duplicate: false,
      };
    });
  }

  #performActionInMemory(
    room: RoomRecord,
    playerId: string,
    action: GameActionPayload,
  ): ActionResult {
    this.#requirePlayer(room, playerId);

    // 房间层统一检查 actionId，防止不同子系统之间复用同一标识。
    const signature = actionSignature(action, playerId);
    const processedSignature = room.processedActions[action.actionId];
    if (processedSignature) {
      if (processedSignature !== signature) {
        throw new RuleError(
          "ACTION_ID_CONFLICT",
          "同一个 actionId 不能用于不同动作。",
        );
      }
      return {
        snapshot: this.#snapshotFor(room, playerId),
        duplicate: true,
      };
    }

    if (room.status === "setup") {
      if (
        !room.game ||
        !room.board ||
        !room.story ||
        !room.powers
      ) {
        throw new RoomError("GAME_NOT_STARTED", "游戏尚未开始。");
      }
      return this.#performSetupAction(
        room,
        playerId,
        action,
        signature,
      );
    }

    if (isSetupAction(action.type)) {
      throw new RuleError(
        "SETUP_ALREADY_COMPLETED",
        "箱女已经完成开局秘密设置。",
      );
    }

    if (
      room.status !== "playing" ||
      !room.game ||
      !room.board ||
      !room.story ||
      !room.powers
    ) {
      throw new RoomError("GAME_NOT_STARTED", "游戏尚未开始。");
    }

    if (room.game.phase === "GAME_OVER") {
      throw new RuleError("GAME_OVER", "游戏已经结束，不能继续改变状态。");
    }
    this.#syncP08NoiseRequirement(room);
    this.#reconcileWalkieCheckIns(room);

    if (
      room.story.pendingReplacement &&
      action.type !== "peek.replacement.choose"
    ) {
      throw new RuleError(
        "REPLACEMENT_PENDING",
        "请先完成移除板块的逐项补位选择。",
      );
    }

    if (action.type.startsWith("visitor.surrender.")) {
      return this.#performVisitorSurrender(
        room,
        playerId,
        action,
        signature,
      );
    }

    if (
      room.story.pendingPeek &&
      action.type !== "shadow.take" &&
      action.type !== "shadow.leave"
    ) {
      throw new RuleError(
        "PEEK_DECISION_PENDING",
        "请先处理当前暗格的查看结果。",
      );
    }

    if (
      room.story.pendingSafe &&
      action.type !== "safe.attempt" &&
      action.type !== "turn.endVisitor"
    ) {
      throw new RuleError(
        "SAFE_DECISION_PENDING",
        "请先完成 Safe 组合尝试或结束本回合。",
      );
    }

    if (
      room.story.pendingVisitorItemUse?.status ===
        "awaiting_hako_answer" &&
      action.type !== "visitor.item.answer"
    ) {
      throw new RuleError(
        "VISITOR_ITEM_ANSWER_PENDING",
        "Visitor Item card 正在等待箱女回答，不能插入其他动作。",
      );
    }

    if (
      room.story.pendingInfraredReward &&
      action.type !== "visitor.item.takeUnused" &&
      action.type !== "visitor.item.declineUnused"
    ) {
      throw new RuleError(
        "INFRARED_REWARD_PENDING",
        "请先取得或放弃 Infrared Goggles 的未使用 Visitor Item 奖励。",
      );
    }

    if (
      action.type === "visitor.action.declare" ||
      action.type === "visitor.action.resolve" ||
      action.type === "visitor.item.answer" ||
      action.type === "visitor.item.takeUnused" ||
      action.type === "visitor.item.declineUnused" ||
      action.type === "peek.replacement.choose" ||
      action.type === "power.p06.decline" ||
      action.type === "power.p06.interrupt" ||
      action.type === "power.p06.peek" ||
      action.type === "power.p07.stealVisitorItem" ||
      action.type === "power.p07.stealRandomTile" ||
      action.type === "power.p08.interrupt" ||
      action.type === "power.p10.interrupt"
    ) {
      return this.#performVisitorActionProtocol(
        room,
        playerId,
        action,
        signature,
      );
    }

    if (action.type.startsWith("visitor.freeAction.")) {
      return this.#performFreeAction(
        room,
        playerId,
        action,
        signature,
      );
    }

    if (
      (action.type === "visitor.move" ||
        action.type === "shadow.peek" ||
        action.type === "item.useDangerous") &&
      !this.#allowLegacyUnannouncedVisitorActions
    ) {
      throw new RuleError(
        "VISITOR_ACTION_DECLARATION_REQUIRED",
        "访客必须先公开声明主动作和目标，再通过中断窗口结算。",
      );
    }

    if (action.type === "item.useDangerous") {
      if (room.game.phase !== "VISITOR_MAIN_ACTION") {
        throw new RuleError(
          "INVALID_PHASE",
          "只有访客主动作阶段可以使用危险物品。",
        );
      }
      if (currentVisitorId(room.game) !== playerId) {
        throw new RuleError(
          "NOT_CURRENT_VISITOR",
          "只有当前访客可以使用危险物品。",
        );
      }
      if (room.board.mainActionUsed) {
        throw new RuleError(
          "MAIN_ACTION_ALREADY_USED",
          "本回合的主动作已经使用。",
        );
      }

      const nextBoard = structuredClone(room.board);
      const nextStory = structuredClone(room.story);
      const nextPowers = structuredClone(room.powers);
      const plan = planDangerousItemUse(
        nextBoard,
        nextStory,
        playerId,
        action.itemId,
        action.shadowId,
      );
      let nextGame = room.game;
      const result = applyDangerousItemUse(nextStory, plan, {
        eliminatedAt: this.#now(),
        round: nextGame.round,
        actionId: action.actionId,
        turnId: nextGame.visitorTurnId,
      });
      nextBoard.mainActionUsed = true;
      let deathDiscarded: StoryTileSnapshot[] = [];
      let deathDiscardedVisitorItemCards: VisitorItemCardSnapshot[] = [];

      if (result.outcome === "hako-defeated") {
        nextGame = visitorsWin(nextGame, "hako-onna-defeated");
      } else if (result.outcome === "wrong-weakness") {
        const death = this.#turnVisitorIntoHakobitoState(
          nextGame,
          nextBoard,
          nextStory,
          nextPowers,
          playerId,
          action.shadowId,
        );
        nextGame = death.game;
        deathDiscarded = death.discarded;
        deathDiscardedVisitorItemCards =
          death.discardedVisitorItemCards;
        this.#requirePlayer(room, playerId).role = "hakobito";
        nextBoard.mainActionUsed = false;
      }

      Object.assign(room.board, nextBoard);
      Object.assign(room.story, nextStory);
      Object.assign(room.powers, nextPowers);
      room.game = nextGame;
      if (nextGame.phase !== "VISITOR_MAIN_ACTION") {
        resetPeekState(room.story);
        resetHakoMoveState(room.story);
      }
      room.revision += 1;
      room.processedActions[action.actionId] = signature;
      const actorName = this.#requirePlayer(room, playerId).displayName;
      const targetNumber =
        action.shadowId.split("-shadow-")[1] ?? action.shadowId;
      this.#appendLog(
        room,
        `${actorName} 对 ${roomName(plan.targetRoomId)} 的 Shadow ${targetNumber} 使用了 ${plan.itemName}。`,
      );
      this.#appendLog(room, result.message);
      if (result.removedTileNames.length > 0) {
        this.#appendLog(
          room,
          `${result.removedTileNames.join("、")} 与 ${plan.itemName} 已移出游戏，目标 Shadow 不补 Empty。`,
        );
      }
      if (result.removedHakobitoPlayerIds.length > 0) {
        this.#appendLog(
          room,
          `${result.removedHakobitoPlayerIds
            .map(
              (eliminatedPlayerId) =>
                room.players.find(
                  (candidate) => candidate.id === eliminatedPlayerId,
                )?.displayName ?? eliminatedPlayerId,
            )
            .join("、")} 的 Hakobito 已被永久移出游戏。`,
        );
      }
      if (result.outcome === "wrong-weakness") {
        const discardedNames = [
          ...deathDiscarded.map((tile) => tile.displayName),
          ...deathDiscardedVisitorItemCards.map(
            (card) =>
              card.officialName ??
              `Visitor Item ${card.id}（内容待确认）`,
          ),
        ];
        if (discardedNames.length > 0) {
          this.#appendLog(
            room,
            `${actorName} 公开并移出剩余携带物：${discardedNames.join("、")}。`,
          );
        }
        this.#appendLog(
          room,
          `${actorName} 因错误使用弱点物品死亡，成为 Hakobito。`,
        );
      }
      this.#touch(room);
      return {
        snapshot: this.#snapshotFor(room, playerId),
        duplicate: false,
      };
    }

    if (
      action.type === "fireExtinguisher.use" ||
      action.type === "fireExtinguisher.decline"
    ) {
      if (room.game.phase !== "FIRE_EXTINGUISHER_RESPONSE") {
        throw new RuleError(
          "INVALID_PHASE",
          "当前没有等待处理的 Fire Extinguisher 声音响应。",
        );
      }
      const responderId = currentFireExtinguisherResponder(room.story);
      if (responderId !== playerId) {
        throw new RuleError(
          "NOT_CURRENT_FIRE_EXTINGUISHER_RESPONDER",
          "当前不是你响应 Fire Extinguisher 的时机。",
        );
      }

      const nextStory = structuredClone(room.story);
      if (action.type === "fireExtinguisher.use") {
        useFireExtinguisher(nextStory, playerId, {
          actionId: action.actionId,
          turnId: room.game.visitorTurnId,
          gameRound: room.game.round,
        });
        room.game = cancelHakoTurnWithFireExtinguisher(
          room.game,
          this.#shuffleCards
            ? { shuffleCards: this.#shuffleCards }
            : {},
        );
        const nextVisitorId = currentVisitorId(room.game);
        recordFireExtinguisherResult(nextStory, nextVisitorId);
        Object.assign(room.story, nextStory);
        room.board.mainActionUsed = false;
        resetPeekState(room.story);
        resetHakoMoveState(room.story);
        this.#appendLog(
          room,
          "Fire Extinguisher 已移出游戏：箱女回合被取消，杂音系统重置，由发出声音的访客重新开始。",
        );
      } else {
        const allDeclined = declineFireExtinguisher(nextStory, playerId);
        Object.assign(room.story, nextStory);
        if (allDeclined) {
          room.board.mainActionUsed = false;
          resetPeekState(room.story);
          const phaseAfterInterrupt = this.#resolveP05AfterResponse(
            room,
            action.actionId,
          );
          if (phaseAfterInterrupt === "GAME_OVER") {
            this.#appendLog(room, "所有访客均已死亡，箱女获胜。");
          } else {
            room.game = enterHakoTurnAfterFireExtinguisher(room.game);
            this.#beginHakoTurn(room);
            this.#appendLog(
              room,
              "声音响应已放弃，箱女开始正常回合。",
            );
          }
        } else {
          this.#appendLog(
            room,
            "声音响应继续等待下一位合法持有者。",
          );
        }
      }
      room.revision += 1;
      room.processedActions[action.actionId] = signature;
      this.#touch(room);
      return {
        snapshot: this.#snapshotFor(room, playerId),
        duplicate: false,
      };
    }

    if (action.type === "visitor.move") {
      if (room.game.phase !== "VISITOR_MAIN_ACTION") {
        throw new RuleError(
          "INVALID_PHASE",
          "只有访客主动作阶段可以移动。",
        );
      }
      if (currentVisitorId(room.game) !== playerId) {
        throw new RuleError(
          "NOT_CURRENT_VISITOR",
          "只有当前访客可以移动。",
        );
      }
      // 移动只改变地图位置，不复制或改写杂音状态机。
      moveVisitor(
        room.board,
        playerId,
        action.roomId,
        blockedVisitorLinkIds(room.powers),
      );
      room.revision += 1;
      room.processedActions[action.actionId] = signature;
      this.#appendLog(
        room,
        `${this.#requirePlayer(room, playerId).displayName} 移动到了 ${roomName(action.roomId)}。`,
      );
      this.#touch(room);
      return {
        snapshot: this.#snapshotFor(room, playerId),
        duplicate: false,
      };
    }

    if (action.type === "hako.scream") {
      const { game, board, story, powers } = this.#requireStoryGame(room);
      this.#requireHakoPowerActor(game, playerId);
      if (!board.hakoRoomId) {
        throw new RuleError(
          "HAKO_START_NOT_READY",
          "箱女的秘密起始位置尚未设置。",
        );
      }
      const resolved = screamPower(
        powers,
        board.hakoRoomId,
        story.diaryTiles,
      );
      room.powers = resolved.state;
      room.revision += 1;
      room.processedActions[action.actionId] = signature;
      this.#appendLog(
        room,
        `箱女发出了 Scream，并公开指出自己在 ${resolved.result.roomName}。`,
      );
      this.#touch(room);
      return {
        snapshot: this.#snapshotFor(room, playerId),
        duplicate: false,
      };
    }

    if (action.type === "power.set") {
      const { game, powers } = this.#requireStoryGame(room);
      this.#requireHakoPowerActor(game, playerId);
      room.powers = setPowerCard(powers, action.cardId, action.slot);
      room.revision += 1;
      room.processedActions[action.actionId] = signature;
      this.#appendLog(room, "箱女设置了一张 Power。");
      this.#touch(room);
      return {
        snapshot: this.#snapshotFor(room, playerId),
        duplicate: false,
      };
    }

    if (action.type === "power.takeBack") {
      const { game, powers } = this.#requireStoryGame(room);
      this.#requireHakoPowerActor(game, playerId);
      room.powers = takeBackPowerCard(powers, action.cardId);
      room.revision += 1;
      room.processedActions[action.actionId] = signature;
      this.#appendLog(room, "箱女收回了一张已设置的 Power。");
      this.#touch(room);
      return {
        snapshot: this.#snapshotFor(room, playerId),
        duplicate: false,
      };
    }

    if (action.type === "power.activate") {
      const { game, board, story, powers } = this.#requireStoryGame(room);
      this.#requireHakoPowerActor(game, playerId);
      const unlockedCount = unlockedPowerIdsFromDiary(
        story.diaryTiles,
      ).length;
      const resolved = activatePowerCard(
        powers,
        board,
        action.cardId,
        action.doorLinkId,
        unlockedCount,
      );
      room.powers = resolved.state;
      room.revision += 1;
      room.processedActions[action.actionId] = signature;
      if (action.cardId === "P03") {
        const barrier = resolved.state.doorBarrier;
        if (barrier) {
          this.#appendLog(
            room,
            `Locked Door：Door Barrier 已放置在 ${roomName(barrier.fromRoomId)} ↔ ${roomName(barrier.toRoomId)}。`,
          );
        }
      } else {
        this.#appendLog(room, "箱女激活了一张已设置的 Power。");
      }
      this.#touch(room);
      return {
        snapshot: this.#snapshotFor(room, playerId),
        duplicate: false,
      };
    }

    if (action.type === "power.p04.resolve") {
      const { game, board, story, powers } = this.#requireStoryGame(room);
      this.#requireHakoPowerActor(game, playerId);
      if (
        !powers.currentTurn ||
        powers.currentTurn.currentSubPhase !== "POWER_ACTIVATE" ||
        powers.pendingP04?.stage !== "PENDING_P04_REARRANGE" ||
        powers.pendingP04.roomId !== action.roomId
      ) {
        throw new RuleError(
          "P04_PREVIEW_REQUIRED",
          "必须先由服务器完成所选房间的私有预览，才能提交 Moving Things。",
        );
      }

      const nextBoard = structuredClone(board);
      const nextStory = structuredClone(story);
      const nextPowers = structuredClone(powers);
      applyP04Rearrange(nextBoard, nextStory, {
        roomId: action.roomId,
        moves: action.moves,
        flipFaceDown: action.flipFaceDown,
      });
      const resolvedPowers = completeP04Resolution(nextPowers);

      Object.assign(room.board, nextBoard);
      Object.assign(room.story, nextStory);
      room.powers = resolvedPowers;
      room.revision += 1;
      room.processedActions[action.actionId] = signature;
      this.#appendLog(room, "箱女使用了 Moving Things。");
      this.#touch(room);
      return {
        snapshot: this.#snapshotFor(room, playerId),
        duplicate: false,
      };
    }

    if (action.type === "hako.advanceSubPhase") {
      const { game, story, powers } = this.#requireStoryGame(room);
      this.#requireHakoPowerActor(game, playerId);
      const turn = powers.currentTurn;
      if (!turn) {
        throw new RuleError(
          "POWER_TURN_NOT_ACTIVE",
          "当前没有箱女 Power 回合。",
        );
      }
      if (turn.currentSubPhase === "MOVE") {
        story.hakoMoveFinished = true;
      }
      room.powers = advancePowerSubPhase(
        powers,
        isAllHakobitoReady(story),
      );
      room.revision += 1;
      room.processedActions[action.actionId] = signature;
      this.#appendLog(room, "箱女推进了回合子阶段。");
      this.#touch(room);
      return {
        snapshot: this.#snapshotFor(room, playerId),
        duplicate: false,
      };
    }

    if (action.type === "hako.move") {
      if (room.game.phase !== "HAKO_TURN") {
        throw new RuleError(
          "INVALID_PHASE",
          "只有箱女回合可以执行秘密移动。",
        );
      }
      if (room.game.hakoOnnaId !== playerId) {
        throw new RuleError(
          "NOT_HAKO_ONNA",
          "只有箱女本人可以执行秘密移动。",
        );
      }
      if (
        !room.powers?.currentTurn ||
        room.powers.currentTurn.currentSubPhase !== "MOVE"
      ) {
        throw new RuleError(
          "INVALID_HAKO_SUB_PHASE",
          "只有 MOVE 子阶段可以执行秘密移动。",
        );
      }
      const rules = hakoMoveRules(room.powers);
      const legalRoomIds = this.#hakoLegalRoomIds(
        room.board,
        room.powers,
      );
      moveHakoOnna(room.board, room.story, {
        roomId: action.roomId,
        shadowId: action.shadowId,
        flipFaceDown: action.flipFaceDown,
      }, {
        legalRoomIds,
        moveLimit: rules.moveLimit,
      });
      room.revision += 1;
      room.processedActions[action.actionId] = signature;
      this.#appendLog(room, "箱女完成了秘密移动。");
      this.#touch(room);
      return {
        snapshot: this.#snapshotFor(room, playerId),
        duplicate: false,
      };
    }

    if (action.type === "hakobito.move") {
      if (room.game.phase !== "HAKO_TURN") {
        throw new RuleError(
          "INVALID_PHASE",
          "Hakobito 只能在箱女回合移动。",
        );
      }
      if (this.#requirePlayer(room, playerId).role !== "hakobito") {
        throw new RuleError(
          "NOT_HAKOBITO",
          "只有对应死亡玩家本人可以移动该 Hakobito。",
        );
      }
      if (
        !room.powers?.currentTurn ||
        room.powers.currentTurn.currentSubPhase !== "MOVE"
      ) {
        throw new RuleError(
          "INVALID_HAKO_SUB_PHASE",
          "Hakobito 只能在 MOVE 子阶段行动。",
        );
      }
      moveHakobito(room.board, room.story, playerId, {
        roomId: action.roomId,
        shadowId: action.shadowId,
        flipFaceDown: action.flipFaceDown,
      });
      room.powers = syncHakoMoveCompletion(
        room.powers,
        isAllHakobitoReady(room.story),
      );
      room.revision += 1;
      room.processedActions[action.actionId] = signature;
      this.#appendLog(room, "一名 Hakobito 完成了秘密移动。");
      this.#touch(room);
      return {
        snapshot: this.#snapshotFor(room, playerId),
        duplicate: false,
      };
    }

    if (action.type === "hakobito.finish") {
      if (room.game.phase !== "HAKO_TURN") {
        throw new RuleError(
          "INVALID_PHASE",
          "Hakobito 只能在箱女回合完成行动。",
        );
      }
      if (this.#requirePlayer(room, playerId).role !== "hakobito") {
        throw new RuleError(
          "NOT_HAKOBITO",
          "只有对应死亡玩家本人可以结束 Hakobito 行动。",
        );
      }
      if (
        !room.powers?.currentTurn ||
        room.powers.currentTurn.currentSubPhase !== "MOVE"
      ) {
        throw new RuleError(
          "INVALID_HAKO_SUB_PHASE",
          "Hakobito 只能在 MOVE 子阶段完成行动。",
        );
      }
      finishHakobitoTurn(room.story, playerId);
      room.powers = syncHakoMoveCompletion(
        room.powers,
        isAllHakobitoReady(room.story),
      );
      room.revision += 1;
      room.processedActions[action.actionId] = signature;
      this.#appendLog(room, "一名 Hakobito 本轮不移动。");
      this.#touch(room);
      return {
        snapshot: this.#snapshotFor(room, playerId),
        duplicate: false,
      };
    }

    if (action.type === "safe.attempt") {
      if (!isVisitorTurnPhase(room.game.phase)) {
        throw new RuleError(
          "INVALID_PHASE",
          "只有访客主动作阶段查看 Safe 后才能尝试组合。",
        );
      }
      if (currentVisitorId(room.game) !== playerId) {
        throw new RuleError(
          "NOT_CURRENT_VISITOR",
          "只有当前访客可以尝试 Safe 组合。",
        );
      }
      const pending = safeAttemptView(room.story, playerId);
      if (!pending) {
        throw new RuleError(
          "NO_PENDING_SAFE",
          "只有在查看 Safe 后才可以尝试组合。",
        );
      }
      const currentRoomId = room.board.positions[playerId];
      const shadow = room.board.shadowSlots.find(
        (candidate) => candidate.shadowId === pending.shadowId,
      );
      if (
        !shadow ||
        !currentRoomId ||
        shadow.roomId !== currentRoomId ||
        action.shadowId !== pending.shadowId
      ) {
        throw new RuleError(
          "SAFE_NOT_IN_ROOM",
          "只能尝试自己当前房间中刚查看的 Safe。",
        );
      }
      const resolution = attemptSafe(
        room.story,
        playerId,
        action.shadowId,
        action.numbers,
      );
      if (resolution.peekResult) {
        const chainResult: PeekResultView = {
          ...structuredClone(resolution.peekResult),
          message: resolution.correct
            ? resolution.keyRingGranted
              ? "Safe 已打开，Key Ring 已加入同一访客。"
              : "Safe 已经打开。"
            : "Safe 组合错误，本回合结束；已移除的 Diary 仍需逐张处理补位。",
        };
        const reward =
          resolution.correct &&
          resolution.v13DiaryTileIds.length > 0
            ? createPendingInfraredReward({
                story: room.story,
                pendingPeekId: randomUUID(),
                playerId,
                source:
                  room.game.phase === "FORCED_PEEK"
                    ? "p06-forced-peek"
                    : "visitor-peek",
                sourceActionId: action.actionId,
                diaryTileIds: resolution.v13DiaryTileIds,
                portableTileIds: resolution.portableTileIds,
                peekResult: chainResult,
              })
            : null;
        if (!reward && resolution.portableTileIds.length > 0) {
          createPendingPortableDecision(room.story, {
            playerId,
            result: chainResult,
          });
        } else if (!reward) {
          const shadow = room.board.shadowSlots.find(
            (candidate) =>
              candidate.shadowId === resolution.peekResult?.shadowId,
          );
          if (!shadow) {
            throw new RuleError(
              "SAFE_SHADOW_MISSING",
              "Safe 原始 Shadow 已丢失，不能继续补位。",
            );
          }
          this.#openReplacementAfterPeek({
            story: room.story,
            playerId,
            source:
              room.game.phase === "FORCED_PEEK"
                ? "p06-forced-peek"
                : "visitor-peek",
            sourceActionId: action.actionId,
            roomId: shadow.roomId,
            result: chainResult,
          });
        }
      }
      this.#settlePeekChain(room.story, action.actionId);
      room.revision += 1;
      room.processedActions[action.actionId] = signature;
      this.#appendLog(
        room,
        resolution.correct
          ? `${this.#requirePlayer(room, playerId).displayName} 打开了安全箱并取得 Key Ring。`
          : `${this.#requirePlayer(room, playerId).displayName} 的密码尝试失败，本回合结束。`,
      );
      this.#touch(room);
      return {
        snapshot: this.#snapshotFor(room, playerId),
        duplicate: false,
      };
    }

    if (action.type === "shadow.peek") {
      if (room.game.phase !== "VISITOR_MAIN_ACTION") {
        throw new RuleError(
          "INVALID_PHASE",
          "只有访客主动作阶段可以查看暗格。",
        );
      }
      if (currentVisitorId(room.game) !== playerId) {
        throw new RuleError(
          "NOT_CURRENT_VISITOR",
          "只有当前访客可以查看暗格。",
        );
      }
      if (room.board.mainActionUsed) {
        throw new RuleError(
          "MAIN_ACTION_ALREADY_USED",
          "本回合的主动作已经使用。",
        );
      }
      const currentRoomId = room.board.positions[playerId];
      const shadow = room.board.shadowSlots.find(
        (candidate) => candidate.shadowId === action.shadowId,
      );
      if (!shadow || shadow.roomId !== currentRoomId) {
        throw new RuleError(
          "SHADOW_NOT_IN_ROOM",
          "只能查看自己当前房间里的暗格。",
        );
      }
      // Peek 结果只保存在调查者个人状态中，公开日志不包含板块内容。
      const result = peekShadow(
        room.story,
        action.shadowId,
        playerId,
      );
      room.board.mainActionUsed = true;
      if (
        !result.visitorDied &&
        !result.visitorsWinRoute &&
        !room.story.pendingSafe &&
        !room.story.pendingPeek
      ) {
        this.#openReplacementAfterPeek({
          story: room.story,
          playerId,
          source: "visitor-peek",
          sourceActionId: action.actionId,
          roomId: shadow.roomId,
          result,
        });
      }
      this.#settlePeekChain(room.story, action.actionId);
      room.revision += 1;
      room.processedActions[action.actionId] = signature;
      this.#appendLog(
        room,
        `${this.#requirePlayer(room, playerId).displayName} 查看了${roomName(shadow.roomId)}的一个暗格。`,
      );
      if (result.visitorDied) {
        this.#turnVisitorIntoHakobito(
          room,
          playerId,
          action.shadowId,
        );
      } else if (result.visitorsWinRoute) {
        room.game = visitorsWin(
          room.game,
          visitorWinReasonFromPeek(result),
        );
        this.#appendLog(
          room,
          `${this.#requirePlayer(room, playerId).displayName} 触发了访客胜利条件，访客阵营获胜。`,
        );
      }
      this.#touch(room);
      return {
        snapshot: this.#snapshotFor(room, playerId),
        duplicate: false,
      };
    }

    if (
      action.type === "shadow.take" ||
      action.type === "shadow.leave"
    ) {
      if (!isVisitorTurnPhase(room.game.phase)) {
        throw new RuleError(
          "INVALID_PHASE",
          "当前阶段不能处理暗格结果。",
        );
      }
      if (currentVisitorId(room.game) !== playerId) {
        throw new RuleError(
          "NOT_CURRENT_VISITOR",
          "只有当前访客可以处理暗格结果。",
        );
      }
      // 可携带板块在玩家做出明确选择前不能结束回合。
      const pendingTakeTileIds =
        action.type === "shadow.take"
          ? [...(room.story.pendingPeek?.tileIds ?? [])]
          : [];
      resolvePendingPeek(
        room.story,
        playerId,
        action.type === "shadow.take",
      );
      const result = room.story.lastPeek[playerId];
      const shadow = result
        ? room.board.shadowSlots.find(
            (candidate) => candidate.shadowId === result.shadowId,
          )
        : null;
      if (result && shadow) {
        this.#openReplacementAfterPeek({
          story: room.story,
          playerId,
          source:
            room.game.phase === "FORCED_PEEK"
              ? "p06-forced-peek"
              : "visitor-peek",
          sourceActionId: action.actionId,
          roomId: shadow.roomId,
          result,
          additionalRemovedTileIds: pendingTakeTileIds,
        });
      }
      this.#settlePeekChain(room.story, action.actionId);
      room.revision += 1;
      room.processedActions[action.actionId] = signature;
      this.#appendLog(
        room,
        action.type === "shadow.take"
          ? `${this.#requirePlayer(room, playerId).displayName} 拿走了一个调查板块。`
          : `${this.#requirePlayer(room, playerId).displayName} 将一个调查板块留在原处。`,
      );
      this.#touch(room);
      return {
        snapshot: this.#snapshotFor(room, playerId),
        duplicate: false,
      };
    }

    if (
      action.type === "turn.endHakoOnna" &&
      !isAllHakobitoReady(room.story)
    ) {
      throw new RuleError(
        "HAKOBITO_ACTION_PENDING",
        "仍有 Hakobito 未完成本回合行动。",
      );
    }

    if (
      action.type === "turn.endHakoOnna" &&
      room.powers?.currentTurn?.currentSubPhase !== "HAKO_TURN_END"
    ) {
      throw new RuleError(
        "INVALID_HAKO_SUB_PHASE",
        "必须依次完成 Scream、Set Power、Activate Power 和 Move 后才能结束箱女回合。",
      );
    }

    if (
      action.type === "turn.endVisitor" &&
      room.game.phase === "VISITOR_ACTION_DECLARED" &&
      room.story.visitorActionIntent?.status === "declared"
    ) {
      throw new RuleError(
        "DECLARED_ACTION_RESOLUTION_REQUIRED",
        "已声明行动必须先结算，不能直接结束访客回合。",
      );
    }

    if (
      action.type === "turn.endVisitor" &&
      room.game.phase === "FORCED_PEEK" &&
      room.story.p06ForcedPeek?.status === "pending"
    ) {
      throw new RuleError(
        "P06_FORCED_PEEK_REQUIRED",
        "P06 强制 Peek 尚未完成，不能结束访客回合。",
      );
    }

    let result;
    switch (action.type) {
      case "noise.flip": {
        const command: NoiseActionCommand = {
          playerId,
          cardPosition: action.cardPosition,
          actionId: action.actionId,
        };
        result = flipNoiseCard(room.game, command);
        break;
      }
      case "noise.pass": {
        const command: NoiseActionCommand = {
          playerId,
          cardPosition: action.cardPosition,
          actionId: action.actionId,
        };
        result = passWithNoiseCard(room.game, command);
        break;
      }
      case "turn.endVisitor": {
        const command: EndTurnCommand = {
          playerId,
          actionId: action.actionId,
        };
        result = endVisitorTurn(room.game, command);
        break;
      }
      case "turn.endHakoOnna": {
        const command: EndTurnCommand = {
          playerId,
          actionId: action.actionId,
        };
        result = endHakoOnnaTurn(
          room.game,
          command,
          this.#shuffleCards
            ? { shuffleCards: this.#shuffleCards }
            : {},
        );
        break;
      }
      default:
        throw new RuleError(
          "SETUP_ACTION_PENDING",
          "箱女尚未完成当前秘密设置步骤。",
        );
    }

    const previousPhase = room.game.phase;
    room.game = result.state;
    if (!result.duplicate) {
      if (
        action.type === "turn.endVisitor" ||
        action.type === "turn.endHakoOnna"
      ) {
        room.story.v10Inspection = null;
      }
      if (room.game.phase === "FIRE_EXTINGUISHER_RESPONSE") {
        room.story.powerInterrupt = null;
        this.#openFireExtinguisherResponse(room, action.actionId);
      }
      if (
        room.game.phase === "HAKO_TURN" &&
        previousPhase !== "HAKO_TURN"
      ) {
        this.#beginHakoTurn(room);
      } else if (room.game.phase !== "HAKO_TURN") {
        if (
          previousPhase === "HAKO_TURN" &&
          room.powers?.currentTurn
        ) {
          room.powers = finishPowerTurn(room.powers);
        }
        resetHakoMoveState(room.story);
      }
      if (result.state.phase !== "VISITOR_MAIN_ACTION") {
        room.board.mainActionUsed = false;
        resetPeekState(room.story);
      } else if (previousPhase !== "VISITOR_MAIN_ACTION") {
        room.board.mainActionUsed = false;
      }
      if (
        !isVisitorTurnPhase(room.game.phase) &&
        room.game.phase !== "P06_INTERRUPT_WINDOW"
      ) {
        clearVisitorActionState(room.story);
      }
      this.#resumeDeferredInterruptAction(room);
      room.revision += 1;
      room.processedActions[action.actionId] = signature;
      this.#appendGameEvents(room, playerId, result.events);
      this.#touch(room);
    }

    return {
      snapshot: this.#snapshotFor(room, playerId),
      duplicate: result.duplicate,
    };
  }

  #performVisitorSurrender(
    room: RoomRecord,
    playerId: string,
    action: GameActionPayload,
    signature: string,
  ): ActionResult {
    if (
      !room.game ||
      !room.story ||
      !room.board ||
      !room.powers
    ) {
      throw new RoomError("GAME_NOT_STARTED", "游戏尚未开始。");
    }
    if (room.game.phase === "GAME_OVER") {
      throw new RuleError("GAME_OVER", "游戏已经结束。");
    }
    const player = this.#requirePlayer(room, playerId);
    if (
      player.role !== "visitor" ||
      !room.game.visitorOrder.includes(playerId)
    ) {
      throw new RuleError(
        "VISITOR_SURRENDER_VISITOR_ONLY",
        "只有仍存活的访客可以发起、确认、撤回或取消放弃请求。",
      );
    }

    switch (action.type) {
      case "visitor.surrender.start": {
        if (room.story.visitorSurrender) {
          throw new RuleError(
            "VISITOR_SURRENDER_ALREADY_PENDING",
            "同一时间只能存在一个待确认的放弃请求。",
          );
        }
        if (room.game.visitorOrder.length < 2) {
          throw new RuleError(
            "VISITOR_SURRENDER_NOT_ENOUGH_VISITORS",
            "没有其他存活访客时不能创建一致放弃请求。",
          );
        }
        const requiredPlayerIds = [...room.game.visitorOrder];
        room.story.visitorSurrender = {
          requestId: randomUUID(),
          initiatedByPlayerId: playerId,
          requiredPlayerIds,
          approvedPlayerIds: [playerId],
          startedTurnId: room.game.visitorTurnId,
          startedRound: room.game.round,
          status: "pending",
          message:
            "只有全部存活访客同意后，箱女才会获胜。请求没有倒计时，掉线玩家重连后可继续确认。",
        };
        this.#appendLog(
          room,
          `${player.displayName} 发起一致放弃请求，并自动同意；需要全部 ${requiredPlayerIds.length} 名存活访客确认。`,
        );
        break;
      }
      case "visitor.surrender.approve": {
        const request = this.#requireVisitorSurrenderRequest(
          room,
          playerId,
          action.requestId,
        );
        if (request.approvedPlayerIds.includes(playerId)) {
          room.revision += 1;
          room.processedActions[action.actionId] = signature;
          this.#touch(room);
          return {
            snapshot: this.#snapshotFor(room, playerId),
            duplicate: true,
          };
        }
        request.approvedPlayerIds.push(playerId);
        this.#appendLog(
          room,
          `${player.displayName} 同意一致放弃（${request.approvedPlayerIds.length}/${request.requiredPlayerIds.length}）。`,
        );
        if (
          request.requiredPlayerIds.every((requiredPlayerId) =>
            request.approvedPlayerIds.includes(requiredPlayerId),
          )
        ) {
          room.story.visitorSurrender = null;
          room.game.phase = "GAME_OVER";
          room.game.winner = "hako-onna";
          room.game.pendingTrigger = "none";
          room.game.endReason = "visitors-surrendered";
          this.#appendLog(
            room,
            "全部存活访客已经一致同意放弃本局，箱女获胜。",
          );
        }
        break;
      }
      case "visitor.surrender.withdraw": {
        const request = this.#requireVisitorSurrenderRequest(
          room,
          playerId,
          action.requestId,
        );
        if (!request.approvedPlayerIds.includes(playerId)) {
          throw new RuleError(
            "VISITOR_SURRENDER_NOT_APPROVED",
            "你尚未同意该放弃请求，不能撤回。",
          );
        }
        request.approvedPlayerIds = request.approvedPlayerIds.filter(
          (approvedPlayerId) => approvedPlayerId !== playerId,
        );
        this.#appendLog(
          room,
          `${player.displayName} 撤回了一致放弃同意（${request.approvedPlayerIds.length}/${request.requiredPlayerIds.length}）。`,
        );
        break;
      }
      case "visitor.surrender.cancel": {
        const request = this.#requireVisitorSurrenderRequest(
          room,
          playerId,
          action.requestId,
        );
        if (request.initiatedByPlayerId !== playerId) {
          throw new RuleError(
            "VISITOR_SURRENDER_CANCEL_FORBIDDEN",
            "只有放弃请求的发起者可以取消整个请求。",
          );
        }
        room.story.visitorSurrender = null;
        this.#appendLog(
          room,
          `${player.displayName} 取消了整个一致放弃请求。`,
        );
        break;
      }
      default:
        throw new RuleError(
          "INVALID_VISITOR_SURRENDER_ACTION",
          "不支持的一致放弃动作。",
        );
    }

    room.revision += 1;
    room.processedActions[action.actionId] = signature;
    this.#touch(room);
    return {
      snapshot: this.#snapshotFor(room, playerId),
      duplicate: false,
    };
  }

  #requireVisitorSurrenderRequest(
    room: RoomRecord,
    playerId: string,
    requestId: string,
  ): NonNullable<StoryState["visitorSurrender"]> {
    const request = room.story?.visitorSurrender;
    if (!request || request.requestId !== requestId) {
      throw new RuleError(
        "VISITOR_SURRENDER_REQUEST_NOT_FOUND",
        "该放弃请求不存在、已经失效，或已被新的请求取代。",
      );
    }
    if (!request.requiredPlayerIds.includes(playerId)) {
      throw new RuleError(
        "VISITOR_SURRENDER_NOT_REQUIRED",
        "你不在该放弃请求的存活访客集合中。",
      );
    }
    return request;
  }

  /**
   * 所有成功的状态动作统一经过该收尾步骤。结束时先结算既有访客胜利或
   * 全员死亡，再检查三条永久胜机；同一动作中的访客胜利不会被自动终局覆盖。
   */
  #finalizeAfterStateChange(room: RoomRecord): void {
    if (
      room.status !== "playing" ||
      !room.game ||
      !room.story ||
      !room.board
    ) {
      return;
    }
    if (room.game.phase === "GAME_OVER") {
      const invalidated = clearVisitorSurrender(room.story);
      if (invalidated) {
        this.#appendLog(
          room,
          "游戏已因其他原因结束，原一致放弃请求失效。",
        );
      }
      if (
        !room.game.endReason &&
        room.game.winner === "hako-onna" &&
        room.game.visitorOrder.length === 0
      ) {
        room.game.endReason = "all-visitors-dead";
      }
      return;
    }

    const invalidatedSurrender = reconcileVisitorSurrender(
      room.story,
      room.game.visitorOrder,
    );
    if (invalidatedSurrender) {
      this.#appendLog(
        room,
        "存活访客集合发生变化，原一致放弃请求失效；如需放弃必须重新发起。",
      );
    }

    const possibility = evaluateVisitorVictoryPossibility(
      room.story,
      room.board,
      room.game,
    );
    if (possibility.cause === "all-visitors-dead") {
      room.game.phase = "GAME_OVER";
      room.game.winner = "hako-onna";
      room.game.pendingTrigger = "none";
      room.game.endReason = "all-visitors-dead";
      clearVisitorSurrender(room.story);
      this.#appendLog(room, "所有访客均已死亡，箱女获胜。");
      return;
    }
    if (possibility.cause === "inevitable") {
      room.game.phase = "GAME_OVER";
      room.game.winner = "hako-onna";
      room.game.pendingTrigger = "none";
      room.game.endReason = "visitors-no-longer-can-win";
      clearVisitorSurrender(room.story);
      this.#appendLog(
        room,
        "箱子已经不可能被击败、访客无法逃脱且无法让箱女安息，箱女获胜。",
      );
    }
  }

  #performFreeAction(
    room: RoomRecord,
    playerId: string,
    action: GameActionPayload,
    signature: string,
  ): ActionResult {
    if (
      !room.game ||
      !room.board ||
      !room.story ||
      !room.powers
    ) {
      throw new RoomError("GAME_NOT_STARTED", "游戏尚未开始。");
    }
    const player = this.#requirePlayer(room, playerId);
    if (
      player.role !== "visitor" ||
      !room.game.visitorOrder.includes(playerId)
    ) {
      throw new RuleError(
        "FREE_ACTION_VISITOR_ONLY",
        "只有仍存活的访客可以执行该免费行动。",
      );
    }

    if (action.type === "visitor.freeAction.shareInformation") {
      if (
        room.game.phase === "HAKO_TURN" ||
        room.game.phase === "GAME_OVER"
      ) {
        throw new RuleError(
          "FREE_ACTION_SHARE_INFORMATION_FORBIDDEN",
          "箱女回合或游戏结束后不能执行分享信息免费行动。",
        );
      }
      room.story.lastFreeAction = {
        kind: "share-information",
        actorPlayerId: playerId,
        counterpartyPlayerId: null,
        roomId: room.board.positions[playerId] ?? null,
        roomName: room.board.positions[playerId]
          ? roomName(room.board.positions[playerId])
          : null,
        shadowId: null,
        message:
          "该访客公开分享了一条信息；具体内容仅由玩家语音交流，服务器不保存。",
      };
      this.#appendLog(
        room,
        `${player.displayName} 公开分享了一条信息（具体内容不在服务器保存）。`,
      );
      room.revision += 1;
      room.processedActions[action.actionId] = signature;
      this.#touch(room);
      return {
        snapshot: this.#snapshotFor(room, playerId),
        duplicate: false,
      };
    }

    if (
      action.type === "visitor.freeAction.offerWalkieCheckIn" ||
      action.type === "visitor.freeAction.respondWalkieCheckIn" ||
      action.type === "visitor.freeAction.cancelWalkieCheckIn" ||
      action.type === "visitor.freeAction.endWalkieCheckIn" ||
      action.type === "visitor.freeAction.sendWalkieMessage"
    ) {
      return this.#performWalkieFreeAction(
        room,
        playerId,
        action,
        signature,
      );
    }

    if (!this.#freeActionWindow(room, playerId)) {
      throw new RuleError(
        "FREE_ACTION_WINDOW_CLOSED",
        "当前不在可执行同房展示、给予、取得或丢弃的访客回合时点。",
      );
    }

    switch (action.type) {
      case "visitor.freeAction.showTile": {
        const recipient = this.#requireLiveSameRoomVisitor(
          room,
          playerId,
          action.recipientPlayerId,
        );
        this.#requireCarriedFreeActionTile(
          room,
          playerId,
          action.tileId,
          false,
        );
        if (!recipient.connected) {
          throw new RuleError(
            "FREE_ACTION_PARTICIPANT_DISCONNECTED",
            "目标访客当前已断线，不能接收展示内容。",
          );
        }
        const nextStory = structuredClone(room.story);
        addKnownTile(nextStory, {
          tileId: action.tileId,
          knownByPlayerId: recipient.id,
          ownerPlayerId: playerId,
          shownByPlayerId: playerId,
          roomId: room.board.positions[playerId] ?? "",
          turnId: room.game.visitorTurnId,
        });
        nextStory.lastFreeAction = {
          kind: "show",
          actorPlayerId: playerId,
          counterpartyPlayerId: recipient.id,
          roomId: room.board.positions[playerId] ?? null,
          roomName: room.board.positions[playerId]
            ? roomName(room.board.positions[playerId])
            : null,
          shadowId: null,
          message:
            "同房间访客之间完成了一次板块展示；板块内容只发送给被选中的访客。",
        };
        Object.assign(room.story, nextStory);
        this.#appendLog(
          room,
          `${player.displayName} 向同房间访客展示了板块。`,
        );
        break;
      }
      case "visitor.freeAction.offerTile": {
        const recipient = this.#requireLiveSameRoomVisitor(
          room,
          playerId,
          action.recipientPlayerId,
        );
        this.#requireCarriedFreeActionTile(
          room,
          playerId,
          action.tileId,
          true,
        );
        if (!recipient.connected) {
          throw new RuleError(
            "FREE_ACTION_PARTICIPANT_DISCONNECTED",
            "目标访客当前已断线，不能完成交换确认。",
          );
        }
        const nextStory = structuredClone(room.story);
        createFreeActionOffer(nextStory, {
          offerId: randomUUID(),
          kind: "offer",
          fromPlayerId: playerId,
          toPlayerId: recipient.id,
          initiatedByPlayerId: playerId,
          tileId: action.tileId,
          roomId: room.board.positions[playerId] ?? "",
          currentTurnId: room.game.visitorTurnId,
          createdAt: this.#now(),
        });
        nextStory.lastFreeAction = {
          kind: "offer",
          actorPlayerId: playerId,
          counterpartyPlayerId: recipient.id,
          roomId: room.board.positions[playerId] ?? null,
          roomName: room.board.positions[playerId]
            ? roomName(room.board.positions[playerId])
            : null,
          shadowId: null,
          message: "一项板块交换请求正在等待接收者确认。",
        };
        Object.assign(room.story, nextStory);
        this.#appendLog(
          room,
          `${player.displayName} 向同房间访客发起了一次板块交换请求。`,
        );
        break;
      }
      case "visitor.freeAction.requestTile": {
        const owner = this.#requireLiveSameRoomVisitor(
          room,
          playerId,
          action.ownerPlayerId,
        );
        this.#requireCarriedFreeActionTile(
          room,
          owner.id,
          action.tileId,
          true,
        );
        if (!owner.connected) {
          throw new RuleError(
            "FREE_ACTION_PARTICIPANT_DISCONNECTED",
            "板块持有者当前已断线，不能完成取得请求确认。",
          );
        }
        const nextStory = structuredClone(room.story);
        createFreeActionOffer(nextStory, {
          offerId: randomUUID(),
          kind: "request",
          fromPlayerId: owner.id,
          toPlayerId: playerId,
          initiatedByPlayerId: playerId,
          tileId: action.tileId,
          roomId: room.board.positions[playerId] ?? "",
          currentTurnId: room.game.visitorTurnId,
          createdAt: this.#now(),
        });
        nextStory.lastFreeAction = {
          kind: "request",
          actorPlayerId: playerId,
          counterpartyPlayerId: owner.id,
          roomId: room.board.positions[playerId] ?? null,
          roomName: room.board.positions[playerId]
            ? roomName(room.board.positions[playerId])
            : null,
          shadowId: null,
          message: "一项取得板块请求正在等待当前持有者确认。",
        };
        Object.assign(room.story, nextStory);
        this.#appendLog(
          room,
          `${player.displayName} 向同房间访客发起了一次取得板块请求。`,
        );
        break;
      }
      case "visitor.freeAction.respondToTileOffer":
      case "visitor.freeAction.respondToTileRequest": {
        const expectedKind =
          action.type === "visitor.freeAction.respondToTileOffer"
            ? "offer"
            : "request";
        const offer = room.story.freeActionOffers.find(
          (candidate) => candidate.offerId === action.offerId,
        );
        if (!offer || offer.kind !== expectedKind) {
          throw new RuleError(
            "FREE_ACTION_OFFER_NOT_FOUND",
            "该板块交换请求不存在或回应动作不匹配。",
          );
        }
        if (offer.status !== "pending") {
          throw new RuleError(
            "FREE_ACTION_OFFER_NOT_PENDING",
            "该板块交换请求已经结束或失效。",
          );
        }
        const responderId =
          offer.kind === "offer" ? offer.toPlayerId : offer.fromPlayerId;
        if (responderId !== playerId) {
          throw new RuleError(
            "NOT_FREE_ACTION_RESPONDER",
            "只有请求指定的回应者可以接受或拒绝。",
          );
        }
        this.#assertFreeActionParticipants(room, offer, action.accept);
        const nextStory = structuredClone(room.story);
        reconcileFreeActionOffers(nextStory, {
          aliveVisitorIds: room.game.visitorOrder,
          positions: room.board.positions,
        });
        const resolved = respondToFreeActionOffer(
          nextStory,
          action.offerId,
          playerId,
          action.accept,
        );
        resolved.status = action.accept ? "accepted" : "declined";
        nextStory.lastFreeAction = {
          kind: action.accept ? "accepted" : "declined",
          actorPlayerId: playerId,
          counterpartyPlayerId:
            offer.kind === "offer"
              ? offer.fromPlayerId
              : offer.toPlayerId,
          roomId: offer.roomId,
          roomName: roomName(offer.roomId),
          shadowId: null,
          message: action.accept
            ? "两位同房间访客完成了一次板块交换。"
            : "板块交换请求被明确拒绝，所有权没有改变。",
        };
        Object.assign(room.story, nextStory);
        this.#appendLog(
          room,
          action.accept
            ? `${player.displayName} 接受了一次同房间板块交换。`
            : `${player.displayName} 拒绝了一次同房间板块交换请求。`,
        );
        break;
      }
      case "visitor.freeAction.cancelTileOffer": {
        const offer = room.story.freeActionOffers.find(
          (candidate) => candidate.offerId === action.offerId,
        );
        if (!offer) {
          throw new RuleError(
            "FREE_ACTION_OFFER_NOT_FOUND",
            "该板块交换请求不存在。",
          );
        }
        const nextStory = structuredClone(room.story);
        const cancelled = cancelFreeActionOffer(
          nextStory,
          action.offerId,
          playerId,
        );
        nextStory.lastFreeAction = {
          kind: "cancelled",
          actorPlayerId: playerId,
          counterpartyPlayerId:
            offer.kind === "offer"
              ? offer.toPlayerId
              : offer.fromPlayerId,
          roomId: cancelled.roomId,
          roomName: roomName(cancelled.roomId),
          shadowId: null,
          message: "板块交换请求已由发起者取消，所有权没有改变。",
        };
        Object.assign(room.story, nextStory);
        this.#appendLog(
          room,
          `${player.displayName} 取消了一次同房间板块交换请求。`,
        );
        break;
      }
      case "visitor.freeAction.discardTile": {
        if (currentVisitorId(room.game) !== playerId) {
          throw new RuleError(
            "FREE_ACTION_DISCARD_CURRENT_VISITOR_ONLY",
            "只有当前访客可以把自己的板块面朝下丢到本房间空 Shadow。",
          );
        }
        const currentRoomId = room.board.positions[playerId];
        const shadow = room.board.shadowSlots.find(
          (candidate) => candidate.shadowId === action.shadowId,
        );
        if (!currentRoomId || !shadow || shadow.roomId !== currentRoomId) {
          throw new RuleError(
            "FREE_ACTION_DISCARD_ROOM_MISMATCH",
            "只能在当前访客所在房间执行丢弃。",
          );
        }
        if ((room.story.slots[action.shadowId]?.length ?? 0) > 0) {
          throw new RuleError(
            "FREE_ACTION_SHADOW_NOT_EMPTY",
            "目标 Shadow 已经被占用，板块未被丢弃。",
          );
        }
        this.#requireCarriedFreeActionTile(
          room,
          playerId,
          action.tileId,
          true,
        );
        const nextStory = structuredClone(room.story);
        discardFreeActionTile(
          nextStory,
          playerId,
          action.tileId,
          action.shadowId,
        );
        nextStory.lastFreeAction = {
          kind: "discarded",
          actorPlayerId: playerId,
          counterpartyPlayerId: null,
          roomId: currentRoomId,
          roomName: roomName(currentRoomId),
          shadowId: action.shadowId,
          message:
            "当前访客把一张板块面朝下放入了本房间的空 Shadow；主动作状态没有改变。",
        };
        Object.assign(room.story, nextStory);
        const targetNumber =
          action.shadowId.split("-shadow-")[1] ?? action.shadowId;
        this.#appendLog(
          room,
          `${player.displayName} 将一张板块面朝下放入 ${roomName(currentRoomId)} 的 Shadow ${targetNumber}。`,
        );
        break;
      }
      default:
        throw new RuleError(
          "UNKNOWN_FREE_ACTION",
          "不支持的免费行动。",
        );
    }

    room.revision += 1;
    room.processedActions[action.actionId] = signature;
    this.#touch(room);
    return {
      snapshot: this.#snapshotFor(room, playerId),
      duplicate: false,
    };
  }

  #performWalkieFreeAction(
    room: RoomRecord,
    playerId: string,
    action: Extract<
      GameActionPayload,
      {
        type:
          | "visitor.freeAction.offerWalkieCheckIn"
          | "visitor.freeAction.respondWalkieCheckIn"
          | "visitor.freeAction.cancelWalkieCheckIn"
          | "visitor.freeAction.endWalkieCheckIn"
          | "visitor.freeAction.sendWalkieMessage";
      }
    >,
    signature: string,
  ): ActionResult {
    if (
      !room.game ||
      !room.board ||
      !room.story ||
      !room.powers
    ) {
      throw new RoomError("GAME_NOT_STARTED", "游戏尚未开始。");
    }
    if (!this.#walkieCheckInWindow(room, playerId)) {
      throw new RuleError(
        "WALKIE_CHECK_IN_WINDOW_CLOSED",
        "Check In 只能在访客正常行动时点、且没有待处理主行动/P06/P08/Safe/Peek 决策时使用。",
      );
    }
    const player = this.#requirePlayer(room, playerId);
    if (!(room.story.visitorItemCards[playerId] ?? []).includes("V08")) {
      throw new RuleError(
        "WALKIE_CARD_NOT_OWNED",
        "你必须当前持有 Walkie Talkie 才能执行 Check In。",
      );
    }

    if (action.type === "visitor.freeAction.offerWalkieCheckIn") {
      if (action.targetPlayerId === playerId) {
        throw new RuleError(
          "WALKIE_CHECK_IN_SELF",
          "Check In 必须选择另一名仍持有 Walkie Talkie 的访客。",
        );
      }
      const target = this.#requirePlayer(room, action.targetPlayerId);
      if (
        target.role !== "visitor" ||
        !room.game.visitorOrder.includes(target.id)
      ) {
        throw new RuleError(
          "WALKIE_TARGET_NOT_VISITOR",
          "目标必须是仍存活的访客；Hako Onna 与 Hakobito 不能参与。",
        );
      }
      if (!(room.story.visitorItemCards[target.id] ?? []).includes("V08")) {
        throw new RuleError(
          "WALKIE_TARGET_CARD_REQUIRED",
          "目标访客当前没有 Walkie Talkie。",
        );
      }
      if (!target.connected) {
        throw new RuleError(
          "WALKIE_TARGET_DISCONNECTED",
          "目标访客当前离线，无法确认 Check In。",
        );
      }

      // V08 卡面特别危险提示：发起使用后若箱女在发起者房间，发起者死亡。
      if (
        room.board.hakoRoomId !== null &&
        room.board.positions[playerId] === room.board.hakoRoomId
      ) {
        this.#applyWalkieHakoDeaths(room, [playerId], action.actionId);
        room.revision += 1;
        room.processedActions[action.actionId] = signature;
        this.#appendLog(
          room,
          "一名访客尝试 Walkie Talkie Check In，但箱女在其房间内；该访客死亡，物品没有结算。",
        );
        this.#touch(room);
        return {
          snapshot: this.#snapshotFor(room, playerId),
          duplicate: false,
        };
      }

      const nextStory = structuredClone(room.story);
      createWalkieCheckIn(nextStory, {
        checkInId: randomUUID(),
        initiatorPlayerId: playerId,
        targetPlayerId: target.id,
        createdAtTurnId: room.game.visitorTurnId,
        createdAt: this.#now(),
      });
      Object.assign(room.story, nextStory);
      room.revision += 1;
      room.processedActions[action.actionId] = signature;
      this.#appendLog(
        room,
        "两名访客发起了 Walkie Talkie Check In 邀请。",
      );
      this.#touch(room);
      return {
        snapshot: this.#snapshotFor(room, playerId),
        duplicate: false,
      };
    }

    const checkIn = room.story.walkieCheckIns.find(
      (candidate) => candidate.checkInId === action.checkInId,
    );
    if (!checkIn) {
      throw new RuleError(
        "WALKIE_CHECK_IN_NOT_FOUND",
        "该 Walkie Talkie Check In 不存在。",
      );
    }
    if (
      playerId !== checkIn.initiatorPlayerId &&
      playerId !== checkIn.targetPlayerId
    ) {
      throw new RuleError(
        "NOT_WALKIE_CHECK_IN_PARTICIPANT",
        "只有 Check In 的两名参与者可以查看或改变会话。",
      );
    }

    if (action.type === "visitor.freeAction.respondWalkieCheckIn") {
      if (
        checkIn.status !== "pending" ||
        playerId !== checkIn.targetPlayerId
      ) {
        throw new RuleError(
          "WALKIE_CHECK_IN_NOT_PENDING",
          "只有被邀请的目标访客可以处理仍在等待的 Check In。",
        );
      }
      if (
        !(room.story.visitorItemCards[checkIn.initiatorPlayerId] ?? []).includes(
          "V08",
        ) ||
        !(room.story.visitorItemCards[checkIn.targetPlayerId] ?? []).includes(
          "V08",
        )
      ) {
        throw new RuleError(
          "WALKIE_CHECK_IN_CARD_REQUIRED",
          "Check In 的双方当前都必须持有 Walkie Talkie。",
        );
      }
      const nextStory = structuredClone(room.story);
      respondToWalkieCheckIn(
        nextStory,
        action.checkInId,
        playerId,
        action.accept,
        this.#now(),
      );
      Object.assign(room.story, nextStory);
      if (action.accept) {
        const victims = this.#walkieHakoVictims(room, [
          checkIn.initiatorPlayerId,
          checkIn.targetPlayerId,
        ]);
        if (victims.length > 0) {
          this.#applyWalkieHakoDeaths(room, victims, action.actionId);
        }
      }
      room.revision += 1;
      room.processedActions[action.actionId] = signature;
      this.#appendLog(
        room,
        action.accept
          ? "两名访客完成了 Walkie Talkie Check In。"
          : "目标访客拒绝了 Walkie Talkie Check In；所有权没有改变。",
      );
      this.#touch(room);
      return {
        snapshot: this.#snapshotFor(room, playerId),
        duplicate: false,
      };
    }

    if (action.type === "visitor.freeAction.cancelWalkieCheckIn") {
      const nextStory = structuredClone(room.story);
      cancelWalkieCheckIn(nextStory, action.checkInId, playerId);
      Object.assign(room.story, nextStory);
      room.revision += 1;
      room.processedActions[action.actionId] = signature;
      this.#appendLog(
        room,
        "一名访客取消了 Walkie Talkie Check In 邀请；所有权没有改变。",
      );
      this.#touch(room);
      return {
        snapshot: this.#snapshotFor(room, playerId),
        duplicate: false,
      };
    }

    if (action.type === "visitor.freeAction.endWalkieCheckIn") {
      const nextStory = structuredClone(room.story);
      endWalkieCheckIn(nextStory, action.checkInId, playerId);
      Object.assign(room.story, nextStory);
      room.revision += 1;
      room.processedActions[action.actionId] = signature;
      this.#appendLog(room, "两名访客结束了 Walkie Talkie Check In。");
      this.#touch(room);
      return {
        snapshot: this.#snapshotFor(room, playerId),
        duplicate: false,
      };
    }

    const nextStory = structuredClone(room.story);
    sendWalkieMessage(
      nextStory,
      action.checkInId,
      playerId,
      randomUUID(),
      action.text,
      this.#now(),
    );
    Object.assign(room.story, nextStory);
    room.revision += 1;
    room.processedActions[action.actionId] = signature;
    this.#touch(room);
    return {
      snapshot: this.#snapshotFor(room, playerId),
      duplicate: false,
    };
  }

  #walkieCheckInWindow(room: RoomRecord, playerId: string): boolean {
    return Boolean(
      room.game &&
        room.game.phase !== "HAKO_TURN" &&
        room.game.phase !== "GAME_OVER" &&
        this.#freeActionWindow(room, playerId),
    );
  }

  #walkieHakoVictims(
    room: RoomRecord,
    participantIds: readonly string[],
  ): string[] {
    if (!room.board || room.board.hakoRoomId === null) {
      return [];
    }
    return [...new Set(participantIds)].filter(
      (playerId) =>
        room.board?.positions[playerId] === room.board?.hakoRoomId,
    );
  }

  #applyWalkieHakoDeaths(
    room: RoomRecord,
    victimIds: readonly string[],
    actionId: string,
  ): void {
    if (
      !room.game ||
      !room.board ||
      !room.story ||
      !room.powers ||
      victimIds.length === 0
    ) {
      return;
    }
    if (!room.story.hakoShadowId) {
      throw new RuleError(
        "HAKO_POSITION_MISSING",
        "箱女与 Check In 参与者同房，但服务器缺少其真实 Shadow。",
      );
    }
    const nextGame = structuredClone(room.game);
    const nextBoard = structuredClone(room.board);
    const nextStory = structuredClone(room.story);
    const nextPowers = structuredClone(room.powers);
    const deaths: Array<{
      playerId: string;
      playerName: string;
      discarded: StoryTileSnapshot[];
      discardedCards: VisitorItemCardSnapshot[];
      revealMessage: string;
    }> = [];
    const victims = [...new Set(victimIds)];
    for (const victimId of victims) {
      const victim = this.#requirePlayer(room, victimId);
      const discarded = discardCarriedTiles(nextStory, victimId);
      const discardedCards = discardVisitorItemCards(
        nextStory,
        victimId,
      );
      clearVisitorItemUseForPlayer(nextStory, victimId);
      nextStory.pendingSafe = null;
      const reveal = this.#recordSameRoomEnemyReveal({
        room,
        story: nextStory,
        sourcePlayerId: victimId,
        sourceCardId: "V08",
        sourceItemId: null,
        shadowId: room.story.hakoShadowId,
        actionId,
      });
      createHakobitoFromDeath(
        nextBoard,
        nextStory,
        victimId,
        room.story.hakoShadowId,
      );
      delete nextBoard.positions[victimId];
      victim.role = "hakobito";
      deaths.push({
        playerId: victimId,
        playerName: victim.displayName,
        discarded,
        discardedCards,
        revealMessage: reveal.message,
      });
    }
    nextBoard.mainActionUsed = false;
    const game = eliminateVisitors(nextGame, victims);
    if (reconcileP08Binding(nextStory, game.visitorOrder)) {
      Object.assign(nextPowers, returnP08BindingToHand(nextPowers));
    }
    reconcileWalkieCheckIns(nextStory, {
      aliveVisitorIds: game.visitorOrder,
      canRemainAvailable:
        game.phase !== "HAKO_TURN" && game.phase !== "GAME_OVER",
    });
    Object.assign(room.board, nextBoard);
    Object.assign(room.story, nextStory);
    Object.assign(room.powers, nextPowers);
    room.game = game;
    room.board.mainActionUsed = false;
    for (const death of deaths) {
      this.#appendLogVisitorDeathDiscard(
        room,
        death.playerName,
        death.discarded,
        death.discardedCards,
      );
      this.#appendLog(
        room,
        `${death.playerName} 因箱女在 Walkie Talkie Check In 的房间内而死亡并成为 Hakobito。`,
      );
      this.#appendLog(room, death.revealMessage);
    }
    if (room.game.phase === "GAME_OVER") {
      this.#appendLog(room, "所有访客均已死亡，箱女获胜。");
    }
  }

  #freeActionWindow(room: RoomRecord, playerId: string): boolean {
    if (
      !room.game ||
      !room.board ||
      !room.story ||
      !room.game.visitorOrder.includes(playerId) ||
      this.#requirePlayer(room, playerId).role !== "visitor" ||
      room.story.pendingPeek ||
      room.story.pendingSafe
    ) {
      return false;
    }
    if (
      ![
        "VISITOR_MAIN_ACTION",
        "VISITOR_ACTION_DECLARED",
        "FORCED_PEEK",
      ].includes(room.game.phase)
    ) {
      return false;
    }
    const intent = room.story.visitorActionIntent;
    if (intent && intent.status !== "resolved") {
      return false;
    }
    const forced = room.story.p06ForcedPeek;
    if (forced && forced.status !== "resolved") {
      return false;
    }
    return true;
  }

  #reconcileFreeActionOffers(room: RoomRecord): void {
    if (!room.game || !room.board || !room.story) {
      return;
    }
    reconcileFreeActionOffers(room.story, {
      aliveVisitorIds: room.game.visitorOrder,
      positions: room.board.positions,
      canRemainPending: room.game.phase !== "GAME_OVER",
    });
  }

  #freeActionOffersForViewer(
    room: RoomRecord,
    viewerId: string,
  ): FreeActionOfferView[] {
    if (!room.game || !room.story) {
      return [];
    }
    return room.story.freeActionOffers
      .filter(
        (offer) =>
          offer.fromPlayerId === viewerId ||
          offer.toPlayerId === viewerId,
      )
      .slice(-20)
      .reverse()
      .map((offer) => {
        const responderId =
          offer.kind === "offer" ? offer.toPlayerId : offer.fromPlayerId;
        const canRespond =
          offer.status === "pending" &&
          responderId === viewerId &&
          this.#freeActionWindow(room, viewerId) &&
          this.#canCompleteFreeActionTransfer(room, offer, true);
        return {
          offerId: offer.offerId,
          kind: offer.kind,
          fromPlayerId: offer.fromPlayerId,
          toPlayerId: offer.toPlayerId,
          initiatedByPlayerId: offer.initiatedByPlayerId,
          roomId: offer.roomId,
          roomName: roomName(offer.roomId),
          status: offer.status,
          createdAtTurnId: offer.createdAtTurnId,
          tile: storyTileSnapshot(offer.tileId),
          canAccept: canRespond,
          canDecline: canRespond,
          canCancel:
            offer.status === "pending" &&
            offer.initiatedByPlayerId === viewerId &&
            this.#freeActionWindow(room, viewerId),
          message: freeActionOfferMessage(offer, viewerId),
        };
      });
  }

  #freeActionAvailability(
    room: RoomRecord,
    viewerId: string,
  ): FreeActionAvailabilityView | null {
    if (!room.game || !room.board || !room.story) {
      return null;
    }
    const viewer = this.#requirePlayer(room, viewerId);
    if (
      viewer.role !== "visitor" ||
      !room.game.visitorOrder.includes(viewerId)
    ) {
      return null;
    }
    const viewerRoomId = room.board.positions[viewerId] ?? null;
    const eligibleVisitors =
      viewerRoomId === null
        ? []
        : room.game.visitorOrder
            .filter((playerId) => playerId !== viewerId)
            .filter(
              (playerId) =>
                room.board?.positions[playerId] === viewerRoomId,
            )
            .flatMap((playerId) => {
              const candidate = room.players.find(
                (entry) => entry.id === playerId,
              );
              return candidate?.role === "visitor"
                ? [
                    {
                      playerId: candidate.id,
                      displayName: candidate.displayName,
                      connected: candidate.connected,
                    },
                  ]
                : [];
            });
    const windowOpen = this.#freeActionWindow(room, viewerId);
    const walkieCheckInTargets =
      windowOpen &&
      (room.story.visitorItemCards[viewerId] ?? []).includes("V08")
        ? room.game.visitorOrder
            .filter((playerId) => playerId !== viewerId)
            .flatMap((playerId) => {
              const candidate = room.players.find(
                (entry) => entry.id === playerId,
              );
              return candidate?.role === "visitor" &&
                (room.story?.visitorItemCards[playerId] ?? []).includes(
                  "V08",
                )
                ? [
                    {
                      playerId: candidate.id,
                      displayName: candidate.displayName,
                      connected: candidate.connected,
                    },
                  ]
                : [];
            })
        : [];
    const transferableTileIds = (
      room.story.carried[viewerId] ?? []
    ).filter(
      (tileId) =>
        isFreeActionStoryTile(tileId) &&
        canVisitorRelinquishTile(room.story!, viewerId, tileId),
    );
    const isCurrentVisitor =
      room.game.visitorOrder[room.game.currentVisitorIndex] === viewerId;
    const emptyShadowIds =
      isCurrentVisitor && viewerRoomId
        ? room.board.shadowSlots
            .filter(
              (slot) =>
                slot.roomId === viewerRoomId &&
                (room.story?.slots[slot.shadowId]?.length ?? 0) === 0,
            )
            .map((slot) => slot.shadowId)
        : [];
    const canDiscard =
      windowOpen &&
      isCurrentVisitor &&
      transferableTileIds.length > 0 &&
      emptyShadowIds.length > 0;
    const canExchange =
      windowOpen &&
      eligibleVisitors.some((candidate) => candidate.connected);
    const canShareInformation =
      room.game.phase !== "HAKO_TURN" &&
      room.game.phase !== "GAME_OVER";
    const canRespondToOffer = room.story.freeActionOffers.some(
      (offer) =>
        offer.status === "pending" &&
        (offer.kind === "offer"
          ? offer.toPlayerId
          : offer.fromPlayerId) === viewerId &&
        this.#freeActionWindow(room, viewerId) &&
        this.#canCompleteFreeActionTransfer(room, offer, true),
    );
    const message = !windowOpen
      ? "免费交换只在访客正常行动时点开放；待处理 Peek、Safe 或行动中断期间不能发起或接受。"
      : room.powers?.p10State.status === "active"
        ? "The Phone Rings 只限制主动作为向 Living Room 的 Move；免费行动仍是独立类别，不会移动角色，也不能解除或绕过强制 Move。"
        : canExchange
          ? "第 13、15 页允许在当前访客正常行动时与同房间存活访客展示、给予或取得 Story tile；不消耗主动作。"
          : "同房间没有另一名当前可联络的存活访客；纯语音分享信息不受位置限制。";
    return {
      canExchange,
      canDiscard,
      canShareInformation,
      canRespondToOffer,
      eligibleVisitors,
      walkieCheckInTargets,
      transferableTileIds,
      discardableTileIds: isCurrentVisitor ? transferableTileIds : [],
      emptyShadowIds,
      message,
    };
  }

  #canCompleteFreeActionTransfer(
    room: RoomRecord,
    offer: FreeActionOfferState,
    requireConnected: boolean,
  ): boolean {
    if (!room.game || !room.board || !room.story) {
      return false;
    }
    const from = room.players.find(
      (player) => player.id === offer.fromPlayerId,
    );
    const to = room.players.find(
      (player) => player.id === offer.toPlayerId,
    );
    return Boolean(
      from &&
        to &&
        from.role === "visitor" &&
        to.role === "visitor" &&
        room.game.visitorOrder.includes(from.id) &&
        room.game.visitorOrder.includes(to.id) &&
        room.board.positions[from.id] === offer.roomId &&
        room.board.positions[to.id] === offer.roomId &&
        (room.story?.carried[from.id] ?? []).includes(offer.tileId) &&
        isFreeActionStoryTile(offer.tileId) &&
        canVisitorRelinquishTile(room.story!, from.id, offer.tileId) &&
        (!requireConnected || (from.connected && to.connected)),
    );
  }

  #requireLiveSameRoomVisitor(
    room: RoomRecord,
    viewerId: string,
    targetId: string,
  ): PlayerRecord {
    if (!room.game || !room.board) {
      throw new RoomError("GAME_NOT_STARTED", "游戏尚未开始。");
    }
    if (viewerId === targetId) {
      throw new RuleError(
        "FREE_ACTION_SELF_TARGET",
        "免费交换必须选择另一名同房间存活访客。",
      );
    }
    const target = this.#requirePlayer(room, targetId);
    if (
      target.role !== "visitor" ||
      !room.game.visitorOrder.includes(targetId)
    ) {
      throw new RuleError(
        "FREE_ACTION_TARGET_NOT_VISITOR",
        "目标必须是仍存活的访客；Hako Onna 与 Hakobito 不能参与访客免费交换。",
      );
    }
    const viewerRoomId = room.board.positions[viewerId];
    if (
      !viewerRoomId ||
      room.board.positions[targetId] !== viewerRoomId
    ) {
      throw new RuleError(
        "FREE_ACTION_ROOM_MISMATCH",
        "展示、给予或取得只能发生在同一房间的存活访客之间。",
      );
    }
    return target;
  }

  #requireCarriedFreeActionTile(
    room: RoomRecord,
    ownerId: string,
    tileId: string,
    checkRelinquish: boolean,
  ): void {
    if (!room.story) {
      throw new RoomError("GAME_NOT_STARTED", "游戏尚未开始。");
    }
    if (!(room.story.carried[ownerId] ?? []).includes(tileId)) {
      throw new RuleError(
        "FREE_ACTION_TILE_NOT_OWNED",
        "该访客当前并未持有提交的 Story tile。",
      );
    }
    if (!isFreeActionStoryTile(tileId)) {
      throw new RuleError(
        "FREE_ACTION_TILE_NOT_ALLOWED",
        "Hako Onna、Hakobito、Safe、Secret Exit、Bones、Empty、Diary 等对象不能通过免费行动转交或丢弃。",
      );
    }
    if (checkRelinquish) {
      assertVisitorCanRelinquishTile(
        room.story,
        ownerId,
        tileId,
      );
    }
  }

  #assertFreeActionParticipants(
    room: RoomRecord,
    offer: FreeActionOfferState,
    accepting: boolean,
  ): void {
    if (!room.game || !room.board) {
      throw new RoomError("GAME_NOT_STARTED", "游戏尚未开始。");
    }
    for (const participantId of [
      offer.fromPlayerId,
      offer.toPlayerId,
    ]) {
      this.#requireLiveSameRoomVisitor(
        room,
        participantId === offer.fromPlayerId
          ? offer.toPlayerId
          : offer.fromPlayerId,
        participantId,
      );
    }
    this.#requireCarriedFreeActionTile(
      room,
      offer.fromPlayerId,
      offer.tileId,
      true,
    );
    if (
      room.board.positions[offer.fromPlayerId] !== offer.roomId ||
      room.board.positions[offer.toPlayerId] !== offer.roomId
    ) {
      throw new RuleError(
        "FREE_ACTION_ROOM_MISMATCH",
        "参与者离开交换发生时所在房间后，请求已经失效。",
      );
    }
    if (accepting) {
      const from = this.#requirePlayer(room, offer.fromPlayerId);
      const to = this.#requirePlayer(room, offer.toPlayerId);
      if (!from.connected || !to.connected) {
        throw new RuleError(
          "FREE_ACTION_PARTICIPANT_DISCONNECTED",
          "参与者断线时不能完成所有权转移；重连后可按服务器保存的请求继续。",
        );
      }
    }
  }

  #performVisitorActionProtocol(
    room: RoomRecord,
    playerId: string,
    action: Extract<
      GameActionPayload,
      {
        type:
          | "visitor.action.declare"
          | "visitor.action.resolve"
          | "visitor.item.answer"
          | "visitor.item.takeUnused"
          | "visitor.item.declineUnused"
          | "peek.replacement.choose"
          | "power.p06.decline"
          | "power.p06.interrupt"
          | "power.p06.peek"
          | "power.p07.stealVisitorItem"
          | "power.p07.stealRandomTile"
          | "power.p08.interrupt"
          | "power.p10.interrupt";
      }
    >,
    signature: string,
  ): ActionResult {
    if (
      !room.game ||
      !room.board ||
      !room.story ||
      !room.powers
    ) {
      throw new RoomError("GAME_NOT_STARTED", "游戏尚未开始。");
    }

    switch (action.type) {
      case "visitor.action.declare": {
        if (room.game.phase !== "VISITOR_MAIN_ACTION") {
          throw new RuleError(
            "INVALID_PHASE",
            "只有访客成功避开杂音后的主动作阶段可以声明行动。",
          );
        }
        if (currentVisitorId(room.game) !== playerId) {
          throw new RuleError(
            "NOT_CURRENT_VISITOR",
            "只有当前访客可以声明主动作。",
          );
        }
        if (room.board.mainActionUsed) {
          throw new RuleError(
            "MAIN_ACTION_ALREADY_USED",
            "本回合的主动作已经使用。",
          );
        }
        if (room.story.pendingPeek || room.story.pendingSafe) {
          throw new RuleError(
            "PEEK_DECISION_PENDING",
            "请先处理当前调查结果。",
          );
        }
        if (action.action.type === "useVisitorItem") {
          return this.#performVisitorItemDeclaration(
            room,
            playerId,
            action,
            signature,
          );
        }
        if (action.action.type === "useStoryItem") {
          return this.#performStoryItemDeclaration(
            room,
            playerId,
            action,
            signature,
          );
        }

        const nextBoard = structuredClone(room.board);
        const nextStory = structuredClone(room.story);
        const blockedLinkIds = blockedVisitorLinkIds(room.powers);
        const p10MoveRoomIds =
          room.powers.p10State.status === "active"
            ? movesTowardRoom(
                nextBoard,
                nextBoard.positions[playerId] ?? "",
                "living-room",
                blockedLinkIds,
              )
            : null;
        const target = this.#validateDeclaredAction(
          nextBoard,
          nextStory,
          playerId,
          action.action,
          room.game.visitorOrder,
          room.powers,
          blockedLinkIds,
          p10MoveRoomIds,
        );
        declareVisitorAction(
          nextStory,
          playerId,
          action.actionId,
          action.action,
          target.roomId,
        );
        const nextGame = structuredClone(room.game);
        nextGame.phase = "P06_INTERRUPT_WINDOW";
        Object.assign(room.board, nextBoard);
        Object.assign(room.story, nextStory);
        room.game = nextGame;
        room.revision += 1;
        room.processedActions[action.actionId] = signature;
        this.#appendVisitorDeclarationLog(
          room,
          playerId,
          action.action,
          target.roomId,
        );
        this.#openOrSkipInterruptWindow(room);
        this.#touch(room);
        break;
      }
      case "power.p06.decline": {
        if (room.game.phase !== "P06_INTERRUPT_WINDOW") {
          throw new RuleError(
            "INVALID_PHASE",
            "当前没有等待箱女决定的行动声明。",
          );
        }
        if (room.game.hakoOnnaId !== playerId) {
          throw new RuleError(
            "NOT_HAKO_ONNA",
            "只有箱女可以结束中断窗口。",
          );
        }
        const nextStory = structuredClone(room.story);
        declineP06Interrupt(nextStory);
        const nextGame = structuredClone(room.game);
        Object.assign(room.story, nextStory);
        room.game = nextGame;
        if (room.story.interruptChain.length > 0) {
          if (room.story.visitorActionIntent) {
            room.story.visitorActionIntent.status =
              "interrupt-window";
          }
          this.#finalizeInterruptWindow(room);
        } else {
          room.game.phase = "VISITOR_ACTION_DECLARED";
        }
        room.revision += 1;
        room.processedActions[action.actionId] = signature;
        this.#appendLog(room, "箱女没有中断该访客的声明行动。");
        this.#touch(room);
        break;
      }
      case "power.p06.interrupt": {
        if (room.game.phase !== "P06_INTERRUPT_WINDOW") {
          throw new RuleError(
            "INVALID_PHASE",
            "Open This 只能在访客行动声明的中断窗口使用。",
          );
        }
        if (room.game.hakoOnnaId !== playerId) {
          throw new RuleError(
            "NOT_HAKO_ONNA",
            "只有箱女本人可以使用 Open This。",
          );
        }
        if (!this.#canUseP06Interrupt(room)) {
          throw new RuleError(
            "P06_NOT_AVAILABLE",
            "Open This 未设置、当前行动不可被其中断，或该房间没有可调查的 Shadow。",
          );
        }
        const nextStory = structuredClone(room.story);
        const nextPowers = structuredClone(room.powers);
        interruptVisitorActionWithP06(nextStory);
        markInterruptOriginalActionCancelled(nextStory);
        recordPowerInterrupt(
          nextStory,
          "P06",
          action.actionId,
        );
        const resolvedPowers = activateP06Interrupt(nextPowers);
        const nextGame = structuredClone(room.game);
        Object.assign(room.story, nextStory);
        Object.assign(room.powers, resolvedPowers);
        room.game = nextGame;
        this.#afterInterruptResolution(room);
        room.revision += 1;
        room.processedActions[action.actionId] = signature;
        this.#appendLog(
          room,
          "箱女使用了 Open This，该访客的原行动被中断。",
        );
        this.#appendLog(
          room,
          "Open This 已返回箱女手牌；该访客必须在自己当前房间强制 Peek。",
        );
        this.#touch(room);
        break;
      }
      case "visitor.action.resolve": {
        if (room.game.phase !== "VISITOR_ACTION_DECLARED") {
          throw new RuleError(
            "INVALID_PHASE",
            "箱女尚未结束中断窗口，不能结算原声明行动。",
          );
        }
        if (currentVisitorId(room.game) !== playerId) {
          throw new RuleError(
            "NOT_CURRENT_VISITOR",
            "只有声明该行动的访客可以结算。",
          );
        }
        const intent = room.story.visitorActionIntent;
        if (!intent || intent.status !== "declared") {
          throw new RuleError(
            "VISITOR_ACTION_NOT_DECLARED",
            "当前没有可以结算的原声明行动。",
          );
        }
        if (intent.action.type === "useVisitorItem") {
          return this.#resolveDeclaredVisitorItemUse(
            room,
            playerId,
            action.actionId,
            signature,
          );
        }
        this.#resolveDeclaredVisitorAction(
          room,
          action.actionId,
          signature,
        );
        break;
      }
      case "visitor.item.answer": {
        return this.#performVisitorItemAnswer(
          room,
          playerId,
          action,
          signature,
        );
      }
      case "visitor.item.takeUnused":
      case "visitor.item.declineUnused": {
        return this.#performInfraredReward(
          room,
          playerId,
          action,
          signature,
        );
      }
      case "peek.replacement.choose": {
        return this.#performPendingReplacement(
          room,
          playerId,
          action,
          signature,
        );
      }
      case "power.p06.peek": {
        this.#performP06ForcedPeek(
          room,
          playerId,
          action.shadowId,
          action.useInfraredGoggles === true,
          action.actionId,
          signature,
        );
        break;
      }
      case "power.p07.stealVisitorItem": {
        this.#performP07Interrupt(
          room,
          playerId,
          action,
          signature,
        );
        break;
      }
      case "power.p07.stealRandomTile": {
        this.#performP07Interrupt(
          room,
          playerId,
          action,
          signature,
        );
        break;
      }
      case "power.p08.interrupt": {
        this.#performP08Interrupt(
          room,
          playerId,
          action.actionId,
          signature,
        );
        break;
      }
      case "power.p10.interrupt": {
        this.#performP10Interrupt(
          room,
          playerId,
          action.actionId,
          signature,
        );
        break;
      }
    }

    if (
      room.game &&
      room.story &&
      !isVisitorTurnPhase(room.game.phase) &&
      room.game.phase !== "P06_INTERRUPT_WINDOW" &&
      !(
        room.game.phase === "VISITOR_NOISE_STEP" &&
        room.story.interruptChain.length > 0
      )
    ) {
      clearVisitorActionState(room.story);
    }
    this.#syncP08NoiseRequirement(room);

    return {
      snapshot: this.#snapshotFor(room, playerId),
      duplicate: false,
    };
  }

  #validateDeclaredAction(
    board: BoardState,
    story: StoryState,
    playerId: string,
    action: VisitorDeclaredAction,
    visitorOrder: readonly string[],
    powers: PowerState,
    blockedLinkIds: readonly string[],
    p10MoveRoomIds: string[] | null = null,
  ): { roomId: string; currentRoomId: string } {
    const currentRoomId = board.positions[playerId];
    if (!currentRoomId) {
      throw new RuleError(
        "VISITOR_POSITION_MISSING",
        "当前访客没有可执行行动的房间位置。",
      );
    }
    if (p10MoveRoomIds !== null) {
      if (action.type !== "move") {
        throw new RuleError(
          "P10_MOVE_ONLY",
          "The Phone Rings 生效期间，访客只能声明 Move 主动作。",
        );
      }
      if (currentRoomId === "living-room") {
        throw new RuleError(
          "P10_ALREADY_IN_LIVING_ROOM",
          "当前访客已经位于 Living Room，但 P10 仍在等待官方到达时机裁决。",
        );
      }
      if (p10MoveRoomIds.length === 0) {
        throw new RuleError(
          "P10_NO_LEGAL_ROUTE",
          "当前没有由门、内部门或楼梯连向 Living Room 的合法路线。",
        );
      }
      if (!p10MoveRoomIds.includes(action.roomId)) {
        throw new RuleError(
          "P10_MOVE_NOT_TOWARD_LIVING_ROOM",
          "只能移动到使最短合法距离恰好减少一的相邻房间。",
        );
      }
    }
    if (action.type === "useVisitorItem") {
      return validateVisitorItemUseRequest({
        board,
        story,
        playerId,
        cardId: action.cardId,
        request: action.request,
        hand: powers.hand,
        setPowers: powers.setPowers,
        doorBarrier: powers.doorBarrier,
        hasOtherVisitorInRoom: this.#hasOtherVisitorInRoom(
          board,
          playerId,
          visitorOrder,
        ),
      });
    }
    if (action.type === "useStoryItem") {
      throw new RuleError(
        "STORY_ITEM_DECLARATION_MISROUTED",
        "Strange Charm 必须在不可中断的专用声明分支中结算。",
      );
    }
    if (action.type === "move") {
      const legalMoves = availableMoves(board, playerId, blockedLinkIds);
      if (!legalMoves.includes(action.roomId)) {
        throw new RuleError(
          "ROOM_NOT_ADJACENT",
          "声明的移动目标必须通过门或楼梯与当前房间相连。",
        );
      }
      return {
        // P06 的强制 Peek 使用访客声明时的当前房间，而不是移动目标。
        roomId: currentRoomId,
        currentRoomId,
      };
    }
    const shadow = board.shadowSlots.find(
      (slot) => slot.shadowId === action.shadowId,
    );
    if (!shadow || shadow.roomId !== currentRoomId) {
      throw new RuleError(
        "SHADOW_NOT_IN_ROOM",
        "声明的 Shadow 必须位于访客当前房间。",
      );
    }
    if (action.type === "useItem") {
      planDangerousItemUse(
        board,
        story,
        playerId,
        action.itemId,
        action.shadowId,
      );
      return {
        roomId: currentRoomId,
        currentRoomId,
      };
    }
    if ((story.slots[shadow.shadowId] ?? []).length === 0) {
      throw new RuleError(
        "SHADOW_EMPTY",
        "不能对空 Shadow 执行 Peek 或物品使用。",
      );
    }
    if (
      action.type === "peek" &&
      action.useInfraredGoggles === true &&
      !canUseInfraredGoggles(story, playerId)
    ) {
      throw new RuleError(
        "INFRARED_GOGGLES_NOT_USABLE",
        "只能在自己当前正面朝上的 V13 上选择 Infrared Goggles。",
      );
    }
    return {
      roomId: currentRoomId,
      currentRoomId,
    };
  }

  #performVisitorItemDeclaration(
    room: RoomRecord,
    playerId: string,
    action: Extract<
      GameActionPayload,
      { type: "visitor.action.declare" }
    >,
    signature: string,
  ): ActionResult {
    if (!room.game || !room.board || !room.story || !room.powers) {
      throw new RoomError("GAME_NOT_STARTED", "游戏尚未开始。");
    }
    if (action.action.type !== "useVisitorItem") {
      throw new RuleError(
        "VISITOR_ITEM_ACTION_NOT_DECLARED",
        "当前声明不是 Visitor Item card 主动作。",
      );
    }
    const nextBoard = structuredClone(room.board);
    const nextStory = structuredClone(room.story);
    const nextGame = structuredClone(room.game);
    const nextPowers = structuredClone(room.powers);
    const p10MoveRoomIds =
      room.powers.p10State.status === "active"
        ? movesTowardRoom(
            nextBoard,
            nextBoard.positions[playerId] ?? "",
            "living-room",
            blockedVisitorLinkIds(room.powers),
          )
        : null;
    const target = this.#validateDeclaredAction(
      nextBoard,
      nextStory,
      playerId,
      action.action,
      nextGame.visitorOrder,
      room.powers,
      blockedVisitorLinkIds(room.powers),
      p10MoveRoomIds,
    );
    if (action.action.cardId === "V07") {
      const timeOfDespair = moveTimeOfDespairToBottom(room.powers);
      if (timeOfDespair.outcome === "absent-pending") {
        throw new RuleError(
          "TIME_OF_DESPAIR_LOCATION_PENDING",
          "Time of Despair 已不在 Hako Power 牌堆中；官方资料未给出此情形的结算，本次不消耗主动作。",
        );
      }
      if (timeOfDespair.outcome === "invalid") {
        throw new RuleError(
          "TIME_OF_DESPAIR_STATE_INVALID",
          "服务器检测到重复的 Time of Despair 状态，声明未提交。",
        );
      }
    }
    declareVisitorAction(
      nextStory,
      playerId,
      action.actionId,
      action.action,
      target.roomId,
    );
    const player = this.#requirePlayer(room, playerId);

    if (nextBoard.hakoRoomId === target.currentRoomId) {
      const hakoShadowId = nextStory.hakoShadowId;
      if (!hakoShadowId) {
        throw new RuleError(
          "HAKO_POSITION_MISSING",
          "箱女与使用者同房，但服务器缺少其真实 Shadow。",
        );
      }
      const reveal = this.#recordSameRoomEnemyReveal({
        room,
        story: nextStory,
        sourcePlayerId: playerId,
        sourceCardId: action.action.cardId,
        sourceItemId: null,
        shadowId: hakoShadowId,
        actionId: action.actionId,
      });
      const death = this.#turnVisitorIntoHakobitoState(
        nextGame,
        nextBoard,
        nextStory,
        nextPowers,
        playerId,
        hakoShadowId,
      );
      clearVisitorActionState(nextStory);
      clearVisitorItemUseForPlayer(nextStory, playerId);
      this.#appendVisitorItemDeclarationLog(
        room,
        playerId,
        action.action,
      );
      player.role = "hakobito";
      Object.assign(room.board, nextBoard);
      Object.assign(room.story, nextStory);
      Object.assign(room.powers, nextPowers);
      room.game = death.game;
      room.board.mainActionUsed = false;
      room.revision += 1;
      room.processedActions[action.actionId] = signature;
      this.#appendLogVisitorDeathDiscard(
        room,
        player.displayName,
        death.discarded,
        death.discardedVisitorItemCards,
      );
      this.#appendLog(
        room,
        `${player.displayName} 因箱女同房，在 Visitor Item card 效果解析前死亡并成为 Hakobito。`,
      );
      this.#appendLog(room, reveal.message);
      if (room.game.phase === "GAME_OVER") {
        this.#appendLog(room, "所有访客均已死亡，箱女获胜。");
      }
      this.#touch(room);
      return {
        snapshot: this.#snapshotFor(room, playerId),
        duplicate: false,
      };
    }

    if (
      action.action.cardId === "V11" &&
      nextStory.emptyTileIds.length === 0
    ) {
      throw new RuleError(
        "SUITCASE_EMPTY_UNAVAILABLE",
        "当前没有可用的 Empty tile；Suitcase、Empty 和主动作均未改变。",
      );
    }
    if (
      action.action.cardId === "V11" &&
      nextStory.suitcaseShadows.length > 0
    ) {
      throw new RuleError(
        "SUITCASE_DUPLICATE_STATE",
        "唯一 V11 已经创建过 Suitcase Shadow，不能再次创建。",
      );
    }
    nextGame.phase = "P06_INTERRUPT_WINDOW";
    this.#appendVisitorItemDeclarationLog(
      room,
      playerId,
      action.action,
    );
    Object.assign(room.board, nextBoard);
    Object.assign(room.story, nextStory);
    room.game = nextGame;
    room.revision += 1;
    room.processedActions[action.actionId] = signature;
    this.#openOrSkipInterruptWindow(
      room,
      "Visitor Item card 已公开声明，等待箱女决定是否中断。",
    );
    this.#touch(room);
    return {
      snapshot: this.#snapshotFor(room, playerId),
      duplicate: false,
    };
  }

  #performStoryItemDeclaration(
    room: RoomRecord,
    playerId: string,
    action: Extract<
      GameActionPayload,
      { type: "visitor.action.declare" }
    >,
    signature: string,
  ): ActionResult {
    if (!room.game || !room.board || !room.story || !room.powers) {
      throw new RoomError("GAME_NOT_STARTED", "游戏尚未开始。");
    }
    if (action.action.type !== "useStoryItem") {
      throw new RuleError(
        "STORY_ITEM_ACTION_NOT_DECLARED",
        "当前声明不是 Story Item 使用。",
      );
    }
    const nextBoard = structuredClone(room.board);
    const nextStory = structuredClone(room.story);
    const nextGame = structuredClone(room.game);
    let nextPowers = structuredClone(room.powers);
    const player = this.#requirePlayer(room, playerId);
    const currentRoomId = nextBoard.positions[playerId];
    if (!currentRoomId) {
      throw new RuleError(
        "VISITOR_POSITION_MISSING",
        "当前访客没有可执行行动的房间位置。",
      );
    }
    if (!(nextStory.carried[playerId] ?? []).includes(STRANGE_CHARM_TILE_ID)) {
      throw new RuleError(
        "STRANGE_CHARM_NOT_OWNED",
        "只能使用自己当前持有的 Strange Charm。",
      );
    }
    if (nextPowers.p10State.status === "active") {
      throw new RuleError(
        "P10_MOVE_ONLY",
        "The Phone Rings 生效期间，访客只能声明 Move。",
      );
    }
    const turnId = nextGame.visitorTurnId;
    declareVisitorAction(
      nextStory,
      playerId,
      action.actionId,
      action.action,
      currentRoomId,
    );

    if (nextBoard.hakoRoomId === currentRoomId) {
      const hakoShadowId = nextStory.hakoShadowId;
      if (!hakoShadowId) {
        throw new RuleError(
          "HAKO_POSITION_MISSING",
          "箱女与使用者同房，但服务器缺少其真实 Shadow。",
        );
      }
      const reveal = this.#recordSameRoomEnemyReveal({
        room,
        story: nextStory,
        sourcePlayerId: playerId,
        sourceCardId: null,
        sourceItemId: STRANGE_CHARM_TILE_ID,
        shadowId: hakoShadowId,
        actionId: action.actionId,
      });
      const death = this.#turnVisitorIntoHakobitoState(
        nextGame,
        nextBoard,
        nextStory,
        nextPowers,
        playerId,
        hakoShadowId,
      );
      if (
        !death.discarded.some(
          (tile) => tile.id === STRANGE_CHARM_TILE_ID,
        )
      ) {
        throw new RuleError(
          "STRANGE_CHARM_DEATH_DISCARD_INVALID",
          "同房死亡流程没有按规则公开并移出 Strange Charm。",
        );
      }
      recordStrangeCharmOutOfPlay(nextStory, {
        playerId,
        actionId: action.actionId,
        turnId,
        gameRound: nextGame.round,
        removeFromCarried: false,
      });
      recordLastStoryItemUse(nextStory, {
        itemId: STRANGE_CHARM_TILE_ID,
        itemName: "Strange Charm",
        playerId,
        slot: action.action.target.slot,
        outcome: "same-room-death",
        actionId: action.actionId,
        turnId,
        removedPowerId: null,
        message:
          "箱女与使用者同房。Strange Charm 在效果结算前公开并随死亡移出游戏；Set Power 保持不变。",
      });
      clearVisitorActionState(nextStory);
      player.role = "hakobito";
      Object.assign(room.board, nextBoard);
      Object.assign(room.story, nextStory);
      Object.assign(room.powers, nextPowers);
      room.game = death.game;
      room.board.mainActionUsed = false;
      room.revision += 1;
      room.processedActions[action.actionId] = signature;
      this.#appendVisitorDeclarationLog(
        room,
        playerId,
        action.action,
        currentRoomId,
      );
      this.#appendLogVisitorDeathDiscard(
        room,
        player.displayName,
        death.discarded,
        death.discardedVisitorItemCards,
      );
      this.#appendLog(
        room,
        `${player.displayName} 因与箱女同房在 Strange Charm 结算前死亡并成为 Hakobito；所选 Set Power 没有移出游戏。`,
      );
      this.#appendLog(room, reveal.message);
      if (room.game.phase === "GAME_OVER") {
        this.#appendLog(room, "所有访客均已死亡，箱女获胜。");
      }
      this.#touch(room);
      return {
        snapshot: this.#snapshotFor(room, playerId),
        duplicate: false,
      };
    }

    const removal = removeSetPowerForStrangeCharm(
      nextPowers,
      action.action.target.slot,
      {
        sourcePlayerId: playerId,
        actionId: action.actionId,
        turnId,
        gameRound: nextGame.round,
      },
    );
    nextPowers = removal.state;
    recordStrangeCharmOutOfPlay(nextStory, {
      playerId,
      actionId: action.actionId,
      turnId,
      gameRound: nextGame.round,
      removeFromCarried: true,
    });
    markVisitorActionResolved(nextStory);
    reconcileFreeActionOffers(nextStory, {
      aliveVisitorIds: nextGame.visitorOrder,
      positions: nextBoard.positions,
    });
    nextBoard.mainActionUsed = true;
    recordLastStoryItemUse(nextStory, {
      itemId: STRANGE_CHARM_TILE_ID,
      itemName: "Strange Charm",
      playerId,
      slot: action.action.target.slot,
      outcome: "resolved",
      actionId: action.actionId,
      turnId,
      removedPowerId: removal.removedPowerId,
      message:
        "Strange Charm 与所选 Set Power 已永久移出游戏；该 Power 已经产生的效果继续保持，未来不能再次设置或激活。",
    });
    Object.assign(room.board, nextBoard);
    Object.assign(room.story, nextStory);
    room.game = nextGame;
    Object.assign(room.powers, nextPowers);
    room.revision += 1;
    room.processedActions[action.actionId] = signature;
    this.#appendVisitorDeclarationLog(
      room,
      playerId,
      action.action,
      currentRoomId,
    );
    this.#appendLog(
      room,
      `${player.displayName} 公开使用 Strange Charm，将${
        action.action.target.slot === "left" ? "左侧" : "右侧"
      } Set Power 槽的能力牌移出游戏；该 Power 已产生的效果保留。`,
    );
    this.#appendLog(
      room,
      "Strange Charm 和该 Set Power 均不返回手牌，不能再次使用或设置。",
    );
    this.#touch(room);
    return {
      snapshot: this.#snapshotFor(room, playerId),
      duplicate: false,
    };
  }

  #resolveDeclaredVisitorItemUse(
    room: RoomRecord,
    playerId: string,
    actionId: string,
    signature: string,
  ): ActionResult {
    if (!room.game || !room.board || !room.story || !room.powers) {
      throw new RoomError("GAME_NOT_STARTED", "游戏尚未开始。");
    }
    const intent = room.story.visitorActionIntent;
    if (
      !intent ||
      intent.action.type !== "useVisitorItem" ||
      intent.playerId !== playerId ||
      intent.status !== "declared"
    ) {
      throw new RuleError(
        "VISITOR_ITEM_ACTION_NOT_DECLARED",
        "当前没有可结算的 Visitor Item card 声明。",
      );
    }
    const declaringPlayer = this.#requirePlayer(room, playerId);
    if (
      declaringPlayer.role !== "visitor" ||
      currentVisitorId(room.game) !== playerId ||
      room.board.mainActionUsed
    ) {
      throw new RuleError(
        "VISITOR_ITEM_ACTION_INVALIDATED",
        "使用者状态、当前访客或未使用主动作条件已经失效，本次物品不结算。",
      );
    }
    const nextBoard = structuredClone(room.board);
    const nextStory = structuredClone(room.story);
    let nextGame = structuredClone(room.game);
    let nextPowers = structuredClone(room.powers);
    const target = validateVisitorItemUseRequest({
      board: nextBoard,
      story: nextStory,
      playerId,
      cardId: intent.action.cardId,
      request: intent.action.request,
      hand: nextPowers.hand,
      setPowers: nextPowers.setPowers,
      doorBarrier: nextPowers.doorBarrier,
      hasOtherVisitorInRoom: this.#hasOtherVisitorInRoom(
        nextBoard,
        playerId,
          nextGame.visitorOrder,
      ),
    });
    const player = this.#requirePlayer(room, playerId);

    if (nextBoard.hakoRoomId === target.currentRoomId) {
      const hakoShadowId = nextStory.hakoShadowId;
      if (!hakoShadowId) {
        throw new RuleError(
          "HAKO_POSITION_MISSING",
          "箱女与使用者同房，但服务器缺少其真实 Shadow。",
        );
      }
      const reveal = this.#recordSameRoomEnemyReveal({
        room,
        story: nextStory,
        sourcePlayerId: playerId,
        sourceCardId: intent.action.cardId,
        sourceItemId: null,
        shadowId: hakoShadowId,
        actionId,
      });
      const death = this.#turnVisitorIntoHakobitoState(
        nextGame,
        nextBoard,
        nextStory,
        nextPowers,
        playerId,
        hakoShadowId,
      );
      clearVisitorActionState(nextStory);
      clearVisitorItemUseForPlayer(nextStory, playerId);
      player.role = "hakobito";
      Object.assign(room.board, nextBoard);
      Object.assign(room.story, nextStory);
      room.game = death.game;
      room.board.mainActionUsed = false;
      room.revision += 1;
      room.processedActions[actionId] = signature;
      this.#appendLogVisitorDeathDiscard(
        room,
        player.displayName,
        death.discarded,
        death.discardedVisitorItemCards,
      );
      this.#appendLog(
        room,
        `${player.displayName} 因箱女同房，在 Visitor Item card 效果解析前死亡并成为 Hakobito。`,
      );
      this.#appendLog(room, reveal.message);
      this.#touch(room);
      return {
        snapshot: this.#snapshotFor(room, playerId),
        duplicate: false,
      };
    }

    const pendingUseId = randomUUID();
    if (intent.action.cardId === "V04") {
      resolveCameraVisitorItemUse({
        board: nextBoard,
        story: nextStory,
        pendingUseId,
        actionId,
        turnId: nextGame.visitorTurnId,
        gameRound: nextGame.round,
        usedAt: this.#now(),
      });
      markVisitorActionResolved(nextStory);
      nextBoard.mainActionUsed = true;
      nextGame.phase = "VISITOR_MAIN_ACTION";
      this.#appendLog(
        room,
        `${player.displayName} 使用了私人房规 Camera；房间扫描结果只发送给使用者。`,
      );
    } else if (intent.action.cardId === "V05") {
      const result = resolveFlashlightVisitorItemUse({
        board: nextBoard,
        story: nextStory,
        pendingUseId,
        actionId,
        turnId: nextGame.visitorTurnId,
        gameRound: nextGame.round,
        usedAt: this.#now(),
      });
      markVisitorActionResolved(nextStory);
      nextBoard.mainActionUsed = true;
      nextGame.phase = "VISITOR_MAIN_ACTION";
      this.#appendLog(
        room,
        `${player.displayName} 使用了私人房规 Flashlight，私密查看了当前房间的一个 Shadow。`,
      );
    } else if (intent.action.cardId === "V06") {
      const result = resolveCrowbarVisitorItemUse({
        board: nextBoard,
        story: nextStory,
        powers: nextPowers,
        pendingUseId,
        actionId,
        turnId: nextGame.visitorTurnId,
        gameRound: nextGame.round,
        usedAt: this.#now(),
      });
      markVisitorActionResolved(nextStory);
      nextBoard.mainActionUsed = true;
      nextGame.phase = "VISITOR_MAIN_ACTION";
      const removed = result.crowbarResult?.removedBarrier;
      this.#appendLog(
        room,
        `${player.displayName} 使用私人房规 Crowbar 移除了 ${
          removed
            ? `${roomName(removed.fromRoomId)} ↔ ${roomName(
                removed.toRoomId,
              )} 之间的 `
            : ""
        }Door Barrier。`,
      );
      this.#appendLog(
        room,
        "Door Barrier 已从公开地图移除；P03 的历史激活回合和连续回合限制没有改变。",
      );
    } else if (intent.action.cardId === "V11") {
      const result = resolveSuitcaseVisitorItemUse({
        board: nextBoard,
        story: nextStory,
        playerId,
        pendingUseId,
      });
      markVisitorActionResolved(nextStory);
      nextBoard.mainActionUsed = true;
      nextGame.phase = "VISITOR_MAIN_ACTION";
      this.#appendLog(
        room,
        `${player.displayName} 使用了 Suitcase。`,
      );
      this.#appendLog(
        room,
        `${result.suitcaseResult?.roomName ?? roomName(target.currentRoomId)} 增加了一个额外 Shadow。`,
      );
    } else if (intent.action.cardId === "V10") {
      const result = resolveVentriloquistDollInspection({
        board: nextBoard,
        story: nextStory,
        pendingUseId,
        actionId,
        pendingReplacementId: randomUUID(),
      });
      markVisitorActionResolved(nextStory);
      nextBoard.mainActionUsed = true;
      nextGame.phase = "VISITOR_MAIN_ACTION";
      this.#appendLog(
        room,
        `${player.displayName} 使用了 Ventriloquist Doll，检查 ${roomName(
          result.ventriloquistResult?.roomId ?? target.roomId,
        )}。`,
      );
      if (result.ventriloquistResult?.maryAnnouncement) {
        this.#appendLog(
          room,
          result.ventriloquistResult.maryAnnouncement,
        );
      }
      if (
        result.ventriloquistResult &&
        result.ventriloquistResult.revealedDiaryNumbers.length > 0
      ) {
        this.#appendLog(
          room,
          `公开揭示 Diary Page ${result.ventriloquistResult.revealedDiaryNumbers.join(
            "、",
          )}。`,
        );
      }
    } else if (intent.action.cardId === "V07") {
      const resolution = moveTimeOfDespairToBottom(nextPowers);
      if (resolution.outcome === "absent-pending") {
        throw new RuleError(
          "TIME_OF_DESPAIR_LOCATION_PENDING",
          "Time of Despair 已不在 Hako Power 牌堆中；本次不移动牌堆或移除 V07。",
        );
      }
      if (resolution.outcome === "invalid") {
        throw new RuleError(
          "TIME_OF_DESPAIR_STATE_INVALID",
          "服务器检测到重复的 Time of Despair 状态，操作未提交。",
        );
      }
      nextPowers = resolution.state;
      resolveLetterFromBlackDreamVisitorItemUse({
        story: nextStory,
        pendingUseId,
        outcome: resolution.outcome,
      });
      markVisitorActionResolved(nextStory);
      nextBoard.mainActionUsed = true;
      nextGame.phase = "VISITOR_MAIN_ACTION";
      this.#appendLog(
        room,
        `${player.displayName} 使用了 Letter from the Black Dream；Time of Despair 位于 Hako Power 牌堆底部。`,
      );
    } else if (intent.action.cardId === "V01") {
      const request = intent.action.request;
      let powerId: string | null;
      if (request.kind === "smartphone-set-power") {
        powerId = nextPowers.setPowers[request.slot];
      } else if (request.kind === "smartphone-hand") {
        powerId = nextPowers.hand[request.position] ?? null;
      } else {
        throw new RuleError(
          "SMARTPHONE_TARGET_INVALID",
          "Smartphone 的声明目标类型无效。",
        );
      }
      if (!powerId) {
        throw new RuleError(
          "SMARTPHONE_TARGET_INVALID",
          "Smartphone 选择的目标已经不存在，本次不消耗主动作。",
        );
      }
      resolveSmartphoneVisitorItemUse({
        story: nextStory,
        pendingUseId,
        viewedPower: powerCardSnapshot(powerId, nextStory.diaryTiles),
      });
      markVisitorActionResolved(nextStory);
      nextBoard.mainActionUsed = true;
      nextGame.phase = "VISITOR_MAIN_ACTION";
      this.#appendLog(
        room,
        `${player.displayName} 使用了 Smartphone，查看了一张 Power。`,
      );
    } else {
      createPendingVisitorItemUse(nextStory, pendingUseId);
      const trueAnswer = this.#visitorItemTrueAnswer(
        nextBoard,
        nextStory,
      );
      if (!trueAnswer) {
        throw new RuleError(
          "VISITOR_ITEM_TRUTH_UNAVAILABLE",
          "服务器无法确定当前问题的真实答案。",
        );
      }
      if (nextStory.pendingVisitorItemUse) {
        nextStory.pendingVisitorItemUse.trueAnswer = trueAnswer;
      }
      nextGame.phase = "VISITOR_ITEM_ANSWER";
      this.#appendLog(
        room,
        intent.action.cardId === "V02"
          ? `${player.displayName} 使用了 Dowsing Rod，并询问箱女所在楼层。`
          : `${player.displayName} 使用了 Ouija Board，并询问箱女是否在 ${roomName(
              intent.action.request.kind === "ouija-board"
                ? intent.action.request.roomId
                : target.roomId,
            )}。`,
      );
      this.#appendLog(room, "等待箱女通过私有回答界面作答。");
    }

    Object.assign(room.board, nextBoard);
    Object.assign(room.story, nextStory);
    room.game = nextGame;
    Object.assign(room.powers, nextPowers);
    room.revision += 1;
    room.processedActions[actionId] = signature;
    this.#touch(room);
    return {
      snapshot: this.#snapshotFor(room, playerId),
      duplicate: false,
    };
  }

  #performVisitorItemAnswer(
    room: RoomRecord,
    playerId: string,
    action: Extract<
      GameActionPayload,
      { type: "visitor.item.answer" }
    >,
    signature: string,
  ): ActionResult {
    if (!room.game || !room.board || !room.story || !room.powers) {
      throw new RoomError("GAME_NOT_STARTED", "游戏尚未开始。");
    }
    const pending = room.story.pendingVisitorItemUse;
    if (
      pending?.pendingUseId === action.pendingUseId &&
      pending.status === "resolved"
    ) {
      return {
        snapshot: this.#snapshotFor(room, playerId),
        duplicate: true,
      };
    }
    if (room.game.phase !== "VISITOR_ITEM_ANSWER") {
      throw new RuleError(
        "INVALID_PHASE",
        "当前没有等待箱女回答的 Visitor Item card 问题。",
      );
    }
    if (room.game.hakoOnnaId !== playerId) {
      throw new RuleError(
        "NOT_HAKO_ONNA",
        "只有箱女本人可以回答 Visitor Item card 问题。",
      );
    }
    if (
      !pending ||
      pending.pendingUseId !== action.pendingUseId ||
      pending.status !== "awaiting_hako_answer"
    ) {
      throw new RuleError(
        "VISITOR_ITEM_QUESTION_NOT_PENDING",
        "待处理问题与提交的 pendingUseId 不匹配。",
      );
    }
    const trueAnswer = this.#visitorItemTrueAnswer(room.board, room.story);
    if (!trueAnswer) {
      throw new RuleError(
        "VISITOR_ITEM_TRUTH_UNAVAILABLE",
        "服务器无法确定当前问题的真实答案。",
      );
    }
    const nextBoard = structuredClone(room.board);
    const nextStory = structuredClone(room.story);
    const nextGame = structuredClone(room.game);
    submitVisitorItemAnswer({
      story: nextStory,
      answer: action.answer,
      actionId: action.actionId,
      trueAnswer,
      p09Active: isP09Set(room.powers),
    });
    nextBoard.mainActionUsed = true;
    nextGame.phase = "VISITOR_MAIN_ACTION";
    Object.assign(room.board, nextBoard);
    Object.assign(room.story, nextStory);
    room.game = nextGame;
    room.revision += 1;
    room.processedActions[action.actionId] = signature;
    this.#appendLog(
      room,
      pending.cardId === "V02"
        ? "箱女回答了 Dowsing Rod 的楼层问题；回答只发送给使用者。"
        : "箱女回答了 Ouija Board 的房间问题；回答只发送给使用者。",
    );
    this.#touch(room);
    return {
      snapshot: this.#snapshotFor(room, playerId),
      duplicate: false,
    };
  }

  /**
   * 一个 Peek 只建立一条待决链。Safe 优先保存 V13 与 Portable，
   * 没有 Safe 时 V13 奖励优先于 Portable 组。
   */
  #openInfraredRewardAfterPeek(args: {
    story: StoryState;
    playerId: string;
    source: "visitor-peek" | "p06-forced-peek";
    sourceActionId: string;
    roomId: string;
    useInfraredGoggles: boolean;
    result: PeekResultView;
  }): ReturnType<typeof createPendingInfraredReward> {
    if (args.result.visitorDied || args.result.visitorsWinRoute) {
      return null;
    }
    if (
      !args.useInfraredGoggles ||
      args.result.diaryTileIds.length === 0
    ) {
      if (
        !args.story.pendingSafe &&
        !args.story.pendingPeek &&
        !args.story.pendingInfraredReward
      ) {
        this.#openReplacementAfterPeek({
          story: args.story,
          playerId: args.playerId,
          source: args.source,
          sourceActionId: args.sourceActionId,
          roomId: args.roomId,
          result: args.result,
        });
      }
      return null;
    }
    if (args.story.pendingSafe) {
      args.story.pendingSafe.v13DiaryTileIds = [
        ...args.result.diaryTileIds,
      ];
      return null;
    }
    args.story.pendingPeek = null;
    const reward = createPendingInfraredReward({
      story: args.story,
      pendingPeekId: randomUUID(),
      playerId: args.playerId,
      source: args.source,
      sourceActionId: args.sourceActionId,
      diaryTileIds: [...args.result.diaryTileIds],
      portableTileIds: [...args.result.portableTileIds],
      peekResult: args.result,
    });
    if (!reward && args.result.portableTileIds.length > 0) {
      createPendingPortableDecision(args.story, {
        playerId: args.playerId,
        result: args.result,
      });
    }
    if (!reward && args.result.portableTileIds.length === 0) {
      this.#openReplacementAfterPeek({
        story: args.story,
        playerId: args.playerId,
        source: args.source,
        sourceActionId: args.sourceActionId,
        roomId: args.roomId,
        result: args.result,
      });
    }
    return reward;
  }

  #openReplacementAfterPeek(args: {
    story: StoryState;
    playerId: string;
    source: "visitor-peek" | "p06-forced-peek";
    sourceActionId: string;
    roomId: string;
    result: PeekResultView;
    additionalRemovedTileIds?: readonly string[];
  }): boolean {
    if (
      args.story.pendingSafe ||
      args.story.pendingInfraredReward ||
      args.story.pendingPeek ||
      args.story.pendingReplacement
    ) {
      return false;
    }
    const removedTileIds = [
      ...new Set([
        ...args.result.diaryTileIds,
        ...(args.additionalRemovedTileIds ?? []),
      ]),
    ];
    if (removedTileIds.length === 0) {
      return false;
    }
    const currentResult =
      args.story.lastPeek[args.playerId] ?? args.result;
    const pending = createPendingReplacement({
      story: args.story,
      pendingReplacementId: randomUUID(),
      playerId: args.playerId,
      source: args.source,
      sourceActionId: args.sourceActionId,
      roomId: args.roomId,
      stacks: [
        {
          shadowId: args.result.shadowId,
          originalTileIds: args.result.tiles.map((tile) => tile.id),
        },
      ],
      removedTileIds,
      peekResult: currentResult,
    });
    return Boolean(pending);
  }

  /**
   * 只有 Safe、V13、Portable 与补位都结束后，才把原始 Peek 声明
   * 或 P06 强制 Peek 标记为完成。
   */
  #settlePeekChain(story: StoryState, actionId: string): void {
    if (
      story.pendingSafe ||
      story.pendingInfraredReward ||
      story.pendingPeek ||
      story.pendingReplacement
    ) {
      return;
    }
    if (
      story.p06ForcedPeek?.status === "pending"
    ) {
      markP06ForcedPeekResolved(story, actionId);
      return;
    }
    if (story.visitorActionIntent?.status === "declared") {
      markVisitorActionResolved(story);
    }
  }

  #performInfraredReward(
    room: RoomRecord,
    playerId: string,
    action: Extract<
      GameActionPayload,
      {
        type:
          | "visitor.item.takeUnused"
          | "visitor.item.declineUnused";
      }
    >,
    signature: string,
  ): ActionResult {
    if (!room.game || !room.board || !room.story) {
      throw new RoomError("GAME_NOT_STARTED", "游戏尚未开始。");
    }
    if (!room.powers) {
      throw new RoomError("GAME_NOT_STARTED", "游戏尚未开始。");
    }
    const pending = room.story.pendingInfraredReward;
    if (!pending || pending.playerId !== playerId) {
      throw new RuleError(
        "INFRARED_REWARD_NOT_PENDING",
        "当前没有由你本人触发的待处理 V13 奖励。",
      );
    }

    const nextStory = structuredClone(room.story);
    const nextGame = structuredClone(room.game);
    const nextBoard = structuredClone(room.board);
    const resolved =
      action.type === "visitor.item.takeUnused"
        ? takeUnusedVisitorItemCard({
            story: nextStory,
            playerId,
            pendingPeekId: action.pendingPeekId,
            cardId: action.cardId,
          })
        : declineUnusedVisitorItemCard({
            story: nextStory,
            playerId,
            pendingPeekId: action.pendingPeekId,
          });

    if (
      resolved.portableTileIds.length > 0 &&
      resolved.peekResult
    ) {
      createPendingPortableDecision(nextStory, {
        playerId,
        result: resolved.peekResult,
        message:
          `V13 奖励已处理。请一次性决定拿走或留下同一 Peek 中的 ${resolved.portableTileIds.length} 张便携板块。`,
      });
    } else if (resolved.peekResult) {
      const shadow = room.board.shadowSlots.find(
        (candidate) =>
          candidate.shadowId === resolved.peekResult?.shadowId,
      );
      if (!shadow) {
        throw new RuleError(
          "PEEK_SHADOW_MISSING",
          "V13 原始 Shadow 已丢失，不能继续补位。",
        );
      }
      this.#openReplacementAfterPeek({
        story: nextStory,
        playerId,
        source: resolved.source,
        sourceActionId: resolved.sourceActionId,
        roomId: shadow.roomId,
        result: resolved.peekResult,
      });
    }
    this.#settlePeekChain(nextStory, action.actionId);
    nextBoard.mainActionUsed = true;

    Object.assign(room.board, nextBoard);
    Object.assign(room.story, nextStory);
    room.game = nextGame;
    room.revision += 1;
    room.processedActions[action.actionId] = signature;
    this.#appendLog(
      room,
      action.type === "visitor.item.takeUnused"
        ? `${this.#requirePlayer(room, playerId).displayName} 取得了一张未使用的 Visitor Item card；具体卡面只按物品公开规则发送。`
        : `${this.#requirePlayer(room, playerId).displayName} 放弃了 Infrared Goggles 的未使用 Visitor Item 奖励。`,
    );
    this.#touch(room);
    return {
      snapshot: this.#snapshotFor(room, playerId),
      duplicate: false,
    };
  }

  #performPendingReplacement(
    room: RoomRecord,
    playerId: string,
    action: Extract<
      GameActionPayload,
      { type: "peek.replacement.choose" }
    >,
    signature: string,
  ): ActionResult {
    if (!room.game || !room.board || !room.story) {
      throw new RoomError("GAME_NOT_STARTED", "游戏尚未开始。");
    }
    const pending = room.story.pendingReplacement;
    if (!pending || pending.playerId !== playerId) {
      throw new RuleError(
        "REPLACEMENT_NOT_PENDING",
        "当前没有由你处理的补位待决。",
      );
    }
    const player = this.#requirePlayer(room, playerId);
    if (!player.connected || player.role !== "visitor") {
      throw new RuleError(
        "REPLACEMENT_PLAYER_DISCONNECTED",
        "补位行动者必须在线且仍为访客；掉线时不会自动代选。",
      );
    }
    if (pending.pendingReplacementId !== action.pendingReplacementId) {
      throw new RuleError(
        "REPLACEMENT_NOT_PENDING",
        "补位待决 ID 已失效，请使用当前快照中的 ID。",
      );
    }

    const nextStory = structuredClone(room.story);
    const resolution = choosePendingReplacement({
      story: nextStory,
      playerId,
      pendingReplacementId: action.pendingReplacementId,
      choice: action.choice,
    });
    if (resolution.completed) {
      this.#settlePeekChain(nextStory, pending.sourceActionId);
    }
    Object.assign(room.story, nextStory);
    room.revision += 1;
    room.processedActions[action.actionId] = signature;
    this.#appendLog(
      room,
      action.choice.kind === "own-tile"
        ? `${player.displayName} 使用一张自有板块完成了一次补位。`
        : action.choice.kind === "empty"
          ? `${player.displayName} 使用一张 Empty 完成了一次补位。`
          : `${player.displayName} 选择不补位，原位置保持空缺。`,
    );
    this.#touch(room);
    return {
      snapshot: this.#snapshotFor(room, playerId),
      duplicate: false,
    };
  }

  #resolveDeclaredVisitorAction(
    room: RoomRecord,
    actionId: string,
    signature: string,
  ): void {
    if (!room.game || !room.board || !room.story || !room.powers) {
      throw new RoomError("GAME_NOT_STARTED", "游戏尚未开始。");
    }
    const intent = room.story.visitorActionIntent;
    if (!intent || intent.status !== "declared") {
      throw new RuleError(
        "VISITOR_ACTION_NOT_DECLARED",
        "当前没有已声明且可结算的主动作。",
      );
    }
    const action = intent.action;
    if (action.type === "useVisitorItem") {
      throw new RuleError(
        "VISITOR_ITEM_ACTION_MISROUTED",
        "Visitor Item card 必须通过专用结算分支处理。",
      );
    }
    const player = this.#requirePlayer(room, intent.playerId);
    const nextBoard = structuredClone(room.board);
    const nextStory = structuredClone(room.story);
    let nextGame = structuredClone(room.game);
    let nextPowers = structuredClone(room.powers);

    if (action.type === "move") {
      moveVisitor(
        nextBoard,
        intent.playerId,
        action.roomId,
        blockedVisitorLinkIds(room.powers),
      );
      const completedP10 =
        nextPowers.p10State.status === "active" &&
        nextBoard.positions[intent.playerId] === "living-room";
      if (completedP10) {
        nextPowers = completeP10ThePhoneRings(
          nextPowers,
          intent.playerId,
        );
      }
      markVisitorActionResolved(nextStory);
      Object.assign(room.board, nextBoard);
      Object.assign(room.story, nextStory);
      Object.assign(room.powers, nextPowers);
      room.game = nextGame;
      room.revision += 1;
      room.processedActions[actionId] = signature;
      this.#appendLog(
        room,
        `${player.displayName} 执行已声明行动，移动到 ${roomName(action.roomId)}。`,
      );
      if (completedP10) {
        this.#appendLog(
          room,
          `${player.displayName} 进入了 Living Room，The Phone Rings 效果结束。`,
        );
      }
      this.#touch(room);
      return;
    }

    if (action.type === "useStoryItem") {
      throw new RuleError(
        "STORY_ITEM_ACTION_MISROUTED",
        "Strange Charm 已在不可中断的声明分支中结算。",
      );
    }

    const currentRoomId = nextBoard.positions[intent.playerId];
    const shadow = nextBoard.shadowSlots.find(
      (slot) => slot.shadowId === action.shadowId,
    );
    if (
      !currentRoomId ||
      !shadow ||
      shadow.roomId !== currentRoomId ||
      (nextStory.slots[action.shadowId] ?? []).length === 0
    ) {
      throw new RuleError(
        "DECLARED_ACTION_TARGET_INVALID",
        "声明的行动目标已经失效，请重新开始本回合行动声明。",
      );
    }

    if (action.type === "peek") {
      const selectedInfraredGoggles =
        action.useInfraredGoggles === true &&
        canUseInfraredGoggles(nextStory, intent.playerId);
      const targetContainsDiary = (
        nextStory.slots[action.shadowId] ?? []
      ).some(
        (tileId) =>
          storyTileSnapshot(tileId).category === "diary",
      );
      const sameRoomV13DiaryDeath =
        selectedInfraredGoggles &&
        nextBoard.hakoRoomId === currentRoomId &&
        targetContainsDiary;
      const useInfraredGoggles =
        selectedInfraredGoggles && !sameRoomV13DiaryDeath;
      if (useInfraredGoggles) {
        markInfraredGogglesUsed({
          story: nextStory,
          playerId: intent.playerId,
          turnId: nextGame.visitorTurnId,
          actionId,
        });
      }
      const result = peekShadow(
        nextStory,
        action.shadowId,
        intent.playerId,
        { forceVisitorDeath: sameRoomV13DiaryDeath },
      );
      const sameRoomReveal =
        sameRoomV13DiaryDeath &&
        !result.visitorsWinRoute &&
        nextStory.hakoShadowId
          ? this.#recordSameRoomEnemyReveal({
              room,
              story: nextStory,
              sourcePlayerId: intent.playerId,
              sourceCardId: "V13",
              sourceItemId: null,
              shadowId: nextStory.hakoShadowId,
              actionId,
            })
          : null;
      nextBoard.mainActionUsed = true;
      const pendingReward = this.#openInfraredRewardAfterPeek({
        story: nextStory,
        playerId: intent.playerId,
        source: "visitor-peek",
        sourceActionId: intent.actionId,
        roomId: shadow.roomId,
        useInfraredGoggles,
        result,
      });
      this.#settlePeekChain(nextStory, actionId);
      let deathDiscarded: StoryTileSnapshot[] = [];
      let deathDiscardedVisitorItemCards: VisitorItemCardSnapshot[] = [];
      if (result.visitorDied) {
        const death = this.#turnVisitorIntoHakobitoState(
          nextGame,
          nextBoard,
          nextStory,
          nextPowers,
          intent.playerId,
          result.enemyTileIds.length > 0 || !sameRoomV13DiaryDeath
            ? action.shadowId
            : (nextStory.hakoShadowId ?? action.shadowId),
        );
        nextGame = death.game;
        deathDiscarded = death.discarded;
        deathDiscardedVisitorItemCards =
          death.discardedVisitorItemCards;
        player.role = "hakobito";
      } else if (result.visitorsWinRoute) {
        nextGame = visitorsWin(
          nextGame,
          visitorWinReasonFromPeek(result),
        );
      }
      Object.assign(room.board, nextBoard);
      Object.assign(room.story, nextStory);
      Object.assign(room.powers, nextPowers);
      room.game = nextGame;
      room.revision += 1;
      room.processedActions[actionId] = signature;
      this.#appendLog(
        room,
        `${player.displayName} 执行已声明行动，查看了${roomName(shadow.roomId)}的一个暗格。`,
      );
      if (useInfraredGoggles) {
        this.#appendLog(
          room,
          `${player.displayName} 在查看前使用 Infrared Goggles，V13 已公开翻为背面。`,
        );
      } else if (sameRoomV13DiaryDeath) {
        this.#appendLog(
          room,
          result.visitorsWinRoute
            ? `${player.displayName} 的同房 V13 条件本应触发死亡，但 Secret Exit/Bones 的访客胜利优先；V13 不翻面、不发奖励。`
            : `${player.displayName} 的同房 V13 条件因目标叠放包含 Diary 而触发；V13 不结算、不翻面、不发奖励。`,
        );
      }
      if (pendingReward) {
        this.#appendLog(
          room,
          `${player.displayName} 可取得一张未使用的 Visitor Item card；合法候选只向本人显示。`,
        );
      }
      this.#appendVisitorOutcomeLog(
        room,
        player.displayName,
        result,
        deathDiscarded,
        deathDiscardedVisitorItemCards,
        sameRoomV13DiaryDeath && result.enemyTileIds.length === 0
          ? `${player.displayName} 因箱女同房且目标叠放包含 Diary 而死亡，成为 Hakobito。`
          : undefined,
      );
      if (sameRoomReveal) {
        this.#appendLog(room, sameRoomReveal.message);
      }
      this.#touch(room);
      return;
    }

    const plan = planDangerousItemUse(
      nextBoard,
      nextStory,
      intent.playerId,
      action.itemId,
      action.shadowId,
    );
    const result = applyDangerousItemUse(nextStory, plan, {
      eliminatedAt: this.#now(),
      round: nextGame.round,
      actionId,
      turnId: nextGame.visitorTurnId,
    });
    nextBoard.mainActionUsed = true;
    markVisitorActionResolved(nextStory);
    let deathDiscarded: StoryTileSnapshot[] = [];
    let deathDiscardedVisitorItemCards: VisitorItemCardSnapshot[] = [];
    if (result.outcome === "hako-defeated") {
      nextGame = visitorsWin(nextGame, "hako-onna-defeated");
    } else if (result.outcome === "wrong-weakness") {
      const death = this.#turnVisitorIntoHakobitoState(
        nextGame,
        nextBoard,
        nextStory,
        nextPowers,
        intent.playerId,
        action.shadowId,
      );
      nextGame = death.game;
      deathDiscarded = death.discarded;
      deathDiscardedVisitorItemCards =
        death.discardedVisitorItemCards;
      player.role = "hakobito";
    }
    Object.assign(room.board, nextBoard);
    Object.assign(room.story, nextStory);
    Object.assign(room.powers, nextPowers);
    room.game = nextGame;
    room.revision += 1;
    room.processedActions[actionId] = signature;
    const targetNumber =
      action.shadowId.split("-shadow-")[1] ?? action.shadowId;
    this.#appendLog(
      room,
      `${player.displayName} 执行已声明行动，对 ${roomName(result.targetRoomId)} 的 Shadow ${targetNumber} 使用了 ${result.itemName}。`,
    );
    this.#appendLog(room, result.message);
    if (result.removedTileNames.length > 0) {
      this.#appendLog(
        room,
        `${result.removedTileNames.join("、")} 与 ${result.itemName} 已移出游戏，目标 Shadow 不补 Empty。`,
      );
    }
    if (result.removedHakobitoPlayerIds.length > 0) {
      this.#appendLog(
        room,
        `${result.removedHakobitoPlayerIds
          .map(
            (eliminatedPlayerId) =>
              room.players.find(
                (candidate) => candidate.id === eliminatedPlayerId,
              )?.displayName ?? eliminatedPlayerId,
          )
          .join("、")} 的 Hakobito 已被永久移出游戏。`,
      );
    }
    if (result.outcome === "wrong-weakness") {
      this.#appendLogVisitorDeathDiscard(
        room,
        player.displayName,
        deathDiscarded,
        deathDiscardedVisitorItemCards,
      );
      this.#appendLog(
        room,
        `${player.displayName} 因错误使用弱点物品死亡，成为 Hakobito。`,
      );
    }
    this.#touch(room);
  }

  #performP07Interrupt(
    room: RoomRecord,
    playerId: string,
    action: Extract<
      GameActionPayload,
      {
        type:
          | "power.p07.stealVisitorItem"
          | "power.p07.stealRandomTile";
      }
    >,
    signature: string,
  ): void {
    if (
      !room.game ||
      !room.board ||
      !room.story ||
      !room.powers
    ) {
      throw new RoomError("GAME_NOT_STARTED", "游戏尚未开始。");
    }
    if (room.game.phase !== "P06_INTERRUPT_WINDOW") {
      throw new RuleError(
        "INVALID_PHASE",
        "I Want Her 只能在访客行动声明后的中断窗口使用。",
      );
    }
    if (room.game.hakoOnnaId !== playerId) {
      throw new RuleError(
        "NOT_HAKO_ONNA",
        "只有箱女本人可以使用 I Want Her。",
      );
    }
    const intent = room.story.visitorActionIntent;
    if (
      !intent ||
      intent.status !== "interrupt-window" ||
      !isP07Set(room.powers)
    ) {
      throw new RuleError(
        "P07_NOT_AVAILABLE",
        "I Want Her 未设置，或当前没有可中断的访客主动作。",
      );
    }
    let selection;
    if (action.type === "power.p07.stealVisitorItem") {
      if (
        !(room.story.visitorItemCards[intent.playerId] ?? []).includes(
          action.cardId,
        )
      ) {
        throw new RuleError(
          "P07_VISITOR_ITEM_NOT_OWNED",
          "只能抢取被中断访客当前持有的 Visitor Item card。",
        );
      }
      selection = {
        mode: "visitor-item" as const,
        cardId: action.cardId,
      };
    } else {
      const candidates = p07RandomStoryTileCandidates(
        room.story,
        intent.playerId,
      );
      if (candidates.length === 0) {
        throw new RuleError(
          "P07_NO_RANDOM_TILE",
          "被中断访客当前没有可由 I Want Her 随机抢取的故事板块。",
        );
      }
      const tileId = this.#selectRandomStoryTile
        ? this.#selectRandomStoryTile([...candidates])
        : candidates[randomInt(candidates.length)];
      if (!tileId || !candidates.includes(tileId)) {
        throw new RuleError(
          "INVALID_P07_RANDOM_SELECTION",
          "P07 随机选择必须返回被中断访客当前持有一个候选板块。",
        );
      }
      selection = {
        mode: "random-tile" as const,
        tileId,
      };
    }

    const nextStory = structuredClone(room.story);
    const nextPowers = structuredClone(room.powers);
    const nextGame = structuredClone(room.game);
    const nextBoard = structuredClone(room.board);
    resolveP07Steal(nextStory, action.actionId, selection);
    markInterruptOriginalActionCancelled(nextStory);
    recordPowerInterrupt(nextStory, "P07", action.actionId);
    if (reconcileP08Binding(nextStory, nextGame.visitorOrder)) {
      Object.assign(nextPowers, returnP08BindingToHand(nextPowers));
    }
    reconcileWalkieCheckIns(nextStory, {
      aliveVisitorIds: nextGame.visitorOrder,
      canRemainAvailable: true,
    });
    Object.assign(nextPowers, activateP07Interrupt(nextPowers));

    Object.assign(room.story, nextStory);
    Object.assign(room.powers, nextPowers);
    Object.assign(room.board, nextBoard);
    room.game = nextGame;
    this.#afterInterruptResolution(room);
    room.revision += 1;
    room.processedActions[action.actionId] = signature;
    this.#appendLog(room, "箱女使用了 I Want Her，被中断访客的原行动取消。");
    this.#appendLog(
      room,
      "I Want Her 已返回箱女手牌；Stolen Items 与返还对象的详细内容仅发送给箱女和被中断访客。",
    );
    this.#touch(room);
  }

  #performP08Interrupt(
    room: RoomRecord,
    playerId: string,
    actionId: string,
    signature: string,
  ): void {
    if (
      !room.game ||
      !room.board ||
      !room.story ||
      !room.powers
    ) {
      throw new RoomError("GAME_NOT_STARTED", "游戏尚未开始。");
    }
    if (room.game.hakoOnnaId !== playerId) {
      throw new RuleError(
        "NOT_HAKO_ONNA",
        "只有箱女本人可以使用 My Dear Mary。",
      );
    }
    if (!this.#canUseP08Interrupt(room)) {
      throw new RuleError(
        "P08_NOT_AVAILABLE",
        "My Dear Mary 未设置，或当前没有官方允许的访客行动中断窗口。",
      );
    }

    const nextStory = structuredClone(room.story);
    const nextPowers = structuredClone(room.powers);
    const nextGame = structuredClone(room.game);
    const nextBoard = structuredClone(room.board);
    const result = resolveP08MyDearMary({
      story: nextStory,
      actionId,
      visitorOrder: nextGame.visitorOrder,
      currentVisitorId: currentVisitorId(nextGame),
      currentVisitorTurnId: nextGame.visitorTurnId,
    });
    Object.assign(
      nextPowers,
      result.outcome === "bound"
        ? grantP08Interrupt(nextPowers)
        : activateP08Interrupt(nextPowers),
    );
    recordPowerInterrupt(nextStory, "P08", actionId);

    Object.assign(room.story, nextStory);
    Object.assign(room.powers, nextPowers);
    Object.assign(room.board, nextBoard);
    room.game = nextGame;
    this.#afterInterruptResolution(room);
    room.revision += 1;
    room.processedActions[actionId] = signature;
    this.#appendLog(room, "箱女使用了 My Dear Mary。");
    if (result.outcome === "bound") {
      const recipient = this.#requirePlayer(
        room,
        result.recipientPlayerId!,
      );
      this.#appendLog(
        room,
        `${recipient.displayName} 本回合必须避开两次声音；My Dear Mary 已面朝上交给该访客。`,
      );
      this.#appendLog(
        room,
        "My Dear Mary 不取消原行动；访客需要完成所需避噪后重新评估并声明。",
      );
    } else {
      this.#appendLog(
        room,
        "没有存活访客持有 Doll Mary；My Dear Mary 无效果并返回箱女手牌。",
      );
    }
    this.#touch(room);
  }

  #performP10Interrupt(
    room: RoomRecord,
    playerId: string,
    actionId: string,
    signature: string,
  ): void {
    if (
      !room.game ||
      !room.board ||
      !room.story ||
      !room.powers
    ) {
      throw new RoomError("GAME_NOT_STARTED", "游戏尚未开始。");
    }
    if (room.game.hakoOnnaId !== playerId) {
      throw new RuleError(
        "NOT_HAKO_ONNA",
        "只有箱女本人可以使用 The Phone Rings。",
      );
    }
    if (room.powers.p10State.usedThisGame) {
      throw new RuleError(
        "P10_ALREADY_USED",
        "The Phone Rings 本局已经使用。",
      );
    }
    if (!isP10Set(room.powers)) {
      throw new RuleError(
        "P10_NOT_AVAILABLE",
        "The Phone Rings 未设置，不能使用。",
      );
    }
    if (
      room.game.phase !== "P06_INTERRUPT_WINDOW" ||
      room.story.visitorActionIntent?.status !== "interrupt-window"
    ) {
      throw new RuleError(
        "INVALID_PHASE",
        "The Phone Rings 只能在访客成功避噪、公开声明主动作后的中断窗口使用。",
      );
    }
    const nextStory = structuredClone(room.story);
    let nextPowers = structuredClone(room.powers);
    const nextGame = structuredClone(room.game);
    const nextBoard = structuredClone(room.board);
    nextPowers = activateP10Interrupt(
      nextPowers,
      playerId,
      nextGame.visitorTurnId,
    );
    const arrivalPlayerId =
      nextGame.visitorOrder.find(
        (visitorId) =>
          nextBoard.positions[visitorId] === "living-room",
      ) ?? null;
    if (arrivalPlayerId) {
      nextPowers = completeP10ThePhoneRings(
        nextPowers,
        arrivalPlayerId,
        true,
      );
    }
    recordPowerInterrupt(nextStory, "P10", actionId);
    markInterruptOriginalActionCancelled(nextStory);

    Object.assign(room.story, nextStory);
    Object.assign(room.powers, nextPowers);
    Object.assign(room.board, nextBoard);
    room.game = nextGame;
    this.#afterInterruptResolution(room);
    room.revision += 1;
    room.processedActions[actionId] = signature;
    this.#appendLog(room, "箱女使用了 The Phone Rings。");
    if (arrivalPlayerId) {
      const arrivalPlayer = this.#requirePlayer(room, arrivalPlayerId);
      this.#appendLog(
        room,
        `The Phone Rings 激活时已有人到达：${arrivalPlayer.displayName} 已位于 Living Room，效果立即 complete；原声明行动取消，当前访客恢复普通主动作。`,
      );
    } else {
      this.#appendLog(
        room,
        "所有存活访客必须在本回合向 Living Room 合法移动；该 Power 本局已经消耗。",
      );
    }
    this.#touch(room);
  }

  #performP06ForcedPeek(
    room: RoomRecord,
    playerId: string,
    shadowId: string,
    useInfraredGogglesRequested: boolean,
    actionId: string,
    signature: string,
  ): void {
    if (!room.game || !room.board || !room.story || !room.powers) {
      throw new RoomError("GAME_NOT_STARTED", "游戏尚未开始。");
    }
    if (room.game.phase !== "FORCED_PEEK") {
      throw new RuleError(
        "INVALID_PHASE",
        "当前没有等待执行的 Open This 强制 Peek。",
      );
    }
    if (currentVisitorId(room.game) !== playerId) {
      throw new RuleError(
        "NOT_CURRENT_VISITOR",
        "只有被中断的当前访客可以选择强制 Peek 的 Shadow。",
      );
    }
    const forced = room.story.p06ForcedPeek;
    const intent = room.story.visitorActionIntent;
    if (
      !forced ||
      forced.status !== "pending" ||
      forced.playerId !== playerId ||
      !intent ||
      intent.status !== "interrupted"
    ) {
      throw new RuleError(
        "P06_FORCED_PEEK_NOT_PENDING",
        "当前没有由 Open This 产生的待处理强制 Peek。",
      );
    }
    const currentRoomId = room.board.positions[playerId];
    const shadow = room.board.shadowSlots.find(
      (slot) => slot.shadowId === shadowId,
    );
    if (
      !currentRoomId ||
      currentRoomId !== forced.roomId ||
      !shadow ||
      shadow.roomId !== currentRoomId ||
      (room.story.slots[shadowId] ?? []).length === 0
    ) {
      throw new RuleError(
        "P06_SHADOW_NOT_LEGAL",
        "强制 Peek 只能选择被中断访客当前房间中有板块的 Shadow。",
      );
    }
    if (
      useInfraredGogglesRequested &&
      !canUseInfraredGoggles(room.story, playerId)
    ) {
      throw new RuleError(
        "INFRARED_GOGGLES_NOT_USABLE",
        "只能在自己当前正面朝上的 V13 上选择 Infrared Goggles。",
      );
    }

    const nextBoard = structuredClone(room.board);
    const nextStory = structuredClone(room.story);
    const targetContainsDiary = (
      nextStory.slots[shadowId] ?? []
    ).some(
      (tileId) => storyTileSnapshot(tileId).category === "diary",
    );
    const sameRoomV13DiaryDeath =
      useInfraredGogglesRequested &&
      nextBoard.hakoRoomId === currentRoomId &&
      targetContainsDiary;
    const useInfraredGoggles =
      useInfraredGogglesRequested && !sameRoomV13DiaryDeath;
    if (useInfraredGoggles) {
      markInfraredGogglesUsed({
        story: nextStory,
        playerId,
        turnId: room.game.visitorTurnId,
        actionId,
      });
    }
    const result = peekShadow(nextStory, shadowId, playerId, {
      forceVisitorDeath: sameRoomV13DiaryDeath,
    });
    const sameRoomReveal =
      sameRoomV13DiaryDeath &&
      !result.visitorsWinRoute &&
      nextStory.hakoShadowId
        ? this.#recordSameRoomEnemyReveal({
            room,
            story: nextStory,
            sourcePlayerId: playerId,
            sourceCardId: "V13",
            sourceItemId: null,
            shadowId: nextStory.hakoShadowId,
            actionId,
          })
        : null;
    nextBoard.mainActionUsed = true;
    const pendingReward = this.#openInfraredRewardAfterPeek({
      story: nextStory,
      playerId,
      source: "p06-forced-peek",
      sourceActionId: actionId,
      roomId: shadow.roomId,
      useInfraredGoggles,
      result,
    });
    this.#settlePeekChain(nextStory, actionId);
    let nextGame = structuredClone(room.game);
    const nextPowers = structuredClone(room.powers);
    let deathDiscarded: StoryTileSnapshot[] = [];
    let deathDiscardedVisitorItemCards: VisitorItemCardSnapshot[] = [];
    if (result.visitorDied) {
      const death = this.#turnVisitorIntoHakobitoState(
        nextGame,
        nextBoard,
        nextStory,
        nextPowers,
        playerId,
        result.enemyTileIds.length > 0 || !sameRoomV13DiaryDeath
          ? shadowId
          : (nextStory.hakoShadowId ?? shadowId),
      );
      nextGame = death.game;
      deathDiscarded = death.discarded;
      deathDiscardedVisitorItemCards =
        death.discardedVisitorItemCards;
      this.#requirePlayer(room, playerId).role = "hakobito";
    } else if (result.visitorsWinRoute) {
      nextGame = visitorsWin(
        nextGame,
        visitorWinReasonFromPeek(result),
      );
    }
    Object.assign(room.board, nextBoard);
    Object.assign(room.story, nextStory);
    Object.assign(room.powers, nextPowers);
    room.game = nextGame;
    room.revision += 1;
    room.processedActions[actionId] = signature;
    const playerName = this.#requirePlayer(room, playerId).displayName;
    this.#appendLog(
      room,
      `${playerName} 因 Open This 强制查看了${roomName(shadow.roomId)}的一个暗格。`,
    );
    if (useInfraredGoggles) {
      this.#appendLog(
        room,
        `${playerName} 在强制 Peek 查看前使用 Infrared Goggles，V13 已公开翻为背面。`,
      );
    } else if (sameRoomV13DiaryDeath) {
      this.#appendLog(
        room,
        result.visitorsWinRoute
          ? `${playerName} 的同房 V13 条件本应触发死亡，但 Secret Exit/Bones 的访客胜利优先；V13 不翻面、不发奖励。`
          : `${playerName} 的同房 V13 条件因目标叠放包含 Diary 而触发；V13 不结算、不翻面、不发奖励。`,
      );
    }
    if (pendingReward) {
      this.#appendLog(
        room,
        `${playerName} 可取得一张未使用的 Visitor Item card；合法候选只向本人显示。`,
      );
    }
    this.#appendVisitorOutcomeLog(
      room,
      playerName,
      result,
      deathDiscarded,
      deathDiscardedVisitorItemCards,
      sameRoomV13DiaryDeath && result.enemyTileIds.length === 0
        ? `${playerName} 因箱女同房且目标叠放包含 Diary 而死亡，成为 Hakobito。`
        : undefined,
    );
    if (sameRoomReveal) {
      this.#appendLog(room, sameRoomReveal.message);
    }
    this.#touch(room);
  }

  #appendVisitorDeclarationLog(
    room: RoomRecord,
    playerId: string,
    action: VisitorDeclaredAction,
    roomId: string,
  ): void {
    const name = this.#requirePlayer(room, playerId).displayName;
    if (action.type === "move") {
      this.#appendLog(
        room,
        `${name} 声明要移动到 ${roomName(action.roomId)}。`,
      );
      return;
    }
    if (action.type === "useVisitorItem") {
      throw new RuleError(
        "VISITOR_ITEM_ACTION_MISROUTED",
        "Visitor Item card 必须通过专用声明记录处理。",
      );
    }
    if (action.type === "useStoryItem") {
      this.#appendLog(
        room,
        `${name} 公开声明使用 Strange Charm，并选择${
          action.target.slot === "left" ? "左侧" : "右侧"
        } Set Power 槽。`,
      );
      return;
    }
    const number = action.shadowId.split("-shadow-")[1] ?? action.shadowId;
    if (action.type === "peek") {
      this.#appendLog(
        room,
        `${name} 声明要查看 ${roomName(roomId)} 的 Shadow ${number}${
          action.useInfraredGoggles ? "，并使用 Infrared Goggles" : ""
        }。`,
      );
      return;
    }
    this.#appendLog(
      room,
      `${name} 声明要使用 ${storyTileSnapshot(action.itemId).displayName} 对 ${roomName(roomId)} 的 Shadow ${number}。`,
    );
  }

  #appendVisitorItemDeclarationLog(
    room: RoomRecord,
    playerId: string,
    action: Extract<
      VisitorDeclaredAction,
      { type: "useVisitorItem" }
    >,
  ): void {
    const name = this.#requirePlayer(room, playerId).displayName;
    const card = visitorItemCardSnapshot(action.cardId);
    const cardName =
      card.houseRule?.houseRuleName ??
      card.officialName ??
      action.cardId;
    const privateHouseRule = card.houseRule ? "（私人房规）" : "";
    if (action.request.kind === "ouija-board") {
      this.#appendLog(
        room,
        `${name} 声明使用 Ouija Board 并询问 ${roomName(action.request.roomId)}。`,
      );
      return;
    }
    if (action.request.kind === "camera") {
      this.#appendLog(
        room,
        `${name} 声明使用 ${cardName}${privateHouseRule} 检查 ${roomName(
          action.request.roomId,
        )}；扫描结果只发送给使用者。`,
      );
      return;
    }
    if (action.request.kind === "flashlight") {
      const roomId = room.board?.positions[playerId] ?? "";
      this.#appendLog(
        room,
        `${name} 声明使用 ${cardName}${privateHouseRule} 检查 ${
          roomId ? roomName(roomId) : "当前房间"
        } 的一个 Shadow；具体板块内容只发送给使用者。`,
      );
      return;
    }
    if (action.request.kind === "crowbar") {
      const roomId = room.board?.positions[playerId] ?? "";
      this.#appendLog(
        room,
        `${name} 声明使用 ${cardName}${privateHouseRule} 移除 ${
          roomId ? roomName(roomId) : "当前房间"
        } 相邻的 Door Barrier。`,
      );
      return;
    }
    if (action.request.kind === "ventriloquist-doll") {
      this.#appendLog(
        room,
        `${name} 声明使用 Ventriloquist Doll 检查 ${roomName(
          action.request.roomId,
        )}。`,
      );
      return;
    }
    this.#appendLog(room, `${name} 声明使用 ${cardName}。`);
  }

  #hasOtherVisitorInRoom(
    board: BoardState,
    playerId: string,
    visitorIds: readonly string[],
  ): boolean {
    if (!visitorIds.includes(playerId)) {
      return false;
    }
    const roomId = board.positions[playerId];
    if (!roomId) {
      return false;
    }
    return visitorIds.some(
      (candidateId) =>
        candidateId !== playerId &&
        board.positions[candidateId] === roomId,
    );
  }

  #visitorItemTrueAnswer(
    board: BoardState,
    story: StoryState,
  ): VisitorItemAnswer | null {
    const pending = story.pendingVisitorItemUse;
    if (!pending || !board.hakoRoomId) {
      return null;
    }
    if (pending.cardId === "V02") {
      const floor = roomFloor(board, board.hakoRoomId);
      return floor ? { kind: "floor", floor } : null;
    }
    if (
      pending.cardId === "V03" &&
      pending.request.kind === "ouija-board"
    ) {
      return {
        kind: "yes-no",
        value: board.hakoRoomId === pending.request.roomId,
      };
    }
    return null;
  }

  #visitorItemActionAvailability(
    room: RoomRecord,
    viewerId: string,
  ): VisitorItemActionAvailabilityView | null {
    if (!room.game || !room.board || !room.story || !room.powers) {
      return null;
    }
    const story = room.story;
    const viewer = this.#requirePlayer(room, viewerId);
    if (
      viewer.role !== "visitor" ||
      currentVisitorId(room.game) !== viewerId ||
      room.game.phase !== "VISITOR_MAIN_ACTION" ||
      room.board.mainActionUsed ||
      room.story.visitorActionIntent ||
      room.story.pendingPeek ||
      room.story.pendingSafe ||
      room.story.pendingVisitorItemUse?.status === "awaiting_hako_answer" ||
      room.powers.p10State.status === "active"
    ) {
      return null;
    }
    const cards = room.story.visitorItemCards[viewerId] ?? [];
    const owns = (cardId: string): boolean => cards.includes(cardId);
    const hasSetPower =
      room.powers.setPowers.left !== null ||
      room.powers.setPowers.right !== null;
    const hasHandPower = room.powers.hand.length > 0;
    const hasHakoPosition =
      room.board.hakoRoomId !== null && room.story.hakoShadowId !== null;
    const hasSameRoomVisitor = this.#hasOtherVisitorInRoom(
      room.board,
      viewerId,
      room.game.visitorOrder,
    );
    const canCreateSuitcase =
      room.story.emptyTileIds.length > 0 &&
      room.story.suitcaseShadows.length === 0;
    const v10RoomIds = publicBoardRooms().map((entry) => entry.roomId);
    const cameraRoomIds = owns("V04") ? [...v10RoomIds] : [];
    const currentRoomId = room.board.positions[viewerId] ?? null;
    const flashlightShadowIds = owns("V05")
      ? room.board.shadowSlots
          .filter(
            (slot) =>
              slot.roomId === currentRoomId &&
              (story.slots[slot.shadowId] ?? []).length > 0,
          )
          .map((slot) => slot.shadowId)
      : [];
    const crowbarBarrier = room.powers.doorBarrier;
    const crowbarAvailable =
      owns("V06") &&
      currentRoomId !== null &&
      crowbarBarrier !== null &&
      (crowbarBarrier.fromRoomId === currentRoomId ||
        crowbarBarrier.toRoomId === currentRoomId);
    return {
      cards: [
        {
          cardId: "V01",
          canUse:
            owns("V01") && (hasSetPower || hasHandPower),
          reason:
            !owns("V01")
              ? "你没有 Smartphone。"
              : hasSetPower || hasHandPower
                ? "可选择一张已设置 Power 或一个不公开的手牌位置。"
                : "箱女当前没有已设置 Power 或手牌 Power。",
        },
        {
          cardId: "V02",
          canUse: owns("V02") && hasHakoPosition,
          reason:
            !owns("V02")
              ? "你没有 Dowsing Rod。"
              : hasHakoPosition
                ? "询问箱女位于哪个楼层。"
                : "箱女当前没有可确定的位置。",
        },
        {
          cardId: "V03",
          canUse: owns("V03") && hasSameRoomVisitor,
          reason:
            !owns("V03")
              ? "你没有 Ouija Board。"
              : hasSameRoomVisitor
                ? "选择当前公开地图中的任意一个房间。"
                : "必须至少有一名其他存活访客与你同房。",
        },
        {
          cardId: "V04",
          canUse: owns("V04") && cameraRoomIds.length > 0,
          reason: !owns("V04")
            ? "你没有 Camera。"
            : "选择一个公开房间，仅返回该房间当前是否有 Diary。",
        },
        {
          cardId: "V05",
          canUse:
            owns("V05") && flashlightShadowIds.length > 0,
          reason: !owns("V05")
            ? "你没有 Flashlight。"
            : flashlightShadowIds.length > 0
              ? "选择当前房间中一个有板块的 Shadow，私密查看完整叠放。"
              : "当前房间没有可检查的有板块 Shadow。",
        },
        {
          cardId: "V06",
          canUse: crowbarAvailable,
          reason: !owns("V06")
            ? "你没有 Crowbar。"
            : crowbarAvailable
              ? "移除与当前房间相连的 Door Barrier。"
              : "当前房间连接上没有 Door Barrier。",
        },
        {
          cardId: "V07",
          canUse: owns("V07"),
          reason: !owns("V07")
            ? "你没有 Letter from the Black Dream。"
            : "把 Hako Power 牌堆中的 Time of Despair 移到牌堆底部；不需要选择目标。",
        },
        {
          cardId: "V10",
          canUse: owns("V10") && v10RoomIds.length > 0,
          reason: !owns("V10")
            ? "你没有 Ventriloquist Doll。"
            : "选择一个公开房间；箱女私密检查该房间全部板块，只公开 Mary 公告和 Diary 结果。",
        },
        {
          cardId: "V11",
          canUse: owns("V11") && canCreateSuitcase,
          reason: !owns("V11")
            ? "你没有 Suitcase。"
            : canCreateSuitcase
              ? "在当前房间创建一个含真实面朝下 Empty 的额外 Shadow；V11 使用后永久留在房间下方。"
              : "当前没有可用 Empty，或唯一 Suitcase 已经创建。",
        },
      ],
      setPowerSlots: {
        left: room.powers.setPowers.left !== null,
        right: room.powers.setPowers.right !== null,
      },
      handCardCount: room.powers.hand.length,
      ouijaBoardRoomIds: hasSameRoomVisitor
        ? publicBoardRooms().map((entry) => entry.roomId)
        : [],
      ventriloquistRoomIds: owns("V10") ? v10RoomIds : [],
      cameraRoomIds,
      flashlightShadowIds,
      crowbarAvailable,
      crowbarBarrier: crowbarAvailable
        ? structuredClone(crowbarBarrier)
        : null,
      message:
        "V01–V07、V10 与 V11 使用会先公开声明；V04–V06 为私人房规。箱女可在中断链结束后重新校验。",
    };
  }

  #storyItemActionAvailability(
    room: RoomRecord,
    viewerId: string,
  ): StoryItemActionAvailabilityView | null {
    if (!room.game || !room.board || !room.story || !room.powers) {
      return null;
    }
    const viewer = this.#requirePlayer(room, viewerId);
    if (
      viewer.role !== "visitor" ||
      !(room.story.carried[viewerId] ?? []).includes(
        STRANGE_CHARM_TILE_ID,
      )
    ) {
      return null;
    }
    const setPowerSlots = {
      left: room.powers.setPowers.left !== null,
      right: room.powers.setPowers.right !== null,
    };
    const anySetPower = setPowerSlots.left || setPowerSlots.right;
    const legalTiming =
      currentVisitorId(room.game) === viewerId &&
      room.game.phase === "VISITOR_MAIN_ACTION" &&
      !room.board.mainActionUsed &&
      !room.story.visitorActionIntent &&
      !room.story.pendingPeek &&
      !room.story.pendingSafe &&
      room.story.pendingVisitorItemUse?.status !==
        "awaiting_hako_answer";
    const p10Active = room.powers.p10State.status === "active";
    return {
      item: storyTileSnapshot(STRANGE_CHARM_TILE_ID),
      setPowerSlots,
      canUse: legalTiming && !p10Active && anySetPower,
      message: !legalTiming
        ? "只有当前访客在尚未使用主动作、且没有待处理结果时可以使用。"
        : p10Active
          ? "The Phone Rings 生效期间只能执行向 Living Room 的 Move。"
          : !anySetPower
            ? "箱女当前没有已设置 Power，不能声明使用 Strange Charm。"
            : "选择一个非空 Set Power 槽。槽中真实 Power 不会向客户端披露。",
    };
  }

  #appendVisitorOutcomeLog(
    room: RoomRecord,
    playerName: string,
    result: PeekResultView,
    discarded: readonly StoryTileSnapshot[],
    discardedVisitorItemCards: readonly VisitorItemCardSnapshot[] = [],
    deathMessage?: string,
  ): void {
    const publicResults = result.results.filter(
      (entry) => entry.publiclyRevealed,
    );
    if (publicResults.length > 0) {
      const revealedNames = publicResults
        .map((entry) =>
          result.tiles.find((tile) => tile.id === entry.tileId),
        )
        .filter((tile): tile is StoryTileSnapshot => Boolean(tile))
        .map((tile) => tile.displayName);
      this.#appendLog(
        room,
        `本次 Shadow 同时公开揭示：${revealedNames.join("、")}。`,
      );
    }
    if (result.portableTileIds.length > 0) {
      this.#appendLog(
        room,
        `同一 Peek 还包含 ${result.portableTileIds.length} 张仅行动者可见的便携板块。`,
      );
    }
    if (result.visitorDied) {
      this.#appendLogVisitorDeathDiscard(
        room,
        playerName,
        discarded,
        discardedVisitorItemCards,
      );
      this.#appendLog(
        room,
        deathMessage ??
          `${playerName} 发现了敌人板块并死亡，成为 Hakobito。`,
      );
    } else if (result.visitorsWinRoute === "secret-exit") {
      this.#appendLog(
        room,
        `${playerName} 持有 Key Ring 并通过 Secret Exit；访客胜利优先于同栈敌人死亡。`,
      );
    } else if (result.visitorsWinRoute === "bones") {
      this.#appendLog(
        room,
        `${playerName} 持有 Doll Mary 并找到 Bones；访客胜利优先于同栈敌人死亡。`,
      );
    }
  }

  #appendLogVisitorDeathDiscard(
    room: RoomRecord,
    playerName: string,
    discarded: readonly StoryTileSnapshot[],
    discardedVisitorItemCards: readonly VisitorItemCardSnapshot[] = [],
  ): void {
    const itemNames = [
      ...discarded.map((tile) => tile.displayName),
      ...discardedVisitorItemCards.map(
        (card) =>
          card.officialName ??
          `Visitor Item ${card.id}（内容待确认）`,
      ),
    ];
    if (itemNames.length > 0) {
      this.#appendLog(
        room,
        `${playerName} 公开并移出全部物品：${itemNames.join("、")}。`,
      );
    }
  }

  #canUseP06Interrupt(room: RoomRecord): boolean {
    if (
      !room.game ||
      !room.board ||
      !room.story ||
      !room.powers ||
      room.game.phase !== "P06_INTERRUPT_WINDOW" ||
      room.story.visitorActionIntent?.status !== "interrupt-window" ||
      (room.powers.setPowers.left !== "P06" &&
        room.powers.setPowers.right !== "P06")
    ) {
      return false;
    }
    const intent = room.story.visitorActionIntent;
    return shadowSlotsForRoom(room.board, intent.roomId).some(
      (slot) => (room.story?.slots[slot.shadowId]?.length ?? 0) > 0,
    );
  }

  #canUseP07Interrupt(
    room: RoomRecord,
    mode: "visitor-item" | "random-tile",
  ): boolean {
    if (
      !room.game ||
      !room.board ||
      !room.story ||
      !room.powers ||
      room.game.phase !== "P06_INTERRUPT_WINDOW" ||
      room.story.visitorActionIntent?.status !== "interrupt-window" ||
      !isP07Set(room.powers)
    ) {
      return false;
    }
    const intent = room.story.visitorActionIntent;
    return mode === "visitor-item"
      ? (room.story.visitorItemCards[intent.playerId]?.length ?? 0) > 0
      : p07RandomStoryTileCandidates(
          room.story,
          intent.playerId,
        ).length > 0;
  }

  #canUseP08Interrupt(room: RoomRecord): boolean {
    if (
      !room.game ||
      !room.board ||
      !room.story ||
      !room.powers ||
      room.game.phase !== "P06_INTERRUPT_WINDOW" ||
      room.story.visitorActionIntent?.status !== "interrupt-window" ||
      (room.powers.setPowers.left !== "P08" &&
        room.powers.setPowers.right !== "P08")
    ) {
      return false;
    }
    return (
      findMaryHolderPlayerId(
        room.story,
        room.game.visitorOrder,
      ) !== null
    );
  }

  #canUseP10Interrupt(room: RoomRecord): boolean {
    if (
      !room.game ||
      !room.board ||
      !room.story ||
      !room.powers ||
      room.game.phase !== "P06_INTERRUPT_WINDOW" ||
      room.story.visitorActionIntent?.status !== "interrupt-window" ||
      !isP10Set(room.powers) ||
      room.powers.p10State.usedThisGame ||
      room.powers.p10State.status !== "inactive"
    ) {
      return false;
    }
    return true;
  }

  /**
   * 第 20 页允许两张 Set interrupt 在同一 interrupt 中使用。
   * 第一张结算后，只要另一张仍有合法目标，就保持同一窗口；
   * 箱女可继续使用，也可明确结束窗口。
   */
  #afterInterruptResolution(room: RoomRecord): void {
    if (!room.game || !room.story || !room.powers) {
      return;
    }
    if (room.story.visitorActionIntent) {
      room.story.visitorActionIntent.status = "interrupt-window";
    }
    if (this.#hasRemainingInterrupt(room)) {
      room.game.phase = "P06_INTERRUPT_WINDOW";
      this.#syncP08NoiseRequirement(room);
      return;
    }
    this.#finalizeInterruptWindow(room);
  }

  #hasRemainingInterrupt(room: RoomRecord): boolean {
    if (room.game?.phase !== "P06_INTERRUPT_WINDOW") {
      return false;
    }
    return (
      this.#canUseP06Interrupt(room) ||
      this.#canUseP07Interrupt(room, "visitor-item") ||
      this.#canUseP07Interrupt(room, "random-tile") ||
      this.#canUseP08Interrupt(room) ||
      this.#canUseP10Interrupt(room)
    );
  }

  #openOrSkipInterruptWindow(
    room: RoomRecord,
    waitingMessage = "访客行动已声明，等待箱女决定是否中断。",
  ): void {
    if (this.#hasRemainingInterrupt(room)) {
      this.#appendLog(room, waitingMessage);
      return;
    }
    this.#finalizeInterruptWindow(room);
    this.#appendLog(
      room,
      "没有适用于当前行动的中断 Power，行动直接结算。",
    );
  }

  #finalizeInterruptWindow(room: RoomRecord): void {
    if (!room.game || !room.board || !room.story) {
      return;
    }
    const currentVisitor = currentVisitorId(room.game);
    const binding = room.story.p08Binding;
    const requiresNoise =
      binding?.status === "active" &&
      binding.recipientPlayerId === currentVisitor &&
      room.game.noiseSuccessesCompleted < 2;
    if (requiresNoise) {
      if (room.story.p06ForcedPeek?.status !== "pending") {
        clearVisitorActionState(room.story, {
          preserveInterruptChain: true,
        });
      }
      room.game.phase = "VISITOR_NOISE_STEP";
      setVisitorNoiseRequirement(room.game, 2, true);
      return;
    }
    if (room.story.p06ForcedPeek?.status === "pending") {
      if (room.story.visitorActionIntent) {
        room.story.visitorActionIntent.status = "interrupted";
      }
      room.game.phase = "FORCED_PEEK";
      return;
    }
    if (room.story.interruptChain.length > 0) {
      clearVisitorActionState(room.story, {
        preserveInterruptChain: true,
      });
      room.board.mainActionUsed = false;
      room.game.phase = "VISITOR_MAIN_ACTION";
      return;
    }
    if (room.story.visitorActionIntent) {
      room.story.visitorActionIntent.status = "declared";
    }
    room.game.phase = "VISITOR_ACTION_DECLARED";
  }

  #resumeDeferredInterruptAction(room: RoomRecord): void {
    if (
      !room.game ||
      !room.board ||
      !room.story ||
      room.game.phase !== "VISITOR_MAIN_ACTION" ||
      room.story.interruptChain.length === 0
    ) {
      return;
    }
    if (room.story.p06ForcedPeek?.status === "pending") {
      if (room.story.visitorActionIntent) {
        room.story.visitorActionIntent.status = "interrupted";
      }
      room.game.phase = "FORCED_PEEK";
      return;
    }
    clearVisitorActionState(room.story, {
      preserveInterruptChain: true,
    });
    room.board.mainActionUsed = false;
  }

  /**
   * P08 的额外避噪要求只跟随服务器记录的原接收者。
   * 计数在同一访客因 Made Noise 或 Fire Extinguisher 重试时保留，
   * 仅由杂音引擎在真正切换到下一名访客时清零。
   */
  #syncP08NoiseRequirement(room: RoomRecord): void {
    if (!room.game || !room.story || !room.powers) {
      return;
    }
    const currentVisitor =
      room.game.visitorOrder[room.game.currentVisitorIndex] ?? null;
    const binding = room.story.p08Binding;
    const active =
      binding?.status === "active" &&
      binding.recipientPlayerId === currentVisitor;
    setVisitorNoiseRequirement(
      room.game,
      active ? 2 : 1,
      true,
    );
    if (reconcileP08Binding(room.story, room.game.visitorOrder)) {
      Object.assign(room.powers, returnP08BindingToHand(room.powers));
    }
  }

  #reconcileWalkieCheckIns(room: RoomRecord): void {
    if (!room.game || !room.story) {
      return;
    }
    reconcileWalkieCheckIns(room.story, {
      aliveVisitorIds: room.game.visitorOrder,
      canRemainAvailable:
        room.game.phase !== "HAKO_TURN" &&
        room.game.phase !== "GAME_OVER",
    });
  }

  #performSetupAction(
    room: RoomRecord,
    playerId: string,
    action: GameActionPayload,
    signature: string,
  ): ActionResult {
    if (!room.game || !room.board || !room.story || !room.powers) {
      throw new RoomError("GAME_NOT_STARTED", "游戏尚未开始。");
    }
    const currentPhase = determineSetupPhase(room.story, room.powers);
    if (!currentPhase) {
      throw new RuleError(
        "SETUP_ALREADY_COMPLETED",
        "箱女已经完成开局秘密设置。",
      );
    }

    if (currentPhase === "VISITOR_ITEMS") {
      if (action.type !== "setup.visitorItem.choose") {
        throw new RuleError(
          "SETUP_ACTION_PENDING",
          "请先完成访客初始 Visitor Item card 发牌。",
        );
      }
      const nextStory = structuredClone(room.story);
      chooseVisitorItemCard({
        story: nextStory,
        playerId,
        cardId: action.cardId,
        actionId: action.actionId,
      });
      Object.assign(room.story, nextStory);
      room.revision += 1;
      room.processedActions[action.actionId] = signature;
      const player = this.#requirePlayer(room, playerId);
      const card = visitorItemCardSnapshot(action.cardId);
      this.#appendLog(
        room,
        `${player.displayName} 公开选择了 ${visitorItemCardDisplayName(card)}。`,
      );
      if (room.story.visitorItemSelection?.completed) {
        this.#appendLog(
          room,
          "所有访客已完成初始 Visitor Item card 选择，箱女开始秘密布置。",
        );
      }
      this.#touch(room);
      return {
        snapshot: this.#snapshotFor(room, playerId),
        duplicate: false,
      };
    }

    if (room.game.hakoOnnaId !== playerId) {
      throw new RuleError(
        "NOT_HAKO_ONNA",
        "只有箱女本人可以完成秘密布置。",
      );
    }

    const nextBoard = structuredClone(room.board);
    const nextStory = structuredClone(room.story);
    const nextPowers = structuredClone(room.powers);

    switch (action.type) {
      case "setup.safeCombination":
        requireSetupPhase(currentPhase, "SAFE_COMBINATION");
        chooseSafeCombination(nextStory, action.numbers);
        break;
      case "setup.weakness":
        requireSetupPhase(currentPhase, "WEAKNESS");
        if (this.#shuffleStoryTiles) {
          chooseWeakness(
            nextStory,
            nextBoard,
            action.weaknessTileId,
            this.#shuffleStoryTiles,
          );
        } else {
          chooseWeakness(
            nextStory,
            nextBoard,
            action.weaknessTileId,
          );
        }
        break;
      case "setup.bones":
        requireSetupPhase(currentPhase, "BONES");
        placeBones(nextStory, nextBoard, action.shadowId);
        break;
      case "setup.hakoStart.choose":
        requireSetupPhase(currentPhase, "HAKO_START");
        placeHakoStart(
          nextBoard,
          nextStory,
          action.roomId,
          action.shadowId,
          action.tileId,
        );
        break;
      case "setup.initialPower":
        requireSetupPhase(currentPhase, "INITIAL_POWER");
        Object.assign(
          nextPowers,
          this.#shufflePowers
            ? chooseInitialPower(
                nextPowers,
                action.cardId,
                this.#shufflePowers,
              )
            : chooseInitialPower(nextPowers, action.cardId),
        );
        break;
      default:
        throw new RuleError(
          "SETUP_ACTION_PENDING",
          "箱女尚未完成当前秘密设置步骤。",
        );
    }

    const nextPhase = determineSetupPhase(nextStory, nextPowers);
    Object.assign(room.board, nextBoard);
    Object.assign(room.story, nextStory);
    room.powers = nextPowers;
    room.status = nextPhase ? "setup" : "playing";
    room.revision += 1;
    room.processedActions[action.actionId] = signature;
    if (!nextPhase) {
      this.#appendLog(
        room,
        "箱女已完成秘密布置，游戏开始。",
      );
    }
    this.#touch(room);
    return {
      snapshot: this.#snapshotFor(room, playerId),
      duplicate: false,
    };
  }

  previewHakoStart(
    roomCode: string,
    playerId: string,
    roomId: string,
  ): HakoStartPreview {
    const room = this.#requireRoom(roomCode);
    this.#requirePlayer(room, playerId);
    if (
      room.status !== "setup" ||
      !room.game ||
      !room.board ||
      !room.story
    ) {
      throw new RuleError(
        "HAKO_START_NOT_PENDING",
        "当前没有等待处理的箱女起始位置设置。",
      );
    }
    if (room.game.hakoOnnaId !== playerId) {
      throw new RuleError(
        "NOT_HAKO_ONNA",
        "只有箱女本人可以查看起始房间的板块。",
      );
    }
    if (
      !room.powers ||
      determineSetupPhase(room.story, room.powers) !== "HAKO_START"
    ) {
      throw new RuleError(
        "INVALID_SETUP_SUBPHASE",
        "当前不是箱女起始位置设置步骤。",
      );
    }
    return createHakoStartPreview(room.board, room.story, roomId);
  }

  previewHakoMove(
    roomCode: string,
    playerId: string,
    roomId: string,
  ): HakoMovePreview {
    const room = this.#requireRoom(roomCode);
    return this.#commitRoomMutation(room, () => {
      this.#requirePlayer(room, playerId);
      const { game, board, story, powers } = this.#requireStoryGame(room);
      if (game.phase !== "HAKO_TURN") {
        throw new RuleError(
          "INVALID_PHASE",
          "只有箱女回合可以预览移动目标。",
        );
      }
      if (game.hakoOnnaId !== playerId) {
        throw new RuleError(
          "NOT_HAKO_ONNA",
          "只有箱女本人可以查看目标房间的 Shadow。",
        );
      }
      if (
        !powers.currentTurn ||
        powers.currentTurn.currentSubPhase !== "MOVE"
      ) {
        throw new RuleError(
          "INVALID_HAKO_SUB_PHASE",
          "只有 MOVE 子阶段可以预览移动目标。",
        );
      }
      const rules = hakoMoveRules(powers);
      if (
        story.hakoMoveFinished ||
        story.hakoMovesUsed >= rules.moveLimit
      ) {
        throw new RuleError(
          "HAKO_MOVE_ALREADY_USED",
          "本次箱女回合的移动次数已经用完。",
        );
      }
      const preview = createHakoMovePreview(
        board,
        story,
        roomId,
        this.#hakoLegalRoomIds(board, powers),
      );
      setHakoPreviewRoom(story, roomId);
      this.#touch(room);
      return preview;
    });
  }

  cancelHakoMovePreview(roomCode: string, playerId: string): null {
    const room = this.#requireRoom(roomCode);
    return this.#commitRoomMutation(room, () => {
      this.#requirePlayer(room, playerId);
      const { game, story, powers } = this.#requireStoryGame(room);
      if (game.phase !== "HAKO_TURN" || game.hakoOnnaId !== playerId) {
        throw new RuleError(
          "NOT_HAKO_ONNA",
          "只有箱女本人可以在箱女回合取消移动预览。",
        );
      }
      if (
        !powers.currentTurn ||
        powers.currentTurn.currentSubPhase !== "MOVE"
      ) {
        throw new RuleError(
          "INVALID_HAKO_SUB_PHASE",
          "只有 MOVE 子阶段可以取消移动预览。",
        );
      }
      clearHakoPreview(story);
      this.#touch(room);
      return null;
    });
  }

  previewP04Room(
    roomCode: string,
    playerId: string,
    roomId: string,
  ): P04RoomPreview {
    const room = this.#requireRoom(roomCode);
    return this.#commitRoomMutation(room, () => {
      this.#requirePlayer(room, playerId);
      const { game, board, story, powers } = this.#requireStoryGame(room);
      this.#requireHakoPowerActor(game, playerId);
      if (
        !powers.currentTurn ||
        powers.currentTurn.currentSubPhase !== "POWER_ACTIVATE" ||
        !powers.pendingP04
      ) {
        throw new RuleError(
          "P04_NOT_PENDING",
          "当前没有等待查看房间的 Moving Things 效果。",
        );
      }
      const preview = createP04RoomPreview(board, story, roomId);
      room.powers = setP04PreviewRoom(powers, roomId);
      this.#touch(room);
      return preview;
    });
  }

  cancelP04Preview(roomCode: string, playerId: string): null {
    const room = this.#requireRoom(roomCode);
    return this.#commitRoomMutation(room, () => {
      this.#requirePlayer(room, playerId);
      const { game, powers } = this.#requireStoryGame(room);
      this.#requireHakoPowerActor(game, playerId);
      if (
        !powers.currentTurn ||
        powers.currentTurn.currentSubPhase !== "POWER_ACTIVATE" ||
        powers.pendingP04?.stage !== "PENDING_P04_REARRANGE"
      ) {
        throw new RuleError(
          "P04_NOT_PENDING",
          "当前没有可取消的 Moving Things 房间预览。",
        );
      }
      room.powers = clearP04PreviewRoom(powers);
      this.#touch(room);
      return null;
    });
  }

  previewHakobitoMove(
    roomCode: string,
    playerId: string,
    roomId: string,
  ): HakobitoMovePreview {
    const room = this.#requireRoom(roomCode);
    return this.#commitRoomMutation(room, () => {
      this.#requirePlayer(room, playerId);
      const { game, board, story, powers } = this.#requireStoryGame(room);
      const record = story.hakobitoByPlayer[playerId];
      if (record?.status === "eliminated") {
        throw new RuleError(
          "HAKOBITO_ELIMINATED",
          "你的 Hakobito 已被危险物品移出游戏，本轮没有可用动作。",
        );
      }
      if (game.phase !== "HAKO_TURN") {
        throw new RuleError(
          "INVALID_PHASE",
          "Hakobito 只能在箱女回合预览移动目标。",
        );
      }
      if (this.#requirePlayer(room, playerId).role !== "hakobito") {
        throw new RuleError(
          "NOT_HAKOBITO",
          "只有对应死亡玩家本人可以查看 Hakobito 的预览。",
        );
      }
      if (!record) {
        throw new RuleError(
          "NOT_HAKOBITO",
          "该玩家没有可控制的 Hakobito。",
        );
      }
      if (
        !powers.currentTurn ||
        powers.currentTurn.currentSubPhase !== "MOVE"
      ) {
        throw new RuleError(
          "INVALID_HAKO_SUB_PHASE",
          "Hakobito 只能在 MOVE 子阶段预览移动目标。",
        );
      }
      if (record.moveUsed || record.ready) {
        throw new RuleError(
          "HAKOBITO_ACTION_COMPLETE",
          "本次箱女回合的 Hakobito 行动已经完成。",
        );
      }
      const preview = createHakobitoMovePreview(
        board,
        story,
        playerId,
        roomId,
      );
      setHakobitoPreviewRoom(story, playerId, roomId);
      this.#touch(room);
      return preview;
    });
  }

  cancelHakobitoMovePreview(roomCode: string, playerId: string): null {
    const room = this.#requireRoom(roomCode);
    return this.#commitRoomMutation(room, () => {
      this.#requirePlayer(room, playerId);
      const { game, story, powers } = this.#requireStoryGame(room);
      if (
        game.phase !== "HAKO_TURN" ||
        this.#requirePlayer(room, playerId).role !== "hakobito"
      ) {
        throw new RuleError(
          "NOT_HAKOBITO",
          "只有对应死亡玩家本人可以取消 Hakobito 预览。",
        );
      }
      if (
        !powers.currentTurn ||
        powers.currentTurn.currentSubPhase !== "MOVE"
      ) {
        throw new RuleError(
          "INVALID_HAKO_SUB_PHASE",
          "Hakobito 只能在 MOVE 子阶段取消预览。",
        );
      }
      clearHakobitoPreview(story, playerId);
      this.#touch(room);
      return null;
    });
  }

  getSnapshot(roomCode: string, playerId: string): RoomSnapshot {
    const room = this.#requireRoom(roomCode);
    return this.#commitRoomMutation(room, () => {
      this.#requirePlayer(room, playerId);
      return this.#snapshotFor(room, playerId);
    });
  }

  previewExpiredRooms(
    policy: RoomRetentionPolicy,
    now: number = this.#now(),
  ): RoomRetentionCandidate[] {
    return [...this.#rooms.values()]
      .flatMap((room) => {
        const candidate = classifyRoomForCleanup(room, policy, now);
        return candidate ? [candidate] : [];
      })
      .sort((left, right) =>
        left.lastActivityAt.localeCompare(right.lastActivityAt),
      );
  }

  hasOnlinePlayersForMaintenance(roomCode: string): boolean | null {
    const room = this.#rooms.get(roomCode);
    return room
      ? room.players.some(
          (player) => player.connected && player.socketId !== null,
        )
      : null;
  }

  cleanupRoomIfExpired(
    roomCode: string,
    policy: RoomRetentionPolicy,
    now: number = this.#now(),
  ): RoomRetentionCandidate | null {
    const room = this.#rooms.get(roomCode);
    if (!room) {
      return null;
    }

    // 删除前按最新内存状态再检查一次；同步临界区内不会插入重连动作。
    const candidate = classifyRoomForCleanup(room, policy, now);
    if (!candidate) {
      return null;
    }
    if (!this.#repository) {
      return null;
    }

    this.#repository.deleteRoom(room.code);
    this.#rooms.delete(room.code);
    return candidate;
  }

  describeRoom(roomCode: string): RoomDescription {
    const room = this.#requireRoom(roomCode);
    return {
      roomCode: room.code,
      status: room.status,
      playerCount: room.players.length,
    };
  }

  markDisconnected(socketId: string): string | null {
    for (const room of this.#rooms.values()) {
      const player = room.players.find(
        (candidate) => candidate.socketId === socketId,
      );
      if (!player) {
        continue;
      }
      return this.#commitRoomMutation(room, () => {
        player.connected = false;
        player.socketId = null;
        this.#appendLog(room, `${player.displayName} 暂时离线。`);
        this.#touch(room);
        return room.code;
      });
    }
    return null;
  }

  close(): void {
    this.#repository?.close();
    this.#rooms.clear();
  }

  getConnectedPlayers(roomCode: string): ConnectedPlayer[] {
    const room = this.#requireRoom(roomCode);
    return room.players.flatMap((player) =>
      player.connected && player.socketId
        ? [{ playerId: player.id, socketId: player.socketId }]
        : [],
    );
  }

  #openFireExtinguisherResponse(
    room: RoomRecord,
    resolvedByActionId: string,
  ): void {
    if (
      !room.game ||
      !room.story ||
      room.game.phase !== "FIRE_EXTINGUISHER_RESPONSE"
    ) {
      return;
    }
    const orderedVisitors = [
      ...room.game.visitorOrder.slice(room.game.currentVisitorIndex),
      ...room.game.visitorOrder.slice(0, room.game.currentVisitorIndex),
    ];
    const responderIds = orderedVisitors.filter((candidateId) => {
      const player = room.players.find(
        (candidate) => candidate.id === candidateId,
      );
      return (
        player?.role === "visitor" &&
        (room.story?.carried[candidateId] ?? []).includes(
          FIRE_EXTINGUISHER_TILE_ID,
        )
      );
    });
    const pending = openFireExtinguisherResponse(
      room.story,
      responderIds,
    );
    if (pending) {
      this.#appendLog(
        room,
        "访客发出了声音，等待 Fire Extinguisher 响应。",
      );
      return;
    }

    const phaseAfterInterrupt = this.#resolveP05AfterResponse(
      room,
      resolvedByActionId,
    );
    if (phaseAfterInterrupt === "GAME_OVER") {
      this.#appendLog(room, "所有访客均已死亡，箱女获胜。");
      return;
    }
    room.game = enterHakoTurnAfterFireExtinguisher(room.game);
    this.#beginHakoTurn(room);
    this.#appendLog(
      room,
      "没有可用的 Fire Extinguisher，箱女开始正常回合。",
    );
  }

  #resolveP05AfterResponse(
    room: RoomRecord,
    resolvedByActionId: string,
  ): NoiseGameState["phase"] {
    if (!room.game || !room.board || !room.story || !room.powers) {
      throw new RoomError("GAME_NOT_STARTED", "游戏尚未开始。");
    }
    const resolution = resolveP05PowerInterrupt({
      game: room.game,
      board: room.board,
      story: room.story,
      powers: room.powers,
      resolvedByActionId,
    });
    if (!resolution) {
      return room.game.phase;
    }

    Object.assign(room.board, resolution.board);
    Object.assign(room.story, resolution.story);
    Object.assign(room.powers, resolution.powers);
    room.game = resolution.game;
    room.board.mainActionUsed = false;
    resetPeekState(room.story);
    resetHakoMoveState(room.story);

    for (const victim of resolution.result.victims) {
      this.#requirePlayer(room, victim.playerId).role = "hakobito";
      const player = this.#requirePlayer(room, victim.playerId);
      const discardedItemNames = [
        ...victim.discardedTiles.map((tile) => tile.displayName),
        ...victim.discardedVisitorItemCards.map(
          (card) =>
            card.officialName ??
            `Visitor Item ${card.id}（内容待确认）`,
        ),
      ];
      if (discardedItemNames.length > 0) {
        this.#appendLog(
          room,
          `${player.displayName} 公开并移出全部物品：${discardedItemNames.join("、")}。`,
        );
      }
      this.#appendLog(
        room,
        `${player.displayName} 因 I'm Behind You 死亡，成为 Hakobito。`,
      );
    }
    for (const enemy of resolution.result.revealedEnemies) {
      this.#appendLog(
        room,
        `I'm Behind You 向访客揭示：${enemy.tile.displayName}（${enemy.roomName}），随后翻回背面。`,
      );
    }
    this.#appendLog(room, resolution.result.message);
    return room.game.phase;
  }

  #beginHakoTurn(room: RoomRecord): void {
    if (!room.story || !room.powers || !room.board) {
      throw new RoomError("GAME_NOT_STARTED", "游戏尚未开始。");
    }
    if (room.powers.currentTurn) {
      return;
    }
    const begun = beginHakoPowerTurn(room.powers);
    room.powers = begun.state;
    resetHakoMoveState(room.story);
    room.board.mainActionUsed = false;
    if (begun.removedBarrier) {
      this.#appendLog(
        room,
        `下一次箱女回合开始，${roomName(begun.removedBarrier.fromRoomId)} ↔ ${roomName(begun.removedBarrier.toRoomId)} 的 Door Barrier 已移除。`,
      );
    }
  }

  /**
   * 测试夹具按稳定访客顺序依次领取 V01–V06，并复用生产选择函数完成
   * 真实持有区、选卡审计和未使用池处理。
   */
  #completeVisitorItemSetupForTests(room: RoomRecord): void {
    if (!room.story) {
      throw new RoomError("GAME_NOT_STARTED", "游戏尚未开始。");
    }
    let guard = 0;
    while (!room.story.visitorItemSelection?.completed) {
      const selection = room.story.visitorItemSelection;
      if (!selection) {
        throw new RuleError(
          "VISITOR_ITEM_SELECTION_NOT_PENDING",
          "测试夹具缺少访客初始物品选择状态。",
        );
      }
      const playerId = selection.order[selection.currentIndex];
      if (!playerId) {
        throw new RuleError(
          "INVALID_VISITOR_ITEM_ORDER",
          "测试夹具无法确定当前访客。",
        );
      }
      const alreadyAssignedCardIds = new Set(
        selection.selectedAssignments.map(
          (assignment) => assignment.cardId,
        ),
      );
      const preferredCardId = (
        [
          "V01",
          "V03",
          "V05",
          "V06",
        ] as const
      )[selection.currentIndex];
      const ownedCardIds = room.story.visitorItemCards[playerId] ?? [];
      const cardId =
        preferredCardId &&
        (selection.remainingCardIds.includes(preferredCardId) ||
          ownedCardIds.includes(preferredCardId))
          ? preferredCardId
          : BASIC_VISITOR_ITEM_CARD_IDS.find(
              (candidate) =>
                (selection.remainingCardIds.includes(candidate) ||
                  ownedCardIds.includes(candidate)) &&
                !alreadyAssignedCardIds.has(candidate),
            );
      if (!cardId) {
        throw new RuleError(
          "INVALID_VISITOR_ITEM_ORDER",
          "测试夹具无法为当前访客分配基础 Visitor Item card。",
        );
      }
      chooseVisitorItemCard({
        story: room.story,
        playerId,
        cardId,
        actionId: `test-visitor-item-${String(selection.currentIndex + 1).padStart(2, "0")}`,
      });
      guard += 1;
      if (guard > BASIC_VISITOR_ITEM_CARD_IDS.length) {
        throw new RuleError(
          "INVALID_VISITOR_ITEM_SELECTION_STATE",
          "测试夹具的访客选择顺序无法完成。",
        );
      }
    }
  }

  #visitorItemSelectionOrder(visitorIds: string[]): string[] {
    const proposed = this.#selectVisitorItemOrder
      ? this.#selectVisitorItemOrder([...visitorIds])
      : this.#autoCompleteVisitorItemSetup
        ? [...visitorIds]
        : shuffledCopy(visitorIds);
    if (
      proposed.length !== visitorIds.length ||
      new Set(proposed).size !== proposed.length ||
      proposed.some((playerId) => !visitorIds.includes(playerId))
    ) {
      throw new RoomError(
        "INVALID_VISITOR_ITEM_ORDER",
        "访客初始物品选择顺序必须是全部存活访客的唯一排列。",
      );
    }
    return [...proposed];
  }

  /**
   * 仅供既有测试夹具使用。生产房间始终逐步等待箱女提交 actionId。
   */
  #completeSetupForTests(room: RoomRecord): void {
    if (!room.board || !room.story || !room.powers) {
      throw new RoomError("GAME_NOT_STARTED", "游戏尚未开始。");
    }
    if (room.story.safeCombination.length === 0) {
      chooseSafeCombination(room.story, [1, 2, 3]);
    }
    if (!room.story.weaknessTileId) {
      if (this.#shuffleStoryTiles) {
        chooseWeakness(
          room.story,
          room.board,
          "ST-WEAKNESS-01",
          this.#shuffleStoryTiles,
        );
      } else {
        chooseWeakness(
          room.story,
          room.board,
          "ST-WEAKNESS-01",
        );
      }
    }
    if (!room.story.bonesShadowId) {
      const candidates = bonesCandidateSlots(room.board, room.story);
      const target =
        candidates.find(
          (slot) => (room.story?.slots[slot.shadowId]?.length ?? 0) === 0,
        ) ?? candidates[0];
      if (!target) {
        throw new RoomError(
          "BONES_SELECTION_MISSING",
          "无法为测试夹具找到合法的 Bones 目标。",
        );
      }
      placeBones(room.story, room.board, target.shadowId);
    }
    if (!room.story.hakoShadowId) {
      for (const roomId of HAKO_START_ROOM_IDS) {
        for (const shadow of room.board.shadowSlots.filter(
          (slot) => slot.roomId === roomId,
        )) {
          const tileId = room.story.slots[shadow.shadowId]?.find(
            (candidate) => !candidate.startsWith("ST-EMPTY-"),
          );
          if (tileId) {
            placeHakoStart(
              room.board,
              room.story,
              roomId,
              shadow.shadowId,
              tileId,
            );
            break;
          }
        }
        if (room.story.hakoShadowId) {
          break;
        }
      }
    }
    if (!room.story.hakoShadowId) {
      throw new RoomError(
        "HAKO_START_SELECTION_MISSING",
        "无法为测试夹具找到合法的箱女起始板块。",
      );
    }
    if (room.powers.pendingInitialPower) {
      const cardId = room.powers.pendingInitialPower.find(
        (candidate) => candidate !== "P04",
      );
      if (!cardId) {
        throw new RoomError(
          "INITIAL_POWER_SELECTION_MISSING",
          "初始 Power 候选没有合法选择。",
        );
      }
      const selected = this.#shufflePowers
        ? chooseInitialPower(
            room.powers,
            cardId,
            this.#shufflePowers,
          )
        : chooseInitialPower(room.powers, cardId);
      room.powers = selected;
    }
  }

  #requireHakoPowerActor(
    game: NoiseGameState,
    playerId: string,
  ): void {
    if (game.phase !== "HAKO_TURN") {
      throw new RuleError(
        "INVALID_PHASE",
        "只有箱女回合可以操作 Power。",
      );
    }
    if (game.hakoOnnaId !== playerId) {
      throw new RuleError(
        "NOT_HAKO_ONNA",
        "只有箱女本人可以操作 Scream 和 Power。",
      );
    }
  }

  #hakoLegalRoomIds(
    board: BoardState,
    powers: PowerState,
  ): string[] {
    if (!board.hakoRoomId) {
      throw new RuleError(
        "HAKO_START_NOT_READY",
        "箱女的秘密起始位置尚未设置。",
      );
    }
    const rules = hakoMoveRules(powers);
    return rules.canMoveToAnyRoomOnFloor
      ? roomIdsForFloor(board, board.hakoRoomId)
      : connectedRoomIds(board, board.hakoRoomId);
  }

  #turnVisitorIntoHakobito(
    room: RoomRecord,
    playerId: string,
    deathShadowId: string,
  ): void {
    if (!room.game || !room.board || !room.story || !room.powers) {
      throw new RoomError("GAME_NOT_STARTED", "游戏尚未开始。");
    }
    const player = this.#requirePlayer(room, playerId);
    const death = this.#turnVisitorIntoHakobitoState(
      room.game,
      room.board,
      room.story,
      room.powers,
      playerId,
      deathShadowId,
    );
    room.game = death.game;
    const discarded = death.discarded;
    player.role = "hakobito";
    if (discarded.length > 0) {
      this.#appendLog(
        room,
        `${player.displayName} 公开并移出全部物品：${discarded
          .map((tile) => tile.displayName)
          .join("、")}。`,
      );
    }
    delete room.board.positions[playerId];
    room.board.mainActionUsed = false;
    this.#appendLog(
      room,
      `${player.displayName} 发现了箱女并死亡，成为 Hakobito。`,
    );
    if (room.game.phase === "GAME_OVER") {
      this.#appendLog(room, "所有访客均已死亡，箱女获胜。");
    }
  }

  /**
   * 在给定状态上完成同一套死亡转换。调用方可以传入副本，
   * 从而保证危险物品失败时不会留下半结算结果。
   */
  #turnVisitorIntoHakobitoState(
    game: NoiseGameState,
    board: BoardState,
    story: StoryState,
    powers: PowerState,
    playerId: string,
    deathShadowId: string,
  ): {
    game: NoiseGameState;
    discarded: StoryTileSnapshot[];
    discardedVisitorItemCards: VisitorItemCardSnapshot[];
  } {
    const discarded = discardCarriedTiles(story, playerId);
    const discardedVisitorItemCards = discardVisitorItemCards(
      story,
      playerId,
    );
    clearVisitorItemUseForPlayer(story, playerId);
    if (story.v10Inspection?.playerId === playerId) {
      story.v10Inspection = null;
    }
    story.pendingPeek = null;
    story.pendingSafe = null;
    story.pendingInfraredReward = null;
    story.pendingReplacement = null;
    createHakobitoFromDeath(board, story, playerId, deathShadowId);
    delete board.positions[playerId];
    board.mainActionUsed = false;
    const nextGame = eliminateVisitor(game, playerId);
    if (reconcileP08Binding(story, nextGame.visitorOrder)) {
      Object.assign(powers, returnP08BindingToHand(powers));
    }
    reconcileWalkieCheckIns(story, {
      aliveVisitorIds: nextGame.visitorOrder,
      canRemainAvailable:
        nextGame.phase !== "HAKO_TURN" &&
        nextGame.phase !== "GAME_OVER",
    });
    return {
      game: nextGame,
      discarded,
      discardedVisitorItemCards,
    };
  }

  #recordSameRoomEnemyReveal(args: {
    room: RoomRecord;
    story: StoryState;
    sourcePlayerId: string;
    sourceCardId: string | null;
    sourceItemId: string | null;
    shadowId: string;
    actionId: string;
  }): PublicEnemyRevealView {
    const player = this.#requirePlayer(args.room, args.sourcePlayerId);
    const slot = args.room.board?.shadowSlots.find(
      (candidate) => candidate.shadowId === args.shadowId,
    );
    if (!slot) {
      throw new RuleError(
        "HAKO_POSITION_MISSING",
        "箱女与使用者同房，但服务器缺少其公开 Shadow。",
      );
    }
    const shadowNumber =
      args.shadowId.split("-shadow-")[1] ?? args.shadowId;
    const label = slot.label ? `，${slot.label}` : "";
    const reveal: PublicEnemyRevealView = {
      kind: "same-room-item-death",
      sourcePlayerId: args.sourcePlayerId,
      sourcePlayerName: player.displayName,
      sourceCardId: args.sourceCardId,
      sourceItemId: args.sourceItemId,
      tile: storyTileSnapshot("ST-HAKO-01"),
      roomId: slot.roomId,
      roomName: roomName(slot.roomId),
      shadowId: args.shadowId,
      shadowLabel: slot.label,
      actionId: args.actionId,
      message:
        `${player.displayName} 与箱女同房，箱女公开 ST-HAKO-01：` +
        `${roomName(slot.roomId)}（${args.shadowId} / Shadow ${shadowNumber}${label}）。` +
        `${player.displayName} 随后死亡，Hako 板块翻回背面；本公开揭示保留。`,
    };
    args.story.tileFaceUp["ST-HAKO-01"] = false;
    args.story.faceUp[slot.shadowId] = (
      args.story.slots[slot.shadowId] ?? []
    ).some((tileId) => args.story.tileFaceUp[tileId] === true);
    args.story.lastPublicEnemyReveal = reveal;
    return reveal;
  }

  #createUniqueRoom(): RoomRecord {
    for (let attempt = 0; attempt < 32; attempt += 1) {
      const code = this.#roomCodeFactory().trim().toUpperCase();
      if (!/^[A-Z2-9]{6}$/.test(code)) {
        throw new RoomError(
          "INVALID_ROOM_CODE",
          "房间码生成器返回了无效房间码。",
        );
      }
      if (!this.#rooms.has(code) && !this.#repository?.hasRoom(code)) {
        const timestamp = this.#now();
        return {
          code,
          hostPlayerId: "",
          status: "lobby",
          revision: 0,
          visitorItemPoolMode: "house-unused-pool",
          players: [],
          game: null,
          board: null,
          story: null,
          powers: null,
          processedActions: {},
          eventLog: [],
          createdAt: timestamp,
          updatedAt: timestamp,
        };
      }
    }
    throw new RoomError("ROOM_CODE_EXHAUSTED", "暂时无法生成唯一房间码。");
  }

  #createAndPersistRoom<T>(
    work: (room: RoomRecord) => T,
  ): T {
    const room = this.#createUniqueRoom();
    this.#rooms.set(room.code, room);
    try {
      const result = work(room);
      this.#saveRoom(room);
      return result;
    } catch (error) {
      this.#rooms.delete(room.code);
      throw error;
    }
  }

  #commitRoomMutation<T>(
    room: RoomRecord,
    work: () => T,
  ): T {
    const before = this.#repository
      ? structuredClone(room)
      : null;
    try {
      const result = work();
      this.#saveRoom(room);
      return result;
    } catch (error) {
      if (before) {
        this.#rooms.set(room.code, before);
      }
      throw error;
    }
  }

  #saveRoom(room: RoomRecord): void {
    if (!this.#repository) {
      return;
    }
    try {
      this.#repository.saveRoom(room);
    } catch {
      // 不把底层数据库错误、SQL 或私密状态写入客户端响应或日志。
      throw new RoomError(
        "ROOM_PERSISTENCE_FAILED",
        "对局状态无法可靠保存，本次动作未提交。",
      );
    }
  }

  #assertRestoredRoom(room: RoomRecord): void {
    if (
      !/^[A-Z2-9]{6}$/.test(room.code) ||
      !Number.isInteger(room.revision) ||
      room.revision < 0 ||
      !Number.isFinite(room.createdAt) ||
      !Number.isFinite(room.updatedAt) ||
      (room.visitorItemPoolMode !== "standard" &&
        room.visitorItemPoolMode !== "house-unused-pool")
    ) {
      throw new RoomError(
        "INVALID_PERSISTED_ROOM",
        "持久化房间元数据无效，已停止恢复。",
      );
    }
    const playerIds = new Set(room.players.map((player) => player.id));
    if (
      room.players.length === 0 ||
      playerIds.size !== room.players.length ||
      !playerIds.has(room.hostPlayerId)
    ) {
      throw new RoomError(
        "INVALID_PERSISTED_ROOM",
        "持久化房间席位无效，已停止恢复。",
      );
    }
    if (
      room.players.some(
        (player) =>
          typeof player.reconnectToken !== "string" ||
          player.reconnectToken.length < 32,
      )
    ) {
      throw new RoomError(
        "INVALID_PERSISTED_ROOM",
        "持久化重连凭据无效，已停止恢复。",
      );
    }
    if (
      room.status === "lobby" &&
      (room.game || room.board || room.story || room.powers)
    ) {
      throw new RoomError(
        "INVALID_PERSISTED_ROOM",
        "大厅房间包含不一致的对局状态，已停止恢复。",
      );
    }
    if (
      room.status !== "lobby" &&
      (!room.game || !room.board || !room.story || !room.powers)
    ) {
      throw new RoomError(
        "INVALID_PERSISTED_ROOM",
        "对局房间缺少权威状态，已停止恢复。",
      );
    }
    if (room.status !== "lobby" && room.game && room.story) {
      if (
        (room.game.phase === "GAME_OVER" &&
          room.game.endReason === null) ||
        (room.game.phase !== "GAME_OVER" &&
          room.game.endReason !== null)
      ) {
        throw new RoomError(
          "INVALID_PERSISTED_ROOM",
          "持久化终局原因与游戏阶段不一致，已停止恢复。",
        );
      }
      const request = room.story.visitorSurrender;
      if (
        request &&
        (room.game.phase === "GAME_OVER" ||
          request.requiredPlayerIds.length !==
            room.game.visitorOrder.length ||
          request.requiredPlayerIds.some(
            (playerId) =>
              !room.game?.visitorOrder.includes(playerId),
          ))
      ) {
        throw new RoomError(
          "INVALID_PERSISTED_ROOM",
          "持久化放弃请求与存活访客集合不一致，已停止恢复。",
        );
      }
      const p08 = room.story.p08Binding;
      if (
        p08 &&
        (!room.game.visitorOrder.includes(p08.recipientPlayerId) ||
          p08.status !== "active" ||
          p08.cardLocation !== "recipient" ||
          !["held", "stolen"].includes(p08.maryLinkStatus))
      ) {
        throw new RoomError(
          "INVALID_PERSISTED_ROOM",
          "持久化 P08 绑定与存活访客集合不一致，已停止恢复。",
        );
      }
      const p10 = room.powers?.p10State;
      if (
        !p10 ||
        (p10.status === "complete" &&
          (p10.usedThisGame !== true ||
            typeof p10.completedByPlayerId !== "string" ||
            typeof p10.completedAtActivation !== "boolean"))
      ) {
        throw new RoomError(
          "INVALID_PERSISTED_ROOM",
          "持久化 The Phone Rings 完成状态不完整，已停止恢复。",
        );
      }
    }
  }

  #createPlayer(displayName: string, socketId: string): PlayerRecord {
    return {
      id: randomUUID(),
      displayName,
      reconnectToken: randomBytes(32).toString("base64url"),
      role: "unassigned",
      connected: true,
      socketId,
      joinedAt: this.#now(),
    };
  }

  #requireRoom(roomCode: string): RoomRecord {
    const normalized = roomCode.trim().toUpperCase();
    const room = this.#rooms.get(normalized);
    if (!room) {
      throw new RoomError("ROOM_NOT_FOUND", "没有找到这个房间。");
    }
    return room;
  }

  #requirePlayer(room: RoomRecord, playerId: string): PlayerRecord {
    const player = room.players.find(
      (candidate) => candidate.id === playerId,
    );
    if (!player) {
      throw new RoomError("PLAYER_NOT_FOUND", "玩家不在该房间中。");
    }
    return player;
  }

  #requireStoryGame(room: RoomRecord): {
    game: NoiseGameState;
    board: BoardState;
    story: StoryState;
    powers: PowerState;
  } {
    if (
      room.status !== "playing" ||
      !room.game ||
      !room.board ||
      !room.story ||
      !room.powers
    ) {
      throw new RoomError("GAME_NOT_STARTED", "游戏尚未开始。");
    }
    return {
      game: room.game,
      board: room.board,
      story: room.story,
      powers: room.powers,
    };
  }

  #snapshotFor(room: RoomRecord, viewerId: string): RoomSnapshot {
    const viewer = this.#requirePlayer(room, viewerId);
    this.#syncP08NoiseRequirement(room);
    this.#reconcileWalkieCheckIns(room);
    this.#reconcileFreeActionOffers(room);
    const isSetup = room.status === "setup";
    const setupPhase =
      isSetup && room.story && room.powers
        ? determineSetupPhase(room.story, room.powers)
        : null;
    const game =
      !isSetup && room.game ? publicNoiseView(room.game) : null;
    const viewerHakobitoRecord = room.story?.hakobitoByPlayer[viewerId];
    const viewerHakobitoState =
      room.board &&
      room.story &&
      viewerHakobitoRecord &&
      (room.game?.phase === "HAKO_TURN" ||
        viewerHakobitoRecord.status === "eliminated")
        ? hakobitoTurnView(
            room.board,
            room.story,
            viewerId,
            room.powers?.currentTurn?.currentSubPhase === "MOVE",
          )
        : null;
    const fireResponderId =
      room.story && room.game?.phase === "FIRE_EXTINGUISHER_RESPONSE"
        ? currentFireExtinguisherResponder(room.story)
        : null;
    const currentVisitorItemChooserId =
      isSetup &&
      setupPhase === "VISITOR_ITEMS" &&
      room.story?.visitorItemSelection
        ? (room.story.visitorItemSelection.order[
            room.story.visitorItemSelection.currentIndex
          ] ?? null)
        : null;
    const canAct = isSetup
      ? setupPhase === "VISITOR_ITEMS"
        ? viewer.connected &&
          currentVisitorItemChooserId === viewerId
        : viewer.role === "hako-onna" && setupPhase !== null
      : game?.phase !== "GAME_OVER" &&
        (game?.actorId === viewerId ||
          fireResponderId === viewerId ||
          (viewerHakobitoState?.allowedActions.length ?? 0) > 0);
    let board: PublicBoardView | null = null;
    let pendingPeek: PeekResultView | null = null;
    let pendingReplacement: RoomSnapshot["pendingReplacement"] = null;
    let pendingReplacementStatus: RoomSnapshot["pendingReplacementStatus"] =
      null;
    let lastPeek: PeekResultView | null = null;
    let yourTiles: StoryTileSnapshot[] = [];
    let yourItems: StoryTileSnapshot[] = [];
    let safeAttempt: SafeAttemptView | null = null;
    let dangerousTargets: RoomSnapshot["dangerousItemTargets"] = [];
    let lastDangerousResult: DangerousItemUseResultView | null = null;
    let fireExtinguisherResponse: FireExtinguisherResponseView | null =
      null;
    let lastFireExtinguisherResult: FireExtinguisherResultView | null =
      room.story?.fireExtinguisherResult ?? null;
    const lastPowerInterruptResult: PowerInterruptResultView | null =
      room.story?.powerInterrupt?.status === "resolved"
        ? room.story.powerInterrupt.result
        : null;
    const lastPublicEnemyReveal: PublicEnemyRevealView | null =
      room.story?.lastPublicEnemyReveal
        ? structuredClone(room.story.lastPublicEnemyReveal)
        : null;
    let visitorAction: VisitorActionDeclarationView | null = null;
    let visitorItemAction: VisitorItemActionAvailabilityView | null = null;
    let visitorItemQuestion: VisitorItemQuestionView | null = null;
    let lastVisitorItemUse: VisitorItemUseResultView | null = null;
    let storyItemAction: StoryItemActionAvailabilityView | null = null;
    let lastStoryItemUse: StoryItemUseResultView | null = null;
    let v10Inspection: V10InspectionView | null = null;
    let lastV10Result: V10PublicResultView | null = null;
    let suitcaseState: RoomSnapshot["suitcaseState"] = null;
    let walkieCheckIn: RoomSnapshot["walkieCheckIn"] = null;
    let forcedPeek: P06ForcedPeekView | null = null;
    let yourVisitorItemCards: RoomSnapshot["yourVisitorItemCards"] = [];
    let infraredGoggles: InfraredGogglesStateView | null = null;
    let pendingInfraredReward: PendingInfraredRewardView | null = null;
    let interruptVisitorItems: RoomSnapshot["interruptVisitorItems"] = [];
    let hakoStolenItem: RoomSnapshot["hakoStolenItem"] = null;
    let lastP07Interrupt: RoomSnapshot["lastP07Interrupt"] = null;
    let p08Binding: P08BindingView | null = null;
    let lastP08Interrupt: P08InterruptResultView | null = null;
    let interruptChain: RoomSnapshot["interruptChain"] = [];
    let knownTiles: RoomSnapshot["knownTiles"] = [];
    let tileOffers: RoomSnapshot["tileOffers"] = [];
    let lastFreeAction: RoomSnapshot["lastFreeAction"] = null;
    let freeAction: FreeActionAvailabilityView | null = null;
    let hakoState: HakoTurnView | null = null;
    let hakoPrivateInfo: RoomSnapshot["hakoPrivateInfo"] = null;
    let hakobitoState: HakobitoTurnView | null = null;
    let powerTable = !isSetup && room.powers
      ? publicPowerTableView(room.powers)
      : null;
    let lastScream = !isSetup && room.powers
      ? publicScreamView(room.powers)
      : null;
    const p10State =
      !isSetup && room.powers ? p10StateView(room.powers) : null;
    const surrender = visitorSurrenderView(room, viewerId);
    let setup: SetupView | null = null;
    // 同一份房间状态按查看者重新裁剪，隐藏内容和动作权限不共享。
    if (room.board && room.game && room.story) {
      const pending = room.story.pendingPeek !== null;
      const pendingSafe = room.story.pendingSafe !== null;
      const replacementPending =
        room.story.pendingReplacement !== null;
      const intent = room.story.visitorActionIntent;
      const forced = room.story.p06ForcedPeek;
      const p10Active =
        room.powers?.p10State.status === "active";
      const moves =
        !isSetup &&
        canAct &&
        room.game.phase === "VISITOR_MAIN_ACTION" &&
        !intent &&
        !pending &&
        !pendingSafe &&
        !replacementPending &&
        !room.board.mainActionUsed
          ? p10Active
            ? movesTowardRoom(
                room.board,
                room.board.positions[viewerId] ?? "",
                "living-room",
                room.powers ? blockedVisitorLinkIds(room.powers) : [],
              )
            : availableMoves(
                room.board,
                viewerId,
                room.powers ? blockedVisitorLinkIds(room.powers) : [],
              )
          : [];
      const canPeek =
        !isSetup &&
        canAct &&
        !pending &&
        !pendingSafe &&
        !replacementPending &&
        !room.board.mainActionUsed &&
        ((room.game.phase === "VISITOR_MAIN_ACTION" &&
          !intent &&
          !p10Active) ||
          (room.game.phase === "FORCED_PEEK" &&
            forced?.status === "pending"));
      if (game && canAct && room.game.phase === "P06_INTERRUPT_WINDOW") {
        if (viewer.role === "hako-onna") {
          game.allowedActions = [
            ...(this.#canUseP06Interrupt(room)
              ? ["power.p06.interrupt"]
              : []),
            ...(this.#canUseP07Interrupt(room, "visitor-item")
              ? ["power.p07.stealVisitorItem"]
              : []),
            ...(this.#canUseP07Interrupt(room, "random-tile")
              ? ["power.p07.stealRandomTile"]
              : []),
            ...(this.#canUseP08Interrupt(room)
              ? ["power.p08.interrupt"]
              : []),
            ...(this.#canUseP10Interrupt(room)
              ? ["power.p10.interrupt"]
              : []),
            "power.p06.decline",
          ];
        } else {
          game.allowedActions = [];
        }
      } else if (
        game &&
        canAct &&
        room.game.phase === "VISITOR_ACTION_DECLARED"
      ) {
        if (pending) {
          game.allowedActions = ["shadow.take", "shadow.leave"];
        } else if (pendingSafe) {
          game.allowedActions = ["safe.attempt", "turn.endVisitor"];
        } else if (intent?.status === "declared") {
          game.allowedActions = ["visitor.action.resolve"];
        } else if (room.board.mainActionUsed) {
          game.allowedActions = ["turn.endVisitor"];
        } else {
          game.allowedActions = [];
        }
      } else if (
        game &&
        canAct &&
        room.game.phase === "VISITOR_ITEM_ANSWER"
      ) {
        game.allowedActions =
          viewer.role === "hako-onna"
            ? ["visitor.item.answer"]
            : [];
      } else if (
        game &&
        canAct &&
        room.game.phase === "FORCED_PEEK"
      ) {
        if (pending) {
          game.allowedActions = ["shadow.take", "shadow.leave"];
        } else if (pendingSafe) {
          game.allowedActions = ["safe.attempt", "turn.endVisitor"];
        } else if (forced?.status === "pending") {
          game.allowedActions = ["power.p06.peek"];
        } else if (!room.board.mainActionUsed) {
          game.allowedActions = ["power.p06.peek"];
        } else {
          game.allowedActions = ["turn.endVisitor"];
        }
      } else if (game && canAct && room.game.phase === "VISITOR_MAIN_ACTION") {
        if (this.#allowLegacyUnannouncedVisitorActions) {
          if (pending) {
            game.allowedActions = ["shadow.take", "shadow.leave"];
          } else if (pendingSafe) {
            game.allowedActions = ["safe.attempt", "turn.endVisitor"];
          } else if (!room.board.mainActionUsed) {
            game.allowedActions = [
              ...(moves.length > 0 ? ["visitor.move"] : []),
              ...(shadowSlotsForRoom(
                room.board,
                room.board.positions[viewerId] ?? "",
              ).some(
                (slot) =>
                  (room.story?.slots[slot.shadowId]?.length ?? 0) > 0,
              )
                ? ["shadow.peek"]
                : []),
            ];
          } else {
            game.allowedActions = ["turn.endVisitor"];
          }
        } else {
          const canDeclareItemAction =
            (this.#visitorItemActionAvailability(room, viewerId)?.cards.some(
              (card) => card.canUse,
            ) ??
              false) ||
            (this.#storyItemActionAvailability(room, viewerId)?.canUse ??
              false) ||
            dangerousItemTargets(
              room.board,
              room.story,
              viewerId,
            ).length > 0;
          game.allowedActions =
            moves.length > 0 || canDeclareItemAction
              ? ["visitor.action.declare"]
              : ["turn.endVisitor"];
        }
      } else if (
        game &&
        canAct &&
        room.game.phase === "HAKO_TURN" &&
        room.game.hakoOnnaId === viewerId
      ) {
        const powers = room.powers!;
        const rules = hakoMoveRules(powers);
        const base = hakoTurnView(room.board, room.story, {
          legalRoomIds: this.#hakoLegalRoomIds(room.board, powers),
          moveLimit: rules.moveLimit,
        });
        const power = hakoPowerTurnView(
          powers,
          room.board,
          room.story.diaryTiles,
          base.allHakobitoReady,
        );
        const contextActions: string[] = [];
        if (power.pendingP04) {
          contextActions.push("power.p04.preview");
          if (power.pendingP04.stage === "PENDING_P04_REARRANGE") {
            contextActions.push("power.p04.resolve");
          }
        } else {
          switch (power.currentSubPhase) {
            case "SCREAM":
              contextActions.push("hako.scream", "hako.advanceSubPhase");
              break;
            case "POWER_SET":
              contextActions.push(
                "power.set",
                "power.takeBack",
                "hako.advanceSubPhase",
              );
              break;
            case "POWER_ACTIVATE":
              contextActions.push("power.activate", "hako.advanceSubPhase");
              break;
            case "MOVE":
              if (!base.hakoMoveFinished) {
                if (base.canMove) {
                  contextActions.push("hako.move.preview", "hako.move");
                }
                contextActions.push("hako.advanceSubPhase");
              }
              break;
            case "HAKO_TURN_END":
              if (base.allHakobitoReady) {
                contextActions.push("turn.endHakoOnna");
              }
              break;
          }
        }
        hakoState = {
          ...base,
          power,
          p04Preview:
            powers.pendingP04?.stage === "PENDING_P04_REARRANGE" &&
            powers.pendingP04.roomId
              ? createP04RoomPreview(
                  room.board,
                  room.story,
                  powers.pendingP04.roomId,
                )
              : null,
          allowedActions: contextActions,
        };
        game.allowedActions = [...hakoState.allowedActions];
      } else if (
        game &&
        canAct &&
        room.game.phase === "HAKO_TURN" &&
        viewerHakobitoState
      ) {
        hakobitoState = viewerHakobitoState;
        game.allowedActions = [...hakobitoState.allowedActions];
      }
      if (
        viewer.role === "hakobito" &&
        (room.game.phase === "HAKO_TURN" ||
          viewerHakobitoState?.status === "eliminated")
      ) {
        hakobitoState = viewerHakobitoState;
      }
      if (
        viewer.role === "hako-onna" &&
        room.board.hakoRoomId !== null &&
        room.story.hakoShadowId !== null &&
        room.powers &&
        room.story.weaknessTileId !== null
      ) {
        hakoPrivateInfo = hakoPrivateInfoView(
          room.board,
          room.story,
          room.powers,
        );
      }
      board = {
        tiles: publicBoardTiles(room.board.tiles),
        rooms: publicBoardRooms(),
        links: boardLinks(room.board),
        occupants: Object.entries(room.board.positions).flatMap(
          ([playerId, roomId]) => {
            const player = room.players.find(
              (candidate) => candidate.id === playerId,
            );
            return player?.role === "visitor"
              ? [
                  {
                    playerId,
                    displayName: player.displayName,
                    roomId,
                  },
                ]
              : [];
          },
        ),
        availableMoves: moves,
        shadows: publicShadows(
          room.board,
          room.story,
          viewerId,
          canPeek,
        ),
        currentRoomId: room.board.positions[viewerId] ?? null,
        mainActionUsed: room.board.mainActionUsed,
      };
      pendingPeek = pendingPeekView(room.story, viewerId);
      pendingReplacement = pendingReplacementView(
        room.story,
        viewerId,
        (id) =>
          room.players.find((player) => player.id === id)?.displayName ??
          id,
        (id) =>
          room.players.find((player) => player.id === id)?.connected ??
          false,
      );
      pendingReplacementStatus = pendingReplacementStatusView(
        room.story,
        (id) =>
          room.players.find((player) => player.id === id)?.displayName ??
          id,
        (id) =>
          room.players.find((player) => player.id === id)?.connected ??
          false,
      );
      visitorAction = visitorActionView(room.board, room.story);
      visitorItemAction = this.#visitorItemActionAvailability(
        room,
        viewerId,
      );
      storyItemAction = this.#storyItemActionAvailability(
        room,
        viewerId,
      );
      lastVisitorItemUse = lastVisitorItemUseView(
        room.story,
        viewerId,
      );
      const storyItemUse = room.story.lastStoryItemUse;
      if (storyItemUse) {
        lastStoryItemUse = {
          kind: "STORY_ITEM_USE",
          itemId: storyItemUse.itemId,
          itemName: storyItemUse.itemName,
          playerId: storyItemUse.playerId,
          slot: storyItemUse.slot,
          outcome: storyItemUse.outcome,
          actionId: storyItemUse.actionId,
          turnId: storyItemUse.turnId,
          removedPower:
            viewer.role === "hako-onna" &&
            storyItemUse.removedPowerId
              ? powerCardSnapshot(
                  storyItemUse.removedPowerId,
                  room.story.diaryTiles,
                )
              : null,
          message: storyItemUse.message,
        };
      }
      v10Inspection = v10InspectionView(
        room.story,
        viewerId,
        room.game.hakoOnnaId,
      );
      lastV10Result = lastV10PublicResult(room.story, viewerId);
      suitcaseState = suitcaseStateView(
        room.story,
        Object.fromEntries(
          room.players.map((player) => [
            player.id,
            player.displayName,
          ]),
        ),
      );
      walkieCheckIn = walkieCheckInViewForPlayer(
        room.story,
        viewerId,
        Object.fromEntries(
          room.players.map((player) => [
            player.id,
            player.displayName,
          ]),
        ),
        this.#walkieCheckInWindow(room, viewerId),
      );
      if (
        viewer.role === "hako-onna" &&
        room.story.pendingVisitorItemUse?.status ===
          "awaiting_hako_answer"
      ) {
        visitorItemQuestion = visitorItemQuestionView({
          story: room.story,
          viewerId,
          hakoPlayerId: room.game.hakoOnnaId,
          trueAnswer: this.#visitorItemTrueAnswer(
            room.board,
            room.story,
          ),
          p09Active: room.powers ? isP09Set(room.powers) : false,
        });
      }
      forcedPeek = forcedPeekView(room.story);
      yourVisitorItemCards = visitorItemCards(room.story, viewerId);
      infraredGoggles = infraredGogglesView(
        room.story,
        room.game.hakoOnnaId,
        viewerId,
        Object.fromEntries(
          room.players.map((player) => [
            player.id,
            player.displayName,
          ]),
        ),
      );
      pendingInfraredReward = pendingInfraredRewardView(
        room.story,
        viewerId,
      );
      if (
        viewer.role === "hako-onna" &&
        room.game.phase === "P06_INTERRUPT_WINDOW" &&
        intent?.status === "interrupt-window"
      ) {
        interruptVisitorItems = visitorItemCards(
          room.story,
          intent.playerId,
        );
      }
      hakoStolenItem =
        viewer.role === "hako-onna"
          ? hakoStolenItemView(room.story)
          : null;
      lastP07Interrupt = p07InterruptResultView(
        room.story,
        viewerId,
        room.game.hakoOnnaId,
      );
      p08Binding = p08BindingView(
        room.story,
        room.game.visitorOrder[room.game.currentVisitorIndex] ?? null,
        room.game.noiseSuccessesCompleted,
      );
      lastP08Interrupt = room.story.lastP08Interrupt?.result ?? null;
      interruptChain = powerInterruptChainView(room.story);
      knownTiles = knownTileViews(room.story, viewerId);
      tileOffers = this.#freeActionOffersForViewer(
        room,
        viewerId,
      );
      lastFreeAction = room.story.lastFreeAction;
      freeAction = this.#freeActionAvailability(room, viewerId);
      lastPeek = lastPeekView(room.story, viewerId);
      yourTiles = carriedTiles(room.story, viewerId);
      yourItems = carriedItems(room.story, viewerId);
      safeAttempt = safeAttemptView(room.story, viewerId);
      lastDangerousResult = lastDangerousItemUse(room.story, viewerId);
      if (
        canAct &&
        room.game.phase === "VISITOR_MAIN_ACTION" &&
        !pending &&
        !pendingSafe &&
        !intent &&
        !p10Active &&
        !room.board.mainActionUsed
      ) {
        dangerousTargets = dangerousItemTargets(
          room.board,
          room.story,
          viewerId,
        );
      }
      if (room.story.pendingInfraredReward && game) {
        game.allowedActions =
          room.story.pendingInfraredReward.playerId === viewerId
            ? [
                "visitor.item.takeUnused",
                "visitor.item.declineUnused",
              ]
            : [];
      }
      if (room.story.pendingReplacement && game) {
        game.allowedActions =
          room.story.pendingReplacement.playerId === viewerId
            ? ["peek.replacement.choose"]
            : [];
        freeAction = null;
        visitorItemAction = null;
        storyItemAction = null;
        dangerousTargets = [];
      }
    }
    if (isSetup && room.board) {
      // 设置期间访客保持闭眼；只公开房间、标记和 Shadow 位置名称。
      board = publicSetupBoard(room.board);
    }
    if (game && !canAct) {
      game.allowedActions = [];
    }
    if (room.game?.phase === "FIRE_EXTINGUISHER_RESPONSE") {
      const canRespond = fireResponderId === viewerId;
      fireExtinguisherResponse = {
        status: "waiting",
        canRespond,
        availableActions: canRespond
          ? [
              "fireExtinguisher.use",
              "fireExtinguisher.decline",
            ]
          : [],
      };
    }
    if (isSetup && setupPhase && room.story) {
      setup =
        setupPhase === "VISITOR_ITEMS"
          ? visitorItemSetupView(room.story, room.players, viewerId)
          : viewer.role === "hako-onna" && room.board && room.powers
            ? hakoSetupView(
                setupPhase,
                room.board,
                room.story,
                room.powers,
              )
            : {
                status: "waiting",
                message: "箱女正在秘密布置。",
              };
    }

    return {
      roomCode: room.code,
      status: room.status,
      revision: room.revision,
      visitorItemPoolMode: room.visitorItemPoolMode,
      players: room.players.map((player) => ({
        playerId: player.id,
        displayName: player.displayName,
        role: player.role,
        connected: player.connected,
        isHost: player.id === room.hostPlayerId,
      })),
      you: {
        playerId: viewer.id,
        displayName: viewer.displayName,
        role: viewer.role,
        isHost: viewer.id === room.hostPlayerId,
        canAct,
      },
      canStart:
        room.status === "lobby" &&
        viewer.id === room.hostPlayerId &&
        room.players.length >= 3 &&
        room.players.length <= 5 &&
        room.players.every((player) => player.connected),
      game,
      board,
      setup,
      hakoStartSetup:
        isSetup &&
        setupPhase === "HAKO_START" &&
        viewer.role === "hako-onna"
        ? {
            phase: "SETUP_HAKO_START",
            candidateRoomIds: [...HAKO_START_ROOM_IDS],
            canChoose: true,
          }
        : null,
      pendingPeek,
      pendingReplacement,
      pendingReplacementStatus,
      lastPeek,
      yourTiles,
      yourItems,
      safeAttempt,
      dangerousItemTargets: dangerousTargets,
      lastDangerousItemUse: lastDangerousResult,
      fireExtinguisherResponse,
      lastFireExtinguisherResult,
      lastPowerInterruptResult,
      visitorAction,
      visitorItemAction,
      visitorItemQuestion,
      lastVisitorItemUse,
      storyItemAction,
      lastStoryItemUse,
      v10Inspection,
      lastV10Result,
      suitcaseState,
      walkieCheckIn,
      forcedPeek,
      yourVisitorItemCards,
      visitorItemTable: visitorItemTableView(room, viewerId),
      infraredGoggles,
      lastPublicEnemyReveal,
      pendingInfraredReward,
      interruptVisitorItems,
      hakoStolenItem,
      lastP07Interrupt,
      p08Binding,
      lastP08Interrupt,
      p10State,
      visitorSurrender: surrender.view,
      canStartSurrender:
        surrender.canStart && !room.story?.pendingReplacement,
      canApproveSurrender:
        surrender.canApprove && !room.story?.pendingReplacement,
      canWithdrawSurrender:
        surrender.canWithdraw && !room.story?.pendingReplacement,
      canCancelSurrender:
        surrender.canCancel && !room.story?.pendingReplacement,
      interruptChain,
      knownTiles,
      tileOffers,
      lastFreeAction,
      freeAction,
      hakoOnnaState: hakoState,
      hakoPrivateInfo,
      hakobitoState,
      powerTable,
      lastScream,
      log: [...room.eventLog],
    };
  }

  #appendGameEvents(
    room: RoomRecord,
    actorId: string,
    events: GameEvent[],
  ): void {
    const actor = this.#requirePlayer(room, actorId);
    for (const event of events) {
      switch (event.type) {
        case "noise.card.revealed":
          this.#appendLog(
            room,
            `${actor.displayName} 翻开了第 ${Number(event.position) + 1} 张杂音卡，公开数值为 ${String(event.value)}。`,
          );
          break;
        case "noise.card.taken":
          this.#appendLog(
            room,
            `${actor.displayName} 取走了一张面朝下的杂音卡并跳过回合。`,
          );
          break;
        case "noise.made":
          this.#appendLog(room, "公开总和达到 11：访客发出了声音。");
          break;
        case "fire-extinguisher.response-waiting":
          break;
        case "noise.time-overdue-pending":
          this.#appendLog(
            room,
            "只剩最后一张面朝下的杂音卡，Time Overdue 已待处理。",
          );
          break;
        case "noise.time-overdue":
          this.#appendLog(room, "Time Overdue 已触发，箱女开始行动。");
          break;
        case "noise.reset":
          this.#appendLog(room, "箱女回合结束，六张杂音卡重新洗混。");
          break;
        case "turn.started": {
          const next = room.players.find(
            (player) => player.id === event.actorId,
          );
          if (next) {
            this.#appendLog(
              room,
              `轮到 ${next.displayName}（${String(event.phase)}）。`,
            );
          }
          break;
        }
        default:
          break;
      }
    }
  }

  #appendLog(room: RoomRecord, message: string): void {
    room.eventLog.push(message);
    if (room.eventLog.length > 80) {
      room.eventLog.splice(0, room.eventLog.length - 80);
    }
  }

  #touch(room: RoomRecord): void {
    room.updatedAt = this.#now();
  }
}

function visitorWinReasonFromPeek(result: PeekResultView): GameEndReason {
  if (result.visitorsWinRoute === "secret-exit") {
    return "visitors-escaped";
  }
  if (result.visitorsWinRoute === "bones") {
    return "hako-onna-given-rest";
  }
  throw new RuleError(
    "VISITOR_WIN_REASON_MISSING",
    "访客胜利结果缺少可识别的 Secret Exit 或 Bones 条件。",
  );
}

function visitorSurrenderView(
  room: RoomRecord,
  viewerId: string,
): {
  view: VisitorSurrenderView | null;
  canStart: boolean;
  canApprove: boolean;
  canWithdraw: boolean;
  canCancel: boolean;
} {
  const game = room.game;
  const story = room.story;
  const viewer = room.players.find((player) => player.id === viewerId);
  const aliveVisitor =
    Boolean(viewer) &&
    viewer?.role === "visitor" &&
    Boolean(game?.visitorOrder.includes(viewerId));
  const request = story?.visitorSurrender ?? null;
  const canStart =
    Boolean(game) &&
    game?.phase !== "GAME_OVER" &&
    aliveVisitor &&
    !request &&
    (game?.visitorOrder.length ?? 0) >= 2;
  if (!request) {
    return {
      view: null,
      canStart,
      canApprove: false,
      canWithdraw: false,
      canCancel: false,
    };
  }

  const requiredPlayers = request.requiredPlayerIds.map((playerId) => {
    const player = room.players.find(
      (candidate) => candidate.id === playerId,
    );
    return {
      playerId,
      displayName: player?.displayName ?? "未知访客",
      approved: request.approvedPlayerIds.includes(playerId),
      connected: player?.connected ?? false,
      initiatedBy: playerId === request.initiatedByPlayerId,
    };
  });
  const awaitingPlayerIds = requiredPlayers
    .filter((player) => !player.approved)
    .map((player) => player.playerId);
  const disconnectedAwaiting = requiredPlayers.filter(
    (player) => !player.approved && !player.connected,
  );
  const initiator = room.players.find(
    (player) => player.id === request.initiatedByPlayerId,
  );
  const message =
    disconnectedAwaiting.length > 0
      ? `等待 ${disconnectedAwaiting
          .map((player) => player.displayName)
          .join("、")} 重连后继续确认；没有倒计时，也不会自动同意。`
      : awaitingPlayerIds.length > 0
        ? `仍有 ${awaitingPlayerIds.length} 名存活访客尚未同意。`
        : request.message;
  return {
    view: {
      requestId: request.requestId,
      initiatedByPlayerId: request.initiatedByPlayerId,
      initiatedByPlayerName:
        initiator?.displayName ?? "未知访客",
      requiredPlayers,
      awaitingPlayerIds,
      startedTurnId: request.startedTurnId,
      startedRound: request.startedRound,
      status: request.status,
      message,
    },
    canStart: false,
    canApprove:
      aliveVisitor &&
      request.requiredPlayerIds.includes(viewerId) &&
      !request.approvedPlayerIds.includes(viewerId),
    canWithdraw:
      aliveVisitor &&
      request.requiredPlayerIds.includes(viewerId) &&
      request.approvedPlayerIds.includes(viewerId),
    canCancel:
      aliveVisitor &&
      request.initiatedByPlayerId === viewerId,
  };
}

function visitorItemSetupView(
  story: StoryState,
  players: PlayerRecord[],
  viewerId: string,
): VisitorItemSetupView {
  const selection = story.visitorItemSelection;
  if (!selection || selection.completed) {
    throw new RuleError(
      "VISITOR_ITEM_SELECTION_NOT_PENDING",
      "当前没有等待处理的访客初始物品选择。",
    );
  }
  const currentChooserPlayerId =
    selection.order[selection.currentIndex] ?? null;
  const currentChooser = currentChooserPlayerId
    ? players.find((player) => player.id === currentChooserPlayerId) ?? null
    : null;
  const currentChooserConnected = currentChooser?.connected ?? false;
  const message = currentChooser
    ? !currentChooserConnected
      ? `等待 ${currentChooser.displayName} 重连后继续选择。`
      : currentChooserPlayerId === viewerId
        ? "轮到你选择一张基础 Visitor Item card。"
        : `等待 ${currentChooser.displayName} 选择一张基础 Visitor Item card。`
    : "正在等待下一位访客选择。";
  return {
    status: "visitor-items",
    step: "VISITOR_ITEMS",
    stepNumber: 1,
    totalSteps: 6,
    poolMode: selection.poolMode,
    order: selection.order.map((playerId, index) => {
      const player = players.find((candidate) => candidate.id === playerId);
      const assignment = selection.selectedAssignments.find(
        (candidate) => candidate.playerId === playerId,
      );
      return {
        playerId,
        playerName: player?.displayName ?? "未知访客",
        selectedCard: assignment
          ? visitorItemCardSnapshot(assignment.cardId)
          : null,
        status: assignment
          ? "completed"
          : index === selection.currentIndex
            ? "choosing"
            : "waiting",
      };
    }),
    currentChooserPlayerId,
    currentChooserPlayerName: currentChooser?.displayName ?? null,
    currentChooserPosition:
      currentChooserPlayerId === null ? null : selection.currentIndex + 1,
    currentChooserConnected,
    remainingCards: selection.remainingCardIds.map(
      visitorItemCardSnapshot,
    ),
    canChoose:
      currentChooserPlayerId === viewerId && currentChooserConnected,
    message,
  };
}

function visitorItemCardDisplayName(card: VisitorItemCardSnapshot): string {
  return (
    card.houseRule?.houseRuleName ??
    card.officialName ??
    `Visitor Item ${card.id}`
  );
}

function visitorItemTableView(
  room: RoomRecord,
  viewerId: string,
): VisitorItemTableEntryView[] {
  if (!room.story || !room.game) {
    return [];
  }
  const entries: VisitorItemTableEntryView[] = [];
  for (const player of room.players) {
    if (player.role !== "visitor") {
      continue;
    }
    for (const cardId of room.story.visitorItemCards[player.id] ?? []) {
      entries.push({
        playerId: player.id,
        playerName: player.displayName,
        card: visitorItemCardSnapshot(cardId),
        faceUp:
          cardId === "V13"
            ? room.story.infraredGoggles.status === "faceup"
            : true,
        location: "visitor-item-area",
      });
    }
  }

  const stolen = room.story.hakoStolenItem;
  const interruptedPlayerId = room.story.lastP07Interrupt?.interruptedPlayerId;
  if (
    stolen?.kind === "visitor-item" &&
    (viewerId === room.game.hakoOnnaId ||
      viewerId === interruptedPlayerId)
  ) {
    const hako = room.players.find(
      (player) => player.id === room.game?.hakoOnnaId,
    );
    entries.push({
      playerId: room.game.hakoOnnaId,
      playerName: hako?.displayName ?? "箱女",
      card: visitorItemCardSnapshot(stolen.cardId),
      faceUp: stolen.faceUp,
      location: "hako-stolen-items",
    });
  }
  return entries;
}

function determineSetupPhase(
  story: StoryState,
  powers: PowerState,
): SetupSubPhase | null {
  if (!story.visitorItemSelection?.completed) {
    return "VISITOR_ITEMS";
  }
  if (story.safeCombination.length !== 3) {
    return "SAFE_COMBINATION";
  }
  if (!story.weaknessTileId) {
    return "WEAKNESS";
  }
  if (!story.bonesShadowId) {
    return "BONES";
  }
  if (!story.hakoShadowId) {
    return "HAKO_START";
  }
  if (powers.pendingInitialPower) {
    return "INITIAL_POWER";
  }
  return null;
}

function hakoPrivateInfoView(
  board: BoardState,
  story: StoryState,
  powers: PowerState,
): HakoPrivateView | null {
  if (
    !board.hakoRoomId ||
    !story.hakoShadowId ||
    !story.weaknessTileId
  ) {
    throw new RoomError(
      "HAKO_PRIVATE_STATE_INCOMPLETE",
      "箱女的当前位置或真实弱点尚未完整设置。",
    );
  }
  const roomSlots = board.shadowSlots.filter(
    (slot) => slot.roomId === board.hakoRoomId,
  );
  const currentSlot = roomSlots.find(
    (slot) => slot.shadowId === story.hakoShadowId,
  );
  const suitcaseSlot = story.suitcaseShadows.find(
    (suitcase) =>
      suitcase.shadowId === story.hakoShadowId &&
      suitcase.roomId === board.hakoRoomId,
  );
  if (!currentSlot && !suitcaseSlot) {
    return null;
  }
  const currentShadowPosition = currentSlot
    ? roomSlots.findIndex(
        (slot) => slot.shadowId === currentSlot.shadowId,
      ) + 1
    : roomSlots.length + 1;
  const unlockedPowerCount = unlockedPowerIdsFromDiary(
    story.diaryTiles,
  ).length;
  const entries = BASIC_POWER_IDS.map((powerId, index) => {
    const diaryNumber = index + 1;
    const diaryId = `D${String(diaryNumber).padStart(2, "0")}`;
    const diaryTileId = `ST-DIARY-${String(diaryNumber).padStart(2, "0")}`;
    const power = powerCardSnapshot(powerId, story.diaryTiles);
    let powerState: HakoPrivateView["diaryArchive"]["entries"][number]["powerState"];
    if (powers.outOfPlay.some((record) => record.cardId === powerId)) {
      powerState = "out-of-play";
    } else if (powers.setPowers.left === powerId) {
      powerState = "left-slot";
    } else if (powers.setPowers.right === powerId) {
      powerState = "right-slot";
    } else if (
      powerId === "P10" &&
      powers.p10State.usedThisGame
    ) {
      powerState = "used";
    } else if (powers.hand.includes(powerId)) {
      powerState = "hand";
    } else {
      powerState = "not-acquired";
    }
    return {
      diaryId,
      diaryTileId,
      diaryNumber,
      unlocked: story.diaryTiles.includes(diaryTileId),
      power,
      powerState,
      activationBlockedByUnlockedCount:
        power.requiredUnlockedPowers > unlockedPowerCount,
    };
  });
  return {
    currentRoomId: board.hakoRoomId,
    currentRoomName: roomName(board.hakoRoomId),
    currentShadowId: story.hakoShadowId,
    currentShadowLabel:
      currentSlot?.label ??
      (suitcaseSlot
        ? "Suitcase 额外 Shadow"
        : `Shadow ${currentShadowPosition}`),
    currentShadowPosition,
    hakoTile: storyTileSnapshot("ST-HAKO-01"),
    weaknessTile: storyTileSnapshot(story.weaknessTileId),
    diaryArchive: {
      unlockedCount: unlockedPowerCount,
      totalCount: 10,
      entries,
    },
  };
}

function requireSetupPhase(
  current: SetupSubPhase,
  expected: SetupSubPhase,
): void {
  if (current !== expected) {
    throw new RuleError(
      "INVALID_SETUP_SUBPHASE",
      `当前设置步骤为 ${current}，不能执行 ${expected}。`,
    );
  }
}

function hakoSetupView(
  step: SetupSubPhase,
  board: BoardState,
  story: StoryState,
  powers: PowerState,
): HakoSetupView {
  const stepNumbers: Record<SetupSubPhase, number> = {
    VISITOR_ITEMS: 1,
    SAFE_COMBINATION: 2,
    WEAKNESS: 3,
    BONES: 4,
    HAKO_START: 5,
    INITIAL_POWER: 6,
  };
  return {
    status: "hako",
    step,
    stepNumber: stepNumbers[step],
    totalSteps: 6,
    safeCombinationOptions: [1, 2, 3, 4, 5, 6],
    weaknessOptions: weaknessTileOptions(),
    bonesCandidates: bonesCandidateSlots(board, story).map((slot) => ({
      shadowId: slot.shadowId,
      roomId: slot.roomId,
      roomName: roomName(slot.roomId),
      label: slot.label,
    })),
    initialPowerCandidates: (powers.pendingInitialPower ?? []).map(
      (cardId) => powerCardSnapshot(cardId, story.diaryTiles),
    ),
    initialPowerDisabledCardIds: ["P04"],
  };
}

function publicSetupBoard(board: BoardState): PublicBoardView {
  return {
    tiles: publicBoardTiles(board.tiles),
    rooms: publicBoardRooms(),
    links: boardLinks(board),
    occupants: [],
    shadows: board.shadowSlots.map((slot) => ({
      shadowId: slot.shadowId,
      kind: slot.kind,
      roomId: slot.roomId,
      mapTileId: slot.tileId,
      label: slot.label,
      labelVerification: slot.labelVerification,
      x: slot.x,
      y: slot.y,
      occupied: false,
      faceUp: false,
      revealedTile: null,
      selectable: false,
    })),
    availableMoves: [],
    currentRoomId: null,
    mainActionUsed: false,
  };
}

function isSetupAction(actionType: GameActionPayload["type"]): boolean {
  return (
    actionType === "setup.visitorItem.choose" ||
    actionType === "setup.safeCombination" ||
    actionType === "setup.weakness" ||
    actionType === "setup.bones" ||
    actionType === "setup.hakoStart.choose" ||
    actionType === "setup.initialPower"
  );
}

function isP07Set(powers: PowerState): boolean {
  return (
    powers.setPowers.left === "P07" ||
    powers.setPowers.right === "P07"
  );
}

function isP09Set(powers: PowerState): boolean {
  return (
    powers.setPowers.left === "P09" ||
    powers.setPowers.right === "P09"
  );
}

function isP10Set(powers: PowerState): boolean {
  return (
    powers.setPowers.left === "P10" ||
    powers.setPowers.right === "P10"
  );
}

function visitorDeclarationSignature(
  action: VisitorDeclaredAction,
): string {
  if (action.type === "move") {
    return `move:${action.roomId}`;
  }
  if (action.type === "peek") {
    return `peek:${action.shadowId}:${String(
      action.useInfraredGoggles === true,
    )}`;
  }
  if (action.type === "useItem") {
    return `use-item:${action.itemId}:${action.shadowId}`;
  }
  if (action.type === "useStoryItem") {
    return `use-story-item:${action.itemId}:${action.target.slot}`;
  }
  const request = (() => {
    switch (action.request.kind) {
      case "smartphone-set-power":
        return `set-power:${action.request.slot}`;
      case "smartphone-hand":
        return `hand:${action.request.position}`;
      case "ouija-board":
        return `ouija:${action.request.roomId}`;
      case "camera":
        return `camera:${action.request.roomId}`;
      case "flashlight":
        return `flashlight:${action.request.shadowId}`;
      case "crowbar":
        return "crowbar";
      case "dowsing-rod":
        return "dowsing-rod";
      case "letter-from-black-dream":
        return "letter-from-black-dream";
      case "ventriloquist-doll":
        return `ventriloquist:${action.request.roomId}`;
      case "suitcase":
        return "suitcase";
    }
  })();
  return `use-visitor-item:${action.cardId}:${request}`;
}

function sessionFor(room: RoomRecord, player: PlayerRecord): ClientSession {
  return {
    roomCode: room.code,
    playerId: player.id,
    reconnectToken: player.reconnectToken,
  };
}

function currentVisitorId(game: NoiseGameState): string {
  const visitorId = game.visitorOrder[game.currentVisitorIndex];
  if (!visitorId) {
    throw new RuleError("INVALID_VISITOR_ORDER", "无法确定当前访客。");
  }
  return visitorId;
}

function freeActionOfferMessage(
  offer: FreeActionOfferState,
  viewerId: string,
): string {
  if (offer.status === "invalid") {
    return "请求已失效：参与者已移动、死亡、失去板块，或受 P08 Mary 锁定；所有权没有改变。";
  }
  if (offer.status === "accepted") {
    return "服务器已原子完成所有权转移。";
  }
  if (offer.status === "declined") {
    return "接收者拒绝了请求，所有权没有改变。";
  }
  if (offer.status === "cancelled") {
    return "发起者取消了请求，所有权没有改变。";
  }
  if (offer.kind === "offer") {
    return offer.toPlayerId === viewerId
      ? "同房间访客想给予你这张 Story tile；接受后才会转移所有权。"
      : "正在等待同房间接收者接受或拒绝。";
  }
  return offer.fromPlayerId === viewerId
    ? "同房间访客请求取得这张 Story tile；接受后才会转移所有权。"
    : "正在等待同房间板块持有者接受或拒绝。";
}

function actionSignature(
  action: GameActionPayload,
  playerId: string,
): string {
  switch (action.type) {
    case "setup.visitorItem.choose":
      return `${action.type}:${playerId}:${action.cardId}`;
    case "setup.safeCombination":
      return `${action.type}:${playerId}:${[...action.numbers].sort().join(",")}`;
    case "setup.weakness":
      return `${action.type}:${playerId}:${action.weaknessTileId}`;
    case "setup.bones":
      return `${action.type}:${playerId}:${action.shadowId}`;
    case "setup.hakoStart.choose":
      return `${action.type}:${playerId}:${action.roomId}:${action.shadowId}:${action.tileId}`;
    case "setup.initialPower":
      return `${action.type}:${playerId}:${action.cardId}`;
    case "noise.flip":
    case "noise.pass":
      return `${action.type}:${playerId}:${action.cardPosition}`;
    case "visitor.move":
      return `${action.type}:${playerId}:${action.roomId}`;
    case "shadow.peek":
      return `${action.type}:${playerId}:${action.shadowId}`;
    case "safe.attempt":
      return `${action.type}:${playerId}:${action.shadowId}:${action.numbers.join(",")}`;
    case "item.useDangerous":
      return `${action.type}:${playerId}:${action.itemId}:${action.shadowId}`;
    case "fireExtinguisher.use":
    case "fireExtinguisher.decline":
      return `${action.type}:${playerId}`;
    case "visitor.surrender.start":
      return `${action.type}:${playerId}`;
    case "visitor.surrender.approve":
    case "visitor.surrender.withdraw":
    case "visitor.surrender.cancel":
      return `${action.type}:${playerId}:${action.requestId}`;
    case "hako.scream":
    case "hako.advanceSubPhase":
      return `${action.type}:${playerId}`;
    case "power.set":
      return `${action.type}:${playerId}:${action.cardId}:${action.slot}`;
    case "power.takeBack":
      return `${action.type}:${playerId}:${action.cardId}`;
    case "power.activate":
      return `${action.type}:${playerId}:${action.cardId}:${action.doorLinkId ?? ""}`;
    case "power.p04.resolve":
      return `${action.type}:${playerId}:${action.roomId}:${action.moves
        .map(
          (move) =>
            `${move.sourceShadowId}>${move.tileId}>${move.targetShadowId}`,
        )
        .join(",")}:${[...action.flipFaceDown].sort().join(",")}`;
    case "visitor.action.declare":
      return `${action.type}:${playerId}:${visitorDeclarationSignature(action.action)}`;
    case "visitor.item.answer":
      return `${action.type}:${playerId}:${action.pendingUseId}:${
        action.answer.kind === "floor"
          ? `floor:${action.answer.floor}`
          : `yes-no:${String(action.answer.value)}`
      }`;
    case "visitor.item.takeUnused":
      return `${action.type}:${playerId}:${action.pendingPeekId}:${action.cardId}`;
    case "visitor.item.declineUnused":
      return `${action.type}:${playerId}:${action.pendingPeekId}`;
    case "peek.replacement.choose":
      return `${action.type}:${playerId}:${action.pendingReplacementId}:${
        action.choice.kind === "own-tile"
          ? `own-tile:${action.choice.tileId}`
          : action.choice.kind
      }`;
    case "power.p06.peek":
      return `${action.type}:${playerId}:${action.shadowId}:${String(
        action.useInfraredGoggles === true,
      )}`;
    case "power.p07.stealVisitorItem":
      return `${action.type}:${playerId}:${action.cardId}`;
    case "power.p07.stealRandomTile":
      return `${action.type}:${playerId}`;
    case "power.p06.decline":
    case "power.p06.interrupt":
    case "power.p08.interrupt":
    case "power.p10.interrupt":
    case "visitor.action.resolve":
      return `${action.type}:${playerId}`;
    case "visitor.freeAction.showTile":
    case "visitor.freeAction.offerTile":
      return `${action.type}:${playerId}:${action.tileId}:${action.recipientPlayerId}`;
    case "visitor.freeAction.requestTile":
      return `${action.type}:${playerId}:${action.tileId}:${action.ownerPlayerId}`;
    case "visitor.freeAction.respondToTileOffer":
    case "visitor.freeAction.respondToTileRequest":
      return `${action.type}:${playerId}:${action.offerId}:${String(action.accept)}`;
    case "visitor.freeAction.cancelTileOffer":
      return `${action.type}:${playerId}:${action.offerId}`;
    case "visitor.freeAction.discardTile":
      return `${action.type}:${playerId}:${action.tileId}:${action.shadowId}`;
    case "visitor.freeAction.shareInformation":
      return `${action.type}:${playerId}`;
    case "visitor.freeAction.offerWalkieCheckIn":
      return `${action.type}:${playerId}:${action.targetPlayerId}`;
    case "visitor.freeAction.respondWalkieCheckIn":
      return `${action.type}:${playerId}:${action.checkInId}:${String(action.accept)}`;
    case "visitor.freeAction.cancelWalkieCheckIn":
    case "visitor.freeAction.endWalkieCheckIn":
      return `${action.type}:${playerId}:${action.checkInId}`;
    case "visitor.freeAction.sendWalkieMessage":
      return `${action.type}:${playerId}:${action.checkInId}:${createHash(
        "sha256",
      )
        .update(action.text)
        .digest("hex")}`;
    case "hako.move":
      return `${action.type}:${playerId}:${action.roomId}:${action.shadowId}:${[...action.flipFaceDown].sort().join(",")}`;
    case "hakobito.move":
      return `${action.type}:${playerId}:${action.roomId}:${action.shadowId}:${[...action.flipFaceDown].sort().join(",")}`;
    case "hakobito.finish":
      return `${action.type}:${playerId}`;
    case "shadow.take":
    case "shadow.leave":
    case "turn.endVisitor":
    case "turn.endHakoOnna":
      return `${action.type}:${playerId}`;
  }
}

function generateRoomCode(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  return [...randomBytes(6)]
    .map((byte) => alphabet[byte % alphabet.length] ?? "A")
    .join("");
}

function randomItem<T>(items: T[]): T {
  const item = items[Math.floor(Math.random() * items.length)];
  if (item === undefined) {
    throw new RoomError("EMPTY_SELECTION", "无法从空列表中分配角色。");
  }
  return item;
}

function shuffledCopy<T>(items: readonly T[]): T[] {
  const shuffled = [...items];
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const swapIndex = randomInt(index + 1);
    [shuffled[index], shuffled[swapIndex]] = [
      shuffled[swapIndex]!,
      shuffled[index]!,
    ];
  }
  return shuffled;
}

export function isRuleError(error: unknown): error is RuleError {
  return error instanceof RuleError;
}
