import assert from "node:assert/strict";
import test from "node:test";

import {
  gameActionPayloadSchema,
  type GameActionPayload,
  type VisitorItemUseRequest,
} from "@hako/shared";

import type { BoardState } from "../game/board.ts";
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

function createRoom(
  mutate?: (board: BoardState, story: StoryState, powers: PowerState) => void,
) {
  let boardState: BoardState | null = null;
  let storyState: StoryState | null = null;
  let powerState: PowerState | null = null;
  const rooms = new RoomManager({
    roomCodeFactory: () => "VTVK8K",
    shuffleCards: (values) => [...values],
    shuffleRooms: (tileIds) => [...tileIds],
    shuffleStoryTiles: <T>(values: T[]) => [...values],
    shufflePowers: <T>(values: T[]) => [...values],
    selectHakoOnna: (playerIds) => playerIds[3] ?? playerIds.at(-1) ?? "",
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
        initialHand: ["P05"],
        shuffle: (values) => [...values],
      });
      powers.drawPile = ["P03", "T01", "P01", "P02"];
      powerState = powers;
      return powers;
    },
    now: () => 1_800_001_000_000,
  });
  const host = rooms.createRoom(
    { displayName: "来信访客", visitorItemPoolMode: "standard" },
    "v07-a",
  );
  const second = rooms.joinRoom(
    { roomCode: "VTVK8K", displayName: "对讲访客" },
    "v07-b",
  );
  const third = rooms.joinRoom(
    { roomCode: "VTVK8K", displayName: "旁观访客" },
    "v07-c",
  );
  const hako = rooms.joinRoom(
    { roomCode: "VTVK8K", displayName: "箱女" },
    "v07-d",
  );
  rooms.startGame("VTVK8K", host.session.playerId);
  assert.ok(boardState);
  assert.ok(storyState);
  assert.ok(powerState);
  mutate?.(boardState, storyState, powerState);
  return {
    rooms,
    host,
    second,
    third,
    hako,
    getBoard: (): BoardState => boardState!,
    getStory: (): StoryState => storyState!,
    getPowers: (): PowerState => powerState!,
  };
}

type Context = ReturnType<typeof createRoom>;

function enterMainAction(context: Context) {
  return context.rooms.performAction(
    "VTVK8K",
    context.host.session.playerId,
    {
      type: "noise.flip",
      cardPosition: 0,
      actionId: "v07-v08-noise",
    },
  ).snapshot;
}

function declareV07(
  context: Context,
  relation: "success" | "interrupt" | "steal" = "success",
  request: VisitorItemUseRequest = { kind: "letter-from-black-dream" },
) {
  return context.rooms.performAction(
    "VTVK8K",
    context.host.session.playerId,
    {
      type: "visitor.action.declare",
      action: {
        type: "useVisitorItem",
        cardId: "V07",
        request,
      },
      actionId: `v07-declare-${relation}`,
    },
  );
}

function declineInterrupt(
  context: Context,
  actionId = "v07-no-interrupt",
) {
  const current = context.rooms.getSnapshot(
    "VTVK8K",
    context.hako.session.playerId,
  );
  if (current.game?.phase !== "P06_INTERRUPT_WINDOW") {
    return current;
  }
  return context.rooms.performAction(
    "VTVK8K",
    context.hako.session.playerId,
    {
      type: "power.p06.decline",
      actionId,
    },
  ).snapshot;
}

function resolveV07(context: Context, actionId = "v07-resolve") {
  return context.rooms.performAction(
    "VTVK8K",
    context.host.session.playerId,
    {
      type: "visitor.action.resolve",
      actionId,
    },
  );
}

function moveHakoToRoom(context: Context, roomId: string): void {
  const board = context.getBoard();
  const story = context.getStory();
  for (const tileIds of Object.values(story.slots)) {
    const index = tileIds.indexOf("ST-HAKO-01");
    if (index >= 0) {
      tileIds.splice(index, 1);
    }
  }
  const target = board.shadowSlots.find((slot) => slot.roomId === roomId);
  assert.ok(target);
  story.slots[target.shadowId] = [
    ...(story.slots[target.shadowId] ?? []),
    "ST-HAKO-01",
  ];
  story.hakoShadowId = target.shadowId;
  board.hakoRoomId = roomId;
}

