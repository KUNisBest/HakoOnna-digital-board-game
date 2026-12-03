import assert from "node:assert/strict";
import test from "node:test";

import type { GameActionPayload } from "@hako/shared";

import {
  availableMoves,
  movesTowardRoom,
  type BoardState,
} from "../game/board.ts";
import {
  createPowerState,
  type PowerState,
} from "../game/powers.ts";
import {
  createStoryState,
  type StoryState,
} from "../game/story.ts";
import { RuleError } from "../rules/noise.ts";
import { RoomManager } from "./room-manager.ts";

const MARY = "ST-ITEM-05";

function ruleError(code: string) {
  return (error: unknown) =>
    error instanceof RuleError && error.code === code;
}

function removeTile(story: StoryState, tileId: string): void {
  for (const tileIds of Object.values(story.slots)) {
    const index = tileIds.indexOf(tileId);
    if (index >= 0) {
      tileIds.splice(index, 1);
    }
  }
  story.locationTiles = story.locationTiles.filter(
    (entry) => entry.tileId !== tileId,
  );
}

function createP10Room(options: {
  setCards?: string[];
  mutate?: (board: BoardState, story: StoryState) => void;
} = {}) {
  let boardState: BoardState | null = null;
  let storyState: StoryState | null = null;
  let powerState: PowerState | null = null;
  const cards = options.setCards ?? ["P10"];
  const rooms = new RoomManager({
    roomCodeFactory: () => "PTEN24",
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
      options.mutate?.(board, story);
      boardState = board;
      storyState = story;
      return story;
    },
    powerStateFactory: () => {
      const powers = createPowerState({
        shuffle: (values) => [...values],
        initialHand: cards,
      });
      powers.hand = [];
      powers.setPowers = {
        left: cards[0] ?? null,
        right: cards[1] ?? null,
      };
      powerState = powers;
      return powers;
    },
    now: () => 1_800_000_000_000,
  });
  const host = rooms.createRoom(
    { displayName: "访客甲", visitorItemPoolMode: "standard" },
    "p10-a",
  );
  const second = rooms.joinRoom(
    { roomCode: "PTEN24", displayName: "访客乙" },
    "p10-b",
  );
  const hako = rooms.joinRoom(
    { roomCode: "PTEN24", displayName: "箱女" },
    "p10-c",
  );
  rooms.startGame("PTEN24", host.session.playerId);
  return {
    rooms,
    host,
    second,
    hako,
    getBoard: (): BoardState => {
      assert.ok(boardState);
      return boardState;
    },
    getStory: (): StoryState => {
      assert.ok(storyState);
      return storyState;
    },
    getPowers: (): PowerState => {
      assert.ok(powerState);
      return powerState;
    },
  };
}

function enterMainAction(
  context: ReturnType<typeof createP10Room>,
  suffix = "main",
) {
  return context.rooms.performAction(
    "PTEN24",
    context.host.session.playerId,
    {
      type: "noise.flip",
      cardPosition: 0,
      actionId: `p10-${suffix}-noise`,
    },
  ).snapshot;
}

function declare(
  context: ReturnType<typeof createP10Room>,
  action: Extract<
    GameActionPayload,
    { type: "visitor.action.declare" }
  >["action"],
  suffix: string,
) {
  return context.rooms.performAction(
    "PTEN24",
    context.host.session.playerId,
    {
      type: "visitor.action.declare",
      action,
      actionId: `p10-${suffix}-declare`,
    },
  );
}

function declareFirstMove(
  context: ReturnType<typeof createP10Room>,
  suffix: string,
) {
  const snapshot = context.rooms.getSnapshot(
    "PTEN24",
    context.host.session.playerId,
  );
  const roomId = snapshot.board?.availableMoves[0];
  assert.ok(roomId);
  return {
    roomId,
    snapshot: declare(
      context,
      { type: "move", roomId },
      suffix,
    ).snapshot,
  };
}

function useP10(
  context: ReturnType<typeof createP10Room>,
  actionId = "p10-use-001",
) {
  return context.rooms.performAction(
    "PTEN24",
    context.hako.session.playerId,
    {
      type: "power.p10.interrupt",
      actionId,
    },
  );
}

