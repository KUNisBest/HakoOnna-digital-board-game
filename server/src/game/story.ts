import type {
  CameraUseResultView,
  CrowbarUseResultView,
  DangerousItemId,
  DangerousItemTargetView,
  DangerousItemUseResultView,
  DoorBarrierView,
  FireExtinguisherResultView,
  FlashlightUseResultView,
  FreeActionEventView,
  FreeActionOfferKind,
  FreeActionOfferStatus,
  HakoMovePreview,
  HakoStartPreview,
  HakoStolenItemView,
  HakoTurnView,
  HakobitoMovePreview,
  HakobitoTurnView,
  InfraredGogglesStateView,
  KnownTileView,
  MapShadowSnapshot,
  P06ForcedPeekView,
  PendingInfraredRewardView,
  PendingReplacementStatusView,
  PendingReplacementView,
  PublicEnemyRevealView,
  P07InterruptResultView,
  P08BindingView,
  P08InterruptResultView,
  P04RoomPreview,
  PeekResultView,
  PowerCardSnapshot,
  PowerInterruptEntryView,
  PowerInterruptResultView,
  SafeAttemptView,
  StoryTileCategory,
  StoryTileSnapshot,
  SuitcaseStateView,
  SuitcaseUseResultView,
  VisitorActionDeclarationView,
  VisitorDeclaredAction,
  VisitorItemActionCardId,
  VisitorItemAnswer,
  VisitorItemQuestionView,
  VisitorItemCardGroup,
  VisitorItemCardSnapshot,
  VisitorItemCardVerification,
  VisitorItemHouseRule,
  VisitorItemPoolMode,
  VisitorItemUseRequest,
  VisitorItemUseResultView,
  V10InspectionView,
  V10PublicResultView,
  WalkieCheckInStatus,
  WalkieCheckInView,
  WalkieMessageView,
} from "@hako/shared";

import {
  HAKO_START_ROOM_IDS,
  type BoardState,
  type ShadowSlot,
  connectedRoomIds,
  createSuitcaseShadowSlot,
  publicBoardRooms,
  roomFloor,
  roomName,
} from "./board.ts";
import type { PowerState } from "./powers.ts";
import { RuleError } from "../rules/noise.ts";

interface StoryTileDefinition {
  id: string;
  category: StoryTileCategory;
  displayName: string;
  effectText: string | null;
  portable: boolean;
}

interface PendingPeek {
  playerId: string;
  shadowId: string;
  /** 只包含本组可拿取的便携板块，不包含 Diary、Safe、Empty 或敌人。 */
  tileIds: string[];
  canTake: boolean;
  canLeave: boolean;
  outcome: PeekResultView["outcome"];
  message: string;
  /** 保存原始 Shadow 的完整结果，供 Pending 界面继续展示全部板块。 */
  result: PeekResultView;
}

interface PendingSafe {
  playerId: string;
  shadowId: string;
  /** Safe 成功后继续处理的同一 Peek 便携板块组。 */
  portableTileIds: string[];
  /** Safe 优先后仍应开放的 V13 Diary 奖励来源。 */
  v13DiaryTileIds: string[];
  /** 同一原始 Shadow 的完整快照，后续不得重新读取已改变的 Shadow。 */
  result: PeekResultView;
}

export type PendingReplacementChoiceState =
  | { kind: "empty"; emptyTileId: string }
  | { kind: "own-tile"; tileId: string }
  | { kind: "none" };

export interface PendingReplacementEntryState {
  shadowId: string;
  removedTileId: string;
  originalIndex: number;
  status: "pending" | "resolved";
  choice: PendingReplacementChoiceState | null;
}

export interface PendingReplacementState {
  pendingReplacementId: string;
  playerId: string;
  source: "visitor-peek" | "p06-forced-peek" | "ventriloquist-doll";
  sourceActionId: string;
  roomId: string;
  shadowId: string;
  /** 普通 Peek/P06 只有一栈；V10 可跨同房间多个 Shadow。 */
  stacks: Array<{
    shadowId: string;
    originalTileIds: string[];
  }>;
  originalTileIds: string[];
  entries: PendingReplacementEntryState[];
  currentIndex: number;
  status: "pending";
  /** 普通 Peek/P06 的原始结果；V10 使用 v10Result。 */
  peekResult: PeekResultView | null;
  v10Result: V10PublicResultView | null;
}

export interface VisitorActionIntentState {
  playerId: string;
  actionId: string;
  roomId: string;
  action: VisitorDeclaredAction;
  status: "interrupt-window" | "declared" | "resolved" | "interrupted";
}

export interface PendingVisitorItemUseState {
  pendingUseId: string;
  playerId: string;
  cardId: VisitorItemActionCardId;
  declarationActionId: string;
  status: "awaiting_hako_answer" | "resolved";
  request: VisitorItemUseRequest;
  /** 以下字段只保存在服务器内部，不进入公开快照。 */
  trueAnswer: VisitorItemAnswer | null;
  submittedAnswer: VisitorItemAnswer | null;
  wasLie: boolean | null;
  answeredByActionId: string | null;
  result: VisitorItemUseResultView | null;
}

export interface VisitorItemCardStatusState {
  status: "faceup" | "facedown";
  usedAtTurnId: string | null;
  usedAtActionId: string | null;
}

export interface PendingInfraredRewardState {
  pendingPeekId: string;
  playerId: string;
  source: "visitor-peek" | "p06-forced-peek";
  sourceActionId: string;
  diaryTileIds: string[];
  candidateCardIds: string[];
  /** V13 奖励完成后继续处理的同一 Peek 便携板块组。 */
  portableTileIds: string[];
  /** 同一原始 Shadow 的完整结果，供 Portable 决策继续使用。 */
  peekResult: PeekResultView | null;
}

interface V10InspectionShadowState {
  shadowId: string;
  roomId: string;
  mapTileId: string;
  label: string | null;
  labelVerification: "confirmed" | "pending";
  tiles: Array<{
    tileId: string;
    faceUp: boolean;
  }>;
}

export interface PendingV10InspectionState {
  pendingUseId: string;
  playerId: string;
  roomId: string;
  declarationActionId: string;
  resolvedByActionId: string | null;
  status: "awaiting_inspection" | "resolved";
  /** 以下检查内容只通过箱女裁剪视图发送。 */
  shadows: V10InspectionShadowState[];
  foundDollMary: boolean;
  diaryTileIds: string[];
  publicResult: V10PublicResultView;
}

export interface PowerInterruptEntryState {
  cardId: "P06" | "P07" | "P08" | "P10";
  actionId: string;
  status: "resolved";
}

export interface P06ForcedPeekState {
  playerId: string;
  roomId: string;
  source: "P06";
  status: "pending" | "resolved";
  resolvedByActionId: string | null;
}

export interface PendingFireExtinguisherResponse {
  responderIds: string[];
  declinedPlayerIds: string[];
}

export interface PowerInterruptState {
  kind: "P05_IMMEDIATELY_BEHIND_YOU";
  sourceEvent: "made-noise";
  status: "pending" | "resolved";
  triggerPlayerId: string;
  unlockedPowerCount: number;
  victimPlayerIds: string[];
  revealedEnemyTileIds: string[];
  resolvedByActionId: string | null;
  result: PowerInterruptResultView | null;
}

export type HakoStolenItemState =
  | {
      kind: "visitor-item";
      cardId: string;
      faceUp: boolean;
    }
  | {
      kind: "story-tile";
      tileId: string;
      faceUp: boolean;
    };

export interface P07InterruptState {
  actionId: string;
  interruptedPlayerId: string;
  mode: "visitor-item" | "random-tile";
  stolen: HakoStolenItemState;
  returned: HakoStolenItemState | null;
}

export interface P08BindingState {
  recipientPlayerId: string;
  maryTileId: "ST-ITEM-05";
  cardLocation: "recipient" | "pending";
  status: "active" | "pending";
  faceUp: true;
  maryLinkStatus: "held" | "moved-pending" | "removed-pending";
  assignedVisitorTurnId: string;
  resolvedByActionId: string;
}

export interface P08InterruptState {
  actionId: string;
  result: P08InterruptResultView;
}

export interface WalkieCheckInState {
  checkInId: string;
  initiatorPlayerId: string;
  targetPlayerId: string;
  status: WalkieCheckInStatus;
  createdAtTurnId: string;
  createdAt: number;
  acceptedAt: number | null;
  endedByPlayerId: string | null;
  messages: WalkieMessageView[];
  invalidReason: string | null;
}

export interface FreeActionKnowledgeState {
  tileId: string;
  knownByPlayerId: string;
  ownerPlayerId: string;
  shownByPlayerId: string;
  roomId: string;
  turnId: string;
}

export interface FreeActionOfferState {
  offerId: string;
  kind: FreeActionOfferKind;
  fromPlayerId: string;
  toPlayerId: string;
  initiatedByPlayerId: string;
  tileId: string;
  roomId: string;
  status: FreeActionOfferStatus;
  createdAtTurnId: string;
  createdAt: number;
}

export type P07StealSelection =
  | {
      mode: "visitor-item";
      cardId: string;
    }
  | {
      mode: "random-tile";
      tileId: string;
    };

export interface LocationTileEntry {
  tileId: string;
  faceUp: boolean;
}

export interface HakobitoState {
  playerId: string;
  tileId: string;
  status: "active" | "eliminated";
  eliminatedAt: number | null;
  eliminatedAtRound: number | null;
  eliminatedByActionId: string | null;
  eliminatedByItemId: DangerousItemId | null;
  roomId: string;
  shadowId: string;
  locationTiles: LocationTileEntry[];
  moveUsed: boolean;
  ready: boolean;
  previewRoomId: string | null;
}

export interface SuitcaseShadowState {
  suitcaseId: string;
  roomId: string;
  sourcePlayerId: string;
  cardId: "V11";
  shadowId: string;
  emptyTileId: string;
  status: "active";
}

export interface StoryItemOutOfPlayRecord {
  tileId: "ST-ITEM-07";
  originalHolderPlayerId: string;
  actionId: string;
  turnId: string;
  gameRound: number;
}

export interface VisitorItemOutOfPlayRecord {
  cardId: "V04" | "V05" | "V06";
  ownerPlayerId: string;
  actionId: string;
  turnId: string;
  gameRound: number;
  usedAt: number;
}

export type PermanentStoryTileRemovalReason =
  | "dangerous-item"
  | "dangerous-target"
  | "visitor-death"
  | "fire-extinguisher"
  | "diary-revealed";

export interface PermanentStoryTileRemovalRecord {
  tileId: string;
  reason: PermanentStoryTileRemovalReason;
  playerId: string | null;
  actionId: string | null;
  turnId: string | null;
  gameRound: number | null;
}

export interface VisitorSurrenderState {
  requestId: string;
  initiatedByPlayerId: string;
  requiredPlayerIds: string[];
  approvedPlayerIds: string[];
  startedTurnId: string;
  startedRound: number;
  status: "pending";
  message: string;
}

export interface VisitorItemSelectionState {
  poolMode: VisitorItemPoolMode;
  order: string[];
  currentIndex: number;
  remainingCardIds: string[];
  selectedAssignments: Array<{
    playerId: string;
    cardId: string;
    actionId: string;
  }>;
  completed: boolean;
}

export interface LastStoryItemUseState {
  itemId: "ST-ITEM-07";
  itemName: "Strange Charm";
  playerId: string;
  slot: "left" | "right";
  outcome: "resolved" | "same-room-death";
  actionId: string;
  turnId: string;
  removedPowerId: string | null;
  message: string;
}

export interface StoryState {
  slots: Record<string, string[]>;
  /** 这里只记录服务端真实朝向；对外结果通过个人 Peek 视图下发。 */
  faceUp: Record<string, boolean>;
  /** P04 后的逐板块朝向；缺省时兼容既有 Shadow 级状态。 */
  tileFaceUp: Record<string, boolean>;
  carried: Record<string, string[]>;
  diaryTiles: string[];
  pendingPeek: PendingPeek | null;
  pendingSafe: PendingSafe | null;
  pendingReplacement: PendingReplacementState | null;
  lastPeek: Record<string, PeekResultView>;
  emptyTileIds: string[];
  safeShadowId: string | null;
  safeCombination: number[];
  safeOpened: boolean;
  weaknessTileId: string | null;
  bonesShadowId: string | null;
  hakoShadowId: string | null;
  /** Hako Onna board LOCATION 槽的私有内容；栈结构为未来切分扩展预留。 */
  locationTiles: LocationTileEntry[];
  hakoMoveUsed: boolean;
  hakoMovesUsed: number;
  hakoMoveFinished: boolean;
  hakoPreviewRoomId: string | null;
  hakobitoByPlayer: Record<string, HakobitoState>;
  dangerousItemUseByPlayer: Record<string, DangerousItemUseResultView>;
  fireExtinguisherResponse: PendingFireExtinguisherResponse | null;
  fireExtinguisherResult: FireExtinguisherResultView | null;
  powerInterrupt: PowerInterruptState | null;
  visitorActionIntent: VisitorActionIntentState | null;
  pendingVisitorItemUse: PendingVisitorItemUseState | null;
  v10Inspection: PendingV10InspectionState | null;
  p06ForcedPeek: P06ForcedPeekState | null;
  interruptChain: PowerInterruptEntryState[];
  interruptOriginalActionCancelled: boolean;
  /** Visitor Item card 的服务器权威所有权；故事板块仍保存在 carried。 */
  visitorItemCards: Record<string, string[]>;
  /** 已正常使用的一次性 Visitor Item cards；不会因重连或重启回到牌区。 */
  visitorItemsOutOfPlay: VisitorItemOutOfPlayRecord[];
  /** 当前对局中尚未被任何玩家持有的 Visitor Item card。 */
  unusedVisitorItemCardIds: string[];
  /** 开局访客初始物品选择；完成后保留公开选卡审计，不保存未使用牌堆副本。 */
  visitorItemSelection: VisitorItemSelectionState | null;
  /** Visitor Item card 的公开朝向；目前 V13 会持久翻为背面。 */
  infraredGoggles: VisitorItemCardStatusState;
  /** 最近一次普通同房物品死亡的公开敌人揭示，重连和重启后保留。 */
  lastPublicEnemyReveal: PublicEnemyRevealView | null;
  /** V13 实际揭示 Diary 后、使用者选择取得或放弃前的唯一待决奖励。 */
  pendingInfraredReward: PendingInfraredRewardState | null;
  /** Story Item tile 永久移出游戏；目前只登记已实现的 Strange Charm。 */
  outOfPlay: StoryItemOutOfPlayRecord[];
  /**
   * 其他永久移出 Story tile 的权威审计。Strange Charm 仍使用历史
   * outOfPlay 记录，统一查询函数会同时覆盖两者及 eliminated Hakobito。
   */
  permanentRemovals: PermanentStoryTileRemovalRecord[];
  /** 全部存活访客一致放弃请求；没有超时，游戏结束或成员变化时清除。 */
  visitorSurrender: VisitorSurrenderState | null;
  /** 最近一次 Strange Charm 使用事实；Power 身份另按查看者裁剪。 */
  lastStoryItemUse: LastStoryItemUseState | null;
  /** V11 使用后卡牌位于房间下方，不再属于任何玩家。 */
  suitcaseShadows: SuitcaseShadowState[];
  /** Hako Onna board 的 STOLEN ITEMS，最多一个对象。 */
  hakoStolenItem: HakoStolenItemState | null;
  lastP07Interrupt: P07InterruptState | null;
  /** P08 的持久权威绑定；P08 实体卡交给持有 Mary 的访客。 */
  p08Binding: P08BindingState | null;
  lastP08Interrupt: P08InterruptState | null;
  walkieCheckIns: WalkieCheckInState[];
  freeActionKnowledge: FreeActionKnowledgeState[];
  freeActionOffers: FreeActionOfferState[];
  lastFreeAction: FreeActionEventView | null;
}

export interface StorySetupOptions {
  shuffle?: <T>(values: T[]) => T[];
}

export interface PeekResolution {
  killedPlayerId: string | null;
  outcome: PeekResultView["outcome"];
}

export interface SafeResolution {
  correct: boolean;
  keyRingGranted: boolean;
  message: string;
  portableTileIds: string[];
  v13DiaryTileIds: string[];
  peekResult: PeekResultView | null;
}

export interface HakoMoveSelection {
  roomId: string;
  shadowId: string;
  flipFaceDown: string[];
}

export interface HakobitoMoveSelection extends HakoMoveSelection {}

export interface P04MoveSelection {
  sourceShadowId: string;
  tileId: string;
  targetShadowId: string;
}

export interface P04RearrangeSelection {
  roomId: string;
  moves: P04MoveSelection[];
  flipFaceDown: string[];
}

export interface DangerousItemUsePlan {
  playerId: string;
  itemId: DangerousItemId;
  itemName: string;
  targetRoomId: string;
  targetShadowId: string;
  targetTileIds: string[];
  targetTileNames: string[];
  removedTileIds: string[];
  removedTileNames: string[];
  removedHakobitoPlayerIds: string[];
  remainingHakoTileId: string | null;
  userDies: boolean;
  outcome: DangerousItemUseResultView["outcome"];
}

interface EnemyMoveContext {
  tileId: string;
  currentRoomId: string;
  currentShadowId: string;
  locationTiles: LocationTileEntry[];
  previewRoomId: string | null;
}

interface EnemyMoveResult {
  shadowId: string;
  roomId: string;
  locationTiles: LocationTileEntry[];
}

const HAKO_TILE_ID = "ST-HAKO-01";
const SAFE_TILE_ID = "ST-ITEM-03";
const KEY_RING_TILE_ID = "ST-ITEM-04";
const SECRET_EXIT_TILE_ID = "ST-ITEM-02";
const BONES_TILE_ID = "ST-ITEM-01";
const DOLL_MARY_TILE_ID = "ST-ITEM-05";
const FIRE_EXTINGUISHER_TILE_ID = "ST-ITEM-06";
export const STRANGE_CHARM_TILE_ID = "ST-ITEM-07";
const HAKOBITO_TILE_IDS = [
  "ST-HAKOBITO-01",
  "ST-HAKOBITO-02",
  "ST-HAKOBITO-03",
  "ST-HAKOBITO-04",
] as const;

interface VisitorItemCardDefinition {
  id: string;
  officialNumber: string | null;
  officialName: string | null;
  officialText: string | null;
  group: VisitorItemCardGroup;
  verification: VisitorItemCardVerification;
  houseRule: VisitorItemHouseRule | null;
}

const VISITOR_ITEM_CARD_DEFINITIONS: readonly VisitorItemCardDefinition[] =
  Object.freeze([
    visitorItemCard(
      "V01",
      "1",
      "Smartphone",
      "You may look at either one of the set Hako Onna powers, or any one power in her hand.",
      "basic",
    ),
    visitorItemCard(
      "V02",
      "2",
      "Dowsing Rod",
      'Ask, "On which floor are you located?" The Hako Onna answers by pointing with both her index fingers to each floor of Room boards (Basement, 1st, & 2nd). Her fingers remain parallel when pointing to a floor she is not on. Her fingers will move outward when she points to a floor she is on.',
      "basic",
    ),
    visitorItemCard(
      "V03",
      "3",
      "Ouija Board",
      'Can only be used if another Visitor is in the same room. Ask, "Are you in the ____ room?". The Hako Onna replies by shaking her head (no) or nodding (yes).',
      "basic",
    ),
    visitorItemCard(
      "V04",
      null,
      null,
      null,
      "basic",
      "pending",
      houseRule(
        "Camera / 相机",
        "主动作，使用一次。选择任意一个公开房间，仅告知使用者该房间当前 Shadow 中是否至少存在一张 Diary tile；不提供编号、所在 Shadow、数量、叠放顺序或其他板块内容。",
      ),
    ),
    visitorItemCard(
      "V05",
      null,
      null,
      null,
      "basic",
      "pending",
      houseRule(
        "Flashlight / 手电筒",
        "主动作，使用一次。选择自己当前房间中一个有板块的 Shadow，仅向使用者返回该 Shadow 当前全部真实叠放板块；不触发板块效果，不改变板块、朝向或其他玩家可见信息。发现敌人不会使使用者死亡，但本次主行动立即结束。",
      ),
    ),
    visitorItemCard(
      "V06",
      null,
      null,
      null,
      "basic",
      "pending",
      houseRule(
        "Crowbar / 撬棍",
        "主动作，使用一次。若当前房间连接上存在 Door Barrier，则移除该 Barrier；没有合法 Barrier 时不可使用。移除 Barrier 不改变 P03 的历史激活限制。",
      ),
    ),
    visitorItemCard(
      "V07",
      "7",
      "Letter from the Black Dream",
      'Take out the "Time of Despair" from the Hako Onna\'s deck, and put it on the bottom of the deck.',
      "advanced",
    ),
    visitorItemCard(
      "V08",
      "8",
      "Walkie Talkie",
      "'Check In' Free Action: You may check in with another Visitor who has a Walkie Talkie. Show each other items and share info without speaking aloud.",
      "advanced",
    ),
    visitorItemCard("V09", null, null, null, "advanced", "pending"),
    visitorItemCard(
      "V10",
      "10",
      "Ventriloquist Doll",
      'Pick a room. The Hako Onna looks at all tiles in that room. If she finds the Doll Mary, she says "I am Mary!". If she finds a Diary tile, she reveals it, and places it on the corresponding Diary card.',
      "advanced",
    ),
    visitorItemCard(
      "V11",
      "11",
      "Suitcase",
      'Use once only. Place under the room you are in, and place an "Empty" tile facedown anywhere in the room. This "Empty" tile is now "inside the suitcase" and becomes an extra Shadow in that room.',
      "advanced",
    ),
    visitorItemCard(
      "V12",
      "12",
      "King of Memories / Ring of Memories",
      "When you die, give all your tiles and items to any Visitor. You also win the game if the Visitors win before the next Hako Onna turn.",
      "advanced",
      "conflict",
    ),
    visitorItemCard(
      "V13",
      "13",
      "Infrared Goggles",
      "To use this item, flip it facedown during your Peek action, before looking at a tile. If you use the item, and it's a Diary tile, you may take an unused Visitor item.",
      "advanced",
    ),
  ]);

const VISITOR_ITEM_CARD_BY_ID = new Map(
  VISITOR_ITEM_CARD_DEFINITIONS.map((card) => [card.id, card]),
);

export const BASIC_VISITOR_ITEM_CARD_IDS = Object.freeze([
  "V01",
  "V02",
  "V03",
  "V04",
  "V05",
  "V06",
] as const);

const DANGEROUS_ITEM_TO_WEAKNESS: Readonly<
  Record<DangerousItemId, string>
> = Object.freeze({
  "ST-ITEM-08": "ST-WEAKNESS-01",
  "ST-ITEM-09": "ST-WEAKNESS-02",
  "ST-ITEM-10": "ST-WEAKNESS-03",
});

export const DANGEROUS_ITEM_IDS: readonly DangerousItemId[] = Object.freeze([
  "ST-ITEM-08",
  "ST-ITEM-09",
  "ST-ITEM-10",
]);

const DIARY_TILES: StoryTileDefinition[] = Array.from(
  { length: 10 },
  (_, index) => ({
    id: `ST-DIARY-${String(index + 1).padStart(2, "0")}`,
    category: "diary",
    displayName: `Diary Page ${index + 1}`,
    effectText: "揭示后放到对应的 Diary 卡上。",
    portable: false,
  }),
);

const COMBINATION_TILES: StoryTileDefinition[] = Array.from(
  { length: 6 },
  (_, index) => ({
    id: `ST-COMBINATION-${String(index + 1).padStart(2, "0")}`,
    category: "combination",
    displayName: `Combination ${index + 1}`,
    effectText: "可以面朝下拿走并放在自己面前，或留在原处。",
    portable: true,
  }),
);

const WEAKNESS_TILES: StoryTileDefinition[] = [
  weakness("ST-WEAKNESS-01", "Wooden Stake"),
  weakness("ST-WEAKNESS-02", "Rusty Chain"),
  weakness("ST-WEAKNESS-03", "Gasoline"),
];
export const WEAKNESS_TILE_IDS: readonly string[] = Object.freeze(
  WEAKNESS_TILES.map((tile) => tile.id),
);

const HAKOBITO_TILES: StoryTileDefinition[] = Array.from(
  { length: 4 },
  (_, index) => ({
    id: `ST-HAKOBITO-${String(index + 1).padStart(2, "0")}`,
    category: "hakobito",
    displayName: `Hakobito Color Slot ${String(index + 1).padStart(2, "0")}`,
    effectText: "查看者死亡，板块随后翻回面朝下。",
    portable: false,
  }),
);

const DISTRIBUTED_ITEMS: StoryTileDefinition[] = [
  item(SECRET_EXIT_TILE_ID, "Secret Exit", false),
  item(DOLL_MARY_TILE_ID, "Doll Mary"),
  item("ST-ITEM-06", "Fire Extinguisher"),
  item(
    STRANGE_CHARM_TILE_ID,
    "Strange Charm",
    true,
    "May be picked up. May be used by placing it on one of Hako Onna's set powers. This item and that power are put out of play. Any effect of that power remains.",
  ),
  item("ST-ITEM-08", "Wooden Stake"),
  item("ST-ITEM-09", "Rusty Chain"),
  item("ST-ITEM-10", "Gasoline"),
];

const SPECIAL_TILES: Record<string, StoryTileDefinition> = {
  [BONES_TILE_ID]: item(BONES_TILE_ID, "Bones", false),
  [SAFE_TILE_ID]: item(SAFE_TILE_ID, "Safe", false),
  [KEY_RING_TILE_ID]: item(KEY_RING_TILE_ID, "Key Ring"),
  [HAKO_TILE_ID]: {
    id: HAKO_TILE_ID,
    category: "hako-onna",
    displayName: "Hako Onna",
    effectText: "查看者死亡，板块随后翻回面朝下。",
    portable: false,
  },
};

const EMPTY_TILES: StoryTileDefinition[] = Array.from(
  { length: 24 },
  (_, index) => ({
    id: `ST-EMPTY-${String(index + 1).padStart(2, "0")}`,
    category: "empty",
    displayName: "Empty",
    effectText: null,
    portable: false,
  }),
);

// 内部 ID 用于服务器追踪；未确认的独立卡面文字不会进入这份运行时表。
const ALL_TILES = new Map(
  [
    ...DIARY_TILES,
    ...COMBINATION_TILES,
    ...WEAKNESS_TILES,
    ...HAKOBITO_TILES,
    ...DISTRIBUTED_ITEMS,
    ...Object.values(SPECIAL_TILES),
    ...EMPTY_TILES,
  ].map((tile) => [tile.id, tile]),
);

export const STORY_TILE_IDS: readonly string[] = Object.freeze([
  ...ALL_TILES.keys(),
]);

/**
 * 生产房间使用这个初始态：Safe 已固定在 Study，但三数字、真正弱点、
 * 22 张 Shadow 牌堆与 Bones 都等待箱女按顺序秘密设置。
 */
