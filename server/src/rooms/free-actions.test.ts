import assert from "node:assert/strict";
import test from "node:test";

import type { RoomSnapshot } from "@hako/shared";

import type { BoardState } from "../game/board.ts";
import {
  createStoryState,
  type StoryState,
} from "../game/story.ts";
import {
  createPowerState,
  type PowerState,
} from "../game/powers.ts";
import { RuleError } from "../rules/noise.ts";
import { RoomManager } from "./room-manager.ts";

function createFreeActionRoom(
  mutate?: (board: BoardState, story: StoryState, powers: PowerState) => void,
  randomStoryTile?: string,
) {
  let boardState: BoardState | null = null;
  let storyState: StoryState | null = null;
  let powerState: PowerState | null = null;
  const rooms = new RoomManager({
    roomCodeFactory: () => "FREE24",
    shuffleCards: (values) => [...values],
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
      const powers = createPowerState({
        shuffle: (values) => [...values],
      });
      powerState = powers;
      return powers;
    },
    ...(randomStoryTile
      ? { selectRandomStoryTile: () => randomStoryTile }
      : {}),
    now: () => 1_800_000_100_000,
  });
  const host = rooms.createRoom(
    { displayName: "当前访客", visitorItemPoolMode: "standard" },
    "socket-free-1",
  );
  const second = rooms.joinRoom(
    { roomCode: "FREE24", displayName: "同房访客" },
    "socket-free-2",
  );
  const hako = rooms.joinRoom(
    { roomCode: "FREE24", displayName: "箱女" },
    "socket-free-3",
  );
  rooms.startGame("FREE24", host.session.playerId);
  assert.ok(boardState);
  assert.ok(storyState);
  assert.ok(powerState);
  mutate?.(boardState, storyState, powerState);
  return {
    rooms,
    host,
    second,
    hako,
    getBoard: (): BoardState => boardState!,
    getStory: (): StoryState => storyState!,
    getPowers: (): PowerState => powerState!,
  };
}

function carry(story: StoryState, playerId: string, tileId: string): void {
  for (const tileIds of Object.values(story.slots)) {
    const index = tileIds.indexOf(tileId);
    if (index >= 0) {
      tileIds.splice(index, 1);
    }
  }
  for (const [ownerId, tileIds] of Object.entries(story.carried)) {
    story.carried[ownerId] = tileIds.filter(
      (candidate) => candidate !== tileId,
    );
  }
  story.carried[playerId] = [
    ...(story.carried[playerId] ?? []),
    tileId,
  ];
}

function placeTileInShadow(
  story: StoryState,
  shadowId: string,
  tileId: string,
): void {
  for (const tileIds of Object.values(story.slots)) {
    const index = tileIds.indexOf(tileId);
    if (index >= 0) {
      tileIds.splice(index, 1);
    }
  }
  story.slots[shadowId] = [tileId];
  story.faceUp[shadowId] = false;
  story.tileFaceUp[tileId] = false;
}

function enterMainAction(
  context: ReturnType<typeof createFreeActionRoom>,
): RoomSnapshot {
  return context.rooms.performAction(
    "FREE24",
    context.host.session.playerId,
    {
      type: "noise.flip",
      cardPosition: 0,
      actionId: "free-noise-success",
    },
  ).snapshot;
}

function expectRuleCode(fn: () => unknown, code: string): void {
  assert.throws(fn, (error: unknown) => {
    return error instanceof RuleError && error.code === code;
  });
}

function continueWithoutInterrupt(
  context: ReturnType<typeof createFreeActionRoom>,
  actionId: string,
): void {
  const current = context.rooms.getSnapshot(
    "FREE24",
    context.hako.session.playerId,
  );
  if (current.game?.phase !== "P06_INTERRUPT_WINDOW") {
    return;
  }
  context.rooms.performAction("FREE24", context.hako.session.playerId, {
    type: "power.p06.decline",
    actionId,
  });
}

