import type { MapLinkSnapshot, PublicBoardView } from "./board.ts";

export type RoomStatus = "lobby" | "setup" | "playing";
export type PlayerRole =
  | "unassigned"
  | "hako-onna"
  | "visitor"
  | "hakobito";
export type GamePhase =
  | "VISITOR_NOISE_STEP"
  | "VISITOR_MAIN_ACTION"
  | "P06_INTERRUPT_WINDOW"
  | "VISITOR_ACTION_DECLARED"
  | "VISITOR_ITEM_ANSWER"
  | "FORCED_PEEK"
  | "FIRE_EXTINGUISHER_RESPONSE"
  | "HAKO_TURN"
  | "GAME_OVER";
export type GameEndReason =
  | "visitors-escaped"
  | "hako-onna-defeated"
  | "hako-onna-given-rest"
  | "all-visitors-dead"
  | "visitors-no-longer-can-win"
  | "visitors-surrendered";
export type PendingTrigger = "none" | "made-noise" | "time-overdue";
export type NoiseCardStatus = "face-down" | "revealed" | "taken";
export type HakoTurnSubPhase =
  | "SCREAM"
  | "POWER_SET"
  | "POWER_ACTIVATE"
  | "MOVE"
  | "HAKO_TURN_END";
export type SetupSubPhase =
  | "VISITOR_ITEMS"
  | "SAFE_COMBINATION"
  | "WEAKNESS"
  | "BONES"
  | "HAKO_START"
  | "INITIAL_POWER";
export type VisitorItemPoolMode = "standard" | "house-unused-pool";
export type DangerousItemId =
  | "ST-ITEM-08"
  | "ST-ITEM-09"
  | "ST-ITEM-10";
export type StoryItemActionId = "ST-ITEM-07";

export interface ClientSession {
  roomCode: string;
  playerId: string;
  reconnectToken: string;
}

export interface PlayerSnapshot {
  playerId: string;
  displayName: string;
  role: PlayerRole;
  connected: boolean;
  isHost: boolean;
}

export interface PublicNoiseCard {
  position: number;
  status: NoiseCardStatus;
  value: number | null;
  selectable: boolean;
}

export interface PublicNoiseView {
  revision: number;
  phase: GamePhase;
  actorId: string | null;
  currentVisitorId: string | null;
  visitorOrder: string[];
  hakoOnnaId: string;
  pendingTrigger: PendingTrigger;
  winner: "visitors" | "hako-onna" | null;
  endReason: GameEndReason | null;
  noise: {
    cards: PublicNoiseCard[];
    revealedTotal: number;
    remainingFaceDown: number;
    canPass: boolean;
    passBlockedByZero: boolean;
    passBlockedByRequiredNoise: boolean;
    requiredSuccesses: number;
    completedSuccesses: number;
    round: number;
  };
  /** 服务端过滤后的动作列表，非当前行动者会收到空数组。 */
  allowedActions: string[];
}

/** 故事板块只包含可从已核实资料得到的字段，未知内容保持 null。 */
export type StoryTileCategory =
  | "empty"
  | "diary"
  | "combination"
  | "hakobito"
  | "item"
  | "weakness"
  | "hako-onna";

export interface StoryTileSnapshot {
  id: string;
  category: StoryTileCategory;
  displayName: string;
  effectText: string | null;
  portable: boolean;
}

export type PeekResultEffect =
  | "enemy-revealed"
  | "diary-revealed"
  | "safe-found"
  | "secret-exit"
  | "bones"
  | "empty"
  | "portable"
  | "conditional";

export type PeekReplacementKind = "empty" | "own-tile" | "none";

/**
 * 一次移除的最终补位记录。Peek 结果只发送给行动者本人；
 * 第三方只通过公开等待态知道补位是否完成。
 */
export interface PeekReplacementRecordView {
  removedTileId: string;
  replacementKind: PeekReplacementKind;
  replacementTile: StoryTileSnapshot | null;
  publiclyOccupiedAfterResolution: boolean;
}

export interface PeekTileResultView {
  tileId: string;
  category: StoryTileCategory;
  effect: PeekResultEffect;
  publiclyRevealed: boolean;
  replacedByEmptyTileId: string | null;
  replacement: PeekReplacementRecordView | null;
}

export type VisitorWinRoute = "secret-exit" | "bones";

export interface PeekResultView {
  shadowId: string;
  tiles: StoryTileSnapshot[];
  /** 完整、稳定的逐板块结算结果；界面不得用 primaryOutcome 代替。 */
  results: PeekTileResultView[];
  enemyTileIds: string[];
  enemyPlayerIds: string[];
  diaryTileIds: string[];
  safeTileIds: string[];
  secretExitTileIds: string[];
  bonesTileIds: string[];
  portableTileIds: string[];
  visitorsWinRoute: VisitorWinRoute | null;
  visitorDied: boolean;
  /** 仅决定界面重点；所有 results 已独立结算。 */
  primaryOutcome:
    | "empty"
    | "portable"
    | "diary"
    | "hazard"
    | "safe"
    | "visitors-win"
    | "conditional";
  /** 兼容既有 UI 和存档；始终等于 primaryOutcome。 */
  outcome:
    | "empty"
    | "portable"
    | "diary"
    | "hazard"
    | "safe"
    | "visitors-win"
    | "conditional";
  canTake: boolean;
  canLeave: boolean;
  message: string;
}