export function createPendingStorySetupState(
  board: BoardState,
): StoryState {
  const slots = Object.fromEntries(
    board.shadowSlots.map((slot) => [slot.shadowId, [] as string[]]),
  );
  const faceUp = Object.fromEntries(
    board.shadowSlots.map((slot) => [slot.shadowId, false]),
  );

  // Safe 始终在 Study；其余板块在 Safe/Weakness 选择完成后再洗混。
  const safeSlots = board.shadowSlots.filter(
    (slot) => slot.roomId === "study",
  );
  const safeSlot = safeSlots[0];
  if (!safeSlot) {
    throw new RuleError("SAFE_SLOT_MISSING", "书房缺少固定的 Safe 暗格。");
  }
  slots[safeSlot.shadowId] = [SAFE_TILE_ID];

  return {
    slots,
    faceUp,
    tileFaceUp: {},
    carried: {},
    diaryTiles: [],
    pendingPeek: null,
    pendingSafe: null,
    pendingReplacement: null,
    lastPeek: {},
    emptyTileIds: EMPTY_TILES.map((tile) => tile.id),
    safeShadowId: safeSlot.shadowId,
    safeCombination: [],
    safeOpened: false,
    weaknessTileId: null,
    bonesShadowId: null,
    hakoShadowId: null,
    locationTiles: [],
    hakoMoveUsed: false,
    hakoMovesUsed: 0,
    hakoMoveFinished: false,
    hakoPreviewRoomId: null,
    hakobitoByPlayer: {},
    dangerousItemUseByPlayer: {},
    fireExtinguisherResponse: null,
    fireExtinguisherResult: null,
    powerInterrupt: null,
    visitorActionIntent: null,
    pendingVisitorItemUse: null,
    v10Inspection: null,
    p06ForcedPeek: null,
    interruptChain: [],
    interruptOriginalActionCancelled: false,
    visitorItemCards: {},
    visitorItemsOutOfPlay: [],
    unusedVisitorItemCardIds: [],
    visitorItemSelection: null,
    infraredGoggles: {
      status: "faceup",
      usedAtTurnId: null,
      usedAtActionId: null,
    },
    lastPublicEnemyReveal: null,
    pendingInfraredReward: null,
    outOfPlay: [],
    permanentRemovals: [],
    visitorSurrender: null,
    lastStoryItemUse: null,
    suitcaseShadows: [],
    hakoStolenItem: null,
    lastP07Interrupt: null,
    p08Binding: null,
    lastP08Interrupt: null,
    walkieCheckIns: [],
    freeActionKnowledge: [],
    freeActionOffers: [],
    lastFreeAction: null,
  };
}

export function initializeVisitorItemSelection(args: {
  story: StoryState;
  order: readonly string[];
  poolMode: VisitorItemPoolMode;
}): VisitorItemSelectionState {
  const order = [...args.order];
  if (
    order.length < 2 ||
    order.length > 4 ||
    new Set(order).size !== order.length
  ) {
    throw new RuleError(
      "INVALID_VISITOR_ITEM_ORDER",
      "访客初始物品选择顺序必须包含 2 至 4 名唯一访客。",
    );
  }
  if (args.story.visitorItemSelection) {
    throw new RuleError(
      "VISITOR_ITEM_SELECTION_ALREADY_INITIALIZED",
      "访客初始物品选择顺序已经建立。",
    );
  }
  const selection: VisitorItemSelectionState = {
    poolMode: args.poolMode,
    order,
    currentIndex: 0,
    remainingCardIds: [...BASIC_VISITOR_ITEM_CARD_IDS].filter(
      (cardId) =>
        !Object.values(args.story.visitorItemCards)
          .flat()
          .includes(cardId) &&
        !args.story.unusedVisitorItemCardIds.includes(cardId) &&
        !(
          args.story.hakoStolenItem?.kind === "visitor-item" &&
          args.story.hakoStolenItem.cardId === cardId
        ) &&
        !args.story.visitorItemsOutOfPlay.some(
          (record) => record.cardId === cardId,
        ),
    ),
    selectedAssignments: [],
    completed: false,
  };
  args.story.visitorItemSelection = selection;
  args.story.unusedVisitorItemCardIds = [];
  return selection;
}

export function chooseVisitorItemCard(args: {
  story: StoryState;
  playerId: string;
  cardId: string;
  actionId: string;
}): VisitorItemSelectionState {
  const selection = args.story.visitorItemSelection;
  if (!selection) {
    throw new RuleError(
      "VISITOR_ITEM_SELECTION_NOT_PENDING",
      "当前没有等待处理的访客初始物品选择。",
    );
  }
  if (selection.completed) {
    throw new RuleError(
      "VISITOR_ITEM_SELECTION_COMPLETED",
      "所有访客已经完成初始物品选择。",
    );
  }
  const currentPlayerId = selection.order[selection.currentIndex];
  if (args.playerId !== currentPlayerId) {
    throw new RuleError(
      "NOT_CURRENT_VISITOR_ITEM_CHOOSER",
      "只有当前选择顺序中的访客可以选择 Visitor Item card。",
    );
  }
  if (
    !BASIC_VISITOR_ITEM_CARD_IDS.includes(
      args.cardId as (typeof BASIC_VISITOR_ITEM_CARD_IDS)[number],
    )
  ) {
    throw new RuleError(
      "VISITOR_ITEM_CARD_NOT_IN_BASIC_POOL",
      "正式初始发牌只能使用基础 Visitor Item cards V01–V06。",
    );
  }
  const alreadyOwned = (
    args.story.visitorItemCards[args.playerId] ?? []
  ).includes(args.cardId);
  if (
    !selection.remainingCardIds.includes(args.cardId) &&
    !alreadyOwned
  ) {
    throw new RuleError(
      "VISITOR_ITEM_CARD_ALREADY_SELECTED",
      "该 Visitor Item card 已经被本阶段选择。",
    );
  }
  if (
    selection.selectedAssignments.some(
      (assignment) => assignment.playerId === args.playerId,
    )
  ) {
    throw new RuleError(
      "VISITOR_ITEM_ALREADY_SELECTED",
      "每名访客在本次初始发牌中只能选择一次。",
    );
  }

  selection.remainingCardIds = selection.remainingCardIds.filter(
    (cardId) => cardId !== args.cardId,
  );
  selection.selectedAssignments.push({
    playerId: args.playerId,
    cardId: args.cardId,
    actionId: args.actionId,
  });
  if (!alreadyOwned) {
    args.story.visitorItemCards[args.playerId] = [
      ...(args.story.visitorItemCards[args.playerId] ?? []),
      args.cardId,
    ];
  }
  selection.currentIndex += 1;
  if (selection.currentIndex >= selection.order.length) {
    selection.completed = true;
    selection.currentIndex = selection.order.length;
    args.story.unusedVisitorItemCardIds =
      selection.poolMode === "house-unused-pool"
        ? [...selection.remainingCardIds]
        : [];
    // 未选卡已经按模式处理；完成后的公开视图不再需要内部剩余牌序。
    selection.remainingCardIds = [];
  }
  return selection;
}

/**
 * 既有规则单元测试与确定性房间测试使用的完整设置态。
 * 生产房间不调用此自动完成包装，而是逐步等待箱女提交选择。
 */
export function createStoryState(
  board: BoardState,
  options: StorySetupOptions = {},
): StoryState {
  const story = createPendingStorySetupState(board);
  chooseSafeCombination(story, [1, 2, 3]);
  chooseWeakness(
    story,
    board,
    "ST-WEAKNESS-01",
    options.shuffle ?? shuffleValues,
  );
  const emptyTarget = bonesCandidateSlots(board, story).find(
    (slot) => (story.slots[slot.shadowId]?.length ?? 0) === 0,
  );
  const target =
    emptyTarget ?? bonesCandidateSlots(board, story)[0];
  if (!target) {
    throw new RuleError("SHADOW_CAPACITY", "无法放置 Bones。");
  }
  placeBones(story, board, target.shadowId);
  return story;
}

export function weaknessTileOptions(): StoryTileSnapshot[] {
  return WEAKNESS_TILES.map(publicTile);
}

export function chooseSafeCombination(
  story: StoryState,
  numbers: number[],
): void {
  if (story.safeCombination.length > 0) {
    throw new RuleError(
      "SAFE_COMBINATION_ALREADY_CHOSEN",
      "Safe 的三个 Combination 数字已经选择。",
    );
  }
  if (
    numbers.length !== 3 ||
    new Set(numbers).size !== 3 ||
    numbers.some(
      (number) => !Number.isInteger(number) || number < 1 || number > 6,
    )
  ) {
    throw new RuleError(
      "INVALID_SAFE_COMBINATION_SELECTION",
      "箱女必须选择三个互不相同的 1 至 6 整数。",
    );
  }
  story.safeCombination = [...numbers];
}

/**
 * Weakness 完成后才把剩余 3 Combination、剩余 2 Weakness、10 Diary
 * 与 7 个普通 Item 组成 22 张 Shadow 牌堆。
 */
export function chooseWeakness(
  story: StoryState,
  board: BoardState,
  weaknessTileId: string,
  shuffle: <T>(values: T[]) => T[] = shuffleValues,
): void {
  if (story.weaknessTileId) {
    throw new RuleError(
      "WEAKNESS_ALREADY_CHOSEN",
      "箱女的真实弱点已经选择。",
    );
  }
  if (story.safeCombination.length !== 3) {
    throw new RuleError(
      "SAFE_COMBINATION_REQUIRED",
      "必须先完成 Safe 的三个 Combination 数字。",
    );
  }
  if (!WEAKNESS_TILES.some((tile) => tile.id === weaknessTileId)) {
    throw new RuleError(
      "INVALID_WEAKNESS_TILE",
      "真实弱点必须是三张已确认 Weakness 板块之一。",
    );
  }
  if (
    Object.entries(story.slots).some(
      ([shadowId, tileIds]) =>
        shadowId !== story.safeShadowId && tileIds.length > 0,
    )
  ) {
    throw new RuleError(
      "STORY_DECK_ALREADY_DEALT",
      "初始 Shadow 牌堆已经形成。",
    );
  }

  const safeNumbers = new Set(story.safeCombination);
  const combinationDeck = COMBINATION_TILES.filter(
    (tile) => !safeNumbers.has(Number(tile.displayName.split(" ")[1])),
  );
  if (combinationDeck.length !== 3) {
    throw new RuleError(
      "INVALID_COMBINATION_DECK",
      "Safe 选择后必须只剩三张 Combination 板块。",
    );
  }
  const weaknessDeck = WEAKNESS_TILES.filter(
    (tile) => tile.id !== weaknessTileId,
  );
  const sourceDeck = [
    ...DIARY_TILES,
    ...combinationDeck,
    ...weaknessDeck,
    ...DISTRIBUTED_ITEMS,
  ];
  const sourceIds = new Set(sourceDeck.map((tile) => tile.id));
  const deck = shuffle([...sourceDeck]);
  if (
    deck.length !== 22 ||
    new Set(deck.map((tile) => tile.id)).size !== 22 ||
    deck.some((tile) => !sourceIds.has(tile.id))
  ) {
    throw new RuleError(
      "INVALID_STORY_DECK",
      "初始 Shadow 牌堆必须包含 22 张唯一故事板块。",
    );
  }

  const remainingSlots = board.shadowSlots.filter(
    (slot) => slot.shadowId !== story.safeShadowId,
  );
  const shuffledSlots = shuffle([...remainingSlots]);
  if (
    shuffledSlots.length !== remainingSlots.length ||
    new Set(shuffledSlots.map((slot) => slot.shadowId)).size !==
      remainingSlots.length ||
    shuffledSlots.some(
      (slot) =>
        !remainingSlots.some(
          (candidate) => candidate.shadowId === slot.shadowId,
        ),
    )
  ) {
    throw new RuleError(
      "INVALID_SHADOW_SHUFFLE",
      "Shadow 洗牌结果不能新增、丢失或重复位置。",
    );
  }
  story.weaknessTileId = weaknessTileId;
  for (const [index, tile] of deck.entries()) {
    const slot = shuffledSlots[index];
    if (!slot) {
      throw new RuleError("SHADOW_CAPACITY", "Shadow 数量不足。");
    }
    story.slots[slot.shadowId] = [tile.id];
  }
}

export function bonesCandidateSlots(
  board: BoardState,
  story: StoryState,
): ShadowSlot[] {
  if (!story.safeShadowId) {
    throw new RuleError("SAFE_SLOT_MISSING", "Safe 的 Shadow 尚未确定。");
  }
  return board.shadowSlots.filter(
    (slot) => slot.shadowId !== story.safeShadowId,
  );
}

export function placeBones(
  story: StoryState,
  board: BoardState,
  shadowId: string,
): void {
  if (story.bonesShadowId) {
    throw new RuleError("BONES_ALREADY_PLACED", "Bones 已经秘密放置。");
  }
  if (!story.weaknessTileId) {
    throw new RuleError(
      "WEAKNESS_REQUIRED",
      "必须先完成真实 Weakness 选择。",
    );
  }
  if (!story.safeShadowId) {
    throw new RuleError("SAFE_SLOT_MISSING", "Safe 的 Shadow 尚未确定。");
  }
  if (shadowId === story.safeShadowId) {
    throw new RuleError(
      "BONES_SAFE_SHADOW_FORBIDDEN",
      "Bones 不能放在包含 Safe 的 Shadow。",
    );
  }
  const target = board.shadowSlots.find(
    (slot) => slot.shadowId === shadowId,
  );
  if (!target) {
    throw new RuleError(
      "INVALID_BONES_SHADOW",
      "Bones 目标必须是当前地图上的 Shadow。",
    );
  }
  const occupying = story.slots[shadowId] ?? [];
  if (occupying.length > 0) {
    const emptySlot = board.shadowSlots.find(
      (slot) =>
        slot.shadowId !== story.safeShadowId &&
        (story.slots[slot.shadowId]?.length ?? 0) === 0,
    );
    if (!emptySlot) {
      throw new RuleError(
        "BONES_DISPLACEMENT_FAILED",
        "Bones 目标已有板块，但没有可接收该板块的空 Shadow。",
      );
    }
    story.slots[emptySlot.shadowId] = [...occupying];
    story.faceUp[emptySlot.shadowId] = false;
  }
  story.slots[shadowId] = [BONES_TILE_ID];
  story.faceUp[shadowId] = false;
  story.bonesShadowId = shadowId;
}

export function createHakoStartPreview(
  board: BoardState,
  story: StoryState,
  roomId: string,
): HakoStartPreview {
  assertHakoStartRoom(roomId);
  if (story.hakoShadowId) {
    throw new RuleError(
      "HAKO_START_ALREADY_CHOSEN",
      "箱女的秘密起始位置已经设置。",
    );
  }
  return {
    roomId,
    roomName: roomName(roomId),
    shadows: board.shadowSlots
      .filter((slot) => slot.roomId === roomId)
      .map((slot) => ({
        shadowId: slot.shadowId,
        roomId: slot.roomId,
        label: slot.label,
        labelVerification: slot.labelVerification,
        tiles: (story.slots[slot.shadowId] ?? []).map((tileId) =>
          publicTile(requireTile(tileId)),
        ),
      })),
  };
}

/**
 * 官方设置第 12 步：箱女查看 GRUDGE 房间中的板块，把一个板块放入
 * LOCATION，再把 Hako Onna 板块面朝下放到腾出的 Shadow。
 * 调用方应先复制棋盘和故事状态，校验失败时不要提交部分结果。
 */
export function placeHakoStart(
  board: BoardState,
  story: StoryState,
  roomId: string,
  shadowId: string,
  tileId: string,
): void {
  assertHakoStartRoom(roomId);
  if (story.hakoShadowId) {
    throw new RuleError(
      "HAKO_START_ALREADY_CHOSEN",
      "箱女的秘密起始位置已经设置。",
    );
  }
  const shadow = board.shadowSlots.find(
    (candidate) => candidate.shadowId === shadowId,
  );
  if (!shadow || shadow.roomId !== roomId) {
    throw new RuleError(
      "HAKO_START_SHADOW_NOT_IN_ROOM",
      "所选 Shadow 不属于箱女的起始房间。",
    );
  }
  const tileIds = story.slots[shadowId] ?? [];
  if (!tileIds.includes(tileId)) {
    throw new RuleError(
      "HAKO_START_TILE_NOT_IN_SHADOW",
      "所选故事板块不在该 Shadow 中。",
    );
  }
  const selectedTile = requireTile(tileId);
  if (
    selectedTile.category === "hako-onna" ||
    selectedTile.category === "hakobito" ||
    selectedTile.category === "empty"
  ) {
    throw new RuleError(
      "HAKO_START_TILE_INVALID",
      "起始位置必须选择一个可替换的普通故事板块。",
    );
  }

  const faceUp = story.faceUp[shadowId] ?? false;
  const remaining = tileIds.filter((candidate) => candidate !== tileId);
  story.slots[shadowId] = [...remaining, HAKO_TILE_ID];
  story.faceUp[shadowId] = false;
  story.tileFaceUp[tileId] = false;
  story.tileFaceUp[HAKO_TILE_ID] = false;
  story.locationTiles = [{ tileId, faceUp }];
  story.hakoShadowId = shadowId;
  board.hakoRoomId = roomId;
  story.safeShadowId = findTileShadow(story, SAFE_TILE_ID);
}

function assertHakoStartRoom(
  roomId: string,
): asserts roomId is (typeof HAKO_START_ROOM_IDS)[number] {
  if (
    !HAKO_START_ROOM_IDS.includes(
      roomId as (typeof HAKO_START_ROOM_IDS)[number],
    )
  ) {
    throw new RuleError(
      "INVALID_HAKO_START_ROOM",
      "箱女必须从 Red Bedroom 或 Kid's Bedroom 开始。",
    );
  }
}

export function createHakobitoFromDeath(
  board: BoardState,
  story: StoryState,
  playerId: string,
  shadowId: string,
): HakobitoState {
  const existing = story.hakobitoByPlayer[playerId];
  if (existing) {
    return existing;
  }
  const deathSlot = board.shadowSlots.find(
    (slot) => slot.shadowId === shadowId,
  );
  if (!deathSlot) {
    throw new RuleError(
      "HAKOBITO_DEATH_SHADOW_MISSING",
      "死亡结算缺少对应 Shadow。",
    );
  }
  const occupiedTileIds = new Set([
    ...Object.values(story.slots).flat(),
    ...story.locationTiles.map((tile) => tile.tileId),
    ...Object.values(story.hakobitoByPlayer).map(
      (record) => record.tileId,
    ),
  ]);
  const tileId = HAKOBITO_TILE_IDS.find(
    (candidate) => !occupiedTileIds.has(candidate),
  );
  if (!tileId) {
    throw new RuleError(
      "HAKOBITO_SLOTS_EXHAUSTED",
      "四个 Hakobito 内部槽位均已占用。",
    );
  }
  story.slots[shadowId] = [
    ...(story.slots[shadowId] ?? []),
    tileId,
  ];
  story.faceUp[shadowId] = false;
  story.tileFaceUp[tileId] = false;
  const record: HakobitoState = {
    playerId,
    tileId,
    status: "active",
    eliminatedAt: null,
    eliminatedAtRound: null,
    eliminatedByActionId: null,
    eliminatedByItemId: null,
    roomId: deathSlot.roomId,
    shadowId,
    locationTiles: [],
    moveUsed: false,
    ready: false,
    previewRoomId: null,
  };
  story.hakobitoByPlayer[playerId] = record;
  return record;
}

export function publicShadows(
  board: BoardState,
  story: StoryState,
  playerId: string,
  selectable: boolean,
): MapShadowSnapshot[] {
  const currentRoomId = board.positions[playerId];
  return board.shadowSlots.map((slot) => {
    const tileIds = story.slots[slot.shadowId] ?? [];
    const faceUpTileIds = tileIds.filter((tileId) =>
      isTileFaceUp(story, tileId),
    );
    const faceUp = faceUpTileIds.length > 0;
    const revealedTileId = faceUpTileIds[0];
    return {
      shadowId: slot.shadowId,
      kind: slot.kind,
      roomId: slot.roomId,
      mapTileId: slot.tileId,
      label: slot.label,
      labelVerification: slot.labelVerification,
      x: slot.x,
      y: slot.y,
      occupied: tileIds.length > 0,
      faceUp,
      revealedTile: revealedTileId
        ? publicTile(requireTile(revealedTileId))
        : null,
      selectable:
        selectable &&
        slot.roomId === currentRoomId &&
        tileIds.length > 0,
    };
  });
}

export function visitorActionView(
  board: BoardState,
  story: StoryState,
): VisitorActionDeclarationView | null {
  const intent = story.visitorActionIntent;
  if (!intent) {
    return null;
  }
  const action = intent.action;
  const roomId =
    action.type === "move"
      ? action.roomId
      : action.type === "useVisitorItem"
        ? action.request.kind === "ouija-board" ||
          action.request.kind === "camera" ||
          action.request.kind === "ventriloquist-doll"
          ? action.request.roomId
          : intent.roomId
        : intent.roomId;
  const shadowId =
    action.type === "move" ||
    action.type === "useVisitorItem" ||
    action.type === "useStoryItem"
      ? null
      : action.shadowId;
  const shadowLabel =
    shadowId === null
      ? null
      : (board.shadowSlots.find((slot) => slot.shadowId === shadowId)
          ?.label ?? null);
  const itemId = action.type === "useItem" ? action.itemId : null;
  const visitorItemCardId =
    action.type === "useVisitorItem" ? action.cardId : null;
  const storyItemId =
    action.type === "useStoryItem" ? action.itemId : null;
  return {
    playerId: intent.playerId,
    kind:
      action.type === "useItem" ||
      action.type === "useVisitorItem" ||
      action.type === "useStoryItem"
        ? "use-item"
        : action.type,
    roomId,
    roomName: roomName(roomId),
    shadowId,
    shadowLabel,
    itemId,
    visitorItemCardId,
    storyItemId,
    useInfraredGoggles:
      action.type === "peek" &&
      action.useInfraredGoggles === true,
    setPowerSlot:
      action.type === "useStoryItem" ? action.target.slot : null,
    itemName: itemId
      ? requireTile(itemId).displayName
      : visitorItemCardId
        ? visitorItemCardSnapshot(visitorItemCardId).houseRule
            ?.houseRuleName ??
          visitorItemCardSnapshot(visitorItemCardId).officialName
        : storyItemId
          ? requireTile(storyItemId).displayName
        : null,
    status: intent.status,
    message: visitorActionMessage(intent),
  };
}

export function validateVisitorItemUseRequest(args: {
  board: BoardState;
  story: StoryState;
  playerId: string;
  cardId: VisitorItemActionCardId;
  request: VisitorItemUseRequest;
  hand: readonly string[];
  setPowers: {
    left: string | null;
    right: string | null;
  };
  doorBarrier: DoorBarrierView | null;
  hasOtherVisitorInRoom: boolean;
}): { roomId: string; currentRoomId: string } {
  const { board, story, playerId, cardId, request } = args;
  if (!(story.visitorItemCards[playerId] ?? []).includes(cardId)) {
    throw new RuleError(
      "VISITOR_ITEM_NOT_OWNED",
      "只能使用自己当前持有的 Visitor Item card。",
    );
  }
  const currentRoomId = board.positions[playerId];
  if (!currentRoomId) {
    throw new RuleError(
      "VISITOR_POSITION_MISSING",
      "当前访客没有可执行行动的房间位置。",
    );
  }
  if (!board.hakoRoomId || !story.hakoShadowId) {
    throw new RuleError(
      "HAKO_POSITION_MISSING",
      "箱女当前没有可用于回答问题的位置。",
    );
  }

  if (cardId === "V01") {
    const requestMatches =
      request.kind === "smartphone-set-power" ||
      request.kind === "smartphone-hand";
    if (!requestMatches) {
      throw new RuleError(
        "VISITOR_ITEM_REQUEST_MISMATCH",
        "Smartphone 必须选择一张已设置 Power 或一张私有手牌。",
      );
    }
    if (request.kind === "smartphone-set-power") {
      if (!args.setPowers[request.slot]) {
        throw new RuleError(
          "SMARTPHONE_SET_POWER_EMPTY",
          "所选 Set Power 槽当前没有卡牌。",
        );
      }
    } else if (
      !Number.isInteger(request.position) ||
      request.position < 0 ||
      request.position >= args.hand.length
    ) {
      throw new RuleError(
        "SMARTPHONE_HAND_POSITION_INVALID",
        "所选私有手牌位置不存在。",
      );
    }
    return { roomId: currentRoomId, currentRoomId };
  }

  if (cardId === "V02") {
    if (request.kind !== "dowsing-rod") {
      throw new RuleError(
        "VISITOR_ITEM_REQUEST_MISMATCH",
        "Dowsing Rod 不需要额外目标字段。",
      );
    }
    if (!roomFloor(board, board.hakoRoomId)) {
      throw new RuleError(
        "HAKO_FLOOR_UNAVAILABLE",
        "无法从当前公开地图确定箱女所在楼层。",
      );
    }
    return { roomId: currentRoomId, currentRoomId };
  }

  if (cardId === "V04") {
    if (request.kind !== "camera") {
      throw new RuleError(
        "VISITOR_ITEM_REQUEST_MISMATCH",
        "Camera 必须选择一个当前公开地图中的房间。",
      );
    }
    if (
      !publicBoardRooms().some((room) => room.roomId === request.roomId)
    ) {
      throw new RuleError(
        "CAMERA_ROOM_INVALID",
        "Camera 的目标房间必须来自当前公开地图。",
      );
    }
    return { roomId: request.roomId, currentRoomId };
  }

  if (cardId === "V05") {
    if (request.kind !== "flashlight") {
      throw new RuleError(
        "VISITOR_ITEM_REQUEST_MISMATCH",
        "Flashlight 必须选择使用者当前房间中的一个 Shadow。",
      );
    }
    const shadow = board.shadowSlots.find(
      (slot) => slot.shadowId === request.shadowId,
    );
    if (!shadow || shadow.roomId !== currentRoomId) {
      throw new RuleError(
        "FLASHLIGHT_SHADOW_INVALID",
        "Flashlight 只能检查使用者当前房间中的 Shadow。",
      );
    }
    if ((story.slots[shadow.shadowId] ?? []).length === 0) {
      throw new RuleError(
        "FLASHLIGHT_SHADOW_EMPTY",
        "Flashlight 不能检查空的 Shadow。",
      );
    }
    return { roomId: currentRoomId, currentRoomId };
  }

  if (cardId === "V06") {
    if (request.kind !== "crowbar") {
      throw new RuleError(
        "VISITOR_ITEM_REQUEST_MISMATCH",
        "Crowbar 不接受客户端提供的目标字段。",
      );
    }
    const barrier = args.doorBarrier;
    if (
      !barrier ||
      (barrier.fromRoomId !== currentRoomId &&
        barrier.toRoomId !== currentRoomId)
    ) {
      throw new RuleError(
        "CROWBAR_BARRIER_UNAVAILABLE",
        "当前房间没有可以移除的相邻 Door Barrier。",
      );
    }
    return { roomId: currentRoomId, currentRoomId };
  }

  if (cardId === "V11") {
    if (request.kind !== "suitcase") {
      throw new RuleError(
        "VISITOR_ITEM_REQUEST_MISMATCH",
        "Suitcase 不接受客户端提供的房间、Shadow 或 Empty tile 目标。",
      );
    }
    return { roomId: currentRoomId, currentRoomId };
  }

  if (cardId === "V10") {
    if (request.kind !== "ventriloquist-doll") {
      throw new RuleError(
        "VISITOR_ITEM_REQUEST_MISMATCH",
        "Ventriloquist Doll 必须选择一个当前公开地图中的房间。",
      );
    }
    if (
      !publicBoardRooms().some((room) => room.roomId === request.roomId)
    ) {
      throw new RuleError(
        "V10_ROOM_INVALID",
        "Ventriloquist Doll 的目标房间必须来自当前公开地图。",
      );
    }
    return { roomId: request.roomId, currentRoomId };
  }

  if (cardId === "V07") {
    if (request.kind !== "letter-from-black-dream") {
      throw new RuleError(
        "VISITOR_ITEM_REQUEST_MISMATCH",
        "Letter from the Black Dream 不需要额外目标字段。",
      );
    }
    return { roomId: currentRoomId, currentRoomId };
  }

  if (request.kind !== "ouija-board") {
    throw new RuleError(
      "VISITOR_ITEM_REQUEST_MISMATCH",
      "Ouija Board 必须选择一个当前公开地图中的房间。",
    );
  }
  if (!roomFloor(board, request.roomId)) {
    throw new RuleError(
      "OUIJA_ROOM_INVALID",
      "Ouija Board 的目标房间必须来自当前公开地图。",
    );
  }
  if (!args.hasOtherVisitorInRoom) {
    throw new RuleError(
      "OUIJA_REQUIRES_SAME_ROOM_VISITOR",
      "Ouija Board 只有另一名存活访客与使用者同房时才能使用。",
    );
  }
  return { roomId: currentRoomId, currentRoomId };
}

