import assert from "node:assert/strict";
import test from "node:test";

import {
  gameActionPayloadSchema,
  type GameActionPayload,
} from "@hako/shared";

import type { BoardState } from "../game/board.ts";
import {
  createPowerState,
  returnP08BindingToHand,
  type PowerState,
} from "../game/powers.ts";
import {
  canVisitorRelinquishTile,
  createStoryState,
  discardCarriedTiles,
  reconcileP08Binding,
  type StoryState,
} from "../game/story.ts";
import { RuleError, type ShuffleCards } from "../rules/noise.ts";
import { RoomManager } from "./room-manager.ts";

const MARY = "ST-ITEM-05";

function giveTileFromBoard(
  story: StoryState,
  playerId: string,
  tileId: string,
): void {
  for (const [shadowId, tileIds] of Object.entries(story.slots)) {
    story.slots[shadowId] = tileIds.filter(
      (candidate) => candidate !== tileId,
    );
  }
  story.locationTiles = story.locationTiles.filter(
    (entry) => entry.tileId !== tileId,
  );
  if (
    story.hakoStolenItem?.kind === "story-tile" &&
    story.hakoStolenItem.tileId === tileId
  ) {
    story.hakoStolenItem = null;
  }
  story.carried[playerId] = [
    ...(story.carried[playerId] ?? []),
    tileId,
  ];
}

function placeHakoInCurrentRoom(
  context: ReturnType<typeof createP08Room>,
  playerId: string,
): string {
  const roomId = context.getBoard().positions[playerId];
  assert.ok(roomId);
  const slot = context
    .getBoard()
    .shadowSlots.find((candidate) => candidate.roomId === roomId);
  assert.ok(slot);
  for (const tileIds of Object.values(context.getStory().slots)) {
    const index = tileIds.indexOf("ST-HAKO-01");
    if (index >= 0) {
      tileIds.splice(index, 1);
    }
  }
  context.getStory().slots[slot.shadowId] = ["ST-HAKO-01"];
  context.getStory().hakoShadowId = slot.shadowId;
  context.getBoard().hakoRoomId = roomId;
  return slot.shadowId;
}

function ruleError(code: string) {
  return (error: unknown) =>
    error instanceof RuleError && error.code === code;
}

function createP08Room(options: {
  setP08?: boolean;
  alsoSetP07?: boolean;
  alsoSetP05?: boolean;
  shuffleCards?: ShuffleCards;
  selectRandomStoryTile?: (tileIds: readonly string[]) => string;
} = {}) {
  let boardState: BoardState | null = null;
  let storyState: StoryState | null = null;
  let powerState: PowerState | null = null;
  const rooms = new RoomManager({
    roomCodeFactory: () => "PEIGHT",
    shuffleCards:
      options.shuffleCards ?? ((values) => [...values]),
    shuffleRooms: (tileIds) => [...tileIds],
    shuffleStoryTiles: <T>(values: T[]) => [...values],
    shufflePowers: <T>(values: T[]) => [...values],
    selectHakoOnna: (playerIds) => playerIds.at(-1) ?? "",
    ...(options.selectRandomStoryTile
      ? { selectRandomStoryTile: options.selectRandomStoryTile }
      : {}),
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
        ...(options.setP08 === false ? [] : ["P08"]),
        ...(options.alsoSetP07 ? ["P07"] : []),
        ...(options.alsoSetP05 ? ["P05"] : []),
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
    now: () => 1_800_000_000_000,
  });
  const host = rooms.createRoom(
    { displayName: "访客甲", visitorItemPoolMode: "standard" },
    "p08-a",
  );
  const second = rooms.joinRoom(
    { roomCode: "PEIGHT", displayName: "访客乙" },
    "p08-b",
  );
  const third = rooms.joinRoom(
    { roomCode: "PEIGHT", displayName: "访客丙" },
    "p08-c",
  );
  const hako = rooms.joinRoom(
    { roomCode: "PEIGHT", displayName: "箱女" },
    "p08-d",
  );
  rooms.startGame("PEIGHT", host.session.playerId);
  const story = storyState as unknown as StoryState;
  delete story.visitorItemCards[host.session.playerId];
  delete story.visitorItemCards[second.session.playerId];
  delete story.visitorItemCards[third.session.playerId];
  const getBoard = (): BoardState => {
    assert.ok(boardState);
    return boardState;
  };
  const getStory = (): StoryState => {
    assert.ok(storyState);
    return storyState;
  };
  const getPowers = (): PowerState => {
    assert.ok(powerState);
    return powerState;
  };
  return {
    rooms,
    host,
    second,
    third,
    hako,
    getBoard,
    getStory,
    getPowers,
  };
}