export type VisitorDeclaredActionType = "move" | "peek" | "use-item";
export type VisitorItemActionCardId =
  | "V01"
  | "V02"
  | "V03"
  | "V04"
  | "V05"
  | "V06"
  | "V07"
  | "V10"
  | "V11";
export type VisitorItemFloor = "basement" | "first" | "second";

export type VisitorItemUseRequest =
  | {
      kind: "smartphone-set-power";
      slot: "left" | "right";
    }
  | {
      kind: "smartphone-hand";
      position: number;
    }
  | {
      kind: "dowsing-rod";
    }
  | {
      kind: "ouija-board";
      roomId: string;
    }
  | {
      kind: "camera";
      roomId: string;
    }
  | {
      kind: "flashlight";
      shadowId: string;
    }
  | {
      kind: "crowbar";
    }
  | {
      kind: "letter-from-black-dream";
    }
  | {
      kind: "ventriloquist-doll";
      roomId: string;
    }
  | {
      kind: "suitcase";
    };

export type VisitorItemAnswer =
  | {
      kind: "floor";
      floor: VisitorItemFloor;
    }
  | {
      kind: "yes-no";
      value: boolean;
    };

export type VisitorDeclaredAction =
  | {
      type: "move";
      roomId: string;
    }
  | {
      type: "peek";
      shadowId: string;
      /** V13 必须在公开 Peek 声明时决定；服务端在揭示板块前再次校验。 */
      useInfraredGoggles?: boolean | undefined;
    }
  | {
      type: "useItem";
      itemId: DangerousItemId;
      shadowId: string;
    }
  | {
      type: "useVisitorItem";
      cardId: VisitorItemActionCardId;
      request: VisitorItemUseRequest;
    }
  | {
      type: "useStoryItem";
      itemId: StoryItemActionId;
      target: {
        kind: "set-power-slot";
        slot: "left" | "right";
      };
    };

export interface VisitorActionDeclarationView {
  playerId: string;
  kind: VisitorDeclaredActionType;
  /** 桌面规则要求公开的声明目标。 */
  roomId: string;
  roomName: string;
  shadowId: string | null;
  shadowLabel: string | null;
  itemId: DangerousItemId | null;
  visitorItemCardId: VisitorItemActionCardId | null;
  storyItemId: StoryItemActionId | null;
  useInfraredGoggles: boolean;
  setPowerSlot: "left" | "right" | null;
  itemName: string | null;
  status: "interrupt-window" | "declared" | "resolved" | "interrupted";
  message: string;
}

export interface VisitorItemCardUseAvailability {
  cardId: VisitorItemActionCardId;
  canUse: boolean;
  reason: string;
}

/** 只发送给当前、可行动且尚未消耗主动作的访客。 */
export interface VisitorItemActionAvailabilityView {
  cards: VisitorItemCardUseAvailability[];
  setPowerSlots: {
    left: boolean;
    right: boolean;
  };
  handCardCount: number;
  ouijaBoardRoomIds: string[];
  ventriloquistRoomIds: string[];
  cameraRoomIds: string[];
  flashlightShadowIds: string[];
  crowbarAvailable: boolean;
  crowbarBarrier: DoorBarrierView | null;
  message: string;
}

export interface InfraredGogglesStateView {
  cardId: "V13";
  ownerPlayerId: string;
  ownerPlayerName: string;
  location: "visitor-item-area" | "hako-stolen-items";
  status: "faceup" | "facedown";
  usedAtTurnId: string | null;
  message: string;
}

/**
 * 普通同房物品致死时公开的敌人揭示。
 * 事件保存 Hako Onna 板块的正面快照，因此棋盘翻回背面后仍然可见。
 */
export interface PublicEnemyRevealView {
  kind: "same-room-item-death";
  sourcePlayerId: string;
  sourcePlayerName: string;
  sourceCardId: string | null;
  sourceItemId: string | null;
  tile: StoryTileSnapshot;
  roomId: string;
  roomName: string;
  shadowId: string;
  shadowLabel: string | null;
  actionId: string;
  message: string;
}

/** 只发送给使用 V13 并实际揭示 Diary 的访客。 */
export interface PendingInfraredRewardView {
  pendingPeekId: string;
  diaryTileIds: string[];
  diaryNumbers: number[];
  /** 奖励完成后再处理的同一 Peek 便携板块；只向奖励接收者显示。 */
  portableTileIds: string[];
  candidates: VisitorItemCardSnapshot[];
  message: string;
}

/** 只发送给当前行动者的完整补位候选。 */
export interface PendingReplacementView {
  pendingReplacementId: string;
  playerId: string;
  playerName: string;
  playerConnected: boolean;
  roomId: string;
  roomName: string;
  shadowId: string;
  currentStep: number;
  totalSteps: number;
  removedTileCategory: StoryTileCategory;
  emptyAvailable: boolean;
  ownTileCandidates: StoryTileSnapshot[];
  canChooseEmpty: boolean;
  canChooseOwnTile: boolean;
  canSkip: boolean;
  message: string;
}

