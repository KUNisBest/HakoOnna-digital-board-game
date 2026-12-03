import assert from "node:assert/strict";
import test from "node:test";

import type { GameActionPayload } from "@hako/shared";

import type { BoardState } from "../game/board.ts";
import { createPowerState, type PowerState } from "../game/powers.ts";
import {
  createStoryState,
  type StoryState,
} from "../game/story.ts";
import {
  RuleError,
  type ShuffleCards,
} from "../rules/noise.ts";
import { RoomManager } from "./room-manager.ts";

function ruleError(code: string) {
  return (error: unknown) =>
    error instanceof RuleError && error.code === code;
}

function createP06Room(options: {
  p06Set?: boolean;
  shuffleCards?: ShuffleCards;
  mutateStory?: (board: BoardState, story: StoryState) => void;
} = {}) {
  let boardState: BoardState | null = null;
  let storyState: StoryState | null = null;
  let powerState: PowerState | null = null;
  const rooms = new RoomManager({
    roomCodeFactory: () => "PXSIXT",
    shuffleCards: options.shuffleCards ?? ((values) => [...values]),
    shuffleRooms: (tileIds) => [...tileIds],
    shuffleStoryTiles: <T>(values: T[]) => [...values],
    shufflePowers: <T>(values: T[]) => [...values],
    selectHakoOnna: (playerIds) => playerIds[2] ?? playerIds[0] ?? "",
    autoCompleteHakoStartSetup: true,
    autoCompleteVisitorItemSetup: true,
    storyStateFactory: (board) => {
      const story = createStoryState(board, {
        shuffle: (values) => [...values],
      });
      options.mutateStory?.(board, story);
      boardState = board;
      storyState = story;
      return story;
    },
    powerStateFactory: () => {
      const powers = createPowerState({
        shuffle: (values) => [...values],
        initialHand: options.p06Set === false ? [] : ["P06"],
      });
      if (options.p06Set !== false) {
        powers.hand = [];
        powers.setPowers = { left: "P06", right: null };
      }
      powerState = powers;
      return powers;
    },
    now: () => 1_800_000_000_000,
  });
  const host = rooms.createRoom(
    { displayName: "访客甲", visitorItemPoolMode: "standard" },
    "socket-a",
  );
  const second = rooms.joinRoom(
    { roomCode: "PXSIXT", displayName: "访客乙" },
    "socket-b",
  );
  const hako = rooms.joinRoom(
    { roomCode: "PXSIXT", displayName: "箱女" },
    "socket-c",
  );
  rooms.startGame("PXSIXT", host.session.playerId);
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
  context: ReturnType<typeof createP06Room>,
) {
  return context.rooms.performAction(
    "PXSIXT",
    context.host.session.playerId,
    {
      type: "noise.flip",
      cardPosition: 0,
      actionId: "p06-main-noise",
    },
  ).snapshot;
}

function declare(
  context: ReturnType<typeof createP06Room>,
  action: Extract<
    GameActionPayload,
    { type: "visitor.action.declare" }
  >["action"],
  suffix = "declare",
) {
  return context.rooms.performAction(
    "PXSIXT",
    context.host.session.playerId,
    {
      type: "visitor.action.declare",
      action,
      actionId: `p06-${suffix}`,
    },
  );
}

function decline(
  context: ReturnType<typeof createP06Room>,
  suffix = "decline",
) {
  return context.rooms.performAction(
    "PXSIXT",
    context.hako.session.playerId,
    {
      type: "power.p06.decline",
      actionId: `p06-${suffix}`,
    },
  );
}

function interrupt(
  context: ReturnType<typeof createP06Room>,
  suffix = "interrupt",
) {
  return context.rooms.performAction(
    "PXSIXT",
    context.hako.session.playerId,
    {
      type: "power.p06.interrupt",
      actionId: `p06-${suffix}`,
    },
  );
}