function enterMainAction(context: ReturnType<typeof createP08Room>) {
  return context.rooms.performAction(
    "PEIGHT",
    context.host.session.playerId,
    {
      type: "noise.flip",
      cardPosition: 0,
      actionId: "p08-main-entry",
    },
  ).snapshot;
}

function declareHostMove(
  context: ReturnType<typeof createP08Room>,
  suffix: string,
) {
  const snapshot = context.rooms.getSnapshot(
    "PEIGHT",
    context.host.session.playerId,
  );
  const roomId = snapshot.board?.availableMoves[0];
  assert.ok(roomId);
  return context.rooms.performAction(
    "PEIGHT",
    context.host.session.playerId,
    {
      type: "visitor.action.declare",
      action: { type: "move", roomId },
      actionId: `p08-declare-${suffix}`,
    },
  ).snapshot;
}

function useP08(
  context: ReturnType<typeof createP08Room>,
  actionId = "p08-use-001",
) {
  return context.rooms.performAction(
    "PEIGHT",
    context.hako.session.playerId,
    {
      type: "power.p08.interrupt",
      actionId,
    },
  );
}

test("P08 automatically binds to the live Doll Mary holder and pauses only that current visitor's action", () => {
  const context = createP08Room();
  const hostId = context.host.session.playerId;
  giveTileFromBoard(context.getStory(), hostId, MARY);
  enterMainAction(context);
  declareHostMove(context, "self");

  const resolved = useP08(context);
  const snapshot = resolved.snapshot;
  assert.equal(snapshot.game?.phase, "VISITOR_NOISE_STEP");
  assert.equal(snapshot.game?.noise.completedSuccesses, 1);
  assert.equal(snapshot.game?.noise.requiredSuccesses, 2);
  assert.equal(snapshot.p08Binding?.recipientPlayerId, hostId);
  assert.equal(snapshot.p08Binding?.cardLocation, "recipient");
  assert.equal(snapshot.p08Binding?.status, "active");
  assert.equal(snapshot.p08Binding?.faceUp, true);
  assert.equal(snapshot.lastP08Interrupt?.originalActionCancelled, false);
  assert.equal(
    snapshot.lastP08Interrupt?.originalActionState,
    "paused-for-required-noise",
  );
  assert.equal(snapshot.visitorAction, null);
  assert.equal(context.getPowers().hand.includes("P08"), false);
  assert.deepEqual(context.getPowers().setPowers, {
    left: null,
    right: null,
  });

  const duplicate = useP08(context, "p08-use-001");
  assert.equal(duplicate.duplicate, true);
  assert.equal(duplicate.snapshot.revision, snapshot.revision);
});