function carry(story: StoryState, playerId: string, tileId: string): void {
  for (const tileIds of Object.values(story.slots)) {
    const index = tileIds.indexOf(tileId);
    if (index >= 0) {
      tileIds.splice(index, 1);
    }
  }
  story.carried[playerId] = [
    ...(story.carried[playerId] ?? []),
    tileId,
  ];
}

function expectRuleCode(fn: () => unknown, code: string): void {
  assert.throws(fn, (error: unknown) => {
    return error instanceof RuleError && error.code === code;
  });
}

test("V07 is an owned current-visitor main action and remains in the holder's area", () => {
  const context = createRoom();
  const hostId = context.host.session.playerId;
  const secondId = context.second.session.playerId;
  context.getStory().visitorItemCards[hostId] = ["V07"];
  enterMainAction(context);

  expectRuleCode(
    () =>
      context.rooms.performAction("VTVK8K", secondId, {
        type: "visitor.action.declare",
        action: {
          type: "useVisitorItem",
          cardId: "V07",
          request: { kind: "letter-from-black-dream" },
        },
        actionId: "v07-not-current",
      }),
    "NOT_CURRENT_VISITOR",
  );
  expectRuleCode(
    () =>
      context.rooms.performAction("VTVK8K", hostId, {
        type: "visitor.action.declare",
        action: {
          type: "useVisitorItem",
          cardId: "V07",
          request: {
            kind: "smartphone-set-power",
            slot: "left",
          },
        },
        actionId: "v07-invalid-target",
      }),
    "VISITOR_ITEM_REQUEST_MISMATCH",
  );

  const declared = declareV07(context);
  assert.equal(
    declared.snapshot.game?.phase,
    "VISITOR_ACTION_DECLARED",
  );
  assert.equal(declared.snapshot.board?.mainActionUsed, false);
  assert.equal(
    gameActionPayloadSchema.safeParse({
      type: "visitor.action.declare",
      action: {
        type: "useVisitorItem",
        cardId: "V07",
        request: { kind: "letter-from-black-dream" },
      },
      actionId: "schema-v07-learns",
    }).success,
    true,
  );

  declineInterrupt(context);
  const resolved = resolveV07(context);
  assert.equal(resolved.snapshot.board?.mainActionUsed, true);
  assert.equal(
    resolved.snapshot.lastVisitorItemUse?.timeOfDespairOutcome,
    "moved",
  );
  assert.deepEqual(context.getPowers().drawPile, ["P03", "P01", "P02", "T01"]);
  assert.deepEqual(context.getStory().visitorItemCards[hostId], ["V07"]);
  assert.equal(
    context.rooms.getSnapshot(
      "VTVK8K",
      context.hako.session.playerId,
    ).lastVisitorItemUse,
    null,
  );
  const publicJson = JSON.stringify(resolved.snapshot);
  assert.equal(publicJson.includes("\"T01\""), false);
  assert.equal(
    context.rooms.getSnapshot(
      "VTVK8K",
      context.hako.session.playerId,
    ).lastVisitorItemUse,
    null,
  );
});