test("P10 cancels the declared action, returns to hand, and exposes only Living Room moves", () => {
  const context = createP10Room();
  const hostId = context.host.session.playerId;
  const secondId = context.second.session.playerId;
  enterMainAction(context);
  const original = declareFirstMove(context, "original");
  assert.equal(original.snapshot.game?.phase, "P06_INTERRUPT_WINDOW");

  useP10(context);
  const snapshot = context.rooms.getSnapshot("PTEN24", hostId);
  const expectedMoves = movesTowardRoom(
    context.getBoard(),
    context.getBoard().positions[hostId] ?? "",
    "living-room",
  );
  assert.equal(snapshot.game?.phase, "VISITOR_MAIN_ACTION");
  assert.equal(snapshot.visitorAction, null);
  assert.equal(snapshot.board?.mainActionUsed, false);
  assert.deepEqual(snapshot.board?.availableMoves, expectedMoves);
  assert.deepEqual(snapshot.p10State?.status, "active");
  assert.equal(snapshot.p10State?.usedThisGame, true);
  assert.deepEqual(snapshot.interruptChain, [
    {
      cardId: "P10",
      actionId: "p10-use-001",
      status: "resolved",
    },
  ]);
  assert.ok(context.getPowers().hand.includes("P10"));
  assert.deepEqual(context.getPowers().setPowers, {
    left: null,
    right: null,
  });
  assert.equal(
    snapshot.log.filter((entry) =>
      entry.includes("箱女使用了 The Phone Rings"),
    ).length,
    1,
  );

  const shadow = context
    .getBoard()
    .shadowSlots.find(
      (candidate) =>
        candidate.roomId === context.getBoard().positions[hostId] &&
        (context.getStory().slots[candidate.shadowId]?.length ?? 0) > 0,
    );
  assert.ok(shadow);
  assert.throws(
    () =>
      declare(
        context,
        { type: "peek", shadowId: shadow.shadowId },
        "forbidden-peek",
      ),
    ruleError("P10_MOVE_ONLY"),
  );

  const awayMove = context.getBoard().links
    .flatMap((link) => [
      link.fromRoomId,
      link.toRoomId,
    ])
    .find(
      (roomId) =>
        roomId === context.getBoard().positions[hostId] ||
        expectedMoves.includes(roomId),
    );
  assert.ok(awayMove);
  const nonTarget = snapshot.board?.rooms.find(
    (room) =>
      room.roomId !== expectedMoves[0] &&
      room.roomId !== context.getBoard().positions[hostId],
  );
  assert.ok(nonTarget);
  assert.throws(
    () =>
      declare(
        context,
        { type: "move", roomId: nonTarget.roomId },
        "wrong-room",
      ),
    (error: unknown) =>
      error instanceof RuleError &&
      (error.code === "P10_MOVE_NOT_TOWARD_LIVING_ROOM" ||
        error.code === "ROOM_NOT_ADJACENT"),
  );

  const duplicate = useP10(context, "p10-use-001");
  assert.equal(duplicate.duplicate, true);
  assert.equal(duplicate.snapshot.revision, snapshot.revision);
  assert.equal(
    context.rooms.getSnapshot("PTEN24", secondId).hakoOnnaState,
    null,
  );
  assert.equal(
    context.rooms.getSnapshot("PTEN24", secondId).p10State?.status,
    "active",
  );
});

test("a visitor still performs the noise step before P10 restricts the main action", () => {
  const context = createP10Room();
  enterMainAction(context);
  declareFirstMove(context, "continue");
  useP10(context);
  context.rooms.performAction(
    "PTEN24",
    context.host.session.playerId,
    {
      type: "turn.endVisitor",
      actionId: "p10-host-end",
    },
  );
  const next = context.rooms.getSnapshot(
    "PTEN24",
    context.second.session.playerId,
  );

  assert.equal(next.game?.phase, "VISITOR_NOISE_STEP");
  assert.equal(next.p10State?.status, "active");
  assert.ok(next.game?.allowedActions.includes("noise.flip"));
});