test("same-room show reveals only to the chosen visitor and is idempotent", () => {
  const context = createFreeActionRoom();
  const hostId = context.host.session.playerId;
  const secondId = context.second.session.playerId;
  carry(context.getStory(), hostId, "ST-COMBINATION-01");
  enterMainAction(context);

  const shown = context.rooms.performAction("FREE24", hostId, {
    type: "visitor.freeAction.showTile",
    tileId: "ST-COMBINATION-01",
    recipientPlayerId: secondId,
    actionId: "free-show-same-room",
  }).snapshot;
  assert.equal(shown.board?.mainActionUsed, false);
  assert.equal(shown.visitorAction, null);
  assert.equal(shown.knownTiles.length, 0);

  const target = context.rooms.getSnapshot("FREE24", secondId);
  assert.deepEqual(
    target.knownTiles.map((entry) => entry.tile.id),
    ["ST-COMBINATION-01"],
  );
  assert.equal(target.knownTiles[0]?.ownerPlayerId, hostId);
  assert.equal(
    context.rooms.getSnapshot(
      "FREE24",
      context.hako.session.playerId,
    ).knownTiles.length,
    0,
  );

  const duplicate = context.rooms.performAction("FREE24", hostId, {
    type: "visitor.freeAction.showTile",
    tileId: "ST-COMBINATION-01",
    recipientPlayerId: secondId,
    actionId: "free-show-same-room",
  });
  assert.equal(duplicate.duplicate, true);
  assert.equal(
    context.rooms.getSnapshot("FREE24", secondId).knownTiles.length,
    1,
  );
  assert.equal(
    JSON.stringify(context.rooms.getSnapshot("FREE24", secondId).log).includes(
      "ST-COMBINATION-01",
    ),
    false,
  );
  assert.equal(
    context.rooms
      .getSnapshot("FREE24", secondId)
      .log.includes("Combination 1"),
    false,
  );
});

test("show rejects a visitor in another room and a forged carried tile", () => {
  const context = createFreeActionRoom();
  const hostId = context.host.session.playerId;
  const secondId = context.second.session.playerId;
  carry(context.getStory(), hostId, "ST-COMBINATION-02");
  enterMainAction(context);
  context.getBoard().positions[secondId] = "2f-hall";

  expectRuleCode(
    () =>
      context.rooms.performAction("FREE24", hostId, {
        type: "visitor.freeAction.showTile",
        tileId: "ST-COMBINATION-02",
        recipientPlayerId: secondId,
        actionId: "free-show-other-room",
      }),
    "FREE_ACTION_ROOM_MISMATCH",
  );

  context.getBoard().positions[secondId] = "1f-hall";
  expectRuleCode(
    () =>
      context.rooms.performAction("FREE24", hostId, {
        type: "visitor.freeAction.showTile",
        tileId: "ST-ITEM-03",
        recipientPlayerId: secondId,
        actionId: "free-show-forged",
      }),
    "FREE_ACTION_TILE_NOT_OWNED",
  );
});

test("a Story tile offer transfers only after explicit acceptance", () => {
  const context = createFreeActionRoom();
  const hostId = context.host.session.playerId;
  const secondId = context.second.session.playerId;
  carry(context.getStory(), hostId, "ST-ITEM-04");
  enterMainAction(context);

  context.rooms.performAction("FREE24", hostId, {
    type: "visitor.freeAction.offerTile",
    tileId: "ST-ITEM-04",
    recipientPlayerId: secondId,
    actionId: "free-offer-key-ring",
  });
  assert.deepEqual(context.getStory().carried[hostId], ["ST-ITEM-04"]);
  const offer = context.getStory().freeActionOffers.at(-1);
  assert.ok(offer);
  const target = context.rooms.getSnapshot("FREE24", secondId);
  assert.equal(target.tileOffers[0]?.canAccept, true);
  assert.equal(
    context.rooms.getSnapshot(
      "FREE24",
      context.hako.session.playerId,
    ).tileOffers.length,
    0,
  );

  context.rooms.performAction("FREE24", secondId, {
    type: "visitor.freeAction.respondToTileOffer",
    offerId: offer.offerId,
    accept: true,
    actionId: "free-accept-key-ring",
  });
  assert.deepEqual(context.getStory().carried[hostId], []);
  assert.deepEqual(context.getStory().carried[secondId], ["ST-ITEM-04"]);
  assert.equal(
    context.rooms.getSnapshot("FREE24", secondId).board?.mainActionUsed,
    false,
  );
  assert.equal(
    context.rooms.getSnapshot("FREE24", secondId).knownTiles[0]?.tile.id,
    "ST-ITEM-04",
  );
});

test("decline and cancel keep ownership unchanged", () => {
  const context = createFreeActionRoom();
  const hostId = context.host.session.playerId;
  const secondId = context.second.session.playerId;
  carry(context.getStory(), hostId, "ST-COMBINATION-03");
  enterMainAction(context);

  context.rooms.performAction("FREE24", hostId, {
    type: "visitor.freeAction.offerTile",
    tileId: "ST-COMBINATION-03",
    recipientPlayerId: secondId,
    actionId: "free-offer-decline",
  });
  const declinedOffer = context.getStory().freeActionOffers.at(-1);
  assert.ok(declinedOffer);
  context.rooms.performAction("FREE24", secondId, {
    type: "visitor.freeAction.respondToTileOffer",
    offerId: declinedOffer.offerId,
    accept: false,
    actionId: "free-decline-offer",
  });
  assert.deepEqual(context.getStory().carried[hostId], [
    "ST-COMBINATION-03",
  ]);

  context.rooms.performAction("FREE24", hostId, {
    type: "visitor.freeAction.offerTile",
    tileId: "ST-COMBINATION-03",
    recipientPlayerId: secondId,
    actionId: "free-offer-cancel",
  });
  const cancelledOffer = context.getStory().freeActionOffers.at(-1);
  assert.ok(cancelledOffer);
  context.rooms.performAction("FREE24", hostId, {
    type: "visitor.freeAction.cancelTileOffer",
    offerId: cancelledOffer.offerId,
    actionId: "free-cancel-offer",
  });
  assert.equal(
    context.getStory().freeActionOffers.find(
      (offer) => offer.offerId === cancelledOffer.offerId,
    )?.status,
    "cancelled",
  );
  assert.deepEqual(context.getStory().carried[hostId], [
    "ST-COMBINATION-03",
  ]);
});

