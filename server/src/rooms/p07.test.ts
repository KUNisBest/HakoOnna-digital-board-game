import assert from "node:assert/strict";
import test from "node:test";

import type { GameActionPayload } from "@hako/shared";

import type { BoardState } from "../game/board.ts";
import { createPowerState, type PowerState } from "../game/powers.ts";
import {
  assertUniqueStoryObjectState,
  createStoryState,
  discardVisitorItemCards,
  p07RandomStoryTileCandidates,
  visitorItemCardSnapshot,
  type StoryState,
} from "../game/story.ts";
import { RuleError, type ShuffleCards } from "../rules/noise.ts";
import { RoomManager } from "./room-manager.ts";

function ruleError(code: string) {
  return (error: unknown) =>
    error instanceof RuleError && error.code === code;
}

function createP07Room(options: {
  setP07?: boolean;
  alsoSetP06?: boolean;
  selectRandomStoryTile?: (tileIds: readonly string[]) => string;
  shuffleCards?: ShuffleCards;
} = {}) {
  let boardState: BoardState | null = null;
  let storyState: StoryState | null = null;
  let powerState: PowerState | null = null;
  const rooms = new RoomManager({
    roomCodeFactory: () => "PSEVEN",
    shuffleCards:
      options.shuffleCards ?? ((values) => [...values]),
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
      boardState = board;
      storyState = story;
      return story;
    },
    powerStateFactory: () => {
      const cards = [
        ...(options.setP07 === false ? [] : ["P07"]),
        ...(options.alsoSetP06 ? ["P06"] : []),
      ];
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
    ...(options.selectRandomStoryTile
      ? { selectRandomStoryTile: options.selectRandomStoryTile }
      : {}),
    now: () => 1_800_000_000_000,
  });
  const host = rooms.createRoom(
    { displayName: "访客甲", visitorItemPoolMode: "standard" },
    "socket-a",
  );
  const second = rooms.joinRoom(
    { roomCode: "PSEVEN", displayName: "访客乙" },
    "socket-b",
  );
  const hako = rooms.joinRoom(
    { roomCode: "PSEVEN", displayName: "箱女" },
    "socket-c",
  );
  rooms.startGame("PSEVEN", host.session.playerId);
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

function enterMainAction(context: ReturnType<typeof createP07Room>) {
  return context.rooms.performAction(
    "PSEVEN",
    context.host.session.playerId,
    {
      type: "noise.flip",
      cardPosition: 0,
      actionId: "p07-main-noise",
    },
  ).snapshot;
}

function declareMove(
  context: ReturnType<typeof createP07Room>,
  suffix = "declare",
) {
  const main = context.rooms.getSnapshot(
    "PSEVEN",
    context.host.session.playerId,
  );
  const destination = main.board?.availableMoves[0];
  assert.ok(destination);
  return {
    destination,
    result: context.rooms.performAction(
      "PSEVEN",
      context.host.session.playerId,
      {
        type: "visitor.action.declare",
        action: { type: "move", roomId: destination },
        actionId: `p07-${suffix}`,
      },
    ),
  };
}

function detachTile(story: StoryState, tileId: string): void {
  for (const [shadowId, tileIds] of Object.entries(story.slots)) {
    story.slots[shadowId] = tileIds.filter(
      (candidate) => candidate !== tileId,
    );
  }
  story.locationTiles = story.locationTiles.filter(
    (entry) => entry.tileId !== tileId,
  );
}

test("P07 steals an owned Visitor Item card, cancels Move, and returns to hand", () => {
  const context = createP07Room();
  const hostId = context.host.session.playerId;
  context.getStory().visitorItemCards[hostId] = ["V01", "V02"];
  enterMainAction(context);
  const originalRoom = context.getBoard().positions[hostId];
  const declared = declareMove(context, "item-declare");
  const hakoView = context.rooms.getSnapshot(
    "PSEVEN",
    context.hako.session.playerId,
  );
  assert.deepEqual(
    hakoView.interruptVisitorItems.map((card) => card.id),
    ["V01", "V02"],
  );
  assert.ok(
    hakoView.game?.allowedActions.includes(
      "power.p07.stealVisitorItem",
    ),
  );

  const action: GameActionPayload = {
    type: "power.p07.stealVisitorItem",
    cardId: "V01",
    actionId: "p07-steal-owned-card",
  };
  const resolved = context.rooms.performAction(
    "PSEVEN",
    context.hako.session.playerId,
    action,
  );
  assert.equal(resolved.snapshot.game?.phase, "VISITOR_MAIN_ACTION");
  assert.equal(
    resolved.snapshot.game?.currentVisitorId,
    hostId,
  );
  assert.equal(context.getBoard().positions[hostId], originalRoom);
  assert.equal(
    context.getBoard().positions[hostId],
    originalRoom,
  );
  assert.notEqual(
    context.getBoard().positions[hostId],
    declared.destination,
  );
  assert.equal(resolved.snapshot.visitorAction, null);
  assert.equal(resolved.snapshot.board?.mainActionUsed, false);
  assert.deepEqual(context.getPowers().hand, ["P07"]);
  assert.deepEqual(context.getPowers().setPowers, {
    left: null,
    right: null,
  });
  assert.deepEqual(
    resolved.snapshot.hakoStolenItem,
    {
      kind: "visitor-item",
      card: {
        id: "V01",
        officialNumber: "1",
        officialName: "Smartphone",
        officialText:
          "You may look at either one of the set Hako Onna powers, or any one power in her hand.",
        group: "basic",
        verification: "confirmed",
      },
      faceUp: false,
    },
  );
  assert.deepEqual(
    context.rooms.getSnapshot("PSEVEN", hostId).yourVisitorItemCards.map(
      (card) => card.id,
    ),
    ["V02"],
  );
  assert.deepEqual(
    context.getStory().visitorItemCards[hostId],
    ["V02"],
  );

  const duplicate = context.rooms.performAction(
    "PSEVEN",
    context.hako.session.playerId,
    action,
  );
  assert.equal(duplicate.duplicate, true);
  assert.equal(duplicate.snapshot.revision, resolved.snapshot.revision);
  assert.throws(
    () =>
      context.rooms.performAction(
        "PSEVEN",
        context.hako.session.playerId,
        {
          ...action,
          cardId: "V02",
        },
      ),
    ruleError("ACTION_ID_CONFLICT"),
  );

  const redeclared = declareMove(context, "after-use-redeclare");
  const afterUseView = context.rooms.getSnapshot(
    "PSEVEN",
    context.hako.session.playerId,
  );
  assert.equal(redeclared.result.duplicate, false);
  assert.equal(
    redeclared.result.snapshot.game?.phase,
    "VISITOR_ACTION_DECLARED",
  );
  assert.equal(
    afterUseView.game?.allowedActions.some((type) =>
      type.startsWith("power.p07."),
    ),
    false,
  );
  assert.throws(
    () =>
      context.rooms.performAction(
        "PSEVEN",
        context.hako.session.playerId,
        {
          type: "power.p07.stealVisitorItem",
          cardId: "V02",
          actionId: "p07-without-reset",
        },
      ),
    ruleError("INVALID_PHASE"),
  );
});

test("P07 random Story tile is server-selected and returns the previous Stolen Item", () => {
  const context = createP07Room({
    selectRandomStoryTile: (tileIds) => {
      assert.deepEqual(tileIds, ["ST-ITEM-04", "ST-WEAKNESS-01"]);
      return "ST-ITEM-04";
    },
  });
  const hostId = context.host.session.playerId;
  const story = context.getStory();
  detachTile(story, "ST-ITEM-07");
  detachTile(story, "ST-ITEM-04");
  detachTile(story, "ST-WEAKNESS-01");
  story.hakoStolenItem = {
    kind: "story-tile",
    tileId: "ST-ITEM-07",
    faceUp: false,
  };
  story.carried[hostId] = ["ST-ITEM-04", "ST-WEAKNESS-01"];
  enterMainAction(context);
  declareMove(context, "random-declare");

  const resolved = context.rooms.performAction(
    "PSEVEN",
    context.hako.session.playerId,
    {
      type: "power.p07.stealRandomTile",
      actionId: "p07-steal-random-tile",
    },
  );
  assert.deepEqual(story.carried[hostId], [
    "ST-WEAKNESS-01",
    "ST-ITEM-07",
  ]);
  assert.deepEqual(story.hakoStolenItem, {
    kind: "story-tile",
    tileId: "ST-ITEM-04",
    faceUp: false,
  });
  assert.equal(story.tileFaceUp["ST-ITEM-07"], false);
  assert.equal(resolved.snapshot.lastP07Interrupt?.returnedItem?.kind, "story-tile");
  assert.equal(
    resolved.snapshot.lastP07Interrupt?.returnedItem?.kind === "story-tile"
      ? resolved.snapshot.lastP07Interrupt.returnedItem.tile.id
      : null,
    "ST-ITEM-07",
  );
  assert.equal(resolved.snapshot.hakoStolenItem?.kind, "story-tile");
  assert.deepEqual(
    resolved.snapshot.yourVisitorItemCards,
    [],
  );
});

test("returned Visitor Item cards go to the interrupted Visitor for Visitor Item steals", () => {
  const context = createP07Room();
  const hostId = context.host.session.playerId;
  const story = context.getStory();
  story.visitorItemCards[hostId] = ["V02"];
  story.hakoStolenItem = {
    kind: "visitor-item",
    cardId: "V01",
    faceUp: false,
  };
  enterMainAction(context);
  declareMove(context, "return-card-declare");
  context.rooms.performAction(
    "PSEVEN",
    context.hako.session.playerId,
    {
      type: "power.p07.stealVisitorItem",
      cardId: "V02",
      actionId: "p07-return-card",
    },
  );

  assert.deepEqual(story.visitorItemCards[hostId], ["V01"]);
  assert.deepEqual(story.hakoStolenItem, {
    kind: "visitor-item",
    cardId: "V02",
    faceUp: false,
  });
});

test("failed P07 ownership or random choices are atomic and do not consume P07", () => {
  const context = createP07Room({
    selectRandomStoryTile: () => "ST-HAKO-01",
  });
  const hostId = context.host.session.playerId;
  const secondId = context.second.session.playerId;
  const story = context.getStory();
  story.visitorItemCards[hostId] = ["V01"];
  story.visitorItemCards[secondId] = ["V02"];
  enterMainAction(context);
  declareMove(context, "atomic-declare");
  const before = structuredClone({
    board: context.getBoard(),
    story,
    powers: context.getPowers(),
  });

  assert.throws(
    () =>
      context.rooms.performAction(
        "PSEVEN",
        context.hako.session.playerId,
        {
          type: "power.p07.stealVisitorItem",
          cardId: "V02",
          actionId: "p07-other-owner",
        },
      ),
    ruleError("P07_VISITOR_ITEM_NOT_OWNED"),
  );
  assert.deepEqual(
    {
      board: context.getBoard(),
      story,
      powers: context.getPowers(),
    },
    before,
  );
  assert.throws(
    () =>
      context.rooms.performAction(
        "PSEVEN",
        context.hako.session.playerId,
        {
          type: "power.p07.stealRandomTile",
          actionId: "p07-no-random-target",
        },
      ),
    ruleError("P07_NO_RANDOM_TILE"),
  );
  assert.deepEqual(context.getPowers().setPowers, {
    left: "P07",
    right: null,
  });
  assert.equal(context.getStory().hakoStolenItem, null);

  const valid = context.rooms.performAction(
    "PSEVEN",
    context.hako.session.playerId,
    {
      type: "power.p07.stealVisitorItem",
      cardId: "V01",
      actionId: "p07-after-failure",
    },
  );
  const victim = context.rooms.getSnapshot("PSEVEN", hostId);
  assert.equal(valid.snapshot.game?.phase, "VISITOR_MAIN_ACTION");
  assert.ok(
    victim.game?.allowedActions.includes("visitor.action.declare"),
  );
});

test("P07 cannot be used without a set card, by a visitor, or outside a declared action window", () => {
  const noCard = createP07Room({ setP07: false });
  noCard.getStory().visitorItemCards[
    noCard.host.session.playerId
  ] = ["V01"];
  enterMainAction(noCard);
  declareMove(noCard, "no-card-declare");
  const noCardHako = noCard.rooms.getSnapshot(
    "PSEVEN",
    noCard.hako.session.playerId,
  );
  assert.equal(
    noCardHako.game?.allowedActions.some((action) =>
      action.startsWith("power.p07."),
    ),
    false,
  );
  assert.equal(
    noCardHako.game?.phase,
    "VISITOR_ACTION_DECLARED",
  );
  assert.throws(
    () =>
      noCard.rooms.performAction(
        "PSEVEN",
        noCard.hako.session.playerId,
        {
          type: "power.p07.stealVisitorItem",
          cardId: "V01",
          actionId: "p07-not-set",
        },
      ),
    ruleError("INVALID_PHASE"),
  );

  const context = createP07Room();
  context.getStory().visitorItemCards[
    context.host.session.playerId
  ] = ["V01"];
  assert.throws(
    () =>
      context.rooms.performAction(
        "PSEVEN",
        context.hako.session.playerId,
        {
          type: "power.p07.stealVisitorItem",
          cardId: "V01",
          actionId: "p07-before-declare",
        },
      ),
    ruleError("INVALID_PHASE"),
  );
  enterMainAction(context);
  declareMove(context, "wrong-user-declare");
  assert.throws(
    () =>
      context.rooms.performAction(
        "PSEVEN",
        context.host.session.playerId,
        {
          type: "power.p07.stealVisitorItem",
          cardId: "V01",
          actionId: "p07-visitor-use",
        },
      ),
    ruleError("NOT_HAKO_ONNA"),
  );
});

test("skipping and Made Noise never open a P07 interrupt window", () => {
  const skipped = createP07Room();
  skipped.getStory().visitorItemCards[
    skipped.host.session.playerId
  ] = ["V01"];
  skipped.rooms.performAction(
    "PSEVEN",
    skipped.host.session.playerId,
    {
      type: "noise.pass",
      cardPosition: 5,
      actionId: "p07-skip-turn",
    },
  );
  assert.throws(
    () =>
      skipped.rooms.performAction(
        "PSEVEN",
        skipped.hako.session.playerId,
        {
          type: "power.p07.stealVisitorItem",
          cardId: "V01",
          actionId: "p07-after-skip",
        },
      ),
    ruleError("INVALID_PHASE"),
  );

  const madeNoise = createP07Room({
    shuffleCards: () => [5, 4, 2, 0, 1, 3],
  });
  madeNoise.getStory().visitorItemCards[
    madeNoise.host.session.playerId
  ] = ["V01"];
  for (const [index, position] of [0, 1].entries()) {
    const visitorId =
      [madeNoise.host, madeNoise.second][index]!.session.playerId;
    madeNoise.rooms.performAction("PSEVEN", visitorId, {
      type: "noise.flip",
      cardPosition: position,
      actionId: `p07-made-noise-old-${index}`,
    });
    madeNoise.rooms.performAction("PSEVEN", visitorId, {
      type: "turn.endVisitor",
      actionId: `p07-made-noise-end-${index}`,
    });
  }
  const triggered = madeNoise.rooms.performAction(
    "PSEVEN",
    madeNoise.host.session.playerId,
    {
      type: "noise.flip",
      cardPosition: 2,
      actionId: "p07-made-noise-trigger",
    },
  );
  assert.equal(triggered.snapshot.game?.phase, "HAKO_TURN");
  assert.throws(
    () =>
      madeNoise.rooms.performAction(
        "PSEVEN",
        madeNoise.hako.session.playerId,
        {
          type: "power.p07.stealVisitorItem",
          cardId: "V01",
          actionId: "p07-during-made-noise",
        },
      ),
    ruleError("INVALID_PHASE"),
  );
});

test("P06 and P07 can both be used in the same interrupt chain", () => {
  const context = createP07Room({ alsoSetP06: true });
  const hostId = context.host.session.playerId;
  context.getStory().visitorItemCards[hostId] = ["V01"];
  const hall = context.getBoard().shadowSlots.find(
    (slot) => slot.roomId === "1f-hall",
  );
  assert.ok(hall);
  detachTile(context.getStory(), "ST-DIARY-01");
  context.getStory().slots[hall.shadowId] = ["ST-DIARY-01"];
  enterMainAction(context);
  declareMove(context, "both-declare");
  const hakoView = context.rooms.getSnapshot(
    "PSEVEN",
    context.hako.session.playerId,
  );
  assert.ok(
    hakoView.game?.allowedActions.includes("power.p06.interrupt"),
  );
  assert.ok(
    hakoView.game?.allowedActions.includes(
      "power.p07.stealVisitorItem",
    ),
  );
  const p07 = context.rooms.performAction(
    "PSEVEN",
    context.hako.session.playerId,
    {
      type: "power.p07.stealVisitorItem",
      cardId: "V01",
      actionId: "p07-both-result",
    },
  );
  assert.equal(p07.snapshot.game?.phase, "P06_INTERRUPT_WINDOW");
  assert.equal(context.getPowers().setPowers.right, "P06");
  assert.deepEqual(context.getPowers().hand, ["P07"]);
  const p06 = context.rooms.performAction(
    "PSEVEN",
    context.hako.session.playerId,
    {
      type: "power.p06.interrupt",
      actionId: "p06-same-window-after-p07",
    },
  );
  assert.equal(p06.snapshot.game?.phase, "FORCED_PEEK");
  assert.deepEqual(
    context.rooms.getSnapshot("PSEVEN", hostId).interruptChain.map(
      (entry) => entry.cardId,
    ),
    ["P07", "P06"],
  );
});

test("P06 first still permits P07 in the same interrupt chain", () => {
  const context = createP07Room({ alsoSetP06: true });
  const hostId = context.host.session.playerId;
  context.getStory().visitorItemCards[hostId] = ["V01"];
  const hall = context.getBoard().shadowSlots.find(
    (slot) => slot.roomId === "1f-hall",
  );
  assert.ok(hall);
  context.getStory().slots[hall.shadowId] = [];
  detachTile(context.getStory(), "ST-DIARY-01");
  context.getStory().slots[hall.shadowId] = ["ST-DIARY-01"];
  enterMainAction(context);
  declareMove(context, "p06-first-declare");
  context.rooms.performAction(
    "PSEVEN",
    context.hako.session.playerId,
    {
      type: "power.p06.interrupt",
      actionId: "p06-first-result",
    },
  );
  assert.equal(
    context.rooms.getSnapshot("PSEVEN", hostId).game?.phase,
    "P06_INTERRUPT_WINDOW",
  );
  context.rooms.performAction(
    "PSEVEN",
    context.hako.session.playerId,
    {
      type: "power.p07.stealVisitorItem",
      cardId: "V01",
      actionId: "p07-after-p06",
    },
  );
  assert.deepEqual(context.getStory().visitorItemCards[hostId], []);
  assert.equal(
    context.rooms.getSnapshot("PSEVEN", hostId).game?.phase,
    "FORCED_PEEK",
  );
});

test("P07 cancels item use without resolving the declared dangerous item", () => {
  const context = createP07Room();
  const hostId = context.host.session.playerId;
  const story = context.getStory();
  story.visitorItemCards[hostId] = ["V01"];
  story.carried[hostId] = ["ST-ITEM-08"];
  const hall = context.getBoard().shadowSlots.find(
    (slot) => slot.roomId === "1f-hall",
  );
  assert.ok(hall);
  detachTile(story, "ST-ITEM-08");
  detachTile(story, "ST-DIARY-02");
  story.slots[hall.shadowId] = ["ST-DIARY-02"];
  context.getBoard().hakoRoomId = "basement";
  enterMainAction(context);
  context.rooms.performAction(
    "PSEVEN",
    hostId,
    {
      type: "visitor.action.declare",
      action: {
        type: "useItem",
        itemId: "ST-ITEM-08",
        shadowId: hall.shadowId,
      },
      actionId: "p07-item-use-declare",
    },
  );
  context.rooms.performAction(
    "PSEVEN",
    context.hako.session.playerId,
    {
      type: "power.p07.stealVisitorItem",
      cardId: "V01",
      actionId: "p07-cancel-item-use",
    },
  );
  assert.deepEqual(story.carried[hostId], ["ST-ITEM-08"]);
  assert.deepEqual(story.slots[hall.shadowId], ["ST-DIARY-02"]);
  assert.equal(story.dangerousItemUseByPlayer[hostId], undefined);
});

test("P07 can cancel a same-room dangerous item and remains unavailable after resolution", () => {
  const sameRoom = createP07Room({
    selectRandomStoryTile: () => "ST-ITEM-08",
  });
  const sameRoomHost = sameRoom.host.session.playerId;
  const sameRoomStory = sameRoom.getStory();
  detachTile(sameRoomStory, "ST-ITEM-08");
  sameRoomStory.carried[sameRoomHost] = ["ST-ITEM-08"];
  const hall = sameRoom.getBoard().shadowSlots.find(
    (slot) => slot.roomId === "1f-hall",
  );
  assert.ok(hall);
  sameRoom.getBoard().hakoRoomId = "1f-hall";
  enterMainAction(sameRoom);
  sameRoom.rooms.performAction(
    "PSEVEN",
    sameRoomHost,
    {
      type: "visitor.action.declare",
      action: {
        type: "useItem",
        itemId: "ST-ITEM-08",
        shadowId: hall.shadowId,
      },
      actionId: "p07-same-room-declare",
    },
  );
  const sameRoomHako = sameRoom.rooms.getSnapshot(
    "PSEVEN",
    sameRoom.hako.session.playerId,
  );
  assert.equal(
    sameRoomHako.game?.allowedActions.includes(
      "power.p07.stealRandomTile",
    ),
    true,
  );
  const cancelled = sameRoom.rooms.performAction(
    "PSEVEN",
    sameRoom.hako.session.playerId,
    {
      type: "power.p07.stealRandomTile",
      actionId: "p07-same-room-cancel",
    },
  );
  assert.equal(cancelled.snapshot.game?.phase, "VISITOR_MAIN_ACTION");
  assert.deepEqual(sameRoomStory.carried[sameRoomHost], []);
  assert.equal(sameRoomStory.dangerousItemUseByPlayer[sameRoomHost], undefined);
  assert.equal(sameRoomStory.hakoStolenItem?.kind, "story-tile");
  assert.equal(
    sameRoomStory.hakoStolenItem?.kind === "story-tile"
      ? sameRoomStory.hakoStolenItem.tileId
      : null,
    "ST-ITEM-08",
  );

  const after = createP07Room();
  const hostId = after.host.session.playerId;
  enterMainAction(after);
  const declared = declareMove(after, "resolved-declare");
  after.rooms.performAction(
    "PSEVEN",
    after.hako.session.playerId,
    {
      type: "power.p06.decline",
      actionId: "p07-resolved-decline",
    },
  );
  after.rooms.performAction(
    "PSEVEN",
    hostId,
    {
      type: "visitor.action.resolve",
      actionId: "p07-resolved-move",
    },
  );
  assert.equal(
    after.getBoard().positions[hostId],
    declared.destination,
  );
  assert.throws(
    () =>
      after.rooms.performAction(
        "PSEVEN",
        after.hako.session.playerId,
        {
          type: "power.p07.stealRandomTile",
          actionId: "p07-after-resolution",
        },
      ),
    ruleError("INVALID_PHASE"),
  );
});

test("invalid injected P07 random selection is atomic and leaves the action unresolved", () => {
  const context = createP07Room({
    selectRandomStoryTile: () => "ST-HAKO-01",
  });
  const hostId = context.host.session.playerId;
  const story = context.getStory();
  detachTile(story, "ST-ITEM-04");
  story.carried[hostId] = ["ST-ITEM-04"];
  enterMainAction(context);
  declareMove(context, "invalid-random-declare");
  const before = structuredClone({
    board: context.getBoard(),
    story,
    powers: context.getPowers(),
  });
  assert.throws(
    () =>
      context.rooms.performAction(
        "PSEVEN",
        context.hako.session.playerId,
        {
          type: "power.p07.stealRandomTile",
          actionId: "p07-invalid-random",
        },
      ),
    ruleError("INVALID_P07_RANDOM_SELECTION"),
  );
  assert.deepEqual(
    {
      board: context.getBoard(),
      story,
      powers: context.getPowers(),
    },
    before,
  );
});

test("P07 random candidates exclude non-storable and non-portable objects", () => {
  const context = createP07Room();
  const hostId = context.host.session.playerId;
  const story = context.getStory();
  story.carried[hostId] = [
    "ST-HAKO-01",
    "ST-ITEM-01",
    "ST-ITEM-02",
    "ST-EMPTY-01",
    "ST-DIARY-01",
    "ST-WEAKNESS-01",
  ];
  assert.deepEqual(
    p07RandomStoryTileCandidates(story, hostId),
    ["ST-WEAKNESS-01"],
  );
});

test("P07 privacy and reconnect restore ownership without leaking STOLEN ITEMS", () => {
  const context = createP07Room();
  const hostId = context.host.session.playerId;
  context.getStory().visitorItemCards[hostId] = ["V01"];
  enterMainAction(context);
  declareMove(context, "privacy-declare");
  context.rooms.performAction(
    "PSEVEN",
    context.hako.session.playerId,
    {
      type: "power.p07.stealVisitorItem",
      cardId: "V01",
      actionId: "p07-privacy-result",
    },
  );
  const victim = context.rooms.reconnect(
    {
      roomCode: "PSEVEN",
      playerId: hostId,
      reconnectToken: context.host.session.reconnectToken,
    },
    "socket-a-p07-resume",
  ).snapshot;
  const hako = context.rooms.getSnapshot(
    "PSEVEN",
    context.hako.session.playerId,
  );
  const other = context.rooms.getSnapshot(
    "PSEVEN",
    context.second.session.playerId,
  );

  assert.equal(victim.lastP07Interrupt?.stolenItem?.kind, "visitor-item");
  assert.equal(hako.hakoStolenItem?.kind, "visitor-item");
  assert.equal(other.hakoStolenItem, null);
  assert.equal(other.lastP07Interrupt?.stolenItem, null);
  assert.deepEqual(other.interruptVisitorItems, []);
  assert.equal(
    other.visitorItemTable.some((entry) => entry.card.id === "V01"),
    false,
  );
  assert.equal(
    victim.visitorItemTable.some(
      (entry) =>
        entry.card.id === "V01" &&
        entry.location === "hako-stolen-items",
    ),
    true,
  );
  assert.equal(
    hako.visitorItemTable.some(
      (entry) =>
        entry.card.id === "V01" &&
        entry.location === "hako-stolen-items",
    ),
    true,
  );
  assert.equal(JSON.stringify(other).includes("Smartphone"), false);
  assert.deepEqual(
    other.interruptChain.map((entry) => entry.cardId),
    ["P07"],
  );
  assert.equal(
    other.log.some(
      (entry) =>
        entry.includes("V01") ||
        entry.includes("Smartphone") ||
        entry.includes("ST-ITEM"),
    ),
    false,
  );
});

test("object uniqueness rejects duplicate Story tiles and Visitor Item cards", () => {
  const context = createP07Room();
  const hostId = context.host.session.playerId;
  const story = context.getStory();
  story.carried[hostId] = ["ST-HAKO-01"];
  assert.throws(
    () => assertUniqueStoryObjectState(story),
    ruleError("DUPLICATE_STORY_TILE_STATE"),
  );
  delete story.carried[hostId];
  story.visitorItemCards[hostId] = ["V01"];
  story.hakoStolenItem = {
    kind: "visitor-item",
    cardId: "V01",
    faceUp: false,
  };
  assert.throws(
    () => assertUniqueStoryObjectState(story),
    ruleError("DUPLICATE_VISITOR_ITEM_CARD_STATE"),
  );
  assert.equal(discardVisitorItemCards(story, hostId).length, 1);
});

test("unknown Visitor Item card data remains pending", () => {
  for (const cardId of ["V04", "V05", "V06", "V09"]) {
    const card = visitorItemCardSnapshot(cardId);
    assert.equal(card.officialName, null);
    assert.equal(card.officialText, null);
    assert.equal(card.verification, "pending");
  }
});

test("death removal clears Visitor Item cards without touching STOLEN ITEMS", () => {
  const context = createP07Room();
  const hostId = context.host.session.playerId;
  const story = context.getStory();
  story.visitorItemCards[hostId] = ["V01"];
  story.hakoStolenItem = {
    kind: "visitor-item",
    cardId: "V02",
    faceUp: false,
  };
  assert.deepEqual(
    discardVisitorItemCards(story, hostId).map((card) => card.id),
    ["V01"],
  );
  assert.equal(story.visitorItemCards[hostId], undefined);
  assert.deepEqual(story.hakoStolenItem, {
    kind: "visitor-item",
    cardId: "V02",
    faceUp: false,
  });
});