test("V07 resolves already-at-bottom successfully and rejects a missing T01 without consuming the action", () => {
  const bottom = createRoom();
  const hostId = bottom.host.session.playerId;
  bottom.getStory().visitorItemCards[hostId] = ["V07"];
  bottom.getPowers().drawPile = ["P01", "P02", "T01"];
  enterMainAction(bottom);
  declareV07(bottom, "success");
  declineInterrupt(bottom);
  const resolved = resolveV07(bottom, "v07-resolve-bottom");
  assert.equal(
    resolved.snapshot.lastVisitorItemUse?.timeOfDespairOutcome,
    "already-at-bottom",
  );
  assert.deepEqual(bottom.getPowers().drawPile, ["P01", "P02", "T01"]);

  const absent = createRoom();
  absent.getStory().visitorItemCards[absent.host.session.playerId] = ["V07"];
  absent.getPowers().drawPile = ["P01", "P02"];
  enterMainAction(absent);
  expectRuleCode(
    () => declareV07(absent, "success"),
    "TIME_OF_DESPAIR_LOCATION_PENDING",
  );
  assert.deepEqual(absent.getPowers().drawPile, ["P01", "P02"]);
  assert.deepEqual(
    absent.getStory().visitorItemCards[absent.host.session.playerId],
    ["V07"],
  );
  const recovered = absent.rooms.getSnapshot(
    "VTVK8K",
    absent.host.session.playerId,
  );
  assert.equal(recovered.board?.mainActionUsed, false);
  assert.equal(recovered.game?.phase, "VISITOR_MAIN_ACTION");
  assert.equal(recovered.visitorAction, null);
});

test("P06 interrupts V07 before any Time of Despair movement", () => {
  const context = createRoom((_board, _story, powers) => {
    powers.setPowers.left = "P06";
  });
  const hostId = context.host.session.playerId;
  context.getStory().visitorItemCards[hostId] = ["V07"];
  enterMainAction(context);
  declareV07(context, "interrupt");
  const interrupted = context.rooms.performAction(
    "VTVK8K",
    context.hako.session.playerId,
    {
      type: "power.p06.interrupt",
      actionId: "v07-p06-interrupt",
    },
  ).snapshot;
  assert.equal(interrupted.game?.phase, "FORCED_PEEK");
  assert.deepEqual(context.getPowers().drawPile, ["P03", "T01", "P01", "P02"]);
  assert.equal(interrupted.board?.mainActionUsed, false);
});

test("P07 steals a declared V07 and the original effect never resolves", () => {
  const context = createRoom((_board, _story, powers) => {
    powers.setPowers.left = "P07";
  });
  const hostId = context.host.session.playerId;
  context.getStory().visitorItemCards[hostId] = ["V07"];
  enterMainAction(context);
  declareV07(context, "steal");
  const stolen = context.rooms.performAction(
    "VTVK8K",
    context.hako.session.playerId,
    {
      type: "power.p07.stealVisitorItem",
      cardId: "V07",
      actionId: "v07-p07-steal",
    },
  ).snapshot;
  assert.deepEqual(context.getPowers().drawPile, ["P03", "T01", "P01", "P02"]);
  assert.deepEqual(context.getStory().visitorItemCards[hostId], []);
  assert.equal(
    stolen.lastP07Interrupt?.stolenItem?.kind,
    "visitor-item",
  );
  assert.equal(
    stolen.lastVisitorItemUse,
    null,
  );
});

test("Hako in the V07 user's room kills before the card resolves", () => {
  const context = createRoom();
  const hostId = context.host.session.playerId;
  context.getStory().visitorItemCards[hostId] = ["V07"];
  enterMainAction(context);
  moveHakoToRoom(context, "1f-hall");
  const declared = declareV07(context, "steal");
  assert.equal(declared.snapshot.players.find((p) => p.playerId === hostId)?.role, "hakobito");
  assert.equal(declared.snapshot.game?.phase !== "GAME_OVER", true);
  assert.deepEqual(context.getPowers().drawPile, ["P03", "T01", "P01", "P02"]);
  assert.equal(context.getStory().visitorItemCards[hostId], undefined);
  assert.equal(
    declared.snapshot.lastPublicEnemyReveal?.sourceCardId,
    "V07",
  );
  assert.equal(
    declared.snapshot.lastPublicEnemyReveal?.tile.id,
    "ST-HAKO-01",
  );
});

test("V07 resolve is idempotent and reconnect restores its private result", () => {
  const context = createRoom();
  context.getStory().visitorItemCards[context.host.session.playerId] = ["V07"];
  enterMainAction(context);
  declareV07(context);
  declineInterrupt(context);
  resolveV07(context, "v07-idempotent");
  const duplicate = resolveV07(context, "v07-idempotent");
  assert.equal(duplicate.duplicate, true);
  assert.deepEqual(context.getPowers().drawPile, ["P03", "P01", "P02", "T01"]);
  const restored = context.rooms.reconnect(
    {
      roomCode: "VTVK8K",
      playerId: context.host.session.playerId,
      reconnectToken: context.host.session.reconnectToken,
    },
    "v07-reconnected",
  );
  assert.equal(
    restored.snapshot.lastVisitorItemUse?.timeOfDespairOutcome,
    "moved",
  );
});