/** 全桌可见的等待态；不包含隐藏板块、候选或真实 tileId。 */
export interface PendingReplacementStatusView {
  waitingPlayerId: string;
  waitingPlayerName: string;
  waitingPlayerConnected: boolean;
  currentStep: number;
  totalSteps: number;
  message: string;
}

/** 只向持有 Strange Charm 的访客发送槽位可用性。 */
export interface StoryItemActionAvailabilityView {
  item: StoryTileSnapshot;
  setPowerSlots: {
    left: boolean;
    right: boolean;
  };
  canUse: boolean;
  message: string;
}

/** 问答界面只发送给箱女；真实答案与 P09 权限不会进入其他玩家快照。 */
export interface VisitorItemQuestionView {
  pendingUseId: string;
  cardId: VisitorItemActionCardId;
  cardName: string;
  question: string;
  answerKind: VisitorItemAnswer["kind"];
  trueAnswer: VisitorItemAnswer;
  options: VisitorItemAnswer[];
  p09Active: boolean;
  canAnswer: boolean;
  message: string;
}

/** 最近一次成功物品结果只发送给使用者本人。 */
export interface VisitorItemUseResultView {
  pendingUseId: string;
  cardId: VisitorItemActionCardId;
  cardName: string;
  status: "resolved";
  viewedPower: PowerCardSnapshot | null;
  answer: VisitorItemAnswer | null;
  timeOfDespairOutcome:
    | "moved"
    | "already-at-bottom"
    | null;
  ventriloquistResult: V10PublicResultView | null;
  suitcaseResult: SuitcaseUseResultView | null;
  cameraResult: CameraUseResultView | null;
  flashlightResult: FlashlightUseResultView | null;
  crowbarResult: CrowbarUseResultView | null;
  message: string;
}

/** Camera 的结果只反映是否存在 Diary，不包含编号、Shadow 或数量。 */
export interface CameraUseResultView {
  roomId: string;
  roomName: string;
  hasDiary: boolean;
  message: string;
}

export interface FlashlightInspectedTileView extends StoryTileSnapshot {
  faceUp: boolean;
}

/** Flashlight 结果只向使用者发送，并保持 Shadow 内的真实叠放顺序。 */
export interface FlashlightUseResultView {
  shadowId: string;
  roomId: string;
  roomName: string;
  inspectedTiles: FlashlightInspectedTileView[];
  enemyDetected: boolean;
  message: string;
}

/** Crowbar 只公开本来就可见的 Door Barrier 连接信息。 */
export interface CrowbarUseResultView {
  removedBarrier: DoorBarrierView;
  message: string;
}

/**
 * Strange Charm 的公开结果只包含物品、使用者和槽位。
 * 被移除 Power 的卡面只进入箱女自己的快照。
 */
export interface StoryItemUseResultView {
  kind: "STORY_ITEM_USE";
  itemId: "ST-ITEM-07";
  itemName: "Strange Charm";
  playerId: string;
  slot: "left" | "right";
  outcome: "resolved" | "same-room-death";
  actionId: string;
  turnId: string;
  removedPower: PowerCardSnapshot | null;
  message: string;
}

/** Suitcase 的公开状态；Empty tile 的内部 ID 永远不在这里。 */
export interface SuitcaseStateView {
  suitcaseId: string;
  roomId: string;
  roomName: string;
  sourcePlayerId: string;
  sourcePlayerName: string;
  cardId: "V11";
  shadowId: string;
  status: "active";
  message: string;
}

/** 只进入使用者自己的 lastVisitorItemUse。 */
export interface SuitcaseUseResultView {
  suitcaseId: string;
  roomId: string;
  roomName: string;
  shadowId: string;
  emptyTileId: string;
  message: string;
}

export interface V10InspectedTileView extends StoryTileSnapshot {
  faceUp: boolean;
}

export interface V10InspectedShadowView {
  shadowId: string;
  roomId: string;
  mapTileId: string;
  label: string | null;
  labelVerification: "confirmed" | "pending";
  tiles: V10InspectedTileView[];
}

/**
 * V10 的完整检查结果只发送给箱女。公开结果另行裁剪，不能复用本结构。
 */
export interface V10InspectionView {
  pendingUseId: string;
  actionId: string;
  playerId: string;
  roomId: string;
  roomName: string;
  status: "awaiting_inspection" | "resolved";
  shadows: V10InspectedShadowView[];
  foundDollMary: boolean;
  diaryTiles: V10InspectedTileView[];
  maryAnnouncement: "I am Mary!" | null;
  revealedDiaryTileIds: string[];
  message: string;
}

/** 所有玩家可见的 V10 结果，不包含 Mary/其他板块的真实 Shadow。 */
export interface V10PublicResultView {
  pendingUseId: string;
  roomId: string;
  roomName: string;
  status: "awaiting_inspection" | "resolved";
  maryAnnouncement: "I am Mary!" | null;
  revealedDiaryTileIds: string[];
  revealedDiaryNumbers: number[];
  replacementRecords: PeekReplacementRecordView[];
  message: string;
}

