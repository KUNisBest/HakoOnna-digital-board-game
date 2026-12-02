import type {
  GameEndReason,
  GamePhase,
  NoiseCardStatus,
  PendingTrigger,
  PublicNoiseView,
} from "@hako/shared";

const NOISE_VALUES = [0, 1, 2, 3, 4, 5] as const;

export type NoiseValue = (typeof NOISE_VALUES)[number];

export interface NoiseCard {
  position: number;
  value: NoiseValue;
  status: NoiseCardStatus;
  takenBy?: string;
}

export interface GameEvent {
  type: string;
  [key: string]: string | number | boolean | null;
}

export interface NoiseGameState {
  revision: number;
  phase: GamePhase;
  hakoOnnaId: string;
  visitorOrder: string[];
  currentVisitorIndex: number;
  visitorTurnSerial: number;
  visitorTurnId: string;
  noiseSuccessesRequired: number;
  noiseSuccessesCompleted: number;
  noiseCards: NoiseCard[];
  revealedTotal: number;
  pendingTrigger: PendingTrigger;
  winner: "visitors" | "hako-onna" | null;
  endReason: GameEndReason | null;
  round: number;
  processedActions: Record<
    string,
    {
      signature: string;
      events: GameEvent[];
    }
  >;
}

export interface NoiseActionCommand {
  playerId: string;
  cardPosition: number;
  actionId: string;
}

export interface EndTurnCommand {
  playerId: string;
  actionId: string;
}

export interface EngineResult {
  state: NoiseGameState;
  events: GameEvent[];
  duplicate: boolean;
}

export type ShuffleCards = (values: NoiseValue[]) => NoiseValue[];

export interface CreateNoiseGameOptions {
  hakoOnnaId: string;
  visitorOrder: string[];
  shuffleCards?: ShuffleCards;
}

export interface EndHakoTurnOptions {
  shuffleCards?: ShuffleCards;
}

export class RuleError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = "RuleError";
    this.code = code;
  }
}

export function createNoiseGame(options: CreateNoiseGameOptions): NoiseGameState {
  assertIdentifier(options.hakoOnnaId, "hakoOnnaId");
  if (options.visitorOrder.length < 2 || options.visitorOrder.length > 4) {
    throw new RuleError(
      "INVALID_VISITOR_COUNT",
      "第 4 版需要 2 至 4 名访客。",
    );
  }

  for (const visitorId of options.visitorOrder) {
    assertIdentifier(visitorId, "visitorId");
    if (visitorId === options.hakoOnnaId) {
      throw new RuleError(
        "DUPLICATE_PLAYER",
        "箱女不能同时出现在访客顺序中。",
      );
    }
  }
  if (new Set(options.visitorOrder).size !== options.visitorOrder.length) {
    throw new RuleError("DUPLICATE_PLAYER", "访客 ID 必须唯一。");
  }

  const shuffled = shuffleAndValidate(options.shuffleCards ?? shuffleNoiseValues);
  return {
    revision: 0,
    phase: "VISITOR_NOISE_STEP",
    hakoOnnaId: options.hakoOnnaId,
    visitorOrder: [...options.visitorOrder],
    currentVisitorIndex: 0,
    visitorTurnSerial: 1,
    visitorTurnId: "visitor-turn-1",
    noiseSuccessesRequired: 1,
    noiseSuccessesCompleted: 0,
    noiseCards: createNoiseCards(shuffled),
    revealedTotal: 0,
    pendingTrigger: "none",
    winner: null,
    endReason: null,
    round: 1,
    processedActions: {},
  };
}