test("visitor final actions require a public declaration and P06 is visitor-turn only", () => {
  const context = createP06Room();
  const main = enterMainAction(context);
  assert.equal(main.game?.phase, "VISITOR_MAIN_ACTION");
  assert.deepEqual(main.game?.allowedActions, [
    "visitor.action.declare",
  ]);

  assert.throws(
    () =>
      context.rooms.performAction(
        "PXSIXT",
        context.host.session.playerId,
        {
          type: "visitor.move",
          roomId: main.board?.availableMoves[0] ?? "living-room",
          actionId: "p06-direct-move",
        },
      ),
    ruleError("VISITOR_ACTION_DECLARATION_REQUIRED"),
  );
  assert.throws(
    () =>
      context.rooms.performAction(
        "PXSIXT",
        context.hako.session.playerId,
        {
          type: "power.p06.interrupt",
          actionId: "p06-before-declaration",
        },
      ),
    ruleError("INVALID_PHASE"),
  );
  assert.equal(
    context.getPowers().setPowers.left,
    "P06",
  );
});

test("Move is declared before resolution, can be declined, and reconnect restores the waiter", () => {
  const context = createP06Room();
  const main = enterMainAction(context);
  const originalRoom = context.getBoard().positions[
    context.host.session.playerId
  ];
  const destination = main.board?.availableMoves[0];
  assert.ok(destination);

  const declared = declare(context, {
    type: "move",
    roomId: destination,
  });
  assert.equal(declared.snapshot.game?.phase, "P06_INTERRUPT_WINDOW");
  assert.equal(
    context.getBoard().positions[context.host.session.playerId],
    originalRoom,
  );
  assert.equal(declared.snapshot.visitorAction?.kind, "move");
  assert.equal(declared.snapshot.visitorAction?.roomId, destination);
  assert.deepEqual(
    context.rooms.getSnapshot(
      "PXSIXT",
      context.hako.session.playerId,
    ).game?.allowedActions,
    ["power.p06.interrupt", "power.p06.decline"],
  );
  assert.deepEqual(
    context.rooms.getSnapshot(
      "PXSIXT",
      context.second.session.playerId,
    ).game?.allowedActions,
    [],
  );

  const resumed = context.rooms.reconnect(
    {
      roomCode: "PXSIXT",
      playerId: context.host.session.playerId,
      reconnectToken: context.host.session.reconnectToken,
    },
    "socket-a-p06-resume",
  );
  assert.equal(resumed.snapshot.game?.phase, "P06_INTERRUPT_WINDOW");
  assert.equal(resumed.snapshot.visitorAction?.roomId, destination);

  const declined = decline(context);
  assert.equal(
    declined.snapshot.game?.phase,
    "VISITOR_ACTION_DECLARED",
  );
  assert.deepEqual(
    context.rooms.getSnapshot(
      "PXSIXT",
      context.host.session.playerId,
    ).game?.allowedActions,
    ["visitor.action.resolve"],
  );
  assert.throws(
    () =>
      context.rooms.performAction(
        "PXSIXT",
        context.host.session.playerId,
        {
          type: "turn.endVisitor",
          actionId: "p06-skip-declared-action",
        },
      ),
    ruleError("DECLARED_ACTION_RESOLUTION_REQUIRED"),
  );
  const resolved = context.rooms.performAction(
    "PXSIXT",
    context.host.session.playerId,
    {
      type: "visitor.action.resolve",
      actionId: "p06-resolve-move",
    },
  );
  assert.equal(
    context.getBoard().positions[context.host.session.playerId],
    destination,
  );
  assert.equal(resolved.snapshot.board?.mainActionUsed, true);
  assert.equal(resolved.snapshot.visitorAction?.status, "resolved");
  assert.deepEqual(resolved.snapshot.game?.allowedActions, [
    "turn.endVisitor",
  ]);
  assert.throws(
    () =>
      context.rooms.performAction(
        "PXSIXT",
        context.host.session.playerId,
        {
          type: "visitor.action.resolve",
          actionId: "p06-resolve-again",
        },
      ),
    ruleError("VISITOR_ACTION_NOT_DECLARED"),
  );
});