test("requestTile and its acceptance use the same atomic ownership transfer", () => {
  const context = createFreeActionRoom();
  const hostId = context.host.session.playerId;
  const secondId = context.second.session.playerId;
  carry(context.getStory(), hostId, "ST-WEAKNESS-01");
  enterMainAction(context);
  context.rooms.performAction("FREE24", hostId, {
    type: "visitor.freeAction.showTile",
    tileId: "ST-WEAKNESS-01",
    recipientPlayerId: secondId,
    actionId: "free-show-before-request",
  });

  context.rooms.performAction("FREE24", secondId, {
    type: "visitor.freeAction.requestTile",
    tileId: "ST-WEAKNESS-01",
    ownerPlayerId: hostId,
    actionId: "free-request-weakness",
  });
  const request = context.getStory().freeActionOffers.at(-1);
  assert.ok(request);
  assert.equal(request.kind, "request");
  context.rooms.performAction("FREE24", hostId, {
    type: "visitor.freeAction.respondToTileRequest",
    offerId: request.offerId,
    accept: true,
    actionId: "free-accept-request",
  });
  assert.deepEqual(context.getStory().carried[hostId], []);
  assert.deepEqual(context.getStory().carried[secondId], [
    "ST-WEAKNESS-01",
  ]);
});

test("moving or dying invalidates a pending offer before acceptance", () => {
  const context = createFreeActionRoom();
  const hostId = context.host.session.playerId;
  const secondId = context.second.session.playerId;
  carry(context.getStory(), hostId, "ST-ITEM-04");
  enterMainAction(context);
  context.rooms.performAction("FREE24", hostId, {
    type: "visitor.freeAction.offerTile",
    tileId: "ST-ITEM-04",
    recipientPlayerId: secondId,
    actionId: "free-offer-before-move",
  });
  const movedOffer = context.getStory().freeActionOffers.at(-1);
  assert.ok(movedOffer);
  context.getBoard().positions[hostId] = "2f-hall";
  const invalid = context.rooms.getSnapshot("FREE24", secondId);
  assert.equal(invalid.tileOffers[0]?.status, "invalid");
  expectRuleCode(
    () =>
      context.rooms.performAction("FREE24", secondId, {
        type: "visitor.freeAction.respondToTileOffer",
        offerId: movedOffer.offerId,
        accept: true,
        actionId: "free-accept-after-move",
      }),
    "FREE_ACTION_OFFER_NOT_PENDING",
  );
  assert.deepEqual(context.getStory().carried[hostId], ["ST-ITEM-04"]);
});

test("a non-owner cannot offer a tile and duplicate acceptors cannot double spend", () => {
  const context = createFreeActionRoom();
  const hostId = context.host.session.playerId;
  const secondId = context.second.session.playerId;
  carry(context.getStory(), hostId, "ST-COMBINATION-04");
  enterMainAction(context);
  expectRuleCode(
    () =>
      context.rooms.performAction("FREE24", secondId, {
        type: "visitor.freeAction.offerTile",
        tileId: "ST-COMBINATION-04",
        recipientPlayerId: hostId,
        actionId: "free-offer-not-owner",
      }),
    "FREE_ACTION_TILE_NOT_OWNED",
  );

  context.rooms.performAction("FREE24", hostId, {
    type: "visitor.freeAction.offerTile",
    tileId: "ST-COMBINATION-04",
    recipientPlayerId: secondId,
    actionId: "free-offer-once",
  });
  const offer = context.getStory().freeActionOffers.at(-1);
  assert.ok(offer);
  context.rooms.performAction("FREE24", secondId, {
    type: "visitor.freeAction.respondToTileOffer",
    offerId: offer.offerId,
    accept: true,
    actionId: "free-accept-once",
  });
  expectRuleCode(
    () =>
      context.rooms.performAction("FREE24", secondId, {
        type: "visitor.freeAction.respondToTileOffer",
        offerId: offer.offerId,
        accept: true,
        actionId: "free-accept-twice",
      }),
    "FREE_ACTION_OFFER_NOT_PENDING",
  );
  assert.equal(
    Object.values(context.getStory().carried)
      .flat()
      .filter((tileId) => tileId === "ST-COMBINATION-04").length,
    1,
  );
});