export function flipNoiseCard(
  current: NoiseGameState,
  command: NoiseActionCommand,
): EngineResult {
  const signature = actionSignature("noise.flip", command);
  const duplicate = findDuplicate(current, command.actionId, signature);
  if (duplicate) {
    return { state: current, events: duplicate, duplicate: true };
  }

  assertPhase(current, "VISITOR_NOISE_STEP");
  assertCurrentVisitor(current, command.playerId);
  validateCardPosition(command.cardPosition);

  const state = copyState(current);
  const card = state.noiseCards[command.cardPosition];
  if (!card || card.status !== "face-down") {
    throw new RuleError(
      "CARD_NOT_FACE_DOWN",
      "只能翻开仍在场上的面朝下杂音卡。",
    );
  }

  card.status = "revealed";
  state.revealedTotal += card.value;
  const events: GameEvent[] = [
    {
      type: "noise.card.revealed",
      position: card.position,
      value: card.value,
      revealedTotal: state.revealedTotal,
    },
  ];

  // “发出声音”和 Time Overdue 是两个独立条件，前者必须达到 11。
  if (state.revealedTotal >= 11) {
    state.pendingTrigger = "made-noise";
    state.phase = "FIRE_EXTINGUISHER_RESPONSE";
    events.push(
      { type: "noise.made" },
      { type: "fire-extinguisher.response-waiting" },
    );
  } else {
    state.noiseSuccessesCompleted = Math.min(
      state.noiseSuccessesRequired,
      state.noiseSuccessesCompleted + 1,
    );
    const timeOverdue = countFaceDown(state.noiseCards) === 1;
    if (timeOverdue) {
      state.pendingTrigger = "time-overdue";
      events.push({ type: "noise.time-overdue-pending" });
    }
    if (state.noiseSuccessesCompleted < state.noiseSuccessesRequired) {
      state.phase = "VISITOR_NOISE_STEP";
      events.push({
        type: "noise.required-success",
        completedSuccesses: state.noiseSuccessesCompleted,
        requiredSuccesses: state.noiseSuccessesRequired,
      });
    } else {
      state.phase = "VISITOR_MAIN_ACTION";
    }
    events.push({
      type: "turn.started",
      actorId: currentVisitorId(state),
      phase: state.phase,
    });
  }

  return commit(state, command.actionId, signature, events);
}

export function passWithNoiseCard(
  current: NoiseGameState,
  command: NoiseActionCommand,
): EngineResult {
  const signature = actionSignature("noise.pass", command);
  const duplicate = findDuplicate(current, command.actionId, signature);
  if (duplicate) {
    return { state: current, events: duplicate, duplicate: true };
  }

  assertPhase(current, "VISITOR_NOISE_STEP");
  assertCurrentVisitor(current, command.playerId);
  validateCardPosition(command.cardPosition);
  if (!canPassNoise(current)) {
    throw new RuleError(
      "PASS_FORBIDDEN_BY_ZERO",
      "已有数值为 0 的杂音卡公开时不能跳过回合。",
    );
  }
  if (
    current.noiseSuccessesRequired > 1 &&
    current.noiseSuccessesCompleted <
    current.noiseSuccessesRequired
  ) {
    throw new RuleError(
      "REQUIRED_NOISE_SUCCESS_PENDING",
      "受 My Dear Mary 影响的访客必须先完成本回合要求的避噪次数。",
    );
  }

  const state = copyState(current);
  const card = state.noiseCards[command.cardPosition];
  if (!card || card.status !== "face-down") {
    throw new RuleError(
      "CARD_NOT_FACE_DOWN",
      "只能取走仍在场上的面朝下杂音卡。",
    );
  }

  card.status = "taken";
  card.takenBy = command.playerId;
  const events: GameEvent[] = [
    { type: "noise.card.taken", position: card.position },
  ];

  if (countFaceDown(state.noiseCards) === 1) {
    state.pendingTrigger = "time-overdue";
    state.phase = "HAKO_TURN";
    events.push(
      { type: "noise.time-overdue" },
      { type: "turn.started", actorId: state.hakoOnnaId, phase: state.phase },
    );
  } else {
    advanceVisitor(state);
    state.phase = "VISITOR_NOISE_STEP";
    events.push(
      { type: "turn.started", actorId: currentVisitorId(state), phase: state.phase },
    );
  }

  return commit(state, command.actionId, signature, events);
}