test("a future P08 recipient starts at 0/2, can only flip, reconnects, and unlocks the main action after two successes", () => {
  const context = createP08Room();
  const secondId = context.second.session.playerId;
  giveTileFromBoard(context.getStory(), secondId, MARY);
  enterMainAction(context);
  declareHostMove(context, "future");
  const bound = useP08(context).snapshot;

  assert.equal(bound.game?.phase, "VISITOR_MAIN_ACTION");
  assert.equal(bound.visitorAction, null);
  assert.equal(
    bound.lastP08Interrupt?.originalActionState,
    "resumed",
  );
  assert.equal(bound.p08Binding?.recipientPlayerId, secondId);

  context.rooms.performAction(
    "PEIGHT",
    context.host.session.playerId,
    {
      type: "turn.endVisitor",
      actionId: "p08-host-end",
    },
  );
  const first = context.rooms.performAction(
    "PEIGHT",
    secondId,
    {
      type: "noise.flip",
      cardPosition: 1,
      actionId: "p08-second-first",
    },
  ).snapshot;
  assert.equal(first.game?.phase, "VISITOR_NOISE_STEP");
  assert.equal(first.p08Binding?.completedNoiseSuccesses, 1);
  assert.deepEqual(first.game?.noise.cards.map((card) => card.value), [
    0,
    1,
    null,
    null,
    null,
    null,
  ]);
  assert.deepEqual(first.game?.allowedActions, ["noise.flip"]);
  assert.throws(
    () =>
      context.rooms.performAction("PEIGHT", secondId, {
        type: "visitor.action.declare",
        action: { type: "peek", shadowId: "hall-shadow-1" },
        actionId: "p08-premature-declare",
      }),
    ruleError("INVALID_PHASE"),
  );

  const reconnected = context.rooms.getSnapshot("PEIGHT", secondId);
  assert.equal(reconnected.p08Binding?.completedNoiseSuccesses, 1);
  const secondSuccess = context.rooms.performAction(
    "PEIGHT",
    secondId,
    {
      type: "noise.flip",
      cardPosition: 2,
      actionId: "p08-second-second",
    },
  ).snapshot;
  assert.equal(secondSuccess.game?.phase, "VISITOR_MAIN_ACTION");
  assert.equal(secondSuccess.p08Binding?.completedNoiseSuccesses, 2);
  assert.ok(
    secondSuccess.game?.allowedActions.includes(
      "visitor.action.declare",
    ),
  );
});

test("a Hako Onna Peek that kills the P08 recipient ends the binding and returns P08", () => {
  const context = createP08Room();
  const hostId = context.host.session.playerId;
  giveTileFromBoard(context.getStory(), hostId, MARY);
  enterMainAction(context);
  declareHostMove(context, "hako-peek");
  useP08(context, "p08-hako-peek-bind");
  context.rooms.performAction("PEIGHT", hostId, {
    type: "noise.flip",
    cardPosition: 1,
    actionId: "p08-hako-peek-second-noise",
  });
  const hakoShadowId = placeHakoInCurrentRoom(context, hostId);

  context.rooms.performAction("PEIGHT", hostId, {
    type: "visitor.action.declare",
    action: { type: "peek", shadowId: hakoShadowId },
    actionId: "p08-hako-peek-declare",
  });
  context.rooms.performAction("PEIGHT", context.hako.session.playerId, {
    type: "power.p06.decline",
    actionId: "p08-hako-peek-no-interrupt",
  });
  const death = context.rooms.performAction("PEIGHT", hostId, {
    type: "visitor.action.resolve",
    actionId: "p08-hako-peek-resolve",
  }).snapshot;

  assert.equal(death.p08Binding, null);
  assert.equal(death.game?.visitorOrder.includes(hostId), false);
  assert.equal(
    context.getPowers().hand.filter((cardId) => cardId === "P08").length,
    1,
  );
  assert.ok(death.lastP08Interrupt);
  assert.ok(death.lastPeek?.visitorDied);
  const duplicate = context.rooms.performAction("PEIGHT", hostId, {
    type: "visitor.action.resolve",
    actionId: "p08-hako-peek-resolve",
  });
  assert.equal(duplicate.duplicate, true);
  assert.equal(
    context.getPowers().hand.filter((cardId) => cardId === "P08").length,
    1,
  );
});

test("a wrong-weakness death also returns P08 instead of leaving a pending binding", () => {
  const context = createP08Room();
  const hostId = context.host.session.playerId;
  giveTileFromBoard(context.getStory(), hostId, MARY);
  enterMainAction(context);
  declareHostMove(context, "wrong-weakness");
  useP08(context, "p08-wrong-weakness-bind");
  context.rooms.performAction("PEIGHT", hostId, {
    type: "noise.flip",
    cardPosition: 1,
    actionId: "p08-wrong-weakness-second-noise",
  });
  const hakoShadowId = placeHakoInCurrentRoom(context, hostId);
  context.getStory().weaknessTileId = "ST-WEAKNESS-01";
  giveTileFromBoard(context.getStory(), hostId, "ST-ITEM-09");

  context.rooms.performAction("PEIGHT", hostId, {
    type: "visitor.action.declare",
    action: {
      type: "useItem",
      itemId: "ST-ITEM-09",
      shadowId: hakoShadowId,
    },
    actionId: "p08-wrong-weakness-declare",
  });
  context.rooms.performAction("PEIGHT", context.hako.session.playerId, {
    type: "power.p06.decline",
    actionId: "p08-wrong-weakness-no-interrupt",
  });
  const death = context.rooms.performAction("PEIGHT", hostId, {
    type: "visitor.action.resolve",
    actionId: "p08-wrong-weakness-resolve",
  }).snapshot;

  assert.equal(death.p08Binding, null);
  assert.equal(death.lastDangerousItemUse?.userDied, true);
  assert.equal(
    context.getPowers().hand.filter((cardId) => cardId === "P08").length,
    1,
  );
  assert.ok(death.lastP08Interrupt);
});