test("the first visitor to enter Living Room completes P10 immediately and only once", () => {
  const context = createP10Room();
  const hostId = context.host.session.playerId;
  const link = context
    .getBoard()
    .links.find(
      (candidate) =>
        candidate.fromRoomId === "living-room" ||
        candidate.toRoomId === "living-room",
    );
  assert.ok(link);
  context.getBoard().positions[hostId] =
    link.fromRoomId === "living-room"
      ? link.toRoomId
      : link.fromRoomId;

  enterMainAction(context);
  declare(
    context,
    { type: "move", roomId: "living-room" },
    "arrival",
  );
  useP10(context);
  const p10Moves = context.rooms.getSnapshot("PTEN24", hostId).board
    ?.availableMoves;
  assert.ok(p10Moves?.includes("living-room"));
  declare(
    context,
    { type: "move", roomId: "living-room" },
    "arrival-replanned",
  );
  context.rooms.performAction(
    "PTEN24",
    context.hako.session.playerId,
    {
      type: "power.p06.decline",
      actionId: "p10-arrival-no-interrupt",
    },
  );
  const resolved = context.rooms.performAction(
    "PTEN24",
    hostId,
    {
      type: "visitor.action.resolve",
      actionId: "p10-arrival-resolve",
    },
  ).snapshot;

  assert.equal(context.getBoard().positions[hostId], "living-room");
  assert.equal(resolved.p10State?.status, "complete");
  assert.equal(resolved.p10State?.usedThisGame, true);
  assert.equal(
    resolved.p10State?.completedByPlayerId,
    hostId,
  );
  assert.equal(
    resolved.log.filter((entry) =>
      entry.includes("The Phone Rings 效果结束"),
    ).length,
    1,
  );
  const duplicate = context.rooms.performAction(
    "PTEN24",
    hostId,
    {
      type: "visitor.action.resolve",
      actionId: "p10-arrival-resolve",
    },
  );
  assert.equal(duplicate.duplicate, true);
  assert.equal(
    duplicate.snapshot.log.filter((entry) =>
      entry.includes("The Phone Rings 效果结束"),
    ).length,
    1,
  );
});

test("Door Barrier can block the only P10 route and removal recalculates it", () => {
  const context = createP10Room();
  const hostId = context.host.session.playerId;
  context.getBoard().positions[hostId] = "2f-hall";
  const stair = context
    .getBoard()
    .links.find(
      (link) =>
        link.kind === "stairs" &&
        [link.fromRoomId, link.toRoomId].includes("1f-hall"),
    );
  assert.ok(stair);
  context.getPowers().doorBarrier = {
    ...stair,
    barrierId: "M01",
    placedOnTurn: 1,
    removeOnTurn: 2,
  };

  const shadow = context
    .getBoard()
    .shadowSlots.find(
      (candidate) =>
        candidate.roomId === "2f-hall" &&
        (context.getStory().slots[candidate.shadowId]?.length ?? 0) > 0,
    );
  assert.ok(shadow);
  enterMainAction(context);
  declare(
    context,
    { type: "peek", shadowId: shadow.shadowId },
    "barrier",
  );
  useP10(context);
  const blocked = context.rooms.getSnapshot("PTEN24", hostId);

  assert.deepEqual(blocked.board?.availableMoves, []);
  assert.deepEqual(blocked.game?.allowedActions, ["turn.endVisitor"]);
  context.getPowers().doorBarrier = null;
  const reopened = context.rooms.getSnapshot("PTEN24", hostId);
  assert.deepEqual(reopened.board?.availableMoves, ["1f-hall"]);
});

test("P10 and P07 chain in the same interrupt and preserve both card positions", () => {
  const context = createP10Room({ setCards: ["P10", "P07"] });
  const hostId = context.host.session.playerId;
  context.getStory().visitorItemCards[hostId] = ["V01"];
  enterMainAction(context);
  declareFirstMove(context, "p07-chain");
  const afterP10 = useP10(context).snapshot;

  assert.equal(afterP10.game?.phase, "P06_INTERRUPT_WINDOW");
  assert.ok(
    afterP10.game?.allowedActions.includes(
      "power.p07.stealVisitorItem",
    ),
  );
  const afterP07 = context.rooms.performAction(
    "PTEN24",
    context.hako.session.playerId,
    {
      type: "power.p07.stealVisitorItem",
      cardId: "V01",
      actionId: "p10-p07-chain",
    },
  ).snapshot;

  assert.equal(afterP07.game?.phase, "VISITOR_MAIN_ACTION");
  assert.deepEqual(
    afterP07.interruptChain.map((entry) => entry.cardId),
    ["P10", "P07"],
  );
  assert.equal(afterP07.p10State?.status, "active");
  assert.ok(context.getPowers().hand.includes("P10"));
  assert.ok(context.getPowers().hand.includes("P07"));
  assert.deepEqual(context.getPowers().setPowers, {
    left: null,
    right: null,
  });
  assert.equal(
    context.rooms.getSnapshot("PTEN24", context.second.session.playerId)
      .hakoStolenItem,
    null,
  );
});