test("Walkie Check In allows different-room V08 holders and does not spend the main action", () => {
  const context = createRoom((_board, _story, powers) => {
    powers.p10State.status = "active";
  });
  const hostId = context.host.session.playerId;
  const secondId = context.second.session.playerId;
  context.getStory().visitorItemCards[hostId] = ["V08"];
  context.getStory().visitorItemCards[secondId] = ["V08"];
  carry(context.getStory(), hostId, "ST-COMBINATION-01");
  carry(context.getStory(), secondId, "ST-WEAKNESS-02");
  context.getBoard().positions[secondId] = "2f-hall";
  enterMainAction(context);
  const offered = context.rooms.performAction("VTVK8K", hostId, {
    type: "visitor.freeAction.offerWalkieCheckIn",
    targetPlayerId: secondId,
    actionId: "walkie-offer-cross-room",
  }).snapshot;
  assert.equal(offered.visitorAction, null);
  assert.equal(offered.interruptChain.length, 0);
  assert.equal(offered.board?.mainActionUsed, false);
  assert.equal(offered.walkieCheckIn?.status, "pending");
  const targetView = context.rooms.getSnapshot("VTVK8K", secondId);
  assert.equal(targetView.walkieCheckIn?.canAccept, true);
  assert.equal(
    context.rooms.getSnapshot(
      "VTVK8K",
      context.third.session.playerId,
    ).walkieCheckIn,
    null,
  );
  assert.equal(
    context.rooms.getSnapshot(
      "VTVK8K",
      context.hako.session.playerId,
    ).walkieCheckIn,
    null,
  );
});

test("accepted Check In privately shows both legal item sets and messages", () => {
  const context = createRoom((_board, _story, powers) => {
    powers.p10State.status = "active";
  });
  const hostId = context.host.session.playerId;
  const secondId = context.second.session.playerId;
  context.getStory().visitorItemCards[hostId] = ["V08"];
  context.getStory().visitorItemCards[secondId] = ["V08"];
  carry(context.getStory(), hostId, "ST-ITEM-07");
  carry(context.getStory(), secondId, "ST-WEAKNESS-02");
  context.getBoard().positions[secondId] = "basement";
  enterMainAction(context);
  context.rooms.performAction("VTVK8K", hostId, {
    type: "visitor.freeAction.offerWalkieCheckIn",
    targetPlayerId: secondId,
    actionId: "walkie-offer-items",
  });
  const checkInId = context.getStory().walkieCheckIns.at(-1)?.checkInId;
  assert.ok(checkInId);
  const active = context.rooms.performAction("VTVK8K", secondId, {
    type: "visitor.freeAction.respondWalkieCheckIn",
    checkInId,
    accept: true,
    actionId: "walkie-accept-items",
  }).snapshot;
  assert.equal(active.walkieCheckIn?.status, "active");
  assert.equal(active.board?.mainActionUsed, false);
  const secondView = context.rooms.getSnapshot("VTVK8K", secondId);
  const allStoryItems = [
    ...(active.walkieCheckIn?.participants ?? []),
    ...(secondView.walkieCheckIn?.participants ?? []),
  ].flatMap((participant) => participant.storyItems.map((tile) => tile.id));
  assert.ok(allStoryItems.includes("ST-ITEM-07"));
  assert.ok(allStoryItems.includes("ST-WEAKNESS-02"));
  assert.equal(
    active.walkieCheckIn?.participants.every((participant) =>
      participant.visitorItemCards.some((card) => card.id === "V08"),
    ),
    true,
  );

  context.rooms.performAction("VTVK8K", secondId, {
    type: "visitor.freeAction.sendWalkieMessage",
    checkInId,
    text: "I have the rusty chain. <b>Do not panic</b>",
    actionId: "walkie-message-1",
  });
  const hostAfter = context.rooms.getSnapshot("VTVK8K", hostId);
  const secondAfter = context.rooms.getSnapshot("VTVK8K", secondId);
  assert.equal(
    hostAfter.walkieCheckIn?.messages.at(-1)?.text,
    "I have the rusty chain. <b>Do not panic</b>",
  );
  assert.equal(secondAfter.walkieCheckIn?.messages.length, 1);
  const third = context.rooms.getSnapshot("VTVK8K", context.third.session.playerId);
  const hako = context.rooms.getSnapshot("VTVK8K", context.hako.session.playerId);
  assert.equal(third.walkieCheckIn, null);
  assert.equal(hako.walkieCheckIn, null);
  assert.equal(JSON.stringify(hako.log).includes("rusty chain"), false);
  assert.equal(JSON.stringify(hako.log).includes("Do not panic"), false);
});

