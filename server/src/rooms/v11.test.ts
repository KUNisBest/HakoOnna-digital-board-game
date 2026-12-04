import assert from "node:assert/strict";
import test from "node:test";

import type { BoardState } from "../game/board.ts";
import {
  createPowerState,
  type PowerState,
} from "../game/powers.ts";
import {
  applyP04Rearrange,
  assertUniqueStoryObjectState,
  createHakobitoFromDeath,
  createHakobitoMovePreview,
  createHakoMovePreview,
  createP04RoomPreview,
  createStoryState,
  dangerousItemTargets,
  discardFreeActionTile,
  discardVisitorItemCards,
  moveHakobito,
  moveHakoOnna,
  peekShadow,
  setHakobitoPreviewRoom,
  setHakoPreviewRoom,
  type StoryState,
} from "../game/story.ts";
import { RuleError } from "../rules/noise.ts";
import { RoomManager } from "./room-manager.ts";

const ROOM_CODE = "VBOX24";

function ruleError(code: string) {
  return (error: unknown) =>
    error instanceof RuleError && error.code === code;
}

function createV11Room(options: {
  setLeft?: string | null;
  setRight?: string | null;
  mutate?: (
    board: BoardState,
    story: StoryState,
    powers: PowerState,
  ) => void;
} = {}) {
  let boardState: BoardState | null = null;
  let storyState: StoryState | null = null;
  let powerState: PowerState | null = null;
  const rooms = new RoomManager({
    roomCodeFactory: () => ROOM_CODE,
    shuffleCards: (values) => [...values],
    shuffleRooms: (tileIds) => [...tileIds],
    shuffleStoryTiles: <T>(values: T[]) => [...values],
    shufflePowers: <T>(values: T[]) => [...values],
    selectHakoOnna: (playerIds) => playerIds.at(-1) ?? "",
    autoCompleteHakoStartSetup: true,
    autoCompleteVisitorItemSetup: true,
    storyStateFactory: (board) => {
      const story = createStoryState(board, {
        shuffle: (values) => [...values],
      });
      boardState = board;
      storyState = story;
      return story;
    },
    powerStateFactory: () => {
      const powers = createPowerState({
        shuffle: (values) => [...values],
      });
      powerState = powers;
      return powers;
    },
    now: () => 1_800_000_700_000,
  });
  const host = rooms.createRoom(
    { displayName: "手提箱访客", visitorItemPoolMode: "standard" },
    "v11-a",
  );
  const second = rooms.joinRoom(
    { roomCode: ROOM_CODE, displayName: "旁观摩仿" },
    "v11-b",
  );
  const third = rooms.joinRoom(
    { roomCode: ROOM_CODE, displayName: "第三访客" },
    "v11-c",
  );
  const hako = rooms.joinRoom(
    { roomCode: ROOM_CODE, displayName: "箱女" },
    "v11-d",
  );
  rooms.startGame(ROOM_CODE, host.session.playerId);
  const board = boardState as unknown as BoardState;
  const story = storyState as unknown as StoryState;
  const powers = powerState as unknown as PowerState;
  story.visitorItemCards[host.session.playerId] = ["V11"];
  powers.setPowers = {
    left: options.setLeft ?? null,
    right: options.setRight ?? null,
  };
  options.mutate?.(board, story, powers);
  moveHakoToRoom(
    { board, story },
    "basement",
  );
  return {
    rooms,
    host,
    second,
    third,
    hako,
    getBoard: () => board,
    getStory: () => story,
    getPowers: () => powers,
  };
}

type Context = ReturnType<typeof createV11Room>;