export function createPendingVisitorItemUse(
  story: StoryState,
  pendingUseId: string,
): PendingVisitorItemUseState {
  const intent = requireVisitorActionIntent(story);
  if (intent.action.type !== "useVisitorItem") {
    throw new RuleError(
      "VISITOR_ITEM_ACTION_NOT_DECLARED",
      "当前声明不是 Visitor Item card 主动作。",
    );
  }
  if (
    intent.action.cardId === "V01" ||
    intent.action.cardId === "V04" ||
    intent.action.cardId === "V05" ||
    intent.action.cardId === "V06" ||
    intent.action.cardId === "V07" ||
    intent.action.cardId === "V10" ||
    intent.action.cardId === "V11"
  ) {
    throw new RuleError(
      "SMARTPHONE_ANSWER_NOT_REQUIRED",
      "该 Visitor Item card 不进入箱女回答阶段。",
    );
  }
  const pending: PendingVisitorItemUseState = {
    pendingUseId,
    playerId: intent.playerId,
    cardId: intent.action.cardId,
    declarationActionId: intent.actionId,
    status: "awaiting_hako_answer",
    request: structuredClone(intent.action.request),
    trueAnswer: null,
    submittedAnswer: null,
    wasLie: null,
    answeredByActionId: null,
    result: null,
  };
  story.pendingVisitorItemUse = pending;
  return pending;
}

/**
 * Smartphone 不询问箱女，仍在中断链结束、卡牌和持有者重新校验后原子结算。
 * viewedPower 只能由服务端按声明目标从当前 Power 状态中取出。
 */
export function resolveSmartphoneVisitorItemUse(args: {
  story: StoryState;
  pendingUseId: string;
  viewedPower: PowerCardSnapshot;
}): VisitorItemUseResultView {
  const intent = requireVisitorActionIntent(args.story);
  if (
    intent.action.type !== "useVisitorItem" ||
    intent.action.cardId !== "V01"
  ) {
    throw new RuleError(
      "VISITOR_ITEM_ACTION_NOT_DECLARED",
      "当前没有可结算的 Smartphone 声明。",
    );
  }
  const result: VisitorItemUseResultView = {
    pendingUseId: args.pendingUseId,
    cardId: "V01",
    cardName: "Smartphone",
    status: "resolved",
    viewedPower: args.viewedPower,
    answer: null,
    timeOfDespairOutcome: null,
    ventriloquistResult: null,
    suitcaseResult: null,
    cameraResult: null,
    flashlightResult: null,
    crowbarResult: null,
    message:
      "Smartphone 已结算。仅你收到本次查看的一张 Power；卡牌仍由你持有。",
  };
  args.story.pendingVisitorItemUse = {
    pendingUseId: args.pendingUseId,
    playerId: intent.playerId,
    cardId: "V01",
    declarationActionId: intent.actionId,
    status: "resolved",
    request: structuredClone(intent.action.request),
    trueAnswer: null,
    submittedAnswer: null,
    wasLie: null,
    answeredByActionId: null,
    result,
  };
  return result;
}

export function resolveLetterFromBlackDreamVisitorItemUse(args: {
  story: StoryState;
  pendingUseId: string;
  outcome: "moved" | "already-at-bottom";
}): VisitorItemUseResultView {
  const intent = requireVisitorActionIntent(args.story);
  if (
    intent.action.type !== "useVisitorItem" ||
    intent.action.cardId !== "V07"
  ) {
    throw new RuleError(
      "VISITOR_ITEM_ACTION_NOT_DECLARED",
      "当前没有可结算的 Letter from the Black Dream 声明。",
    );
  }
  const result: VisitorItemUseResultView = {
    pendingUseId: args.pendingUseId,
    cardId: "V07",
    cardName: "Letter from the Black Dream",
    status: "resolved",
    viewedPower: null,
    answer: null,
    timeOfDespairOutcome: args.outcome,
    ventriloquistResult: null,
    suitcaseResult: null,
    cameraResult: null,
    flashlightResult: null,
    crowbarResult: null,
    message:
      args.outcome === "moved"
        ? "Time of Despair 已从 Hako Power 牌堆移到最底部；其他 Power 的相对顺序保持不变。仅你收到本次详细结果。"
        : "Time of Despair 已经在 Hako Power 牌堆最底部；牌堆顺序没有改变。仅你收到本次详细结果。",
  };
  args.story.pendingVisitorItemUse = {
    pendingUseId: args.pendingUseId,
    playerId: intent.playerId,
    cardId: "V07",
    declarationActionId: intent.actionId,
    status: "resolved",
    request: structuredClone(intent.action.request),
    trueAnswer: null,
    submittedAnswer: null,
    wasLie: null,
    answeredByActionId: null,
    result,
  };
  return result;
}

/**
 * V11 只从服务器 Empty 补给取一张真实板块，并在使用者当前具体房间
 * 创建唯一的动态 Shadow。卡牌移出持有区并永久记录在房间下方。
 */
export function resolveSuitcaseVisitorItemUse(args: {
  board: BoardState;
  story: StoryState;
  playerId: string;
  pendingUseId: string;
}): VisitorItemUseResultView {
  const intent = requireVisitorActionIntent(args.story);
  if (
    intent.playerId !== args.playerId ||
    intent.action.type !== "useVisitorItem" ||
    intent.action.cardId !== "V11" ||
    intent.action.request.kind !== "suitcase"
  ) {
    throw new RuleError(
      "VISITOR_ITEM_ACTION_NOT_DECLARED",
      "当前没有可结算的 Suitcase 声明。",
    );
  }
  const emptyTileId = args.story.emptyTileIds[0];
  if (!emptyTileId || !EMPTY_TILES.some((tile) => tile.id === emptyTileId)) {
    throw new RuleError(
      "SUITCASE_EMPTY_UNAVAILABLE",
      "当前没有可用的 Empty tile；Suitcase、Empty 和主动作均未改变。",
    );
  }
  if (args.story.suitcaseShadows.length > 0) {
    throw new RuleError(
      "SUITCASE_DUPLICATE_STATE",
      "本局已经存在由唯一 V11 卡创建的 Suitcase Shadow。",
    );
  }
  const roomId = args.board.positions[args.playerId];
  if (!roomId) {
    throw new RuleError(
      "VISITOR_POSITION_MISSING",
      "Suitcase 使用者没有当前房间。",
    );
  }
  const slot = createSuitcaseShadowSlot(args.board, roomId);
  args.story.emptyTileIds.shift();
  args.board.shadowSlots.push(slot);
  args.story.slots[slot.shadowId] = [emptyTileId];
  args.story.faceUp[slot.shadowId] = false;
  args.story.tileFaceUp[emptyTileId] = false;
  const suitcase: SuitcaseShadowState = {
    suitcaseId: slot.shadowId,
    roomId,
    sourcePlayerId: args.playerId,
    cardId: "V11",
    shadowId: slot.shadowId,
    emptyTileId,
    status: "active",
  };
  args.story.suitcaseShadows.push(suitcase);
  args.story.visitorItemCards[args.playerId] = (
    args.story.visitorItemCards[args.playerId] ?? []
  ).filter((cardId) => cardId !== "V11");
  const suitcaseResult: SuitcaseUseResultView = {
    suitcaseId: suitcase.suitcaseId,
    roomId,
    roomName: roomName(roomId),
    shadowId: slot.shadowId,
    emptyTileId,
    message:
      "Suitcase 已放在你的当前房间下方；一张真实 Empty 已面朝下放入新增 Shadow。仅你知道这张 Empty 的内部 ID。",
  };
  const result: VisitorItemUseResultView = {
    pendingUseId: args.pendingUseId,
    cardId: "V11",
    cardName: "Suitcase",
    status: "resolved",
    viewedPower: null,
    answer: null,
    timeOfDespairOutcome: null,
    ventriloquistResult: null,
    suitcaseResult,
    cameraResult: null,
    flashlightResult: null,
    crowbarResult: null,
    message:
      "Suitcase 已成功创建额外 Shadow；V11 已从你的持有区移出并留在房间下方。",
  };
  args.story.pendingVisitorItemUse = {
    pendingUseId: args.pendingUseId,
    playerId: args.playerId,
    cardId: "V11",
    declarationActionId: intent.actionId,
    status: "resolved",
    request: { kind: "suitcase" },
    trueAnswer: null,
    submittedAnswer: null,
    wasLie: null,
    answeredByActionId: null,
    result,
  };
  return result;
}

/**
 * V04 只在服务器内扫描目标房间当前 Shadow。返回结构刻意不包含 tile ID、
 * Shadow、数量、叠放或板块类型，避免客户端从布尔结果推断秘密内容。
 */
export function resolveCameraVisitorItemUse(args: {
  board: BoardState;
  story: StoryState;
  pendingUseId: string;
  actionId: string;
  turnId: string;
  gameRound: number;
  usedAt: number;
}): VisitorItemUseResultView {
  const intent = requireVisitorActionIntent(args.story);
  if (
    intent.action.type !== "useVisitorItem" ||
    intent.action.cardId !== "V04" ||
    intent.action.request.kind !== "camera"
  ) {
    throw new RuleError(
      "VISITOR_ITEM_ACTION_NOT_DECLARED",
      "当前没有可结算的 Camera 声明。",
    );
  }
  const { roomId } = intent.action.request;
  const hasDiary = args.board.shadowSlots
    .filter((slot) => slot.roomId === roomId)
    .flatMap((slot) => args.story.slots[slot.shadowId] ?? [])
    .some((tileId) => requireTile(tileId).category === "diary");
  const cameraResult: CameraUseResultView = {
    roomId,
    roomName: roomName(roomId),
    hasDiary,
    message: hasDiary
      ? "该房间当前 Shadow 中至少存在一张 Diary tile。"
      : "该房间当前 Shadow 中没有 Diary tile。",
  };
  const result = oneShotVisitorItemResult({
    story: args.story,
    playerId: intent.playerId,
    cardId: "V04",
    pendingUseId: args.pendingUseId,
    actionId: args.actionId,
    turnId: args.turnId,
    gameRound: args.gameRound,
    usedAt: args.usedAt,
    cameraResult,
    message:
      "Camera 已成功使用。结果只发送给你，不包含 Diary 编号、Shadow、数量、叠放顺序或其他板块内容。",
  });
  args.story.pendingVisitorItemUse = {
    pendingUseId: args.pendingUseId,
    playerId: intent.playerId,
    cardId: "V04",
    declarationActionId: intent.actionId,
    status: "resolved",
    request: { kind: "camera", roomId },
    trueAnswer: null,
    submittedAnswer: null,
    wasLie: null,
    answeredByActionId: null,
    result,
  };
  return result;
}

/**
 * V05 返回 Shadow 当前数组的稳定顺序，并且只读检查。发现敌人不会调用
 * Peek、死亡或 Hakobito 转换流程。
 */
export function resolveFlashlightVisitorItemUse(args: {
  board: BoardState;
  story: StoryState;
  pendingUseId: string;
  actionId: string;
  turnId: string;
  gameRound: number;
  usedAt: number;
}): VisitorItemUseResultView {
  const intent = requireVisitorActionIntent(args.story);
  if (
    intent.action.type !== "useVisitorItem" ||
    intent.action.cardId !== "V05" ||
    intent.action.request.kind !== "flashlight"
  ) {
    throw new RuleError(
      "VISITOR_ITEM_ACTION_NOT_DECLARED",
      "当前没有可结算的 Flashlight 声明。",
    );
  }
  const { shadowId } = intent.action.request;
  const shadow = args.board.shadowSlots.find(
    (slot) => slot.shadowId === shadowId,
  );
  const currentRoomId =
    args.board.positions[intent.playerId] ?? null;
  if (
    !shadow ||
    !currentRoomId ||
    shadow.roomId !== currentRoomId ||
    (args.story.slots[shadowId] ?? []).length === 0
  ) {
    throw new RuleError(
      "FLASHLIGHT_SHADOW_INVALID",
      "Flashlight 的目标 Shadow 已不在使用者当前房间，或已经为空。",
    );
  }
  const inspectedTiles = (args.story.slots[shadowId] ?? []).map(
    (tileId) => ({
      ...publicTile(requireTile(tileId)),
      faceUp: isTileFaceUp(args.story, tileId),
    }),
  );
  const enemyDetected = inspectedTiles.some(
    (tile) =>
      tile.category === "hako-onna" ||
      tile.category === "hakobito",
  );
  const flashlightResult: FlashlightUseResultView = {
    shadowId,
    roomId: shadow.roomId,
    roomName: roomName(shadow.roomId),
    inspectedTiles,
    enemyDetected,
    message: enemyDetected
      ? "发现敌人板块。你不会死亡，不会生成 Hakobito；本次物品主行动立即结束，仍可在规则允许时执行免费行动。"
      : "该 Shadow 的全部叠放板块已按稳定顺序返回，仅你可见。",
  };
  const result = oneShotVisitorItemResult({
    story: args.story,
    playerId: intent.playerId,
    cardId: "V05",
    pendingUseId: args.pendingUseId,
    actionId: args.actionId,
    turnId: args.turnId,
    gameRound: args.gameRound,
    usedAt: args.usedAt,
    flashlightResult,
    message:
      "Flashlight 已成功使用；未触发板块效果，也未改变板块、Shadow、朝向或 Empty。",
  });
  args.story.pendingVisitorItemUse = {
    pendingUseId: args.pendingUseId,
    playerId: intent.playerId,
    cardId: "V05",
    declarationActionId: intent.actionId,
    status: "resolved",
    request: { kind: "flashlight", shadowId },
    trueAnswer: null,
    submittedAnswer: null,
    wasLie: null,
    answeredByActionId: null,
    result,
  };
  return result;
}

/** V06 只移除当前房间相连的真实 Door Barrier，不触碰 P03 历史计数。 */
export function resolveCrowbarVisitorItemUse(args: {
  board: BoardState;
  story: StoryState;
  powers: PowerState;
  pendingUseId: string;
  actionId: string;
  turnId: string;
  gameRound: number;
  usedAt: number;
}): VisitorItemUseResultView {
  const intent = requireVisitorActionIntent(args.story);
  if (
    intent.action.type !== "useVisitorItem" ||
    intent.action.cardId !== "V06" ||
    intent.action.request.kind !== "crowbar"
  ) {
    throw new RuleError(
      "VISITOR_ITEM_ACTION_NOT_DECLARED",
      "当前没有可结算的 Crowbar 声明。",
    );
  }
  const currentRoomId = args.board.positions[intent.playerId];
  const barrier = args.powers.doorBarrier;
  if (
    !currentRoomId ||
    !barrier ||
    (barrier.fromRoomId !== currentRoomId &&
      barrier.toRoomId !== currentRoomId)
  ) {
    throw new RuleError(
      "CROWBAR_BARRIER_UNAVAILABLE",
      "当前房间连接上没有 Door Barrier；Crowbar、主动作与 Barrier 状态均未改变。",
    );
  }
  const removedBarrier = structuredClone(barrier);
  args.powers.doorBarrier = null;
  const crowbarResult: CrowbarUseResultView = {
    removedBarrier,
    message: `Crowbar 已移除 ${roomName(
      removedBarrier.fromRoomId,
    )} ↔ ${roomName(removedBarrier.toRoomId)} 之间的 Door Barrier。`,
  };
  const result = oneShotVisitorItemResult({
    story: args.story,
    playerId: intent.playerId,
    cardId: "V06",
    pendingUseId: args.pendingUseId,
    actionId: args.actionId,
    turnId: args.turnId,
    gameRound: args.gameRound,
    usedAt: args.usedAt,
    crowbarResult,
    message:
      "Crowbar 已成功移除相邻 Door Barrier；P03 的历史激活回合与连续回合限制保持不变。",
  });
  args.story.pendingVisitorItemUse = {
    pendingUseId: args.pendingUseId,
    playerId: intent.playerId,
    cardId: "V06",
    declarationActionId: intent.actionId,
    status: "resolved",
    request: { kind: "crowbar" },
    trueAnswer: null,
    submittedAnswer: null,
    wasLie: null,
    answeredByActionId: null,
    result,
  };
  return result;
}

function oneShotVisitorItemResult(args: {
  story: StoryState;
  playerId: string;
  cardId: "V04" | "V05" | "V06";
  pendingUseId: string;
  actionId: string;
  turnId: string;
  gameRound: number;
  usedAt: number;
  cameraResult?: CameraUseResultView;
  flashlightResult?: FlashlightUseResultView;
  crowbarResult?: CrowbarUseResultView;
  message: string;
}): VisitorItemUseResultView {
  const cards = args.story.visitorItemCards[args.playerId] ?? [];
  if (!cards.includes(args.cardId)) {
    throw new RuleError(
      "VISITOR_ITEM_NOT_OWNED",
      "只能使用自己当前持有的一次性 Visitor Item card。",
    );
  }
  if (
    args.story.visitorItemsOutOfPlay.some(
      (record) => record.cardId === args.cardId,
    )
  ) {
    throw new RuleError(
      "VISITOR_ITEM_ALREADY_OUT_OF_PLAY",
      "该一次性 Visitor Item card 已经移出游戏。",
    );
  }
  args.story.visitorItemCards[args.playerId] = cards.filter(
    (cardId) => cardId !== args.cardId,
  );
  args.story.visitorItemsOutOfPlay.push({
    cardId: args.cardId,
    ownerPlayerId: args.playerId,
    actionId: args.actionId,
    turnId: args.turnId,
    gameRound: args.gameRound,
    usedAt: args.usedAt,
  });
  const card = visitorItemCardSnapshot(args.cardId);
  const result: VisitorItemUseResultView = {
    pendingUseId: args.pendingUseId,
    cardId: args.cardId,
    cardName:
      card.houseRule?.houseRuleName ??
      card.officialName ??
      args.cardId,
    status: "resolved",
    viewedPower: null,
    answer: null,
    timeOfDespairOutcome: null,
    ventriloquistResult: null,
    suitcaseResult: null,
    cameraResult: args.cameraResult ?? null,
    flashlightResult: args.flashlightResult ?? null,
    crowbarResult: args.crowbarResult ?? null,
    message: args.message,
  };
  assertUniqueStoryObjectState(args.story);
  return result;
}

/**
 * V10 在一次服务器动作中完成房间快照、Mary 判定和全部 Diary 揭示。
 * 检查快照保留在服务器，公开结果只含强制 Mary 公告与 Diary 编号。
 */
export function resolveVentriloquistDollInspection(args: {
  board: BoardState;
  story: StoryState;
  pendingUseId: string;
  actionId: string;
  pendingReplacementId?: string;
}): VisitorItemUseResultView {
  const intent = requireVisitorActionIntent(args.story);
  if (
    intent.action.type !== "useVisitorItem" ||
    intent.action.cardId !== "V10" ||
    intent.action.request.kind !== "ventriloquist-doll"
  ) {
    throw new RuleError(
      "VISITOR_ITEM_ACTION_NOT_DECLARED",
      "当前没有可结算的 Ventriloquist Doll 声明。",
    );
  }
  const { roomId } = intent.action.request;
  const roomShadows = args.board.shadowSlots.filter(
    (slot) => slot.roomId === roomId,
  );
  if (roomShadows.length === 0) {
    throw new RuleError(
      "V10_ROOM_INVALID",
      "Ventriloquist Doll 的目标房间已经不在当前公开地图上。",
    );
  }
  const allTileIds = roomShadows.flatMap(
    (slot) => args.story.slots[slot.shadowId] ?? [],
  );
  const maryCount = allTileIds.filter(
    (tileId) => tileId === DOLL_MARY_TILE_ID,
  ).length;
  if (maryCount > 1) {
    throw new RuleError(
      "DUPLICATE_DOLL_MARY_STATE",
      "目标房间同时出现多张 Doll Mary，服务器拒绝猜测 V10 结果。",
    );
  }

  const shadows: V10InspectionShadowState[] = roomShadows.map((slot) => ({
    shadowId: slot.shadowId,
    roomId: slot.roomId,
    mapTileId: slot.tileId,
    label: slot.label,
    labelVerification: slot.labelVerification,
    tiles: (args.story.slots[slot.shadowId] ?? []).map((tileId) => ({
      tileId,
      faceUp: isTileFaceUp(args.story, tileId),
    })),
  }));
  const diaryTileIds = shadows.flatMap((shadow) =>
    shadow.tiles
      .map((tile) => tile.tileId)
      .filter((tileId) => requireTile(tileId).category === "diary"),
  );
  const diaryNumbers = diaryTileIds
    .map(diaryNumber)
    .filter((number): number is number => number !== null);
  const foundDollMary = maryCount === 1;

  for (const shadow of roomShadows) {
    const diaries = (args.story.slots[shadow.shadowId] ?? []).filter(
      (tileId) => requireTile(tileId).category === "diary",
    );
    for (const diaryId of diaries) {
      revealDiaryTile(
        args.story,
        shadow.shadowId,
        diaryId,
        intent.playerId,
        { replacement: "none" },
      );
    }
  }
  args.story.safeShadowId = findTileShadow(args.story, SAFE_TILE_ID);

  const diaryDescription =
    diaryNumbers.length > 0
      ? `公开揭示 Diary Page ${diaryNumbers.join("、")}`
      : "没有发现 Diary tile";
  const maryAnnouncement = foundDollMary ? "I am Mary!" : null;
  const publicResult: V10PublicResultView = {
    pendingUseId: args.pendingUseId,
    roomId,
    roomName: roomName(roomId),
    status: "resolved",
    maryAnnouncement,
    revealedDiaryTileIds: [...diaryTileIds],
    revealedDiaryNumbers: diaryNumbers,
    replacementRecords: [],
    message: foundDollMary
      ? `Ventriloquist Doll 检查完成：I am Mary!；${diaryDescription}。`
      : `Ventriloquist Doll 检查完成：${diaryDescription}。`,
  };
  const inspection: PendingV10InspectionState = {
    pendingUseId: args.pendingUseId,
    playerId: intent.playerId,
    roomId,
    declarationActionId: intent.actionId,
    resolvedByActionId: args.actionId,
    status: "resolved",
    shadows,
    foundDollMary,
    diaryTileIds,
    publicResult,
  };
  args.story.v10Inspection = inspection;
  const result: VisitorItemUseResultView = {
    pendingUseId: args.pendingUseId,
    cardId: "V10",
    cardName: "Ventriloquist Doll",
    status: "resolved",
    viewedPower: null,
    answer: null,
    timeOfDespairOutcome: null,
    ventriloquistResult: publicResult,
    suitcaseResult: null,
    cameraResult: null,
    flashlightResult: null,
    crowbarResult: null,
    message: publicResult.message,
  };
  args.story.pendingVisitorItemUse = {
    pendingUseId: args.pendingUseId,
    playerId: intent.playerId,
    cardId: "V10",
    declarationActionId: intent.actionId,
    status: "resolved",
    request: structuredClone(intent.action.request),
    trueAnswer: null,
    submittedAnswer: null,
    wasLie: null,
    answeredByActionId: null,
    result,
  };
  if (args.pendingReplacementId && diaryTileIds.length > 0) {
    createPendingReplacement({
      story: args.story,
      pendingReplacementId: args.pendingReplacementId,
      playerId: intent.playerId,
      source: "ventriloquist-doll",
      sourceActionId: intent.actionId,
      roomId,
      stacks: shadows.map((shadow) => ({
        shadowId: shadow.shadowId,
        originalTileIds: shadow.tiles.map((tile) => tile.tileId),
      })),
      removedTileIds: diaryTileIds,
      v10Result: publicResult,
    });
  }
  return result;
}

export function v10InspectionView(
  story: StoryState,
  viewerId: string,
  hakoPlayerId: string,
): V10InspectionView | null {
  const inspection = story.v10Inspection;
  if (!inspection || viewerId !== hakoPlayerId) {
    return null;
  }
  return {
    pendingUseId: inspection.pendingUseId,
    actionId:
      inspection.resolvedByActionId ?? inspection.declarationActionId,
    playerId: inspection.playerId,
    roomId: inspection.roomId,
    roomName: roomName(inspection.roomId),
    status: inspection.status,
    shadows: inspection.shadows.map((shadow) => ({
      ...shadow,
      tiles: shadow.tiles.map((tile) => ({
        ...publicTile(requireTile(tile.tileId)),
        faceUp: tile.faceUp,
      })),
    })),
    foundDollMary: inspection.foundDollMary,
    diaryTiles: inspection.diaryTileIds.map((tileId) => {
      const shadow = inspection.shadows.find((candidate) =>
        candidate.tiles.some((tile) => tile.tileId === tileId),
      );
      const tile = shadow?.tiles.find(
        (candidate) => candidate.tileId === tileId,
      );
      return {
        ...publicTile(requireTile(tileId)),
        faceUp: tile?.faceUp ?? false,
      };
    }),
    maryAnnouncement: inspection.publicResult.maryAnnouncement,
    revealedDiaryTileIds: [
      ...inspection.publicResult.revealedDiaryTileIds,
    ],
    message:
      inspection.status === "resolved"
        ? "箱女已私密查看目标房间全部 Shadow 与真实叠放板块。"
        : "箱女私密房间检查待处理。",
  };
}

export function lastV10PublicResult(
  story: StoryState,
  viewerId: string | null = null,
): V10PublicResultView | null {
  const result = story.v10Inspection?.publicResult;
  if (!result) {
    return null;
  }
  if (
    viewerId === null ||
    viewerId === story.v10Inspection?.playerId
  ) {
    return result;
  }
  return {
    ...result,
    revealedDiaryTileIds: [],
    replacementRecords: [],
  };
}

export function submitVisitorItemAnswer(args: {
  story: StoryState;
  answer: VisitorItemAnswer;
  actionId: string;
  trueAnswer: VisitorItemAnswer;
  p09Active: boolean;
}): VisitorItemUseResultView {
  const pending = args.story.pendingVisitorItemUse;
  if (!pending || pending.status !== "awaiting_hako_answer") {
    throw new RuleError(
      "VISITOR_ITEM_QUESTION_NOT_PENDING",
      "当前没有等待箱女回答的 Visitor Item card 问题。",
    );
  }
  if (
    pending.cardId === "V01" ||
    pending.cardId === "V04" ||
    pending.cardId === "V05" ||
    pending.cardId === "V06" ||
    pending.cardId === "V07" ||
    pending.cardId === "V10" ||
    args.answer.kind !== expectedAnswerKind(pending.cardId)
  ) {
    throw new RuleError(
      "VISITOR_ITEM_ANSWER_TYPE_INVALID",
      "回答类型与当前物品问题不匹配。",
    );
  }
  const matchesTruth = visitorAnswersEqual(args.answer, args.trueAnswer);
  if (!matchesTruth && !args.p09Active) {
    throw new RuleError(
      "FALSE_ANSWER_FORBIDDEN",
      "False Answers 当前没有设置在 Set Power 槽，箱女只能提交真实答案。",
    );
  }
  const wasLie = !matchesTruth;
  const result: VisitorItemUseResultView = {
    pendingUseId: pending.pendingUseId,
    cardId: pending.cardId,
    cardName: visitorItemCardSnapshot(pending.cardId).officialName ?? pending.cardId,
    status: "resolved",
    viewedPower: null,
    answer: structuredClone(args.answer),
    timeOfDespairOutcome: null,
    ventriloquistResult: null,
    suitcaseResult: null,
    cameraResult: null,
    flashlightResult: null,
    crowbarResult: null,
    message:
      pending.cardId === "V02"
        ? "Dowsing Rod 问答已结算。楼层回答只发送给使用者。"
        : "Ouija Board 问答已结算。Yes/No 回答只发送给使用者。",
  };
  pending.status = "resolved";
  pending.trueAnswer = structuredClone(args.trueAnswer);
  pending.submittedAnswer = structuredClone(args.answer);
  pending.wasLie = wasLie;
  pending.answeredByActionId = args.actionId;
  pending.result = result;
  markVisitorActionResolved(args.story);
  return result;
}