test("decline and cancel preserve both Walkie cards", () => {
  const context = createRoom();
  const hostId = context.host.session.playerId;
  const secondId = context.second.session.playerId;
  context.getStory().visitorItemCards[hostId] = ["V08"];
  context.getStory().visitorItemCards[secondId] = ["V08"];
  enterMainAction(context);
  context.rooms.performAction("VTVK8K", hostId, {
    type: "visitor.freeAction.offerWalkieCheckIn",
    targetPlayerId: secondId,
    actionId: "walkie-decline-offer",
  });
  const declinedId = context.getStory().walkieCheckIns.at(-1)?.checkInId;
  assert.ok(declinedId);
  context.rooms.performAction("VTVK8K", secondId, {
    type: "visitor.freeAction.respondWalkieCheckIn",
    checkInId: declinedId,
    accept: false,
    actionId: "walkie-decline",
  });
  assert.deepEqual(context.getStory().visitorItemCards[hostId], ["V08"]);
  assert.deepEqual(context.getStory().visitorItemCards[secondId], ["V08"]);
  context.rooms.performAction("VTVK8K", hostId, {
    type: "visitor.freeAction.offerWalkieCheckIn",
    targetPlayerId: secondId,
    actionId: "walkie-cancel-offer",
  });
  const cancelId = context.getStory().walkieCheckIns.at(-1)?.checkInId;
  assert.ok(cancelId);
  context.rooms.performAction("VTVK8K", hostId, {
    type: "visitor.freeAction.cancelWalkieCheckIn",
    checkInId: cancelId,
    actionId: "walkie-cancel",
  });
  assert.deepEqual(context.getStory().visitorItemCards[hostId], ["V08"]);
  assert.deepEqual(context.getStory().visitorItemCards[secondId], ["V08"]);
});

test("P07 stealing one V08 invalidates the active Check In", () => {
  const context = createRoom();
  const hostId = context.host.session.playerId;
  const secondId = context.second.session.playerId;
  context.getStory().visitorItemCards[hostId] = ["V08"];
  context.getStory().visitorItemCards[secondId] = ["V08"];
  enterMainAction(context);
  context.rooms.performAction("VTVK8K", hostId, {
    type: "visitor.freeAction.offerWalkieCheckIn",
    targetPlayerId: secondId,
    actionId: "walkie-p07-offer",
  });
  const checkInId = context.getStory().walkieCheckIns.at(-1)?.checkInId;
  assert.ok(checkInId);
  context.rooms.performAction("VTVK8K", secondId, {
    type: "visitor.freeAction.respondWalkieCheckIn",
    checkInId,
    accept: true,
    actionId: "walkie-p07-accept",
  });
  context.getPowers().setPowers.left = "P07";
  const move = context.rooms.getSnapshot("VTVK8K", hostId).board
    ?.availableMoves[0];
  assert.ok(move);
  context.rooms.performAction("VTVK8K", hostId, {
    type: "visitor.action.declare",
    action: { type: "move", roomId: move },
    actionId: "walkie-p07-declare-move",
  });
  context.rooms.performAction("VTVK8K", context.hako.session.playerId, {
    type: "power.p07.stealVisitorItem",
    cardId: "V08",
    actionId: "walkie-p07-steal",
  });
  const hostView = context.rooms.getSnapshot("VTVK8K", hostId);
  assert.equal(hostView.walkieCheckIn?.status, "invalid");
  assert.deepEqual(context.getStory().visitorItemCards[hostId], []);
  assert.deepEqual(context.getStory().visitorItemCards[secondId], ["V08"]);
});