function detachTile(story: StoryState, tileId: string): void {
  for (const tileIds of Object.values(story.slots)) {
    const index = tileIds.indexOf(tileId);
    if (index >= 0) {
      tileIds.splice(index, 1);
    }
  }
  for (const tileIds of Object.values(story.carried)) {
    const index = tileIds.indexOf(tileId);
    if (index >= 0) {
      tileIds.splice(index, 1);
    }
  }
  story.locationTiles = story.locationTiles.filter(
    (entry) => entry.tileId !== tileId,
  );
  for (const record of Object.values(story.hakobitoByPlayer)) {
    record.locationTiles = record.locationTiles.filter(
      (entry) => entry.tileId !== tileId,
    );
  }
  delete story.tileFaceUp[tileId];
}

function moveHakoToRoom(
  state: { board: BoardState; story: StoryState },
  roomId: string,
): string {
  detachTile(state.story, "ST-HAKO-01");
  const slot = state.board.shadowSlots.find(
    (candidate) =>
      candidate.roomId === roomId && candidate.kind === "fixed",
  );
  assert.ok(slot);
  state.story.slots[slot.shadowId] = [
    ...(state.story.slots[slot.shadowId] ?? []),
    "ST-HAKO-01",
  ];
  state.story.hakoShadowId = slot.shadowId;
  state.board.hakoRoomId = roomId;
  return slot.shadowId;
}

function enterMainAction(
  context: Context,
  playerId = context.host.session.playerId,
  actionSuffix = "host",
) {
  const card = context.rooms
    .getSnapshot(ROOM_CODE, playerId)
    .game?.noise.cards.find((candidate) => candidate.status === "face-down");
  assert.ok(card);
  return context.rooms.performAction(
    ROOM_CODE,
    playerId,
    {
      type: "noise.flip",
      cardPosition: card.position,
      actionId: `v11-noise-${actionSuffix}`,
    },
  ).snapshot;
}

function declareV11(
  context: Context,
  playerId = context.host.session.playerId,
  actionId = "v11-declare",
) {
  return context.rooms.performAction(ROOM_CODE, playerId, {
    type: "visitor.action.declare",
    action: {
      type: "useVisitorItem",
      cardId: "V11",
      request: { kind: "suitcase" },
    },
    actionId,
  });
}

function declineInterrupt(
  context: Context,
  actionId = "v11-no-interrupt",
) {
  const current = context.rooms.getSnapshot(
    ROOM_CODE,
    context.hako.session.playerId,
  );
  if (current.game?.phase !== "P06_INTERRUPT_WINDOW") {
    return current;
  }
  return context.rooms.performAction(
    ROOM_CODE,
    context.hako.session.playerId,
    { type: "power.p06.decline", actionId },
  ).snapshot;
}

function resolveV11(
  context: Context,
  actionId = "v11-resolve",
) {
  return context.rooms.performAction(
    ROOM_CODE,
    context.host.session.playerId,
    { type: "visitor.action.resolve", actionId },
  );
}

function successfulSuitcase(context: Context) {
  enterMainAction(context);
  declareV11(context);
  declineInterrupt(context);
  return resolveV11(context);
}