export function visitorItemQuestionView(args: {
  story: StoryState;
  viewerId: string;
  hakoPlayerId: string;
  trueAnswer: VisitorItemAnswer | null;
  p09Active: boolean;
}): VisitorItemQuestionView | null {
  const pending = args.story.pendingVisitorItemUse;
  if (
    !pending ||
    pending.status !== "awaiting_hako_answer" ||
    pending.cardId === "V01" ||
    pending.cardId === "V04" ||
    pending.cardId === "V05" ||
    pending.cardId === "V06" ||
    pending.cardId === "V07" ||
    pending.cardId === "V10" ||
    args.viewerId !== args.hakoPlayerId
  ) {
    return null;
  }
  const trueAnswer =
    args.trueAnswer ??
    pending.trueAnswer ??
    (pending.cardId === "V02"
      ? ({ kind: "floor", floor: "first" } satisfies VisitorItemAnswer)
      : ({ kind: "yes-no", value: false } satisfies VisitorItemAnswer));
  const card = visitorItemCardSnapshot(pending.cardId);
  return {
    pendingUseId: pending.pendingUseId,
    cardId: pending.cardId,
    cardName: card.officialName ?? pending.cardId,
    question:
      pending.cardId === "V02"
        ? "On which floor are you located?"
        : `Are you in the ${
            pending.request.kind === "ouija-board"
              ? roomName(pending.request.roomId)
              : "selected"
          }?`,
    answerKind: trueAnswer.kind,
    trueAnswer,
    options: args.p09Active
      ? allAnswersForKind(trueAnswer.kind)
      : [trueAnswer],
    p09Active: args.p09Active,
    canAnswer: true,
    message:
      "该问题只发送给箱女。False Answers 生效时可以选择真话或谎言；其他玩家无法收到真实答案或谎言标记。",
  };
}

export function lastVisitorItemUseView(
  story: StoryState,
  viewerId: string,
): VisitorItemUseResultView | null {
  const pending = story.pendingVisitorItemUse;
  return pending?.playerId === viewerId && pending.status === "resolved"
    ? pending.result
    : null;
}

export function clearVisitorItemUseForPlayer(
  story: StoryState,
  playerId: string,
): void {
  if (story.pendingVisitorItemUse?.playerId === playerId) {
    story.pendingVisitorItemUse = null;
  }
}

function expectedAnswerKind(
  cardId: VisitorItemActionCardId,
): VisitorItemAnswer["kind"] {
  return cardId === "V02" ? "floor" : "yes-no";
}

function allAnswersForKind(
  kind: VisitorItemAnswer["kind"],
): VisitorItemAnswer[] {
  return kind === "floor"
    ? [
        { kind: "floor", floor: "basement" },
        { kind: "floor", floor: "first" },
        { kind: "floor", floor: "second" },
      ]
    : [
        { kind: "yes-no", value: true },
        { kind: "yes-no", value: false },
      ];
}

function visitorAnswersEqual(
  left: VisitorItemAnswer,
  right: VisitorItemAnswer,
): boolean {
  return left.kind === right.kind
    ? left.kind === "floor"
      ? right.kind === "floor" && left.floor === right.floor
      : right.kind === "yes-no" && left.value === right.value
    : false;
}

export function forcedPeekView(
  story: StoryState,
): P06ForcedPeekView | null {
  const forced = story.p06ForcedPeek;
  if (!forced) {
    return null;
  }
  return {
    playerId: forced.playerId,
    roomId: forced.roomId,
    roomName: roomName(forced.roomId),
    source: "P06",
    status: forced.status,
    message:
      forced.status === "pending"
        ? "你的行动被 Open This 中断。必须在自己当前房间选择一个有板块的 Shadow 进行 Peek。"
        : "Open This 强制 Peek 已结算；原声明行动不会执行。",
  };
}

export function declareVisitorAction(
  story: StoryState,
  playerId: string,
  actionId: string,
  action: VisitorDeclaredAction,
  roomId: string,
): VisitorActionIntentState {
  if (story.visitorActionIntent) {
    throw new RuleError(
      "VISITOR_ACTION_ALREADY_DECLARED",
      "当前访客回合已经声明了一个主动作。",
    );
  }
  const intent: VisitorActionIntentState = {
    playerId,
    actionId,
    roomId,
    action: structuredClone(action),
    status: "interrupt-window",
  };
  story.visitorActionIntent = intent;
  story.interruptChain = [];
  story.interruptOriginalActionCancelled = false;
  return intent;
}

export function declineP06Interrupt(story: StoryState): void {
  const intent = requireVisitorActionIntent(story);
  if (intent.status !== "interrupt-window") {
    throw new RuleError(
      "P06_INTERRUPT_WINDOW_CLOSED",
      "当前已不在 Open This 中断窗口。",
    );
  }
  intent.status = "declared";
}

export function interruptVisitorActionWithP06(
  story: StoryState,
): P06ForcedPeekState {
  const intent = requireVisitorActionIntent(story);
  if (intent.status !== "interrupt-window") {
    throw new RuleError(
      "P06_INTERRUPT_WINDOW_CLOSED",
      "当前已不在 Open This 中断窗口。",
    );
  }
  intent.status = "interrupted";
  const forced: P06ForcedPeekState = {
    playerId: intent.playerId,
    roomId: intent.roomId,
    source: "P06",
    status: "pending",
    resolvedByActionId: null,
  };
  story.p06ForcedPeek = forced;
  return forced;
}

export function recordPowerInterrupt(
  story: StoryState,
  cardId: PowerInterruptEntryState["cardId"],
  actionId: string,
): void {
  if (story.interruptChain.some((entry) => entry.cardId === cardId)) {
    throw new RuleError(
      "INTERRUPT_ALREADY_RESOLVED",
      `${cardId} 已经在本次中断链中结算，不能再次使用。`,
    );
  }
  story.interruptChain.push({
    cardId,
    actionId,
    status: "resolved",
  });
}

export function markInterruptOriginalActionCancelled(
  story: StoryState,
): void {
  story.interruptOriginalActionCancelled = true;
}

export function powerInterruptChainView(
  story: StoryState,
): PowerInterruptEntryView[] {
  return story.interruptChain.map((entry) => ({ ...entry }));
}

export function markVisitorActionResolved(story: StoryState): void {
  const intent = requireVisitorActionIntent(story);
  intent.status = "resolved";
}

export function markP06ForcedPeekResolved(
  story: StoryState,
  actionId: string,
): void {
  const intent = requireVisitorActionIntent(story);
  const forced = story.p06ForcedPeek;
  if (
    !forced ||
    forced.status !== "pending" ||
    intent.status !== "interrupted"
  ) {
    throw new RuleError(
      "P06_FORCED_PEEK_NOT_PENDING",
      "当前没有等待处理的 Open This 强制 Peek。",
    );
  }
  forced.status = "resolved";
  forced.resolvedByActionId = actionId;
  intent.status = "resolved";
}

export function visitorItemCards(
  story: StoryState,
  playerId: string,
): VisitorItemCardSnapshot[] {
  return (story.visitorItemCards[playerId] ?? []).map(
    visitorItemCardSnapshot,
  );
}

export function canUseInfraredGoggles(
  story: StoryState,
  playerId: string,
): boolean {
  return (
    (story.visitorItemCards[playerId] ?? []).includes("V13") &&
    story.infraredGoggles.status === "faceup"
  );
}

export function markInfraredGogglesUsed(args: {
  story: StoryState;
  playerId: string;
  turnId: string;
  actionId: string;
}): void {
  if (!canUseInfraredGoggles(args.story, args.playerId)) {
    throw new RuleError(
      "INFRARED_GOGGLES_NOT_USABLE",
      "只能使用自己当前正面朝上的 V13 Infrared Goggles。",
    );
  }
  args.story.infraredGoggles = {
    status: "facedown",
    usedAtTurnId: args.turnId,
    usedAtActionId: args.actionId,
  };
}

export function createPendingInfraredReward(args: {
  story: StoryState;
  pendingPeekId: string;
  playerId: string;
  source: PendingInfraredRewardState["source"];
  sourceActionId: string;
  diaryTileIds: string[];
  portableTileIds?: string[];
  peekResult?: PeekResultView | null;
}): PendingInfraredRewardState | null {
  if (args.story.pendingInfraredReward) {
    throw new RuleError(
      "INFRARED_REWARD_ALREADY_PENDING",
      "已经存在待处理的 Infrared Goggles 奖励。",
    );
  }
  if (args.story.pendingPeek || args.story.pendingSafe) {
    throw new RuleError(
      "PEEK_DECISION_PENDING",
      "V13 奖励必须作为同一 Peek 链的唯一下一步。",
    );
  }
  if (
    args.diaryTileIds.length === 0 ||
    args.story.unusedVisitorItemCardIds.length === 0
  ) {
    return null;
  }
  for (const cardId of args.story.unusedVisitorItemCardIds) {
    visitorItemCardSnapshot(cardId);
  }
  const pending: PendingInfraredRewardState = {
    pendingPeekId: args.pendingPeekId,
    playerId: args.playerId,
    source: args.source,
    sourceActionId: args.sourceActionId,
    diaryTileIds: [...args.diaryTileIds],
    candidateCardIds: [...args.story.unusedVisitorItemCardIds],
    portableTileIds: [...(args.portableTileIds ?? [])],
    peekResult: args.peekResult ? structuredClone(args.peekResult) : null,
  };
  args.story.pendingInfraredReward = pending;
  return pending;
}

export function pendingInfraredRewardView(
  story: StoryState,
  playerId: string,
): PendingInfraredRewardView | null {
  const pending = story.pendingInfraredReward;
  if (!pending || pending.playerId !== playerId) {
    return null;
  }
  return {
    pendingPeekId: pending.pendingPeekId,
    diaryTileIds: [...pending.diaryTileIds],
    diaryNumbers: pending.diaryTileIds
      .map(diaryNumber)
      .filter((number): number is number => number !== null),
    portableTileIds: [...pending.portableTileIds],
    candidates: pending.candidateCardIds.map(visitorItemCardSnapshot),
    message:
      pending.portableTileIds.length > 0
        ? "Infrared Goggles 实际揭示了 Diary。请先取得或放弃一张未使用 Visitor Item card，再处理同一 Peek 的 Portable 组。"
        : "Infrared Goggles 实际揭示了 Diary。请选择一张未使用 Visitor Item card，或放弃取得。",
  };
}

export function takeUnusedVisitorItemCard(args: {
  story: StoryState;
  playerId: string;
  pendingPeekId: string;
  cardId: string;
}): PendingInfraredRewardState {
  const pending = args.story.pendingInfraredReward;
  if (
    !pending ||
    pending.playerId !== args.playerId ||
    pending.pendingPeekId !== args.pendingPeekId
  ) {
    throw new RuleError(
      "INFRARED_REWARD_NOT_PENDING",
      "当前没有由该 V13 Peek 产生的待处理奖励。",
    );
  }
  if (
    !pending.candidateCardIds.includes(args.cardId) ||
    !args.story.unusedVisitorItemCardIds.includes(args.cardId)
  ) {
    throw new RuleError(
      "INFRARED_REWARD_CARD_NOT_AVAILABLE",
      "所选 Visitor Item card 已不在本局的合法未使用池中。",
    );
  }
  if (visitorItemCardOwner(args.story, args.cardId)) {
    throw new RuleError(
      "INFRARED_REWARD_CARD_OWNED",
      "同一条 Visitor Item card 不能同时由玩家持有并留在未使用池中。",
    );
  }
  visitorItemCardSnapshot(args.cardId);
  const resolved = structuredClone(pending);
  args.story.unusedVisitorItemCardIds = (
    args.story.unusedVisitorItemCardIds
  ).filter((cardId) => cardId !== args.cardId);
  args.story.visitorItemCards[args.playerId] = [
    ...(args.story.visitorItemCards[args.playerId] ?? []),
    args.cardId,
  ];
  if (args.cardId === "V13") {
    args.story.infraredGoggles = {
      status: "faceup",
      usedAtTurnId: null,
      usedAtActionId: null,
    };
  }
  args.story.pendingInfraredReward = null;
  assertUniqueStoryObjectState(args.story);
  return resolved;
}

export function declineUnusedVisitorItemCard(args: {
  story: StoryState;
  playerId: string;
  pendingPeekId: string;
}): PendingInfraredRewardState {
  const pending = args.story.pendingInfraredReward;
  if (
    !pending ||
    pending.playerId !== args.playerId ||
    pending.pendingPeekId !== args.pendingPeekId
  ) {
    throw new RuleError(
      "INFRARED_REWARD_NOT_PENDING",
      "当前没有由该 V13 Peek 产生的待处理奖励。",
    );
  }
  const resolved = structuredClone(pending);
  args.story.pendingInfraredReward = null;
  return resolved;
}

export function createPendingReplacement(args: {
  story: StoryState;
  pendingReplacementId: string;
  playerId: string;
  source: PendingReplacementState["source"];
  sourceActionId: string;
  roomId: string;
  stacks: Array<{
    shadowId: string;
    originalTileIds: string[];
  }>;
  removedTileIds: readonly string[];
  peekResult?: PeekResultView | null;
  v10Result?: V10PublicResultView | null;
}): PendingReplacementState | null {
  const story = args.story;
  if (story.pendingReplacement) {
    throw new RuleError(
      "REPLACEMENT_ALREADY_PENDING",
      "同一时间只能处理一个补位待决。",
    );
  }
  if (story.pendingPeek || story.pendingSafe || story.pendingInfraredReward) {
    throw new RuleError(
      "PEEK_DECISION_PENDING",
      "补位必须在 Safe、V13 与 Portable 全部处理后开始。",
    );
  }
  if (args.removedTileIds.length === 0) {
    return null;
  }

  const stackIds = new Set<string>();
  const stackByShadow = new Map<
    string,
    { shadowId: string; originalTileIds: string[] }
  >();
  for (const stack of args.stacks) {
    if (stackIds.has(stack.shadowId)) {
      throw new RuleError(
        "INVALID_REPLACEMENT_STACK",
        "同一补位链不能重复保存同一个 Shadow。",
      );
    }
    if (new Set(stack.originalTileIds).size !== stack.originalTileIds.length) {
      throw new RuleError(
        "INVALID_REPLACEMENT_STACK",
        "补位原始栈不能包含重复板块。",
      );
    }
    stackIds.add(stack.shadowId);
    stackByShadow.set(stack.shadowId, {
      shadowId: stack.shadowId,
      originalTileIds: [...stack.originalTileIds],
    });
  }

  const removed = new Set(args.removedTileIds);
  if (removed.size !== args.removedTileIds.length) {
    throw new RuleError(
      "INVALID_REPLACEMENT_REMOVALS",
      "同一板块不能在一次 Peek 中重复移除。",
    );
  }
  const entries: PendingReplacementEntryState[] = [];
  for (const stack of args.stacks) {
    for (const [originalIndex, tileId] of stack.originalTileIds.entries()) {
      if (!removed.has(tileId)) {
        continue;
      }
      requireTile(tileId);
      entries.push({
        shadowId: stack.shadowId,
        removedTileId: tileId,
        originalIndex,
        status: "pending",
        choice: null,
      });
    }
  }
  if (entries.length !== removed.size) {
    throw new RuleError(
      "INVALID_REPLACEMENT_REMOVALS",
      "补位移除项必须全部来自已保存的原始 Shadow 栈。",
    );
  }

  // 只从实际 Shadow 中移除对象；Empty 与自有板块在逐项选择时才消耗。
  for (const stack of args.stacks) {
    const current = [...(story.slots[stack.shadowId] ?? [])];
    for (const tileId of current) {
      if (removed.has(tileId)) {
        delete story.tileFaceUp[tileId];
      }
    }
    story.slots[stack.shadowId] = current.filter(
      (tileId) => !removed.has(tileId),
    );
    story.faceUp[stack.shadowId] = (
      story.slots[stack.shadowId] ?? []
    ).some((tileId) => isTileFaceUp(story, tileId));
  }

  const firstStack = args.stacks[0];
  if (!firstStack) {
    throw new RuleError(
      "INVALID_REPLACEMENT_STACK",
      "补位状态缺少原始 Shadow 栈。",
    );
  }
  const pending: PendingReplacementState = {
    pendingReplacementId: args.pendingReplacementId,
    playerId: args.playerId,
    source: args.source,
    sourceActionId: args.sourceActionId,
    roomId: args.roomId,
    shadowId: firstStack.shadowId,
    stacks: args.stacks.map((stack) => ({
      shadowId: stack.shadowId,
      originalTileIds: [...stack.originalTileIds],
    })),
    originalTileIds: [...firstStack.originalTileIds],
    entries,
    currentIndex: 0,
    status: "pending",
    peekResult: args.peekResult ? structuredClone(args.peekResult) : null,
    v10Result: args.v10Result ? structuredClone(args.v10Result) : null,
  };
  story.pendingReplacement = pending;
  return pending;
}

function replacementCandidates(
  story: StoryState,
  pending: PendingReplacementState,
): StoryTileSnapshot[] {
  const removedTileIds = new Set(
    pending.entries.map((entry) => entry.removedTileId),
  );
  return (story.carried[pending.playerId] ?? [])
    .filter(
      (tileId) =>
        !removedTileIds.has(tileId) &&
        requireTile(tileId).portable &&
        canVisitorRelinquishTile(story, pending.playerId, tileId),
    )
    .map((tileId) => storyTileSnapshot(tileId));
}

export function pendingReplacementStatusView(
  story: StoryState,
  playerName: (playerId: string) => string,
  playerConnected: (playerId: string) => boolean,
): PendingReplacementStatusView | null {
  const pending = story.pendingReplacement;
  if (!pending) {
    return null;
  }
  const currentStep =
    pending.entries.length === 0
      ? 0
      : Math.min(pending.currentIndex + 1, pending.entries.length);
  const name = playerName(pending.playerId);
  const connected = playerConnected(pending.playerId);
  return {
    waitingPlayerId: pending.playerId,
    waitingPlayerName: name,
    waitingPlayerConnected: connected,
    currentStep,
    totalSteps: pending.entries.length,
    message: connected
      ? `${name} 正在处理补位 ${currentStep} / ${pending.entries.length}。`
      : `等待 ${name} 重连后继续补位 ${currentStep} / ${pending.entries.length}。`,
  };
}

export function pendingReplacementView(
  story: StoryState,
  playerId: string,
  playerName: (id: string) => string,
  playerConnected: (id: string) => boolean,
): PendingReplacementView | null {
  const pending = story.pendingReplacement;
  if (!pending || pending.playerId !== playerId) {
    return null;
  }
  const entry = pending.entries[pending.currentIndex];
  if (!entry || entry.status !== "pending") {
    throw new RuleError(
      "INVALID_REPLACEMENT_STATE",
      "补位当前索引没有待处理项目。",
    );
  }
  const removed = requireTile(entry.removedTileId);
  const candidates = replacementCandidates(story, pending);
  return {
    pendingReplacementId: pending.pendingReplacementId,
    playerId: pending.playerId,
    playerName: playerName(pending.playerId),
    playerConnected: playerConnected(pending.playerId),
    roomId: pending.roomId,
    roomName: roomName(pending.roomId),
    shadowId: entry.shadowId,
    currentStep: pending.currentIndex + 1,
    totalSteps: pending.entries.length,
    removedTileCategory: removed.category,
    emptyAvailable: story.emptyTileIds.length > 0,
    ownTileCandidates: candidates,
    canChooseEmpty: story.emptyTileIds.length > 0,
    canChooseOwnTile: candidates.length > 0,
    canSkip: true,
    message:
      story.emptyTileIds.length > 0
        ? "选择一张 Empty、一张自己持有且可放弃的 Story tile，或明确不补位。"
        : "Empty 已耗尽；可以选择一张自己持有且可放弃的 Story tile，或明确不补位。",
  };
}

export function choosePendingReplacement(args: {
  story: StoryState;
  playerId: string;
  pendingReplacementId: string;
  choice:
    | { kind: "empty" }
    | { kind: "own-tile"; tileId: string }
    | { kind: "none" };
}): {
  completed: boolean;
  currentStep: number;
  totalSteps: number;
} {
  const pending = args.story.pendingReplacement;
  if (
    !pending ||
    pending.playerId !== args.playerId ||
    pending.pendingReplacementId !== args.pendingReplacementId
  ) {
    throw new RuleError(
      "REPLACEMENT_NOT_PENDING",
      "当前没有由你处理的补位待决，或待决 ID 已失效。",
    );
  }
  const entry = pending.entries[pending.currentIndex];
  if (!entry || entry.status !== "pending") {
    throw new RuleError(
      "INVALID_REPLACEMENT_STATE",
      "补位当前索引没有待处理项目。",
    );
  }

  let choice: PendingReplacementChoiceState;
  if (args.choice.kind === "empty") {
    const emptyTileId = args.story.emptyTileIds.shift();
    if (!emptyTileId) {
      throw new RuleError(
        "EMPTY_SUPPLY_UNAVAILABLE",
        "真实 Empty 补给已经耗尽，不能选择 Empty 补位。",
      );
    }
    args.story.tileFaceUp[emptyTileId] = false;
    choice = { kind: "empty", emptyTileId };
  } else if (args.choice.kind === "own-tile") {
    const selectedTileId = args.choice.tileId;
    const carried = [...(args.story.carried[args.playerId] ?? [])];
    const carriedIndex = carried.indexOf(selectedTileId);
    if (carriedIndex < 0) {
      throw new RuleError(
        "REPLACEMENT_TILE_NOT_OWNED",
        "只能使用自己当前持有的一张 Story tile。",
      );
    }
    if (!requireTile(selectedTileId).portable) {
      throw new RuleError(
        "REPLACEMENT_TILE_NOT_LEGAL",
        "该对象不是可作为补位的合法 Story tile。",
      );
    }
    if (
      pending.entries.some(
        (candidate) => candidate.removedTileId === selectedTileId,
      )
    ) {
      throw new RuleError(
        "REPLACEMENT_TILE_JUST_REMOVED",
        "同一次 Peek 刚拿走的板块不能立即用于补位。",
      );
    }
    assertVisitorCanRelinquishTile(
      args.story,
      args.playerId,
      selectedTileId,
    );
    carried.splice(carriedIndex, 1);
    args.story.carried[args.playerId] = carried;
    args.story.tileFaceUp[selectedTileId] = false;
    choice = {
      kind: "own-tile",
      tileId: selectedTileId,
    };
  } else {
    choice = { kind: "none" };
  }

  entry.choice = choice;
  entry.status = "resolved";
  recordReplacementResult(args.story, pending, entry);
  const nextIndex = pending.entries.findIndex(
    (candidate) => candidate.status === "pending",
  );
  pending.currentIndex = nextIndex < 0 ? pending.entries.length : nextIndex;
  const completed = nextIndex < 0;
  if (completed) {
    rebuildReplacementStacks(args.story, pending);
    args.story.pendingReplacement = null;
    const previous = args.story.lastPeek[args.playerId];
    if (previous) {
      args.story.lastPeek[args.playerId] = {
        ...previous,
        message: `${previous.message} 所有被移除板块的补位已处理完毕。`,
      };
    }
  }
  return {
    completed,
    currentStep: Math.min(
      pending.currentIndex + 1,
      pending.entries.length,
    ),
    totalSteps: pending.entries.length,
  };
}

function recordReplacementResult(
  story: StoryState,
  pending: PendingReplacementState,
  entry: PendingReplacementEntryState,
): void {
  if (!entry.choice) {
    return;
  }
  const replacementTileId =
    entry.choice.kind === "empty"
      ? entry.choice.emptyTileId
      : entry.choice.kind === "own-tile"
        ? entry.choice.tileId
        : null;
  const record = {
    removedTileId: entry.removedTileId,
    replacementKind: entry.choice.kind,
    replacementTile: replacementTileId
      ? storyTileSnapshot(replacementTileId)
      : null,
    publiclyOccupiedAfterResolution: entry.choice.kind !== "none",
  };
  const updateResult = (result: PeekResultView): PeekResultView => ({
    ...result,
    results: result.results.map((item) =>
      item.tileId === entry.removedTileId
        ? {
            ...item,
            replacedByEmptyTileId:
              entry.choice?.kind === "empty"
                ? entry.choice.emptyTileId
                : null,
            replacement: structuredClone(record),
          }
        : item,
    ),
  });
  if (pending.peekResult) {
    pending.peekResult = updateResult(pending.peekResult);
  }
  const previous = story.lastPeek[pending.playerId];
  if (previous) {
    story.lastPeek[pending.playerId] = updateResult(previous);
  }
  if (pending.v10Result) {
    pending.v10Result = {
      ...pending.v10Result,
      replacementRecords: [
        ...pending.v10Result.replacementRecords.filter(
          (item) => item.removedTileId !== entry.removedTileId,
        ),
        structuredClone(record),
      ],
    };
    if (story.v10Inspection) {
      story.v10Inspection.publicResult = structuredClone(
        pending.v10Result,
      );
    }
  }
}

function rebuildReplacementStacks(
  story: StoryState,
  pending: PendingReplacementState,
): void {
  for (const stack of pending.stacks) {
    const entriesByIndex = new Map(
      pending.entries
        .filter((entry) => entry.shadowId === stack.shadowId)
        .map((entry) => [entry.originalIndex, entry]),
    );
    const nextTileIds: string[] = [];
    for (const [index, originalTileId] of stack.originalTileIds.entries()) {
      const entry = entriesByIndex.get(index);
      if (!entry) {
        nextTileIds.push(originalTileId);
        continue;
      }
      if (entry.choice?.kind === "empty") {
        nextTileIds.push(entry.choice.emptyTileId);
      } else if (entry.choice?.kind === "own-tile") {
        nextTileIds.push(entry.choice.tileId);
      }
    }
    story.slots[stack.shadowId] = nextTileIds;
    story.faceUp[stack.shadowId] = nextTileIds.some((tileId) =>
      isTileFaceUp(story, tileId),
    );
  }
  story.safeShadowId = findTileShadow(story, SAFE_TILE_ID);
}

export function infraredGogglesView(
  story: StoryState,
  hakoPlayerId: string,
  viewerId: string,
  playerNames: Readonly<Record<string, string>>,
): InfraredGogglesStateView | null {
  const ownerId = visitorItemCardOwner(story, "V13");
  if (!ownerId) {
    return null;
  }
  const stolen = story.hakoStolenItem?.kind === "visitor-item" &&
    story.hakoStolenItem.cardId === "V13";
  if (
    stolen &&
    viewerId !== hakoPlayerId &&
    viewerId !== story.lastP07Interrupt?.interruptedPlayerId
  ) {
    return null;
  }
  return {
    cardId: "V13",
    ownerPlayerId: stolen ? hakoPlayerId : ownerId,
    ownerPlayerName:
      playerNames[stolen ? hakoPlayerId : ownerId] ?? "未知玩家",
    location: stolen ? "hako-stolen-items" : "visitor-item-area",
    status: story.infraredGoggles.status,
    usedAtTurnId: story.infraredGoggles.usedAtTurnId,
    message:
      story.infraredGoggles.status === "facedown"
        ? "Infrared Goggles 已公开翻为背面，不能再次使用。"
        : "Infrared Goggles 正面朝上，可在本人 Peek 前选择使用。",
  };
}

