import type {
  DoorBarrierCandidate,
  DoorBarrierView,
  HakoPowerTurnView,
  HakoScreamResultView,
  HakoTurnSubPhase,
  P10StateView,
  PendingP04View,
  PowerCardGroup,
  PowerCardSnapshot,
  PowerEffectStatus,
  PowerSetSlotView,
  PowerVerification,
  PublicPowerTableView,
  ScreamResultView,
} from "@hako/shared";

import {
  boardLinks,
  roomName,
  type BoardState,
} from "./board.ts";
import { RuleError } from "../rules/noise.ts";

export type PowerSlot = "left" | "right";

export interface PowerCardDefinition {
  id: string;
  officialNumber: string;
  printedNumber: string;
  officialName: string;
  officialText: string;
  group: PowerCardGroup;
  verification: PowerVerification;
  effectStatus: PowerEffectStatus;
  unlockDiaryId: string | null;
  requiredUnlockedPowers: number;
}

export interface PowerSetSlots {
  left: string | null;
  right: string | null;
}

export interface PowerOutOfPlayRecord {
  cardId: string;
  originalSlot: PowerSlot;
  sourcePlayerId: string;
  actionId: string;
  turnId: string;
  gameRound: number;
}

export interface HakoPowerTurnState {
  currentSubPhase: HakoTurnSubPhase;
  turnNumber: number;
  screamUsed: boolean;
  powerSetActionUsed: boolean;
  activatedPowerIds: string[];
  lastScream: HakoScreamResultView | null;
  hakoMoveFinished: boolean;
}

export interface PowerState {
  drawPile: string[];
  hand: string[];
  setPowers: PowerSetSlots;
  /** 开局三选一的私有候选；完成后必须清空。 */
  pendingInitialPower: string[] | null;
  currentTurn: HakoPowerTurnState | null;
  turnCount: number;
  lastP03ActivationTurn: number | null;
  doorBarrier: DoorBarrierView | null;
  pendingP04: PendingP04Effect | null;
  p10State: P10State;
  /** 被 Strange Charm 永久移出的 Set Power；不会返回手牌或牌堆。 */
  outOfPlay: PowerOutOfPlayRecord[];
}

export interface P10State {
  cardId: "P10";
  usedThisGame: boolean;
  status: "inactive" | "active" | "complete";
  triggeredByPlayerId: string | null;
  triggerTurnId: string | null;
  targetRoomId: "living-room";
  completedByPlayerId: string | null;
  /** 私人房规：激活瞬间已有存活访客位于 Living Room。 */
  completedAtActivation: boolean;
}

export interface PendingP04Effect {
  stage: "PENDING_P04_ROOM" | "PENDING_P04_REARRANGE";
  roomId: string | null;
}

export interface CreatePowerStateOptions {
  shuffle?: <T>(values: T[]) => T[];
  /** 测试或专题恢复可直接注入初始手牌；生产房间调用 deferInitialSelection。 */
  initialHand?: string[];
  /** 生产房间使用：先抽三张候选，等待箱女完成正式设置。 */
  deferInitialSelection?: boolean;
}

export interface ScreamResolution {
  state: PowerState;
  result: HakoScreamResultView;
}

export interface PowerActivationResolution {
  state: PowerState;
  activatedCardId: string;
  message: string;
}

export interface HakoMoveRules {
  canMoveToAnyRoomOnFloor: boolean;
  moveLimit: number;
}

const TIME_OF_DESPAIR_ID = "T01";

export type TimeOfDespairMoveOutcome =
  | "moved"
  | "already-at-bottom"
  | "absent-pending"
  | "invalid";

export interface TimeOfDespairMoveResolution {
  state: PowerState;
  outcome: TimeOfDespairMoveOutcome;
}
export const BASIC_POWER_IDS = [
  "P01",
  "P02",
  "P03",
  "P04",
  "P05",
  "P06",
  "P07",
  "P08",
  "P09",
  "P10",
] as const;

/**
 * 官方文字均来自本地规则书第 3、5、24 页与已核对的美术资料清单。
 * P01-P10 已接入；P11 保留官方文本冲突，P12 不进入本阶段正常牌组。
 */