test("V11 uses the real current room, takes one Empty, and creates one authoritative dynamic Shadow", () => {
  const context = createV11Room();
  const hostId = context.host.session.playerId;
  const story = context.getStory();
  const board = context.getBoard();
  const emptyTileId = story.emptyTileIds[0];
  assert.ok(emptyTileId);
  const beforeEmptyCount = story.emptyTileIds.length;

  const before = enterMainAction(context);
  assert.equal(before.visitorAction, null);
  assert.equal(
    before.visitorItemAction?.cards.find((card) => card.cardId === "V11")
      ?.canUse,
    true,
  );
  declareV11(context);
  const declared = context.rooms.getSnapshot(ROOM_CODE, hostId);
  assert.equal(declared.visitorAction?.roomId, "1f-hall");
  declineInterrupt(context);
  const resolved = resolveV11(context).snapshot;

  assert.equal(resolved.board?.mainActionUsed, true);
  assert.equal(
    story.visitorItemCards[hostId]?.includes("V11"),
    false,
  );
  assert.equal(story.emptyTileIds.length, beforeEmptyCount - 1);
  assert.deepEqual(story.suitcaseShadows, [
    {
      suitcaseId: "1f-hall-suitcase-1",
      roomId: "1f-hall",
      sourcePlayerId: hostId,
      cardId: "V11",
      shadowId: "1f-hall-suitcase-1",
      emptyTileId,
      status: "active",
    },
  ]);
  const slot = board.shadowSlots.find(
    (candidate) => candidate.shadowId === "1f-hall-suitcase-1",
  );
  assert.ok(slot);
  assert.equal(slot.kind, "suitcase");
  assert.equal(slot.roomId, "1f-hall");
  assert.equal(slot.tileId, "hall");
  assert.deepEqual(story.slots[slot.shadowId], [emptyTileId]);
  assert.equal(story.faceUp[slot.shadowId], false);
  assert.equal(story.tileFaceUp[emptyTileId], false);
  assert.equal(resolved.lastVisitorItemUse?.suitcaseResult?.emptyTileId, emptyTileId);
  assert.equal(resolved.suitcaseState?.roomId, "1f-hall");

  const other = context.rooms.getSnapshot(
    ROOM_CODE,
    context.second.session.playerId,
  );
  const publicShadow = other.board?.shadows.find(
    (candidate) => candidate.shadowId === slot.shadowId,
  );
  assert.equal(publicShadow?.kind, "suitcase");
  assert.equal(publicShadow?.occupied, true);
  assert.equal(publicShadow?.faceUp, false);
  assert.equal(publicShadow?.revealedTile, null);
  assert.equal(other.lastVisitorItemUse, null);
  assert.equal(
    JSON.stringify(other).includes(emptyTileId),
    false,
  );

  discardVisitorItemCards(story, hostId);
  assert.equal(story.suitcaseShadows[0]?.shadowId, slot.shadowId);
  assert.ok(
    board.shadowSlots.some(
      (candidate) => candidate.shadowId === slot.shadowId,
    ),
  );
  assertUniqueStoryObjectState(story);
});

test("only the owner and current visitor may use V11", () => {
  const context = createV11Room();
  const hostId = context.host.session.playerId;
  const secondId = context.second.session.playerId;
  enterMainAction(context);
  assert.throws(
    () => declareV11(context, secondId, "v11-not-current"),
    ruleError("NOT_CURRENT_VISITOR"),
  );

  delete context.getStory().visitorItemCards[hostId];
  assert.throws(
    () => declareV11(context, hostId, "v11-not-owned"),
    ruleError("VISITOR_ITEM_NOT_OWNED"),
  );
  assert.equal(context.getBoard().mainActionUsed, false);
  assert.equal(context.getStory().suitcaseShadows.length, 0);
});

test("Hako in the user's room kills before V11 creates or consumes anything", () => {
  const context = createV11Room();
  const hostId = context.host.session.playerId;
  const story = context.getStory();
  const emptyCount = story.emptyTileIds.length;
  moveHakoToRoom(
    { board: context.getBoard(), story: context.getStory() },
    "1f-hall",
  );
  enterMainAction(context);

  const dead = declareV11(
    context,
    hostId,
    "v11-same-room-death",
  ).snapshot;
  assert.equal(dead.you.role, "hakobito");
  assert.equal(dead.lastPublicEnemyReveal?.sourceCardId, "V11");
  assert.equal(dead.lastPublicEnemyReveal?.tile.id, "ST-HAKO-01");
  assert.equal(story.suitcaseShadows.length, 0);
  assert.equal(story.emptyTileIds.length, emptyCount);
  assert.equal(
    context.getBoard().shadowSlots.some(
      (slot) => slot.kind === "suitcase",
    ),
    false,
  );
  assert.equal(story.visitorItemCards[hostId], undefined);
});