export function endVisitorTurn(
  current: NoiseGameState,
  command: EndTurnCommand,
): EngineResult {
  const signature = actionSignature("turn.endVisitor", command);
  const duplicate = findDuplicate(current, command.actionId, signature);
  if (duplicate) {
    return { state: current, events: duplicate, duplicate: true };
  }

  if (!isVisitorTurnPhase(current.phase)) {
    throw new RuleError(
      "INVALID_PHASE",
      `当前阶段为 ${current.phase}，不能结束访客回合。`,
    );
  }
  assertCurrentVisitor(current, command.playerId);

  const state = copyState(current);
  const events: GameEvent[] = [];
  if (state.pendingTrigger === "time-overdue") {
    state.phase = "HAKO_TURN";
    events.push(
      { type: "noise.time-overdue" },
      { type: "turn.started", actorId: state.hakoOnnaId, phase: state.phase },
    );
  } else {
    advanceVisitor(state);
    state.phase = "VISITOR_NOISE_STEP";
    events.push(
      { type: "turn.started", actorId: currentVisitorId(state), phase: state.phase },
    );
  }

  return commit(state, command.actionId, signature, events);
}

export function endHakoOnnaTurn(
  current: NoiseGameState,
  command: EndTurnCommand,
  options: EndHakoTurnOptions = {},
): EngineResult {
  const signature = actionSignature("turn.endHakoOnna", command);
  const duplicate = findDuplicate(current, command.actionId, signature);
  if (duplicate) {
    return { state: current, events: duplicate, duplicate: true };
  }

  assertPhase(current, "HAKO_TURN");
  if (command.playerId !== current.hakoOnnaId) {
    throw new RuleError("NOT_HAKO_ONNA", "只有箱女能结束箱女回合。");
  }

  const previousTrigger = current.pendingTrigger;
  if (previousTrigger === "none") {
    throw new RuleError(
      "NO_PENDING_TRIGGER",
      "杂音状态机中的箱女回合必须有待处理触发。",
    );
  }

  const state = copyState(current);
  const shuffled = shuffleAndValidate(
    options.shuffleCards ?? shuffleNoiseValues,
  );
  state.noiseCards = createNoiseCards(shuffled);
  state.revealedTotal = 0;
  state.pendingTrigger = "none";
  state.round += 1;

  const events: GameEvent[] = [{ type: "noise.reset", round: state.round }];
  if (previousTrigger === "time-overdue") {
    advanceVisitor(state);
  }
  state.phase = "VISITOR_NOISE_STEP";
  events.push(
    { type: "turn.started", actorId: currentVisitorId(state), phase: state.phase },
  );

  return commit(state, command.actionId, signature, events);
}