export const POWER_CARD_DEFINITIONS: readonly PowerCardDefinition[] =
  Object.freeze([
    power(
      "P01",
      "No.1",
      "26",
      "Close to You",
      "During this movement, you may move to ANY room on the same floor.",
      "basic",
      "implemented",
      "ST-DIARY-01",
    ),
    power(
      "P02",
      "No.2",
      "27",
      "I Will Reach You",
      "During this movement, you may move twice.",
      "basic",
      "implemented",
      "ST-DIARY-02",
      3,
    ),
    power(
      "P03",
      "No.3",
      "28",
      "Locked Door",
      "You may not activate this power two turns in a row. Put the Door Barrier on any door. It is unpassable for the Visitors. On your next turn, remove the barrier.",
      "basic",
      "implemented",
      "ST-DIARY-03",
    ),
    power(
      "P04",
      "No.4",
      "29",
      "Moving Things",
      "This may not be your starting card. Look at all the tiles in a room. You may move them to different Shadows in the same room. You may flip any faceup tiles in that room facedown.",
      "basic",
      "implemented",
      "ST-DIARY-04",
    ),
    power(
      "P05",
      "No.5",
      "30",
      "I'm Behind You",
      "Activates the moment Noise is made, as an interrupt. All Visitors in the same room as you die. If there are 8 unlocked powers, all Visitors in the same room as a Hakobito also die. (Reveal the tile(s) to the Visitors then return them facedown.)",
      "basic",
      "implemented",
      "ST-DIARY-05",
    ),
    power(
      "P06",
      "No.6",
      "31",
      "Open This",
      "Use as an interrupt. The interrupted Visitor must, as their action, Peek at one of the Shadows in their room (faceup tiles can be Peeked).",
      "basic",
      "implemented",
      "ST-DIARY-06",
    ),
    power(
      "P07",
      "No.7",
      "32",
      "I Want Her",
      "Use as an interrupt. Steal either a Visitor's item or a random tile from the interrupted Visitor (may look at it after). Place the stolen item above your board. If something is already there, give that to the interrupted Visitor.",
      "basic",
      "implemented",
      "ST-DIARY-07",
    ),
    power(
      "P08",
      "No.8",
      "33",
      "My Dear Mary",
      "Use as an interrupt. Give this to the Visitor who has Mary. That Visitor must avoid Making Noise twice per turn, and cannot discard or give Mary away. If no one has Mary, nothing happens.",
      "basic",
      "implemented",
      "ST-DIARY-08",
    ),
    power(
      "P09",
      "No.9",
      "34",
      "False Answers",
      "Passive effect: You may lie when giving answers from Visitor item effects (Dowsing Rod, Ouija Board). You do not need to reveal that this power is set when answering.",
      "basic",
      "implemented",
      "ST-DIARY-09",
    ),
    power(
      "P10",
      "No.10",
      "35",
      "The Phone Rings",
      "This power can only be used once per game. Use as an interrupt. Force all Visitors to only use the Move action on their turn to move towards the Living Room until someone reaches it. Other interrupts may still be used.",
      "basic",
      "implemented",
      "ST-DIARY-10",
    ),
    power(
      "P11",
      "Advanced",
      "37",
      "Impossible Upside Down",
      "The Hako Onna can keep this power if drawn, and it does not count as an unlocked power. The Hako Onna activates this power just as a Visitor is required to place the red noise token. The Visitor must place the red noise token with the blip facing downwards. Once used, this card is discarded out of the game.",
      "advanced",
      "conflict",
      null,
      0,
      "conflict",
    ),
    power(
      "P12",
      "Advanced",
      "38",
      "A Fake Scream",
      "The Hako Onna can keep this power if drawn, and it does not count as an unlocked power. During a Scream action, the Hako Onna can point at a room in which she is not present. Once used, the Hako Onna must retake this card to her hand when the Visitors have their eyes closed, and may never set this power again.",
      "advanced",
      "pending",
      null,
      0,
      "confirmed",
    ),
  ]);

export const TIME_OF_DESPAIR_DEFINITION = Object.freeze({
  id: TIME_OF_DESPAIR_ID,
  officialNumber: "Special",
  printedNumber: "36",
  officialName: "Time of Despair",
  officialText:
    "Put this card at the bottom of the deck, and then draw 2 more cards to your hand. Keep them even if the corresponding Diary tiles are not out yet.",
  group: "basic" as const,
  verification: "confirmed" as const,
});

const POWER_BY_ID = new Map(
  POWER_CARD_DEFINITIONS.map((definition) => [definition.id, definition]),
);

export function createPowerState(
  options: CreatePowerStateOptions = {},
): PowerState {
  const shuffle = options.shuffle ?? shuffleValues;
  const initialHand = [...new Set(options.initialHand ?? [])];
  for (const cardId of initialHand) {
    requirePowerCard(cardId);
    if (cardId === "P11" || cardId === "P12") {
      throw new RuleError(
        "ADVANCED_POWER_NOT_IN_DECK",
        "进阶 Power 不进入本阶段正常牌组。",
      );
    }
  }
  const shuffled = shuffle([...BASIC_POWER_IDS]);
  if (
    shuffled.length !== BASIC_POWER_IDS.length ||
    new Set(shuffled).size !== BASIC_POWER_IDS.length ||
    shuffled.some((cardId) => !BASIC_POWER_IDS.includes(cardId as never))
  ) {
    throw new RuleError(
      "INVALID_POWER_DECK",
      "基础 Power 牌堆必须包含 P01-P10 各一张。",
    );
  }
  if (options.deferInitialSelection && initialHand.length > 0) {
    throw new RuleError(
      "INVALID_POWER_SETUP_OPTIONS",
      "等待开局三选一时不能同时注入初始手牌。",
    );
  }
  const pendingInitialPower = options.deferInitialSelection
    ? shuffled.slice(0, 3)
    : null;
  return {
    drawPile: options.deferInitialSelection
      ? shuffled.slice(3)
      : [
          ...shuffled.filter((cardId) => !initialHand.includes(cardId)),
          TIME_OF_DESPAIR_ID,
        ],
    hand: initialHand,
    setPowers: { left: null, right: null },
    pendingInitialPower,
    currentTurn: null,
    turnCount: 0,
    lastP03ActivationTurn: null,
    doorBarrier: null,
    pendingP04: null,
    outOfPlay: [],
    p10State: {
      cardId: "P10",
      usedThisGame: false,
      status: "inactive",
      triggeredByPlayerId: null,
      triggerTurnId: null,
      targetRoomId: "living-room",
      completedByPlayerId: null,
      completedAtActivation: false,
    },
  };
}

/**
 * V07 只操作 Hako Onna 的 Power draw pile。函数不改变其他 Power 的相对顺序；
 * T01 缺失时由调用方按 pending 拒绝，重复 T01 视为服务器状态 invalid。
 */