test("P06 interrupts V11 before Empty, Shadow, card, or main action changes", () => {
  const context = createV11Room({ setLeft: "P06" });
  const hostId = context.host.session.playerId;
  const story = context.getStory();
  const emptyTileId = story.emptyTileIds[0];
  enterMainAction(context);
  declareV11(context, hostId, "v11-p06-declare");
  context.rooms.performAction(
    ROOM_CODE,
    context.hako.session.playerId,
    {
      type: "power.p06.interrupt",
      actionId: "v11-p06-interrupt",
    },
  );

  assert.equal(story.suitcaseShadows.length, 0);
  assert.equal(story.emptyTileIds[0], emptyTileId);
  assert.equal(story.visitorItemCards[hostId]?.includes("V11"), true);
  assert.equal(context.getBoard().mainActionUsed, false);
});

test("P07 can steal an unused declared V11 and cancels the original effect", () => {
  const context = createV11Room({ setLeft: "P07" });
  const hostId = context.host.session.playerId;
  enterMainAction(context);
  declareV11(context, hostId, "v11-p07-declare");
  context.rooms.performAction(
    ROOM_CODE,
    context.hako.session.playerId,
    {
      type: "power.p07.stealVisitorItem",
      cardId: "V11",
      actionId: "v11-p07-steal",
    },
  );

  assert.equal(context.getStory().suitcaseShadows.length, 0);
  assert.equal(
    context.getStory().visitorItemCards[hostId]?.includes("V11"),
    false,
  );
  assert.equal(context.getBoard().mainActionUsed, false);
});

test("P10 Move-only and exhausted Empty supply fail atomically", () => {
  const p10 = createV11Room({ setLeft: "P10" });
  p10.getPowers().p10State.status = "active";
  enterMainAction(p10);
  assert.throws(
    () => declareV11(p10, p10.host.session.playerId, "v11-p10-block"),
    ruleError("P10_MOVE_ONLY"),
  );
  assert.equal(p10.getBoard().mainActionUsed, false);
  assert.equal(p10.getStory().suitcaseShadows.length, 0);

  const empty = createV11Room();
  empty.getStory().emptyTileIds = [];
  enterMainAction(empty);
  assert.throws(
    () => declareV11(empty, empty.host.session.playerId, "v11-no-empty"),
    ruleError("SUITCASE_EMPTY_UNAVAILABLE"),
  );
  assert.equal(empty.getBoard().mainActionUsed, false);
  assert.equal(
    empty.getStory().visitorItemCards[empty.host.session.playerId]?.includes(
      "V11",
    ),
    true,
  );
  assert.equal(empty.getStory().suitcaseShadows.length, 0);
});

test("V11 action ids are idempotent and cannot be reused for another action", () => {
  const context = createV11Room();
  enterMainAction(context);
  declareV11(context);
  const duplicateDeclaration = declareV11(context);
  assert.equal(duplicateDeclaration.duplicate, true);
  assert.throws(
    () =>
      context.rooms.performAction(
        ROOM_CODE,
        context.host.session.playerId,
        {
          type: "turn.endVisitor",
          actionId: "v11-declare",
        },
      ),
    ruleError("ACTION_ID_CONFLICT"),
  );

  declineInterrupt(context);
  resolveV11(context);
  const duplicateResolve = resolveV11(context);
  assert.equal(duplicateResolve.duplicate, true);
  assert.equal(context.getStory().suitcaseShadows.length, 1);
  assert.equal(
    context.getBoard().shadowSlots.filter(
      (slot) => slot.kind === "suitcase",
    ).length,
    1,
  );
});