test("P08 without Mary returns the physical card to the Hako hand and preserves the original action choice", () => {
  const context = createP08Room();
  enterMainAction(context);
  declareHostMove(context, "nothing");
  const resolved = useP08(context, "p08-nothing").snapshot;

  assert.equal(resolved.p08Binding, null);
  assert.equal(resolved.lastP08Interrupt?.outcome, "nothing-happened");
  assert.equal(resolved.lastP08Interrupt?.cardLocation, "hand");
  assert.equal(resolved.lastP08Interrupt?.originalActionCancelled, false);
  assert.equal(resolved.game?.phase, "VISITOR_MAIN_ACTION");
  assert.equal(resolved.visitorAction, null);
  assert.deepEqual(context.getPowers().hand, ["P08"]);
  assert.deepEqual(context.getPowers().setPowers, {
    left: null,
    right: null,
  });
});

test("P08 rejects invalid users, timing, unset cards, and forged target fields without consuming the card", () => {
  const context = createP08Room();
  enterMainAction(context);
  declareHostMove(context, "invalid");

  assert.throws(
    () =>
      context.rooms.performAction(
        "PEIGHT",
        context.host.session.playerId,
        {
          type: "power.p08.interrupt",
          actionId: "p08-visitor-use",
        },
      ),
    ruleError("NOT_HAKO_ONNA"),
  );
  assert.equal(context.getPowers().setPowers.left, "P08");
  assert.equal(
    gameActionPayloadSchema.safeParse({
      type: "power.p08.interrupt",
      actionId: "p08-forged-target",
      targetPlayerId: context.second.session.playerId,
    }).success,
    false,
  );

  const unset = createP08Room({ setP08: false });
  enterMainAction(unset);
  declareHostMove(unset, "unset");
  assert.throws(
    () => useP08(unset, "p08-unset-use"),
    ruleError("P08_NOT_AVAILABLE"),
  );

  const beforeDeclaration = createP08Room();
  enterMainAction(beforeDeclaration);
  assert.throws(
    () => useP08(beforeDeclaration, "p08-before-declare"),
    ruleError("P08_NOT_AVAILABLE"),
  );

  const afterResolution = createP08Room();
  enterMainAction(afterResolution);
  declareHostMove(afterResolution, "after-resolution");
  afterResolution.rooms.performAction(
    "PEIGHT",
    afterResolution.hako.session.playerId,
    {
      type: "power.p06.decline",
      actionId: "p08-decline-before-resolution",
    },
  );
  afterResolution.rooms.performAction(
    "PEIGHT",
    afterResolution.host.session.playerId,
    {
      type: "visitor.action.resolve",
      actionId: "p08-resolve-before-use",
    },
  );
  assert.throws(
    () => useP08(afterResolution, "p08-after-resolution"),
    ruleError("P08_NOT_AVAILABLE"),
  );

  const skipped = createP08Room();
  skipped.rooms.performAction(
    "PEIGHT",
    skipped.host.session.playerId,
    {
      type: "noise.pass",
      cardPosition: 0,
      actionId: "p08-pass",
    },
  );
  assert.throws(
    () => useP08(skipped, "p08-after-pass"),
    ruleError("P08_NOT_AVAILABLE"),
  );
});