export function moveTimeOfDespairToBottom(
  state: PowerState,
): TimeOfDespairMoveResolution {
  const indexes = state.drawPile.flatMap((cardId, index) =>
    cardId === TIME_OF_DESPAIR_ID ? [index] : [],
  );
  if (indexes.length === 0) {
    return { state, outcome: "absent-pending" };
  }
  if (indexes.length !== 1) {
    return { state, outcome: "invalid" };
  }
  const index = indexes[0]!;
  if (index === state.drawPile.length - 1) {
    return { state, outcome: "already-at-bottom" };
  }
  const drawPile = [...state.drawPile];
  drawPile.splice(index, 1);
  drawPile.push(TIME_OF_DESPAIR_ID);
  return {
    state: { ...state, drawPile },
    outcome: "moved",
  };
}

/**
 * 官方第 6 页第 9 步：从三张私有候选中选择一张初始手牌；
 * 两张未选牌放回其余基础 Power 并重新洗混，最后把 Time of Despair
 * 放到牌堆底部。P04 明确不能成为开局手牌。
 */
export function chooseInitialPower(
  state: PowerState,
  cardId: string,
  shuffle: <T>(values: T[]) => T[] = shuffleValues,
): PowerState {
  const candidates = state.pendingInitialPower;
  if (!candidates) {
    throw new RuleError(
      "INITIAL_POWER_ALREADY_CHOSEN",
      "初始 Power 已经完成选择。",
    );
  }
  if (
    candidates.length !== 3 ||
    new Set(candidates).size !== 3 ||
    candidates.some((candidate) => !BASIC_POWER_IDS.includes(candidate as never))
  ) {
    throw new RuleError(
      "INVALID_INITIAL_POWER_CANDIDATES",
      "初始 Power 候选必须恰好包含三张不同的基础 Power。",
    );
  }
  if (!candidates.includes(cardId)) {
    throw new RuleError(
      "INITIAL_POWER_NOT_IN_CANDIDATES",
      "只能从本次抽到的三张初始 Power 中选择。",
    );
  }
  if (cardId === "P04") {
    throw new RuleError(
      "P04_CANNOT_BE_STARTING_POWER",
      "Moving Things 不能成为箱女的初始手牌。",
    );
  }
  const returned = [
    ...candidates.filter((candidate) => candidate !== cardId),
    ...state.drawPile,
  ];
  if (
    returned.length !== 9 ||
    new Set(returned).size !== 9 ||
    returned.some((candidate) => !BASIC_POWER_IDS.includes(candidate as never))
  ) {
    throw new RuleError(
      "INVALID_POWER_SETUP_DECK",
      "初始 Power 选择后的牌堆必须包含其余九张基础 Power。",
    );
  }
  const reshuffled = shuffle([...returned]);
  if (
    reshuffled.length !== 9 ||
    new Set(reshuffled).size !== 9 ||
    reshuffled.some((candidate) => !returned.includes(candidate))
  ) {
    throw new RuleError(
      "INVALID_POWER_SHUFFLE",
      "Power 洗牌结果不能新增、丢失或重复卡牌。",
    );
  }
  return {
    ...state,
    drawPile: [...reshuffled, TIME_OF_DESPAIR_ID],
    hand: [cardId],
    pendingInitialPower: null,
  };
}

export function beginHakoPowerTurn(state: PowerState): {
  state: PowerState;
  removedBarrier: DoorBarrierView | null;
} {
  const turnNumber = state.turnCount + 1;
  const removedBarrier =
    state.doorBarrier && state.doorBarrier.removeOnTurn <= turnNumber
      ? state.doorBarrier
      : null;
  return {
    state: {
      ...state,
      turnCount: turnNumber,
      doorBarrier: removedBarrier ? null : state.doorBarrier,
      currentTurn: {
        currentSubPhase: "SCREAM",
        turnNumber,
        screamUsed: false,
        powerSetActionUsed: false,
        activatedPowerIds: [],
        lastScream: null,
        hakoMoveFinished: false,
      },
    },
    removedBarrier,
  };
}

export function screamPower(
  state: PowerState,
  roomId: string,
  diaryTileIds: readonly string[],
): ScreamResolution {
  const turn = requirePowerTurn(state, "SCREAM");
  if (turn.screamUsed) {
    throw new RuleError("SCREAM_ALREADY_USED", "本次箱女回合已经 Scream。");
  }
  const drawPile = [...state.drawPile];
  const hand = [...state.hand];
  const drawnCardId = drawPile.shift() ?? null;
  let outcome: HakoScreamResultView["outcome"];
  const bonusCards: PowerCardSnapshot[] = [];

  if (!drawnCardId) {
    outcome = "empty-deck";
  } else if (drawnCardId === TIME_OF_DESPAIR_ID) {
    for (let index = 0; index < 2; index += 1) {
      const bonusId = drawPile.shift();
      if (!bonusId) {
        break;
      }
      hand.push(bonusId);
      bonusCards.push(powerCardSnapshot(bonusId, diaryTileIds));
    }
    drawPile.push(TIME_OF_DESPAIR_ID);
    outcome = "time-of-despair";
  } else {
    const card = requirePowerCard(drawnCardId);
    if (
      card.unlockDiaryId &&
      diaryTileIds.includes(card.unlockDiaryId)
    ) {
      hand.push(drawnCardId);
      outcome = "kept";
    } else {
      drawPile.push(drawnCardId);
      outcome = "returned-to-bottom";
    }
  }

  const result: HakoScreamResultView = {
    roomId,
    roomName: roomName(roomId),
    drawnCard: drawnCardId
      ? powerCardSnapshot(drawnCardId, diaryTileIds)
      : null,
    outcome,
    bonusCards,
  };
  return {
    state: {
      ...state,
      drawPile,
      hand,
      currentTurn: {
        ...turn,
        screamUsed: true,
        lastScream: result,
        currentSubPhase: "POWER_SET",
      },
    },
    result,
  };
}