test("P06 use returns to hand, cancels original Move, and exposes only a private forced Peek result", () => {
  const context = createP06Room({
    mutateStory: (board, story) => {
      const hall = board.shadowSlots.find(
        (slot) => slot.roomId === "1f-hall",
      );
      assert.ok(hall);
      story.slots[hall.shadowId] = ["ST-DIARY-01"];
    },
  });
  const main = enterMainAction(context);
  const destination = main.board?.availableMoves[0];
  assert.ok(destination);
  const originalRoom = context.getBoard().positions[
    context.host.session.playerId
  ];
  declare(context, { type: "move", roomId: destination }, "move-interrupt");

  const interrupted = interrupt(context);
  assert.equal(interrupted.snapshot.game?.phase, "FORCED_PEEK");
  assert.equal(
    context.getBoard().positions[context.host.session.playerId],
    originalRoom,
  );
  assert.deepEqual(context.getPowers().hand, ["P06"]);
  assert.deepEqual(context.getPowers().setPowers, {
    left: null,
    right: null,
  });
  assert.deepEqual(
    context.rooms.getSnapshot(
      "PXSIXT",
      context.host.session.playerId,
    ).game?.allowedActions,
    ["power.p06.peek"],
  );
  assert.throws(
    () =>
      context.rooms.performAction(
        "PXSIXT",
        context.host.session.playerId,
        {
          type: "turn.endVisitor",
          actionId: "p06-skip-forced-peek",
        },
      ),
    ruleError("P06_FORCED_PEEK_REQUIRED"),
  );

  const afterInvalid = structuredClone({
    board: context.getBoard(),
    story: context.getStory(),
    powers: context.getPowers(),
  });
  assert.throws(
    () =>
      context.rooms.performAction(
        "PXSIXT",
        context.host.session.playerId,
        {
          type: "power.p06.peek",
          shadowId: "study-shadow-1",
          actionId: "p06-invalid-shadow",
        },
      ),
    ruleError("P06_SHADOW_NOT_LEGAL"),
  );
  assert.deepEqual(
    {
      board: context.getBoard(),
      story: context.getStory(),
      powers: context.getPowers(),
    },
    afterInvalid,
  );

  const hall = context.getBoard().shadowSlots.find(
    (slot) => slot.roomId === "1f-hall",
  );
  assert.ok(hall);
  const peeked = context.rooms.performAction(
    "PXSIXT",
    context.host.session.playerId,
    {
      type: "power.p06.peek",
      shadowId: hall.shadowId,
      actionId: "p06-force-peek",
    },
  );
  assert.equal(peeked.snapshot.lastPeek?.tiles[0]?.id, "ST-DIARY-01");
  assert.equal(peeked.snapshot.board?.mainActionUsed, true);
  assert.deepEqual(peeked.snapshot.game?.allowedActions, [
    "peek.replacement.choose",
  ]);
  assert.equal(peeked.snapshot.pendingReplacement?.totalSteps, 1);
  const other = context.rooms.getSnapshot(
    "PXSIXT",
    context.second.session.playerId,
  );
  assert.equal(other.lastPeek, null);
  assert.equal(JSON.stringify(other).includes("ST-DIARY-01"), false);
  assert.equal(
    peeked.snapshot.log.some((entry) => entry.includes("Diary Page 1")),
    true,
  );
  const resolved = context.rooms.performAction(
    "PXSIXT",
    context.host.session.playerId,
    {
      type: "peek.replacement.choose",
      pendingReplacementId:
        peeked.snapshot.pendingReplacement?.pendingReplacementId ?? "",
      choice: { kind: "none" },
      actionId: "p06-force-peek-replacement",
    },
  );
  assert.equal(resolved.snapshot.pendingReplacement, null);
  assert.equal(resolved.snapshot.forcedPeek?.status, "resolved");
  assert.deepEqual(resolved.snapshot.game?.allowedActions, [
    "turn.endVisitor",
  ]);
});

test("P06 interrupt is idempotent and a reused actionId cannot change its target", () => {
  const context = createP06Room();
  const hall = context.getBoard().shadowSlots.find(
    (slot) => slot.roomId === "1f-hall",
  );
  assert.ok(hall);
  enterMainAction(context);
  declare(context, { type: "peek", shadowId: hall.shadowId }, "idem-declare");
  const action: GameActionPayload = {
    type: "power.p06.interrupt",
    actionId: "p06-idem-interrupt",
  };
  const first = context.rooms.performAction(
    "PXSIXT",
    context.hako.session.playerId,
    action,
  );
  const duplicate = context.rooms.performAction(
    "PXSIXT",
    context.hako.session.playerId,
    action,
  );
  assert.equal(duplicate.duplicate, true);
  assert.equal(duplicate.snapshot.revision, first.snapshot.revision);
  assert.deepEqual(context.getPowers().hand, ["P06"]);
  assert.throws(
    () =>
      context.rooms.performAction(
        "PXSIXT",
        context.hako.session.playerId,
        {
          type: "power.p06.peek",
          shadowId: hall.shadowId,
          actionId: "p06-idem-interrupt",
        },
      ),
    ruleError("ACTION_ID_CONFLICT"),
  );
});