test("P07 can be used before P10 in the same interrupt chain", () => {
  const context = createP10Room({ setCards: ["P07", "P10"] });
  const hostId = context.host.session.playerId;
  context.getStory().visitorItemCards[hostId] = ["V01"];
  enterMainAction(context);
  declareFirstMove(context, "reverse-chain");
  const afterP07 = context.rooms.performAction(
    "PTEN24",
    context.hako.session.playerId,
    {
      type: "power.p07.stealVisitorItem",
      cardId: "V01",
      actionId: "p10-first-p07",
    },
  ).snapshot;

  assert.equal(afterP07.game?.phase, "P06_INTERRUPT_WINDOW");
  assert.ok(
    afterP07.game?.allowedActions.includes("power.p10.interrupt"),
  );
  const afterP10 = useP10(context, "p10-second").snapshot;
  assert.equal(afterP10.game?.phase, "VISITOR_MAIN_ACTION");
  assert.deepEqual(
    afterP10.interruptChain.map((entry) => entry.cardId),
    ["P07", "P10"],
  );
  assert.equal(afterP10.p10State?.status, "active");
});

test("P10 and P06 chain, then retain the forced Peek action", () => {
  const context = createP10Room({ setCards: ["P10", "P06"] });
  const hostId = context.host.session.playerId;
  const hall = context
    .getBoard()
    .shadowSlots.find((slot) => slot.roomId === "1f-hall");
  assert.ok(hall);
  const emptyTileId = context.getStory().emptyTileIds.pop();
  assert.ok(emptyTileId);
  removeTile(context.getStory(), emptyTileId);
  context.getStory().slots[hall.shadowId] = [emptyTileId];
  enterMainAction(context);
  declareFirstMove(context, "p06-chain");
  const afterP10 = useP10(context).snapshot;
  assert.equal(afterP10.game?.phase, "P06_INTERRUPT_WINDOW");
  assert.ok(afterP10.game?.allowedActions.includes("power.p06.interrupt"));

  const afterP06 = context.rooms.performAction(
    "PTEN24",
    context.hako.session.playerId,
    {
      type: "power.p06.interrupt",
      actionId: "p10-p06-chain",
    },
  ).snapshot;
  assert.equal(afterP06.game?.phase, "FORCED_PEEK");
  assert.equal(afterP06.forcedPeek?.status, "pending");
  assert.equal(afterP06.p10State?.status, "active");
  assert.equal(
    context.rooms.getSnapshot("PTEN24", hostId).board?.shadows.find(
      (shadow) => shadow.shadowId === hall.shadowId,
    )?.selectable,
    true,
  );
  assert.deepEqual(
    afterP06.interruptChain.map((entry) => entry.cardId),
    ["P10", "P06"],
  );
  assert.equal(
    context.getBoard().positions[hostId],
    "1f-hall",
  );
  const forced = context.rooms.performAction(
    "PTEN24",
    hostId,
    {
      type: "power.p06.peek",
      shadowId: hall.shadowId,
      actionId: "p10-p06-forced-complete",
    },
  ).snapshot;
  assert.equal(forced.game?.phase, "FORCED_PEEK");
  assert.equal(forced.forcedPeek?.status, "resolved");
  assert.deepEqual(forced.game?.allowedActions, ["turn.endVisitor"]);
  assert.equal(forced.p10State?.status, "active");
});