export type WalkieCheckInStatus =
  | "pending"
  | "active"
  | "declined"
  | "cancelled"
  | "ended"
  | "invalid";

export interface WalkieParticipantItemsView {
  playerId: string;
  displayName: string;
  visitorItemCards: VisitorItemCardSnapshot[];
  storyItems: StoryTileSnapshot[];
}

export interface WalkieMessageView {
  messageId: string;
  senderPlayerId: string;
  text: string;
  createdAt: number;
}

/**
 * Check In 状态只按参与者裁剪下发。正文不会进入公共日志或普通快照，
 * 物品展示也只取参与者当前合法持有的 Visitor Item cards 与 Story tiles。
 */
export interface WalkieCheckInView {
  checkInId: string;
  status: WalkieCheckInStatus;
  initiatorPlayerId: string;
  targetPlayerId: string;
  participants: WalkieParticipantItemsView[];
  messages: WalkieMessageView[];
  canAccept: boolean;
  canDecline: boolean;
  canCancel: boolean;
  canEnd: boolean;
  canSend: boolean;
  message: string;
}

export type VisitorItemCardGroup = "basic" | "advanced";
export type VisitorItemCardVerification =
  | "confirmed"
  | "pending"
  | "conflict";

/**
 * 私人房规与官方卡文分开保存。以后取得官方资料时，两侧字段可以同时保留。
 */
export interface VisitorItemHouseRule {
  houseRuleName: string;
  houseRuleText: string;
  houseRuleVersion: "0.1";
  houseRuleApproval: "user-confirmed";
  source: "private-house-rule";
}

/** Visitor Item card 与 Story tile 是两种不同对象。 */
export interface VisitorItemCardSnapshot {
  id: string;
  officialNumber: string | null;
  officialName: string | null;
  officialText: string | null;
  group: VisitorItemCardGroup;
  verification: VisitorItemCardVerification;
  houseRule?: VisitorItemHouseRule;
}

/** 全桌公开的 Visitor Item card 归属；具体查看内容仍由各卡规则裁剪。 */
export interface VisitorItemTableEntryView {
  playerId: string;
  playerName: string;
  card: VisitorItemCardSnapshot;
  faceUp: boolean;
  location: "visitor-item-area" | "hako-stolen-items";
}

export type HakoStolenItemView =
  | {
      kind: "visitor-item";
      card: VisitorItemCardSnapshot;
      faceUp: boolean;
    }
  | {
      kind: "story-tile";
      tile: StoryTileSnapshot;
      faceUp: boolean;
    };

/**
 * P07 的公开结果保留中断事实；stolenItem 与 returnedItem 只向箱女和
 * 被中断访客下发，其他访客固定收到 null。
 */
export interface P07InterruptResultView {
  kind: "P07_I_WANT_HER";
  officialName: "I Want Her";
  status: "resolved";
  interruptedPlayerId: string;
  originalActionCancelled: true;
  stolenItem: HakoStolenItemView | null;
  returnedItem: HakoStolenItemView | null;
  message: string;
}

export interface P08BindingView {
  kind: "P08_MY_DEAR_MARY";
  officialName: "My Dear Mary";
  recipientPlayerId: string;
  maryTileId: "ST-ITEM-05";
  cardLocation: "recipient";
  status: "active";
  faceUp: true;
  requiredNoiseSuccesses: 2;
  completedNoiseSuccesses: number;
  /** held 表示仍在原接收者手中；stolen 表示已被 P07 抢离但绑定继续。 */
  maryLinkStatus: "held" | "stolen";
  assignedVisitorTurnId: string;
  message: string;
}

export interface P08InterruptResultView {
  kind: "P08_MY_DEAR_MARY";
  officialName: "My Dear Mary";
  status: "resolved";
  outcome: "bound" | "nothing-happened";
  recipientPlayerId: string | null;
  cardLocation: "recipient" | "hand";
  originalActionCancelled: false;
  originalActionState:
    | "resumed"
    | "paused-for-required-noise";
  message: string;
}

export interface P10StateView {
  kind: "P10_THE_PHONE_RINGS";
  officialName: "The Phone Rings";
  usedThisGame: boolean;
  status: "inactive" | "active" | "complete";
  triggeredByPlayerId: string | null;
  triggerTurnId: string | null;
  targetRoomId: "living-room";
  targetRoomName: "Living Room";
  completedByPlayerId: string | null;
  completedAtActivation: boolean;
  message: string;
}

export type FreeActionOfferStatus =
  | "pending"
  | "accepted"
  | "declined"
  | "cancelled"
  | "invalid";

export type FreeActionOfferKind = "offer" | "request";

/**
 * 只发送给 offer/request 的两名参与者。未参与玩家无法取得 tile、offerId
 * 或响应权限。
 */
export interface FreeActionOfferView {
  offerId: string;
  kind: FreeActionOfferKind;
  fromPlayerId: string;
  toPlayerId: string;
  initiatedByPlayerId: string;
  roomId: string;
  roomName: string;
  status: FreeActionOfferStatus;
  createdAtTurnId: string;
  tile: StoryTileSnapshot;
  canAccept: boolean;
  canDecline: boolean;
  canCancel: boolean;
  message: string;
}