test("forced Peek can reveal faceup portable tiles and keeps the take-or-leave choice private", () => {
  const context = createP06Room({
    mutateStory: (board, story) => {
      const hall = board.shadowSlots.find(
        (slot) => slot.roomId === "1f-hall",
      );
      assert.ok(hall);
      story.slots[hall.shadowId] = ["ST-ITEM-05"];
      story.faceUp[hall.shadowId] = true;
      story.tileFaceUp["ST-ITEM-05"] = true;
    },
  });
  const hall = context.getBoard().shadowSlots.find(
    (slot) => slot.roomId === "1f-hall",
  );
  assert.ok(hall);
  enterMainAction(context);
  declare(context, { type: "peek", shadowId: hall.shadowId }, "portable");
  interrupt(context, "portable-interrupt");
  const peeked = context.rooms.performAction(
    "PXSIXT",
    context.host.session.playerId,
    {
      type: "power.p06.peek",
      shadowId: hall.shadowId,
      actionId: "p06-portable-peek",
    },
  );
  assert.equal(peeked.snapshot.pendingPeek?.tiles[0]?.id, "ST-ITEM-05");
  assert.deepEqual(peeked.snapshot.game?.allowedActions, [
    "shadow.take",
    "shadow.leave",
  ]);
  const taken = context.rooms.performAction(
    "PXSIXT",
    context.host.session.playerId,
    {
      type: "shadow.take",
      actionId: "p06-portable-take",
    },
  );
  assert.deepEqual(
    taken.snapshot.yourTiles.map((tile) => tile.id),
    ["ST-ITEM-05"],
  );
  const other = context.rooms.getSnapshot(
    "PXSIXT",
    context.second.session.playerId,
  );
  assert.equal(JSON.stringify(other).includes("ST-ITEM-05"), false);
});

test("forced Peek into Hako Onna reuses death, Hakobito, and next-visitor flow", () => {
  const context = createP06Room({
    mutateStory: (board, story) => {
      const hall = board.shadowSlots.find(
        (slot) => slot.roomId === "1f-hall",
      );
      assert.ok(hall);
      for (const tileIds of Object.values(story.slots)) {
        const index = tileIds.indexOf("ST-HAKO-01");
        if (index >= 0) {
          tileIds.splice(index, 1);
        }
      }
      story.slots[hall.shadowId] = ["ST-HAKO-01"];
      story.hakoShadowId = hall.shadowId;
      board.hakoRoomId = "1f-hall";
    },
  });
  const hall = context.getBoard().shadowSlots.find(
    (slot) => slot.roomId === "1f-hall",
  );
  assert.ok(hall);
  assert.deepEqual(context.getStory().slots[hall.shadowId], [
    "ST-HAKO-01",
  ]);
  const main = enterMainAction(context);
  const destination = main.board?.availableMoves[0];
  assert.ok(destination);
  declare(context, { type: "move", roomId: destination }, "hazard-move");
  interrupt(context, "hazard-interrupt");
  assert.deepEqual(context.getStory().slots[hall.shadowId], [
    "ST-HAKO-01",
  ]);
  assert.equal(
    context.getBoard().positions[context.host.session.playerId],
    "1f-hall",
  );
  assert.equal(context.getStory().p06ForcedPeek?.roomId, "1f-hall");
  const peeked = context.rooms.performAction(
    "PXSIXT",
    context.host.session.playerId,
    {
      type: "power.p06.peek",
      shadowId: hall.shadowId,
      actionId: "p06-hazard-peek",
    },
  );
  assert.equal(peeked.snapshot.you.role, "hakobito");
  assert.equal(
    context.getStory().hakobitoByPlayer[
      context.host.session.playerId
    ]?.tileId,
    "ST-HAKOBITO-01",
  );
  assert.equal(peeked.snapshot.game?.phase, "VISITOR_NOISE_STEP");
  assert.equal(
    peeked.snapshot.game?.currentVisitorId,
    context.second.session.playerId,
  );
  assert.deepEqual(context.getPowers().hand, ["P06"]);
});