test("normal Peek, P04, dangerous targeting, and free Discard all resolve the Suitcase Shadow", () => {
  const context = createV11Room();
  const hostId = context.host.session.playerId;
  const secondId = context.second.session.playerId;
  successfulSuitcase(context);
  const board = context.getBoard();
  const story = context.getStory();
  const suitcase = story.suitcaseShadows[0];
  assert.ok(suitcase);
  const dynamicId = suitcase.shadowId;
  const fixedHall = board.shadowSlots.find(
    (slot) =>
      slot.roomId === "1f-hall" && slot.kind === "fixed",
  );
  assert.ok(fixedHall);

  const peek = peekShadow(story, dynamicId, secondId);
  assert.equal(peek.tiles[0]?.category, "empty");

  const p04 = createP04RoomPreview(board, story, "1f-hall");
  assert.ok(p04.shadows.some((shadow) => shadow.shadowId === dynamicId));

  detachTile(story, "ST-ITEM-08");
  story.carried[hostId] = [
    ...(story.carried[hostId] ?? []),
    "ST-ITEM-08",
  ];
  assert.ok(
    dangerousItemTargets(board, story, hostId).some(
      (target) =>
        target.itemId === "ST-ITEM-08" &&
        target.shadowId === dynamicId,
    ),
  );

  applyP04Rearrange(board, story, {
    roomId: "1f-hall",
    moves: [
      {
        sourceShadowId: dynamicId,
        tileId: suitcase.emptyTileId,
        targetShadowId: fixedHall.shadowId,
      },
    ],
    flipFaceDown: [],
  });
  assert.deepEqual(story.slots[dynamicId], []);
  assert.ok(
    board.shadowSlots.some((slot) => slot.shadowId === dynamicId),
  );
  assert.equal(story.suitcaseShadows[0]?.shadowId, dynamicId);

  detachTile(story, "ST-COMBINATION-01");
  story.carried[hostId] = [
    ...(story.carried[hostId] ?? []),
    "ST-COMBINATION-01",
  ];
  discardFreeActionTile(
    story,
    hostId,
    "ST-COMBINATION-01",
    dynamicId,
  );
  assert.deepEqual(story.slots[dynamicId], ["ST-COMBINATION-01"]);
  assertUniqueStoryObjectState(story);
});

test("Hako Onna and Hakobito can both choose and move into the Suitcase Shadow", () => {
  const hakoContext = createV11Room();
  successfulSuitcase(hakoContext);
  const hakoBoard = hakoContext.getBoard();
  const hakoStory = hakoContext.getStory();
  const hakoSuitcase = hakoStory.suitcaseShadows[0];
  assert.ok(hakoSuitcase);
  moveHakoToRoom(
    { board: hakoBoard, story: hakoStory },
    "1f-hall",
  );
  const hakoPreview = createHakoMovePreview(
    hakoBoard,
    hakoStory,
    "1f-hall",
  );
  assert.ok(
    hakoPreview.shadows.some(
      (shadow) => shadow.shadowId === hakoSuitcase.shadowId,
    ),
  );
  setHakoPreviewRoom(hakoStory, "1f-hall");
  moveHakoOnna(hakoBoard, hakoStory, {
    roomId: "1f-hall",
    shadowId: hakoSuitcase.shadowId,
    flipFaceDown: [],
  });
  assert.equal(hakoStory.hakoShadowId, hakoSuitcase.shadowId);
  assert.equal(hakoStory.suitcaseShadows.length, 1);

  const hakobitoContext = createV11Room();
  successfulSuitcase(hakobitoContext);
  const hakobitoBoard = hakobitoContext.getBoard();
  const hakobitoStory = hakobitoContext.getStory();
  const hakobitoSuitcase = hakobitoStory.suitcaseShadows[0];
  const fixedHall = hakobitoBoard.shadowSlots.find(
    (slot) =>
      slot.roomId === "1f-hall" && slot.kind === "fixed",
  );
  assert.ok(hakobitoSuitcase);
  assert.ok(fixedHall);
  detachTile(hakobitoStory, "ST-HAKOBITO-01");
  createHakobitoFromDeath(
    hakobitoBoard,
    hakobitoStory,
    hakobitoContext.second.session.playerId,
    fixedHall.shadowId,
  );
  const hakobitoPreview = createHakobitoMovePreview(
    hakobitoBoard,
    hakobitoStory,
    hakobitoContext.second.session.playerId,
    "1f-hall",
  );
  assert.ok(
    hakobitoPreview.shadows.some(
      (shadow) => shadow.shadowId === hakobitoSuitcase.shadowId,
    ),
  );
  setHakobitoPreviewRoom(
    hakobitoStory,
    hakobitoContext.second.session.playerId,
    "1f-hall",
  );
  moveHakobito(
    hakobitoBoard,
    hakobitoStory,
    hakobitoContext.second.session.playerId,
    {
      roomId: "1f-hall",
      shadowId: hakobitoSuitcase.shadowId,
      flipFaceDown: [],
    },
  );
  assert.equal(
    hakobitoStory.hakobitoByPlayer[
      hakobitoContext.second.session.playerId
    ]?.shadowId,
    hakobitoSuitcase.shadowId,
  );
  assert.equal(hakobitoStory.suitcaseShadows.length, 1);
});