export function publicNoiseView(state: NoiseGameState): PublicNoiseView {
  const phaseAllowsNoise = state.phase === "VISITOR_NOISE_STEP";
  const passBlockedByZero = !canPassNoise(state);
  const passBlockedByRequiredNoise =
    state.noiseSuccessesRequired > 1 &&
    state.noiseSuccessesCompleted < state.noiseSuccessesRequired;
  const canPass =
    phaseAllowsNoise &&
    !passBlockedByZero &&
    !passBlockedByRequiredNoise;
  const activeVisitorId = currentVisitorIdOrNull(state);
  const allowedActions: string[] = [];
  if (phaseAllowsNoise) {
    allowedActions.push("noise.flip");
    if (canPass) {
      allowedActions.push("noise.pass");
    }
  } else if (isVisitorTurnPhase(state.phase)) {
    allowedActions.push("turn.endVisitor");
  } else if (state.phase === "FIRE_EXTINGUISHER_RESPONSE") {
    // 响应动作只通过个人快照发送，公共动作列表不区分是否持有物品。
  } else if (state.phase === "HAKO_TURN") {
    allowedActions.push("turn.endHakoOnna");
  }

  return {
    revision: state.revision,
    phase: state.phase,
    actorId:
      state.phase === "GAME_OVER"
        ? null
        : state.phase === "FIRE_EXTINGUISHER_RESPONSE"
          ? null
        : state.phase === "HAKO_TURN"
          ? state.hakoOnnaId
          : state.phase === "VISITOR_ITEM_ANSWER"
            ? state.hakoOnnaId
          : state.phase === "P06_INTERRUPT_WINDOW"
            ? state.hakoOnnaId
            : activeVisitorId,
    currentVisitorId: activeVisitorId,
    visitorOrder: [...state.visitorOrder],
    hakoOnnaId: state.hakoOnnaId,
    pendingTrigger: state.pendingTrigger,
    winner: state.winner,
    endReason: state.endReason,
    noise: {
      cards: state.noiseCards.map((card) => ({
        position: card.position,
        status: card.status,
        value: card.status === "revealed" ? card.value : null,
        selectable: phaseAllowsNoise && card.status === "face-down",
      })),
      revealedTotal: state.revealedTotal,
      remainingFaceDown: countFaceDown(state.noiseCards),
      canPass,
      passBlockedByZero,
      passBlockedByRequiredNoise,
      requiredSuccesses: state.noiseSuccessesRequired,
      completedSuccesses: state.noiseSuccessesCompleted,
      round: state.round,
    },
    allowedActions,
  };
}

/** 无合法响应者或全部放弃后，从声音响应阶段进入正常箱女回合。 */
export function enterHakoTurnAfterFireExtinguisher(
  current: NoiseGameState,
): NoiseGameState {
  if (
    current.phase !== "FIRE_EXTINGUISHER_RESPONSE" ||
    current.pendingTrigger !== "made-noise"
  ) {
    throw new RuleError(
      "INVALID_PHASE",
      "只有 Made Noise 响应阶段可以进入箱女回合。",
    );
  }
  const state = copyState(current);
  state.phase = "HAKO_TURN";
  return state;
}

/**
 * 灭火器取消箱女回合后立即重置杂音。
 * Made Noise 的触发者仍保留在 currentVisitorIndex，因此由同一访客重新开始。
 */
export function cancelHakoTurnWithFireExtinguisher(
  current: NoiseGameState,
  options: EndHakoTurnOptions = {},
): NoiseGameState {
  if (
    current.phase !== "FIRE_EXTINGUISHER_RESPONSE" ||
    current.pendingTrigger !== "made-noise"
  ) {
    throw new RuleError(
      "INVALID_PHASE",
      "只有 Made Noise 响应阶段可以使用 Fire Extinguisher。",
    );
  }
  const state = copyState(current);
  const shuffled = shuffleAndValidate(
    options.shuffleCards ?? shuffleNoiseValues,
  );
  state.noiseCards = createNoiseCards(shuffled);
  state.revealedTotal = 0;
  state.pendingTrigger = "none";
  state.round += 1;
  state.phase = "VISITOR_NOISE_STEP";
  return state;
}

export function eliminateVisitor(
  current: NoiseGameState,
  playerId: string,
): NoiseGameState {
  if (current.phase === "GAME_OVER") {
    throw new RuleError("GAME_OVER", "游戏已经结束。");
  }
  if (currentVisitorId(current) !== playerId) {
    throw new RuleError(
      "NOT_CURRENT_VISITOR",
      "只有当前访客可能在本回合死亡。",
    );
  }
  // 访客死亡会从当前轮转顺序中永久移除；由下一位存活访客继续。
  const state = copyState(current);
  const index = state.visitorOrder.indexOf(playerId);
  state.visitorOrder.splice(index, 1);
  state.pendingTrigger = "none";

  if (state.visitorOrder.length === 0) {
    state.phase = "GAME_OVER";
    state.winner = "hako-onna";
    state.endReason = "all-visitors-dead";
    return state;
  }

  state.currentVisitorIndex = index % state.visitorOrder.length;
  state.phase = "VISITOR_NOISE_STEP";
  return state;
}