test("same-room dangerous item enters the interrupt chain and resolves against the Shadow", () => {
  const context = createP06Room({
    mutateStory: (board, story) => {
      const hall = board.shadowSlots.find(
        (slot) => slot.roomId === "1f-hall",
      );
      assert.ok(hall);
      for (const tileIds of Object.values(story.slots)) {
        const index = tileIds.indexOf("ST-HAKO-01");
        if (index >= 0) {
          tileIds.splice(index, 1);
        }
      }
      story.slots[hall.shadowId] = ["ST-HAKO-01"];
      story.hakoShadowId = hall.shadowId;
      board.hakoRoomId = "1f-hall";
      story.weaknessTileId = "ST-WEAKNESS-02";
    },
  });
  // The story factory runs before player ids exist; assign the item after start.
  const hostId = context.host.session.playerId;
  context.getStory().carried[hostId] = ["ST-ITEM-08"];
  const hall = context.getBoard().shadowSlots.find(
    (slot) => slot.roomId === "1f-hall",
  );
  assert.ok(hall);
  const main = enterMainAction(context);
  const declared = declare(context, {
    type: "useItem",
    itemId: "ST-ITEM-08",
    shadowId: hall.shadowId,
  }, "same-room-item");
  assert.equal(declared.snapshot.game?.phase, "P06_INTERRUPT_WINDOW");
  assert.deepEqual(
    context.rooms.getSnapshot(
      "PXSIXT",
      context.hako.session.playerId,
    ).game?.allowedActions,
    ["power.p06.interrupt", "power.p06.decline"],
  );
  decline(context, "same-room-item-decline");
  const resolved = context.rooms.performAction(
    "PXSIXT",
    hostId,
    {
      type: "visitor.action.resolve",
      actionId: "p06-same-room-item-resolve",
    },
  );
  assert.equal(resolved.snapshot.you.role, "hakobito");
  assert.equal(
    resolved.snapshot.lastDangerousItemUse?.outcome,
    "wrong-weakness",
  );
  assert.equal(resolved.snapshot.lastPublicEnemyReveal, null);
  assert.equal(resolved.snapshot.game?.winner, null);
  assert.deepEqual(context.getPowers().hand, []);
  assert.equal(context.getPowers().setPowers.left, "P06");
  assert.deepEqual(
    context.getStory().carried[hostId] ?? [],
    [],
  );
});

test("different-room item declaration leaves a P06 window and cancellation preserves the item", () => {
  const context = createP06Room({
    mutateStory: (board, story) => {
      const hall = board.shadowSlots.find(
        (slot) => slot.roomId === "1f-hall",
      );
      assert.ok(hall);
      story.slots[hall.shadowId] = ["ST-DIARY-03"];
    },
  });
  const hostId = context.host.session.playerId;
  context.getStory().carried[hostId] = ["ST-ITEM-09"];
  const hall = context.getBoard().shadowSlots.find(
    (slot) => slot.roomId === "1f-hall",
  );
  assert.ok(hall);
  enterMainAction(context);
  declare(context, {
    type: "useItem",
    itemId: "ST-ITEM-09",
    shadowId: hall.shadowId,
  }, "different-room-item");
  assert.ok(
    context.rooms.getSnapshot(
      "PXSIXT",
      context.hako.session.playerId,
    ).game?.allowedActions.includes("power.p06.interrupt"),
  );
  interrupt(context, "different-room-item-interrupt");
  assert.deepEqual(context.getStory().carried[hostId], ["ST-ITEM-09"]);
  assert.deepEqual(context.getStory().slots[hall.shadowId], [
    "ST-DIARY-03",
  ]);
  const peeked = context.rooms.performAction(
    "PXSIXT",
    hostId,
    {
      type: "power.p06.peek",
      shadowId: hall.shadowId,
      actionId: "p06-different-item-peek",
    },
  );
  assert.equal(peeked.snapshot.lastPeek?.outcome, "diary");
  assert.deepEqual(context.getStory().carried[hostId], ["ST-ITEM-09"]);
});