test("P06 first and P10 second keep the forced Peek, then apply P10 to the next visitor", () => {
  const context = createP10Room({ setCards: ["P06", "P10"] });
  const hostId = context.host.session.playerId;
  const secondId = context.second.session.playerId;
  const hall = context
    .getBoard()
    .shadowSlots.find((slot) => slot.roomId === "1f-hall");
  assert.ok(hall);
  const emptyTileId = context.getStory().emptyTileIds.pop();
  assert.ok(emptyTileId);
  removeTile(context.getStory(), emptyTileId);
  context.getStory().slots[hall.shadowId] = [emptyTileId];
  enterMainAction(context, "p06-p10");
  declareFirstMove(context, "p06-p10");

  const afterP06 = context.rooms.performAction(
    "PTEN24",
    context.hako.session.playerId,
    {
      type: "power.p06.interrupt",
      actionId: "p10-after-p06",
    },
  ).snapshot;
  assert.equal(afterP06.game?.phase, "P06_INTERRUPT_WINDOW");
  assert.ok(afterP06.game?.allowedActions.includes("power.p10.interrupt"));

  const afterP10 = useP10(context, "p10-after-p06-use").snapshot;
  assert.equal(afterP10.game?.phase, "FORCED_PEEK");
  assert.equal(afterP10.p10State?.status, "active");
  assert.equal(
    context.rooms.getSnapshot("PTEN24", hostId).board?.shadows.find(
      (shadow) => shadow.shadowId === hall.shadowId,
    )?.selectable,
    true,
  );
  assert.deepEqual(
    afterP10.interruptChain.map((entry) => entry.cardId),
    ["P06", "P10"],
  );

  const forced = context.rooms.performAction(
    "PTEN24",
    hostId,
    {
      type: "power.p06.peek",
      shadowId: hall.shadowId,
      actionId: "p10-forced-after-p06",
    },
  ).snapshot;
  assert.equal(forced.game?.phase, "FORCED_PEEK");
  assert.equal(forced.forcedPeek?.status, "resolved");
  assert.deepEqual(forced.game?.allowedActions, ["turn.endVisitor"]);
  assert.equal(forced.p10State?.status, "active");
  assert.ok(context.getPowers().hand.includes("P06"));
  assert.ok(context.getPowers().hand.includes("P10"));
  assert.deepEqual(context.getPowers().setPowers, {
    left: null,
    right: null,
  });

  context.rooms.performAction("PTEN24", hostId, {
    type: "turn.endVisitor",
    actionId: "p10-p06-host-end",
  });
  const nextVisitor = context.rooms.getSnapshot("PTEN24", secondId);
  assert.equal(nextVisitor.game?.phase, "VISITOR_NOISE_STEP");
  context.rooms.performAction("PTEN24", secondId, {
    type: "noise.flip",
    cardPosition: 1,
    actionId: "p10-p06-next-noise",
  });
  const nextMain = context.rooms.getSnapshot("PTEN24", secondId);
  assert.equal(nextMain.game?.phase, "VISITOR_MAIN_ACTION");
  assert.deepEqual(
    nextMain.board?.availableMoves,
    movesTowardRoom(
      context.getBoard(),
      context.getBoard().positions[secondId] ?? "",
      "living-room",
    ),
  );
  const shadow = context
    .getBoard()
    .shadowSlots.find(
      (slot) =>
        slot.roomId === context.getBoard().positions[secondId] &&
        (context.getStory().slots[slot.shadowId]?.length ?? 0) > 0,
    );
  assert.ok(shadow);
  assert.throws(
    () =>
      context.rooms.performAction("PTEN24", secondId, {
        type: "visitor.action.declare",
        action: { type: "peek", shadowId: shadow.shadowId },
        actionId: "p10-p06-next-peek",
      }),
    ruleError("P10_MOVE_ONLY"),
  );
});