/** 某访客因同房展示或合法转入而持久知道的板块。 */
export interface KnownTileView {
  tile: StoryTileSnapshot;
  ownerPlayerId: string | null;
  shownByPlayerId: string;
  roomId: string;
  roomName: string;
  turnId: string;
}

export interface FreeActionEligibleVisitor {
  playerId: string;
  displayName: string;
  connected: boolean;
}

/** 服务端按查看者裁剪的免费行动状态；不包含其他玩家私有持有。 */
export interface FreeActionAvailabilityView {
  canExchange: boolean;
  canDiscard: boolean;
  canShareInformation: boolean;
  canRespondToOffer: boolean;
  eligibleVisitors: FreeActionEligibleVisitor[];
  /** 只对 V08 持有者返回其他 V08 持有者，不包含房间信息。 */
  walkieCheckInTargets: FreeActionEligibleVisitor[];
  transferableTileIds: string[];
  discardableTileIds: string[];
  emptyShadowIds: string[];
  message: string;
}

export interface FreeActionEventView {
  kind:
    | "show"
    | "offer"
    | "request"
    | "accepted"
    | "declined"
    | "cancelled"
    | "invalid"
    | "discarded"
    | "share-information";
  actorPlayerId: string;
  counterpartyPlayerId: string | null;
  roomId: string | null;
  roomName: string | null;
  shadowId: string | null;
  message: string;
}

export interface PowerInterruptEntryView {
  cardId: "P06" | "P07" | "P08" | "P10";
  actionId: string;
  status: "resolved";
}

export interface P06ForcedPeekView {
  playerId: string;
  roomId: string;
  roomName: string;
  source: "P06";
  status: "pending" | "resolved";
  message: string;
}

/** 仅供当前猜码访客使用，不包含真实密码或历史猜测。 */
export interface SafeAttemptView {
  shadowId: string;
}

export interface DangerousItemTargetView {
  itemId: DangerousItemId;
  shadowId: string;
  roomId: string;
}

export interface DangerousItemUseResultView {
  itemId: DangerousItemId;
  itemName: string;
  targetShadowId: string;
  targetRoomId: string;
  outcome:
    | "hako-defeated"
    | "wrong-weakness"
    | "not-hako"
    | "hakobito-removed"
    | "mixed-target-removed";
  removedTileIds: string[];
  removedTileNames: string[];
  removedHakobitoPlayerIds: string[];
  remainingHakoTileId: string | null;
  userDied: boolean;
  message: string;
}

export interface FireExtinguisherResponseView {
  status: "waiting";
  canRespond: boolean;
  availableActions: Array<
    "fireExtinguisher.use" | "fireExtinguisher.decline"
  >;
}

export interface FireExtinguisherResultView {
  outcome: "cancelled-hako-turn";
  itemName: "Fire Extinguisher";
  noiseReset: true;
  nextVisitorId: string;
  message: string;
}

export interface PowerInterruptEnemyView {
  tile: StoryTileSnapshot;
  roomId: string;
  roomName: string;
  victimPlayerIds: string[];
}

export interface PowerInterruptVictimView {
  playerId: string;
  discardedTiles: StoryTileSnapshot[];
  discardedVisitorItemCards: VisitorItemCardSnapshot[];
  hakobitoTileId: string;
  causingEnemyTileIds: string[];
}

/** P05 完成后的公开中断记录；不包含 Shadow、私有候选或内部判定数据。 */
export interface PowerInterruptResultView {
  kind: "P05_IMMEDIATELY_BEHIND_YOU";
  officialName: "I'm Behind You";
  sourceEvent: "made-noise";
  status: "resolved";
  unlockedPowerCount: number;
  victimPlayerIds: string[];
  victims: PowerInterruptVictimView[];
  revealedEnemies: PowerInterruptEnemyView[];
  revealedEnemyTileIds: string[];
  winner: "visitors" | "hako-onna" | null;
  message: string;
}

export interface HakoMovePreviewShadow {
  shadowId: string;
  roomId: string;
  tiles: StoryTileSnapshot[];
  faceUp: boolean;
}

export interface P04TilePreview {
  tile: StoryTileSnapshot;
  sourceShadowId: string;
  faceUp: boolean;
  legalTargetShadowIds: string[];
}

export interface P04ShadowPreview {
  shadowId: string;
  roomId: string;
  mapTileId: string;
  label: string | null;
  labelVerification: "confirmed" | "pending";
  tiles: P04TilePreview[];
}

/** 只通过箱女私有预览回执与箱女快照发送。 */
export interface P04RoomPreview {
  roomId: string;
  roomName: string;
  shadows: P04ShadowPreview[];
}

export interface PendingP04View {
  stage: "PENDING_P04_ROOM" | "PENDING_P04_REARRANGE";
  roomId: string | null;
}

/** 只发送给箱女本人的目标房间调查结果。 */
export interface HakoMovePreview {
  roomId: string;
  currentRoomId: string;
  currentShadowId: string;
  legalRoomIds: string[];
  shadows: HakoMovePreviewShadow[];
}