test("forced Safe Peek reuses Safe resolution and grants Key Ring only to the interrupted visitor", () => {
  const context = createP06Room({
    mutateStory: (board, story) => {
      const hall = board.shadowSlots.find(
        (slot) => slot.roomId === "1f-hall",
      );
      const safeSlot = board.shadowSlots.find(
        (slot) => slot.shadowId === story.safeShadowId,
      );
      assert.ok(hall);
      assert.ok(safeSlot);
      story.slots[safeSlot.shadowId] = [];
      story.slots[hall.shadowId] = ["ST-ITEM-03"];
      story.safeShadowId = hall.shadowId;
      story.safeCombination = [1, 2, 3];
    },
  });
  const hall = context.getBoard().shadowSlots.find(
    (slot) => slot.roomId === "1f-hall",
  );
  assert.ok(hall);
  enterMainAction(context);
  declare(context, { type: "peek", shadowId: hall.shadowId }, "safe");
  interrupt(context, "safe-interrupt");
  const peeked = context.rooms.performAction(
    "PXSIXT",
    context.host.session.playerId,
    {
      type: "power.p06.peek",
      shadowId: hall.shadowId,
      actionId: "p06-safe-peek",
    },
  );
  assert.equal(peeked.snapshot.safeAttempt?.shadowId, hall.shadowId);
  const opened = context.rooms.performAction(
    "PXSIXT",
    context.host.session.playerId,
    {
      type: "safe.attempt",
      shadowId: hall.shadowId,
      numbers: [3, 1, 2],
      actionId: "p06-safe-attempt",
    },
  );
  assert.deepEqual(
    opened.snapshot.yourItems.map((tile) => tile.id),
    ["ST-ITEM-04"],
  );
  assert.equal(
    context.rooms.getSnapshot(
      "PXSIXT",
      context.second.session.playerId,
    ).yourItems.length,
    0,
  );
});

test("without a set P06 the same public window closes with decline and cannot leak through visitor actions", () => {
  const context = createP06Room({ p06Set: false });
  const main = enterMainAction(context);
  const destination = main.board?.availableMoves[0];
  assert.ok(destination);
  const declared = declare(context, { type: "move", roomId: destination });
  assert.equal(declared.snapshot.game?.phase, "P06_INTERRUPT_WINDOW");
  assert.deepEqual(
    context.rooms.getSnapshot(
      "PXSIXT",
      context.hako.session.playerId,
    ).game?.allowedActions,
    ["power.p06.decline"],
  );
  assert.deepEqual(
    context.rooms.getSnapshot(
      "PXSIXT",
      context.second.session.playerId,
    ).game?.allowedActions,
    [],
  );
  assert.throws(
    () => interrupt(context),
    ruleError("P06_NOT_AVAILABLE"),
  );
  decline(context);
  const resolved = context.rooms.performAction(
    "PXSIXT",
    context.host.session.playerId,
    {
      type: "visitor.action.resolve",
      actionId: "p06-no-card-resolve",
    },
  );
  assert.equal(
    resolved.snapshot.board?.currentRoomId,
    destination,
  );
});

test("passing a noise card never opens a visitor action declaration or P06 window", () => {
  const context = createP06Room();
  const passed = context.rooms.performAction(
    "PXSIXT",
    context.host.session.playerId,
    {
      type: "noise.pass",
      cardPosition: 5,
      actionId: "p06-pass-no-window",
    },
  );
  assert.equal(passed.snapshot.game?.phase, "VISITOR_NOISE_STEP");
  assert.equal(passed.snapshot.visitorAction, null);
  assert.throws(
    () =>
      context.rooms.performAction(
        "PXSIXT",
        context.hako.session.playerId,
        {
          type: "power.p06.interrupt",
          actionId: "p06-after-pass",
        },
      ),
    ruleError("INVALID_PHASE"),
  );
});