export function setPowerCard(
  state: PowerState,
  cardId: string,
  slot: PowerSlot,
): PowerState {
  const turn = requirePowerTurn(state, "POWER_SET");
  requireAvailablePowerCard(state, cardId);
  if (cardId === "P10" && state.p10State.usedThisGame) {
    throw new RuleError(
      "P10_ALREADY_USED",
      "The Phone Rings 本局已经使用，不能再次设置。",
    );
  }
  if (turn.powerSetActionUsed) {
    throw new RuleError(
      "POWER_SET_ACTION_USED",
      "本次箱女回合已经设置或收回过一张 Power。",
    );
  }
  if (!state.hand.includes(cardId)) {
    throw new RuleError("POWER_NOT_IN_HAND", "只能设置私有手牌中的 Power。");
  }
  if (state.setPowers[slot]) {
    throw new RuleError("POWER_SLOT_OCCUPIED", "该 Set Power 槽已经有牌。");
  }
  return {
    ...state,
    hand: state.hand.filter((candidate) => candidate !== cardId),
    setPowers: { ...state.setPowers, [slot]: cardId },
    currentTurn: {
      ...turn,
      powerSetActionUsed: true,
      currentSubPhase: "POWER_ACTIVATE",
    },
  };
}

export function takeBackPowerCard(
  state: PowerState,
  cardId: string,
): PowerState {
  const turn = requirePowerTurn(state, "POWER_SET");
  if (turn.powerSetActionUsed) {
    throw new RuleError(
      "POWER_SET_ACTION_USED",
      "本次箱女回合已经设置或收回过一张 Power。",
    );
  }
  const slot = (["left", "right"] as const).find(
    (candidate) => state.setPowers[candidate] === cardId,
  );
  if (!slot) {
    throw new RuleError("POWER_NOT_SET", "该 Power 不在设置区。");
  }
  return {
    ...state,
    hand: [...state.hand, cardId],
    setPowers: { ...state.setPowers, [slot]: null },
    currentTurn: {
      ...turn,
      powerSetActionUsed: true,
      currentSubPhase: "POWER_ACTIVATE",
    },
  };
}

export function activatePowerCard(
  state: PowerState,
  board: BoardState,
  cardId: string,
  doorLinkId: string | undefined,
  unlockedPowerCount: number,
): PowerActivationResolution {
  const turn = requirePowerTurn(state, "POWER_ACTIVATE");
  if (state.pendingP04) {
    throw new RuleError(
      "P04_EFFECT_PENDING",
      "必须先完成 Moving Things 的私有重排，才能继续激活或进入移动。",
    );
  }
  requireAvailablePowerCard(state, cardId);
  const slot = (["left", "right"] as const).find(
    (candidate) => state.setPowers[candidate] === cardId,
  );
  if (!slot) {
    throw new RuleError(
      "POWER_NOT_SET",
      "只有设置在左侧或右侧的 Power 才能激活。",
    );
  }
  const card = requirePowerCard(cardId);
  if (cardId === "P05") {
    throw new RuleError(
      "P05_AUTOMATIC_ONLY",
      "I'm Behind You 只能在 Makes Noise 时自动触发，不能作为主动 Power 激活。",
    );
  }
  if (cardId === "P09") {
    throw new RuleError(
      "PASSIVE_POWER_ONLY",
      "False Answers 是设置后持续生效的 passive effect，不能主动激活。",
    );
  }
  if (
    cardId === "P06" ||
    cardId === "P07" ||
    cardId === "P08" ||
    cardId === "P10"
  ) {
    throw new RuleError(
      "INTERRUPT_POWER_ONLY",
      `${card.officialName} 只能在访客主动作声明后的中断窗口使用。`,
    );
  }
  if (card.effectStatus === "pending") {
    throw new RuleError(
      "PENDING_POWER_EFFECT",
      `${card.officialName} 的效果尚未实现，本次激活未消耗。`,
    );
  }
  if (card.effectStatus === "conflict") {
    throw new RuleError(
      "POWER_TEXT_CONFLICT",
      `${card.officialName} 的官方文本存在冲突，不能进入正式引擎。`,
    );
  }
  if (card.effectStatus === "excluded") {
    throw new RuleError(
      "POWER_EXCLUDED",
      `${card.officialName} 不进入本阶段正常牌组。`,
    );
  }
  if (unlockedPowerCount < card.requiredUnlockedPowers) {
    throw new RuleError(
      "POWER_NOT_UNLOCKED",
      `${card.officialName} 需要 ${card.requiredUnlockedPowers} 个已解锁 Power。`,
    );
  }

  if (cardId === "P04") {
    return {
      state: {
        ...state,
        pendingP04: {
          stage: "PENDING_P04_ROOM",
          roomId: null,
        },
        currentTurn: {
          ...turn,
          activatedPowerIds: [...turn.activatedPowerIds, cardId],
        },
      },
      activatedCardId: cardId,
      message:
        "Moving Things 生效：请选择一个房间并秘密重排其中的板块。",
    };
  }

  let doorBarrier = state.doorBarrier;
  let lastP03ActivationTurn = state.lastP03ActivationTurn;
  if (cardId === "P03") {
    if (state.lastP03ActivationTurn === turn.turnNumber - 1) {
      throw new RuleError(
        "P03_CONSECUTIVE_TURNS_FORBIDDEN",
        "Locked Door 不能连续两个箱女回合激活。",
      );
    }
    const options = doorBarrierCandidates(board);
    const link = options.find((candidate) => candidate.linkId === doorLinkId);
    if (!link) {
      throw new RuleError(
        "INVALID_DOOR_BARRIER_TARGET",
        "必须选择服务器提供的合法门连接。",
      );
    }
    if (doorBarrier) {
      throw new RuleError(
        "DOOR_BARRIER_ALREADY_PLACED",
        "Door Barrier 已经放置在桌上。",
      );
    }
    doorBarrier = {
      ...link,
      barrierId: "M01",
      placedOnTurn: turn.turnNumber,
      removeOnTurn: turn.turnNumber + 1,
    };
    lastP03ActivationTurn = turn.turnNumber;
  }

  return {
    state: {
      ...state,
      hand: [...state.hand, cardId],
      setPowers: { ...state.setPowers, [slot]: null },
      doorBarrier,
      lastP03ActivationTurn,
      currentTurn: {
        ...turn,
        activatedPowerIds: [...turn.activatedPowerIds, cardId],
      },
    },
    activatedCardId: cardId,
    message:
      cardId === "P01"
        ? "Close to You 生效：本次移动可前往同楼层任意房间。"
        : cardId === "P02"
          ? "I Will Reach You 生效：本次移动可执行两次。"
          : "Locked Door 生效：Door Barrier 已放置，下一次箱女回合移除。",
  };
}

