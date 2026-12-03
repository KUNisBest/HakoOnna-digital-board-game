import assert from "node:assert/strict";
import test from "node:test";

import type { BoardState } from "../game/board.ts";
import {
  assertUniquePowerState,
  createPowerState,
  type PowerState,
} from "../game/powers.ts";
import {
  assertUniqueStoryObjectState,
  createStoryState,
  STRANGE_CHARM_TILE_ID,
  type StoryState,
} from "../game/story.ts";
import { RuleError, type NoiseGameState } from "../rules/noise.ts";
import { RoomManager } from "./room-manager.ts";

const ROOM_CODE = "STRCHM";

function ruleError(code: string) {
  return (error: unknown) =>
    error instanceof RuleError && error.code === code;
}

function detachStoryTile(story: StoryState, tileId: string): void {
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
  detachStoryTile(state.story, "ST-HAKO-01");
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

function putPowerInSlot(
  powers: PowerState,
  slot: "left" | "right",
  cardId: string,
): void {
  powers.hand = powers.hand.filter((candidate) => candidate !== cardId);
  powers.drawPile = powers.drawPile.filter(
    (candidate) => candidate !== cardId,
  );
  powers.setPowers[slot] = cardId;
  assertUniquePowerState(powers);
}

function createStrangeCharmRoom(options: {
  setLeft?: string | null;
  setRight?: string | null;
  hakoRoomId?: string;
  mutate?: (
    board: BoardState,
    story: StoryState,
    powers: PowerState,
    game: NoiseGameState,
    playerIds: {
      host: string;
      second: string;
      third: string;
      hako: string;
    },
  ) => void;
} = {}) {
  let boardState: BoardState | null = null;
  let storyState: StoryState | null = null;
  let powerState: PowerState | null = null;
  let gameState: NoiseGameState | null = null;
  const rooms = new RoomManager({
    roomCodeFactory: () => ROOM_CODE,
    shuffleCards: (values) => [...values],
    shuffleRooms: (tileIds) => [...tileIds],
    shuffleStoryTiles: <T>(values: T[]) => [...values],
    shufflePowers: <T,>(values: T[]) => [...values],
    selectHakoOnna: (playerIds) => playerIds.at(-1) ?? "",
    selectRandomStoryTile: (tileIds) =>
      tileIds.includes(STRANGE_CHARM_TILE_ID)
        ? STRANGE_CHARM_TILE_ID
        : (tileIds[0] ?? ""),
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
    gameStateFixture: ({ game }) => {
      gameState = game;
    },
    now: () => 1_800_001_100_000,
  });
  const host = rooms.createRoom(
    { displayName: "护符访客", visitorItemPoolMode: "standard" },
    "str-a",
  );
  const second = rooms.joinRoom(
    { roomCode: ROOM_CODE, displayName: "旁观访客" },
    "str-b",
  );
  const third = rooms.joinRoom(
    { roomCode: ROOM_CODE, displayName: "第三访客" },
    "str-c",
  );
  const hako = rooms.joinRoom(
    { roomCode: ROOM_CODE, displayName: "箱女" },
    "str-d",
  );
  rooms.startGame(ROOM_CODE, host.session.playerId);
  const board = boardState as unknown as BoardState;
  const story = storyState as unknown as StoryState;
  const powers = powerState as unknown as PowerState;
  const game = gameState as unknown as NoiseGameState;
  delete story.visitorItemCards[host.session.playerId];
  delete story.visitorItemCards[second.session.playerId];
  delete story.visitorItemCards[third.session.playerId];
  detachStoryTile(story, STRANGE_CHARM_TILE_ID);
  story.carried[host.session.playerId] = [STRANGE_CHARM_TILE_ID];
  if (options.setLeft) {
    putPowerInSlot(powers, "left", options.setLeft);
  }
  if (options.setRight) {
    putPowerInSlot(powers, "right", options.setRight);
  }
  options.mutate?.(board, story, powers, game, {
    host: host.session.playerId,
    second: second.session.playerId,
    third: third.session.playerId,
    hako: hako.session.playerId,
  });
  moveHakoToRoom(
    { board, story },
    options.hakoRoomId ?? "basement",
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
    getGame: () => gameState!,
  };
}

type Context = ReturnType<typeof createStrangeCharmRoom>;

function enterMainAction(context: Context) {
  return context.rooms.performAction(
    ROOM_CODE,
    context.host.session.playerId,
    {
      type: "noise.flip",
      cardPosition: 0,
      actionId: "strange-noise-main",
    },
  ).snapshot;
}

function declareStrangeCharm(
  context: Context,
  slot: "left" | "right" = "left",
  actionId = "strange-declare",
  playerId = context.host.session.playerId,
) {
  return context.rooms.performAction(ROOM_CODE, playerId, {
    type: "visitor.action.declare",
    action: {
      type: "useStoryItem",
      itemId: "ST-ITEM-07",
      target: {
        kind: "set-power-slot",
        slot,
      },
    },
    actionId,
  });
}

test("Strange Charm removes the selected set Power and itself without returning either to hand", () => {
  const context = createStrangeCharmRoom({
    setLeft: "P03",
    setRight: "P09",
    mutate: (board, _story, powers) => {
      const link = board.links.find(
        (candidate) =>
          candidate.kind === "door" || candidate.kind === "internal",
      );
      assert.ok(link);
      powers.doorBarrier = {
        ...link,
        barrierId: "M01",
        placedOnTurn: 1,
        removeOnTurn: 2,
      };
    },
  });
  const hostId = context.host.session.playerId;
  const barrierBefore = structuredClone(context.getPowers().doorBarrier);
  enterMainAction(context);

  const resolved = declareStrangeCharm(context).snapshot;
  const story = context.getStory();
  const powers = context.getPowers();
  assert.equal(resolved.game?.phase, "VISITOR_MAIN_ACTION");
  assert.equal(resolved.board?.mainActionUsed, true);
  assert.equal(resolved.visitorAction?.status, "resolved");
  assert.equal(resolved.visitorAction?.setPowerSlot, "left");
  assert.equal(resolved.lastStoryItemUse?.outcome, "resolved");
  assert.equal(resolved.lastStoryItemUse?.removedPower, null);
  assert.equal(
    story.carried[hostId]?.includes(STRANGE_CHARM_TILE_ID) ?? false,
    false,
  );
  assert.deepEqual(story.outOfPlay, [
    {
      tileId: STRANGE_CHARM_TILE_ID,
      originalHolderPlayerId: hostId,
      actionId: "strange-declare",
      turnId: context.getGame().visitorTurnId,
      gameRound: context.getGame().round,
    },
  ]);
  assert.equal(powers.setPowers.left, null);
  assert.equal(powers.setPowers.right, "P09");
  assert.equal(powers.hand.includes("P03"), false);
  assert.equal(powers.drawPile.includes("P03"), false);
  assert.deepEqual(powers.doorBarrier, barrierBefore);
  assert.equal(powers.outOfPlay[0]?.cardId, "P03");
  assert.equal(powers.outOfPlay[0]?.originalSlot, "left");
  assertUniquePowerState(powers);
  assertUniqueStoryObjectState(story);

  const hakoView = context.rooms.getSnapshot(
    ROOM_CODE,
    context.hako.session.playerId,
  );
  assert.equal(
    hakoView.lastStoryItemUse?.removedPower?.id,
    "P03",
  );
  const otherView = context.rooms.getSnapshot(
    ROOM_CODE,
    context.second.session.playerId,
  );
  assert.equal(otherView.lastStoryItemUse?.removedPower, null);
  assert.equal(JSON.stringify(otherView).includes("P03"), false);
});

test("Strange Charm can remove the right slot and leaves the left Power untouched", () => {
  const context = createStrangeCharmRoom({
    setLeft: "P01",
    setRight: "P02",
  });
  enterMainAction(context);
  const result = declareStrangeCharm(context, "right").snapshot;

  assert.equal(result.lastStoryItemUse?.slot, "right");
  assert.equal(context.getPowers().setPowers.left, "P01");
  assert.equal(context.getPowers().setPowers.right, null);
  assert.equal(context.getPowers().outOfPlay[0]?.cardId, "P02");
  assert.equal(
    context.getStory().carried[
      context.host.session.playerId
    ]?.includes(STRANGE_CHARM_TILE_ID) ?? false,
    false,
  );
});

test("empty and missing Set Power targets fail atomically without spending the action or item", () => {
  const emptySlot = createStrangeCharmRoom({ setRight: "P02" });
  enterMainAction(emptySlot);
  const before = emptySlot.rooms.getSnapshot(
    ROOM_CODE,
    emptySlot.host.session.playerId,
  );
  assert.throws(
    () => declareStrangeCharm(emptySlot, "left"),
    ruleError("STRANGE_CHARM_SET_POWER_SLOT_EMPTY"),
  );
  const after = emptySlot.rooms.getSnapshot(
    ROOM_CODE,
    emptySlot.host.session.playerId,
  );
  assert.equal(after.revision, before.revision);
  assert.equal(after.board?.mainActionUsed, false);
  assert.equal(emptySlot.getPowers().setPowers.right, "P02");
  assert.equal(emptySlot.getStory().outOfPlay.length, 0);
  assert.equal(
    emptySlot.getStory().carried[
      emptySlot.host.session.playerId
    ]?.includes(STRANGE_CHARM_TILE_ID),
    true,
  );

  const noPowers = createStrangeCharmRoom();
  enterMainAction(noPowers);
  assert.throws(
    () => declareStrangeCharm(noPowers, "right"),
    ruleError("STRANGE_CHARM_SET_POWER_SLOT_EMPTY"),
  );
  assert.equal(noPowers.getStory().outOfPlay.length, 0);
  assert.equal(
    noPowers.rooms.getSnapshot(
      ROOM_CODE,
      noPowers.host.session.playerId,
    ).board?.mainActionUsed,
    false,
  );
});

test("Hako in the same room kills before Strange Charm resolves and leaves both Set Powers untouched", () => {
  const context = createStrangeCharmRoom({
    setLeft: "P06",
    setRight: "P07",
    hakoRoomId: "1f-hall",
  });
  const hostId = context.host.session.playerId;
  enterMainAction(context);
  const result = declareStrangeCharm(context, "left").snapshot;

  assert.equal(result.you.role, "hakobito");
  assert.equal(result.board?.mainActionUsed, false);
  assert.equal(result.lastStoryItemUse?.outcome, "same-room-death");
  assert.equal(result.lastStoryItemUse?.removedPower, null);
  assert.equal(context.getPowers().setPowers.left, "P06");
  assert.equal(context.getPowers().setPowers.right, "P07");
  assert.equal(context.getPowers().outOfPlay.length, 0);
  assert.equal(context.getStory().outOfPlay.length, 1);
  assert.equal(context.getStory().outOfPlay[0]?.tileId, STRANGE_CHARM_TILE_ID);
  assert.equal(
    result.lastPublicEnemyReveal?.sourceCardId,
    null,
  );
  assert.equal(
    result.lastPublicEnemyReveal?.sourceItemId,
    STRANGE_CHARM_TILE_ID,
  );
  assert.equal(
    result.lastPublicEnemyReveal?.tile.id,
    "ST-HAKO-01",
  );
  assert.equal(
    result.lastPublicEnemyReveal?.shadowId,
    context.getStory().hakoShadowId,
  );
  assert.equal(
    context.getStory().carried[hostId]?.includes(STRANGE_CHARM_TILE_ID) ??
      false,
    false,
  );
});

test("the final visitor dies to same-room Strange Charm before any Power removal and Hako Onna wins", () => {
  const context = createStrangeCharmRoom({
    setLeft: "P01",
    hakoRoomId: "1f-hall",
  });
  const hostId = context.host.session.playerId;
  context.getGame().visitorOrder = [hostId];
  context.getGame().currentVisitorIndex = 0;
  enterMainAction(context);
  const result = declareStrangeCharm(context).snapshot;

  assert.equal(result.game?.phase, "GAME_OVER");
  assert.equal(result.game?.winner, "hako-onna");
  assert.equal(result.lastStoryItemUse?.removedPower, null);
  assert.equal(context.getPowers().setPowers.left, "P01");
});

test("Strange Charm never opens P06/P07/P08/P10 interrupt windows", () => {
  for (const cardId of ["P06", "P07", "P08", "P10"] as const) {
    const context = createStrangeCharmRoom({
      setLeft: cardId,
    });
    enterMainAction(context);
    const result = declareStrangeCharm(context).snapshot;
    assert.equal(result.game?.phase, "VISITOR_MAIN_ACTION", cardId);
    assert.equal(result.visitorAction?.status, "resolved", cardId);
    assert.equal(result.interruptChain.length, 0, cardId);
    assert.equal(result.board?.mainActionUsed, true, cardId);
    assert.equal(context.getPowers().setPowers.left, null, cardId);
  }
});

test("P07 can still steal an unused Strange Charm from an earlier declared action", () => {
  const context = createStrangeCharmRoom({ setLeft: "P07" });
  const hostId = context.host.session.playerId;
  enterMainAction(context);
  context.rooms.performAction(ROOM_CODE, hostId, {
    type: "visitor.action.declare",
    action: {
      type: "move",
      roomId: context.getBoard().links.find(
        (link) => link.fromRoomId === "1f-hall",
      )?.toRoomId ?? "living-room",
    },
    actionId: "strange-before-p07-move",
  });
  context.rooms.performAction(
    ROOM_CODE,
    context.hako.session.playerId,
    {
      type: "power.p07.stealRandomTile",
      actionId: "strange-p07-steal",
    },
  );

  const story = context.getStory();
  assert.equal(
    story.carried[hostId]?.includes(STRANGE_CHARM_TILE_ID) ?? false,
    false,
  );
  assert.equal(story.hakoStolenItem?.kind, "story-tile");
  assert.equal(story.hakoStolenItem?.tileId, STRANGE_CHARM_TILE_ID);
  assert.equal(context.getPowers().setPowers.left, null);
  assert.equal(context.getPowers().hand.includes("P07"), true);
});

test("P10 Move-only blocks Strange Charm without consuming it", () => {
  const context = createStrangeCharmRoom({
    setLeft: "P05",
    hakoRoomId: "basement",
    mutate: (_board, _story, powers, game) => {
      powers.p10State = {
        ...powers.p10State,
        usedThisGame: true,
        status: "active",
        triggeredByPlayerId: "some-player",
        triggerTurnId: game.visitorTurnId,
      };
    },
  });
  enterMainAction(context);
  assert.throws(
    () => declareStrangeCharm(context),
    ruleError("P10_MOVE_ONLY"),
  );
  assert.equal(context.getPowers().setPowers.left, "P05");
  assert.equal(context.getStory().outOfPlay.length, 0);
  assert.equal(
    context.getStory().carried[
      context.host.session.playerId
    ]?.includes(STRANGE_CHARM_TILE_ID),
    true,
  );
});

test("Hako turns, skipped turns, non-owners, and non-current visitors cannot use Strange Charm", () => {
  const ownership = createStrangeCharmRoom({ setLeft: "P01" });
  enterMainAction(ownership);
  assert.throws(
    () =>
      declareStrangeCharm(
        ownership,
        "left",
        "strange-non-owner",
        ownership.second.session.playerId,
      ),
    ruleError("NOT_CURRENT_VISITOR"),
  );
  delete ownership.getStory().carried[
    ownership.host.session.playerId
  ];
  assert.throws(
    () => declareStrangeCharm(ownership, "left", "strange-not-owned"),
    ruleError("STRANGE_CHARM_NOT_OWNED"),
  );
  const hakoTurn = createStrangeCharmRoom({
    setLeft: "P01",
    mutate: (_board, _story, _powers, game) => {
      game.phase = "HAKO_TURN";
    },
  });
  assert.equal(
    hakoTurn.rooms.getSnapshot(
      ROOM_CODE,
      hakoTurn.host.session.playerId,
    ).game?.phase,
    "HAKO_TURN",
  );
  assert.throws(
    () => declareStrangeCharm(hakoTurn, "left", "strange-hako-turn"),
    ruleError("INVALID_PHASE"),
  );

  const skipped = createStrangeCharmRoom({ setLeft: "P01" });
  skipped.rooms.performAction(
    ROOM_CODE,
    skipped.host.session.playerId,
    {
      type: "noise.pass",
      cardPosition: 0,
      actionId: "strange-skip-turn",
    },
  );
  const nextVisitorId = skipped.rooms.getSnapshot(
    ROOM_CODE,
    skipped.host.session.playerId,
  ).game?.currentVisitorId;
  assert.ok(nextVisitorId);
  skipped.getStory().carried[nextVisitorId] = [STRANGE_CHARM_TILE_ID];
  assert.throws(
    () =>
      declareStrangeCharm(
        skipped,
        "left",
        "strange-after-skip",
        nextVisitorId,
      ),
    ruleError("INVALID_PHASE"),
  );
});

test("already-produced P03, P05, P08, P09, and P10 state is not rolled back by Strange Charm", () => {
  const context = createStrangeCharmRoom({
    setLeft: "P03",
    setRight: "P09",
    mutate: (board, story, powers, _game, playerIds) => {
      const link = board.links.find(
        (candidate) =>
          candidate.kind === "door" || candidate.kind === "internal",
      );
      assert.ok(link);
      powers.doorBarrier = {
        ...link,
        barrierId: "M01",
        placedOnTurn: 1,
        removeOnTurn: 2,
      };
      story.powerInterrupt = {
        kind: "P05_IMMEDIATELY_BEHIND_YOU",
        sourceEvent: "made-noise",
        status: "resolved",
        triggerPlayerId: "past-visitor",
        unlockedPowerCount: 5,
        victimPlayerIds: ["past-victim"],
        revealedEnemyTileIds: ["ST-HAKO-01"],
        resolvedByActionId: "past-p05",
        result: null,
      };
      story.p08Binding = {
        recipientPlayerId: playerIds.second,
        maryTileId: "ST-ITEM-05",
        cardLocation: "recipient",
        status: "active",
        faceUp: true,
        maryLinkStatus: "held",
        assignedVisitorTurnId: "past-turn",
        resolvedByActionId: "past-p08",
      };
      detachStoryTile(story, "ST-ITEM-05");
      story.carried[playerIds.second] = ["ST-ITEM-05"];
      story.hakoStolenItem = {
        kind: "visitor-item",
        cardId: "V01",
        faceUp: false,
      };
      powers.p10State = {
        ...powers.p10State,
        usedThisGame: true,
        status: "complete",
        completedByPlayerId: "past-arrival",
      };
    },
  });
  const before = {
    barrier: structuredClone(context.getPowers().doorBarrier),
    p05: structuredClone(context.getStory().powerInterrupt),
    p08: structuredClone(context.getStory().p08Binding),
    p10: structuredClone(context.getPowers().p10State),
    stolen: structuredClone(context.getStory().hakoStolenItem),
  };
  enterMainAction(context);
  declareStrangeCharm(context);
  assert.deepEqual(context.getPowers().doorBarrier, before.barrier);
  assert.deepEqual(context.getStory().powerInterrupt, before.p05);
  assert.deepEqual(context.getStory().p08Binding, before.p08);
  assert.deepEqual(context.getPowers().p10State, before.p10);
  assert.deepEqual(context.getStory().hakoStolenItem, before.stolen);
  assert.equal(context.getPowers().setPowers.right, "P09");
});

test("duplicate actionIds stay idempotent and different slot reuse returns ACTION_ID_CONFLICT", () => {
  const context = createStrangeCharmRoom({
    setLeft: "P01",
    setRight: "P02",
  });
  enterMainAction(context);
  declareStrangeCharm(context, "left", "strange-idempotent");
  const duplicate = declareStrangeCharm(
    context,
    "left",
    "strange-idempotent",
  );
  assert.equal(duplicate.duplicate, true);
  assert.equal(context.getStory().outOfPlay.length, 1);
  assert.equal(context.getPowers().outOfPlay.length, 1);
  assert.throws(
    () =>
      declareStrangeCharm(
        context,
        "right",
        "strange-idempotent",
      ),
    ruleError("ACTION_ID_CONFLICT"),
  );
});

test("reconnect restores out-of-play, the empty slot, carried state, and used main action", () => {
  const context = createStrangeCharmRoom({
    setLeft: "P03",
    setRight: "P04",
  });
  enterMainAction(context);
  declareStrangeCharm(context);
  const restored = context.rooms.reconnect(
    {
      roomCode: ROOM_CODE,
      playerId: context.host.session.playerId,
      reconnectToken: context.host.session.reconnectToken,
    },
    "str-a-reconnected",
  ).snapshot;

  assert.equal(restored.board?.mainActionUsed, true);
  assert.equal(restored.lastStoryItemUse?.outcome, "resolved");
  assert.equal(restored.lastStoryItemUse?.slot, "left");
  assert.equal(restored.lastStoryItemUse?.removedPower, null);
  assert.equal(
    restored.yourItems.some((tile) => tile.id === STRANGE_CHARM_TILE_ID),
    false,
  );
  assert.equal(context.getPowers().setPowers.left, null);
  assert.equal(context.getPowers().setPowers.right, "P04");
  assert.equal(context.getStory().outOfPlay.length, 1);
  assert.equal(
    JSON.stringify(restored).includes("P03"),
    false,
  );
});