test("P10 and P08 chain without discarding the extra-noise requirement", () => {
  const context = createP10Room({ setCards: ["P10", "P08"] });
  const hostId = context.host.session.playerId;
  removeTile(context.getStory(), MARY);
  context.getStory().carried[hostId] = [
    ...(context.getStory().carried[hostId] ?? []),
    MARY,
  ];
  enterMainAction(context);
  declareFirstMove(context, "p08-chain");
  const afterP10 = useP10(context).snapshot;
  assert.ok(afterP10.game?.allowedActions.includes("power.p08.interrupt"));
  context.rooms.performAction(
    "PTEN24",
    context.hako.session.playerId,
    {
      type: "power.p08.interrupt",
      actionId: "p10-p08-chain",
    },
  );
  const afterP08 = context.rooms.getSnapshot("PTEN24", hostId);

  assert.equal(afterP08.game?.phase, "VISITOR_NOISE_STEP");
  assert.equal(afterP08.game?.noise.requiredSuccesses, 2);
  assert.equal(afterP08.game?.noise.completedSuccesses, 1);
  assert.equal(afterP08.p08Binding?.recipientPlayerId, hostId);
  assert.equal(afterP08.p10State?.status, "active");
  assert.deepEqual(
    afterP08.interruptChain.map((entry) => entry.cardId),
    ["P10", "P08"],
  );

  const secondNoise = context.rooms.performAction(
    "PTEN24",
    hostId,
    {
      type: "noise.flip",
      cardPosition: 1,
      actionId: "p10-p08-second-noise",
    },
  ).snapshot;
  assert.equal(secondNoise.game?.phase, "VISITOR_MAIN_ACTION");
  assert.equal(secondNoise.p08Binding?.completedNoiseSuccesses, 2);
  assert.equal(secondNoise.p10State?.status, "active");
});

test("P10 completes immediately when visitors are already in Living Room and restores normal actions", () => {
  const context = createP10Room();
  const hostId = context.host.session.playerId;
  const secondId = context.second.session.playerId;
  context.getBoard().positions[hostId] = "living-room";
  context.getBoard().positions[secondId] = "living-room";
  const livingRoomShadow = context
    .getBoard()
    .shadowSlots.find((slot) => slot.roomId === "living-room");
  assert.ok(livingRoomShadow);
  removeTile(context.getStory(), "ST-DIARY-02");
  context.getStory().slots[livingRoomShadow.shadowId] = ["ST-DIARY-02"];

  enterMainAction(context, "already-arrived");
  const targetRoomId = context.rooms.getSnapshot("PTEN24", hostId).board
    ?.availableMoves[0];
  assert.ok(targetRoomId);
  declare(context, { type: "move", roomId: targetRoomId }, "already-arrived");
  const completed = useP10(
    context,
    "p10-already-arrived",
  ).snapshot;

  assert.equal(completed.game?.phase, "VISITOR_MAIN_ACTION");
  assert.equal(completed.visitorAction, null);
  assert.equal(completed.board?.mainActionUsed, false);
  assert.equal(completed.p10State?.status, "complete");
  assert.equal(completed.p10State?.usedThisGame, true);
  assert.equal(completed.p10State?.completedAtActivation, true);
  assert.equal(completed.p10State?.completedByPlayerId, hostId);
  assert.ok(completed.p10State?.message.includes("激活时已有人到达"));
  assert.ok(
    completed.log.some((entry) =>
      entry.includes("The Phone Rings 激活时已有人到达"),
    ),
  );
  assert.ok(context.getPowers().hand.includes("P10"));
  assert.deepEqual(context.getPowers().setPowers, {
    left: null,
    right: null,
  });

  const normalPeek = declare(
    context,
    { type: "peek", shadowId: livingRoomShadow.shadowId },
    "already-arrived-normal-peek",
  ).snapshot;
  assert.equal(normalPeek.game?.phase, "P06_INTERRUPT_WINDOW");

  const duplicate = useP10(context, "p10-already-arrived");
  assert.equal(duplicate.duplicate, true);
  assert.equal(duplicate.snapshot.revision, normalPeek.revision);
  assert.equal(
    context.rooms.getSnapshot("PTEN24", secondId).p10State
      ?.completedByPlayerId,
    hostId,
  );
});