test("P08 Mary lock blocks give, discard, and request without changing ownership", () => {
  const context = createFreeActionRoom();
  const hostId = context.host.session.playerId;
  const secondId = context.second.session.playerId;
  carry(context.getStory(), hostId, "ST-ITEM-05");
  enterMainAction(context);
  context.getStory().p08Binding = {
    recipientPlayerId: hostId,
    maryTileId: "ST-ITEM-05",
    cardLocation: "recipient",
    status: "active",
    faceUp: true,
    maryLinkStatus: "held",
    assignedVisitorTurnId: "visitor-turn-1",
    resolvedByActionId: "test-p08-binding",
  };

  expectRuleCode(
    () =>
      context.rooms.performAction("FREE24", hostId, {
        type: "visitor.freeAction.offerTile",
        tileId: "ST-ITEM-05",
        recipientPlayerId: secondId,
        actionId: "free-mary-offer-locked",
      }),
    "P08_MARY_LOCKED",
  );
  const emptyShadow = context
    .getBoard()
    .shadowSlots.find(
      (slot) =>
        slot.roomId === "1f-hall" &&
        (context.getStory().slots[slot.shadowId]?.length ?? 0) === 0,
    );
  if (emptyShadow) {
    expectRuleCode(
      () =>
        context.rooms.performAction("FREE24", hostId, {
          type: "visitor.freeAction.discardTile",
          tileId: "ST-ITEM-05",
          shadowId: emptyShadow.shadowId,
          actionId: "free-mary-discard-locked",
        }),
      "P08_MARY_LOCKED",
    );
  }
  context.rooms.performAction("FREE24", hostId, {
    type: "visitor.freeAction.showTile",
    tileId: "ST-ITEM-05",
    recipientPlayerId: secondId,
    actionId: "free-mary-show-allowed",
  });
  expectRuleCode(
    () =>
      context.rooms.performAction("FREE24", secondId, {
        type: "visitor.freeAction.requestTile",
        tileId: "ST-ITEM-05",
        ownerPlayerId: hostId,
        actionId: "free-mary-request-locked",
      }),
    "P08_MARY_LOCKED",
  );
  assert.deepEqual(context.getStory().carried[hostId], ["ST-ITEM-05"]);
});

test("current visitor discards one tile facedown into an empty room Shadow without spending the main action", () => {
  const context = createFreeActionRoom();
  const hostId = context.host.session.playerId;
  carry(context.getStory(), hostId, "ST-COMBINATION-05");
  const hallShadow = context.getBoard().shadowSlots.find(
    (slot) => slot.roomId === "1f-hall",
  );
  assert.ok(hallShadow);
  context.getStory().slots[hallShadow.shadowId] = [];
  enterMainAction(context);

  const discarded = context.rooms.performAction("FREE24", hostId, {
    type: "visitor.freeAction.discardTile",
    tileId: "ST-COMBINATION-05",
    shadowId: hallShadow.shadowId,
    actionId: "free-discard-empty-hall",
  }).snapshot;
  assert.equal(discarded.board?.mainActionUsed, false);
  assert.deepEqual(
    context.getStory().slots[hallShadow.shadowId],
    ["ST-COMBINATION-05"],
  );
  assert.equal(context.getStory().faceUp[hallShadow.shadowId], false);
  assert.deepEqual(context.getStory().carried[hostId], []);
  assert.equal(
    discarded.board?.shadows.find(
      (shadow) => shadow.shadowId === hallShadow.shadowId,
    )?.occupied,
    true,
  );
  assert.equal(
    JSON.stringify(discarded.log).includes("ST-COMBINATION-05"),
    false,
  );
});