/**
 * 中断类 Power 可以一次移除多名当前或非当前访客。
 * 此处只更新存活访客顺序；调用方决定随后进入 Hako 回合还是终局。
 */
export function eliminateVisitors(
  current: NoiseGameState,
  playerIds: readonly string[],
): NoiseGameState {
  if (current.phase === "GAME_OVER") {
    throw new RuleError("GAME_OVER", "游戏已经结束。");
  }
  const victims = new Set(playerIds);
  if (victims.size === 0) {
    return current;
  }
  for (const playerId of victims) {
    if (!current.visitorOrder.includes(playerId)) {
      throw new RuleError(
        "NOT_A_VISITOR",
        "中断死亡只能移除仍在访客顺序中的玩家。",
      );
    }
  }

  const state = copyState(current);
  const previousVisitorId = currentVisitorIdOrNull(current);
  const previousOrder = [...current.visitorOrder];
  const previousIndex = current.currentVisitorIndex;
  state.visitorOrder = state.visitorOrder.filter(
    (playerId) => !victims.has(playerId),
  );

  if (state.visitorOrder.length === 0) {
    state.phase = "GAME_OVER";
    state.winner = "hako-onna";
    state.endReason = "all-visitors-dead";
    state.currentVisitorIndex = 0;
    return state;
  }

  let nextVisitorId =
    previousVisitorId && !victims.has(previousVisitorId)
      ? previousVisitorId
      : null;
  if (!nextVisitorId) {
    for (let offset = 1; offset <= previousOrder.length; offset += 1) {
      const candidate =
        previousOrder[(previousIndex + offset) % previousOrder.length];
      if (candidate && !victims.has(candidate)) {
        nextVisitorId = candidate;
        break;
      }
    }
  }
  if (!nextVisitorId) {
    throw new RuleError(
      "INVALID_VISITOR_ORDER",
      "无法从死亡结算后的访客顺序中确定下一位访客。",
    );
  }
  state.currentVisitorIndex = state.visitorOrder.indexOf(nextVisitorId);
  if (nextVisitorId !== previousVisitorId) {
    startNextVisitorTurn(state);
  }
  return state;
}

export function visitorsWin(
  current: NoiseGameState,
  endReason: GameEndReason | null = null,
): NoiseGameState {
  if (current.phase === "GAME_OVER") {
    return current;
  }
  const state = copyState(current);
  state.phase = "GAME_OVER";
  state.winner = "visitors";
  state.endReason = endReason;
  state.pendingTrigger = "none";
  return state;
}

export function canPassNoise(state: NoiseGameState): boolean {
  return !state.noiseCards.some(
    (card) => card.status === "revealed" && card.value === 0,
  );
}

function shuffleAndValidate(shuffleCards: ShuffleCards): NoiseValue[] {
  const shuffled = shuffleCards([...NOISE_VALUES]);
  const expected = [...NOISE_VALUES].sort((a, b) => a - b);
  const actual = [...shuffled].sort((a, b) => a - b);
  if (
    shuffled.length !== NOISE_VALUES.length ||
    actual.some((value, index) => value !== expected[index])
  ) {
    throw new RuleError(
      "INVALID_NOISE_DECK",
      "杂音牌必须且只能包含 0、1、2、3、4、5 各一张。",
    );
  }
  return shuffled;
}