test("P10 completed at activation does not Move-lock a later visitor turn", () => {
  const context = createP10Room();
  const hostId = context.host.session.playerId;
  const secondId = context.second.session.playerId;
  context.getBoard().positions[hostId] = "living-room";
  enterMainAction(context, "later-turn");
  const originalTarget = context.rooms.getSnapshot("PTEN24", hostId).board
    ?.availableMoves[0];
  assert.ok(originalTarget);
  declare(context, { type: "move", roomId: originalTarget }, "later-turn");
  useP10(context, "p10-later-turn-use");
  context.rooms.performAction("PTEN24", hostId, {
    type: "turn.endVisitor",
    actionId: "p10-later-turn-host-end",
  });
  context.rooms.performAction("PTEN24", secondId, {
    type: "noise.flip",
    cardPosition: 1,
    actionId: "p10-later-turn-second-noise",
  });
  const second = context.rooms.getSnapshot("PTEN24", secondId);
  const secondRoomId = context.getBoard().positions[secondId];
  assert.ok(secondRoomId);
  assert.deepEqual(
    second.board?.availableMoves,
    availableMoves(context.getBoard(), secondId),
  );
  const shadow = context
    .getBoard()
    .shadowSlots.find(
      (slot) =>
        slot.roomId === secondRoomId &&
        (context.getStory().slots[slot.shadowId]?.length ?? 0) > 0,
    );
  assert.ok(shadow);
  const declared = context.rooms.performAction("PTEN24", secondId, {
    type: "visitor.action.declare",
    action: { type: "peek", shadowId: shadow.shadowId },
    actionId: "p10-later-turn-second-peek",
  }).snapshot;
  assert.equal(declared.game?.phase, "P06_INTERRUPT_WINDOW");
  assert.equal(declared.p10State?.status, "complete");
});

test("P10 rejects invalid users and timing without consuming the card", () => {
  const missing = createP10Room({ setCards: [] });
  enterMainAction(missing, "missing");
  declareFirstMove(missing, "missing");
  assert.throws(
    () => useP10(missing, "p10-missing"),
    ruleError("P10_NOT_AVAILABLE"),
  );
  assert.equal(missing.getPowers().p10State.usedThisGame, false);

  const foreign = createP10Room();
  enterMainAction(foreign, "foreign");
  declareFirstMove(foreign, "foreign");
  assert.throws(
    () =>
      foreign.rooms.performAction(
        "PTEN24",
        foreign.host.session.playerId,
        {
          type: "power.p10.interrupt",
          actionId: "p10-foreign",
        },
      ),
    ruleError("NOT_HAKO_ONNA"),
  );
  assert.equal(foreign.getPowers().p10State.usedThisGame, false);

});

test("P10 is unavailable before declaration or on a skipped turn without consuming the card", () => {
  const early = createP10Room();
  enterMainAction(early, "early");
  assert.throws(
    () => useP10(early, "p10-too-early"),
    ruleError("INVALID_PHASE"),
  );
  assert.equal(early.getPowers().p10State.usedThisGame, false);
  assert.equal(early.getPowers().setPowers.left, "P10");

  const skipped = createP10Room();
  skipped.rooms.performAction(
    "PTEN24",
    skipped.host.session.playerId,
    {
      type: "noise.pass",
      cardPosition: 0,
      actionId: "p10-skip-turn",
    },
  );
  assert.throws(
    () => useP10(skipped, "p10-on-skip"),
    ruleError("INVALID_PHASE"),
  );
  assert.equal(skipped.getPowers().p10State.usedThisGame, false);
});

test("P10 reconnect restores one-time state and public logs contain no internal route data", () => {
  const context = createP10Room();
  const hostId = context.host.session.playerId;
  enterMainAction(context, "reconnect");
  declareFirstMove(context, "reconnect");
  useP10(context);
  const resumed = context.rooms.reconnect(
    {
      roomCode: "PTEN24",
      playerId: hostId,
      reconnectToken: context.host.session.reconnectToken,
    },
    "p10-reconnected-socket",
  ).snapshot;

  assert.equal(resumed.p10State?.status, "active");
  assert.equal(resumed.p10State?.usedThisGame, true);
  assert.deepEqual(
    resumed.interruptChain.map((entry) => entry.cardId),
    ["P10"],
  );
  assert.equal(JSON.stringify(resumed.log).includes("distance"), false);
  assert.equal(JSON.stringify(resumed.log).includes("shadowId"), false);
  assert.throws(
    () =>
      context.rooms.performAction(
        "PTEN24",
        context.hako.session.playerId,
        {
          type: "power.p06.decline",
          actionId: "p10-use-001",
        },
      ),
    ruleError("ACTION_ID_CONFLICT"),
  );
});