/** 公开的起始设置状态；候选房间不包含箱女最终选择。 */
export interface HakoStartSetupView {
  phase: "SETUP_HAKO_START";
  candidateRoomIds: string[];
  canChoose: boolean;
}

export interface HakoStartPreviewShadow {
  shadowId: string;
  roomId: string;
  label: string | null;
  labelVerification: "confirmed" | "pending";
  tiles: StoryTileSnapshot[];
}

/** 只通过箱女本人的预览回执发送，不进入公共快照。 */
export interface HakoStartPreview {
  roomId: string;
  roomName: string;
  shadows: HakoStartPreviewShadow[];
}

export interface SetupBonesCandidate {
  shadowId: string;
  roomId: string;
  roomName: string;
  label: string | null;
}

export interface WaitingSetupView {
  status: "waiting";
  message: "箱女正在秘密布置。";
}

export interface VisitorItemSetupOrderEntry {
  playerId: string;
  playerName: string;
  selectedCard: VisitorItemCardSnapshot | null;
  status: "waiting" | "choosing" | "completed";
}

/** 访客初始物品选择阶段的全桌公开视图。 */
export interface VisitorItemSetupView {
  status: "visitor-items";
  step: "VISITOR_ITEMS";
  stepNumber: 1;
  totalSteps: 6;
  poolMode: VisitorItemPoolMode;
  order: VisitorItemSetupOrderEntry[];
  currentChooserPlayerId: string | null;
  currentChooserPlayerName: string | null;
  currentChooserPosition: number | null;
  currentChooserConnected: boolean;
  remainingCards: VisitorItemCardSnapshot[];
  canChoose: boolean;
  message: string;
}

/** 当前设置步骤及其私有候选只发送给箱女本人。 */
export interface HakoSetupView {
  status: "hako";
  step: SetupSubPhase;
  stepNumber: number;
  totalSteps: 6;
  safeCombinationOptions: number[];
  weaknessOptions: StoryTileSnapshot[];
  bonesCandidates: SetupBonesCandidate[];
  initialPowerCandidates: PowerCardSnapshot[];
  initialPowerDisabledCardIds: string[];
}

export type SetupView =
  | VisitorItemSetupView
  | WaitingSetupView
  | HakoSetupView;

export type PowerCardGroup = "basic" | "advanced";
export type PowerVerification = "confirmed" | "pending" | "conflict";
export type PowerEffectStatus =
  | "implemented"
  | "pending"
  | "conflict"
  | "excluded";

/** 能力牌内容只发送给箱女本人。 */
export interface PowerCardSnapshot {
  id: string;
  officialNumber: string;
  printedNumber: string;
  officialName: string;
  officialText: string;
  group: PowerCardGroup;
  verification: PowerVerification;
  effectStatus: PowerEffectStatus;
  unlocked: boolean;
  requiredUnlockedPowers: number;
}

export interface PowerSetSlotView {
  left: PowerCardSnapshot | null;
  right: PowerCardSnapshot | null;
}

export interface DoorBarrierCandidate {
  linkId: string;
  fromRoomId: string;
  toRoomId: string;
  kind: MapLinkSnapshot["kind"];
}

export interface DoorBarrierView extends DoorBarrierCandidate {
  barrierId: "M01";
  placedOnTurn: number;
  removeOnTurn: number;
}

export interface ScreamResultView {
  roomId: string;
  roomName: string;
  message: string;
}

export interface HakoScreamResultView {
  roomId: string;
  roomName: string;
  drawnCard: PowerCardSnapshot | null;
  outcome: "kept" | "returned-to-bottom" | "time-of-despair" | "empty-deck";
  bonusCards: PowerCardSnapshot[];
}

export interface HakoPowerTurnView {
  currentSubPhase: HakoTurnSubPhase;
  turnNumber: number;
  drawPileCount: number;
  hand: PowerCardSnapshot[];
  setPowers: PowerSetSlotView;
  unlockedPowerIds: string[];
  screamUsed: boolean;
  powerSetActionUsed: boolean;
  activatedPowerIds: string[];
  lastScream: HakoScreamResultView | null;
  doorBarrier: DoorBarrierView | null;
  doorBarrierOptions: DoorBarrierCandidate[];
  p03BlockedThisTurn: boolean;
  moveLimit: number;
  hakoMoveFinished: boolean;
  pendingP04: PendingP04View | null;
}

export interface PublicPowerTableView {
  currentSubPhase: HakoTurnSubPhase | null;
  filledSetPowerSlots: number;
  doorBarrier: DoorBarrierView | null;
  secretPowerPending: boolean;
}

export interface LocationTileView {
  tile: StoryTileSnapshot;
  faceUp: boolean;
}

export interface HakoTurnView {
  currentRoomId: string;
  currentShadowId: string;
  /** 仅箱女本人可见的 LOCATION 栈内容。 */
  locationTiles: LocationTileView[];
  legalRoomIds: string[];
  canMove: boolean;
  moveUsed: boolean;
  movesUsed: number;
  moveLimit: number;
  hakoMoveFinished: boolean;
  allowedActions: string[];
  preview: HakoMovePreview | null;
  /** P04 的私有房间预览；普通访客永远收到 null。 */
  p04Preview: P04RoomPreview | null;
  allHakobitoReady: boolean;
  power: HakoPowerTurnView;
}