test("P07 can steal Mary while P08 keeps the original recipient and the two-noise requirement", () => {
  const context = createP08Room({
    alsoSetP07: true,
    selectRandomStoryTile: (tileIds) => {
      assert.deepEqual(tileIds, [MARY]);
      return MARY;
    },
  });
  const hostId = context.host.session.playerId;
  giveTileFromBoard(context.getStory(), hostId, MARY);
  enterMainAction(context);
  declareHostMove(context, "before-p07");
  useP08(context, "p08-before-p07");
  context.rooms.performAction("PEIGHT", context.hako.session.playerId, {
    type: "power.p06.decline",
    actionId: "p08-finish-chain-before-p07",
  });
  context.rooms.performAction("PEIGHT", hostId, {
    type: "noise.flip",
    cardPosition: 1,
    actionId: "p08-complete-before-p07",
  });
  declareHostMove(context, "p07-steal");
  const after = context.rooms.performAction(
    "PEIGHT",
    context.hako.session.playerId,
    {
      type: "power.p07.stealRandomTile",
      actionId: "p07-steal-mary",
    },
  ).snapshot;

  assert.equal(after.game?.phase, "VISITOR_MAIN_ACTION");
  assert.equal(after.hakoStolenItem?.kind, "story-tile");
  assert.equal(
    after.hakoStolenItem?.kind === "story-tile"
      ? after.hakoStolenItem.tile.id
      : null,
    MARY,
  );
  assert.equal(after.p08Binding?.recipientPlayerId, hostId);
  assert.equal(after.p08Binding?.maryLinkStatus, "stolen");
  assert.equal(after.p08Binding?.cardLocation, "recipient");
  assert.equal(after.p08Binding?.status, "active");
  assert.equal(after.p08Binding?.requiredNoiseSuccesses, 2);
  assert.ok(after.p08Binding?.message.includes("仍绑定原访客"));
  assert.equal(context.getPowers().hand.includes("P08"), false);
  assert.equal(
    canVisitorRelinquishTile(context.getStory(), hostId, MARY),
    true,
  );
  assert.equal(
    Object.values(context.getStory().carried)
      .flat()
      .filter((tileId) => tileId === MARY).length,
    0,
  );

  giveTileFromBoard(context.getStory(), hostId, MARY);
  const restored = context.rooms.getSnapshot("PEIGHT", hostId);
  assert.equal(restored.p08Binding?.maryLinkStatus, "held");
  assert.equal(
    canVisitorRelinquishTile(context.getStory(), hostId, MARY),
    false,
  );
});