test("discard is atomic for occupied, wrong-room, noncurrent, and nonportable targets", () => {
  const context = createFreeActionRoom();
  const hostId = context.host.session.playerId;
  const secondId = context.second.session.playerId;
  carry(context.getStory(), hostId, "ST-COMBINATION-06");
  carry(context.getStory(), secondId, "ST-WEAKNESS-02");
  const hallShadow = context.getBoard().shadowSlots.find(
    (slot) => slot.roomId === "1f-hall",
  );
  const otherRoomShadow = context.getBoard().shadowSlots.find(
    (slot) => slot.roomId === "study",
  );
  assert.ok(hallShadow);
  assert.ok(otherRoomShadow);
  context.getStory().slots[hallShadow.shadowId] = ["ST-DIARY-10"];
  enterMainAction(context);

  expectRuleCode(
    () =>
      context.rooms.performAction("FREE24", hostId, {
        type: "visitor.freeAction.discardTile",
        tileId: "ST-COMBINATION-06",
        shadowId: hallShadow.shadowId,
        actionId: "free-discard-occupied",
      }),
    "FREE_ACTION_SHADOW_NOT_EMPTY",
  );
  expectRuleCode(
    () =>
      context.rooms.performAction("FREE24", hostId, {
        type: "visitor.freeAction.discardTile",
        tileId: "ST-COMBINATION-06",
        shadowId: otherRoomShadow.shadowId,
        actionId: "free-discard-other-room",
      }),
    "FREE_ACTION_DISCARD_ROOM_MISMATCH",
  );
  expectRuleCode(
    () =>
      context.rooms.performAction("FREE24", secondId, {
        type: "visitor.freeAction.discardTile",
        tileId: "ST-WEAKNESS-02",
        shadowId: hallShadow.shadowId,
        actionId: "free-discard-not-current",
      }),
    "FREE_ACTION_DISCARD_CURRENT_VISITOR_ONLY",
  );
  context.getStory().carried[hostId] = ["ST-ITEM-03"];
  context.getStory().slots[hallShadow.shadowId] = [];
  expectRuleCode(
    () =>
      context.rooms.performAction("FREE24", hostId, {
        type: "visitor.freeAction.discardTile",
        tileId: "ST-ITEM-03",
        shadowId: hallShadow.shadowId,
        actionId: "free-discard-safe",
      }),
    "FREE_ACTION_TILE_NOT_ALLOWED",
  );
});

test("free exchanges remain independent during active P10 while its main action stays Move-only", () => {
  const context = createFreeActionRoom();
  const hostId = context.host.session.playerId;
  const secondId = context.second.session.playerId;
  carry(context.getStory(), hostId, "ST-COMBINATION-01");
  context.getPowers().p10State.status = "active";
  context.getPowers().p10State.usedThisGame = true;
  enterMainAction(context);
  context.rooms.performAction("FREE24", hostId, {
    type: "visitor.freeAction.showTile",
    tileId: "ST-COMBINATION-01",
    recipientPlayerId: secondId,
    actionId: "free-show-during-p10",
  });
  assert.equal(
    context.rooms.getSnapshot("FREE24", secondId).freeAction?.canExchange,
    true,
  );
  const p10Target = context.rooms
    .getSnapshot("FREE24", hostId)
    .board?.availableMoves[0];
  assert.ok(p10Target);
  context.rooms.performAction("FREE24", hostId, {
    type: "visitor.action.declare",
    action: { type: "move", roomId: p10Target },
    actionId: "free-declare-main-action",
  });
  expectRuleCode(
    () =>
      context.rooms.performAction("FREE24", hostId, {
        type: "visitor.freeAction.showTile",
        tileId: "ST-COMBINATION-01",
        recipientPlayerId: secondId,
        actionId: "free-show-interrupt-window",
      }),
    "FREE_ACTION_WINDOW_CLOSED",
  );
});

test("free actions remain available after a resolved main action and before ending the turn", () => {
  const context = createFreeActionRoom();
  const hostId = context.host.session.playerId;
  const secondId = context.second.session.playerId;
  carry(context.getStory(), hostId, "ST-COMBINATION-04");
  const hallShadow = context.getBoard().shadowSlots.find(
    (slot) => slot.roomId === "1f-hall",
  );
  assert.ok(hallShadow);
  context.getStory().slots[hallShadow.shadowId] = ["ST-DIARY-01"];
  enterMainAction(context);
  context.rooms.performAction("FREE24", hostId, {
    type: "visitor.action.declare",
    action: { type: "peek", shadowId: hallShadow.shadowId },
    actionId: "free-main-after-declare",
  });
  continueWithoutInterrupt(context, "free-main-after-decline");
  const afterPeek = context.rooms.performAction("FREE24", hostId, {
    type: "visitor.action.resolve",
    actionId: "free-main-after-resolve",
  });
  assert.ok(afterPeek.snapshot.pendingReplacement);
  context.rooms.performAction("FREE24", hostId, {
    type: "peek.replacement.choose",
    pendingReplacementId:
      afterPeek.snapshot.pendingReplacement?.pendingReplacementId ?? "",
    choice: { kind: "none" },
    actionId: "free-main-after-replacement",
  });
  const afterMain = context.rooms.performAction("FREE24", hostId, {
    type: "visitor.freeAction.showTile",
    tileId: "ST-COMBINATION-04",
    recipientPlayerId: secondId,
    actionId: "free-after-main-show",
  }).snapshot;
  assert.equal(afterMain.board?.mainActionUsed, true);
  assert.equal(afterMain.game?.phase, "VISITOR_ACTION_DECLARED");
  assert.equal(afterMain.knownTiles.length, 0);
  assert.equal(
    context.rooms.getSnapshot("FREE24", secondId).knownTiles[0]?.tile.id,
    "ST-COMBINATION-04",
  );
});