export function advancePowerSubPhase(
  state: PowerState,
  allHakobitoReady: boolean,
): PowerState {
  const turn = requireCurrentPowerTurn(state);
  if (state.pendingP04) {
    throw new RuleError(
      "P04_EFFECT_PENDING",
      "必须先完成 Moving Things 的私有重排，才能推进子阶段。",
    );
  }
  switch (turn.currentSubPhase) {
    case "SCREAM":
      return withSubPhase(state, "POWER_SET");
    case "POWER_SET":
      return withSubPhase(state, "POWER_ACTIVATE");
    case "POWER_ACTIVATE":
      return withSubPhase(state, "MOVE");
    case "MOVE":
      return {
        ...state,
        currentTurn: {
          ...turn,
          hakoMoveFinished: true,
          currentSubPhase: allHakobitoReady
            ? "HAKO_TURN_END"
            : "MOVE",
        },
      };
    case "HAKO_TURN_END":
      throw new RuleError(
        "NO_NEXT_SUB_PHASE",
        "箱女回合已到结束子阶段。",
      );
  }
}

export function syncHakoMoveCompletion(
  state: PowerState,
  allHakobitoReady: boolean,
): PowerState {
  const turn = state.currentTurn;
  if (
    !turn ||
    turn.currentSubPhase !== "MOVE" ||
    !turn.hakoMoveFinished ||
    !allHakobitoReady
  ) {
    return state;
  }
  return withSubPhase(state, "HAKO_TURN_END");
}

export function finishPowerTurn(state: PowerState): PowerState {
  if (state.pendingP04) {
    throw new RuleError(
      "P04_EFFECT_PENDING",
      "Moving Things 尚未结算，不能结束箱女回合。",
    );
  }
  requirePowerTurn(state, "HAKO_TURN_END");
  return { ...state, currentTurn: null };
}

export function setP04PreviewRoom(
  state: PowerState,
  roomId: string,
): PowerState {
  const pending = requirePendingP04(state);
  return {
    ...state,
    pendingP04: {
      stage: "PENDING_P04_REARRANGE",
      roomId,
    },
  };
}

export function clearP04PreviewRoom(state: PowerState): PowerState {
  requirePendingP04(state);
  return {
    ...state,
    pendingP04: {
      stage: "PENDING_P04_ROOM",
      roomId: null,
    },
  };
}

/**
 * P04 已经完成的最终写入成功后，Power 才按官方第 17-18 页规则
 * 返回私有手牌，并从 Set Power 槽移除。
 */
export function completeP04Resolution(state: PowerState): PowerState {
  const pending = requirePendingP04(state);
  if (
    pending.stage !== "PENDING_P04_REARRANGE" ||
    pending.roomId === null
  ) {
    throw new RuleError(
      "P04_PREVIEW_REQUIRED",
      "必须先查看并确认一个房间，才能完成 Moving Things。",
    );
  }
  const slot = (["left", "right"] as const).find(
    (candidate) => state.setPowers[candidate] === "P04",
  );
  if (!slot) {
    throw new RuleError(
      "POWER_NOT_SET",
      "Moving Things 已不在 Set Power 槽中。",
    );
  }
  return {
    ...state,
    hand: [...state.hand, "P04"],
    setPowers: { ...state.setPowers, [slot]: null },
    pendingP04: null,
  };
}

/**
 * P06 只在访客主动作声明后使用，不经过箱女的 POWER_ACTIVATE 子阶段。
 * 成功后按第 17 页规则清空对应 Set Power 槽并返回手牌。
 */