export function suitcaseStateView(
  story: StoryState,
  playerNames: Readonly<Record<string, string>>,
): SuitcaseStateView | null {
  const suitcase = story.suitcaseShadows[0];
  if (!suitcase) {
    return null;
  }
  return {
    suitcaseId: suitcase.suitcaseId,
    roomId: suitcase.roomId,
    roomName: roomName(suitcase.roomId),
    sourcePlayerId: suitcase.sourcePlayerId,
    sourcePlayerName:
      playerNames[suitcase.sourcePlayerId] ?? "一名访客",
    cardId: "V11",
    shadowId: suitcase.shadowId,
    status: "active",
    message:
      "Suitcase 留在该房间下方；房间内新增了一个额外 Shadow。",
  };
}

export function visitorItemCardSnapshot(
  cardId: string,
): VisitorItemCardSnapshot {
  const card = VISITOR_ITEM_CARD_BY_ID.get(cardId);
  if (!card) {
    throw new RuleError(
      "UNKNOWN_VISITOR_ITEM_CARD",
      `未知 Visitor Item card：${cardId}`,
    );
  }
  return {
    id: card.id,
    officialNumber: card.officialNumber,
    officialName: card.officialName,
    officialText: card.officialText,
    group: card.group,
    verification: card.verification,
    ...(card.houseRule
      ? { houseRule: structuredClone(card.houseRule) }
      : {}),
  };
}

/** P07 模式 B 的唯一候选：被中断访客私有携带的可携带故事板块。 */
export function p07RandomStoryTileCandidates(
  story: StoryState,
  playerId: string,
): string[] {
  return [...(story.carried[playerId] ?? [])].filter((tileId) => {
    try {
      return requireTile(tileId).portable;
    } catch {
      return false;
    }
  });
}

/**
 * P07 在调用方已确认 P07 设置与中断窗口后执行。两种模式都先在原状态上
 * 完成所有权、对象类型和全局唯一性校验，再一次性交换 STOLEN ITEMS。
 */
export function resolveP07Steal(
  story: StoryState,
  actionId: string,
  selection: P07StealSelection,
): P07InterruptState {
  const intent = requireVisitorActionIntent(story);
  if (intent.status !== "interrupt-window") {
    throw new RuleError(
      "P07_INTERRUPT_WINDOW_CLOSED",
      "P07 只能在访客行动声明后、原行动结算前使用。",
    );
  }
  assertUniqueStoryObjectState(story);

  let stolen: HakoStolenItemState;
  if (selection.mode === "visitor-item") {
    const cards = story.visitorItemCards[intent.playerId] ?? [];
    if (!cards.includes(selection.cardId)) {
      throw new RuleError(
        "P07_VISITOR_ITEM_NOT_OWNED",
        "只能抢取被中断访客当前持有的 Visitor Item card。",
      );
    }
    visitorItemCardSnapshot(selection.cardId);
    stolen = {
      kind: "visitor-item",
      cardId: selection.cardId,
      faceUp:
        selection.cardId === "V13"
          ? story.infraredGoggles.status === "faceup"
          : false,
    };
  } else {
    const candidates = p07RandomStoryTileCandidates(
      story,
      intent.playerId,
    );
    if (!candidates.includes(selection.tileId)) {
      throw new RuleError(
        "P07_RANDOM_TILE_NOT_LEGAL",
        "只能由服务器从被中断访客当前持有的可携带故事板块中随机抽取。",
      );
    }
    stolen = {
      kind: "story-tile",
      tileId: selection.tileId,
      faceUp: false,
    };
  }

  const returned = story.hakoStolenItem
    ? structuredClone(story.hakoStolenItem)
    : null;
  const nextCards = Object.fromEntries(
    Object.entries(story.visitorItemCards).map(([playerId, cardIds]) => [
      playerId,
      [...cardIds],
    ]),
  );
  const nextCarried = Object.fromEntries(
    Object.entries(story.carried).map(([playerId, tileIds]) => [
      playerId,
      [...tileIds],
    ]),
  );
  const nextTileFaceUp = { ...story.tileFaceUp };

  if (stolen.kind === "visitor-item") {
    nextCards[intent.playerId] = (
      nextCards[intent.playerId] ?? []
    ).filter((cardId) => cardId !== stolen.cardId);
  } else {
    nextCarried[intent.playerId] = (
      nextCarried[intent.playerId] ?? []
    ).filter((tileId) => tileId !== stolen.tileId);
    delete nextTileFaceUp[stolen.tileId];
  }

  if (returned?.kind === "visitor-item") {
    nextCards[intent.playerId] = [
      ...(nextCards[intent.playerId] ?? []),
      returned.cardId,
    ];
  } else if (returned?.kind === "story-tile") {
    nextCarried[intent.playerId] = [
      ...(nextCarried[intent.playerId] ?? []),
      returned.tileId,
    ];
    nextTileFaceUp[returned.tileId] = returned.faceUp;
  }

  story.visitorItemCards = nextCards;
  story.carried = nextCarried;
  story.tileFaceUp = nextTileFaceUp;
  story.hakoStolenItem = stolen;
  if (stolen.kind === "story-tile" && stolen.tileId === DOLL_MARY_TILE_ID) {
    markP08MaryMoved(story);
  }
  intent.status = "interrupted";
  const result: P07InterruptState = {
    actionId,
    interruptedPlayerId: intent.playerId,
    mode: selection.mode,
    stolen,
    returned,
  };
  story.lastP07Interrupt = result;
  assertUniqueStoryObjectState(story);
  return result;
}

export function hakoStolenItemView(
  story: StoryState,
): HakoStolenItemView | null {
  return story.hakoStolenItem
    ? stolenItemView(story.hakoStolenItem)
    : null;
}

export function p07InterruptResultView(
  story: StoryState,
  viewerId: string,
  hakoPlayerId: string,
): P07InterruptResultView | null {
  const result = story.lastP07Interrupt;
  if (!result) {
    return null;
  }
  const canSeeDetails =
    viewerId === hakoPlayerId ||
    viewerId === result.interruptedPlayerId;
  return {
    kind: "P07_I_WANT_HER",
    officialName: "I Want Her",
    status: "resolved",
    interruptedPlayerId: result.interruptedPlayerId,
    originalActionCancelled: true,
    stolenItem: canSeeDetails
      ? stolenItemView(result.stolen)
      : null,
    returnedItem:
      canSeeDetails && result.returned
        ? stolenItemView(result.returned)
        : null,
    message: canSeeDetails
      ? result.returned
        ? "I Want Her 已结算：新抢取对象进入 STOLEN ITEMS，原有对象已交给被中断访客。"
        : "I Want Her 已结算：抢取对象进入 STOLEN ITEMS。"
      : "箱女使用了 I Want Her。被中断访客的原行动取消。",
  };
}

/**
 * P08 只从服务器真实持有区寻找仍存活的 Mary 持有者。
 * 客户端不能提交目标、持有判断或感应结果。
 */
export function findMaryHolderPlayerId(
  story: StoryState,
  visitorOrder: readonly string[],
): string | null {
  assertUniqueStoryObjectState(story);
  const holders = visitorOrder.filter((playerId) =>
    hasCarried(story, playerId, DOLL_MARY_TILE_ID),
  );
  if (holders.length > 1) {
    throw new RuleError(
      "DUPLICATE_DOLL_MARY_STATE",
      "Doll Mary 同时属于多名访客，服务器拒绝猜测 P08 目标。",
    );
  }
  return holders[0] ?? null;
}

/**
 * 第 20 页的一般中断规则返回手牌；P08 卡面的 “Give this” 是更具体的
 * 转移指令。存在 Mary 时由调用方保留本卡并交给接收者；没有 Mary 时
 * 调用方按一般规则把这张中断牌返回箱女手牌。
 */
export function resolveP08MyDearMary(args: {
  story: StoryState;
  actionId: string;
  visitorOrder: readonly string[];
  currentVisitorId: string;
  currentVisitorTurnId: string;
}): P08InterruptResultView {
  const { story } = args;
  if (story.p08Binding) {
    throw new RuleError(
      "P08_BINDING_ALREADY_ACTIVE",
      "My Dear Mary 已经交给一名访客，不能生成第二份绑定。",
    );
  }
  const recipientPlayerId = findMaryHolderPlayerId(
    story,
    args.visitorOrder,
  );
  if (!recipientPlayerId) {
    const result: P08InterruptResultView = {
      kind: "P08_MY_DEAR_MARY",
      officialName: "My Dear Mary",
      status: "resolved",
      outcome: "nothing-happened",
      recipientPlayerId: null,
      cardLocation: "hand",
      originalActionCancelled: false,
      originalActionState: "resumed",
      message:
        "没有仍存活的访客持有 Doll Mary；P08 按 nothing happens 结算并返回箱女手牌，原行动可在重新校验后继续。",
    };
    story.lastP08Interrupt = {
      actionId: args.actionId,
      result,
    };
    return result;
  }

  story.p08Binding = {
    recipientPlayerId,
    maryTileId: DOLL_MARY_TILE_ID,
    cardLocation: "recipient",
    status: "active",
    faceUp: true,
    maryLinkStatus: "held",
    assignedVisitorTurnId: args.currentVisitorTurnId,
    resolvedByActionId: args.actionId,
  };
  const pausesCurrentVisitor = recipientPlayerId === args.currentVisitorId;
  const result: P08InterruptResultView = {
    kind: "P08_MY_DEAR_MARY",
    officialName: "My Dear Mary",
    status: "resolved",
    outcome: "bound",
    recipientPlayerId,
    cardLocation: "recipient",
    originalActionCancelled: false,
    originalActionState: pausesCurrentVisitor
      ? "paused-for-required-noise"
      : "resumed",
    message: pausesCurrentVisitor
      ? "My Dear Mary 已面朝上交给持有 Doll Mary 的访客。该访客已经完成一次有效避噪，还需完成本回合第二次避噪后才能重新声明行动。"
      : "My Dear Mary 已面朝上交给持有 Doll Mary 的访客；当前访客的原行动未被取消，可重新评估后继续。受绑定访客从自己的回合开始必须避开两次声音。",
  };
  story.lastP08Interrupt = {
    actionId: args.actionId,
    result,
  };
  assertUniqueStoryObjectState(story);
  return result;
}

export function p08BindingView(
  story: StoryState,
  currentVisitorId: string | null,
  completedNoiseSuccesses: number,
): P08BindingView | null {
  const binding = story.p08Binding;
  if (!binding) {
    return null;
  }
  const completed =
    binding.status === "active" &&
    binding.recipientPlayerId === currentVisitorId
      ? Math.min(completedNoiseSuccesses, 2)
      : 0;
  return {
    kind: "P08_MY_DEAR_MARY",
    officialName: "My Dear Mary",
    recipientPlayerId: binding.recipientPlayerId,
    maryTileId: binding.maryTileId,
    cardLocation: binding.cardLocation,
    status: binding.status,
    faceUp: true,
    requiredNoiseSuccesses: 2,
    completedNoiseSuccesses: completed,
    maryLinkStatus: binding.maryLinkStatus,
    assignedVisitorTurnId: binding.assignedVisitorTurnId,
    message:
      binding.status === "pending"
        ? "P08 接收者已不再是存活访客，卡牌实体位置与后续效果按 pending 处理，不能自动返回手牌或复制。"
        : binding.maryLinkStatus === "moved-pending"
          ? "Doll Mary 已被 Hako Onna 通过 P07 抢走。P08 不跟随 Mary 移动，仍绑定原接收者；Mary 离开后的官方后续边界标记为 pending。"
          : "该访客受 My Dear Mary 约束：每个自己的回合必须避开两次声音，且不能主动丢弃或转交 Doll Mary。",
  };
}

/** P07 成功抢走 Mary 后明确保留“原访客”绑定，不让 P08 跟随 Mary。 */
export function markP08MaryMoved(story: StoryState): void {
  const binding = story.p08Binding;
  if (!binding || binding.status !== "active") {
    return;
  }
  binding.maryLinkStatus = "moved-pending";
}

/**
 * 重新核对 P08 接收者是否仍存活、是否仍持有 Mary。
 * 死亡清理把卡牌实体位置置为 pending，不推测它返回箱女手牌。
 */
export function reconcileP08Binding(
  story: StoryState,
  aliveVisitorIds: readonly string[],
): void {
  const binding = story.p08Binding;
  if (!binding) {
    return;
  }
  if (!aliveVisitorIds.includes(binding.recipientPlayerId)) {
    binding.status = "pending";
    binding.cardLocation = "pending";
    binding.maryLinkStatus = "removed-pending";
    return;
  }
  binding.status = "active";
  binding.cardLocation = "recipient";
  if (hasCarried(story, binding.recipientPlayerId, DOLL_MARY_TILE_ID)) {
    binding.maryLinkStatus = "held";
  }
}

/** 展示不改变所有权；给予、取得与丢弃统一经过此 P08 Mary 中央保护。 */
export function canVisitorRelinquishTile(
  story: StoryState,
  playerId: string,
  tileId: string,
): boolean {
  return !(
    tileId === DOLL_MARY_TILE_ID &&
    story.p08Binding?.status === "active" &&
    story.p08Binding.recipientPlayerId === playerId
  );
}

export function isFreeActionStoryTile(tileId: string): boolean {
  try {
    return requireTile(tileId).portable;
  } catch {
    return false;
  }
}

export function createWalkieCheckIn(
  story: StoryState,
  args: {
    checkInId: string;
    initiatorPlayerId: string;
    targetPlayerId: string;
    createdAtTurnId: string;
    createdAt: number;
  },
): WalkieCheckInState {
  if (args.initiatorPlayerId === args.targetPlayerId) {
    throw new RuleError(
      "WALKIE_CHECK_IN_SELF",
      "Check In 必须选择另一名仍持有 Walkie Talkie 的访客。",
    );
  }
  if (
    !(story.visitorItemCards[args.initiatorPlayerId] ?? []).includes(
      "V08",
    ) ||
    !(story.visitorItemCards[args.targetPlayerId] ?? []).includes("V08")
  ) {
    throw new RuleError(
      "WALKIE_CHECK_IN_CARD_REQUIRED",
      "Check In 的双方当前都必须持有 Walkie Talkie。",
    );
  }
  if (
    story.walkieCheckIns.some(
      (checkIn) =>
        (checkIn.status === "pending" || checkIn.status === "active") &&
        [checkIn.initiatorPlayerId, checkIn.targetPlayerId].some(
          (playerId) =>
            playerId === args.initiatorPlayerId ||
            playerId === args.targetPlayerId,
        ),
    )
  ) {
    throw new RuleError(
      "WALKIE_CHECK_IN_ALREADY_PENDING",
      "该玩家已有待确认或进行中的 Check In；每名玩家同时最多一个。",
    );
  }
  const checkIn: WalkieCheckInState = {
    checkInId: args.checkInId,
    initiatorPlayerId: args.initiatorPlayerId,
    targetPlayerId: args.targetPlayerId,
    status: "pending",
    createdAtTurnId: args.createdAtTurnId,
    createdAt: args.createdAt,
    acceptedAt: null,
    endedByPlayerId: null,
    messages: [],
    invalidReason: null,
  };
  story.walkieCheckIns.push(checkIn);
  return checkIn;
}

export function requireWalkieCheckIn(
  story: StoryState,
  checkInId: string,
): WalkieCheckInState {
  const checkIn = story.walkieCheckIns.find(
    (candidate) => candidate.checkInId === checkInId,
  );
  if (!checkIn) {
    throw new RuleError(
      "WALKIE_CHECK_IN_NOT_FOUND",
      "该 Walkie Talkie Check In 不存在。",
    );
  }
  return checkIn;
}

export function respondToWalkieCheckIn(
  story: StoryState,
  checkInId: string,
  playerId: string,
  accept: boolean,
  acceptedAt: number,
): WalkieCheckInState {
  const checkIn = requireWalkieCheckIn(story, checkInId);
  if (checkIn.targetPlayerId !== playerId) {
    throw new RuleError(
      "NOT_WALKIE_CHECK_IN_TARGET",
      "只有被邀请的访客可以接受或拒绝 Check In。",
    );
  }
  if (checkIn.status !== "pending") {
    throw new RuleError(
      "WALKIE_CHECK_IN_NOT_PENDING",
      "该 Check In 邀请已经结束或失效。",
    );
  }
  checkIn.status = accept ? "active" : "declined";
  checkIn.acceptedAt = accept ? acceptedAt : null;
  return checkIn;
}

export function cancelWalkieCheckIn(
  story: StoryState,
  checkInId: string,
  playerId: string,
): WalkieCheckInState {
  const checkIn = requireWalkieCheckIn(story, checkInId);
  if (checkIn.initiatorPlayerId !== playerId) {
    throw new RuleError(
      "NOT_WALKIE_CHECK_IN_INITIATOR",
      "只有邀请发起者可以取消待确认 Check In。",
    );
  }
  if (checkIn.status !== "pending") {
    throw new RuleError(
      "WALKIE_CHECK_IN_NOT_PENDING",
      "该 Check In 邀请已经结束或失效。",
    );
  }
  checkIn.status = "cancelled";
  checkIn.endedByPlayerId = playerId;
  return checkIn;
}

export function endWalkieCheckIn(
  story: StoryState,
  checkInId: string,
  playerId: string,
): WalkieCheckInState {
  const checkIn = requireWalkieCheckIn(story, checkInId);
  if (
    playerId !== checkIn.initiatorPlayerId &&
    playerId !== checkIn.targetPlayerId
  ) {
    throw new RuleError(
      "NOT_WALKIE_CHECK_IN_PARTICIPANT",
      "只有 Check In 的两名参与者可以结束会话。",
    );
  }
  if (checkIn.status !== "active") {
    throw new RuleError(
      "WALKIE_CHECK_IN_NOT_ACTIVE",
      "该 Check In 会话当前没有开启。",
    );
  }
  checkIn.status = "ended";
  checkIn.endedByPlayerId = playerId;
  return checkIn;
}

export function sendWalkieMessage(
  story: StoryState,
  checkInId: string,
  playerId: string,
  messageId: string,
  text: string,
  createdAt: number,
): WalkieMessageView {
  const checkIn = requireWalkieCheckIn(story, checkInId);
  if (
    playerId !== checkIn.initiatorPlayerId &&
    playerId !== checkIn.targetPlayerId
  ) {
    throw new RuleError(
      "NOT_WALKIE_CHECK_IN_PARTICIPANT",
      "只有 Check In 的两名参与者可以发送私密消息。",
    );
  }
  if (checkIn.status !== "active") {
    throw new RuleError(
      "WALKIE_CHECK_IN_NOT_ACTIVE",
      "该 Check In 会话当前没有开启。",
    );
  }
  const message: WalkieMessageView = {
    messageId,
    senderPlayerId: playerId,
    text,
    createdAt,
  };
  checkIn.messages.push(message);
  return message;
}

/**
 * 参与者的存活、V08 所有权、房间状态和阶段均以快照时服务器状态为准。
 * 断线本身不销毁邀请或会话；死亡、转 Hakobito、P07 抢卡、Hako 回合和终局会失效。
 */
export function reconcileWalkieCheckIns(
  story: StoryState,
  args: {
    aliveVisitorIds: readonly string[];
    canRemainAvailable: boolean;
  },
): void {
  for (const checkIn of story.walkieCheckIns) {
    if (
      checkIn.status !== "pending" &&
      checkIn.status !== "active"
    ) {
      continue;
    }
    const invalidReason =
      !args.canRemainAvailable
        ? "当前回合阶段不允许 Walkie Talkie Check In。"
        : !args.aliveVisitorIds.includes(checkIn.initiatorPlayerId) ||
            !args.aliveVisitorIds.includes(checkIn.targetPlayerId)
          ? "任一参与者死亡或转为 Hakobito。"
          : !(story.visitorItemCards[checkIn.initiatorPlayerId] ?? []).includes(
                "V08",
              ) ||
              !(story.visitorItemCards[checkIn.targetPlayerId] ?? []).includes(
                "V08",
              )
            ? "任一参与者已不再持有 Walkie Talkie。"
            : null;
    if (!invalidReason) {
      continue;
    }
    checkIn.status = "invalid";
    checkIn.invalidReason = invalidReason;
  }
}

export function walkieCheckInViewForPlayer(
  story: StoryState,
  viewerId: string,
  playerNames: Readonly<Record<string, string>>,
  canUseFreeActionWindow: boolean,
): WalkieCheckInView | null {
  const checkIn = [...story.walkieCheckIns]
    .reverse()
    .find(
      (candidate) =>
        candidate.initiatorPlayerId === viewerId ||
        candidate.targetPlayerId === viewerId,
    );
  if (!checkIn) {
    return null;
  }
  const participantIds = [
    checkIn.initiatorPlayerId,
    checkIn.targetPlayerId,
  ];
  const participants = participantIds.map((playerId) => ({
    playerId,
    displayName: playerNames[playerId] ?? "一名访客",
    visitorItemCards: visitorItemCards(story, playerId),
    storyItems: carriedTiles(story, playerId).filter(
      (tile) => tile.portable,
    ),
  }));
  const available =
    checkIn.status === "pending" || checkIn.status === "active";
  return {
    checkInId: checkIn.checkInId,
    status: checkIn.status,
    initiatorPlayerId: checkIn.initiatorPlayerId,
    targetPlayerId: checkIn.targetPlayerId,
    participants,
    messages: checkIn.messages.map((message) => ({ ...message })),
    canAccept:
      available &&
      canUseFreeActionWindow &&
      checkIn.status === "pending" &&
      viewerId === checkIn.targetPlayerId,
    canDecline:
      available &&
      canUseFreeActionWindow &&
      checkIn.status === "pending" &&
      viewerId === checkIn.targetPlayerId,
    canCancel:
      available &&
      canUseFreeActionWindow &&
      checkIn.status === "pending" &&
      viewerId === checkIn.initiatorPlayerId,
    canEnd:
      available &&
      canUseFreeActionWindow &&
      checkIn.status === "active",
    canSend:
      available &&
      canUseFreeActionWindow &&
      checkIn.status === "active",
    message:
      checkIn.status === "pending"
        ? viewerId === checkIn.targetPlayerId
          ? "另一名 Walkie Talkie 持有者邀请你进行私密 Check In。接受后只会向双方展示合法持有物。"
          : "等待目标访客接受或拒绝 Check In。"
        : checkIn.status === "active"
          ? "私密 Check In 已开启。双方的合法持有物与短文本消息只在本会话中可见。"
          : checkIn.status === "declined"
            ? "目标访客拒绝了 Check In；所有权没有改变。"
            : checkIn.status === "cancelled"
              ? "发起者取消了 Check In；所有权没有改变。"
              : checkIn.status === "ended"
                ? "Check In 已结束；历史消息仅保留给两名参与者。"
                : checkIn.invalidReason ??
                  "Check In 已失效；所有权没有改变。",
  };
}

export function addKnownTile(
  story: StoryState,
  args: {
    tileId: string;
    knownByPlayerId: string;
    ownerPlayerId: string;
    shownByPlayerId: string;
    roomId: string;
    turnId: string;
  },
): void {
  if (!isFreeActionStoryTile(args.tileId)) {
    throw new RuleError(
      "FREE_ACTION_TILE_NOT_ALLOWED",
      "该对象不是访客可主动展示或转交的 Story tile。",
    );
  }
  story.freeActionKnowledge = story.freeActionKnowledge.filter(
    (entry) =>
      !(
        entry.knownByPlayerId === args.knownByPlayerId &&
        entry.tileId === args.tileId
      ),
  );
  story.freeActionKnowledge.push({ ...args });
}

export function knownTileViews(
  story: StoryState,
  viewerId: string,
): KnownTileView[] {
  return story.freeActionKnowledge
    .filter((entry) => entry.knownByPlayerId === viewerId)
    .flatMap((entry) => {
      try {
        return [
          {
            tile: storyTileSnapshot(entry.tileId),
            ownerPlayerId: findCarriedOwner(story, entry.tileId),
            shownByPlayerId: entry.shownByPlayerId,
            roomId: entry.roomId,
            roomName: roomName(entry.roomId),
            turnId: entry.turnId,
          },
        ];
      } catch {
        return [];
      }
    });
}

export function createFreeActionOffer(
  story: StoryState,
  args: {
    offerId: string;
    kind: FreeActionOfferKind;
    fromPlayerId: string;
    toPlayerId: string;
    initiatedByPlayerId: string;
    tileId: string;
    roomId: string;
    currentTurnId: string;
    createdAt: number;
  },
): FreeActionOfferState {
  if (
    story.freeActionOffers.some(
      (offer) =>
        offer.status === "pending" && offer.tileId === args.tileId,
    )
  ) {
    throw new RuleError(
      "FREE_ACTION_OFFER_ALREADY_PENDING",
      "该板块已经有一个待确认的给予或取得请求。",
    );
  }
  const offer: FreeActionOfferState = {
    offerId: args.offerId,
    kind: args.kind,
    fromPlayerId: args.fromPlayerId,
    toPlayerId: args.toPlayerId,
    initiatedByPlayerId: args.initiatedByPlayerId,
    tileId: args.tileId,
    roomId: args.roomId,
    createdAtTurnId: args.currentTurnId,
    createdAt: args.createdAt,
    status: "pending",
  };
  story.freeActionOffers.push(offer);
  return offer;
}

export function requireFreeActionOffer(
  story: StoryState,
  offerId: string,
): FreeActionOfferState {
  const offer = story.freeActionOffers.find(
    (candidate) => candidate.offerId === offerId,
  );
  if (!offer) {
    throw new RuleError(
      "FREE_ACTION_OFFER_NOT_FOUND",
      "该板块交换请求不存在。",
    );
  }
  if (offer.status !== "pending") {
    throw new RuleError(
      "FREE_ACTION_OFFER_NOT_PENDING",
      "该板块交换请求已经结束或失效。",
    );
  }
  return offer;
}

export function respondToFreeActionOffer(
  story: StoryState,
  offerId: string,
  respondingPlayerId: string,
  accept: boolean,
): FreeActionOfferState {
  const offer = requireFreeActionOffer(story, offerId);
  const responderId =
    offer.kind === "offer" ? offer.toPlayerId : offer.fromPlayerId;
  if (respondingPlayerId !== responderId) {
    throw new RuleError(
      "NOT_FREE_ACTION_RESPONDER",
      "只有该请求指定的回应者可以接受或拒绝。",
    );
  }
  if (!accept) {
    offer.status = "declined";
    return offer;
  }
  transferCarriedTile(
    story,
    offer.fromPlayerId,
    offer.toPlayerId,
    offer.tileId,
  );
  offer.status = "accepted";
  addKnownTile(story, {
    tileId: offer.tileId,
    knownByPlayerId: offer.toPlayerId,
    ownerPlayerId: offer.toPlayerId,
    shownByPlayerId: offer.initiatedByPlayerId,
    roomId: offer.roomId,
    turnId: offer.createdAtTurnId,
  });
  assertUniqueStoryObjectState(story);
  return offer;
}

export function cancelFreeActionOffer(
  story: StoryState,
  offerId: string,
  playerId: string,
): FreeActionOfferState {
  const offer = requireFreeActionOffer(story, offerId);
  if (offer.initiatedByPlayerId !== playerId) {
    throw new RuleError(
      "NOT_FREE_ACTION_INITIATOR",
      "只有发起该请求的访客可以取消。",
    );
  }
  offer.status = "cancelled";
  return offer;
}

/**
 * 移动、死亡、P07 抢取或 P08 Mary 锁定时，服务器快照会调用此函数。
 * 断线本身不永久作废请求，但断线者不能完成回应。
 */