test("Made Noise never opens the P06 action declaration window", () => {
  const context = createP06Room({
    shuffleCards: () => [5, 4, 2, 0, 1, 3],
  });
  const visitorIds = [
    context.host.session.playerId,
    context.second.session.playerId,
  ];
  for (const [index, position] of [0, 1].entries()) {
    const playerId = visitorIds[index] ?? "";
    context.rooms.performAction("PXSIXT", playerId, {
      type: "noise.flip",
      cardPosition: position,
      actionId: `p06-made-noise-old-${index}`,
    });
    context.rooms.performAction("PXSIXT", playerId, {
      type: "turn.endVisitor",
      actionId: `p06-made-noise-end-${index}`,
    });
  }
  const madeNoise = context.rooms.performAction(
    "PXSIXT",
    context.host.session.playerId,
    {
      type: "noise.flip",
      cardPosition: 2,
      actionId: "p06-made-noise-final",
    },
  );
  assert.equal(
    madeNoise.snapshot.game?.phase,
    "HAKO_TURN",
  );
  assert.equal(madeNoise.snapshot.visitorAction, null);
  assert.throws(
    () =>
      context.rooms.performAction(
        "PXSIXT",
        context.hako.session.playerId,
        {
          type: "power.p06.interrupt",
          actionId: "p06-during-made-noise",
        },
      ),
    ruleError("INVALID_PHASE"),
  );
});

test("ordinary visitor snapshots do not reveal whether P06 is set", () => {
  const withP06 = createP06Room();
  const withoutP06 = createP06Room({ p06Set: false });
  const setMain = enterMainAction(withP06);
  const emptyMain = enterMainAction(withoutP06);
  const setDestination = setMain.board?.availableMoves[0];
  const emptyDestination = emptyMain.board?.availableMoves[0];
  assert.ok(setDestination);
  assert.ok(emptyDestination);
  declare(withP06, { type: "move", roomId: setDestination });
  declare(withoutP06, { type: "move", roomId: emptyDestination });

  const setView = withP06.rooms.getSnapshot(
    "PXSIXT",
    withP06.second.session.playerId,
  );
  const emptyView = withoutP06.rooms.getSnapshot(
    "PXSIXT",
    withoutP06.second.session.playerId,
  );
  assert.equal(setView.game?.phase, emptyView.game?.phase);
  assert.equal(setView.game?.actorId, setView.game?.hakoOnnaId);
  assert.equal(emptyView.game?.actorId, emptyView.game?.hakoOnnaId);
  assert.deepEqual(
    setView.game?.allowedActions,
    emptyView.game?.allowedActions,
  );
  assert.deepEqual(
    {
      ...setView.visitorAction,
      playerId: null,
    },
    {
      ...emptyView.visitorAction,
      playerId: null,
    },
  );
  assert.equal(setView.hakoOnnaState, null);
  assert.equal(emptyView.hakoOnnaState, null);
  assert.equal(JSON.stringify(setView).includes('"P06"'), false);
  assert.equal(JSON.stringify(emptyView).includes('"P06"'), false);
});

test("P06 forced Peek reuses simultaneous Diary and Portable settlement", () => {
  let forcedShadowId = "";
  const context = createP06Room({
    mutateStory: (board, story) => {
      forcedShadowId =
        board.shadowSlots.find((slot) => slot.roomId === "1f-hall")
          ?.shadowId ?? "";
      assert.ok(forcedShadowId);
      story.slots[forcedShadowId] = [
        "ST-DIARY-10",
        "ST-ITEM-05",
        "ST-COMBINATION-02",
      ];
    },
  });
  enterMainAction(context);
  declare(context, {
    type: "peek",
    shadowId: forcedShadowId,
  });
  interrupt(context);
  const forced = context.rooms.performAction(
    "PXSIXT",
    context.host.session.playerId,
    {
      type: "power.p06.peek",
      shadowId: forcedShadowId,
      actionId: "p06-multi-forced-peek",
    },
  ).snapshot;

  assert.deepEqual(context.getStory().diaryTiles, ["ST-DIARY-10"]);
  assert.deepEqual(forced.pendingPeek?.portableTileIds, [
    "ST-ITEM-05",
    "ST-COMBINATION-02",
  ]);
  assert.equal(forced.lastPeek?.tiles.length, 3);
  assert.equal(forced.forcedPeek?.status, "pending");

  const resolved = context.rooms.performAction(
    "PXSIXT",
    context.host.session.playerId,
    {
      type: "shadow.take",
      actionId: "p06-multi-portable-take",
    },
  ).snapshot;
  assert.equal(resolved.pendingPeek, null);
  assert.equal(resolved.forcedPeek?.status, "pending");
  assert.equal(resolved.pendingReplacement?.totalSteps, 3);
});