export function activateP06Interrupt(state: PowerState): PowerState {
  return activateInterruptPower(state, "P06");
}

/** P07 与 P06 共用“成功结算后返回手牌、清空 Set Power 槽”的规则。 */
export function activateP07Interrupt(state: PowerState): PowerState {
  return activateInterruptPower(state, "P07");
}

/** 无 Mary 时 P08 按普通中断牌返回手牌。 */
export function activateP08Interrupt(state: PowerState): PowerState {
  return activateInterruptPower(state, "P08");
}

/**
 * P10 按第 20 页一般中断规则返回手牌，但本局 usedThisGame 永久保持。
 * 返回手牌后仍由服务器禁止再次设置或激活。
 */
export function activateP10Interrupt(
  state: PowerState,
  triggeredByPlayerId: string,
  triggerTurnId: string,
): PowerState {
  if (state.p10State.usedThisGame) {
    throw new RuleError(
      "P10_ALREADY_USED",
      "The Phone Rings 本局已经使用。",
    );
  }
  const next = activateInterruptPower(state, "P10");
  return {
    ...next,
    p10State: {
      ...next.p10State,
      usedThisGame: true,
      status: "active",
      triggeredByPlayerId,
      triggerTurnId,
      completedByPlayerId: null,
      completedAtActivation: false,
    },
  };
}

export function completeP10ThePhoneRings(
  state: PowerState,
  completedByPlayerId: string,
  completedAtActivation = false,
): PowerState {
  if (state.p10State.status !== "active") {
    throw new RuleError(
      "P10_NOT_ACTIVE",
      "The Phone Rings 当前没有可完成的持续效果。",
    );
  }
  return {
    ...state,
    p10State: {
      ...state.p10State,
      status: "complete",
      completedByPlayerId,
      completedAtActivation,
    },
  };
}

/**
 * 有 Mary 时 P08 执行卡面特别指令，从 Set Power 槽移除但不回到箱女手牌；
 * 实体卡由房间层记录为面朝上位于接收者处。
 */
export function grantP08Interrupt(state: PowerState): PowerState {
  return consumeInterruptPower(state, "P08", false);
}

/**
 * P08 接收者死亡或转为 Hakobito 后，卡牌返回箱女手牌。
 * 调用方只在绑定存在且死亡清理成功时调用；该函数仍保持幂等，
 * 并拒绝同一 Power 已处于其他状态区域时伪造第二份副本。
 */
export function returnP08BindingToHand(state: PowerState): PowerState {
  const handCopies = state.hand.filter((cardId) => cardId === "P08").length;
  const setCopies = Object.values(state.setPowers).filter(
    (cardId) => cardId === "P08",
  ).length;
  const outOfPlayCopies = state.outOfPlay.filter(
    (record) => record.cardId === "P08",
  ).length;
  if (handCopies > 1 || setCopies > 0 || outOfPlayCopies > 0) {
    throw new RuleError(
      "P08_DUPLICATE_STATE",
      "My Dear Mary 已存在于其他牌区，不能伪造第二份返回手牌的副本。",
    );
  }
  if (handCopies === 1) {
    return state;
  }
  const next = {
    ...state,
    hand: [...state.hand, "P08"],
  };
  assertUniquePowerState(next);
  return next;
}

function activateInterruptPower(
  state: PowerState,
  cardId: "P06" | "P07" | "P08" | "P10",
): PowerState {
  return consumeInterruptPower(state, cardId, true);
}

function consumeInterruptPower(
  state: PowerState,
  cardId: "P06" | "P07" | "P08" | "P10",
  returnsToHand: boolean,
): PowerState {
  requireAvailablePowerCard(state, cardId);
  const slot = (["left", "right"] as const).find(
    (candidate) => state.setPowers[candidate] === cardId,
  );
  if (!slot) {
    throw new RuleError(
      "POWER_NOT_SET",
      `${requirePowerCard(cardId).officialName} 必须先在 Set Power 槽中才能使用。`,
    );
  }
  const card = requirePowerCard(cardId);
  if (card.effectStatus !== "implemented") {
    throw new RuleError(
      "PENDING_POWER_EFFECT",
      `${card.officialName} 的效果尚未实现。`,
    );
  }
  return {
    ...state,
    hand: returnsToHand ? [...state.hand, cardId] : state.hand,
    setPowers: { ...state.setPowers, [slot]: null },
  };
}

/**
 * Strange Charm 放置在一张真实 Set Power 上时，双方永久离开游戏。
 * 该函数只移除 Set Power 并记录它的原槽；不调用任何“返回手牌”逻辑。
 */
export function removeSetPowerForStrangeCharm(
  state: PowerState,
  slot: PowerSlot,
  context: {
    sourcePlayerId: string;
    actionId: string;
    turnId: string;
    gameRound: number;
  },
): {
  state: PowerState;
  removedPowerId: string;
} {
  const cardId = state.setPowers[slot];
  if (!cardId) {
    throw new RuleError(
      "STRANGE_CHARM_SET_POWER_SLOT_EMPTY",
      "所选 Set Power 槽当前没有能力牌。",
    );
  }
  if (!BASIC_POWER_IDS.includes(cardId as never)) {
    throw new RuleError(
      "STRANGE_CHARM_INVALID_SET_POWER",
      "Strange Charm 只能移除当前牌组中的基础 Power P01–P10。",
    );
  }
  if (state.outOfPlay.some((record) => record.cardId === cardId)) {
    throw new RuleError(
      "POWER_ALREADY_OUT_OF_PLAY",
      "该 Power 已经永久移出游戏。",
    );
  }
  const record: PowerOutOfPlayRecord = {
    cardId,
    originalSlot: slot,
    sourcePlayerId: context.sourcePlayerId,
    actionId: context.actionId,
    turnId: context.turnId,
    gameRound: context.gameRound,
  };
  const next: PowerState = {
    ...state,
    setPowers: { ...state.setPowers, [slot]: null },
    outOfPlay: [...state.outOfPlay, record],
  };
  assertUniquePowerState(next);
  return {
    state: next,
    removedPowerId: cardId,
  };
}