test("Hako in the initiator room kills them when V08 is offered", () => {
  const context = createRoom();
  const hostId = context.host.session.playerId;
  const secondId = context.second.session.playerId;
  context.getStory().visitorItemCards[hostId] = ["V08"];
  context.getStory().visitorItemCards[secondId] = ["V08"];
  moveHakoToRoom(context, "1f-hall");
  enterMainAction(context);
  const result = context.rooms.performAction("VTVK8K", hostId, {
    type: "visitor.freeAction.offerWalkieCheckIn",
    targetPlayerId: secondId,
    actionId: "walkie-hako-initiator",
  }).snapshot;
  assert.equal(
    result.players.find((player) => player.playerId === hostId)?.role,
    "hakobito",
  );
  assert.equal(result.walkieCheckIn, null);
  assert.equal(context.getStory().visitorItemCards[hostId], undefined);
  assert.equal(result.lastPublicEnemyReveal?.sourceCardId, "V08");
  assert.equal(result.lastPublicEnemyReveal?.tile.id, "ST-HAKO-01");
});

test("Hako in the target room kills the target only after accepting", () => {
  const context = createRoom();
  const hostId = context.host.session.playerId;
  const secondId = context.second.session.playerId;
  context.getStory().visitorItemCards[hostId] = ["V08"];
  context.getStory().visitorItemCards[secondId] = ["V08"];
  moveHakoToRoom(context, "2f-hall");
  context.getBoard().positions[secondId] = "2f-hall";
  enterMainAction(context);
  context.rooms.performAction("VTVK8K", hostId, {
    type: "visitor.freeAction.offerWalkieCheckIn",
    targetPlayerId: secondId,
    actionId: "walkie-hako-target-offer",
  });
  const checkInId = context.getStory().walkieCheckIns.at(-1)?.checkInId;
  assert.ok(checkInId);
  context.rooms.performAction("VTVK8K", secondId, {
    type: "visitor.freeAction.respondWalkieCheckIn",
    checkInId,
    accept: true,
    actionId: "walkie-hako-target-accept",
  });
  const hostView = context.rooms.getSnapshot("VTVK8K", hostId);
  assert.equal(
    hostView.players.find((player) => player.playerId === secondId)?.role,
    "hakobito",
  );
  assert.equal(hostView.walkieCheckIn?.status, "invalid");
  assert.equal(hostView.lastPublicEnemyReveal?.sourceCardId, "V08");
  assert.equal(
    hostView.lastPublicEnemyReveal?.sourcePlayerId,
    secondId,
  );
});

test("Check In target list and protocol only accept other V08 holders with no forged fields", () => {
  const context = createRoom();
  const hostId = context.host.session.playerId;
  const secondId = context.second.session.playerId;
  context.getStory().visitorItemCards[hostId] = ["V08"];
  context.getStory().visitorItemCards[secondId] = ["V08"];
  enterMainAction(context);
  const view = context.rooms.getSnapshot("VTVK8K", hostId);
  assert.deepEqual(
    view.freeAction?.walkieCheckInTargets.map((target) => target.playerId),
    [secondId],
  );
  assert.equal(
    gameActionPayloadSchema.safeParse({
      type: "visitor.freeAction.offerWalkieCheckIn",
      targetPlayerId: context.hako.session.playerId,
      actionId: "walkie-forged-target",
    }).success,
    true,
  );
  expectRuleCode(
    () =>
      context.rooms.performAction("VTVK8K", hostId, {
        type: "visitor.freeAction.offerWalkieCheckIn",
        targetPlayerId: context.hako.session.playerId,
        actionId: "walkie-forged-target",
      }),
    "WALKIE_TARGET_NOT_VISITOR",
  );
  assert.equal(
    gameActionPayloadSchema.safeParse({
      type: "visitor.freeAction.sendWalkieMessage",
      checkInId: "00000000-0000-4000-8000-000000000001",
      text: "x".repeat(501),
      actionId: "walkie-too-long",
    }).success,
    false,
  );
  assert.equal(
    gameActionPayloadSchema.safeParse({
      type: "visitor.freeAction.sendWalkieMessage",
      checkInId: "00000000-0000-4000-8000-000000000001",
      text: "private",
      targetPlayerId: secondId,
      actionId: "walkie-forged-message-target",
    }).success,
    false,
  );
});