test("a free discard does not become a declaration and P06/P07/P08/P10 cannot interrupt it", () => {
  const context = createFreeActionRoom();
  const hostId = context.host.session.playerId;
  carry(context.getStory(), hostId, "ST-COMBINATION-02");
  const hallShadow = context.getBoard().shadowSlots.find(
    (slot) => slot.roomId === "1f-hall",
  );
  assert.ok(hallShadow);
  context.getStory().slots[hallShadow.shadowId] = [];
  enterMainAction(context);
  const result = context.rooms.performAction("FREE24", hostId, {
    type: "visitor.freeAction.discardTile",
    tileId: "ST-COMBINATION-02",
    shadowId: hallShadow.shadowId,
    actionId: "free-discard-no-interrupt",
  });
  assert.equal(result.snapshot.game?.phase, "VISITOR_MAIN_ACTION");
  assert.equal(result.snapshot.visitorAction, null);
  assert.equal(result.snapshot.interruptChain.length, 0);
  assert.equal(result.snapshot.board?.mainActionUsed, false);
});

test("Key Ring ownership from a free offer is used by the next Secret Exit Peek", () => {
  const context = createFreeActionRoom((board, story) => {
    const secretShadow = board.shadowSlots.find(
      (slot) => slot.roomId === "1f-hall",
    );
    assert.ok(secretShadow);
    placeTileInShadow(story, secretShadow.shadowId, "ST-ITEM-02");
  });
  const hostId = context.host.session.playerId;
  const secondId = context.second.session.playerId;
  carry(context.getStory(), hostId, "ST-ITEM-04");
  enterMainAction(context);
  context.rooms.performAction("FREE24", hostId, {
    type: "visitor.freeAction.offerTile",
    tileId: "ST-ITEM-04",
    recipientPlayerId: secondId,
    actionId: "free-transfer-keyring-win",
  });
  const offer = context.getStory().freeActionOffers.at(-1);
  assert.ok(offer);
  context.rooms.performAction("FREE24", secondId, {
    type: "visitor.freeAction.respondToTileOffer",
    offerId: offer.offerId,
    accept: true,
    actionId: "free-accept-keyring-win",
  });
  context.rooms.performAction("FREE24", hostId, {
    type: "turn.endVisitor",
    actionId: "free-end-host-before-win",
  });
  context.rooms.performAction("FREE24", secondId, {
    type: "noise.flip",
    cardPosition: 1,
    actionId: "free-second-noise-win",
  });
  const secretShadow = context.getBoard().shadowSlots.find(
    (slot) => slot.roomId === "1f-hall",
  );
  assert.ok(secretShadow);
  context.rooms.performAction("FREE24", secondId, {
    type: "visitor.action.declare",
    action: { type: "peek", shadowId: secretShadow.shadowId },
    actionId: "free-second-secret-declare",
  });
  continueWithoutInterrupt(context, "free-second-secret-decline");
  context.rooms.performAction("FREE24", secondId, {
    type: "visitor.action.resolve",
    actionId: "free-second-secret-win",
  });
  const won = context.rooms.getSnapshot("FREE24", secondId);
  assert.equal(won.game?.winner, "visitors");
  assert.equal(won.game?.phase, "GAME_OVER");
});

test("free actions reject Hako and Hakobito participants", () => {
  const context = createFreeActionRoom();
  const hostId = context.host.session.playerId;
  const secondId = context.second.session.playerId;
  carry(context.getStory(), hostId, "ST-COMBINATION-03");
  const hallShadow = context.getBoard().shadowSlots.find(
    (slot) => slot.roomId === "1f-hall",
  );
  assert.ok(hallShadow);
  context.getStory().slots[hallShadow.shadowId] = ["ST-HAKO-01"];
  context.getStory().hakoShadowId = hallShadow.shadowId;
  context.getBoard().hakoRoomId = "1f-hall";
  enterMainAction(context);
  expectRuleCode(
    () =>
      context.rooms.performAction(
        "FREE24",
        context.hako.session.playerId,
        {
          type: "visitor.freeAction.showTile",
          tileId: "ST-COMBINATION-03",
          recipientPlayerId: hostId,
          actionId: "free-hako-show",
        },
      ),
    "FREE_ACTION_VISITOR_ONLY",
  );
  context.rooms.performAction("FREE24", hostId, {
    type: "visitor.action.declare",
    action: { type: "peek", shadowId: hallShadow.shadowId },
    actionId: "free-hakobito-declare-peek",
  });
  continueWithoutInterrupt(context, "free-hakobito-decline");
  context.rooms.performAction("FREE24", hostId, {
    type: "visitor.action.resolve",
    actionId: "free-hakobito-resolve",
  });
  const dead = context.rooms.getSnapshot("FREE24", hostId);
  assert.equal(dead.you.role, "hakobito");
  expectRuleCode(
    () =>
      context.rooms.performAction("FREE24", hostId, {
        type: "visitor.freeAction.showTile",
        tileId: "ST-COMBINATION-03",
        recipientPlayerId: secondId,
        actionId: "free-hakobito-show",
      }),
    "FREE_ACTION_VISITOR_ONLY",
  );
});