/** 基础 Power 与 Time of Despair 在游戏中的每个物理副本都必须唯一。 */
export function assertUniquePowerState(state: PowerState): void {
  const locations = [
    ...state.drawPile,
    ...state.hand,
    ...(state.pendingInitialPower ?? []),
    ...Object.values(state.setPowers).filter(
      (cardId): cardId is string => cardId !== null,
    ),
    ...state.outOfPlay.map((record) => record.cardId),
  ];
  for (const cardId of locations) {
    if (cardId !== TIME_OF_DESPAIR_ID) {
      requirePowerCard(cardId);
    }
  }
  if (new Set(locations).size !== locations.length) {
    throw new RuleError(
      "DUPLICATE_POWER_STATE",
      "同一 Power 不能同时位于牌堆、手牌、Set Power 或 out-of-play。",
    );
  }
  if (
    state.pendingInitialPower !== null &&
    state.pendingInitialPower.length > 0
  ) {
    if (
      state.hand.length > 0 ||
      state.setPowers.left ||
      state.setPowers.right
    ) {
      throw new RuleError(
        "INVALID_INITIAL_POWER_STATE",
        "初始 Power 候选等待选择时，不能同时拥有手牌或 Set Power。",
      );
    }
  }
  if (
    state.drawPile.filter((cardId) => cardId === TIME_OF_DESPAIR_ID).length >
      1 ||
    state.outOfPlay.filter(
      (record) => record.cardId === TIME_OF_DESPAIR_ID,
    ).length > 0
  ) {
    throw new RuleError(
      "INVALID_TIME_OF_DESPAIR_STATE",
      "Time of Despair 不能被复制或移出正常牌堆状态。",
    );
  }
}

function requireAvailablePowerCard(
  state: PowerState,
  cardId: string,
): void {
  if (state.outOfPlay.some((record) => record.cardId === cardId)) {
    throw new RuleError(
      "POWER_OUT_OF_PLAY",
      "该 Power 已经随 Strange Charm 永久移出游戏，不能再次设置或激活。",
    );
  }
}

export function hakoMoveRules(state: PowerState): HakoMoveRules {
  const activated = state.currentTurn?.activatedPowerIds ?? [];
  return {
    canMoveToAnyRoomOnFloor: activated.includes("P01"),
    moveLimit: activated.includes("P02") ? 2 : 1,
  };
}

export function p10StateView(state: PowerState): P10StateView {
  const p10 = state.p10State;
  return {
    kind: "P10_THE_PHONE_RINGS",
    officialName: "The Phone Rings",
    usedThisGame: p10.usedThisGame,
    status: p10.status,
    triggeredByPlayerId: p10.triggeredByPlayerId,
    triggerTurnId: p10.triggerTurnId,
    targetRoomId: "living-room",
    targetRoomName: "Living Room",
    completedByPlayerId: p10.completedByPlayerId,
    completedAtActivation: p10.completedAtActivation,
    message:
      p10.status === "inactive"
        ? "The Phone Rings 本局尚未使用。"
        : p10.status === "active"
          ? "The Phone Rings 正在生效。所有存活访客在自己的回合只能向 Living Room 合法移动，杂音步骤不受影响。"
          : p10.completedAtActivation
            ? "The Phone Rings 激活时已有人到达 Living Room，效果立即完成；本局不能再次使用。"
            : "已有访客进入 Living Room，The Phone Rings 效果结束；本局不能再次使用。",
  };
}

export function hakoPowerTurnView(
  state: PowerState,
  board: BoardState,
  diaryTileIds: readonly string[],
  allHakobitoReady: boolean,
): HakoPowerTurnView {
  const turn = requireCurrentPowerTurn(state);
  const unlockedPowerIds = unlockedPowerIdsFromDiary(diaryTileIds);
  return {
    currentSubPhase: turn.currentSubPhase,
    turnNumber: turn.turnNumber,
    drawPileCount: state.drawPile.length,
    hand: state.hand.map((cardId) =>
      powerCardSnapshot(cardId, diaryTileIds),
    ),
    setPowers: {
      left: state.setPowers.left
        ? powerCardSnapshot(state.setPowers.left, diaryTileIds)
        : null,
      right: state.setPowers.right
        ? powerCardSnapshot(state.setPowers.right, diaryTileIds)
        : null,
    },
    unlockedPowerIds,
    screamUsed: turn.screamUsed,
    powerSetActionUsed: turn.powerSetActionUsed,
    activatedPowerIds: [...turn.activatedPowerIds],
    lastScream: turn.lastScream,
    doorBarrier: state.doorBarrier,
    doorBarrierOptions:
      turn.currentSubPhase === "POWER_ACTIVATE" && !state.doorBarrier
        ? doorBarrierCandidates(board)
        : [],
    p03BlockedThisTurn:
      state.lastP03ActivationTurn === turn.turnNumber - 1,
    moveLimit: hakoMoveRules(state).moveLimit,
    hakoMoveFinished:
      turn.hakoMoveFinished || (turn.currentSubPhase === "HAKO_TURN_END" && allHakobitoReady),
    pendingP04: pendingP04View(state.pendingP04),
  };
}