test("dual-room maps bind the Suitcase to the exact current room and survive reconnect", () => {
  const context = createV11Room({
    mutate: (board, _story, _powers) => {
      board.positions[
        Object.keys(board.positions)[0] ?? ""
      ] = "study";
    },
  });
  const hostId = context.host.session.playerId;
  context.getBoard().positions[hostId] = "study";
  successfulSuitcase(context);
  const suitcase = context.getStory().suitcaseShadows[0];
  assert.ok(suitcase);
  assert.equal(suitcase.roomId, "study");
  assert.equal(suitcase.shadowId, "study-suitcase-1");
  const slot = context.getBoard().shadowSlots.find(
    (candidate) => candidate.shadowId === suitcase.shadowId,
  );
  assert.equal(slot?.tileId, "study-red");

  const restored = context.rooms.getSnapshot(ROOM_CODE, hostId);
  assert.equal(restored.suitcaseState?.roomId, "study");
  assert.equal(restored.suitcaseState?.shadowId, suitcase.shadowId);
  assert.ok(
    restored.board?.shadows.some(
      (shadow) =>
        shadow.shadowId === suitcase.shadowId &&
        shadow.roomId === "study" &&
        shadow.mapTileId === "study-red",
    ),
  );
});

test("V10 private inspection includes the real Empty inside the Suitcase Shadow", () => {
  const context = createV11Room();
  const hostId = context.host.session.playerId;
  const secondId = context.second.session.playerId;
  successfulSuitcase(context);
  const suitcase = context.getStory().suitcaseShadows[0];
  assert.ok(suitcase);
  context.rooms.performAction(ROOM_CODE, hostId, {
    type: "turn.endVisitor",
    actionId: "v11-end-host-turn",
  });
  context.getStory().visitorItemCards[secondId] = ["V10"];
  enterMainAction(context, secondId, "v10-second");
  context.rooms.performAction(ROOM_CODE, secondId, {
    type: "visitor.action.declare",
    action: {
      type: "useVisitorItem",
      cardId: "V10",
      request: {
        kind: "ventriloquist-doll",
        roomId: "1f-hall",
      },
    },
    actionId: "v11-v10-declare",
  });
  declineInterrupt(context, "v11-v10-no-interrupt");
  context.rooms.performAction(ROOM_CODE, secondId, {
    type: "visitor.action.resolve",
    actionId: "v11-v10-resolve",
  });

  const hako = context.rooms.getSnapshot(
    ROOM_CODE,
    context.hako.session.playerId,
  );
  const inspected = hako.v10Inspection?.shadows.find(
    (shadow) => shadow.shadowId === suitcase.shadowId,
  );
  assert.ok(inspected);
  assert.equal(inspected.tiles[0]?.id, suitcase.emptyTileId);
  assert.equal(inspected.tiles[0]?.category, "empty");
  const second = context.rooms.getSnapshot(ROOM_CODE, secondId);
  assert.equal(second.v10Inspection, null);
  assert.equal(
    JSON.stringify(second.lastV10Result).includes(
      suitcase.emptyTileId,
    ),
    false,
  );
});