test("Check In requires both cards and allows at most one unresolved invitation per participant", () => {
  const context = createRoom();
  const hostId = context.host.session.playerId;
  const secondId = context.second.session.playerId;
  const thirdId = context.third.session.playerId;
  context.getStory().visitorItemCards[hostId] = ["V08"];
  context.getStory().visitorItemCards[secondId] = ["V08"];
  enterMainAction(context);
  expectRuleCode(
    () =>
      context.rooms.performAction("VTVK8K", hostId, {
        type: "visitor.freeAction.offerWalkieCheckIn",
        targetPlayerId: context.third.session.playerId,
        actionId: "walkie-missing-third",
      }),
    "WALKIE_TARGET_CARD_REQUIRED",
  );
  // Give the third player a card only after the first rejected attempt.
  context.getStory().visitorItemCards[thirdId] = ["V08"];
  context.rooms.performAction("VTVK8K", hostId, {
    type: "visitor.freeAction.offerWalkieCheckIn",
    targetPlayerId: secondId,
    actionId: "walkie-first-pending",
  });
  expectRuleCode(
    () =>
      context.rooms.performAction("VTVK8K", thirdId, {
        type: "visitor.freeAction.offerWalkieCheckIn",
        targetPlayerId: hostId,
        actionId: "walkie-second-pending",
      }),
    "WALKIE_CHECK_IN_ALREADY_PENDING",
  );
});

test("an active Check In survives reconnect and private message actionId retries are idempotent", () => {
  const context = createRoom();
  const hostId = context.host.session.playerId;
  const secondId = context.second.session.playerId;
  context.getStory().visitorItemCards[hostId] = ["V08"];
  context.getStory().visitorItemCards[secondId] = ["V08"];
  enterMainAction(context);
  context.rooms.performAction("VTVK8K", hostId, {
    type: "visitor.freeAction.offerWalkieCheckIn",
    targetPlayerId: secondId,
    actionId: "walkie-reconnect-offer",
  });
  const checkInId = context.getStory().walkieCheckIns.at(-1)?.checkInId;
  assert.ok(checkInId);
  context.rooms.performAction("VTVK8K", secondId, {
    type: "visitor.freeAction.respondWalkieCheckIn",
    checkInId,
    accept: true,
    actionId: "walkie-reconnect-accept",
  });
  const messageAction: GameActionPayload = {
    type: "visitor.freeAction.sendWalkieMessage",
    checkInId,
    text: "Meet near the kitchen.",
    actionId: "walkie-reconnect-message",
  };
  context.rooms.performAction("VTVK8K", hostId, messageAction);
  const duplicate = context.rooms.performAction(
    "VTVK8K",
    hostId,
    messageAction,
  );
  assert.equal(duplicate.duplicate, true);
  const restored = context.rooms.reconnect(
    {
      roomCode: "VTVK8K",
      playerId: secondId,
      reconnectToken: context.second.session.reconnectToken,
    },
    "walkie-second-reconnected",
  );
  assert.equal(restored.snapshot.walkieCheckIn?.status, "active");
  assert.equal(restored.snapshot.walkieCheckIn?.messages.length, 1);
  assert.equal(
    restored.snapshot.walkieCheckIn?.messages[0]?.text,
    "Meet near the kitchen.",
  );
});