export function reconcileFreeActionOffers(
  story: StoryState,
  args: {
    aliveVisitorIds: readonly string[];
    positions: Record<string, string>;
    canRemainPending?: boolean;
  },
): void {
  for (const offer of story.freeActionOffers) {
    if (offer.status !== "pending") {
      continue;
    }
    const invalid =
      args.canRemainPending === false ||
      !args.aliveVisitorIds.includes(offer.fromPlayerId) ||
      !args.aliveVisitorIds.includes(offer.toPlayerId) ||
      args.positions[offer.fromPlayerId] !== offer.roomId ||
      args.positions[offer.toPlayerId] !== offer.roomId ||
      !(story.carried[offer.fromPlayerId] ?? []).includes(offer.tileId) ||
      !canVisitorRelinquishTile(
        story,
        offer.fromPlayerId,
        offer.tileId,
      );
    if (invalid) {
      offer.status = "invalid";
      story.lastFreeAction = {
        kind: "invalid",
        actorPlayerId: offer.fromPlayerId,
        counterpartyPlayerId: offer.toPlayerId,
        roomId: offer.roomId,
        roomName: roomName(offer.roomId),
        shadowId: null,
        message: "板块交换请求因参与者状态、房间、所有权或 P08 锁定变化而失效。",
      };
    }
  }
}

export function discardFreeActionTile(
  story: StoryState,
  playerId: string,
  tileId: string,
  shadowId: string,
): void {
  const carried = [...(story.carried[playerId] ?? [])];
  const tileIndex = carried.indexOf(tileId);
  if (tileIndex < 0) {
    throw new RuleError(
      "FREE_ACTION_TILE_NOT_OWNED",
      "只能丢弃自己当前携带的 Story tile。",
    );
  }
  if (!isFreeActionStoryTile(tileId)) {
    throw new RuleError(
      "FREE_ACTION_TILE_NOT_ALLOWED",
      "该对象不能通过免费行动丢弃。",
    );
  }
  assertVisitorCanRelinquishTile(story, playerId, tileId);
  carried.splice(tileIndex, 1);
  story.carried[playerId] = carried;
  story.slots[shadowId] = [tileId];
  story.faceUp[shadowId] = false;
  story.tileFaceUp[tileId] = false;
  assertUniqueStoryObjectState(story);
}

export function assertVisitorCanRelinquishTile(
  story: StoryState,
  playerId: string,
  tileId: string,
): void {
  if (!canVisitorRelinquishTile(story, playerId, tileId)) {
    throw new RuleError(
      "P08_MARY_LOCKED",
      "My Dear Mary 生效期间，接收者不能主动丢弃或转交 Doll Mary。",
    );
  }
}

export function clearVisitorActionState(
  story: StoryState,
  options: { preserveInterruptChain?: boolean } = {},
): void {
  story.visitorActionIntent = null;
  story.p06ForcedPeek = null;
  story.interruptOriginalActionCancelled = false;
  if (!options.preserveInterruptChain) {
    story.interruptChain = [];
  }
}

export function createHakoMovePreview(
  board: BoardState,
  story: StoryState,
  roomId: string,
  legalRoomIds?: readonly string[],
): HakoMovePreview {
  const currentShadow = story.hakoShadowId;
  if (!currentShadow || !board.hakoRoomId) {
    throw new RuleError(
      "HAKO_START_NOT_READY",
      "箱女的秘密起始位置尚未设置。",
    );
  }
  if (!(story.slots[currentShadow] ?? []).includes(HAKO_TILE_ID)) {
    throw new RuleError(
      "HAKO_TILE_MISSING",
      "箱女权威 Shadow 中没有 Hako Onna 板块。",
    );
  }
  return createEnemyMovePreview(
    board,
    story,
    board.hakoRoomId,
    currentShadow,
    roomId,
    legalRoomIds,
  );
}

/**
 * P04 官方正文允许箱女查看任意一个房间的全部板块。
 * 本函数只构造私有预览，不写入板块、朝向或角色位置。
 */
export function createP04RoomPreview(
  board: BoardState,
  story: StoryState,
  roomId: string,
): P04RoomPreview {
  const roomSlots = board.shadowSlots.filter(
    (slot) => slot.roomId === roomId,
  );
  if (roomSlots.length === 0) {
    throw new RuleError(
      "INVALID_P04_ROOM",
      "必须选择一个当前地图上的房间。",
    );
  }
  return {
    roomId,
    roomName: roomName(roomId),
    shadows: roomSlots.map((slot) => ({
      shadowId: slot.shadowId,
      roomId: slot.roomId,
      mapTileId: slot.tileId,
      label: slot.label,
      labelVerification: slot.labelVerification,
      tiles: (story.slots[slot.shadowId] ?? []).map((tileId) => ({
        tile: publicTile(requireTile(tileId)),
        sourceShadowId: slot.shadowId,
        faceUp: isTileFaceUp(story, tileId),
        legalTargetShadowIds: roomSlots
          .filter((target) => target.shadowId !== slot.shadowId)
          .map((target) => target.shadowId),
      })),
    })),
  };
}

/**
 * 在同房间内原子重排 P04 所见板块，并把选中的正面板块翻回背面。
 * 所有校验均针对事务开始时的快照；函数成功返回前不会暴露半写入状态。
 */
export function applyP04Rearrange(
  board: BoardState,
  story: StoryState,
  selection: P04RearrangeSelection,
): void {
  const roomSlots = board.shadowSlots.filter(
    (slot) => slot.roomId === selection.roomId,
  );
  if (roomSlots.length === 0) {
    throw new RuleError(
      "INVALID_P04_ROOM",
      "必须选择一个当前地图上的房间。",
    );
  }
  const roomShadowIds = new Set(
    roomSlots.map((slot) => slot.shadowId),
  );
  const originalTilesByShadow = new Map(
    roomSlots.map((slot) => [
      slot.shadowId,
      [...(story.slots[slot.shadowId] ?? [])],
    ]),
  );
  const roomTileIds = [...originalTilesByShadow.values()].flat();
  const roomTileSet = new Set(roomTileIds);
  const orientation = new Map(
    roomTileIds.map((tileId) => [
      tileId,
      isTileFaceUp(story, tileId),
    ]),
  );
  const movedTileIds = new Set<string>();
  const normalizedMoves: P04MoveSelection[] = [];

  for (const move of selection.moves) {
    if (
      !roomShadowIds.has(move.sourceShadowId) ||
      !roomShadowIds.has(move.targetShadowId)
    ) {
      throw new RuleError(
        "P04_MOVE_OUTSIDE_ROOM",
        "板块来源和目标 Shadow 必须属于 P04 选定的同一房间。",
      );
    }
    if (move.sourceShadowId === move.targetShadowId) {
      throw new RuleError(
        "P04_TARGET_NOT_DIFFERENT",
        "移动目标必须是与来源不同的 Shadow。",
      );
    }
    if (
      !(originalTilesByShadow.get(move.sourceShadowId) ?? []).includes(
        move.tileId,
      )
    ) {
      throw new RuleError(
        "P04_TILE_NOT_IN_SOURCE",
        "指定板块不在该来源 Shadow 中。",
      );
    }
    if (movedTileIds.has(move.tileId)) {
      throw new RuleError(
        "P04_TILE_MOVED_TWICE",
        "同一板块不能在同一个 P04 批次中移动两次。",
      );
    }
    movedTileIds.add(move.tileId);
    normalizedMoves.push({ ...move });
  }

  const flippedTileIds = new Set<string>();
  for (const tileId of selection.flipFaceDown) {
    if (flippedTileIds.has(tileId)) {
      throw new RuleError(
        "P04_DUPLICATE_FLIP",
        "同一板块不能在同一个 P04 批次中翻面两次。",
      );
    }
    if (!roomTileSet.has(tileId) || !orientation.get(tileId)) {
      throw new RuleError(
        "INVALID_P04_FLIP_TARGET",
        "只能翻回所选房间中当前正面朝上的板块。",
      );
    }
    flippedTileIds.add(tileId);
  }

  const nextSlots = Object.fromEntries(
    Object.entries(story.slots).map(([shadowId, tileIds]) => [
      shadowId,
      [...tileIds],
    ]),
  );
  for (const shadowId of roomShadowIds) {
    nextSlots[shadowId] = (nextSlots[shadowId] ?? []).filter(
      (tileId) => !movedTileIds.has(tileId),
    );
  }
  for (const move of normalizedMoves) {
    nextSlots[move.targetShadowId] = [
      ...(nextSlots[move.targetShadowId] ?? []),
      move.tileId,
    ];
  }
  for (const tileId of flippedTileIds) {
    orientation.set(tileId, false);
  }

  const allTileIds = Object.values(nextSlots).flat();
  if (new Set(allTileIds).size !== allTileIds.length) {
    throw new RuleError(
      "P04_DUPLICATE_TILE_STATE",
      "P04 重排后出现了重复板块，操作未提交。",
    );
  }
  const findInNextSlots = (tileId: string): string | null =>
    (
      Object.entries(nextSlots).find(([, tileIds]) =>
        tileIds.includes(tileId),
      )?.[0] ?? null
    );
  const hakoShadowId = findInNextSlots(HAKO_TILE_ID);
  if (!hakoShadowId) {
    throw new RuleError(
      "P04_HAKO_TILE_MISSING",
      "P04 重排后找不到唯一的 Hako Onna 板块，操作未提交。",
    );
  }
  const hakoSlot = board.shadowSlots.find(
    (slot) => slot.shadowId === hakoShadowId,
  );
  if (!hakoSlot) {
    throw new RuleError(
      "P04_HAKO_POSITION_INCONSISTENT",
      "P04 重排后的 Hako Onna 位置不在当前地图上。",
    );
  }
  const hakobitoPositions = Object.values(story.hakobitoByPlayer)
    .filter((record) => record.status === "active")
    .map((record) => {
      const shadowId = findInNextSlots(record.tileId);
      const slot = board.shadowSlots.find(
        (candidate) => candidate.shadowId === shadowId,
      );
      if (!slot) {
        throw new RuleError(
          "P04_HAKOBITO_TILE_MISSING",
          "P04 重排后无法同步 Hakobito 的真实位置，操作未提交。",
        );
      }
      return { record, slot };
    });

  const nextFaceUp = { ...story.faceUp };
  const nextTileFaceUp = { ...story.tileFaceUp };
  for (const [tileId, faceUp] of orientation) {
    nextTileFaceUp[tileId] = faceUp;
  }
  for (const shadowId of roomShadowIds) {
    nextFaceUp[shadowId] = (nextSlots[shadowId] ?? []).some(
      (tileId) => orientation.get(tileId) ?? false,
    );
  }

  story.slots = nextSlots;
  story.faceUp = nextFaceUp;
  story.tileFaceUp = nextTileFaceUp;
  story.safeShadowId = findTileShadow(story, SAFE_TILE_ID);
  story.bonesShadowId = findTileShadow(story, BONES_TILE_ID);
  story.hakoShadowId = hakoShadowId;
  board.hakoRoomId = hakoSlot.roomId;
  for (const { record, slot } of hakobitoPositions) {
    record.shadowId = slot.shadowId;
    record.roomId = slot.roomId;
  }
}

export function createHakobitoMovePreview(
  board: BoardState,
  story: StoryState,
  playerId: string,
  roomId: string,
): HakobitoMovePreview {
  const record = requireHakobito(story, playerId);
  assertHakobitoActive(record);
  const currentSlot = board.shadowSlots.find(
    (slot) => slot.shadowId === record.shadowId,
  );
  if (
    !currentSlot ||
    currentSlot.roomId !== record.roomId ||
    !(story.slots[record.shadowId] ?? []).includes(record.tileId)
  ) {
    throw new RuleError(
      "HAKOBITO_POSITION_INCONSISTENT",
      "Hakobito 记录与 Shadow 中的真实板块不一致。",
    );
  }
  return createEnemyMovePreview(
    board,
    story,
    record.roomId,
    record.shadowId,
    roomId,
  );
}

function createEnemyMovePreview(
  board: BoardState,
  story: StoryState,
  currentRoomId: string,
  currentShadowId: string,
  roomId: string,
  allowedRoomIds?: readonly string[],
): HakoMovePreview {
  const legalRoomIds = allowedRoomIds
    ? [...allowedRoomIds]
    : connectedRoomIds(board, currentRoomId);
  if (!legalRoomIds.includes(roomId)) {
    throw new RuleError(
      "ENEMY_ROOM_NOT_CONNECTED",
      "只能查看同房间或通过门、内部门、楼梯直接相连的房间。",
    );
  }
  const shadows = board.shadowSlots
    .filter((slot) => slot.roomId === roomId)
    .map((slot) => {
      const tileIds = story.slots[slot.shadowId] ?? [];
      return {
        shadowId: slot.shadowId,
        roomId: slot.roomId,
        tiles: tileIds.map((tileId) => publicTile(requireTile(tileId))),
        faceUp: story.faceUp[slot.shadowId] ?? false,
      };
    });
  return {
    roomId,
    currentRoomId,
    currentShadowId,
    legalRoomIds,
    shadows,
  };
}

export function hakoTurnView(
  board: BoardState,
  story: StoryState,
  options: {
    legalRoomIds?: readonly string[];
    moveLimit?: number;
  } = {},
): Omit<HakoTurnView, "power"> {
  if (!board.hakoRoomId || !story.hakoShadowId) {
    throw new RuleError(
      "HAKO_START_NOT_READY",
      "箱女的秘密起始位置尚未设置。",
    );
  }
  const legalRoomIds = options.legalRoomIds
    ? [...options.legalRoomIds]
    : connectedRoomIds(board, board.hakoRoomId);
  const moveLimit = options.moveLimit ?? 1;
  const canMove =
    !story.hakoMoveFinished && story.hakoMovesUsed < moveLimit;
  const allHakobitoReady = isAllHakobitoReady(story);
  const preview = story.hakoPreviewRoomId
    ? createHakoMovePreview(
        board,
        story,
        story.hakoPreviewRoomId,
        legalRoomIds,
      )
    : null;
  return {
    currentRoomId: board.hakoRoomId,
    currentShadowId: story.hakoShadowId,
    locationTiles: story.locationTiles.map((entry) => ({
      tile: publicTile(requireTile(entry.tileId)),
      faceUp: entry.faceUp,
    })),
    legalRoomIds,
    canMove,
    moveUsed: story.hakoMovesUsed > 0,
    movesUsed: story.hakoMovesUsed,
    moveLimit,
    hakoMoveFinished: story.hakoMoveFinished,
    allowedActions: [
      ...(canMove
        ? ["hako.move.preview", "hako.move"]
        : []),
      ...(allHakobitoReady ? ["turn.endHakoOnna"] : []),
    ],
    preview,
    p04Preview: null,
    allHakobitoReady,
  };
}

export function hakobitoTurnView(
  board: BoardState,
  story: StoryState,
  playerId: string,
  movementOpen = true,
): HakobitoTurnView | null {
  const record = story.hakobitoByPlayer[playerId];
  if (!record) {
    return null;
  }
  if (record.status === "eliminated") {
    return {
      playerId,
      tileId: record.tileId,
      status: "eliminated",
      eliminatedAt: record.eliminatedAt,
      eliminatedAtRound: record.eliminatedAtRound,
      eliminatedByActionId: record.eliminatedByActionId,
      eliminatedByItemId: record.eliminatedByItemId,
      message:
        "你的 Hakobito 已被危险物品消除。本轮无可用动作；你仍然跟随箱女阵营胜负。",
      currentRoomId: record.roomId,
      currentShadowId: record.shadowId,
      legalRoomIds: [],
      canMove: false,
      moveUsed: true,
      ready: true,
      allowedActions: [],
      preview: null,
    };
  }
  const currentRoomId = record.roomId;
  const currentShadowId = record.shadowId;
  const canMove = movementOpen && !record.moveUsed && !record.ready;
  const preview = record.previewRoomId
    ? createHakobitoMovePreview(
        board,
        story,
        playerId,
        record.previewRoomId,
      )
    : null;
  return {
    playerId,
    tileId: record.tileId,
    status: "active",
    eliminatedAt: null,
    eliminatedAtRound: null,
    eliminatedByActionId: null,
    eliminatedByItemId: null,
    message: "",
    currentRoomId,
    currentShadowId,
    legalRoomIds: connectedRoomIds(board, currentRoomId),
    canMove,
    moveUsed: record.moveUsed,
    ready: record.ready,
    allowedActions: canMove
      ? [
          "hakobito.move.preview",
          "hakobito.move",
          "hakobito.finish",
        ]
      : [],
    preview,
  };
}

export function isAllHakobitoReady(story: StoryState): boolean {
  return Object.values(story.hakobitoByPlayer).every(
    (record) => record.status === "eliminated" || record.ready,
  );
}

export function moveHakoOnna(
  board: BoardState,
  story: StoryState,
  selection: HakoMoveSelection,
  options: {
    legalRoomIds?: readonly string[];
    moveLimit?: number;
  } = {},
): void {
  if (!board.hakoRoomId || !story.hakoShadowId) {
    throw new RuleError(
      "HAKO_START_NOT_READY",
      "箱女的秘密起始位置尚未设置。",
    );
  }
  const moveLimit = options.moveLimit ?? 1;
  if (story.hakoMoveFinished || story.hakoMovesUsed >= moveLimit) {
    throw new RuleError(
      "HAKO_MOVE_ALREADY_USED",
      "本次箱女回合的移动次数已经用完。",
    );
  }
  const result = moveEnemyTile(
    board,
    story,
    {
      tileId: HAKO_TILE_ID,
      currentRoomId: board.hakoRoomId,
      currentShadowId: story.hakoShadowId,
      locationTiles: story.locationTiles,
      previewRoomId: story.hakoPreviewRoomId,
    },
    selection,
    "HAKO",
    options.legalRoomIds,
  );
  story.locationTiles = result.locationTiles;
  story.hakoShadowId = result.shadowId;
  board.hakoRoomId = result.roomId;
  story.hakoMoveUsed = true;
  story.hakoMovesUsed += 1;
  story.hakoPreviewRoomId = null;
}

export function moveHakobito(
  board: BoardState,
  story: StoryState,
  playerId: string,
  selection: HakobitoMoveSelection,
): void {
  const record = requireHakobito(story, playerId);
  assertHakobitoActive(record);
  if (record.moveUsed || record.ready) {
    throw new RuleError(
      "HAKOBITO_ACTION_COMPLETE",
      "本次箱女回合的 Hakobito 行动已经完成。",
    );
  }
  const result = moveEnemyTile(
    board,
    story,
    {
      tileId: record.tileId,
      currentRoomId: record.roomId,
      currentShadowId: record.shadowId,
      locationTiles: record.locationTiles,
      previewRoomId: record.previewRoomId,
    },
    selection,
    "HAKOBITO",
  );
  record.locationTiles = result.locationTiles;
  record.shadowId = result.shadowId;
  record.roomId = result.roomId;
  record.moveUsed = true;
  record.ready = true;
  record.previewRoomId = null;
}

export function finishHakobitoTurn(
  story: StoryState,
  playerId: string,
): void {
  const record = requireHakobito(story, playerId);
  assertHakobitoActive(record);
  if (record.ready) {
    return;
  }
  record.ready = true;
  record.previewRoomId = null;
}

export function setHakoPreviewRoom(story: StoryState, roomId: string): void {
  story.hakoPreviewRoomId = roomId;
}

export function clearHakoPreview(story: StoryState): void {
  story.hakoPreviewRoomId = null;
}

export function setHakobitoPreviewRoom(
  story: StoryState,
  playerId: string,
  roomId: string,
): void {
  const record = requireHakobito(story, playerId);
  assertHakobitoActive(record);
  record.previewRoomId = roomId;
}

export function clearHakobitoPreview(
  story: StoryState,
  playerId: string,
): void {
  const record = requireHakobito(story, playerId);
  assertHakobitoActive(record);
  record.previewRoomId = null;
}

export function resetHakoMoveState(story: StoryState): void {
  story.hakoMoveUsed = false;
  story.hakoMovesUsed = 0;
  story.hakoMoveFinished = false;
  story.hakoPreviewRoomId = null;
  for (const record of Object.values(story.hakobitoByPlayer)) {
    if (record.status === "eliminated") {
      continue;
    }
    record.moveUsed = false;
    record.ready = false;
    record.previewRoomId = null;
  }
}

function moveEnemyTile(
  board: BoardState,
  story: StoryState,
  context: EnemyMoveContext,
  selection: HakoMoveSelection,
  errorPrefix: "HAKO" | "HAKOBITO",
  allowedRoomIds?: readonly string[],
): EnemyMoveResult {
  const legalRoomIds = allowedRoomIds
    ? [...allowedRoomIds]
    : connectedRoomIds(board, context.currentRoomId);
  if (!legalRoomIds.includes(selection.roomId)) {
    throw new RuleError(
      `${errorPrefix}_ROOM_NOT_CONNECTED`,
      "只能移动到同房间或通过门、内部门、楼梯直接相连的房间。",
    );
  }
  if (context.previewRoomId !== selection.roomId) {
    throw new RuleError(
      `${errorPrefix}_PREVIEW_REQUIRED`,
      "必须先查看目标房间的 Shadow，才能完成移动。",
    );
  }
  const currentSlot = board.shadowSlots.find(
    (slot) => slot.shadowId === context.currentShadowId,
  );
  if (!currentSlot || currentSlot.roomId !== context.currentRoomId) {
    throw new RuleError(
      `${errorPrefix}_POSITION_INCONSISTENT`,
      "角色记录与当前 Shadow 房间不一致。",
    );
  }
  const currentTiles = story.slots[currentSlot.shadowId] ?? [];
  if (!currentTiles.includes(context.tileId)) {
    throw new RuleError(
      `${errorPrefix}_TILE_MISSING`,
      "当前 Shadow 中没有对应的敌人板块。",
    );
  }
  const targetSlot = board.shadowSlots.find(
    (slot) => slot.shadowId === selection.shadowId,
  );
  if (!targetSlot || targetSlot.roomId !== selection.roomId) {
    throw new RuleError(
      `${errorPrefix}_SHADOW_NOT_IN_ROOM`,
      "目标 Shadow 不属于所选房间。",
    );
  }

  const flipSet = new Set(selection.flipFaceDown);
  for (const tileId of flipSet) {
    const tileSlot = board.shadowSlots.find(
      (slot) =>
        slot.roomId === selection.roomId &&
        (story.slots[slot.shadowId] ?? []).includes(tileId),
    );
    if (!tileSlot || !isTileFaceUp(story, tileId)) {
      throw new RuleError(
        `INVALID_${errorPrefix}_FLIP_TARGET`,
        "只能翻回目标房间中当前正面朝上的板块。",
      );
    }
  }

  // 全部校验完成后复制状态并一次性写入。
  const nextSlots = Object.fromEntries(
    Object.entries(story.slots).map(([shadowId, tileIds]) => [
      shadowId,
      [...tileIds],
    ]),
  );
  const nextFaceUp = { ...story.faceUp };
  const nextTileFaceUp = { ...story.tileFaceUp };
  for (const tileId of flipSet) {
    const tileSlot = board.shadowSlots.find((slot) =>
      nextSlots[slot.shadowId]?.includes(tileId),
    );
    if (tileSlot) {
      nextFaceUp[tileSlot.shadowId] = false;
    }
  }

  const currentRemaining = currentTiles.filter(
    (tileId) => tileId !== context.tileId,
  );
  const returnedLocationIds = context.locationTiles.map(
    (tile) => tile.tileId,
  );
  const currentAfterLocationReturn =
    currentSlot.shadowId === targetSlot.shadowId
      ? [...currentRemaining, ...returnedLocationIds]
      : currentRemaining;

  if (currentSlot.shadowId !== targetSlot.shadowId) {
    nextSlots[currentSlot.shadowId] = [
      ...currentRemaining,
      ...returnedLocationIds,
    ];
    nextFaceUp[currentSlot.shadowId] =
      context.locationTiles.some((tile) => tile.faceUp);
  }

  const targetSource =
    currentSlot.shadowId === targetSlot.shadowId
      ? currentAfterLocationReturn
      : [...(nextSlots[targetSlot.shadowId] ?? [])];
  const targetFaceUp =
    currentSlot.shadowId === targetSlot.shadowId
      ? context.locationTiles.some((tile) => tile.faceUp)
      : (nextFaceUp[targetSlot.shadowId] ?? false);
  const targetOrientation = new Map(
    targetSource.map((tileId) => {
      const locationEntry = context.locationTiles.find(
        (entry) => entry.tileId === tileId,
      );
      return [
        tileId,
        flipSet.has(tileId)
          ? false
          : (locationEntry?.faceUp ?? isTileFaceUp(story, tileId)),
      ];
    }),
  );
  const targetEnemyTiles = targetSource.filter((tileId) =>
    isEnemyTile(tileId),
  );
  const targetToLocation = targetSource.filter(
    (tileId) => !isEnemyTile(tileId),
  );

  nextSlots[targetSlot.shadowId] = [
    ...targetEnemyTiles,
    context.tileId,
  ];
  nextFaceUp[targetSlot.shadowId] = targetEnemyTiles.some(
    (tileId) => targetOrientation.get(tileId) ?? false,
  );
  const nextLocationTiles = targetToLocation.map((tileId) => ({
    tileId,
    faceUp: targetOrientation.get(tileId) ?? targetFaceUp,
  }));
  for (const [tileId, faceUp] of targetOrientation) {
    nextTileFaceUp[tileId] = faceUp;
  }
  nextTileFaceUp[context.tileId] = false;

  story.slots = nextSlots;
  story.faceUp = nextFaceUp;
  story.tileFaceUp = nextTileFaceUp;
  story.safeShadowId = findTileShadow(story, SAFE_TILE_ID);
  return {
    shadowId: targetSlot.shadowId,
    roomId: targetSlot.roomId,
    locationTiles: nextLocationTiles,
  };
}