test("after Mary is stolen the original recipient still advances 0/2, 1/2, and 2/2", () => {
  const context = createP08Room({
    alsoSetP07: true,
    selectRandomStoryTile: (tileIds) => {
      assert.deepEqual(tileIds, [MARY]);
      return MARY;
    },
  });
  const hostId = context.host.session.playerId;
  const secondId = context.second.session.playerId;
  const thirdId = context.third.session.playerId;
  giveTileFromBoard(context.getStory(), hostId, MARY);
  enterMainAction(context);
  declareHostMove(context, "stolen-progress");
  useP08(context, "p08-stolen-progress-bind");
  context.rooms.performAction("PEIGHT", context.hako.session.playerId, {
    type: "power.p06.decline",
    actionId: "p08-stolen-progress-finish-chain",
  });
  context.rooms.performAction("PEIGHT", hostId, {
    type: "noise.flip",
    cardPosition: 1,
    actionId: "p08-stolen-progress-second",
  });
  declareHostMove(context, "stolen-progress-steal");
  const stolen = context.rooms.performAction(
    "PEIGHT",
    context.hako.session.playerId,
    {
      type: "power.p07.stealRandomTile",
      actionId: "p08-stolen-progress-p07",
    },
  ).snapshot;
  assert.equal(stolen.p08Binding?.maryLinkStatus, "stolen");
  assert.equal(stolen.p08Binding?.completedNoiseSuccesses, 2);

  context.rooms.performAction("PEIGHT", hostId, {
    type: "turn.endVisitor",
    actionId: "p08-stolen-progress-host-end",
  });
  context.rooms.performAction("PEIGHT", secondId, {
    type: "noise.flip",
    cardPosition: 2,
    actionId: "p08-stolen-progress-second-turn",
  });
  context.rooms.performAction("PEIGHT", secondId, {
    type: "turn.endVisitor",
    actionId: "p08-stolen-progress-second-end",
  });
  context.rooms.performAction("PEIGHT", thirdId, {
    type: "noise.flip",
    cardPosition: 3,
    actionId: "p08-stolen-progress-third-turn",
  });
  context.rooms.performAction("PEIGHT", thirdId, {
    type: "turn.endVisitor",
    actionId: "p08-stolen-progress-third-end",
  });

  const zero = context.rooms.getSnapshot("PEIGHT", hostId);
  assert.equal(zero.game?.phase, "VISITOR_NOISE_STEP");
  assert.equal(zero.p08Binding?.completedNoiseSuccesses, 0);
  assert.equal(zero.p08Binding?.maryLinkStatus, "stolen");
  const one = context.rooms.performAction("PEIGHT", hostId, {
    type: "noise.flip",
    cardPosition: 4,
    actionId: "p08-stolen-progress-one",
  }).snapshot;
  assert.equal(one.p08Binding?.completedNoiseSuccesses, 1);
  const two = context.rooms.performAction("PEIGHT", hostId, {
    type: "noise.flip",
    cardPosition: 5,
    actionId: "p08-stolen-progress-two",
  }).snapshot;
  assert.equal(two.p08Binding?.completedNoiseSuccesses, 1);
  assert.equal(two.game?.phase, "HAKO_TURN");
  for (const [index, subPhase] of [
    "POWER_SET",
    "POWER_ACTIVATE",
    "MOVE",
    "HAKO_TURN_END",
  ].entries()) {
    context.rooms.performAction("PEIGHT", context.hako.session.playerId, {
      type: "hako.advanceSubPhase",
      actionId: `p08-stolen-progress-subphase-${index}-${subPhase}`,
    });
  }
  context.rooms.performAction("PEIGHT", context.hako.session.playerId, {
    type: "turn.endHakoOnna",
    actionId: "p08-stolen-progress-hako-end",
  });
  const retry = context.rooms.getSnapshot("PEIGHT", hostId);
  assert.equal(retry.game?.phase, "VISITOR_NOISE_STEP");
  assert.equal(retry.p08Binding?.completedNoiseSuccesses, 1);
  const finalOne = context.rooms.performAction("PEIGHT", hostId, {
    type: "noise.flip",
    cardPosition: 0,
    actionId: "p08-stolen-progress-retry-one",
  }).snapshot;
  assert.equal(finalOne.p08Binding?.completedNoiseSuccesses, 2);
  assert.equal(finalOne.game?.phase, "VISITOR_MAIN_ACTION");
});

test("P08 death reconciliation clears the binding and returns one card to hand", () => {
  const context = createP08Room();
  const hostId = context.host.session.playerId;
  giveTileFromBoard(context.getStory(), hostId, MARY);
  enterMainAction(context);
  declareHostMove(context, "death");
  useP08(context, "p08-before-death");

  assert.equal(
    canVisitorRelinquishTile(context.getStory(), hostId, MARY),
    false,
  );
  assert.equal(
    canVisitorRelinquishTile(
      context.getStory(),
      hostId,
      "ST-ITEM-04",
    ),
    true,
  );

  discardCarriedTiles(context.getStory(), hostId);
  const returned = reconcileP08Binding(context.getStory(), [
    context.second.session.playerId,
  ]);
  assert.equal(returned, true);
  assert.equal(context.getStory().p08Binding, null);
  Object.assign(
    context.getPowers(),
    returnP08BindingToHand(context.getPowers()),
  );
  assert.equal(
    context.getPowers().hand.filter((cardId) => cardId === "P08").length,
    1,
  );
  assert.equal(
    reconcileP08Binding(context.getStory(), [
      context.second.session.playerId,
    ]),
    false,
  );
  assert.equal(
    context.getPowers().hand.filter((cardId) => cardId === "P08").length,
    1,
  );
  assert.ok(context.getStory().lastP08Interrupt);
});