test("P08 and P10 do not consume or replace the empty Shadow used by discard", () => {
  const context = createFreeActionRoom();
  const hostId = context.host.session.playerId;
  const secondId = context.second.session.playerId;
  carry(context.getStory(), hostId, "ST-ITEM-05");
  carry(context.getStory(), hostId, "ST-COMBINATION-01");
  carry(context.getStory(), hostId, "ST-COMBINATION-02");
  const hallShadow = context.getBoard().shadowSlots.find(
    (slot) => slot.roomId === "1f-hall",
  );
  assert.ok(hallShadow);
  context.getStory().slots[hallShadow.shadowId] = [];
  context.getPowers().p10State.status = "active";
  context.getPowers().p10State.usedThisGame = true;
  enterMainAction(context);
  context.getStory().p08Binding = {
    recipientPlayerId: hostId,
    maryTileId: "ST-ITEM-05",
    cardLocation: "recipient",
    status: "active",
    faceUp: true,
    maryLinkStatus: "held",
    assignedVisitorTurnId: "visitor-turn-1",
    resolvedByActionId: "test-p08-empty-shadow",
  };
  context.rooms.performAction("FREE24", hostId, {
    type: "visitor.freeAction.showTile",
    tileId: "ST-COMBINATION-01",
    recipientPlayerId: secondId,
    actionId: "free-p08-show",
  });
  context.rooms.performAction("FREE24", hostId, {
    type: "visitor.freeAction.offerTile",
    tileId: "ST-COMBINATION-01",
    recipientPlayerId: secondId,
    actionId: "free-p08-offer",
  });
  const accepted = context.getStory().freeActionOffers.at(-1);
  assert.ok(accepted);
  context.rooms.performAction("FREE24", secondId, {
    type: "visitor.freeAction.respondToTileOffer",
    offerId: accepted.offerId,
    accept: true,
    actionId: "free-p08-accept",
  });
  context.rooms.performAction("FREE24", hostId, {
    type: "visitor.freeAction.offerTile",
    tileId: "ST-COMBINATION-02",
    recipientPlayerId: secondId,
    actionId: "free-p08-offer-cancel",
  });
  const cancelled = context.getStory().freeActionOffers.at(-1);
  assert.ok(cancelled);
  context.rooms.performAction("FREE24", hostId, {
    type: "visitor.freeAction.cancelTileOffer",
    offerId: cancelled.offerId,
    actionId: "free-p08-cancel",
  });
  const snapshot = context.rooms.getSnapshot("FREE24", hostId);
  assert.equal(snapshot.freeAction?.canDiscard, true);
  assert.ok(
    snapshot.freeAction?.emptyShadowIds.includes(hallShadow.shadowId),
  );
});

test("a pending offer survives disconnect, rejects acceptance offline, and restores after reconnect", () => {
  const context = createFreeActionRoom();
  const hostId = context.host.session.playerId;
  const secondId = context.second.session.playerId;
  carry(context.getStory(), hostId, "ST-ITEM-04");
  enterMainAction(context);
  context.rooms.performAction("FREE24", hostId, {
    type: "visitor.freeAction.offerTile",
    tileId: "ST-ITEM-04",
    recipientPlayerId: secondId,
    actionId: "free-disconnect-offer",
  });
  const offer = context.getStory().freeActionOffers.at(-1);
  assert.ok(offer);
  context.rooms.markDisconnected("socket-free-2");
  const offline = context.rooms.getSnapshot("FREE24", secondId);
  assert.equal(offline.tileOffers[0]?.canAccept, false);
  expectRuleCode(
    () =>
      context.rooms.performAction("FREE24", secondId, {
        type: "visitor.freeAction.respondToTileOffer",
        offerId: offer.offerId,
        accept: true,
        actionId: "free-accept-offline",
      }),
    "FREE_ACTION_PARTICIPANT_DISCONNECTED",
  );
  context.rooms.reconnect(
    {
      roomCode: "FREE24",
      playerId: secondId,
      reconnectToken: context.second.session.reconnectToken,
    },
    "socket-free-2b",
  );
  const resumed = context.rooms.getSnapshot("FREE24", secondId);
  assert.equal(resumed.tileOffers[0]?.canAccept, true);
  context.rooms.performAction("FREE24", secondId, {
    type: "visitor.freeAction.respondToTileOffer",
    offerId: offer.offerId,
    accept: true,
    actionId: "free-accept-after-reconnect",
  });
  assert.deepEqual(context.getStory().carried[secondId], ["ST-ITEM-04"]);
});