export function publicPowerTableView(
  state: PowerState,
): PublicPowerTableView {
  return {
    currentSubPhase: state.currentTurn?.currentSubPhase ?? null,
    filledSetPowerSlots:
      Number(state.setPowers.left !== null) +
      Number(state.setPowers.right !== null),
    doorBarrier: state.doorBarrier,
    secretPowerPending: state.pendingP04 !== null,
  };
}

export function publicScreamView(
  state: PowerState,
): ScreamResultView | null {
  const result = state.currentTurn?.lastScream;
  return result
    ? {
        roomId: result.roomId,
        roomName: result.roomName,
        message: "箱女发出了 Scream，并公开指出了自己所在的房间。",
      }
    : null;
}

export function blockedVisitorLinkIds(state: PowerState): string[] {
  return state.doorBarrier ? [state.doorBarrier.linkId] : [];
}

export function unlockedPowerIdsFromDiary(
  diaryTileIds: readonly string[],
): string[] {
  const diarySet = new Set(diaryTileIds);
  return BASIC_POWER_IDS.filter((cardId) => {
    const card = requirePowerCard(cardId);
    return card.unlockDiaryId !== null && diarySet.has(card.unlockDiaryId);
  });
}

export function doorBarrierCandidates(
  board: BoardState,
): DoorBarrierCandidate[] {
  return boardLinks(board)
    .filter((link) => link.kind === "door" || link.kind === "internal")
    .map((link) => ({
      linkId: link.linkId,
      fromRoomId: link.fromRoomId,
      toRoomId: link.toRoomId,
      kind: link.kind,
    }));
}

export function powerCardSnapshot(
  cardId: string,
  diaryTileIds: readonly string[],
): PowerCardSnapshot {
  if (cardId === TIME_OF_DESPAIR_ID) {
    return {
      id: TIME_OF_DESPAIR_ID,
      officialNumber: TIME_OF_DESPAIR_DEFINITION.officialNumber,
      printedNumber: TIME_OF_DESPAIR_DEFINITION.printedNumber,
      officialName: TIME_OF_DESPAIR_DEFINITION.officialName,
      officialText: TIME_OF_DESPAIR_DEFINITION.officialText,
      group: "basic",
      verification: "confirmed",
      effectStatus: "implemented",
      unlocked: true,
      requiredUnlockedPowers: 0,
    };
  }
  const card = requirePowerCard(cardId);
  return {
    id: card.id,
    officialNumber: card.officialNumber,
    printedNumber: card.printedNumber,
    officialName: card.officialName,
    officialText: card.officialText,
    group: card.group,
    verification: card.verification,
    effectStatus: card.effectStatus,
    unlocked:
      card.unlockDiaryId !== null &&
      diaryTileIds.includes(card.unlockDiaryId),
    requiredUnlockedPowers: card.requiredUnlockedPowers,
  };
}

export function requirePowerCard(cardId: string): PowerCardDefinition {
  const card = POWER_BY_ID.get(cardId);
  if (!card) {
    throw new RuleError("UNKNOWN_POWER_CARD", `未知 Power 卡：${cardId}`);
  }
  return card;
}

function requireCurrentPowerTurn(state: PowerState): HakoPowerTurnState {
  if (!state.currentTurn) {
    throw new RuleError("POWER_TURN_NOT_ACTIVE", "当前没有箱女 Power 回合。");
  }
  return state.currentTurn;
}

function requirePendingP04(state: PowerState): PendingP04Effect {
  if (!state.pendingP04) {
    throw new RuleError(
      "P04_NOT_PENDING",
      "当前没有等待处理的 Moving Things 效果。",
    );
  }
  return state.pendingP04;
}

function pendingP04View(
  pending: PendingP04Effect | null,
): PendingP04View | null {
  return pending
    ? {
        stage: pending.stage,
        roomId: pending.roomId,
      }
    : null;
}

function requirePowerTurn(
  state: PowerState,
  subPhase: HakoTurnSubPhase,
): HakoPowerTurnState {
  const turn = requireCurrentPowerTurn(state);
  if (turn.currentSubPhase !== subPhase) {
    throw new RuleError(
      "INVALID_HAKO_SUB_PHASE",
      `当前子阶段为 ${turn.currentSubPhase}，不能执行 ${subPhase}。`,
    );
  }
  return turn;
}

function withSubPhase(
  state: PowerState,
  subPhase: HakoTurnSubPhase,
): PowerState {
  const turn = requireCurrentPowerTurn(state);
  return {
    ...state,
    currentTurn: { ...turn, currentSubPhase: subPhase },
  };
}

function power(
  id: string,
  officialNumber: string,
  printedNumber: string,
  officialName: string,
  officialText: string,
  group: PowerCardGroup,
  effectStatus: PowerEffectStatus,
  unlockDiaryId: string | null,
  requiredUnlockedPowers = 0,
  verification: PowerVerification = "confirmed",
): PowerCardDefinition {
  return {
    id,
    officialNumber,
    printedNumber,
    officialName,
    officialText,
    group,
    verification,
    effectStatus,
    unlockDiaryId,
    requiredUnlockedPowers,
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