test("Fire Extinguisher resets noise without erasing the P08 recipient's completed first success", () => {
  const context = createP08Room({
    shuffleCards: () => [5, 4, 1, 2, 3, 0],
  });
  const hostId = context.host.session.playerId;
  const thirdId = context.third.session.playerId;
  giveTileFromBoard(context.getStory(), thirdId, MARY);
  giveTileFromBoard(
    context.getStory(),
    hostId,
    "ST-ITEM-06",
  );
  enterMainAction(context);
  declareHostMove(context, "fire");
  useP08(context, "p08-fire-bind");
  context.rooms.performAction("PEIGHT", hostId, {
    type: "turn.endVisitor",
    actionId: "p08-fire-host-end",
  });
  context.rooms.performAction("PEIGHT", context.second.session.playerId, {
    type: "noise.flip",
    cardPosition: 1,
    actionId: "p08-fire-second",
  });
  context.rooms.performAction(
    "PEIGHT",
    context.second.session.playerId,
    {
      type: "turn.endVisitor",
      actionId: "p08-fire-second-end",
    },
  );
  const first = context.rooms.performAction("PEIGHT", thirdId, {
    type: "noise.flip",
    cardPosition: 2,
    actionId: "p08-fire-third-first",
  }).snapshot;
  assert.equal(first.game?.phase, "VISITOR_NOISE_STEP");
  assert.equal(first.p08Binding?.completedNoiseSuccesses, 1);

  const madeNoise = context.rooms.performAction("PEIGHT", thirdId, {
    type: "noise.flip",
    cardPosition: 3,
    actionId: "p08-fire-third-second",
  }).snapshot;
  assert.equal(madeNoise.game?.phase, "FIRE_EXTINGUISHER_RESPONSE");
  const used = context.rooms.performAction("PEIGHT", hostId, {
    type: "fireExtinguisher.use",
    actionId: "p08-fire-use",
  }).snapshot;
  assert.equal(used.game?.phase, "VISITOR_NOISE_STEP");
  assert.equal(used.game?.currentVisitorId, thirdId);
  assert.equal(used.game?.noise.completedSuccesses, 1);
  assert.equal(used.game?.noise.requiredSuccesses, 2);
});

test("P08 snapshots expose the affected visitor but never Hako hand, set IDs, or P07 STOLEN ITEMS to other visitors", () => {
  const context = createP08Room({ alsoSetP07: true });
  const secondId = context.second.session.playerId;
  giveTileFromBoard(context.getStory(), secondId, MARY);
  context.getStory().hakoStolenItem = {
    kind: "visitor-item",
    cardId: "V01",
    faceUp: false,
  };
  context.getStory().visitorItemCards.v01 = ["V02"];
  enterMainAction(context);
  declareHostMove(context, "privacy");
  useP08(context, "p08-privacy");

  const other = context.rooms.getSnapshot(
    "PEIGHT",
    context.third.session.playerId,
  );
  assert.equal(other.p08Binding?.recipientPlayerId, secondId);
  const serialized = JSON.stringify(other);
  assert.equal(serialized.includes('"hand"'), false);
  assert.equal(serialized.includes('"setPowers"'), false);
  assert.equal(serialized.includes('"V01"'), false);
  assert.equal(serialized.includes("ST-ITEM-05"), true);
});

test("P05 recipient death returns exactly one P08 to the Hako hand", () => {
  const context = createP08Room({ alsoSetP05: true });
  const thirdId = context.third.session.playerId;
  giveTileFromBoard(context.getStory(), thirdId, MARY);
  enterMainAction(context);
  declareHostMove(context, "p05-bind");
  useP08(context, "p08-p05-bind");

  discardCarriedTiles(context.getStory(), thirdId);
  const returned = reconcileP08Binding(context.getStory(), [
    context.host.session.playerId,
    context.second.session.playerId,
  ]);
  assert.equal(returned, true);
  assert.equal(context.getStory().p08Binding, null);
  Object.assign(
    context.getPowers(),
    returnP08BindingToHand(context.getPowers()),
  );
  assert.equal(context.getPowers().hand.filter((id) => id === "P08").length, 1);
  assert.equal(
    context.getPowers().setPowers.left === "P08" ||
      context.getPowers().setPowers.right === "P08",
    false,
  );
});