export function peekShadow(
  story: StoryState,
  shadowId: string,
  playerId: string,
  options: { forceVisitorDeath?: boolean } = {},
): PeekResultView {
  if (story.pendingPeek || story.pendingSafe || story.pendingReplacement) {
    throw new RuleError(
      "PEEK_DECISION_PENDING",
      "请先处理当前调查结果。",
    );
  }
  // 先固定完整原始叠放，再按稳定顺序识别和结算所有类别。
  const originalTileIds = [...(story.slots[shadowId] ?? [])];
  if (originalTileIds.length === 0) {
    throw new RuleError("SHADOW_EMPTY", "这个暗格没有可以查看的板块。");
  }
  const tiles = originalTileIds.map(requireTile);
  const enemies = tiles.filter(
    (tile) =>
      tile.category === "hako-onna" || tile.category === "hakobito",
  );
  const diaryTiles = tiles.filter(
    (tile) => tile.category === "diary",
  );
  const safe = tiles.find((tile) => tile.id === SAFE_TILE_ID);
  const secretExit = tiles.find((tile) => tile.id === SECRET_EXIT_TILE_ID);
  const bones = tiles.find((tile) => tile.id === BONES_TILE_ID);
  const portableTiles = tiles.filter((tile) => tile.portable);
  const emptyTiles = tiles.filter((tile) => tile.category === "empty");
  const secretExitWins = Boolean(
    secretExit && hasCarried(story, playerId, KEY_RING_TILE_ID),
  );
  const bonesWins = Boolean(
    bones && hasCarried(story, playerId, DOLL_MARY_TILE_ID),
  );
  const visitorsWinRoute: PeekResultView["visitorsWinRoute"] =
    secretExitWins ? "secret-exit" : bonesWins ? "bones" : null;
  const visitorDied =
    (enemies.length > 0 || options.forceVisitorDeath === true) &&
    visitorsWinRoute === null;
  const unopenedSafe =
    Boolean(safe) &&
    !story.safeOpened &&
    !visitorDied &&
    visitorsWinRoute === null;
  const replacedDiaryTiles =
    diaryTiles.length > 0
      ? revealDiaryTiles(
          story,
          shadowId,
          diaryTiles.map((tile) => tile.id),
          playerId,
          {
            replacement: visitorDied
              ? "immediate-empty"
              : "none",
          },
        )
      : {};

  // 敌人板块公开出现在本次结果中，但真实棋盘最终翻回背面。
  for (const enemy of enemies) {
    story.tileFaceUp[enemy.id] = false;
  }
  if (visitorsWinRoute === "secret-exit") {
    story.tileFaceUp[SECRET_EXIT_TILE_ID] = true;
  } else if (visitorsWinRoute === "bones") {
    story.tileFaceUp[BONES_TILE_ID] = true;
  }
  story.faceUp[shadowId] = (story.slots[shadowId] ?? []).some(
    (tileId) => isTileFaceUp(story, tileId),
  );

  const secretOrBonesRevealed = secretExitWins || bonesWins;
  const results = tiles.map<PeekResultView["results"][number]>((tile) => {
    const isEnemy =
      tile.category === "hako-onna" ||
      tile.category === "hakobito";
    const isPortable = portableTiles.some(
      (portableTile) => portableTile.id === tile.id,
    );
    const effect: PeekResultView["results"][number]["effect"] =
      isEnemy
        ? "enemy-revealed"
        : tile.category === "diary"
          ? "diary-revealed"
          : tile.id === SAFE_TILE_ID
            ? "safe-found"
            : tile.id === SECRET_EXIT_TILE_ID
              ? "secret-exit"
              : tile.id === BONES_TILE_ID
                ? "bones"
                : tile.category === "empty"
                  ? "empty"
                  : isPortable
                    ? "portable"
                    : "conditional";
    return {
      tileId: tile.id,
      category: tile.category,
      effect,
      publiclyRevealed:
        isEnemy ||
        tile.category === "diary" ||
        tile.id === SAFE_TILE_ID ||
        ((tile.id === SECRET_EXIT_TILE_ID ||
          tile.id === BONES_TILE_ID) &&
          secretOrBonesRevealed),
      replacedByEmptyTileId:
        replacedDiaryTiles[tile.id] ?? null,
      replacement: null,
    };
  });

  const primaryOutcome: PeekResultView["primaryOutcome"] =
    visitorDied
      ? "hazard"
      : visitorsWinRoute
        ? "visitors-win"
        : unopenedSafe
          ? "safe"
          : diaryTiles.length > 0
            ? "diary"
            : secretExit || bones
              ? "conditional"
              : emptyTiles.length === tiles.length
                ? "empty"
                : portableTiles.length > 0
                  ? "portable"
                  : "conditional";

  const messageParts: string[] = [];
  if (diaryTiles.length > 0) {
    const numbers = diaryTiles
      .map((tile) => diaryNumber(tile.id))
      .filter((number): number is number => number !== null);
    messageParts.push(
      numbers.length === diaryTiles.length
        ? `已揭示并解锁全部 Diary Page ${numbers.join("、")}。`
        : "已揭示并解锁本次 Shadow 中的全部 Diary。",
    );
  }
  if (enemies.length > 0) {
    messageParts.push("发现敌人板块，结果会公开，棋盘最终翻回背面。");
  }
  if (safe) {
    messageParts.push(
      story.safeOpened
        ? "同时发现已经打开的 Safe。"
        : "同时发现未打开的 Safe。",
    );
  }
  if (secretExit) {
    messageParts.push(
      secretExitWins
        ? "持有 Key Ring，Secret Exit 满足 Escape。"
        : "Secret Exit 因缺少 Key Ring 暂不触发胜利。",
    );
  }
  if (bones) {
    messageParts.push(
      bonesWins
        ? "持有 Doll Mary，Bones 满足 Give Rest。"
        : "Bones 因缺少 Doll Mary 暂不触发胜利。",
    );
  }
  if (portableTiles.length > 0) {
    messageParts.push(
      `发现 ${portableTiles.length} 张便携板块，将作为一组处理。`,
    );
  }
  if (visitorsWinRoute === "secret-exit") {
    messageParts.push(
      "访客阵营获胜：通过 Secret Exit 逃脱；胜利优先，本次不再死亡。",
    );
  } else if (visitorsWinRoute === "bones") {
    messageParts.push(
      "访客阵营获胜：借 Doll Mary 与 Bones 让箱女安息；胜利优先，本次不再死亡。",
    );
  } else if (visitorDied) {
    messageParts.push("同次结算中访客死亡，只转化为一个 Hakobito。");
  }
  if (messageParts.length === 0) {
    messageParts.push(
      primaryOutcome === "empty"
        ? "这里是用于补位的 Empty 板块。"
        : "当前条件不足，未触发的板块保持原状态。",
    );
  }

  const enemyPlayerIds = enemies.flatMap((tile) => {
    if (tile.category !== "hakobito") {
      return [];
    }
    const entry = Object.entries(story.hakobitoByPlayer).find(
      ([, record]) => record.tileId === tile.id,
    );
    return entry ? [entry[0]] : [];
  });
  const result: PeekResultView = {
    shadowId,
    tiles: tiles.map(publicTile),
    results,
    enemyTileIds: enemies.map((tile) => tile.id),
    enemyPlayerIds,
    diaryTileIds: diaryTiles.map((tile) => tile.id),
    safeTileIds: safe ? [safe.id] : [],
    secretExitTileIds: secretExit ? [secretExit.id] : [],
    bonesTileIds: bones ? [bones.id] : [],
    portableTileIds: portableTiles.map((tile) => tile.id),
    visitorsWinRoute,
    visitorDied,
    primaryOutcome,
    outcome: primaryOutcome,
    canTake:
      portableTiles.length > 0 &&
      !visitorDied &&
      !visitorsWinRoute &&
      !unopenedSafe,
    canLeave:
      portableTiles.length > 0 &&
      !visitorDied &&
      !visitorsWinRoute &&
      !unopenedSafe,
    message: messageParts.join(" "),
  };
  story.lastPeek[playerId] = result;

  if (unopenedSafe) {
    story.pendingSafe = {
      playerId,
      shadowId,
      portableTileIds: [...result.portableTileIds],
      v13DiaryTileIds: [],
      result,
    };
  } else if (!visitorDied && !visitorsWinRoute) {
    createPendingPortableDecision(story, {
      playerId,
      result,
    });
  }
  return result;
}

/**
 * 把同一 Peek 中的 Portable 组建立为唯一待决项。
 * Diary、Safe、Empty 与敌人永远不会进入 pendingPeek.tileIds。
 */
export function createPendingPortableDecision(
  story: StoryState,
  args: {
    playerId: string;
    result: PeekResultView;
    message?: string;
  },
): boolean {
  if (
    story.pendingPeek ||
    story.pendingSafe ||
    story.pendingReplacement
  ) {
    throw new RuleError(
      "PEEK_DECISION_PENDING",
      "同一 Peek 只能存在一个待决步骤。",
    );
  }
  if (
    args.result.portableTileIds.length === 0 ||
    args.result.visitorDied ||
    args.result.visitorsWinRoute
  ) {
    return false;
  }
  story.pendingPeek = {
    playerId: args.playerId,
    shadowId: args.result.shadowId,
    tileIds: [...args.result.portableTileIds],
    canTake: true,
    canLeave: true,
    outcome: args.result.outcome,
    message:
      args.message ??
      `请一次性决定拿走或留下这 ${args.result.portableTileIds.length} 张便携板块。`,
    result: structuredClone(args.result),
  };
  return true;
}

export function resolvePendingPeek(
  story: StoryState,
  playerId: string,
  take: boolean,
): PeekResolution {
  const pending = story.pendingPeek;
  if (!pending || pending.playerId !== playerId) {
    throw new RuleError("NO_PENDING_PEEK", "没有待处理的暗格结果。");
  }
  if (take) {
    story.carried[playerId] = [
      ...(story.carried[playerId] ?? []),
      ...pending.tileIds,
    ];
    const removed = new Set(pending.tileIds);
    story.slots[pending.shadowId] = (
      story.slots[pending.shadowId] ?? []
    ).filter((tileId) => !removed.has(tileId));
    for (const tileId of pending.tileIds) {
      delete story.tileFaceUp[tileId];
    }
  }
  for (const tileId of pending.tileIds) {
    story.tileFaceUp[tileId] = false;
  }
  story.faceUp[pending.shadowId] =
    (story.slots[pending.shadowId] ?? []).some((tileId) =>
      isTileFaceUp(story, tileId),
    );
  story.pendingPeek = null;
  const result: PeekResultView = {
    ...structuredClone(pending.result),
    canTake: false,
    canLeave: false,
    message: take ? "板块已拿走。" : "板块已留在原处并翻回面朝下。",
  };
  story.lastPeek[playerId] = result;
  return {
    killedPlayerId: pending.result.visitorDied ? playerId : null,
    outcome: result.outcome,
  };
}

export function pendingPeekView(
  story: StoryState,
  playerId: string,
): PeekResultView | null {
  const pending = story.pendingPeek;
  if (!pending || pending.playerId !== playerId) {
    return null;
  }
  return {
    ...structuredClone(pending.result),
    canTake: pending.canTake,
    canLeave: pending.canLeave,
    message: pending.message,
  };
}

export function safeAttemptView(
  story: StoryState,
  playerId: string,
): SafeAttemptView | null {
  const pending = story.pendingSafe;
  return pending?.playerId === playerId
    ? { shadowId: pending.shadowId }
    : null;
}

export function attemptSafe(
  story: StoryState,
  playerId: string,
  shadowId: string,
  numbers: number[],
): SafeResolution {
  const pending = story.pendingSafe;
  if (!pending || pending.playerId !== playerId) {
    throw new RuleError(
      "NO_PENDING_SAFE",
      "只有在查看 Safe 后才可以尝试组合。",
    );
  }
  if (!story.safeShadowId || story.safeShadowId !== shadowId) {
    throw new RuleError(
      "SAFE_NOT_IN_SHADOW",
      "Safe 当前不在该 Shadow，不能继续尝试组合。",
    );
  }
  if (pending.shadowId !== shadowId) {
    throw new RuleError(
      "SAFE_TARGET_MISMATCH",
      "这次组合尝试不是针对刚才查看的 Safe。",
    );
  }
  if (
    numbers.length !== 3 ||
    numbers.some(
      (number) => !Number.isInteger(number) || number < 1 || number > 6,
    )
  ) {
    throw new RuleError(
      "INVALID_SAFE_COMBINATION_INPUT",
      "Safe 组合必须恰好是三个 1 至 6 的整数。",
    );
  }

  const correct =
    normalizeCombination(numbers).join(",") ===
    normalizeCombination(story.safeCombination).join(",");
  const portableTileIds = [...pending.portableTileIds];
  const v13DiaryTileIds = [...pending.v13DiaryTileIds];
  let peekResult = structuredClone(pending.result);
  story.pendingSafe = null;

  let keyRingGranted = false;
  if (correct && !story.safeOpened) {
    story.safeOpened = true;
    story.faceUp[shadowId] = true;
    story.tileFaceUp[SAFE_TILE_ID] = true;
    const carried = story.carried[playerId] ?? [];
    if (!carried.includes(KEY_RING_TILE_ID)) {
      story.carried[playerId] = [...carried, KEY_RING_TILE_ID];
      keyRingGranted = true;
    }
  }

  const message = correct
    ? story.safeOpened && keyRingGranted
      ? "保险箱已打开，你取得 Key Ring。"
      : "保险箱已经打开。"
    : "组合错误：本回合立即结束，Safe 保持面朝下。";
  const previous = story.lastPeek[playerId];
  if (previous) {
    story.lastPeek[playerId] = {
      ...previous,
      results: previous.results.map((entry) =>
        entry.tileId === SAFE_TILE_ID
          ? {
              ...entry,
              publiclyRevealed: correct || entry.publiclyRevealed,
            }
          : entry,
      ),
      canTake: false,
      canLeave: false,
      message,
    };
    peekResult = structuredClone(story.lastPeek[playerId]);
  }

  return {
    correct,
    keyRingGranted,
    message,
    portableTileIds: correct ? portableTileIds : [],
    v13DiaryTileIds: correct ? v13DiaryTileIds : [],
    peekResult,
  };
}

export function lastPeekView(
  story: StoryState,
  playerId: string,
): PeekResultView | null {
  return story.lastPeek[playerId] ?? null;
}

export function carriedTiles(
  story: StoryState,
  playerId: string,
): StoryTileSnapshot[] {
  return (story.carried[playerId] ?? []).map((tileId) =>
    publicTile(requireTile(tileId)),
  );
}

export function carriedItems(
  story: StoryState,
  playerId: string,
): StoryTileSnapshot[] {
  return carriedTiles(story, playerId).filter(
    (tile) => tile.category === "item",
  );
}

export function storyTileSnapshot(tileId: string): StoryTileSnapshot {
  return publicTile(requireTile(tileId));
}

export function dangerousItemTargets(
  board: BoardState,
  story: StoryState,
  playerId: string,
): DangerousItemTargetView[] {
  const currentRoomId = board.positions[playerId];
  if (!currentRoomId) {
    return [];
  }
  const dangerousItems = (story.carried[playerId] ?? []).filter(
    (tileId): tileId is DangerousItemId =>
      DANGEROUS_ITEM_IDS.includes(tileId as DangerousItemId),
  );
  const occupiedShadows = board.shadowSlots.filter(
    (slot) =>
      slot.roomId === currentRoomId &&
      (story.slots[slot.shadowId]?.length ?? 0) > 0,
  );
  return dangerousItems.flatMap((itemId) =>
    occupiedShadows.map((shadow) => ({
      itemId,
      shadowId: shadow.shadowId,
      roomId: currentRoomId,
    })),
  );
}

/** 危险物品直接攻击当前房间的一个 Shadow，并一次处理该 Shadow 的全部叠放。 */
export function planDangerousItemUse(
  board: BoardState,
  story: StoryState,
  playerId: string,
  itemId: DangerousItemId,
  shadowId: string,
): DangerousItemUsePlan {
  const weaknessTileId = DANGEROUS_ITEM_TO_WEAKNESS[itemId];
  if (!weaknessTileId) {
    throw new RuleError(
      "INVALID_DANGEROUS_ITEM",
      "只能使用 Wooden Stake、Rusty Chain 或 Gasoline。",
    );
  }
  if (!(story.carried[playerId] ?? []).includes(itemId)) {
    throw new RuleError(
      "ITEM_NOT_CARRIED",
      "只能使用自己私有携带的危险物品。",
    );
  }
  const currentRoomId = board.positions[playerId];
  if (!currentRoomId) {
    throw new RuleError(
      "VISITOR_POSITION_MISSING",
      "当前玩家没有可攻击的访客房间位置。",
    );
  }
  const targetSlot = board.shadowSlots.find(
    (slot) => slot.shadowId === shadowId,
  );
  if (!targetSlot || targetSlot.roomId !== currentRoomId) {
    throw new RuleError(
      "DANGEROUS_TARGET_NOT_IN_ROOM",
      "危险物品只能指定自己当前房间中的 Shadow。",
    );
  }
  const targetTileIds = [...(story.slots[shadowId] ?? [])];
  if (targetTileIds.length === 0) {
    throw new RuleError(
      "DANGEROUS_TARGET_EMPTY",
      "不能对空 Shadow 使用危险物品。",
    );
  }

  const targetTiles = targetTileIds.map((tileId) => requireTile(tileId));
  const item = requireTile(itemId);
  const hakoTiles = targetTiles.filter(
    (tile) => tile.category === "hako-onna",
  );
  if (hakoTiles.length > 1) {
    throw new RuleError(
      "DANGEROUS_HAKO_STATE_INCONSISTENT",
      "目标 Shadow 包含多个 Hako Onna 板块，服务器状态不一致。",
    );
  }
  const hakobitoTiles = targetTiles.filter(
    (tile) => tile.category === "hakobito",
  );
  const removedHakobitoPlayerIds: string[] = [];
  for (const hakobitoTile of hakobitoTiles) {
    const record = Object.values(story.hakobitoByPlayer).find(
      (candidate) => candidate.tileId === hakobitoTile.id,
    );
    if (!record || record.status !== "active") {
      throw new RuleError(
        "DANGEROUS_HAKOBITO_STATE_INCONSISTENT",
        "目标 Shadow 的 Hakobito 板块没有对应的活动玩家记录。",
      );
    }
    removedHakobitoPlayerIds.push(record.playerId);
  }
  const hakoTile = hakoTiles[0] ?? null;
  if (hakoTile) {
    if (story.weaknessTileId === weaknessTileId) {
      return {
        playerId,
        itemId,
        itemName: item.displayName,
        targetRoomId: targetSlot.roomId,
        targetShadowId: shadowId,
        targetTileIds,
        targetTileNames: targetTiles.map((tile) => tile.displayName),
        removedTileIds: [],
        removedTileNames: [],
        removedHakobitoPlayerIds: [],
        remainingHakoTileId: hakoTile.id,
        userDies: false,
        outcome: "hako-defeated",
      };
    }
    const removedTargetTiles = targetTiles.filter(
      (tile) => tile.category !== "hako-onna",
    );
    return {
      playerId,
      itemId,
      itemName: item.displayName,
      targetRoomId: targetSlot.roomId,
      targetShadowId: shadowId,
      targetTileIds,
      targetTileNames: targetTiles.map((tile) => tile.displayName),
      removedTileIds: removedTargetTiles.map((tile) => tile.id),
      removedTileNames: removedTargetTiles.map(
        (tile) => tile.displayName,
      ),
      removedHakobitoPlayerIds,
      remainingHakoTileId: hakoTile.id,
      userDies: true,
      outcome: "wrong-weakness",
    };
  }
  return {
    playerId,
    itemId,
    itemName: item.displayName,
    targetRoomId: targetSlot.roomId,
    targetShadowId: shadowId,
    targetTileIds,
    targetTileNames: targetTiles.map((tile) => tile.displayName),
    removedTileIds: targetTileIds,
    removedTileNames: targetTiles.map((tile) => tile.displayName),
    removedHakobitoPlayerIds,
    remainingHakoTileId: null,
    userDies: false,
    outcome:
      removedHakobitoPlayerIds.length === 0
        ? "not-hako"
        : hakobitoTiles.length < targetTiles.length
          ? "mixed-target-removed"
          : "hakobito-removed",
  };
}

/**
 * 调用前必须先由 planDangerousItemUse 完成全部校验。
 * 此函数只修改已复制或即将整体提交的故事状态，不补 Empty。
 */
export function applyDangerousItemUse(
  story: StoryState,
  plan: DangerousItemUsePlan,
  context: {
    eliminatedAt: number;
    round: number;
    actionId: string;
    turnId: string;
  },
): DangerousItemUseResultView {
  const carried = [...(story.carried[plan.playerId] ?? [])];
  const itemIndex = carried.indexOf(plan.itemId);
  if (itemIndex < 0) {
    throw new RuleError(
      "ITEM_NOT_CARRIED",
      "危险物品已不在使用者的私有携带状态中。",
    );
  }
  carried.splice(itemIndex, 1);
  story.carried[plan.playerId] = carried;

  for (const eliminatedPlayerId of plan.removedHakobitoPlayerIds) {
    const record = story.hakobitoByPlayer[eliminatedPlayerId];
    if (!record || record.status !== "active") {
      throw new RuleError(
        "DANGEROUS_HAKOBITO_STATE_INCONSISTENT",
        "无法消除目标 Hakobito：玩家记录缺失或已经失效。",
      );
    }
    record.status = "eliminated";
    record.eliminatedAt = context.eliminatedAt;
    record.eliminatedAtRound = context.round;
    record.eliminatedByActionId = context.actionId;
    record.eliminatedByItemId = plan.itemId;
    record.moveUsed = true;
    record.ready = true;
    record.previewRoomId = null;
  }

  if (plan.removedTileIds.length > 0) {
    const removed = new Set(plan.removedTileIds);
    story.slots[plan.targetShadowId] = (
      story.slots[plan.targetShadowId] ?? []
    ).filter((tileId) => !removed.has(tileId));
    for (const tileId of removed) {
      delete story.tileFaceUp[tileId];
    }
    story.faceUp[plan.targetShadowId] =
      (story.slots[plan.targetShadowId] ?? []).some((tileId) =>
        isTileFaceUp(story, tileId),
      );
    story.safeShadowId = findTileShadow(story, SAFE_TILE_ID);
  } else {
    story.faceUp[plan.targetShadowId] = true;
  }
  recordPermanentStoryTileRemovals(
    story,
    [
      {
        reason: "dangerous-item",
        playerId: plan.playerId,
        actionId: context.actionId,
        turnId: context.turnId,
        gameRound: context.round,
      },
      ...plan.removedTileIds.map(() => ({
        reason: "dangerous-target" as const,
        playerId: plan.playerId,
        actionId: context.actionId,
        turnId: context.turnId,
        gameRound: context.round,
      })),
    ],
    [plan.itemId, ...plan.removedTileIds],
  );

  const result: DangerousItemUseResultView = {
    itemId: plan.itemId,
    itemName: plan.itemName,
    targetShadowId: plan.targetShadowId,
    targetRoomId: plan.targetRoomId,
    outcome: plan.outcome,
    removedTileIds: [...plan.removedTileIds],
    removedTileNames: [...plan.removedTileNames],
    removedHakobitoPlayerIds: [...plan.removedHakobitoPlayerIds],
    remainingHakoTileId: plan.remainingHakoTileId,
    userDied: plan.userDies,
    message:
      plan.outcome === "hako-defeated"
        ? "命中箱女的真实弱点：箱女死亡，访客阵营获胜。"
        : plan.outcome === "wrong-weakness"
          ? "危险物品不是箱女的真实弱点：目标 Shadow 的非 Hako Onna 板块移出游戏，箱女翻回背面；使用者死亡并转为 Hakobito。"
          : plan.outcome === "hakobito-removed"
            ? "目标 Shadow 没有箱女：所有 Hakobito 与危险物品永久移出游戏，使用者存活。"
            : plan.outcome === "mixed-target-removed"
              ? "目标 Shadow 没有箱女：普通板块与 Hakobito 全部永久移出游戏，使用者存活。"
              : "目标不是箱女：危险物品与目标 Shadow 中所有板块移出游戏，不补 Empty，使用者存活。",
  };
  story.dangerousItemUseByPlayer[plan.playerId] = result;
  return result;
}

export function openFireExtinguisherResponse(
  story: StoryState,
  responderIds: string[],
): PendingFireExtinguisherResponse | null {
  const unique = [...new Set(responderIds)].filter((playerId) =>
    (story.carried[playerId] ?? []).includes(FIRE_EXTINGUISHER_TILE_ID),
  );
  if (unique.length === 0) {
    story.fireExtinguisherResponse = null;
    return null;
  }
  const pending: PendingFireExtinguisherResponse = {
    responderIds: unique,
    declinedPlayerIds: [],
  };
  story.fireExtinguisherResponse = pending;
  return pending;
}

export function currentFireExtinguisherResponder(
  story: StoryState,
): string | null {
  const pending = story.fireExtinguisherResponse;
  if (!pending) {
    return null;
  }
  return (
    pending.responderIds.find(
      (playerId) => !pending.declinedPlayerIds.includes(playerId),
    ) ?? null
  );
}

export function declineFireExtinguisher(
  story: StoryState,
  playerId: string,
): boolean {
  const pending = story.fireExtinguisherResponse;
  if (!pending || currentFireExtinguisherResponder(story) !== playerId) {
    throw new RuleError(
      "NOT_CURRENT_FIRE_EXTINGUISHER_RESPONDER",
      "当前不是你响应 Fire Extinguisher 的时机。",
    );
  }
  if (!pending.declinedPlayerIds.includes(playerId)) {
    pending.declinedPlayerIds.push(playerId);
  }
  if (currentFireExtinguisherResponder(story) === null) {
    story.fireExtinguisherResponse = null;
    return true;
  }
  return false;
}

export function useFireExtinguisher(
  story: StoryState,
  playerId: string,
  context?: {
    actionId: string;
    turnId: string;
    gameRound: number;
  },
): void {
  const pending = story.fireExtinguisherResponse;
  if (!pending || currentFireExtinguisherResponder(story) !== playerId) {
    throw new RuleError(
      "NOT_CURRENT_FIRE_EXTINGUISHER_RESPONDER",
      "当前不是你响应 Fire Extinguisher 的时机。",
    );
  }
  const carried = [...(story.carried[playerId] ?? [])];
  const itemIndex = carried.indexOf(FIRE_EXTINGUISHER_TILE_ID);
  if (itemIndex < 0) {
    throw new RuleError(
      "ITEM_NOT_CARRIED",
      "Fire Extinguisher 已不在该玩家私有携带状态中。",
    );
  }
  carried.splice(itemIndex, 1);
  story.carried[playerId] = carried;
  recordPermanentStoryTileRemovals(
    story,
    [
      {
        reason: "fire-extinguisher",
        playerId,
        actionId: context?.actionId ?? null,
        turnId: context?.turnId ?? null,
        gameRound: context?.gameRound ?? null,
      },
    ],
    [FIRE_EXTINGUISHER_TILE_ID],
  );
  story.fireExtinguisherResponse = null;
}

export function recordFireExtinguisherResult(
  story: StoryState,
  nextVisitorId: string,
): FireExtinguisherResultView {
  // Power 5 “I'm Behind You” 尚未实现。接入时，灭火器成功使用必须跳过其激活，
  // 并让已设置的能力牌保持面朝下，而不是在取消回合后补触发。
  const result: FireExtinguisherResultView = {
    outcome: "cancelled-hako-turn",
    itemName: "Fire Extinguisher",
    noiseReset: true,
    nextVisitorId,
    message:
      "Fire Extinguisher 已移出游戏：箱女回合被取消，杂音系统已重置，由刚才发出声音的访客重新开始。",
  };
  story.fireExtinguisherResult = result;
  return result;
}

export function lastDangerousItemUse(
  story: StoryState,
  playerId: string,
): DangerousItemUseResultView | null {
  return story.dangerousItemUseByPlayer[playerId] ?? null;
}

export function recordPermanentStoryTileRemovals(
  story: StoryState,
  records: readonly Omit<
    PermanentStoryTileRemovalRecord,
    "tileId"
  >[],
  tileIds: readonly string[],
): void {
  const existing = new Set(
    story.permanentRemovals.map((record) => record.tileId),
  );
  for (const [index, tileId] of tileIds.entries()) {
    const tile = requireTile(tileId);
    // Hakobito 的 eliminated 记录本身就是永久移出的权威位置。
    if (tile.category === "hakobito") {
      continue;
    }
    if (existing.has(tileId)) {
      throw new RuleError(
        "DUPLICATE_PERMANENT_TILE_REMOVAL",
        "同一 Story tile 不能重复登记为永久移出。",
      );
    }
    const record = records[Math.min(index, records.length - 1)];
    if (!record) {
      throw new RuleError(
        "PERMANENT_TILE_REMOVAL_CONTEXT_MISSING",
        "永久移出记录缺少审计上下文。",
      );
    }
    story.permanentRemovals.push({
      tileId,
      ...record,
    });
    existing.add(tileId);
  }
}

/**
 * 统一查询 Story tile 是否已经永久离开游戏。不能只根据当前 slots/carried
 * 是否含该 ID 判断，因为 Safe、Key Ring 等可能仍位于特殊牌区、LOCATION、
 * STOLEN ITEMS 或其他尚未公开区域。
 */
export function isStoryTilePermanentlyOutOfPlay(
  story: StoryState,
  tileId: string,
): boolean {
  return (
    story.outOfPlay.some((record) => record.tileId === tileId) ||
    story.permanentRemovals.some((record) => record.tileId === tileId) ||
    story.diaryTiles.includes(tileId) ||
    Object.values(story.hakobitoByPlayer).some(
      (record) =>
        record.status === "eliminated" && record.tileId === tileId,
    )
  );
}