test("Doll Mary ownership from a free offer immediately enables a Bones Peek win", () => {
  const context = createFreeActionRoom((board, story) => {
    const bonesShadow = board.shadowSlots.find(
      (slot) => slot.roomId === "1f-hall",
    );
    assert.ok(bonesShadow);
    placeTileInShadow(story, bonesShadow.shadowId, "ST-ITEM-01");
  });
  const hostId = context.host.session.playerId;
  const secondId = context.second.session.playerId;
  carry(context.getStory(), hostId, "ST-ITEM-05");
  enterMainAction(context);
  context.rooms.performAction("FREE24", hostId, {
    type: "visitor.freeAction.offerTile",
    tileId: "ST-ITEM-05",
    recipientPlayerId: secondId,
    actionId: "free-transfer-mary",
  });
  const offer = context.getStory().freeActionOffers.at(-1);
  assert.ok(offer);
  context.rooms.performAction("FREE24", secondId, {
    type: "visitor.freeAction.respondToTileOffer",
    offerId: offer.offerId,
    accept: true,
    actionId: "free-accept-mary",
  });
  context.rooms.performAction("FREE24", hostId, {
    type: "turn.endVisitor",
    actionId: "free-end-before-mary-win",
  });
  context.rooms.performAction("FREE24", secondId, {
    type: "noise.flip",
    cardPosition: 1,
    actionId: "free-noise-before-mary-win",
  });
  const bonesShadow = context.getBoard().shadowSlots.find(
    (slot) => slot.roomId === "1f-hall",
  );
  assert.ok(bonesShadow);
  context.rooms.performAction("FREE24", secondId, {
    type: "visitor.action.declare",
    action: { type: "peek", shadowId: bonesShadow.shadowId },
    actionId: "free-declare-mary-win",
  });
  continueWithoutInterrupt(context, "free-decline-mary-win");
  context.rooms.performAction("FREE24", secondId, {
    type: "visitor.action.resolve",
    actionId: "free-resolve-mary-win",
  });
  const won = context.rooms.getSnapshot("FREE24", secondId);
  assert.equal(won.game?.winner, "visitors");
  assert.match(won.lastPeek?.message ?? "", /Doll Mary/);
});

test("P07 can steal an offered Story tile, making the pending free-action offer invalid", () => {
  const context = createFreeActionRoom(
    (_board, _story, powers) => {
      powers.setPowers = { left: "P07", right: null };
    },
    "ST-COMBINATION-01",
  );
  const hostId = context.host.session.playerId;
  const secondId = context.second.session.playerId;
  carry(context.getStory(), hostId, "ST-COMBINATION-01");
  enterMainAction(context);
  context.rooms.performAction("FREE24", hostId, {
    type: "visitor.freeAction.offerTile",
    tileId: "ST-COMBINATION-01",
    recipientPlayerId: secondId,
    actionId: "free-offer-before-p07",
  });
  const offer = context.getStory().freeActionOffers.at(-1);
  assert.ok(offer);
  const hallShadow = context.getBoard().shadowSlots.find(
    (slot) => slot.roomId === "1f-hall",
  );
  assert.ok(hallShadow);
  context.rooms.performAction("FREE24", hostId, {
    type: "visitor.action.declare",
    action: { type: "peek", shadowId: hallShadow.shadowId },
    actionId: "free-declare-before-p07",
  });
  context.rooms.performAction(
    "FREE24",
    context.hako.session.playerId,
    {
      type: "power.p07.stealRandomTile",
      actionId: "free-p07-steal-offered",
    },
  );
  assert.equal(
    context.rooms.getSnapshot("FREE24", secondId).tileOffers[0]?.status,
    "invalid",
  );
  assert.deepEqual(context.getStory().carried[hostId], []);
  expectRuleCode(
    () =>
      context.rooms.performAction("FREE24", secondId, {
        type: "visitor.freeAction.respondToTileOffer",
        offerId: offer.offerId,
        accept: true,
        actionId: "free-accept-after-p07",
      }),
    "FREE_ACTION_OFFER_NOT_PENDING",
  );
  assert.deepEqual(context.getStory().carried[secondId] ?? [], []);
});

test("share-information records only a placeholder and never text", () => {
  const context = createFreeActionRoom();
  const secondId = context.second.session.playerId;
  enterMainAction(context);
  const shared = context.rooms.performAction("FREE24", secondId, {
    type: "visitor.freeAction.shareInformation",
    actionId: "free-share-placeholder",
  }).snapshot;
  assert.match(shared.lastFreeAction?.message ?? "", /服务器不保存/);
  assert.equal(shared.log.at(-1)?.includes("具体内容不在服务器保存"), true);
});