test("P08 actions require a room-level idempotency key and preserve conflict detection", () => {
  const context = createP08Room();
  giveTileFromBoard(
    context.getStory(),
    context.host.session.playerId,
    MARY,
  );
  enterMainAction(context);
  declareHostMove(context, "idempotent");
  const valid: GameActionPayload = {
    type: "power.p08.interrupt",
    actionId: "p08-idempotent-key",
  };
  const first = context.rooms.performAction(
    "PEIGHT",
    context.hako.session.playerId,
    valid,
  );
  const duplicate = context.rooms.performAction(
    "PEIGHT",
    context.hako.session.playerId,
    valid,
  );
  assert.equal(first.duplicate, false);
  assert.equal(duplicate.duplicate, true);
  assert.equal(duplicate.snapshot.revision, first.snapshot.revision);
  assert.throws(
    () =>
      context.rooms.performAction(
        "PEIGHT",
        context.hako.session.playerId,
        {
          type: "power.p06.interrupt",
          actionId: "p08-idempotent-key",
        },
      ),
    ruleError("ACTION_ID_CONFLICT"),
  );
});

test("P05 still resolves from the second P08 noise attempt and returns P08 for a later turn", () => {
  const context = createP08Room({
    alsoSetP05: true,
    shuffleCards: () => [5, 4, 1, 2, 3, 0],
  });
  const hostId = context.host.session.playerId;
  const secondId = context.second.session.playerId;
  const thirdId = context.third.session.playerId;
  giveTileFromBoard(context.getStory(), thirdId, MARY);

  const board = context.getBoard();
  const hallShadow = board.shadowSlots.find(
    (slot) => slot.roomId === "1f-hall",
  );
  assert.ok(hallShadow);
  for (const tileIds of Object.values(context.getStory().slots)) {
    const index = tileIds.indexOf("ST-HAKO-01");
    if (index >= 0) {
      tileIds.splice(index, 1);
    }
  }
  context.getStory().slots[hallShadow.shadowId] = [
    ...(context.getStory().slots[hallShadow.shadowId] ?? []),
    "ST-HAKO-01",
  ];
  context.getStory().hakoShadowId = hallShadow.shadowId;
  board.hakoRoomId = "1f-hall";
  board.positions[hostId] = "kitchen";
  board.positions[secondId] = "study";
  board.positions[thirdId] = "1f-hall";

  enterMainAction(context);
  declareHostMove(context, "p05-chain");
  useP08(context, "p08-p05-chain");
  context.rooms.performAction("PEIGHT", hostId, {
    type: "turn.endVisitor",
    actionId: "p08-p05-host-end",
  });
  context.rooms.performAction("PEIGHT", secondId, {
    type: "noise.flip",
    cardPosition: 1,
    actionId: "p08-p05-second",
  });
  context.rooms.performAction("PEIGHT", secondId, {
    type: "turn.endVisitor",
    actionId: "p08-p05-second-end",
  });
  context.rooms.performAction("PEIGHT", thirdId, {
    type: "noise.flip",
    cardPosition: 2,
    actionId: "p08-p05-third-first",
  });
  const trigger = context.rooms.performAction("PEIGHT", thirdId, {
    type: "noise.flip",
    cardPosition: 3,
    actionId: "p08-p05-third-second",
  }).snapshot;

  assert.equal(trigger.game?.phase, "HAKO_TURN");
  assert.deepEqual(trigger.lastPowerInterruptResult?.victimPlayerIds, [
    thirdId,
  ]);
  assert.equal(trigger.p08Binding, null);
  assert.equal(trigger.game?.visitorOrder.includes(thirdId), false);
  assert.equal(context.getPowers().setPowers.right, "P05");
  assert.equal(
    context.getPowers().hand.filter((cardId) => cardId === "P08").length,
    1,
  );
  assert.ok(trigger.lastP08Interrupt);

  context.rooms.performAction("PEIGHT", context.hako.session.playerId, {
    type: "hako.scream",
    actionId: "p08-returned-next-turn-scream",
  });
  const reset = context.rooms.performAction(
    "PEIGHT",
    context.hako.session.playerId,
    {
      type: "power.set",
      cardId: "P08",
      slot: "left",
      actionId: "p08-returned-next-turn-set",
    },
  ).snapshot;
  assert.equal(reset.powerTable?.filledSetPowerSlots, 2);
  assert.equal(reset.powerTable?.currentSubPhase, "POWER_ACTIVATE");
  assert.equal(reset.game?.phase, "HAKO_TURN");
});