export type HakoDiaryPowerState =
  | "not-acquired"
  | "hand"
  | "left-slot"
  | "right-slot"
  | "used"
  | "out-of-play";

/**
 * 箱女私有 Diary 档案中的固定 D01–D10 → P01–P10 对应项。
 * unlocked 只来自服务器真实 diaryTiles；powerState 只来自服务端 Power 状态。
 */
export interface HakoDiaryArchiveEntryView {
  diaryId: string;
  diaryTileId: string;
  diaryNumber: number;
  unlocked: boolean;
  power: PowerCardSnapshot;
  powerState: HakoDiaryPowerState;
  /** 例如 P02 尚不足 3 张已解锁 Power 时的临时阻塞。 */
  activationBlockedByUnlockedCount: boolean;
}

/** 固定十项的私有档案；不包含牌堆顺序或其他隐藏卡。 */
export interface HakoDiaryArchiveView {
  unlockedCount: number;
  totalCount: 10;
  entries: HakoDiaryArchiveEntryView[];
}

/** 箱女本人持续可见的私有栏信息；普通访客始终收到 null。 */
export interface HakoPrivateView {
  currentRoomId: string;
  currentRoomName: string;
  currentShadowId: string;
  currentShadowLabel: string;
  currentShadowPosition: number;
  hakoTile: StoryTileSnapshot;
  weaknessTile: StoryTileSnapshot;
  diaryArchive: HakoDiaryArchiveView;
}

export type HakobitoMovePreview = HakoMovePreview;

export interface HakobitoTurnView {
  playerId: string;
  tileId: string;
  status: "active" | "eliminated";
  eliminatedAt: number | null;
  eliminatedAtRound: number | null;
  eliminatedByActionId: string | null;
  eliminatedByItemId: DangerousItemId | null;
  message: string;
  currentRoomId: string;
  currentShadowId: string;
  legalRoomIds: string[];
  canMove: boolean;
  moveUsed: boolean;
  ready: boolean;
  allowedActions: string[];
  preview: HakobitoMovePreview | null;
}

export interface VisitorSurrenderPlayerView {
  playerId: string;
  displayName: string;
  approved: boolean;
  connected: boolean;
  initiatedBy: boolean;
}

/** 全桌公开的放弃请求；不包含任何私有物品或内部胜机公式。 */
export interface VisitorSurrenderView {
  requestId: string;
  initiatedByPlayerId: string;
  initiatedByPlayerName: string;
  requiredPlayers: VisitorSurrenderPlayerView[];
  awaitingPlayerIds: string[];
  startedTurnId: string;
  startedRound: number;
  status: "pending";
  message: string;
}