function shuffleNoiseValues(values: NoiseValue[]): NoiseValue[] {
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

function createNoiseCards(values: NoiseValue[]): NoiseCard[] {
  return values.map((value, position) => ({
    position,
    value,
    status: "face-down",
  }));
}

function copyState(state: NoiseGameState): NoiseGameState {
  return {
    ...state,
    visitorOrder: [...state.visitorOrder],
    noiseCards: state.noiseCards.map((card) => ({ ...card })),
    processedActions: { ...state.processedActions },
  };
}

function commit(
  state: NoiseGameState,
  actionId: string,
  signature: string,
  events: GameEvent[],
): EngineResult {
  assertIdentifier(actionId, "actionId");
  state.revision += 1;
  state.processedActions[actionId] = { signature, events };
  return { state, events, duplicate: false };
}

function findDuplicate(
  state: NoiseGameState,
  actionId: string,
  signature: string,
): GameEvent[] | null {
  assertIdentifier(actionId, "actionId");
  const processed = state.processedActions[actionId];
  if (!processed) {
    return null;
  }
  if (processed.signature !== signature) {
    throw new RuleError(
      "ACTION_ID_CONFLICT",
      "同一个 actionId 不能用于不同动作。",
    );
  }
  return processed.events;
}

function actionSignature(
  action: string,
  command: NoiseActionCommand | EndTurnCommand,
): string {
  const position =
    "cardPosition" in command ? String(command.cardPosition) : "-";
  return `${action}:${command.playerId}:${position}`;
}

function assertIdentifier(value: string, field: string): void {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new RuleError("INVALID_IDENTIFIER", `${field} 不能为空。`);
  }
}

function assertPhase(state: NoiseGameState, phase: GamePhase): void {
  if (state.phase !== phase) {
    throw new RuleError(
      "INVALID_PHASE",
      `当前阶段为 ${state.phase}，不能执行要求 ${phase} 的动作。`,
    );
  }
}

export function isVisitorTurnPhase(phase: GamePhase): boolean {
  return (
    phase === "VISITOR_MAIN_ACTION" ||
    phase === "VISITOR_ACTION_DECLARED" ||
    phase === "FORCED_PEEK"
  );
}

function assertCurrentVisitor(state: NoiseGameState, playerId: string): void {
  if (currentVisitorId(state) !== playerId) {
    throw new RuleError("NOT_CURRENT_VISITOR", "只有当前访客能执行该动作。");
  }
}

function validateCardPosition(position: number): void {
  if (!Number.isInteger(position) || position < 0 || position > 5) {
    throw new RuleError("INVALID_CARD_POSITION", "杂音卡位置必须是 0 至 5。");
  }
}

function currentVisitorId(state: NoiseGameState): string {
  const visitorId = currentVisitorIdOrNull(state);
  if (!visitorId) {
    throw new RuleError("INVALID_VISITOR_ORDER", "无法确定当前访客。");
  }
  return visitorId;
}

function currentVisitorIdOrNull(state: NoiseGameState): string | null {
  return state.visitorOrder[state.currentVisitorIndex] ?? null;
}

function advanceVisitor(state: NoiseGameState): void {
  state.currentVisitorIndex =
    (state.currentVisitorIndex + 1) % state.visitorOrder.length;
  startNextVisitorTurn(state);
}

function startNextVisitorTurn(state: NoiseGameState): void {
  state.visitorTurnSerial += 1;
  state.visitorTurnId = `visitor-turn-${state.visitorTurnSerial}`;
  state.noiseSuccessesRequired = 1;
  state.noiseSuccessesCompleted = 0;
}

/**
 * P08 的当前访客额外避噪要求只由房间层依据服务器权威绑定写入。
 * preserveCompleted 用于 P08 在访客本回合第一次成功后才结算的情形。
 */
export function setVisitorNoiseRequirement(
  state: NoiseGameState,
  requiredSuccesses: 1 | 2,
  preserveCompleted = true,
): void {
  state.noiseSuccessesRequired = requiredSuccesses;
  if (!preserveCompleted) {
    state.noiseSuccessesCompleted = 0;
  }
  state.noiseSuccessesCompleted = Math.min(
    state.noiseSuccessesCompleted,
    requiredSuccesses,
  );
}

function countFaceDown(cards: NoiseCard[]): number {
  return cards.filter((card) => card.status === "face-down").length;
}