export interface VisitorVictoryPossibility {
  escapePossible: boolean;
  defeatPossible: boolean;
  giveRestPossible: boolean;
  cause: "all-visitors-dead" | "inevitable" | null;
}

/**
 * 只按永久不可行判断访客胜机，不推断临时位置、距离、持有者是否方便或
 * Door Barrier。任何一条路线仍可能时，游戏继续。
 */
export function evaluateVisitorVictoryPossibility(
  story: StoryState,
  board: BoardState,
  game: { visitorOrder: readonly string[] },
): VisitorVictoryPossibility {
  // 棋盘当前布局不属于永久失败条件；保留参数以形成集中式终局接口。
  void board;
  if (game.visitorOrder.length === 0) {
    return {
      escapePossible: false,
      defeatPossible: false,
      giveRestPossible: false,
      cause: "all-visitors-dead",
    };
  }

  const secretExitRemoved = isStoryTilePermanentlyOutOfPlay(
    story,
    SECRET_EXIT_TILE_ID,
  );
  const keyRingRemoved = isStoryTilePermanentlyOutOfPlay(
    story,
    KEY_RING_TILE_ID,
  );
  const safeRemovedBeforeOpen =
    !story.safeOpened &&
    isStoryTilePermanentlyOutOfPlay(story, SAFE_TILE_ID);
  const escapePossible =
    !secretExitRemoved && !keyRingRemoved && !safeRemovedBeforeOpen;

  const weaknessItemId =
    story.weaknessTileId === "ST-WEAKNESS-01"
      ? "ST-ITEM-08"
      : story.weaknessTileId === "ST-WEAKNESS-02"
        ? "ST-ITEM-09"
        : story.weaknessTileId === "ST-WEAKNESS-03"
          ? "ST-ITEM-10"
          : null;
  const defeatPossible =
    weaknessItemId === null ||
    !isStoryTilePermanentlyOutOfPlay(story, weaknessItemId);

  const giveRestPossible =
    !isStoryTilePermanentlyOutOfPlay(story, DOLL_MARY_TILE_ID) &&
    !isStoryTilePermanentlyOutOfPlay(story, BONES_TILE_ID);

  return {
    escapePossible,
    defeatPossible,
    giveRestPossible,
    cause:
      !escapePossible && !defeatPossible && !giveRestPossible
        ? "inevitable"
        : null,
  };
}

export function clearVisitorSurrender(
  story: StoryState,
): VisitorSurrenderState | null {
  const request = story.visitorSurrender;
  story.visitorSurrender = null;
  return request;
}

/**
 * 存活访客集合必须与请求建立时完全一致。玩家死亡、转 Hakobito 或任何
 * 其他原因离开访客顺序时，旧请求失效并要求重新发起。
 */
export function reconcileVisitorSurrender(
  story: StoryState,
  aliveVisitorIds: readonly string[],
): VisitorSurrenderState | null {
  const request = story.visitorSurrender;
  if (!request) {
    return null;
  }
  const required = new Set(request.requiredPlayerIds);
  const alive = new Set(aliveVisitorIds);
  if (
    required.size !== alive.size ||
    [...required].some((playerId) => !alive.has(playerId))
  ) {
    story.visitorSurrender = null;
    return request;
  }
  return null;
}

export function discardCarriedTiles(
  story: StoryState,
  playerId: string,
): StoryTileSnapshot[] {
  const discarded = carriedTiles(story, playerId);
  if (discarded.length > 0) {
    recordPermanentStoryTileRemovals(
      story,
      discarded.map(() => ({
        reason: "visitor-death",
        playerId,
        actionId: null,
        turnId: null,
        gameRound: null,
      })),
      discarded.map((tile) => tile.id),
    );
  }
  delete story.carried[playerId];
  return discarded;
}

/**
 * Strange Charm 成功使用时从持有区永久移出。死亡分支先由统一死亡流程
 * 清空 carried，因此可通过 removeFromCarried=false 仅补记 out-of-play。
 */
export function recordStrangeCharmOutOfPlay(
  story: StoryState,
  context: {
    playerId: string;
    actionId: string;
    turnId: string;
    gameRound: number;
    removeFromCarried: boolean;
  },
): StoryItemOutOfPlayRecord {
  // 同房死亡会先走通用死亡移出审计；Strange Charm 的历史 outOfPlay
  // 记录保留更精确的“使用/死亡”语义，避免同一板块双重登记。
  story.permanentRemovals = story.permanentRemovals.filter(
    (record) => record.tileId !== STRANGE_CHARM_TILE_ID,
  );
  if (
    story.outOfPlay.some(
      (record) => record.tileId === STRANGE_CHARM_TILE_ID,
    )
  ) {
    throw new RuleError(
      "STRANGE_CHARM_ALREADY_OUT_OF_PLAY",
      "Strange Charm 已经永久移出游戏。",
    );
  }
  if (context.removeFromCarried) {
    const carried = [...(story.carried[context.playerId] ?? [])];
    const itemIndex = carried.indexOf(STRANGE_CHARM_TILE_ID);
    if (itemIndex < 0) {
      throw new RuleError(
        "STRANGE_CHARM_NOT_OWNED",
        "只能使用自己当前持有的 Strange Charm。",
      );
    }
    carried.splice(itemIndex, 1);
    story.carried[context.playerId] = carried;
  } else if (
    Object.values(story.carried).some((tileIds) =>
      tileIds.includes(STRANGE_CHARM_TILE_ID),
    )
  ) {
    throw new RuleError(
      "STRANGE_CHARM_STILL_CARRIED",
      "Strange Charm 仍被玩家持有，不能登记为移出游戏。",
    );
  }
  const record: StoryItemOutOfPlayRecord = {
    tileId: STRANGE_CHARM_TILE_ID,
    originalHolderPlayerId: context.playerId,
    actionId: context.actionId,
    turnId: context.turnId,
    gameRound: context.gameRound,
  };
  story.outOfPlay.push(record);
  assertUniqueStoryObjectState(story);
  return record;
}

export function recordLastStoryItemUse(
  story: StoryState,
  result: LastStoryItemUseState,
): void {
  story.lastStoryItemUse = structuredClone(result);
}

export function discardVisitorItemCards(
  story: StoryState,
  playerId: string,
): VisitorItemCardSnapshot[] {
  const discarded = visitorItemCards(story, playerId);
  if (
    (story.visitorItemCards[playerId] ?? []).includes("V13")
  ) {
    story.infraredGoggles = {
      status: "faceup",
      usedAtTurnId: null,
      usedAtActionId: null,
    };
  }
  if (story.pendingInfraredReward?.playerId === playerId) {
    story.pendingInfraredReward = null;
  }
  delete story.visitorItemCards[playerId];
  return discarded;
}

export function resetPeekState(story: StoryState): void {
  story.pendingPeek = null;
  story.pendingSafe = null;
  story.pendingReplacement = null;
}

function requireVisitorActionIntent(
  story: StoryState,
): VisitorActionIntentState {
  const intent = story.visitorActionIntent;
  if (!intent) {
    throw new RuleError(
      "VISITOR_ACTION_NOT_DECLARED",
      "当前没有已声明的访客主动作。",
    );
  }
  return intent;
}

function visitorActionMessage(intent: VisitorActionIntentState): string {
  switch (intent.status) {
    case "interrupt-window":
      return "主动作已按桌面规则公开声明，等待箱女决定是否中断。";
    case "declared":
      return "箱女未中断该行动；服务器将重新校验声明目标后结算。";
    case "resolved":
      return "已声明的行动已经结算。";
    case "interrupted":
      return "中断 Power 已结算；原声明行动不会继续解析。";
  }
}

export function shadowSlotsForRoom(
  board: BoardState,
  roomId: string,
): ShadowSlot[] {
  return board.shadowSlots.filter((slot) => slot.roomId === roomId);
}

/**
 * 同时揭示同一 Shadow 中的全部 Diary，并按每张 Diary 的原始栈位置替换。
 * 一次构建新数组，避免逐张 splice 在多个 Diary 时发生错位。
 */
export function revealDiaryTiles(
  story: StoryState,
  shadowId: string,
  diaryTileIds: readonly string[],
  playerId: string | null = null,
  options: {
    /**
     * immediate-empty 只用于死亡时的服务器自动补位；
     * Peek、V10 和胜利路径均延迟到统一补位链。
     */
    replacement?: "immediate-empty" | "none";
  } = {},
): Record<string, string> {
  const originalTileIds = [...(story.slots[shadowId] ?? [])];
  const requestedDiaries = diaryTileIds.filter(
    (tileId) => requireTile(tileId).category === "diary",
  );
  const replacements: Record<string, string> = {};
  for (const diaryTileId of requestedDiaries) {
    if (!originalTileIds.includes(diaryTileId)) {
      throw new RuleError(
        "DIARY_TILE_MISSING",
        "Diary tile 在同时结算前已离开原 Shadow。",
      );
    }
    const emptyTileId =
      options.replacement === "immediate-empty"
        ? story.emptyTileIds.shift()
        : undefined;
    if (emptyTileId) {
      replacements[diaryTileId] = emptyTileId;
      story.tileFaceUp[emptyTileId] = false;
    }
  }
  const diaryIds = new Set(requestedDiaries);
  const nextTileIds = originalTileIds.flatMap((tileId) => {
    if (!diaryIds.has(tileId)) {
      return [tileId];
    }
    const replacement = replacements[tileId];
    return replacement ? [replacement] : [];
  });
  for (const diaryTileId of requestedDiaries) {
    delete story.tileFaceUp[diaryTileId];
  }
  story.slots[shadowId] = nextTileIds;
  story.faceUp[shadowId] = nextTileIds.some((tileId) =>
    isTileFaceUp(story, tileId),
  );
  const newlyRecorded = requestedDiaries.filter(
    (tileId) => !story.diaryTiles.includes(tileId),
  );
  story.diaryTiles.push(...newlyRecorded);
  if (newlyRecorded.length > 0) {
    recordPermanentStoryTileRemovals(
      story,
      newlyRecorded.map(() => ({
        reason: "diary-revealed",
        playerId,
        actionId: null,
        turnId: null,
        gameRound: null,
      })),
      newlyRecorded,
    );
  }
  return replacements;
}

/**
 * V10 的单张 Diary 路径复用同一多 Diary 替换核心。
 */
function revealDiaryTile(
  story: StoryState,
  shadowId: string,
  diaryTileId: string,
  playerId: string | null = null,
  options: {
    replacement?: "immediate-empty" | "none";
  } = {},
): void {
  revealDiaryTiles(
    story,
    shadowId,
    [diaryTileId],
    playerId,
    options,
  );
}

function diaryNumber(tileId: string): number | null {
  const match = /^ST-DIARY-(\d{2})$/.exec(tileId);
  return match?.[1] ? Number(match[1]) : null;
}

function isTileFaceUp(
  story: StoryState,
  tileId: string,
): boolean {
  const explicit = story.tileFaceUp[tileId];
  if (explicit !== undefined) {
    return explicit;
  }
  const shadowId = findTileShadow(story, tileId);
  return shadowId ? (story.faceUp[shadowId] ?? false) : false;
}

function publicTile(tile: StoryTileDefinition): StoryTileSnapshot {
  return {
    id: tile.id,
    category: tile.category,
    displayName: tile.displayName,
    effectText: tile.effectText,
    portable: tile.portable,
  };
}

function stolenItemView(
  item: HakoStolenItemState,
): HakoStolenItemView {
  return item.kind === "visitor-item"
    ? {
        kind: "visitor-item",
        card: visitorItemCardSnapshot(item.cardId),
        faceUp: item.faceUp,
      }
    : {
        kind: "story-tile",
        tile: storyTileSnapshot(item.tileId),
        faceUp: item.faceUp,
      };
}

export function assertUniqueStoryObjectState(story: StoryState): void {
  const pendingPeekChainCount = [
    story.pendingPeek,
    story.pendingSafe,
    story.pendingInfraredReward,
    story.pendingReplacement,
  ].filter(Boolean).length;
  if (pendingPeekChainCount > 1) {
    throw new RuleError(
      "INVALID_PEEK_CHAIN_STATE",
      "同一 Peek 只能存在一个 Safe、V13、Portable 或补位待决步骤。",
    );
  }
  if (
    story.pendingPeek &&
    (story.pendingPeek.tileIds.length === 0 ||
      story.pendingPeek.tileIds.some(
        (tileId) =>
          !story.pendingPeek?.result.portableTileIds.includes(tileId),
      ))
  ) {
    throw new RuleError(
      "INVALID_PENDING_PORTABLE_STATE",
      "pendingPeek 只能包含同一原始 Shadow 中的 Portable 板块。",
    );
  }
  if (
    story.pendingSafe &&
    story.pendingSafe.portableTileIds.some(
      (tileId) =>
        !story.pendingSafe?.result.portableTileIds.includes(tileId),
    )
  ) {
    throw new RuleError(
      "INVALID_PENDING_SAFE_STATE",
      "pendingSafe 的后续 Portable 必须来自同一原始 Shadow。",
    );
  }
  if (
    story.pendingInfraredReward &&
    story.pendingInfraredReward.portableTileIds.some(
      (tileId) =>
        !story.pendingInfraredReward?.peekResult?.portableTileIds.includes(
          tileId,
        ),
    )
  ) {
    throw new RuleError(
      "INVALID_PENDING_INFRARED_STATE",
      "V13 奖励保存的 Portable 必须来自同一原始 Shadow。",
    );
  }
  if (story.pendingReplacement) {
    const pending = story.pendingReplacement;
    const firstPendingIndex = pending.entries.findIndex(
      (entry) => entry.status === "pending",
    );
    if (
      pending.entries.length === 0 ||
      pending.currentIndex < 0 ||
      pending.currentIndex > pending.entries.length ||
      pending.stacks.length === 0 ||
      new Set(pending.stacks.map((stack) => stack.shadowId)).size !==
        pending.stacks.length ||
      pending.stacks.some(
        (stack) =>
          new Set(stack.originalTileIds).size !==
          stack.originalTileIds.length,
      ) ||
      pending.entries.some(
        (entry) => {
          const stack = pending.stacks.find(
            (candidate) => candidate.shadowId === entry.shadowId,
          );
          return (
            !stack ||
            stack.originalTileIds[entry.originalIndex] !==
              entry.removedTileId ||
            (entry.status === "resolved") !== (entry.choice !== null)
          );
        },
      ) ||
      (firstPendingIndex < 0
        ? pending.currentIndex !== pending.entries.length
        : pending.currentIndex !== firstPendingIndex)
    ) {
      throw new RuleError(
        "INVALID_REPLACEMENT_STATE",
        "补位的原始栈、索引、选择或完成状态不一致。",
      );
    }
  }
  const storyTileIds = [
    ...Object.values(story.slots).flat(),
    ...story.emptyTileIds,
    ...story.locationTiles.map((entry) => entry.tileId),
    ...Object.values(story.carried).flat(),
    ...story.outOfPlay.map((record) => record.tileId),
    ...Object.values(story.hakobitoByPlayer).flatMap((record) =>
      record.locationTiles.map((entry) => entry.tileId),
    ),
    ...Object.values(story.hakobitoByPlayer)
      .filter((record) => record.status === "eliminated")
      .map((record) => record.tileId),
    ...(story.hakoStolenItem?.kind === "story-tile"
      ? [story.hakoStolenItem.tileId]
      : []),
    ...story.permanentRemovals.map((record) => record.tileId),
    ...(story.pendingReplacement?.entries.flatMap((entry) =>
      entry.choice?.kind === "empty"
        ? [entry.choice.emptyTileId]
        : entry.choice?.kind === "own-tile"
          ? [entry.choice.tileId]
          : [],
    ) ?? []),
  ];
  for (const tileId of storyTileIds) {
    requireTile(tileId);
  }
  if (new Set(storyTileIds).size !== storyTileIds.length) {
    throw new RuleError(
      "DUPLICATE_STORY_TILE_STATE",
      "同一故事板块不能同时出现在 Shadow、LOCATION、持有区或 STOLEN ITEMS。",
    );
  }
  if (
    new Set(story.outOfPlay.map((record) => record.tileId)).size !==
    story.outOfPlay.length
  ) {
    throw new RuleError(
      "DUPLICATE_STORY_ITEM_OUT_OF_PLAY_STATE",
      "同一 Story Item tile 不能重复登记为 out-of-play。",
    );
  }
  if (
    new Set(story.permanentRemovals.map((record) => record.tileId))
      .size !== story.permanentRemovals.length
  ) {
    throw new RuleError(
      "DUPLICATE_PERMANENT_TILE_REMOVAL",
      "同一 Story tile 不能重复登记为永久移出。",
    );
  }

  const surrender = story.visitorSurrender;
  if (
    surrender &&
    (surrender.status !== "pending" ||
      surrender.requiredPlayerIds.length < 2 ||
      surrender.requiredPlayerIds.length > 4 ||
      new Set(surrender.requiredPlayerIds).size !==
        surrender.requiredPlayerIds.length ||
      new Set(surrender.approvedPlayerIds).size !==
        surrender.approvedPlayerIds.length ||
      !surrender.requiredPlayerIds.includes(
        surrender.initiatedByPlayerId,
      ) ||
      !surrender.approvedPlayerIds.includes(
        surrender.initiatedByPlayerId,
      ) ||
      surrender.approvedPlayerIds.some(
        (playerId) =>
          !surrender.requiredPlayerIds.includes(playerId),
      ))
  ) {
    throw new RuleError(
      "INVALID_VISITOR_SURRENDER_STATE",
      "访客放弃请求的参与者或确认状态无效。",
    );
  }

  const visitorItemCardIds = [
    ...Object.values(story.visitorItemCards).flat(),
    ...story.unusedVisitorItemCardIds,
    ...story.suitcaseShadows.map((suitcase) => suitcase.cardId),
    ...story.visitorItemsOutOfPlay.map((record) => record.cardId),
    ...(story.hakoStolenItem?.kind === "visitor-item"
      ? [story.hakoStolenItem.cardId]
      : []),
  ];
  if (story.visitorItemSelection) {
    const selection = story.visitorItemSelection;
    if (
      selection.order.length < 2 ||
      selection.order.length > 4 ||
      new Set(selection.order).size !== selection.order.length ||
      selection.currentIndex < 0 ||
      selection.currentIndex > selection.order.length ||
      new Set(
        selection.selectedAssignments.map(
          (assignment) => assignment.playerId,
        ),
      ).size !== selection.selectedAssignments.length ||
      new Set(
        selection.selectedAssignments.map(
          (assignment) => assignment.cardId,
        ),
      ).size !== selection.selectedAssignments.length ||
      selection.selectedAssignments.some(
        (assignment) =>
          !selection.order.includes(assignment.playerId) ||
          !BASIC_VISITOR_ITEM_CARD_IDS.includes(
            assignment.cardId as (typeof BASIC_VISITOR_ITEM_CARD_IDS)[number],
          ),
      ) ||
      (!selection.completed &&
        selection.currentIndex !== selection.selectedAssignments.length) ||
      (selection.completed &&
        selection.currentIndex !== selection.order.length) ||
      (!selection.completed &&
        selection.remainingCardIds.some((cardId) =>
          !BASIC_VISITOR_ITEM_CARD_IDS.includes(
            cardId as (typeof BASIC_VISITOR_ITEM_CARD_IDS)[number],
          ),
        ))
    ) {
      throw new RuleError(
        "INVALID_VISITOR_ITEM_SELECTION_STATE",
        "访客初始物品选择顺序、当前选择者或已完成选择不一致。",
      );
    }
  }
  for (const cardIds of Object.values(story.visitorItemCards)) {
    if (new Set(cardIds).size !== cardIds.length) {
      throw new RuleError(
        "DUPLICATE_VISITOR_ITEM_CARD_STATE",
        "同一玩家不能重复持有同一 Visitor Item card。",
      );
    }
  }
  for (const cardId of visitorItemCardIds) {
    visitorItemCardSnapshot(cardId);
  }
  if (
    new Set(
      story.visitorItemsOutOfPlay.map((record) => record.cardId),
    ).size !== story.visitorItemsOutOfPlay.length ||
    story.visitorItemsOutOfPlay.some(
      (record) =>
        record.cardId !== "V04" &&
        record.cardId !== "V05" &&
        record.cardId !== "V06",
    )
  ) {
    throw new RuleError(
      "DUPLICATE_VISITOR_ITEM_OUT_OF_PLAY_STATE",
      "一次性 Visitor Item card 只能登记一次，且仅限 V04–V06。",
    );
  }
  const heldOrStolenCardIds = [
    ...Object.values(story.visitorItemCards).flat(),
    ...story.suitcaseShadows.map((suitcase) => suitcase.cardId),
    ...story.visitorItemsOutOfPlay.map((record) => record.cardId),
    ...(story.hakoStolenItem?.kind === "visitor-item"
      ? [story.hakoStolenItem.cardId]
      : []),
  ];
  if (
    story.unusedVisitorItemCardIds.some((cardId) =>
      heldOrStolenCardIds.includes(cardId),
    )
  ) {
    throw new RuleError(
      "DUPLICATE_VISITOR_ITEM_CARD_STATE",
      "未使用 Visitor Item card 不能同时由玩家持有或位于 STOLEN ITEMS。",
    );
  }
  const cardCounts = visitorItemCardIds.reduce<Record<string, number>>(
    (counts, cardId) => ({
      ...counts,
      [cardId]: (counts[cardId] ?? 0) + 1,
    }),
    {},
  );
  if (
    Object.entries(cardCounts).some(
      ([cardId, count]) => count > (cardId === "V08" ? 2 : 1),
    )
  ) {
    throw new RuleError(
      "DUPLICATE_VISITOR_ITEM_CARD_STATE",
      "除两张 Walkie Talkie 外，同一 Visitor Item card 不能同时属于多名玩家或同时位于 STOLEN ITEMS。",
    );
  }
  if (
    story.suitcaseShadows.length > 1 ||
    new Set(
      story.suitcaseShadows.map((suitcase) => suitcase.suitcaseId),
    ).size !== story.suitcaseShadows.length ||
    new Set(
      story.suitcaseShadows.map((suitcase) => suitcase.shadowId),
    ).size !== story.suitcaseShadows.length
  ) {
    throw new RuleError(
      "DUPLICATE_SUITCASE_STATE",
      "唯一 V11 只能创建一个 Suitcase、Shadow 与 Empty 绑定。",
    );
  }
  for (const suitcase of story.suitcaseShadows) {
    const empty = ALL_TILES.get(suitcase.emptyTileId);
    if (
      suitcase.cardId !== "V11" ||
      empty?.category !== "empty"
    ) {
      throw new RuleError(
        "SUITCASE_STATE_INVALID",
        "Suitcase 必须记录一张真实 Empty；该 Empty 被移动或替换后 Suitcase 仍保留。",
      );
    }
  }
}

function hasCarried(
  story: StoryState,
  playerId: string,
  tileId: string,
): boolean {
  return (story.carried[playerId] ?? []).includes(tileId);
}

function transferCarriedTile(
  story: StoryState,
  fromPlayerId: string,
  toPlayerId: string,
  tileId: string,
): void {
  if (fromPlayerId === toPlayerId) {
    throw new RuleError(
      "FREE_ACTION_SELF_TRANSFER",
      "不能把板块转交给自己。",
    );
  }
  if (!isFreeActionStoryTile(tileId)) {
    throw new RuleError(
      "FREE_ACTION_TILE_NOT_ALLOWED",
      "Hako Onna、Hakobito、Safe、Secret Exit、Bones、Empty、Diary 等对象不能通过免费行动转交。",
    );
  }
  const source = [...(story.carried[fromPlayerId] ?? [])];
  const tileIndex = source.indexOf(tileId);
  if (tileIndex < 0) {
    throw new RuleError(
      "FREE_ACTION_TILE_NOT_OWNED",
      "发起者已不再持有该 Story tile，交换请求失效。",
    );
  }
  assertVisitorCanRelinquishTile(story, fromPlayerId, tileId);
  source.splice(tileIndex, 1);
  story.carried[fromPlayerId] = source;
  story.carried[toPlayerId] = [
    ...(story.carried[toPlayerId] ?? []),
    tileId,
  ];
}

function findCarriedOwner(
  story: StoryState,
  tileId: string,
): string | null {
  return (
    Object.entries(story.carried).find(([, tileIds]) =>
      tileIds.includes(tileId),
    )?.[0] ?? null
  );
}

function visitorItemCardOwner(
  story: StoryState,
  cardId: string,
): string | null {
  const holder = Object.entries(story.visitorItemCards).find(
    ([, cardIds]) => cardIds.includes(cardId),
  )?.[0];
  if (holder) {
    return holder;
  }
  return story.hakoStolenItem?.kind === "visitor-item" &&
    story.hakoStolenItem.cardId === cardId
    ? "__hako-stolen-items__"
    : null;
}

function normalizeCombination(numbers: number[]): number[] {
  return [...numbers].sort((left, right) => left - right);
}

function findTileShadow(
  story: StoryState,
  tileId: string,
): string | null {
  return (
    Object.entries(story.slots).find(([, tileIds]) =>
      tileIds.includes(tileId),
    )?.[0] ?? null
  );
}

function requireHakobito(
  story: StoryState,
  playerId: string,
): HakobitoState {
  const record = story.hakobitoByPlayer[playerId];
  if (!record) {
    throw new RuleError(
      "NOT_HAKOBITO",
      "该玩家没有可控制的 Hakobito。",
    );
  }
  return record;
}

function assertHakobitoActive(
  record: HakobitoState,
): asserts record is HakobitoState & { status: "active" } {
  if (record.status !== "active") {
    throw new RuleError(
      "HAKOBITO_ELIMINATED",
      "该 Hakobito 已被危险物品移出游戏，本轮没有可用动作。",
    );
  }
}

function isEnemyTile(tileId: string): boolean {
  const category = requireTile(tileId).category;
  return category === "hako-onna" || category === "hakobito";
}

function requireTile(tileId: string): StoryTileDefinition {
  const tile = ALL_TILES.get(tileId);
  if (!tile) {
    throw new RuleError("UNKNOWN_STORY_TILE", `未知故事板块：${tileId}`);
  }
  return tile;
}

function item(
  id: string,
  displayName: string,
  portable = true,
  effectText: string | null = null,
): StoryTileDefinition {
  return {
    id,
    category: "item",
    displayName,
    effectText,
    portable,
  };
}

function visitorItemCard(
  id: string,
  officialNumber: string | null,
  officialName: string | null,
  officialText: string | null,
  group: VisitorItemCardGroup,
  verification: VisitorItemCardVerification = "confirmed",
  privateHouseRule: VisitorItemHouseRule | null = null,
): VisitorItemCardDefinition {
  return {
    id,
    officialNumber,
    officialName,
    officialText,
    group,
    verification,
    houseRule: privateHouseRule,
  };
}

function houseRule(
  houseRuleName: string,
  houseRuleText: string,
): VisitorItemHouseRule {
  return {
    houseRuleName,
    houseRuleText,
    houseRuleVersion: "0.1",
    houseRuleApproval: "user-confirmed",
    source: "private-house-rule",
  };
}

function weakness(id: string, displayName: string): StoryTileDefinition {
  return {
    id,
    category: "weakness",
    displayName,
    effectText: "不可直接使用；用于推断箱女的真正弱点。",
    portable: true,
  };
}

function shuffleValues<T>(values: T[]): T[] {
  for (let index = values.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    const value = values[index];
    const swapValue = values[swapIndex];
    if (value === undefined || swapValue === undefined) {
      continue;
    }
    values[index] = swapValue;
    values[swapIndex] = value;
  }
  return values;
}