export interface RoomSnapshot {
  roomCode: string;
  status: RoomStatus;
  revision: number;
  visitorItemPoolMode: VisitorItemPoolMode;
  players: PlayerSnapshot[];
  you: {
    playerId: string;
    displayName: string;
    role: PlayerRole;
    isHost: boolean;
    canAct: boolean;
  };
  canStart: boolean;
  game: PublicNoiseView | null;
  board: PublicBoardView | null;
  /** 访客仅收到等待视图；箱女收到当前步骤和私有候选。 */
  setup: SetupView | null;
  hakoStartSetup: HakoStartSetupView | null;
  /** 仅带有待处理拿走/留下选择时出现，并且只发送给调查者。 */
  pendingPeek: PeekResultView | null;
  /** 完整补位候选只发送给当前行动者。 */
  pendingReplacement: PendingReplacementView | null;
  /** 其他玩家只收到不包含候选和真实板块 ID 的公开等待态。 */
  pendingReplacementStatus: PendingReplacementStatusView | null;
  /** 保留调查者最近一次私有查看结果，重连后仍可查看。 */
  lastPeek: PeekResultView | null;
  /** 只包含当前查看者自己携带的板块，不向其他玩家公开。 */
  yourTiles: StoryTileSnapshot[];
  /** 从 yourTiles 派生的物品牌，只对当前玩家可见。 */
  yourItems: StoryTileSnapshot[];
  /** 仅当前访客查看 Safe 后短暂出现；不含真实密码。 */
  safeAttempt: SafeAttemptView | null;
  /** 当前访客私有危险物品的当前房间 Shadow 目标。 */
  dangerousItemTargets: DangerousItemTargetView[];
  /** 只向使用危险物品者本人保留的最近结果。 */
  lastDangerousItemUse: DangerousItemUseResultView | null;
  /** 公共等待窗；canRespond 与可用动作只对当前响应者本人有效。 */
  fireExtinguisherResponse: FireExtinguisherResponseView | null;
  /** 不含响应者身份，重连后仍可显示取消与重置结果。 */
  lastFireExtinguisherResult: FireExtinguisherResultView | null;
  /** P05 已自动结算后的公开结果；触发前始终为 null。 */
  lastPowerInterruptResult: PowerInterruptResultView | null;
  /** 访客公开声明与 P06 中断状态；不含箱女手牌或 P06 是否设置。 */
  visitorAction: VisitorActionDeclarationView | null;
  /** 仅当前访客可见的 V01–V03 合法使用入口。 */
  visitorItemAction: VisitorItemActionAvailabilityView | null;
  /** 仅箱女的私有问答界面，含其真实答案与 P09 是否正在生效。 */
  visitorItemQuestion: VisitorItemQuestionView | null;
  /** 仅使用者本人保留的最近一次物品结果。 */
  lastVisitorItemUse: VisitorItemUseResultView | null;
  /** 仅当前持有者可声明使用 Strange Charm 的槽位信息。 */
  storyItemAction: StoryItemActionAvailabilityView | null;
  /** Strange Charm 的公开使用结果；Power 卡面只对箱女非空。 */
  lastStoryItemUse: StoryItemUseResultView | null;
  /** 仅箱女可见的 V10 目标房间完整真实检查。 */
  v10Inspection: V10InspectionView | null;
  /** V10 成功检查后的公开结果；秘密板块与 Mary Shadow 不在其中。 */
  lastV10Result: V10PublicResultView | null;
  /** V11 使用后的公开房间与动态 Shadow 绑定；不含 Empty tile ID。 */
  suitcaseState: SuitcaseStateView | null;
  /** Walkie Talkie Check In 只发送给两名参与者。 */
  walkieCheckIn: WalkieCheckInView | null;
  /** P06 强制 Peek 的公开等待状态；调查结果仍只走 lastPeek/pendingPeek。 */
  forcedPeek: P06ForcedPeekView | null;
  /** 仅当前查看者自己的 Visitor Item cards。 */
  yourVisitorItemCards: VisitorItemCardSnapshot[];
  /** 全桌公开的 Visitor Item card 归属；不含未使用池或查看结果。 */
  visitorItemTable: VisitorItemTableEntryView[];
  /** V13 的公开持有者与朝向；奖励候选和内部卡池不会进入这里。 */
  infraredGoggles: InfraredGogglesStateView | null;
  /** 最近一次同房物品死亡时公开的 Hako Onna Shadow；全桌一致。 */
  lastPublicEnemyReveal: PublicEnemyRevealView | null;
  /** 只有 V13 使用者本人收到待选奖励；其他玩家固定为 null。 */
  pendingInfraredReward: PendingInfraredRewardView | null;
  /** 仅箱女在中断窗口看到的被中断访客公开物品牌。 */
  interruptVisitorItems: VisitorItemCardSnapshot[];
  /** Hako Onna board 的 STOLEN ITEMS；仅箱女可见。 */
  hakoStolenItem: HakoStolenItemView | null;
  /** 最近一次 P07 结果；秘密对象内容按查看者裁剪。 */
  lastP07Interrupt: P07InterruptResultView | null;
  /** P08 面朝上交给 Mary 持有者的公开持久绑定。 */
  p08Binding: P08BindingView | null;
  /** P08 中断的公开结果；原行动从不被 P08 取消。 */
  lastP08Interrupt: P08InterruptResultView | null;
  /** P10 的公开每局一次状态、持续效果与到达结果。 */
  p10State: P10StateView | null;
  /** 当前是否有一致放弃请求及其公开确认状态。 */
  visitorSurrender: VisitorSurrenderView | null;
  /** 当前查看者针对放弃请求可执行的动作。 */
  canStartSurrender: boolean;
  canApproveSurrender: boolean;
  canWithdrawSurrender: boolean;
  canCancelSurrender: boolean;
  /** 本回合同一次访客中断中已结算的 Power 顺序。 */
  interruptChain: PowerInterruptEntryView[];
  /** 仅当前查看者因合法展示或转入而知道的板块内容。 */
  knownTiles: KnownTileView[];
  /** 仅与当前查看者有关的待处理或最近失效的交换请求。 */
  tileOffers: FreeActionOfferView[];
  /** 免费行动的公开发生事实；不含板块 ID、类别或名称。 */
  lastFreeAction: FreeActionEventView | null;
  /** 按查看者裁剪的免费行动能力和可选目标。 */
  freeAction: FreeActionAvailabilityView | null;
  /** 仅在箱女本人的 HAKO_TURN 中带有秘密位置和预览。 */
  hakoOnnaState: HakoTurnView | null;
  /** 仅箱女本人可见的持续信息；访客快照始终为 null。 */
  hakoPrivateInfo: HakoPrivateView | null;
  /** 仅发送给对应死亡玩家本人。 */
  hakobitoState: HakobitoTurnView | null;
  /** 公开桌面状态：不包含手牌、牌堆顺序或 Set Power 的卡牌 ID。 */
  powerTable: PublicPowerTableView | null;
  /** Scream 按官方规则公开箱女所在房间，但不公开 Shadow。 */
  lastScream: ScreamResultView | null;
  log: string[];
}

export interface SessionResponse {
  session: ClientSession;
  snapshot: RoomSnapshot;
}

export interface ReconnectResponse extends SessionResponse {
  replacedSocketId: string | null;
}

export interface ActionResult {
  snapshot: RoomSnapshot;
  duplicate: boolean;
}

export interface RoomDescription {
  roomCode: string;
  status: RoomStatus;
  playerCount: number;
}
