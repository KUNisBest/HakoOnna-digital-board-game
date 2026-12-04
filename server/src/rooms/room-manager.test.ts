import assert from "node:assert/strict";
import test from "node:test";

import type { GameActionPayload } from "@hako/shared";

import {
  connectedRoomIds,
  roomIdsForFloor,
  type BoardState,
} from "../game/board.ts";
import {
  createHakobitoFromDeath,
  createStoryState,
  type StoryState,
} from "../game/story.ts";
import {
  createPowerState,
  type PowerState,
} from "../game/powers.ts";
import { RuleError } from "../rules/noise.ts";
import { RoomError, RoomManager } from "./room-manager.ts";

function createManager() {
  return new RoomManager({
    roomCodeFactory: () => "TEST24",
    shuffleCards: (values) => [...values],
    shuffleRooms: (tileIds) => [...tileIds],
    shuffleStoryTiles: <T>(values: T[]) => [...values],
    selectHakoOnna: (playerIds) => playerIds[2] ?? playerIds[0] ?? "",
    autoCompleteHakoStartSetup: true,
    autoCompleteVisitorItemSetup: true,
    allowLegacyUnannouncedVisitorActions: true,
    now: () => 1_800_000_000_000,
  });
}

function createManualSetupManager() {
  let boardState: BoardState | null = null;
  let storyState: StoryState | null = null;
  const rooms = new RoomManager({
    roomCodeFactory: () => "TEST24",
    shuffleCards: (values) => [...values],
    shuffleRooms: (tileIds) => [...tileIds],
    shuffleStoryTiles: <T>(values: T[]) => [...values],
    selectHakoOnna: (playerIds) => playerIds[2] ?? playerIds[0] ?? "",
    autoCompleteVisitorItemSetup: true,
    storyStateFactory: (board) => {
      const story = createStoryState(board, {
        shuffle: (values) => [...values],
      });
      boardState = board;
      storyState = story;
      return story;
    },
    allowLegacyUnannouncedVisitorActions: true,
    now: () => 1_800_000_000_000,
  });
  return {
    rooms,
    getBoard: (): BoardState => {
      assert.ok(boardState);
      return boardState;
    },
    getStory: (): StoryState => {
      assert.ok(storyState);
      return storyState;
    },
  };
}

function createManagerWithHallTile(tileId: string) {
  return new RoomManager({
    roomCodeFactory: () => "TEST24",
    shuffleCards: (values) => [...values],
    shuffleRooms: (tileIds) => [...tileIds],
    shuffleStoryTiles: <T>(values: T[]) => [...values],
    selectHakoOnna: (playerIds) => playerIds[2] ?? playerIds[0] ?? "",
    autoCompleteHakoStartSetup: true,
    autoCompleteVisitorItemSetup: true,
    allowLegacyUnannouncedVisitorActions: true,
    storyStateFactory: (board) => {
      const story = createStoryState(board, {
        shuffle: (values) => [...values],
      });
      const hallShadow = board.shadowSlots.find(
        (slot) => slot.roomId === "1f-hall",
      );
      assert.ok(hallShadow);
      story.slots[hallShadow.shadowId] = [tileId];
      return story;
    },
    now: () => 1_800_000_000_000,
  });
}

function createManagerWithStoryState(
  mutate?: (board: BoardState, story: StoryState) => void,
  powerStateFactory?: () => PowerState,
) {
  let boardState: BoardState | null = null;
  let storyState: StoryState | null = null;
  let powerState: PowerState | null = null;
  const rooms = new RoomManager({
    roomCodeFactory: () => "TEST24",
    shuffleCards: (values) => [...values],
    shuffleRooms: (tileIds) => [...tileIds],
    shuffleStoryTiles: <T>(values: T[]) => [...values],
    selectHakoOnna: (playerIds) => playerIds[2] ?? playerIds[0] ?? "",
    autoCompleteHakoStartSetup: true,
    autoCompleteVisitorItemSetup: true,
    allowLegacyUnannouncedVisitorActions: true,
    storyStateFactory: (board) => {
      const story = createStoryState(board, {
        shuffle: (values) => [...values],
      });
      mutate?.(board, story);
      boardState = board;
      storyState = story;
      return story;
    },
    ...(powerStateFactory
      ? {
          powerStateFactory: () => {
            const next = powerStateFactory();
            powerState = next;
            return next;
          },
        }
      : {}),
    now: () => 1_800_000_000_000,
  });
  return {
    rooms,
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

function createManagerWithPowers(
  initialHand: string[] = [],
  mutate?: (board: BoardState, story: StoryState) => void,
) {
  return createManagerWithStoryState(mutate, () =>
    createPowerState({
      shuffle: (values) => [...values],
      initialHand,
    }),
  );
}

function createThreePlayerRoom(rooms = createManager()) {
  const host = rooms.createRoom(
    { displayName: "房主", visitorItemPoolMode: "standard" },
    "socket-1",
  );
  const second = rooms.joinRoom(
    { roomCode: "TEST24", displayName: "二号" },
    "socket-2",
  );
  const third = rooms.joinRoom(
    { roomCode: "TEST24", displayName: "三号" },
    "socket-3",
  );
  return { rooms, host, second, third };
}

function createFourPlayerRoom(rooms = createManager()) {
  const base = createThreePlayerRoom(rooms);
  const fourth = rooms.joinRoom(
    { roomCode: "TEST24", displayName: "四号" },
    "socket-4",
  );
  return { ...base, fourth };
}

function enterHakoTurn(
  rooms: RoomManager,
  host: ReturnType<typeof createThreePlayerRoom>["host"],
  second: ReturnType<typeof createThreePlayerRoom>["second"],
) {
  rooms.performAction("TEST24", host.session.playerId, {
    type: "noise.flip",
    cardPosition: 5,
    actionId: "hako-turn-flip-001",
  });
  rooms.performAction("TEST24", host.session.playerId, {
    type: "turn.endVisitor",
    actionId: "hako-turn-end-001",
  });
  rooms.performAction("TEST24", second.session.playerId, {
    type: "noise.flip",
    cardPosition: 4,
    actionId: "hako-turn-flip-002",
  });
  rooms.performAction("TEST24", second.session.playerId, {
    type: "turn.endVisitor",
    actionId: "hako-turn-end-002",
  });
  return rooms.performAction("TEST24", host.session.playerId, {
    type: "noise.flip",
    cardPosition: 3,
    actionId: "hako-turn-flip-003",
  }).snapshot;
}

function advanceHakoToMove(
  rooms: RoomManager,
  hakoPlayerId: string,
  prefix: string,
) {
  for (const phase of ["scream", "power-set", "power-activate"]) {
    rooms.performAction("TEST24", hakoPlayerId, {
      type: "hako.advanceSubPhase",
      actionId: `${prefix}-${phase}`,
    });
  }
}

function activateP04(
  rooms: RoomManager,
  hakoPlayerId: string,
  prefix: string,
) {
  rooms.performAction("TEST24", hakoPlayerId, {
    type: "hako.advanceSubPhase",
    actionId: `${prefix}-set-step`,
  });
  rooms.performAction("TEST24", hakoPlayerId, {
    type: "power.set",
    cardId: "P04",
    slot: "left",
    actionId: `${prefix}-set`,
  });
  return rooms.performAction("TEST24", hakoPlayerId, {
    type: "power.activate",
    cardId: "P04",
    actionId: `${prefix}-activate`,
  });
}

function finishHakoMove(
  rooms: RoomManager,
  hakoPlayerId: string,
  prefix: string,
) {
  return rooms.performAction("TEST24", hakoPlayerId, {
    type: "hako.advanceSubPhase",
    actionId: `${prefix}-finish-move`,
  });
}

function endHakoTurnAfterMove(
  rooms: RoomManager,
  hakoPlayerId: string,
  prefix: string,
) {
  finishHakoMove(rooms, hakoPlayerId, prefix);
  return rooms.performAction("TEST24", hakoPlayerId, {
    type: "turn.endHakoOnna",
    actionId: `${prefix}-end`,
  });
}

function triggerHakoTurnForVisitor(
  rooms: RoomManager,
  visitorId: string,
) {
  for (const [index, cardPosition] of [5, 4].entries()) {
    rooms.performAction("TEST24", visitorId, {
      type: "noise.flip",
      cardPosition,
      actionId: `post-death-flip-${index}`,
    });
    const moves = rooms.getSnapshot("TEST24", visitorId).board
      ?.availableMoves;
    const destination = moves?.[0];
    assert.ok(destination);
    rooms.performAction("TEST24", visitorId, {
      type: "visitor.move",
      roomId: destination,
      actionId: `post-death-move-${index}`,
    });
    rooms.performAction("TEST24", visitorId, {
      type: "turn.endVisitor",
      actionId: `post-death-end-${index}`,
    });
  }
  return rooms.performAction("TEST24", visitorId, {
    type: "noise.flip",
    cardPosition: 3,
    actionId: "post-death-hako-trigger",
  }).snapshot;
}

function configureP05(
  setup: ReturnType<typeof createManagerWithStoryState>,
  unlockedPowerCount = 7,
) {
  const board = setup.getBoard();
  const story = setup.getStory();
  const powers = setup.getPowers();
  const hallShadow = board.shadowSlots.find(
    (slot) => slot.roomId === "1f-hall",
  );
  assert.ok(hallShadow);

  for (const [, tileIds] of Object.entries(story.slots)) {
    const index = tileIds.indexOf("ST-HAKO-01");
    if (index >= 0) {
      tileIds.splice(index, 1);
    }
  }
  story.slots[hallShadow.shadowId] = [
    ...(story.slots[hallShadow.shadowId] ?? []),
    "ST-HAKO-01",
  ];
  story.faceUp[hallShadow.shadowId] = false;
  story.hakoShadowId = hallShadow.shadowId;
  board.hakoRoomId = "1f-hall";
  powers.setPowers = { left: "P05", right: null };
  story.diaryTiles = Array.from(
    { length: unlockedPowerCount },
    (_, index) => `ST-DIARY-${String(index + 1).padStart(2, "0")}`,
  );
  return { board, story, powers, hallShadow };
}

test("room snapshots never expose reconnect tokens or private socket ids", () => {
  const { host } = createThreePlayerRoom();
  const serialized = JSON.stringify(host.snapshot);

  assert.equal(serialized.includes(host.session.reconnectToken), false);
  assert.equal(serialized.includes("socket-1"), false);
  assert.equal(serialized.includes("reconnectToken"), false);
});

test("starting assigns one Hako Onna and two to four visitors", () => {
  const { rooms, host, second, third } = createThreePlayerRoom();
  rooms.startGame("TEST24", host.session.playerId);
  const hostView = rooms.getSnapshot("TEST24", host.session.playerId);
  const secondView = rooms.getSnapshot("TEST24", second.session.playerId);
  const thirdView = rooms.getSnapshot("TEST24", third.session.playerId);

  assert.equal(hostView.status, "playing");
  assert.equal(secondView.status, "playing");
  assert.equal(thirdView.you.role, "hako-onna");
  assert.equal(
    hostView.players.filter((player) => player.role === "visitor").length,
    2,
  );
  assert.equal(
    hostView.players.filter((player) => player.role === "hako-onna").length,
    1,
  );
  assert.equal(hostView.game?.visitorOrder.length, 2);
  assert.equal(hostView.game?.hakoOnnaId, third.session.playerId);
  assert.equal(hostView.board?.currentRoomId, "1f-hall");
  assert.equal(hostView.board?.occupants.length, 2);
  assert.ok(
    hostView.board?.occupants.every(
      (occupant) => occupant.roomId === "1f-hall",
    ),
  );
  assert.equal("hakoRoomId" in (hostView.board ?? {}), false);
  assert.equal(
    hostView.board?.occupants.some(
      (occupant) => occupant.playerId === third.session.playerId,
    ),
    false,
  );
});

test("each player receives a personalized action view while card values stay hidden", () => {
  const { rooms, host, second } = createThreePlayerRoom();
  rooms.startGame("TEST24", host.session.playerId);
  const hostView = rooms.getSnapshot("TEST24", host.session.playerId);
  const secondView = rooms.getSnapshot("TEST24", second.session.playerId);

  assert.equal(hostView.game?.actorId, host.session.playerId);
  assert.deepEqual(hostView.game?.allowedActions, [
    "noise.flip",
    "noise.pass",
  ]);
  assert.deepEqual(secondView.game?.allowedActions, []);
  assert.ok(
    secondView.game?.noise.cards.every((card) => card.value === null),
  );
  assert.equal(hostView.you.canAct, true);
  assert.equal(secondView.you.canAct, false);
});

test("actions are idempotent and a duplicate does not advance the game twice", () => {
  const { rooms, host } = createThreePlayerRoom();
  rooms.startGame("TEST24", host.session.playerId);
  const action: GameActionPayload = {
    type: "noise.flip",
    cardPosition: 0,
    actionId: "flip-once-001",
  };

  const first = rooms.performAction(
    "TEST24",
    host.session.playerId,
    action,
  );
  const duplicate = rooms.performAction(
    "TEST24",
    host.session.playerId,
    action,
  );

  assert.equal(first.duplicate, false);
  assert.equal(duplicate.duplicate, true);
  assert.equal(first.snapshot.revision, 1);
  assert.equal(duplicate.snapshot.revision, 1);
  assert.equal(
    first.snapshot.game?.noise.cards[0]?.status,
    "revealed",
  );
  assert.equal(first.snapshot.game?.noise.cards[0]?.value, 0);
  assert.equal(first.snapshot.log.length, duplicate.snapshot.log.length);
});

test("the current visitor can move once and a duplicate move is idempotent", () => {
  const { rooms, host, second } = createThreePlayerRoom();
  rooms.startGame("TEST24", host.session.playerId);
  const flip = rooms.performAction(
    "TEST24",
    host.session.playerId,
    {
      type: "noise.flip",
      cardPosition: 0,
      actionId: "move-setup-001",
    },
  );
  assert.equal(flip.snapshot.game?.phase, "VISITOR_MAIN_ACTION");
  assert.equal(flip.snapshot.board?.mainActionUsed, false);
  const destination = flip.snapshot.board?.availableMoves[0];
  assert.ok(destination);
  assert.ok(flip.snapshot.game?.allowedActions.includes("visitor.move"));

  const moveAction: GameActionPayload = {
    type: "visitor.move",
    roomId: destination,
    actionId: "move-action-001",
  };
  const moved = rooms.performAction(
    "TEST24",
    host.session.playerId,
    moveAction,
  );
  const duplicate = rooms.performAction(
    "TEST24",
    host.session.playerId,
    moveAction,
  );

  assert.equal(moved.duplicate, false);
  assert.equal(duplicate.duplicate, true);
  assert.equal(moved.snapshot.revision, duplicate.snapshot.revision);
  assert.equal(moved.snapshot.board?.currentRoomId, destination);
  assert.equal(moved.snapshot.board?.mainActionUsed, true);
  assert.deepEqual(moved.snapshot.board?.availableMoves, []);
  assert.equal(
    rooms.getSnapshot("TEST24", second.session.playerId).board?.occupants.find(
      (occupant) => occupant.playerId === host.session.playerId,
    )?.roomId,
    destination,
  );
  assert.throws(
    () =>
      rooms.performAction("TEST24", host.session.playerId, {
        type: "visitor.move",
        roomId: "basement",
        actionId: "move-action-002",
      }),
    (error: unknown) =>
      error instanceof RuleError &&
      error.code === "MAIN_ACTION_ALREADY_USED",
  );
});

test("a player cannot move before their successful noise step", () => {
  const { rooms, host } = createThreePlayerRoom();
  rooms.startGame("TEST24", host.session.playerId);
  assert.throws(
    () =>
      rooms.performAction("TEST24", host.session.playerId, {
        type: "visitor.move",
        roomId: "2f-hall",
        actionId: "early-move-001",
      }),
    (error: unknown) =>
      error instanceof RuleError && error.code === "INVALID_PHASE",
  );
});

test("Peek reveals a story tile only to the current visitor", () => {
  const { rooms, host, second } = createThreePlayerRoom(
    createManagerWithHallTile("ST-DIARY-01"),
  );
  rooms.startGame("TEST24", host.session.playerId);
  rooms.performAction("TEST24", host.session.playerId, {
    type: "noise.flip",
    cardPosition: 0,
    actionId: "peek-noise-001",
  });
  const before = rooms.getSnapshot("TEST24", host.session.playerId);
  const shadow = before.board?.shadows.find(
    (candidate) =>
      candidate.roomId === before.board?.currentRoomId &&
      candidate.occupied,
  );
  assert.ok(shadow);

  const peeked = rooms.performAction("TEST24", host.session.playerId, {
    type: "shadow.peek",
    shadowId: shadow.shadowId,
    actionId: "peek-action-001",
  });
  assert.equal(peeked.duplicate, false);
  assert.equal(peeked.snapshot.board?.mainActionUsed, true);
  assert.equal(peeked.snapshot.pendingPeek, null);
  assert.equal(peeked.snapshot.lastPeek?.outcome, "diary");
  assert.equal(
    peeked.snapshot.lastPeek?.tiles[0]?.displayName,
    "Diary Page 1",
  );

  const otherView = rooms.getSnapshot("TEST24", second.session.playerId);
  assert.equal(otherView.lastPeek, null);
  assert.equal(otherView.pendingPeek, null);
  assert.deepEqual(otherView.yourTiles, []);
  assert.ok(
    otherView.board?.shadows.every((candidate) => !candidate.selectable),
  );
  const serializedOtherView = JSON.stringify(otherView);
  assert.equal(
    serializedOtherView.includes(
      peeked.snapshot.lastPeek?.tiles[0]?.id ?? "",
    ),
    false,
  );
  for (const shadow of otherView.board?.shadows ?? []) {
    for (const key of [
      "tileId",
      "category",
      "displayName",
      "front",
      "effectText",
    ]) {
      assert.equal(Object.hasOwn(shadow, key), false);
    }
  }

  const duplicate = rooms.performAction("TEST24", host.session.playerId, {
    type: "shadow.peek",
    shadowId: shadow.shadowId,
    actionId: "peek-action-001",
  });
  assert.equal(duplicate.duplicate, true);
  assert.equal(duplicate.snapshot.revision, peeked.snapshot.revision);
});

test("taking a portable tile is private and survives reconnect", () => {
  const { rooms, host, second } = createThreePlayerRoom(
    createManagerWithHallTile("ST-ITEM-05"),
  );
  rooms.startGame("TEST24", host.session.playerId);
  rooms.performAction("TEST24", host.session.playerId, {
    type: "noise.flip",
    cardPosition: 0,
    actionId: "carry-noise-001",
  });
  const before = rooms.getSnapshot("TEST24", host.session.playerId);
  const hallShadow = before.board?.shadows.find(
    (shadow) => shadow.roomId === "1f-hall",
  );
  assert.ok(hallShadow);

  const peeked = rooms.performAction("TEST24", host.session.playerId, {
    type: "shadow.peek",
    shadowId: hallShadow.shadowId,
    actionId: "carry-peek-001",
  });
  assert.equal(peeked.snapshot.pendingPeek?.tiles[0]?.id, "ST-ITEM-05");
  const taken = rooms.performAction("TEST24", host.session.playerId, {
    type: "shadow.take",
    actionId: "carry-take-001",
  });
  assert.equal(taken.snapshot.pendingPeek, null);
  assert.ok(taken.snapshot.pendingReplacement);
  assert.deepEqual(
    taken.snapshot.yourTiles.map((tile) => tile.id),
    ["ST-ITEM-05"],
  );

  const otherView = rooms.getSnapshot("TEST24", second.session.playerId);
  assert.deepEqual(otherView.yourTiles, []);
  assert.equal(JSON.stringify(otherView).includes("ST-ITEM-05"), false);
  assert.equal(otherView.pendingReplacement, null);
  assert.equal(otherView.pendingReplacementStatus?.currentStep, 1);
  assert.equal(
    otherView.board?.shadows.find(
      (shadow) => shadow.shadowId === hallShadow.shadowId,
    )?.occupied,
    false,
  );

  const reconnected = rooms.reconnect(
    {
      roomCode: "TEST24",
      playerId: host.session.playerId,
      reconnectToken: host.session.reconnectToken,
    },
    "socket-1-reconnected",
  );
  assert.deepEqual(
    reconnected.snapshot.yourTiles.map((tile) => tile.id),
    ["ST-ITEM-05"],
  );
  assert.equal(
    reconnected.snapshot.pendingReplacement?.pendingReplacementId,
    taken.snapshot.pendingReplacement?.pendingReplacementId,
  );
  assert.equal(reconnected.snapshot.lastPeek?.tiles[0]?.id, "ST-ITEM-05");
  assert.deepEqual(
    rooms.getSnapshot("TEST24", second.session.playerId).yourTiles,
    [],
  );
});

test("Hako position and legal targets are exposed only to the Hako player", () => {
  const { rooms, host, second, third } = createThreePlayerRoom();
  rooms.startGame("TEST24", host.session.playerId);
  enterHakoTurn(rooms, host, second);
  advanceHakoToMove(rooms, third.session.playerId, "privacy-hako");
  const hakoView = rooms.getSnapshot("TEST24", third.session.playerId);
  const visitorView = rooms.getSnapshot("TEST24", host.session.playerId);
  const secondVisitorView = rooms.getSnapshot(
    "TEST24",
    second.session.playerId,
  );
  assert.equal(hakoView.game?.phase, "HAKO_TURN");
  assert.ok(hakoView.hakoOnnaState);
  assert.ok(hakoView.hakoOnnaState.currentRoomId);
  assert.ok(hakoView.hakoOnnaState.currentShadowId);
  assert.ok(hakoView.hakoOnnaState.allowedActions.includes("hako.move"));
  assert.equal(visitorView.hakoOnnaState, null);
  assert.equal(secondVisitorView.hakoOnnaState, null);
  assert.deepEqual(visitorView.game?.allowedActions, []);
  assert.deepEqual(secondVisitorView.game?.allowedActions, []);
  assert.deepEqual(
    visitorView.board?.occupants.some(
      (occupant) => occupant.playerId === third.session.playerId,
    ),
    false,
  );
  const serializedVisitor = JSON.stringify(visitorView);
  assert.equal(serializedVisitor.includes("hakoRoomId"), false);
  assert.equal(serializedVisitor.includes("hakoShadowId"), false);
  assert.equal(
    JSON.stringify(secondVisitorView).includes("hakoShadowId"),
    false,
  );
  assert.equal(visitorView.board?.currentRoomId, "1f-hall");
  assert.deepEqual(visitorView.board?.availableMoves, []);
});

test("Hako private sidebar tracks Shadow, Diary unlocks, Power locations, and privacy", () => {
  const setup = createManagerWithStoryState(
    (board, story) => {
      for (const tileIds of Object.values(story.slots)) {
        const index = tileIds.indexOf("ST-HAKO-01");
        if (index >= 0) {
          tileIds.splice(index, 1);
        }
      }
      const studySlot = board.shadowSlots.find(
        (slot) => slot.roomId === "study",
      );
      assert.ok(studySlot);
      story.slots[studySlot.shadowId] = [
        ...(story.slots[studySlot.shadowId] ?? []),
        "ST-HAKO-01",
      ];
      story.hakoShadowId = studySlot.shadowId;
      board.hakoRoomId = "study";
      story.diaryTiles = ["ST-DIARY-01", "ST-DIARY-02"];
    },
    () => {
      const powers = createPowerState({
        shuffle: (values) => [...values],
        initialHand: ["P01", "P02", "P10"],
      });
      powers.drawPile = powers.drawPile.filter(
        (cardId) => cardId !== "P03" && cardId !== "P04",
      );
      powers.setPowers.left = "P03";
      powers.outOfPlay = [
        {
          cardId: "P04",
          originalSlot: "left",
          sourcePlayerId: "phase-three-fixture",
          actionId: "phase-three-out-of-play",
          turnId: "fixture-turn",
          gameRound: 1,
        },
      ];
      powers.p10State.usedThisGame = true;
      return powers;
    },
  );
  const players = createThreePlayerRoom(setup.rooms);
  setup.rooms.startGame("TEST24", players.host.session.playerId);
  const hakoId = players.third.session.playerId;
  const hakoView = setup.rooms.getSnapshot("TEST24", hakoId);
  const privateInfo = hakoView.hakoPrivateInfo;
  assert.ok(privateInfo);
  assert.equal(privateInfo.currentRoomId, "study");
  assert.equal(privateInfo.currentRoomName, "Study");
  assert.ok(privateInfo.currentShadowId);
  assert.ok(privateInfo.currentShadowLabel);
  assert.ok(privateInfo.currentShadowPosition >= 1);
  assert.equal(privateInfo.hakoTile.id, "ST-HAKO-01");
  assert.equal(privateInfo.diaryArchive.unlockedCount, 2);
  assert.equal(privateInfo.diaryArchive.entries.length, 10);
  assert.deepEqual(
    privateInfo.diaryArchive.entries.map((entry) => [
      entry.diaryId,
      entry.power.id,
    ]),
    Array.from({ length: 10 }, (_, index) => [
      `D${String(index + 1).padStart(2, "0")}`,
      `P${String(index + 1).padStart(2, "0")}`,
    ]),
  );
  const byPower = Object.fromEntries(
    privateInfo.diaryArchive.entries.map((entry) => [
      entry.power.id,
      entry,
    ]),
  );
  assert.equal(byPower.P01?.powerState, "hand");
  assert.equal(byPower.P02?.activationBlockedByUnlockedCount, true);
  assert.equal(byPower.P03?.powerState, "left-slot");
  assert.equal(byPower.P04?.powerState, "out-of-play");
  assert.equal(byPower.P10?.powerState, "used");
  assert.equal(byPower.P05?.powerState, "not-acquired");

  for (const visitor of [players.host, players.second]) {
    const visitorView = setup.rooms.getSnapshot(
      "TEST24",
      visitor.session.playerId,
    );
    assert.equal(visitorView.hakoPrivateInfo, null);
    const json = JSON.stringify(visitorView);
    assert.equal(
      json.includes(
        `"currentShadowId":"${privateInfo.currentShadowId}"`,
      ),
      false,
    );
    assert.equal(json.includes("hakoShadowId"), false);
    assert.equal(json.includes("diaryArchive"), false);
    assert.equal(json.includes("currentShadowLabel"), false);
    assert.equal(json.includes("currentShadowPosition"), false);
    assert.equal(json.includes("hakoTile"), false);
    assert.equal(json.includes("unlockedPowerIds"), false);
    assert.equal(json.includes("powerState"), false);
    assert.equal(
      visitorView.log.join("\n").includes(privateInfo.currentShadowId),
      false,
    );
  }

  const reconnected = setup.rooms.reconnect(
    {
      roomCode: "TEST24",
      playerId: hakoId,
      reconnectToken: players.third.session.reconnectToken,
    },
    "socket-phase-three-hako-reconnect",
  ).snapshot;
  assert.deepEqual(
    reconnected.hakoPrivateInfo,
    privateInfo,
  );

  enterHakoTurn(setup.rooms, players.host, players.second);
  advanceHakoToMove(setup.rooms, hakoId, "phase-three-location");
  const targetSlot = setup
    .getBoard()
    .shadowSlots.find(
      (slot) =>
        slot.roomId === "red-bedroom" &&
        slot.shadowId !== privateInfo.currentShadowId,
    );
  assert.ok(targetSlot);
  setup.rooms.previewHakoMove("TEST24", hakoId, "red-bedroom");
  const moved = setup.rooms.performAction("TEST24", hakoId, {
    type: "hako.move",
    roomId: "red-bedroom",
    shadowId: targetSlot.shadowId,
    flipFaceDown: [],
    actionId: "phase-three-hako-move",
  });
  assert.equal(
    moved.snapshot.hakoPrivateInfo?.currentShadowId,
    targetSlot.shadowId,
  );
  assert.equal(
    moved.snapshot.hakoPrivateInfo?.currentShadowPosition,
    setup
      .getBoard()
      .shadowSlots.filter((slot) => slot.roomId === "red-bedroom")
      .findIndex((slot) => slot.shadowId === targetSlot.shadowId) + 1,
  );
  assert.equal(
    setup.rooms.getSnapshot(
      "TEST24",
      players.host.session.playerId,
    ).hakoPrivateInfo,
    null,
  );
});

test("Hako preview is private, requires Hako identity, and can be cancelled", () => {
  const { rooms, host, second, third } = createThreePlayerRoom();
  rooms.startGame("TEST24", host.session.playerId);
  enterHakoTurn(rooms, host, second);
  advanceHakoToMove(rooms, third.session.playerId, "preview-hako");
  const hakoView = rooms.getSnapshot("TEST24", third.session.playerId);
  const hakoState = hakoView.hakoOnnaState;
  assert.ok(hakoState);

  assert.throws(
    () =>
      rooms.previewHakoMove(
        "TEST24",
        host.session.playerId,
        hakoState.currentRoomId,
      ),
    (error: unknown) =>
      error instanceof RuleError && error.code === "NOT_HAKO_ONNA",
  );
  const preview = rooms.previewHakoMove(
    "TEST24",
    third.session.playerId,
    hakoState.currentRoomId,
  );
  assert.equal(preview.roomId, hakoState.currentRoomId);
  assert.ok(
    preview.shadows.every((shadow) =>
      shadow.tiles.every((tile) => tile.id.startsWith("ST-")),
    ),
  );
  assert.equal(
    rooms.getSnapshot("TEST24", host.session.playerId).hakoOnnaState,
    null,
  );
  const reconnected = rooms.reconnect(
    {
      roomCode: "TEST24",
      playerId: third.session.playerId,
      reconnectToken: third.session.reconnectToken,
    },
    "socket-3-hako-preview",
  );
  assert.equal(
    reconnected.snapshot.hakoOnnaState?.preview?.roomId,
    hakoState.currentRoomId,
  );

  rooms.cancelHakoMovePreview("TEST24", third.session.playerId);
  assert.equal(
    rooms.getSnapshot("TEST24", third.session.playerId).hakoOnnaState?.preview,
    null,
  );
});

test("Hako moves to another Shadow in the same room without deleting LOCATION", () => {
  const setup = createManagerWithStoryState();
  const players = createThreePlayerRoom(setup.rooms);
  setup.rooms.startGame("TEST24", players.host.session.playerId);
  enterHakoTurn(setup.rooms, players.host, players.second);
  advanceHakoToMove(
    setup.rooms,
    players.third.session.playerId,
    "same-room-hako",
  );
  const hakoState = setup.rooms.getSnapshot(
    "TEST24",
    players.third.session.playerId,
  ).hakoOnnaState;
  assert.ok(hakoState);
  const currentSlot = setup
    .getBoard()
    .shadowSlots.find((slot) => slot.shadowId === hakoState.currentShadowId);
  assert.ok(currentSlot);
  const targetSlot = setup
    .getBoard()
    .shadowSlots.find(
      (slot) =>
        slot.roomId === currentSlot.roomId &&
        slot.shadowId !== currentSlot.shadowId,
    );
  assert.ok(targetSlot);
  setup.getStory().slots[targetSlot.shadowId] = ["ST-DIARY-07"];
  setup.getStory().faceUp[targetSlot.shadowId] = true;
  const oldLocation = setup
    .getStory()
    .locationTiles.map((tile) => tile.tileId);
  setup.rooms.previewHakoMove(
    "TEST24",
    players.third.session.playerId,
    currentSlot.roomId,
  );
  const action: GameActionPayload = {
    type: "hako.move",
    roomId: currentSlot.roomId,
    shadowId: targetSlot.shadowId,
    flipFaceDown: ["ST-DIARY-07"],
    actionId: "hako-same-room-move-001",
  };
  const moved = setup.rooms.performAction(
    "TEST24",
    players.third.session.playerId,
    action,
  );
  const duplicate = setup.rooms.performAction(
    "TEST24",
    players.third.session.playerId,
    action,
  );

  assert.equal(moved.duplicate, false);
  assert.equal(duplicate.duplicate, true);
  assert.equal(setup.getStory().hakoShadowId, targetSlot.shadowId);
  assert.equal(setup.getBoard().hakoRoomId, currentSlot.roomId);
  assert.deepEqual(setup.getStory().slots[currentSlot.shadowId], oldLocation);
  assert.deepEqual(setup.getStory().slots[targetSlot.shadowId], [
    "ST-HAKO-01",
  ]);
  assert.deepEqual(
    setup.getStory().locationTiles.map((tile) => tile.tileId),
    ["ST-DIARY-07"],
  );
  assert.equal(
    setup.getStory().faceUp[targetSlot.shadowId],
    false,
  );
  assert.deepEqual(
    setup.rooms.getSnapshot(
      "TEST24",
      players.third.session.playerId,
    ).hakoOnnaState?.allowedActions,
    ["hako.advanceSubPhase"],
  );
  assert.throws(
    () =>
      setup.rooms.performAction(
        "TEST24",
        players.third.session.playerId,
        {
          ...action,
          shadowId: currentSlot.shadowId,
        },
      ),
    (error: unknown) =>
      error instanceof RuleError &&
      error.code === "ACTION_ID_CONFLICT",
  );
  const reconnected = setup.rooms.reconnect(
    {
      roomCode: "TEST24",
      playerId: players.third.session.playerId,
      reconnectToken: players.third.session.reconnectToken,
    },
    "socket-3-hako-moved",
  );
  assert.equal(
    reconnected.snapshot.hakoOnnaState?.currentShadowId,
    targetSlot.shadowId,
  );
  assert.equal(reconnected.snapshot.hakoOnnaState?.moveUsed, true);
  assert.deepEqual(
    reconnected.snapshot.hakoOnnaState?.allowedActions,
    ["hako.advanceSubPhase"],
  );
  assert.equal(
    setup.rooms.getSnapshot("TEST24", players.host.session.playerId).log.some(
      (entry) =>
        entry.includes(currentSlot.roomId) ||
        entry.includes(targetSlot.shadowId) ||
        entry.includes("Diary Page 7"),
    ),
    false,
  );
  assert.equal(
    JSON.stringify(
      setup.rooms.getSnapshot("TEST24", players.host.session.playerId),
    ).includes("ST-DIARY-07"),
    false,
  );
});

test("Hako cannot preview disconnected rooms and can move through fixed stairs", () => {
  const setup = createManagerWithStoryState();
  const players = createThreePlayerRoom(setup.rooms);
  setup.rooms.startGame("TEST24", players.host.session.playerId);
  const story = setup.getStory();
  const originalHakoSlot = setup
    .getBoard()
    .shadowSlots.find((slot) =>
      story.slots[slot.shadowId]?.includes("ST-HAKO-01"),
    );
  const hallSlot = setup
    .getBoard()
    .shadowSlots.find((slot) => slot.roomId === "1f-hall");
  const targetSlot = setup
    .getBoard()
    .shadowSlots.find((slot) => slot.roomId === "2f-hall");
  assert.ok(originalHakoSlot);
  assert.ok(hallSlot);
  assert.ok(targetSlot);
  story.slots[originalHakoSlot.shadowId] =
    story.slots[originalHakoSlot.shadowId]?.filter(
      (tileId) => tileId !== "ST-HAKO-01",
    ) ?? [];
  story.slots[hallSlot.shadowId] = ["ST-HAKO-01"];
  story.hakoShadowId = hallSlot.shadowId;
  setup.getBoard().hakoRoomId = "1f-hall";
  enterHakoTurn(setup.rooms, players.host, players.second);
  advanceHakoToMove(
    setup.rooms,
    players.third.session.playerId,
    "stairs-hako",
  );

  setup.rooms.previewHakoMove(
    "TEST24",
    players.third.session.playerId,
    "2f-hall",
  );
  setup.rooms.performAction("TEST24", players.third.session.playerId, {
    type: "hako.move",
    roomId: "2f-hall",
    shadowId: targetSlot.shadowId,
    flipFaceDown: [],
    actionId: "hako-stairs-move-001",
  });
  assert.equal(setup.getBoard().hakoRoomId, "2f-hall");
  assert.equal(story.hakoShadowId, targetSlot.shadowId);

  story.hakoMoveUsed = false;
  story.hakoMovesUsed = 0;
  story.hakoMoveFinished = false;
  assert.throws(
    () =>
      setup.rooms.previewHakoMove(
        "TEST24",
        players.third.session.playerId,
        "basement",
      ),
    (error: unknown) =>
      error instanceof RuleError &&
      error.code === "ENEMY_ROOM_NOT_CONNECTED",
  );
});

test("Hako move cannot run during a visitor turn or for a visitor player", () => {
  const { rooms, host } = createThreePlayerRoom();
  rooms.startGame("TEST24", host.session.playerId);
  assert.throws(
    () =>
      rooms.performAction("TEST24", host.session.playerId, {
        type: "hako.move",
        roomId: "1f-hall",
        shadowId: "1f-hall-shadow-1",
        flipFaceDown: [],
        actionId: "hako-out-of-turn-001",
      }),
    (error: unknown) =>
      error instanceof RuleError && error.code === "INVALID_PHASE",
  );
});

test("a visitor cannot move the Hako even during the Hako turn", () => {
  const { rooms, host, second, third } = createThreePlayerRoom();
  rooms.startGame("TEST24", host.session.playerId);
  enterHakoTurn(rooms, host, second);
  advanceHakoToMove(rooms, third.session.playerId, "decline-hako");
  const hakoState = rooms.getSnapshot(
    "TEST24",
    third.session.playerId,
  ).hakoOnnaState;
  assert.ok(hakoState);
  assert.throws(
    () =>
      rooms.performAction("TEST24", host.session.playerId, {
        type: "hako.move",
        roomId: hakoState.currentRoomId,
        shadowId: hakoState.currentShadowId,
        flipFaceDown: [],
        actionId: "visitor-hako-move-001",
      }),
    (error: unknown) =>
      error instanceof RuleError && error.code === "NOT_HAKO_ONNA",
  );
});

test("Hako may decline moving, then the visitor turn and noise reset continue", () => {
  const { rooms, host, second, third } = createThreePlayerRoom();
  rooms.startGame("TEST24", host.session.playerId);
  enterHakoTurn(rooms, host, second);
  advanceHakoToMove(rooms, third.session.playerId, "decline-hako");
  const hakoState = rooms.getSnapshot(
    "TEST24",
    third.session.playerId,
  ).hakoOnnaState;
  assert.ok(hakoState);
  rooms.previewHakoMove(
    "TEST24",
    third.session.playerId,
    hakoState.currentRoomId,
  );
  const ended = endHakoTurnAfterMove(
    rooms,
    third.session.playerId,
    "hako-decline-move",
  );

  assert.equal(ended.snapshot.game?.phase, "VISITOR_NOISE_STEP");
  assert.equal(ended.snapshot.game?.noise.round, 2);
  assert.equal(ended.snapshot.hakoOnnaState, null);
  assert.equal(
    rooms.getSnapshot("TEST24", host.session.playerId).you.canAct,
    true,
  );
  assert.equal(
    rooms.getSnapshot("TEST24", host.session.playerId).game?.actorId,
    host.session.playerId,
  );
});

test("Hako movement synchronizes Safe into LOCATION and preserves Key Ring", () => {
  const setup = createManagerWithStoryState();
  const players = createThreePlayerRoom(setup.rooms);
  setup.rooms.startGame("TEST24", players.host.session.playerId);
  enterHakoTurn(setup.rooms, players.host, players.second);
  advanceHakoToMove(
    setup.rooms,
    players.third.session.playerId,
    "safe-hako",
  );
  const story = setup.getStory();
  const safeShadowId = story.safeShadowId;
  assert.ok(safeShadowId);
  story.safeOpened = true;
  story.carried[players.host.session.playerId] = ["ST-ITEM-04"];
  setup.rooms.previewHakoMove(
    "TEST24",
    players.third.session.playerId,
    "study",
  );
  setup.rooms.performAction("TEST24", players.third.session.playerId, {
    type: "hako.move",
    roomId: "study",
    shadowId: safeShadowId,
    flipFaceDown: [],
    actionId: "hako-safe-location-001",
  });

  assert.equal(story.safeShadowId, null);
  assert.equal(
    story.locationTiles.some((tile) => tile.tileId === "ST-ITEM-03"),
    true,
  );
  assert.deepEqual(story.carried[players.host.session.playerId], [
    "ST-ITEM-04",
  ]);
  assert.equal(
    story.slots[safeShadowId]?.includes("ST-ITEM-03"),
    false,
  );
  assert.equal(
    JSON.stringify(
      setup.rooms.getSnapshot("TEST24", players.second.session.playerId),
    ).includes("safeShadowId"),
    false,
  );
});

test("leaving a tile restores its face-down map state without losing the private preview", () => {
  const { rooms, host, second } = createThreePlayerRoom(
    createManagerWithHallTile("ST-COMBINATION-06"),
  );
  rooms.startGame("TEST24", host.session.playerId);
  rooms.performAction("TEST24", host.session.playerId, {
    type: "noise.flip",
    cardPosition: 0,
    actionId: "leave-noise-001",
  });
  const before = rooms.getSnapshot("TEST24", host.session.playerId);
  const hallShadow = before.board?.shadows.find(
    (shadow) => shadow.roomId === "1f-hall",
  );
  assert.ok(hallShadow);
  rooms.performAction("TEST24", host.session.playerId, {
    type: "shadow.peek",
    shadowId: hallShadow.shadowId,
    actionId: "leave-peek-001",
  });
  const left = rooms.performAction("TEST24", host.session.playerId, {
    type: "shadow.leave",
    actionId: "leave-tile-001",
  });

  assert.equal(left.snapshot.lastPeek?.tiles[0]?.id, "ST-COMBINATION-06");
  assert.deepEqual(left.snapshot.yourTiles, []);
  assert.equal(
    left.snapshot.board?.shadows.find(
      (shadow) => shadow.shadowId === hallShadow.shadowId,
    )?.faceUp,
    false,
  );
  assert.equal(
    JSON.stringify(rooms.getSnapshot("TEST24", second.session.playerId)).includes(
      "ST-COMBINATION-06",
    ),
    false,
  );
});

test("correct Safe attempt grants private Key Ring and is idempotent", () => {
  const { rooms, getStory } = createManagerWithStoryState((board) => {
    for (const playerId of Object.keys(board.positions)) {
      board.positions[playerId] = "study";
    }
  });
  const { host, second } = createThreePlayerRoom(rooms);
  rooms.startGame("TEST24", host.session.playerId);
  rooms.performAction("TEST24", host.session.playerId, {
    type: "noise.flip",
    cardPosition: 0,
    actionId: "safe-noise-ok-001",
  });
  const safeShadowId = getStory().safeShadowId;
  assert.ok(safeShadowId);
  const peeked = rooms.performAction("TEST24", host.session.playerId, {
    type: "shadow.peek",
    shadowId: safeShadowId,
    actionId: "safe-peek-ok-001",
  });
  assert.equal(peeked.snapshot.lastPeek?.outcome, "safe");
  assert.deepEqual(peeked.snapshot.safeAttempt, {
    shadowId: safeShadowId,
  });
  assert.deepEqual(peeked.snapshot.game?.allowedActions, [
    "safe.attempt",
    "turn.endVisitor",
  ]);

  const action: GameActionPayload = {
    type: "safe.attempt",
    shadowId: safeShadowId,
    numbers: [3, 1, 2],
    actionId: "safe-attempt-ok-001",
  };
  const opened = rooms.performAction(
    "TEST24",
    host.session.playerId,
    action,
  );
  const duplicate = rooms.performAction(
    "TEST24",
    host.session.playerId,
    action,
  );
  assert.equal(opened.duplicate, false);
  assert.equal(duplicate.duplicate, true);
  assert.equal(opened.snapshot.safeAttempt, null);
  assert.deepEqual(
    opened.snapshot.yourItems.map((tile) => tile.id),
    ["ST-ITEM-04"],
  );
  assert.equal(duplicate.snapshot.yourItems.length, 1);
  assert.match(opened.snapshot.lastPeek?.message ?? "", /Key Ring/);
  assert.equal(
    opened.snapshot.board?.shadows.find(
      (shadow) => shadow.shadowId === safeShadowId,
    )?.revealedTile?.displayName,
    "Safe",
  );

  const otherView = rooms.getSnapshot("TEST24", second.session.playerId);
  assert.deepEqual(otherView.yourItems, []);
  assert.equal(otherView.safeAttempt, null);
  assert.equal(JSON.stringify(otherView).includes("ST-ITEM-04"), false);
  assert.equal(JSON.stringify(otherView).includes("safeCombination"), false);

  const reconnected = rooms.reconnect(
    {
      roomCode: "TEST24",
      playerId: host.session.playerId,
      reconnectToken: host.session.reconnectToken,
    },
    "socket-1-safe-reconnected",
  );
  assert.deepEqual(
    reconnected.snapshot.yourItems.map((tile) => tile.id),
    ["ST-ITEM-04"],
  );
});

test("incorrect Safe attempt ends the turn, keeps Safe hidden and cannot retry", () => {
  const { rooms, getStory } = createManagerWithStoryState((board) => {
    for (const playerId of Object.keys(board.positions)) {
      board.positions[playerId] = "study";
    }
  });
  const { host, second } = createThreePlayerRoom(rooms);
  rooms.startGame("TEST24", host.session.playerId);
  rooms.performAction("TEST24", host.session.playerId, {
    type: "noise.flip",
    cardPosition: 0,
    actionId: "safe-noise-bad-001",
  });
  const safeShadowId = getStory().safeShadowId;
  assert.ok(safeShadowId);
  rooms.performAction("TEST24", host.session.playerId, {
    type: "shadow.peek",
    shadowId: safeShadowId,
    actionId: "safe-peek-bad-001",
  });
  const wrongAction: GameActionPayload = {
    type: "safe.attempt",
    shadowId: safeShadowId,
    numbers: [1, 2, 4],
    actionId: "safe-attempt-bad-001",
  };
  const wrong = rooms.performAction(
    "TEST24",
    host.session.playerId,
    wrongAction,
  );
  const duplicate = rooms.performAction(
    "TEST24",
    host.session.playerId,
    wrongAction,
  );

  assert.equal(wrong.duplicate, false);
  assert.equal(duplicate.duplicate, true);
  assert.equal(wrong.snapshot.safeAttempt, null);
  assert.deepEqual(wrong.snapshot.yourItems, []);
  assert.deepEqual(wrong.snapshot.game?.allowedActions, ["turn.endVisitor"]);
  assert.match(wrong.snapshot.lastPeek?.message ?? "", /本回合立即结束/);
  assert.equal(
    wrong.snapshot.board?.shadows.find(
      (shadow) => shadow.shadowId === safeShadowId,
    )?.faceUp,
    false,
  );
  assert.throws(
    () =>
      rooms.performAction("TEST24", host.session.playerId, {
        type: "safe.attempt",
        shadowId: safeShadowId,
        numbers: [1, 2, 3],
        actionId: "safe-attempt-retry-001",
      }),
    (error: unknown) =>
      error instanceof RuleError && error.code === "NO_PENDING_SAFE",
  );
  assert.equal(
    JSON.stringify(rooms.getSnapshot("TEST24", second.session.playerId)).includes(
      "ST-ITEM-03",
    ),
    false,
  );
});

test("only the current visitor in the Safe shadow room can attempt Safe", () => {
  const current = createManagerWithStoryState((board) => {
    for (const playerId of Object.keys(board.positions)) {
      board.positions[playerId] = "study";
    }
  });
  const currentRoom = createThreePlayerRoom(current.rooms);
  current.rooms.startGame("TEST24", currentRoom.host.session.playerId);
  current.rooms.performAction("TEST24", currentRoom.host.session.playerId, {
    type: "noise.flip",
    cardPosition: 0,
    actionId: "safe-current-noise-001",
  });
  const safeShadowId = current.getStory().safeShadowId;
  assert.ok(safeShadowId);
  current.rooms.performAction("TEST24", currentRoom.host.session.playerId, {
    type: "shadow.peek",
    shadowId: safeShadowId,
    actionId: "safe-current-peek-001",
  });
  assert.throws(
    () =>
      current.rooms.performAction(
        "TEST24",
        currentRoom.second.session.playerId,
        {
          type: "safe.attempt",
          shadowId: safeShadowId,
          numbers: [1, 2, 3],
          actionId: "safe-wrong-actor-001",
        },
      ),
    (error: unknown) =>
      error instanceof RuleError && error.code === "NOT_CURRENT_VISITOR",
  );

  const wrongRoom = createManagerWithStoryState();
  const wrongRoomPlayers = createThreePlayerRoom(wrongRoom.rooms);
  wrongRoom.rooms.startGame(
    "TEST24",
    wrongRoomPlayers.host.session.playerId,
  );
  wrongRoom.rooms.performAction(
    "TEST24",
    wrongRoomPlayers.host.session.playerId,
    {
      type: "noise.flip",
      cardPosition: 0,
      actionId: "safe-room-noise-001",
    },
  );
  const story = wrongRoom.getStory();
  assert.ok(story.safeShadowId);
  const wrongRoomSafeShadowId = story.safeShadowId;
  story.pendingSafe = {
    playerId: wrongRoomPlayers.host.session.playerId,
    shadowId: wrongRoomSafeShadowId,
    portableTileIds: [],
    v13DiaryTileIds: [],
    result: {
      shadowId: wrongRoomSafeShadowId,
      tiles: [],
      results: [],
      enemyTileIds: [],
      enemyPlayerIds: [],
      diaryTileIds: [],
      safeTileIds: [],
      secretExitTileIds: [],
      bonesTileIds: [],
      portableTileIds: [],
      visitorsWinRoute: null,
      visitorDied: false,
      primaryOutcome: "safe",
      outcome: "safe",
      canTake: false,
      canLeave: false,
      message: "fixture",
    },
  };
  assert.throws(
    () =>
      wrongRoom.rooms.performAction(
        "TEST24",
        wrongRoomPlayers.host.session.playerId,
        {
          type: "safe.attempt",
          shadowId: wrongRoomSafeShadowId,
          numbers: [1, 2, 3],
          actionId: "safe-wrong-room-001",
        },
      ),
    (error: unknown) =>
      error instanceof RuleError && error.code === "SAFE_NOT_IN_ROOM",
  );
});

test("Secret Exit Peek wins only for the visitor holding Key Ring", () => {
  const withoutKey = createManagerWithStoryState();
  const noKeyPlayers = createThreePlayerRoom(withoutKey.rooms);
  withoutKey.rooms.startGame("TEST24", noKeyPlayers.host.session.playerId);
  const exitShadow = withoutKey
    .getBoard()
    .shadowSlots.find((slot) =>
      withoutKey.getStory().slots[slot.shadowId]?.includes("ST-ITEM-02"),
    );
  assert.ok(exitShadow);
  withoutKey.getBoard().positions[noKeyPlayers.host.session.playerId] =
    exitShadow.roomId;
  withoutKey.rooms.performAction(
    "TEST24",
    noKeyPlayers.host.session.playerId,
    {
      type: "noise.flip",
      cardPosition: 0,
      actionId: "exit-none-noise-001",
    },
  );
  const noKeyPeek = withoutKey.rooms.performAction(
    "TEST24",
    noKeyPlayers.host.session.playerId,
    {
      type: "shadow.peek",
      shadowId: exitShadow.shadowId,
      actionId: "exit-none-peek-001",
    },
  );
  assert.equal(noKeyPeek.snapshot.lastPeek?.outcome, "conditional");
  assert.equal(noKeyPeek.snapshot.game?.winner, null);
  assert.equal(
    JSON.stringify(
      withoutKey.rooms.getSnapshot(
        "TEST24",
        noKeyPlayers.second.session.playerId,
      ),
    ).includes("ST-ITEM-02"),
    false,
  );

  const withKey = createManagerWithStoryState();
  const keyPlayers = createThreePlayerRoom(withKey.rooms);
  withKey.rooms.startGame("TEST24", keyPlayers.host.session.playerId);
  const keyExitShadow = withKey
    .getBoard()
    .shadowSlots.find((slot) =>
      withKey.getStory().slots[slot.shadowId]?.includes("ST-ITEM-02"),
    );
  assert.ok(keyExitShadow);
  withKey.getBoard().positions[keyPlayers.host.session.playerId] =
    keyExitShadow.roomId;
  withKey.getStory().carried[keyPlayers.host.session.playerId] = [
    "ST-ITEM-04",
  ];
  withKey.rooms.performAction("TEST24", keyPlayers.host.session.playerId, {
    type: "noise.flip",
    cardPosition: 0,
    actionId: "exit-key-noise-001",
  });
  const won = withKey.rooms.performAction(
    "TEST24",
    keyPlayers.host.session.playerId,
    {
      type: "shadow.peek",
      shadowId: keyExitShadow.shadowId,
      actionId: "exit-key-peek-001",
    },
  );
  assert.equal(won.snapshot.game?.winner, "visitors");
  assert.equal(won.snapshot.game?.phase, "GAME_OVER");
  assert.equal(won.snapshot.game?.endReason, "visitors-escaped");
  assert.equal(won.snapshot.you.canAct, false);
  assert.deepEqual(won.snapshot.game?.allowedActions, []);
  assert.equal(
    won.snapshot.board?.shadows.find(
      (shadow) => shadow.shadowId === keyExitShadow.shadowId,
    )?.revealedTile?.displayName,
    "Secret Exit",
  );
  assert.throws(
    () =>
      withKey.rooms.performAction(
        "TEST24",
        keyPlayers.host.session.playerId,
        {
          type: "turn.endVisitor",
          actionId: "after-visitor-win-001",
        },
      ),
    (error: unknown) =>
      error instanceof RuleError && error.code === "GAME_OVER",
  );
  const reconnected = withKey.rooms.reconnect(
    {
      roomCode: "TEST24",
      playerId: keyPlayers.host.session.playerId,
      reconnectToken: keyPlayers.host.session.reconnectToken,
    },
    "socket-1-win",
  );
  assert.equal(reconnected.snapshot.game?.winner, "visitors");
});

test("Bones Peek wins only when the same visitor holds Doll Mary", () => {
  const setup = createManagerWithStoryState();
  const players = createThreePlayerRoom(setup.rooms);
  setup.rooms.startGame("TEST24", players.host.session.playerId);
  const bonesShadow = setup
    .getBoard()
    .shadowSlots.find((slot) =>
      setup.getStory().slots[slot.shadowId]?.includes("ST-ITEM-01"),
    );
  assert.ok(bonesShadow);
  setup.getBoard().positions[players.host.session.playerId] =
    bonesShadow.roomId;
  setup.getStory().carried[players.second.session.playerId] = ["ST-ITEM-05"];
  setup.rooms.performAction("TEST24", players.host.session.playerId, {
    type: "noise.flip",
    cardPosition: 0,
    actionId: "bones-other-doll-noise-001",
  });
  const otherDoll = setup.rooms.performAction(
    "TEST24",
    players.host.session.playerId,
    {
      type: "shadow.peek",
      shadowId: bonesShadow.shadowId,
      actionId: "bones-other-doll-peek-001",
    },
  );
  assert.equal(otherDoll.snapshot.lastPeek?.outcome, "conditional");
  assert.equal(otherDoll.snapshot.game?.winner, null);

  const withDoll = createManagerWithStoryState();
  const dollPlayers = createThreePlayerRoom(withDoll.rooms);
  withDoll.rooms.startGame("TEST24", dollPlayers.host.session.playerId);
  const winBonesShadow = withDoll
    .getBoard()
    .shadowSlots.find((slot) =>
      withDoll.getStory().slots[slot.shadowId]?.includes("ST-ITEM-01"),
    );
  assert.ok(winBonesShadow);
  withDoll.getBoard().positions[dollPlayers.host.session.playerId] =
    winBonesShadow.roomId;
  withDoll.getStory().carried[dollPlayers.host.session.playerId] = [
    "ST-ITEM-05",
  ];
  withDoll.rooms.performAction(
    "TEST24",
    dollPlayers.host.session.playerId,
    {
      type: "noise.flip",
      cardPosition: 0,
      actionId: "bones-same-doll-noise-001",
    },
  );
  const won = withDoll.rooms.performAction(
    "TEST24",
    dollPlayers.host.session.playerId,
    {
      type: "shadow.peek",
      shadowId: winBonesShadow.shadowId,
      actionId: "bones-same-doll-peek-001",
    },
  );
  assert.equal(won.snapshot.game?.winner, "visitors");
  assert.equal(won.snapshot.game?.endReason, "hako-onna-given-rest");
  assert.match(won.snapshot.lastPeek?.message ?? "", /Doll Mary/);
});

test("a dying visitor publicly discards carried items before becoming Hakobito", () => {
  const setup = createManagerWithStoryState();
  const players = createThreePlayerRoom(setup.rooms);
  setup.rooms.startGame("TEST24", players.host.session.playerId);
  const hallShadow = setup
    .getBoard()
    .shadowSlots.find((slot) => slot.roomId === "1f-hall");
  assert.ok(hallShadow);
  setup.getStory().slots[hallShadow.shadowId] = ["ST-HAKO-01"];
  setup.getStory().carried[players.host.session.playerId] = ["ST-ITEM-05"];
  setup.rooms.performAction("TEST24", players.host.session.playerId, {
    type: "noise.flip",
    cardPosition: 0,
    actionId: "death-discard-noise-001",
  });
  const died = setup.rooms.performAction(
    "TEST24",
    players.host.session.playerId,
    {
      type: "shadow.peek",
      shadowId: hallShadow.shadowId,
      actionId: "death-discard-peek-001",
    },
  );
  assert.equal(died.snapshot.you.role, "hakobito");
  assert.deepEqual(died.snapshot.yourItems, []);
  assert.deepEqual(died.snapshot.yourTiles, []);
  const hakobito = setup.getStory().hakobitoByPlayer[
    players.host.session.playerId
  ];
  assert.ok(hakobito);
  assert.equal(hakobito.tileId, "ST-HAKOBITO-01");
  assert.equal(hakobito.shadowId, hallShadow.shadowId);
  assert.deepEqual(setup.getStory().slots[hallShadow.shadowId], [
    "ST-HAKO-01",
    "ST-HAKOBITO-01",
  ]);
  const duplicate = setup.rooms.performAction(
    "TEST24",
    players.host.session.playerId,
    {
      type: "shadow.peek",
      shadowId: hallShadow.shadowId,
      actionId: "death-discard-peek-001",
    },
  );
  assert.equal(duplicate.duplicate, true);
  assert.equal(
    Object.values(setup.getStory().slots)
      .flat()
      .filter((tileId) => tileId === "ST-HAKOBITO-01").length,
    1,
  );
  assert.equal(
    setup.rooms
      .getSnapshot("TEST24", players.second.session.playerId)
      .log.some((entry) => entry.includes("Doll Mary")),
    true,
  );
});

test("two visitor deaths create unique Hakobito slots and final death ends the game", () => {
  const setup = createManagerWithStoryState();
  const players = createThreePlayerRoom(setup.rooms);
  setup.rooms.startGame("TEST24", players.host.session.playerId);
  const hallShadow = setup
    .getBoard()
    .shadowSlots.find((slot) => slot.roomId === "1f-hall");
  assert.ok(hallShadow);
  setup.getStory().slots[hallShadow.shadowId] = ["ST-HAKO-01"];

  setup.rooms.performAction("TEST24", players.host.session.playerId, {
    type: "noise.flip",
    cardPosition: 0,
    actionId: "two-death-host-noise",
  });
  setup.rooms.performAction("TEST24", players.host.session.playerId, {
    type: "shadow.peek",
    shadowId: hallShadow.shadowId,
    actionId: "two-death-host-peek",
  });
  const secondDeath = setup.rooms.performAction(
    "TEST24",
    players.second.session.playerId,
    {
      type: "noise.flip",
      cardPosition: 1,
      actionId: "two-death-second-noise",
    },
  );
  assert.equal(secondDeath.snapshot.game?.phase, "VISITOR_MAIN_ACTION");
  const ended = setup.rooms.performAction(
    "TEST24",
    players.second.session.playerId,
    {
      type: "shadow.peek",
      shadowId: hallShadow.shadowId,
      actionId: "two-death-second-peek",
    },
  );

  assert.equal(ended.snapshot.game?.phase, "GAME_OVER");
  assert.equal(ended.snapshot.game?.winner, "hako-onna");
  assert.equal(
    setup.getStory().hakobitoByPlayer[players.host.session.playerId]?.tileId,
    "ST-HAKOBITO-01",
  );
  assert.equal(
    setup.getStory().hakobitoByPlayer[players.second.session.playerId]?.tileId,
    "ST-HAKOBITO-02",
  );
  assert.deepEqual(setup.getStory().slots[hallShadow.shadowId], [
    "ST-HAKO-01",
    "ST-HAKOBITO-01",
    "ST-HAKOBITO-02",
  ]);
  for (const [playerId, suffix] of [
    [players.host.session.playerId, "host"],
    [players.second.session.playerId, "second"],
    [players.third.session.playerId, "hako"],
  ] as const) {
    assert.throws(
      () =>
        setup.rooms.performAction("TEST24", playerId, {
          type: playerId === players.third.session.playerId
            ? "turn.endHakoOnna"
            : "hakobito.finish",
          actionId: `after-game-over-${suffix}`,
        }),
      (error: unknown) =>
        error instanceof RuleError && error.code === "GAME_OVER",
    );
  }
});

test("Hakobito moves privately during Hako turn, survives reconnect, and blocks Hako end", () => {
  const setup = createManagerWithStoryState();
  const players = createThreePlayerRoom(setup.rooms);
  setup.rooms.startGame("TEST24", players.host.session.playerId);
  const hallShadow = setup
    .getBoard()
    .shadowSlots.find((slot) => slot.roomId === "1f-hall");
  assert.ok(hallShadow);
  setup.getStory().slots[hallShadow.shadowId] = ["ST-HAKO-01"];
  setup.rooms.performAction("TEST24", players.host.session.playerId, {
    type: "noise.flip",
    cardPosition: 0,
    actionId: "hako-hakobito-death-noise",
  });
  setup.rooms.performAction("TEST24", players.host.session.playerId, {
    type: "shadow.peek",
    shadowId: hallShadow.shadowId,
    actionId: "hako-hakobito-death-peek",
  });
  triggerHakoTurnForVisitor(
    setup.rooms,
    players.second.session.playerId,
  );
  advanceHakoToMove(
    setup.rooms,
    players.third.session.playerId,
    "hakobito-move-hako",
  );

  const hostView = setup.rooms.getSnapshot(
    "TEST24",
    players.host.session.playerId,
  );
  const hakoView = setup.rooms.getSnapshot(
    "TEST24",
    players.third.session.playerId,
  );
  const secondView = setup.rooms.getSnapshot(
    "TEST24",
    players.second.session.playerId,
  );
  assert.ok(hostView.hakobitoState);
  assert.equal(hostView.hakobitoState.tileId, "ST-HAKOBITO-01");
  assert.equal(hostView.you.canAct, true);
  assert.ok(hostView.game?.allowedActions.includes("hakobito.move"));
  assert.equal(hostView.hakoOnnaState, null);
  assert.ok(hakoView.hakoOnnaState);
  assert.equal(hakoView.hakobitoState, null);
  assert.equal(secondView.hakobitoState, null);
  assert.equal(secondView.hakoOnnaState, null);
  assert.deepEqual(secondView.game?.allowedActions, []);
  assert.equal(
    JSON.stringify(hakoView).includes("ST-HAKOBITO-01"),
    false,
  );
  assert.throws(
    () =>
      setup.rooms.previewHakobitoMove(
        "TEST24",
        players.third.session.playerId,
        "1f-hall",
      ),
    (error: unknown) =>
      error instanceof RuleError && error.code === "NOT_HAKOBITO",
  );
  assert.throws(
    () =>
      setup.rooms.performAction(
        "TEST24",
        players.third.session.playerId,
        {
          type: "hakobito.move",
          roomId: "1f-hall",
          shadowId: hallShadow.shadowId,
          flipFaceDown: [],
          actionId: "hako-fake-hakobito-move",
        },
      ),
    (error: unknown) =>
      error instanceof RuleError && error.code === "NOT_HAKOBITO",
  );
  assert.throws(
    () =>
      setup.rooms.performAction("TEST24", players.third.session.playerId, {
        type: "turn.endHakoOnna",
        actionId: "hako-blocked-by-hakobito",
      }),
    (error: unknown) =>
      error instanceof RuleError &&
      error.code === "HAKOBITO_ACTION_PENDING",
  );

  const preview = setup.rooms.previewHakobitoMove(
    "TEST24",
    players.host.session.playerId,
    "2f-hall",
  );
  assert.equal(preview.roomId, "2f-hall");
  assert.deepEqual(
    preview.shadows.map((shadow) =>
      shadow.tiles.map((tile) => tile.id),
    ),
    setup
      .getBoard()
      .shadowSlots.filter((slot) => slot.roomId === "2f-hall")
      .map((slot) => setup.getStory().slots[slot.shadowId] ?? []),
  );
  const reconnected = setup.rooms.reconnect(
    {
      roomCode: "TEST24",
      playerId: players.host.session.playerId,
      reconnectToken: players.host.session.reconnectToken,
    },
    "socket-1-hakobito-preview",
  );
  assert.equal(reconnected.snapshot.hakobitoState?.preview?.roomId, "2f-hall");
  const targetShadow = setup
    .getBoard()
    .shadowSlots.find((slot) => slot.roomId === "2f-hall");
  assert.ok(targetShadow);
  const action: GameActionPayload = {
    type: "hakobito.move",
    roomId: "2f-hall",
    shadowId: targetShadow.shadowId,
    flipFaceDown: [],
    actionId: "hakobito-stairs-move-001",
  };
  const moved = setup.rooms.performAction(
    "TEST24",
    players.host.session.playerId,
    action,
  );
  const duplicate = setup.rooms.performAction(
    "TEST24",
    players.host.session.playerId,
    action,
  );
  assert.equal(moved.duplicate, false);
  assert.equal(duplicate.duplicate, true);
  assert.equal(
    setup.getStory().hakobitoByPlayer[
      players.host.session.playerId
    ]?.shadowId,
    targetShadow.shadowId,
  );
  assert.equal(reconnected.snapshot.hakobitoState?.moveUsed, false);
  assert.deepEqual(
    setup.rooms.getSnapshot(
      "TEST24",
      players.host.session.playerId,
    ).hakobitoState?.allowedActions,
    [],
  );
  assert.equal(
    setup.rooms.getSnapshot(
      "TEST24",
      players.third.session.playerId,
    ).hakoOnnaState?.allHakobitoReady,
    true,
  );
  const ended = endHakoTurnAfterMove(
    setup.rooms,
    players.third.session.playerId,
    "hako-end-after-hakobito",
  );
  assert.equal(ended.snapshot.game?.phase, "VISITOR_NOISE_STEP");
});

test("a Hakobito can explicitly decline moving and then Hako can end", () => {
  const setup = createManagerWithStoryState();
  const players = createThreePlayerRoom(setup.rooms);
  setup.rooms.startGame("TEST24", players.host.session.playerId);
  const hallShadow = setup
    .getBoard()
    .shadowSlots.find((slot) => slot.roomId === "1f-hall");
  assert.ok(hallShadow);
  setup.getStory().slots[hallShadow.shadowId] = ["ST-HAKO-01"];
  setup.rooms.performAction("TEST24", players.host.session.playerId, {
    type: "noise.flip",
    cardPosition: 0,
    actionId: "decline-hakobito-death-noise",
  });
  setup.rooms.performAction("TEST24", players.host.session.playerId, {
    type: "shadow.peek",
    shadowId: hallShadow.shadowId,
    actionId: "decline-hakobito-death-peek",
  });
  triggerHakoTurnForVisitor(
    setup.rooms,
    players.second.session.playerId,
  );
  advanceHakoToMove(
    setup.rooms,
    players.third.session.playerId,
    "decline-hakobito-hako",
  );
  const finished = setup.rooms.performAction(
    "TEST24",
    players.host.session.playerId,
    {
      type: "hakobito.finish",
      actionId: "decline-hakobito-finish",
    },
  );
  const duplicate = setup.rooms.performAction(
    "TEST24",
    players.host.session.playerId,
    {
      type: "hakobito.finish",
      actionId: "decline-hakobito-finish",
    },
  );
  assert.equal(finished.duplicate, false);
  assert.equal(duplicate.duplicate, true);
  assert.equal(finished.snapshot.hakobitoState?.ready, true);
  assert.equal(finished.snapshot.hakobitoState?.moveUsed, false);
  endHakoTurnAfterMove(
    setup.rooms,
    players.third.session.playerId,
    "end-after-decline",
  );
});

test("two Hakobito control only their own tile and maintain separate locations", () => {
  const setup = createManagerWithStoryState();
  const players = createFourPlayerRoom(setup.rooms);
  setup.rooms.startGame("TEST24", players.host.session.playerId);
  const hallShadow = setup
    .getBoard()
    .shadowSlots.find((slot) => slot.roomId === "1f-hall");
  assert.ok(hallShadow);
  setup.getStory().slots[hallShadow.shadowId] = ["ST-HAKO-01"];
  setup.rooms.performAction("TEST24", players.host.session.playerId, {
    type: "noise.flip",
    cardPosition: 0,
    actionId: "multi-hakobito-host-noise",
  });
  setup.rooms.performAction("TEST24", players.host.session.playerId, {
    type: "shadow.peek",
    shadowId: hallShadow.shadowId,
    actionId: "multi-hakobito-host-peek",
  });
  setup.rooms.performAction("TEST24", players.second.session.playerId, {
    type: "noise.flip",
    cardPosition: 1,
    actionId: "multi-hakobito-second-noise",
  });
  setup.rooms.performAction("TEST24", players.second.session.playerId, {
    type: "shadow.peek",
    shadowId: hallShadow.shadowId,
    actionId: "multi-hakobito-second-peek",
  });
  triggerHakoTurnForVisitor(
    setup.rooms,
    players.fourth.session.playerId,
  );
  advanceHakoToMove(
    setup.rooms,
    players.third.session.playerId,
    "multi-hakobito-hako",
  );

  const firstView = setup.rooms.getSnapshot(
    "TEST24",
    players.host.session.playerId,
  );
  const secondView = setup.rooms.getSnapshot(
    "TEST24",
    players.second.session.playerId,
  );
  const hakoView = setup.rooms.getSnapshot(
    "TEST24",
    players.third.session.playerId,
  );
  assert.equal(firstView.hakobitoState?.tileId, "ST-HAKOBITO-01");
  assert.equal(secondView.hakobitoState?.tileId, "ST-HAKOBITO-02");
  assert.equal(hakoView.hakobitoState, null);
  assert.equal(
    JSON.stringify(hakoView).includes("ST-HAKOBITO-01"),
    false,
  );

  const targetRoomId = "2f-hall";
  const targetShadow = setup
    .getBoard()
    .shadowSlots.find((slot) => slot.roomId === targetRoomId);
  assert.ok(targetShadow);
  setup.rooms.previewHakobitoMove(
    "TEST24",
    players.host.session.playerId,
    targetRoomId,
  );
  setup.rooms.performAction("TEST24", players.host.session.playerId, {
    type: "hakobito.move",
    roomId: targetRoomId,
    shadowId: targetShadow.shadowId,
    flipFaceDown: [],
    actionId: "multi-hakobito-first-move",
  });
  assert.equal(
    setup.getStory().hakobitoByPlayer[
      players.second.session.playerId
    ]?.shadowId,
    hallShadow.shadowId,
  );
  assert.equal(
    setup.rooms.getSnapshot(
      "TEST24",
      players.second.session.playerId,
    ).hakobitoState?.currentShadowId,
    hallShadow.shadowId,
  );
  assert.throws(
    () =>
      setup.rooms.performAction("TEST24", players.third.session.playerId, {
        type: "turn.endHakoOnna",
        actionId: "multi-hakobito-early-hako-end",
      }),
    (error: unknown) =>
      error instanceof RuleError &&
      error.code === "HAKOBITO_ACTION_PENDING",
  );
  setup.rooms.performAction("TEST24", players.second.session.playerId, {
    type: "hakobito.finish",
    actionId: "multi-hakobito-second-finish",
  });
});

test("all three dangerous items use the server weakness mapping to defeat Hako Onna", () => {
  const mappings = [
    ["ST-ITEM-08", "ST-WEAKNESS-01"],
    ["ST-ITEM-09", "ST-WEAKNESS-02"],
    ["ST-ITEM-10", "ST-WEAKNESS-03"],
  ] as const;

  for (const [itemId, weaknessId] of mappings) {
    const setup = createManagerWithStoryState();
    const players = createThreePlayerRoom(setup.rooms);
    setup.rooms.startGame("TEST24", players.host.session.playerId);
    const hallShadow = setup
      .getBoard()
      .shadowSlots.find((slot) => slot.roomId === "1f-hall");
    assert.ok(hallShadow);
    setup.getStory().slots[hallShadow.shadowId] = ["ST-HAKO-01"];
    setup.getStory().weaknessTileId = weaknessId;
    setup.getStory().carried[players.host.session.playerId] = [itemId];
    setup.rooms.performAction("TEST24", players.host.session.playerId, {
      type: "noise.flip",
      cardPosition: 0,
      actionId: `danger-correct-noise-${itemId}`,
    });

    const action: GameActionPayload = {
      type: "item.useDangerous",
      itemId,
      shadowId: hallShadow.shadowId,
      actionId: `danger-correct-use-${itemId}`,
    };
    const won = setup.rooms.performAction(
      "TEST24",
      players.host.session.playerId,
      action,
    );
    assert.equal(won.snapshot.game?.phase, "GAME_OVER");
    assert.equal(won.snapshot.game?.winner, "visitors");
    assert.equal(won.snapshot.game?.endReason, "hako-onna-defeated");
    assert.equal(won.snapshot.lastDangerousItemUse?.outcome, "hako-defeated");
    assert.equal(won.snapshot.yourItems.some((tile) => tile.id === itemId), false);
    const duplicate = setup.rooms.performAction(
      "TEST24",
      players.host.session.playerId,
      action,
    );
    assert.equal(duplicate.duplicate, true);
    assert.equal(duplicate.snapshot.game?.winner, "visitors");

    const otherView = setup.rooms.getSnapshot(
      "TEST24",
      players.second.session.playerId,
    );
    const serializedOther = JSON.stringify(otherView);
    assert.equal(serializedOther.includes(weaknessId), false);
    assert.equal(serializedOther.includes(itemId), false);
    assert.equal(otherView.lastDangerousItemUse, null);
    assert.throws(
      () =>
        setup.rooms.performAction("TEST24", players.third.session.playerId, {
          type: "turn.endHakoOnna",
          actionId: `danger-after-win-${itemId}`,
        }),
      (error: unknown) =>
        error instanceof RuleError && error.code === "GAME_OVER",
    );
  }
});

test("a wrong weakness kills and converts the current visitor without repeating", () => {
  const setup = createManagerWithStoryState();
  const players = createThreePlayerRoom(setup.rooms);
  setup.rooms.startGame("TEST24", players.host.session.playerId);
  const hallShadow = setup
    .getBoard()
    .shadowSlots.find((slot) => slot.roomId === "1f-hall");
  assert.ok(hallShadow);
  setup.getStory().slots[hallShadow.shadowId] = ["ST-HAKO-01"];
  setup.getStory().weaknessTileId = "ST-WEAKNESS-01";
  setup.getStory().carried[players.host.session.playerId] = [
    "ST-ITEM-09",
    "ST-ITEM-05",
  ];
  setup.rooms.performAction("TEST24", players.host.session.playerId, {
    type: "noise.flip",
    cardPosition: 0,
    actionId: "danger-wrong-noise-001",
  });
  const action: GameActionPayload = {
    type: "item.useDangerous",
    itemId: "ST-ITEM-09",
    shadowId: hallShadow.shadowId,
    actionId: "danger-wrong-use-001",
  };
  const died = setup.rooms.performAction(
    "TEST24",
    players.host.session.playerId,
    action,
  );

  assert.equal(died.snapshot.game?.phase, "VISITOR_NOISE_STEP");
  assert.equal(died.snapshot.you.role, "hakobito");
  assert.deepEqual(died.snapshot.yourItems, []);
  assert.equal(died.snapshot.lastDangerousItemUse?.outcome, "wrong-weakness");
  assert.equal(
    setup.getStory().hakobitoByPlayer[players.host.session.playerId]?.shadowId,
    hallShadow.shadowId,
  );
  assert.deepEqual(setup.getStory().slots[hallShadow.shadowId], [
    "ST-HAKO-01",
    "ST-HAKOBITO-01",
  ]);
  assert.equal(
    setup.getStory().slots[hallShadow.shadowId]?.includes("ST-ITEM-09"),
    false,
  );
  assert.equal(
    setup
      .getStory()
      .carried[players.host.session.playerId]
      ?.includes("ST-ITEM-09") ?? false,
    false,
  );
  assert.equal(
    setup
      .getStory()
      .carried[players.host.session.playerId]
      ?.includes("ST-ITEM-05") ?? false,
    false,
  );
  const duplicate = setup.rooms.performAction(
    "TEST24",
    players.host.session.playerId,
    action,
  );
  assert.equal(duplicate.duplicate, true);
  assert.equal(
    Object.values(setup.getStory().slots)
      .flat()
      .filter((tileId) => tileId === "ST-HAKOBITO-01").length,
    1,
  );
  assert.equal(
    setup.rooms
      .getSnapshot("TEST24", players.second.session.playerId)
      .log.some((entry) => entry.includes("Doll Mary")),
    true,
  );
});

test("the last visitor dying from a wrong weakness gives Hako Onna the win", () => {
  const setup = createManagerWithStoryState();
  const players = createThreePlayerRoom(setup.rooms);
  setup.rooms.startGame("TEST24", players.host.session.playerId);
  const hallShadow = setup
    .getBoard()
    .shadowSlots.find((slot) => slot.roomId === "1f-hall");
  assert.ok(hallShadow);
  setup.getStory().slots[hallShadow.shadowId] = ["ST-HAKO-01"];
  setup.getStory().weaknessTileId = "ST-WEAKNESS-02";
  setup.getStory().carried[players.host.session.playerId] = ["ST-ITEM-08"];

  setup.rooms.performAction("TEST24", players.host.session.playerId, {
    type: "noise.flip",
    cardPosition: 0,
    actionId: "final-danger-host-noise",
  });
  setup.rooms.performAction("TEST24", players.host.session.playerId, {
    type: "item.useDangerous",
    itemId: "ST-ITEM-08",
    shadowId: hallShadow.shadowId,
    actionId: "final-danger-host-use",
  });

  // 后续分支单独验证失败死亡；这里先移除第一张 Hakobito，避免把测试目标变成 pending 叠放。
  setup.getStory().slots[hallShadow.shadowId] = ["ST-HAKO-01"];
  delete setup.getStory().hakobitoByPlayer[players.host.session.playerId];
  setup.getStory().carried[players.second.session.playerId] = ["ST-ITEM-10"];
  setup.rooms.performAction("TEST24", players.second.session.playerId, {
    type: "noise.flip",
    cardPosition: 1,
    actionId: "final-danger-second-noise",
  });
  const ended = setup.rooms.performAction(
    "TEST24",
    players.second.session.playerId,
    {
      type: "item.useDangerous",
      itemId: "ST-ITEM-10",
      shadowId: hallShadow.shadowId,
      actionId: "final-danger-second-use",
    },
  );

  assert.equal(ended.snapshot.game?.phase, "GAME_OVER");
  assert.equal(ended.snapshot.game?.winner, "hako-onna");
  assert.equal(ended.snapshot.game?.endReason, "all-visitors-dead");
  assert.deepEqual(ended.snapshot.game?.visitorOrder, []);
});

test("a dangerous item removes a non-Hako tile without an Empty replacement", () => {
  const setup = createManagerWithStoryState();
  const players = createThreePlayerRoom(setup.rooms);
  setup.rooms.startGame("TEST24", players.host.session.playerId);
  const hallShadow = setup
    .getBoard()
    .shadowSlots.find((slot) => slot.roomId === "1f-hall");
  assert.ok(hallShadow);
  setup.getStory().slots[hallShadow.shadowId] = ["ST-DIARY-06"];
  setup.getStory().faceUp[hallShadow.shadowId] = true;
  setup.getStory().carried[players.host.session.playerId] = ["ST-ITEM-08"];
  const emptyBefore = [...setup.getStory().emptyTileIds];
  setup.rooms.performAction("TEST24", players.host.session.playerId, {
    type: "noise.flip",
    cardPosition: 0,
    actionId: "danger-non-hako-noise",
  });
  const used = setup.rooms.performAction(
    "TEST24",
    players.host.session.playerId,
    {
      type: "item.useDangerous",
      itemId: "ST-ITEM-08",
      shadowId: hallShadow.shadowId,
      actionId: "danger-non-hako-use",
    },
  );

  assert.deepEqual(setup.getStory().slots[hallShadow.shadowId], []);
  assert.deepEqual(setup.getStory().emptyTileIds, emptyBefore);
  assert.equal(used.snapshot.board?.mainActionUsed, true);
  assert.deepEqual(used.snapshot.game?.allowedActions, ["turn.endVisitor"]);
  assert.deepEqual(used.snapshot.dangerousItemTargets, []);
  assert.equal(used.snapshot.lastDangerousItemUse?.outcome, "not-hako");
  assert.equal(used.snapshot.yourItems.length, 0);
});

test("dangerous-use validation is atomic for ownership, target room, and inconsistent Hakobito state", () => {
  const setup = createManagerWithStoryState();
  const players = createThreePlayerRoom(setup.rooms);
  setup.rooms.startGame("TEST24", players.host.session.playerId);
  const hallShadow = setup
    .getBoard()
    .shadowSlots.find((slot) => slot.roomId === "1f-hall");
  const studyShadow = setup
    .getBoard()
    .shadowSlots.find((slot) => slot.roomId === "study");
  assert.ok(hallShadow);
  assert.ok(studyShadow);
  setup.getStory().slots[hallShadow.shadowId] = [
    "ST-HAKO-01",
    "ST-HAKOBITO-02",
  ];
  setup.getStory().carried[players.second.session.playerId] = ["ST-ITEM-08"];
  setup.rooms.performAction("TEST24", players.host.session.playerId, {
    type: "noise.flip",
    cardPosition: 0,
    actionId: "danger-invalid-noise",
  });
  const before = JSON.stringify({
    slots: setup.getStory().slots,
    carried: setup.getStory().carried,
    emptyTileIds: setup.getStory().emptyTileIds,
  });

  assert.throws(
    () =>
      setup.rooms.performAction(
        "TEST24",
        players.host.session.playerId,
        {
          type: "item.useDangerous",
          itemId: "ST-ITEM-08",
          shadowId: hallShadow.shadowId,
          actionId: "danger-other-owner",
        },
      ),
    (error: unknown) =>
      error instanceof RuleError && error.code === "ITEM_NOT_CARRIED",
  );
  setup.getStory().carried[players.host.session.playerId] = ["ST-ITEM-08"];
  const afterOwnership = JSON.stringify({
    slots: setup.getStory().slots,
    carried: setup.getStory().carried,
    emptyTileIds: setup.getStory().emptyTileIds,
  });
  assert.throws(
    () =>
      setup.rooms.performAction(
        "TEST24",
        players.host.session.playerId,
        {
          type: "item.useDangerous",
          itemId: "ST-ITEM-08",
          shadowId: studyShadow.shadowId,
          actionId: "danger-wrong-room",
        },
      ),
    (error: unknown) =>
      error instanceof RuleError &&
      error.code === "DANGEROUS_TARGET_NOT_IN_ROOM",
  );
  assert.equal(
    JSON.stringify({
      slots: setup.getStory().slots,
      carried: setup.getStory().carried,
      emptyTileIds: setup.getStory().emptyTileIds,
    }),
    afterOwnership,
  );
  assert.throws(
    () =>
      setup.rooms.performAction(
        "TEST24",
        players.host.session.playerId,
        {
          type: "item.useDangerous",
          itemId: "ST-ITEM-08",
          shadowId: hallShadow.shadowId,
          actionId: "danger-stack-inconsistent",
        },
      ),
    (error: unknown) =>
      error instanceof RuleError &&
      error.code === "DANGEROUS_HAKOBITO_STATE_INCONSISTENT",
  );
  assert.deepEqual(setup.getStory().slots[hallShadow.shadowId], [
    "ST-HAKO-01",
    "ST-HAKOBITO-02",
  ]);
  assert.deepEqual(
    setup.getStory().carried[players.host.session.playerId],
    ["ST-ITEM-08"],
  );
  assert.equal(before.includes("danger-stack-inconsistent"), false);
});

test("removing the Safe with a dangerous item refreshes safeShadowId and keeps Key Ring state", () => {
  const setup = createManagerWithStoryState((board) => {
    for (const playerId of Object.keys(board.positions)) {
      board.positions[playerId] = "study";
    }
  });
  const players = createThreePlayerRoom(setup.rooms);
  setup.rooms.startGame("TEST24", players.host.session.playerId);
  const safeShadowId = setup.getStory().safeShadowId;
  assert.ok(safeShadowId);
  setup.getStory().safeOpened = true;
  setup.getStory().carried[players.host.session.playerId] = [
    "ST-ITEM-04",
    "ST-ITEM-10",
  ];
  setup.rooms.performAction("TEST24", players.host.session.playerId, {
    type: "noise.flip",
    cardPosition: 0,
    actionId: "danger-safe-noise",
  });
  setup.rooms.performAction("TEST24", players.host.session.playerId, {
    type: "item.useDangerous",
    itemId: "ST-ITEM-10",
    shadowId: safeShadowId,
    actionId: "danger-safe-use",
  });

  assert.equal(setup.getStory().safeShadowId, null);
  assert.equal(setup.getStory().safeOpened, true);
  assert.deepEqual(setup.getStory().carried[players.host.session.playerId], [
    "ST-ITEM-04",
  ]);
  assert.equal(
    setup.getStory().slots[safeShadowId]?.includes("ST-ITEM-03"),
    false,
  );
  assert.equal(
    setup.getStory().slots[safeShadowId]?.some((tileId) =>
      tileId.startsWith("ST-EMPTY-"),
    ),
    false,
  );
});

test("Made Noise without Fire Extinguisher proceeds directly to the Hako turn", () => {
  const { rooms, host, second, third } = createThreePlayerRoom();
  rooms.startGame("TEST24", host.session.playerId);
  const snapshot = enterHakoTurn(rooms, host, second);

  assert.equal(snapshot.game?.phase, "HAKO_TURN");
  assert.equal(snapshot.game?.pendingTrigger, "made-noise");
  assert.equal(snapshot.fireExtinguisherResponse, null);
  assert.ok(
    rooms.getSnapshot("TEST24", third.session.playerId).hakoOnnaState,
  );
  assert.equal(
    rooms.getSnapshot("TEST24", third.session.playerId).hakoOnnaState?.power
      .currentSubPhase,
    "SCREAM",
  );
  assert.equal(
    rooms.getSnapshot("TEST24", third.session.playerId).hakoOnnaState?.power
      .turnNumber,
    1,
  );
});

test("the Fire Extinguisher holder gets a private response while others only see waiting", () => {
  const setup = createManagerWithStoryState();
  const players = createThreePlayerRoom(setup.rooms);
  setup.rooms.startGame("TEST24", players.host.session.playerId);
  setup.getStory().carried[players.host.session.playerId] = ["ST-ITEM-06"];
  const snapshot = enterHakoTurn(
    setup.rooms,
    players.host,
    players.second,
  );
  const holderView = setup.rooms.getSnapshot(
    "TEST24",
    players.host.session.playerId,
  );
  const otherView = setup.rooms.getSnapshot(
    "TEST24",
    players.second.session.playerId,
  );
  const hakoView = setup.rooms.getSnapshot(
    "TEST24",
    players.third.session.playerId,
  );

  assert.equal(snapshot.game?.phase, "FIRE_EXTINGUISHER_RESPONSE");
  assert.equal(holderView.you.canAct, true);
  assert.deepEqual(holderView.fireExtinguisherResponse?.availableActions, [
    "fireExtinguisher.use",
    "fireExtinguisher.decline",
  ]);
  assert.equal(holderView.fireExtinguisherResponse?.canRespond, true);
  assert.deepEqual(holderView.game?.allowedActions, []);
  assert.equal(otherView.you.canAct, false);
  assert.equal(otherView.fireExtinguisherResponse?.canRespond, false);
  assert.deepEqual(otherView.fireExtinguisherResponse?.availableActions, []);
  assert.equal(otherView.game?.actorId, null);
  assert.deepEqual(otherView.game?.allowedActions, []);
  assert.equal(hakoView.fireExtinguisherResponse?.canRespond, false);
  assert.equal(hakoView.hakoOnnaState, null);
  assert.equal(
    JSON.stringify(otherView).includes("ST-ITEM-06"),
    false,
  );
  assert.equal(
    JSON.stringify(hakoView).includes("hakoShadowId"),
    false,
  );
  assert.equal(
    JSON.stringify(hakoView).includes("hakoRoomId"),
    false,
  );
  assert.throws(
    () =>
      setup.rooms.performAction(
        "TEST24",
        players.second.session.playerId,
        {
          type: "fireExtinguisher.use",
          actionId: "fire-wrong-holder",
        },
      ),
    (error: unknown) =>
      error instanceof RuleError &&
      error.code === "NOT_CURRENT_FIRE_EXTINGUISHER_RESPONDER",
  );
  assert.throws(
    () =>
      setup.rooms.performAction(
        "TEST24",
        players.third.session.playerId,
        {
          type: "fireExtinguisher.use",
          actionId: "fire-hako-forged-use",
        },
      ),
    (error: unknown) =>
      error instanceof RuleError &&
      error.code === "NOT_CURRENT_FIRE_EXTINGUISHER_RESPONDER",
  );
});

test("Fire Extinguisher cancels the Hako turn, resets noise, and resumes the same visitor", () => {
  const setup = createManagerWithStoryState();
  const players = createThreePlayerRoom(setup.rooms);
  setup.rooms.startGame("TEST24", players.host.session.playerId);
  setup.getStory().carried[players.host.session.playerId] = [
    "ST-ITEM-06",
    "ST-ITEM-05",
  ];
  enterHakoTurn(setup.rooms, players.host, players.second);
  const action: GameActionPayload = {
    type: "fireExtinguisher.use",
    actionId: "fire-use-once",
  };
  const used = setup.rooms.performAction(
    "TEST24",
    players.host.session.playerId,
    action,
  );

  assert.equal(used.snapshot.game?.phase, "VISITOR_NOISE_STEP");
  assert.equal(used.snapshot.game?.actorId, players.host.session.playerId);
  assert.equal(used.snapshot.game?.pendingTrigger, "none");
  assert.equal(used.snapshot.game?.noise.revealedTotal, 0);
  assert.equal(used.snapshot.game?.noise.round, 2);
  assert.equal(used.snapshot.fireExtinguisherResponse, null);
  assert.equal(
    used.snapshot.lastFireExtinguisherResult?.outcome,
    "cancelled-hako-turn",
  );
  assert.equal(
    used.snapshot.lastFireExtinguisherResult?.nextVisitorId,
    players.host.session.playerId,
  );
  assert.deepEqual(
    setup.getStory().carried[players.host.session.playerId],
    ["ST-ITEM-05"],
  );
  const duplicate = setup.rooms.performAction(
    "TEST24",
    players.host.session.playerId,
    action,
  );
  assert.equal(duplicate.duplicate, true);
  assert.deepEqual(
    setup.getStory().carried[players.host.session.playerId],
    ["ST-ITEM-05"],
  );
  assert.equal(
    setup.rooms
      .getSnapshot("TEST24", players.second.session.playerId)
      .lastFireExtinguisherResult?.outcome,
    "cancelled-hako-turn",
  );
  assert.equal(
    setup.rooms
      .getSnapshot("TEST24", players.second.session.playerId)
      .log.some((entry) => entry.includes("房主") && entry.includes("Fire")),
    false,
  );
});

test("declining Fire Extinguisher starts the Hako turn and preserves the item", () => {
  const setup = createManagerWithStoryState();
  const players = createThreePlayerRoom(setup.rooms);
  setup.rooms.startGame("TEST24", players.host.session.playerId);
  setup.getStory().carried[players.host.session.playerId] = ["ST-ITEM-06"];
  enterHakoTurn(setup.rooms, players.host, players.second);
  const declined = setup.rooms.performAction(
    "TEST24",
    players.host.session.playerId,
    {
      type: "fireExtinguisher.decline",
      actionId: "fire-decline-001",
    },
  );

  assert.equal(declined.snapshot.game?.phase, "HAKO_TURN");
  assert.equal(declined.snapshot.fireExtinguisherResponse, null);
  assert.deepEqual(
    setup.getStory().carried[players.host.session.playerId],
    ["ST-ITEM-06"],
  );
  assert.ok(
    setup.rooms.getSnapshot("TEST24", players.third.session.playerId)
      .hakoOnnaState,
  );
  assert.equal(
    setup.rooms.getSnapshot("TEST24", players.third.session.playerId)
      .hakoOnnaState?.power.currentSubPhase,
    "SCREAM",
  );
});

test("the Fire Extinguisher response survives reconnect and supports deterministic multiple holders", () => {
  const setup = createManagerWithStoryState();
  const players = createThreePlayerRoom(setup.rooms);
  setup.rooms.startGame("TEST24", players.host.session.playerId);
  setup.getStory().carried[players.host.session.playerId] = ["ST-ITEM-06"];
  setup.getStory().carried[players.second.session.playerId] = ["ST-ITEM-06"];
  enterHakoTurn(setup.rooms, players.host, players.second);

  setup.rooms.markDisconnected("socket-1");
  const resumedHost = setup.rooms.reconnect(
    {
      roomCode: "TEST24",
      playerId: players.host.session.playerId,
      reconnectToken: players.host.session.reconnectToken,
    },
    "socket-1-fire-resume",
  );
  assert.equal(
    resumedHost.snapshot.fireExtinguisherResponse?.canRespond,
    true,
  );
  const firstDeclined = setup.rooms.performAction(
    "TEST24",
    players.host.session.playerId,
    {
      type: "fireExtinguisher.decline",
      actionId: "fire-multi-decline-first",
    },
  );
  assert.equal(
    firstDeclined.snapshot.game?.phase,
    "FIRE_EXTINGUISHER_RESPONSE",
  );
  assert.equal(
    setup.rooms.getSnapshot("TEST24", players.second.session.playerId)
      .fireExtinguisherResponse?.canRespond,
    true,
  );

  setup.rooms.markDisconnected("socket-2");
  const resumedSecond = setup.rooms.reconnect(
    {
      roomCode: "TEST24",
      playerId: players.second.session.playerId,
      reconnectToken: players.second.session.reconnectToken,
    },
    "socket-2-fire-resume",
  );
  assert.equal(
    resumedSecond.snapshot.fireExtinguisherResponse?.canRespond,
    true,
  );
  const used = setup.rooms.performAction(
    "TEST24",
    players.second.session.playerId,
    {
      type: "fireExtinguisher.use",
      actionId: "fire-multi-use-second",
    },
  );
  assert.equal(used.snapshot.game?.phase, "VISITOR_NOISE_STEP");
  assert.equal(
    used.snapshot.lastFireExtinguisherResult?.nextVisitorId,
    players.host.session.playerId,
  );
});

test("Time Overdue never opens the Fire Extinguisher response", () => {
  const setup = createManagerWithStoryState();
  const players = createThreePlayerRoom(setup.rooms);
  setup.rooms.startGame("TEST24", players.host.session.playerId);
  setup.getStory().carried[players.host.session.playerId] = ["ST-ITEM-06"];
  const passes = [
    [players.host.session.playerId, 0],
    [players.second.session.playerId, 1],
    [players.host.session.playerId, 2],
    [players.second.session.playerId, 3],
  ] as const;
  for (const [playerId, cardPosition] of passes) {
    setup.rooms.performAction("TEST24", playerId, {
      type: "noise.pass",
      cardPosition,
      actionId: `fire-time-overdue-pass-${cardPosition}`,
    });
  }
  const fifth = setup.rooms.performAction(
    "TEST24",
    players.host.session.playerId,
    {
      type: "noise.pass",
      cardPosition: 4,
      actionId: "fire-time-overdue-fifth",
    },
  );

  assert.equal(fifth.snapshot.game?.phase, "HAKO_TURN");
  assert.equal(fifth.snapshot.fireExtinguisherResponse, null);
  assert.equal(fifth.snapshot.lastFireExtinguisherResult, null);
});

test("P05 triggers automatically after Made Noise and preserves its Set Power slot", () => {
  const setup = createManagerWithPowers();
  const players = createThreePlayerRoom(setup.rooms);
  setup.rooms.startGame("TEST24", players.host.session.playerId);
  const { board, powers, hallShadow } = configureP05(setup);
  board.positions[players.host.session.playerId] = "1f-hall";
  board.positions[players.second.session.playerId] = "kitchen";
  const beforeNoise = setup.rooms.getSnapshot(
    "TEST24",
    players.host.session.playerId,
  );
  assert.equal(beforeNoise.hakoOnnaState, null);
  assert.equal(JSON.stringify(beforeNoise).includes("hakoShadowId"), false);
  assert.equal(JSON.stringify(beforeNoise).includes("hakoRoomId"), false);
  assert.equal(JSON.stringify(beforeNoise).includes("ST-HAKO-01"), false);

  const snapshot = enterHakoTurn(
    setup.rooms,
    players.host,
    players.second,
  );

  assert.equal(snapshot.game?.phase, "HAKO_TURN");
  assert.deepEqual(
    snapshot.lastPowerInterruptResult?.victimPlayerIds,
    [players.host.session.playerId],
  );
  assert.equal(
    snapshot.lastPowerInterruptResult?.revealedEnemies[0]?.tile.id,
    "ST-HAKO-01",
  );
  assert.equal(
    setup.getStory().slots[hallShadow.shadowId]?.includes("ST-HAKO-01"),
    true,
  );
  assert.equal(setup.getStory().faceUp[hallShadow.shadowId], false);
  assert.equal(
    JSON.stringify(snapshot.log).includes(hallShadow.shadowId),
    false,
  );
  assert.deepEqual(powers.setPowers, { left: "P05", right: null });
  assert.equal(
    setup.rooms.getSnapshot(
      "TEST24",
      players.third.session.playerId,
    ).hakoOnnaState?.power.activatedPowerIds.includes("P05"),
    false,
  );
  assert.equal(
    setup.rooms.getSnapshot(
      "TEST24",
      players.host.session.playerId,
    ).lastPowerInterruptResult?.kind,
    "P05_IMMEDIATELY_BEHIND_YOU",
  );
});

test("Fire Extinguisher suppresses P05 and leaves it set face down", () => {
  const setup = createManagerWithPowers();
  const players = createThreePlayerRoom(setup.rooms);
  setup.rooms.startGame("TEST24", players.host.session.playerId);
  configureP05(setup);
  setup.getStory().carried[players.host.session.playerId] = ["ST-ITEM-06"];
  setup.getBoard().positions[players.second.session.playerId] = "kitchen";

  enterHakoTurn(setup.rooms, players.host, players.second);
  const used = setup.rooms.performAction(
    "TEST24",
    players.host.session.playerId,
    {
      type: "fireExtinguisher.use",
      actionId: "p05-fire-use",
    },
  );

  assert.equal(used.snapshot.game?.phase, "VISITOR_NOISE_STEP");
  assert.equal(used.snapshot.lastPowerInterruptResult, null);
  assert.deepEqual(setup.getPowers().setPowers, {
    left: "P05",
    right: null,
  });
  assert.equal(
    setup.getStory().hakobitoByPlayer[players.host.session.playerId],
    undefined,
  );
});

test("declining the final Fire Extinguisher holder resolves P05 exactly once", () => {
  const setup = createManagerWithPowers();
  const players = createThreePlayerRoom(setup.rooms);
  setup.rooms.startGame("TEST24", players.host.session.playerId);
  configureP05(setup);
  setup.getStory().carried[players.host.session.playerId] = ["ST-ITEM-06"];
  setup.getBoard().positions[players.second.session.playerId] = "kitchen";

  enterHakoTurn(setup.rooms, players.host, players.second);
  const action: GameActionPayload = {
    type: "fireExtinguisher.decline",
    actionId: "p05-fire-decline",
  };
  const declined = setup.rooms.performAction(
    "TEST24",
    players.host.session.playerId,
    action,
  );
  assert.equal(declined.snapshot.game?.phase, "HAKO_TURN");
  assert.deepEqual(
    declined.snapshot.lastPowerInterruptResult?.victimPlayerIds,
    [players.host.session.playerId],
  );

  const duplicate = setup.rooms.performAction(
    "TEST24",
    players.host.session.playerId,
    action,
  );
  assert.equal(duplicate.duplicate, true);
  assert.deepEqual(
    duplicate.snapshot.lastPowerInterruptResult?.victimPlayerIds,
    [players.host.session.playerId],
  );
  assert.equal(
    Object.keys(setup.getStory().hakobitoByPlayer).length,
    1,
  );
});

test("multiple Fire Extinguisher holders defer P05 until every holder declines", () => {
  const setup = createManagerWithPowers();
  const players = createThreePlayerRoom(setup.rooms);
  setup.rooms.startGame("TEST24", players.host.session.playerId);
  configureP05(setup);
  setup.getStory().carried[players.host.session.playerId] = ["ST-ITEM-06"];
  setup.getStory().carried[players.second.session.playerId] = ["ST-ITEM-06"];
  setup.getBoard().positions[players.second.session.playerId] = "kitchen";

  enterHakoTurn(setup.rooms, players.host, players.second);
  const first = setup.rooms.performAction(
    "TEST24",
    players.host.session.playerId,
    {
      type: "fireExtinguisher.decline",
      actionId: "p05-multi-first",
    },
  );
  assert.equal(first.snapshot.game?.phase, "FIRE_EXTINGUISHER_RESPONSE");
  assert.equal(first.snapshot.lastPowerInterruptResult, null);

  const final = setup.rooms.performAction(
    "TEST24",
    players.second.session.playerId,
    {
      type: "fireExtinguisher.decline",
      actionId: "p05-multi-final",
    },
  );
  assert.equal(final.snapshot.game?.phase, "HAKO_TURN");
  assert.ok(final.snapshot.lastPowerInterruptResult);
});

test("P05 does not trigger on Time Overdue", () => {
  const setup = createManagerWithPowers();
  const players = createThreePlayerRoom(setup.rooms);
  setup.rooms.startGame("TEST24", players.host.session.playerId);
  configureP05(setup);
  setup.getStory().carried[players.host.session.playerId] = ["ST-ITEM-06"];
  const passes = [
    [players.host.session.playerId, 0],
    [players.second.session.playerId, 1],
    [players.host.session.playerId, 2],
    [players.second.session.playerId, 3],
  ] as const;
  for (const [playerId, cardPosition] of passes) {
    setup.rooms.performAction("TEST24", playerId, {
      type: "noise.pass",
      cardPosition,
      actionId: `p05-timeoverdue-pass-${cardPosition}`,
    });
  }
  const fifth = setup.rooms.performAction(
    "TEST24",
    players.host.session.playerId,
    {
      type: "noise.pass",
      cardPosition: 4,
      actionId: "p05-timeoverdue-fifth",
    },
  );

  assert.equal(fifth.snapshot.game?.phase, "HAKO_TURN");
  assert.equal(fifth.snapshot.lastPowerInterruptResult, null);
  assert.equal(Object.keys(setup.getStory().hakobitoByPlayer).length, 0);
});

test("P05 ending every visitor ends the game before a Hako turn starts", () => {
  const setup = createManagerWithPowers();
  const players = createThreePlayerRoom(setup.rooms);
  setup.rooms.startGame("TEST24", players.host.session.playerId);
  const { board } = configureP05(setup);
  board.positions[players.host.session.playerId] = "1f-hall";
  board.positions[players.second.session.playerId] = "1f-hall";

  const snapshot = enterHakoTurn(
    setup.rooms,
    players.host,
    players.second,
  );

  assert.equal(snapshot.game?.phase, "GAME_OVER");
  assert.equal(snapshot.game?.winner, "hako-onna");
  assert.equal(snapshot.game?.endReason, "all-visitors-dead");
  assert.equal(snapshot.hakoOnnaState, null);
  assert.equal(snapshot.powerTable?.currentSubPhase, null);
  assert.equal(
    setup.rooms.getSnapshot("TEST24", players.third.session.playerId)
      .powerTable?.currentSubPhase,
    null,
  );
});

test("P05 result survives reconnect without repeating deaths", () => {
  const setup = createManagerWithPowers();
  const players = createThreePlayerRoom(setup.rooms);
  setup.rooms.startGame("TEST24", players.host.session.playerId);
  configureP05(setup);
  setup.getStory().carried[players.host.session.playerId] = ["ST-ITEM-06"];
  setup.getBoard().positions[players.second.session.playerId] = "kitchen";
  enterHakoTurn(setup.rooms, players.host, players.second);
  setup.rooms.performAction(
    "TEST24",
    players.host.session.playerId,
    {
      type: "fireExtinguisher.decline",
      actionId: "p05-reconnect-decline",
    },
  );
  const before = setup.rooms.getSnapshot(
    "TEST24",
    players.second.session.playerId,
  );
  const resumed = setup.rooms.reconnect(
    {
      roomCode: "TEST24",
      playerId: players.second.session.playerId,
      reconnectToken: players.second.session.reconnectToken,
    },
    "socket-p05-resume",
  );

  assert.deepEqual(
    resumed.snapshot.lastPowerInterruptResult,
    before.lastPowerInterruptResult,
  );
  assert.equal(Object.keys(setup.getStory().hakobitoByPlayer).length, 1);
});

test("Hako Power subphases enforce order and keep hand/set cards private", () => {
  const setup = createManagerWithPowers(["P01"]);
  const players = createThreePlayerRoom(setup.rooms);
  setup.rooms.startGame("TEST24", players.host.session.playerId);
  enterHakoTurn(setup.rooms, players.host, players.second);
  const hakoId = players.third.session.playerId;
  const hakoView = setup.rooms.getSnapshot("TEST24", hakoId);
  assert.equal(hakoView.hakoOnnaState?.power.currentSubPhase, "SCREAM");
  assert.equal(hakoView.hakoOnnaState?.power.turnNumber, 1);
  assert.deepEqual(hakoView.hakoOnnaState?.power.hand.map((card) => card.id), [
    "P01",
  ]);
  assert.ok(hakoView.hakoOnnaState?.allowedActions.includes("hako.scream"));
  assert.throws(
    () =>
      setup.rooms.previewHakoMove(
        "TEST24",
        hakoId,
        hakoView.hakoOnnaState?.currentRoomId ?? "",
      ),
    (error: unknown) =>
      error instanceof RuleError && error.code === "INVALID_HAKO_SUB_PHASE",
  );
  assert.throws(
    () =>
      setup.rooms.performAction("TEST24", hakoId, {
        type: "power.set",
        cardId: "P01",
        slot: "left",
        actionId: "power-too-early",
      }),
    (error: unknown) =>
      error instanceof RuleError && error.code === "INVALID_HAKO_SUB_PHASE",
  );

  const visitorView = setup.rooms.getSnapshot(
    "TEST24",
    players.host.session.playerId,
  );
  assert.equal(visitorView.hakoOnnaState, null);
  assert.equal(JSON.stringify(visitorView).includes("Close to You"), false);
  assert.equal(JSON.stringify(visitorView).includes('"P01"'), false);

  setup.rooms.performAction("TEST24", hakoId, {
    type: "hako.advanceSubPhase",
    actionId: "power-step-set",
  });
  const setAction: GameActionPayload = {
    type: "power.set",
    cardId: "P01",
    slot: "left",
    actionId: "power-set-once",
  };
  const set = setup.rooms.performAction("TEST24", hakoId, setAction);
  const duplicate = setup.rooms.performAction("TEST24", hakoId, setAction);
  assert.equal(set.duplicate, false);
  assert.equal(duplicate.duplicate, true);
  assert.equal(set.snapshot.hakoOnnaState?.power.setPowers.left?.id, "P01");
  assert.equal(
    set.snapshot.hakoOnnaState?.power.currentSubPhase,
    "POWER_ACTIVATE",
  );
  assert.equal(
    JSON.stringify(
      setup.rooms.getSnapshot("TEST24", players.host.session.playerId),
    ).includes('"P01"'),
    false,
  );

  const resumed = setup.rooms.reconnect(
    {
      roomCode: "TEST24",
      playerId: hakoId,
      reconnectToken: players.third.session.reconnectToken,
    },
    "socket-3-power-resume",
  );
  assert.equal(resumed.snapshot.hakoOnnaState?.power.setPowers.left?.id, "P01");
  assert.equal(resumed.snapshot.powerTable?.filledSetPowerSlots, 1);
});

test("Scream publicly identifies the room but not Shadow, drawn card, or hand", () => {
  const setup = createManagerWithPowers([], (_board, story) => {
    story.diaryTiles.push("ST-DIARY-01");
  });
  const players = createThreePlayerRoom(setup.rooms);
  setup.rooms.startGame("TEST24", players.host.session.playerId);
  enterHakoTurn(setup.rooms, players.host, players.second);
  const hakoId = players.third.session.playerId;
  const screamed = setup.rooms.performAction("TEST24", hakoId, {
    type: "hako.scream",
    actionId: "hako-scream-once",
  });
  assert.equal(screamed.snapshot.lastScream?.roomId, "red-bedroom");
  assert.equal(
    screamed.snapshot.hakoOnnaState?.power.currentSubPhase,
    "POWER_SET",
  );
  assert.deepEqual(
    screamed.snapshot.hakoOnnaState?.power.hand.map((card) => card.id),
    ["P01"],
  );
  assert.equal(
    screamed.snapshot.hakoOnnaState?.power.lastScream?.drawnCard?.id,
    "P01",
  );
  const visitor = setup.rooms.getSnapshot(
    "TEST24",
    players.host.session.playerId,
  );
  const otherVisitor = setup.rooms.getSnapshot(
    "TEST24",
    players.second.session.playerId,
  );
  const hakoSnapshot = setup.rooms.getSnapshot("TEST24", hakoId);
  assert.equal(visitor.lastScream?.roomId, "red-bedroom");
  assert.deepEqual(visitor.lastScream, otherVisitor.lastScream);
  assert.deepEqual(visitor.lastScream, hakoSnapshot.lastScream);
  assert.deepEqual(visitor.lastScream, {
    roomId: "red-bedroom",
    roomName: "Red Bedroom",
    message: "箱女发出了 Scream，并公开指出了自己所在的房间。",
  });
  assert.equal(JSON.stringify(visitor).includes("ST-DIARY-01"), false);
  assert.equal(JSON.stringify(visitor).includes("Close to You"), false);
  assert.equal(JSON.stringify(visitor).includes("hakoShadowId"), false);
  assert.equal(JSON.stringify(visitor).includes("hakoRoomId"), false);
  assert.equal(JSON.stringify(visitor).includes("setPowers"), false);
  assert.equal(visitor.hakoOnnaState, null);
  assert.equal(otherVisitor.hakoOnnaState, null);
});

test("P05 cannot be activated manually and preserves the set card", () => {
  const setup = createManagerWithPowers(["P05"]);
  const players = createThreePlayerRoom(setup.rooms);
  setup.rooms.startGame("TEST24", players.host.session.playerId);
  enterHakoTurn(setup.rooms, players.host, players.second);
  const hakoId = players.third.session.playerId;
  setup.rooms.performAction("TEST24", hakoId, {
    type: "hako.advanceSubPhase",
    actionId: "pending-power-set-step",
  });
  setup.rooms.performAction("TEST24", hakoId, {
    type: "power.set",
    cardId: "P05",
    slot: "left",
    actionId: "pending-power-set",
  });
  const before = setup.rooms.getSnapshot("TEST24", hakoId).revision;
  assert.throws(
    () =>
      setup.rooms.performAction("TEST24", hakoId, {
        type: "power.activate",
        cardId: "P05",
        actionId: "pending-power-activate",
      }),
    (error: unknown) =>
      error instanceof RuleError && error.code === "P05_AUTOMATIC_ONLY",
  );
  const after = setup.rooms.getSnapshot("TEST24", hakoId);
  assert.equal(after.revision, before);
  assert.equal(after.hakoOnnaState?.power.setPowers.left?.id, "P05");
  assert.equal(after.hakoOnnaState?.power.currentSubPhase, "POWER_ACTIVATE");
});

test("P04 can only be activated by Hako and exposes a private pending room choice", () => {
  const setup = createManagerWithPowers(["P04"]);
  const players = createThreePlayerRoom(setup.rooms);
  setup.rooms.startGame("TEST24", players.host.session.playerId);
  enterHakoTurn(setup.rooms, players.host, players.second);
  const hakoId = players.third.session.playerId;
  setup.rooms.performAction("TEST24", hakoId, {
    type: "hako.advanceSubPhase",
    actionId: "p04-private-set-step",
  });
  setup.rooms.performAction("TEST24", hakoId, {
    type: "power.set",
    cardId: "P04",
    slot: "left",
    actionId: "p04-private-set",
  });

  assert.throws(
    () =>
      setup.rooms.performAction("TEST24", players.host.session.playerId, {
        type: "power.activate",
        cardId: "P04",
        actionId: "p04-visitor-activate",
      }),
    (error: unknown) =>
      error instanceof RuleError && error.code === "NOT_HAKO_ONNA",
  );
  const activated = setup.rooms.performAction("TEST24", hakoId, {
    type: "power.activate",
    cardId: "P04",
    actionId: "p04-private-activate",
  });
  assert.equal(
    activated.snapshot.hakoOnnaState?.power.pendingP04?.stage,
    "PENDING_P04_ROOM",
  );
  assert.equal(
    activated.snapshot.hakoOnnaState?.power.setPowers.left?.id,
    "P04",
  );
  assert.deepEqual(activated.snapshot.hakoOnnaState?.power.hand, []);
  assert.deepEqual(activated.snapshot.hakoOnnaState?.allowedActions, [
    "power.p04.preview",
  ]);
  assert.equal(
    activated.snapshot.powerTable?.secretPowerPending,
    true,
  );

  const visitor = setup.rooms.getSnapshot(
    "TEST24",
    players.host.session.playerId,
  );
  assert.equal(visitor.hakoOnnaState, null);
  assert.deepEqual(visitor.game?.allowedActions, []);
  assert.equal(JSON.stringify(visitor).includes("PENDING_P04"), false);
  assert.throws(
    () =>
      setup.rooms.performAction("TEST24", players.host.session.playerId, {
        type: "power.p04.resolve",
        roomId: "living-room",
        moves: [],
        flipFaceDown: [],
        actionId: "p04-visitor-resolve",
      }),
    (error: unknown) =>
      error instanceof RuleError && error.code === "NOT_HAKO_ONNA",
  );
  assert.throws(
    () =>
      setup.rooms.previewP04Room(
        "TEST24",
        players.host.session.playerId,
        "living-room",
      ),
    (error: unknown) =>
      error instanceof RuleError && error.code === "NOT_HAKO_ONNA",
  );
});

test("P04 preview is read-only, private, cancellable, and reconnect-safe", () => {
  const setup = createManagerWithPowers(["P04"]);
  const players = createThreePlayerRoom(setup.rooms);
  setup.rooms.startGame("TEST24", players.host.session.playerId);
  enterHakoTurn(setup.rooms, players.host, players.second);
  const hakoId = players.third.session.playerId;
  activateP04(setup.rooms, hakoId, "p04-preview");
  const before = JSON.stringify({
    board: setup.getBoard(),
    story: setup.getStory(),
  });
  const preview = setup.rooms.previewP04Room(
    "TEST24",
    hakoId,
    "living-room",
  );
  assert.equal(preview.shadows.length, 3);
  assert.ok(
    preview.shadows.every((shadow) =>
      shadow.tiles.every(
        (entry) =>
          entry.tile.id.startsWith("ST-") &&
          entry.sourceShadowId === shadow.shadowId,
      ),
    ),
  );
  assert.equal(
    JSON.stringify({
      board: setup.getBoard(),
      story: setup.getStory(),
    }),
    before,
    "preview must not mutate the board or story",
  );

  const visitorBefore = setup.rooms.getSnapshot(
    "TEST24",
    players.host.session.playerId,
  );
  assert.equal(visitorBefore.hakoOnnaState, null);
  assert.equal(
    JSON.stringify(visitorBefore).includes(
      preview.shadows[0]?.tiles[0]?.tile.id ?? "ST-UNKNOWN",
    ),
    false,
  );
  assert.equal(JSON.stringify(visitorBefore).includes('"P04"'), false);

  const resumed = setup.rooms.reconnect(
    {
      roomCode: "TEST24",
      playerId: hakoId,
      reconnectToken: players.third.session.reconnectToken,
    },
    "p04-hako-preview-reconnect",
  );
  assert.equal(
    resumed.snapshot.hakoOnnaState?.power.pendingP04?.stage,
    "PENDING_P04_REARRANGE",
  );
  assert.equal(
    resumed.snapshot.hakoOnnaState?.p04Preview?.roomId,
    "living-room",
  );
  setup.rooms.cancelP04Preview("TEST24", hakoId);
  const cancelled = setup.rooms.getSnapshot("TEST24", hakoId);
  assert.equal(
    cancelled.hakoOnnaState?.power.pendingP04?.stage,
    "PENDING_P04_ROOM",
  );
  assert.equal(cancelled.hakoOnnaState?.power.pendingP04?.roomId, null);
  assert.equal(cancelled.hakoOnnaState?.p04Preview, null);
});

test("P04 resolves moves and flips atomically with idempotency and private logs", () => {
  const setup = createManagerWithPowers(["P04"]);
  const players = createThreePlayerRoom(setup.rooms);
  setup.rooms.startGame("TEST24", players.host.session.playerId);
  const story = setup.getStory();
  const moveTileId =
    story.slots["living-room-shadow-1"]?.[0];
  const flipTileId =
    story.slots["living-room-shadow-2"]?.[0];
  const sourceOriginal = [
    ...(story.slots["living-room-shadow-1"] ?? []),
  ];
  const targetOriginal = [
    ...(story.slots["living-room-shadow-3"] ?? []),
  ];
  assert.ok(moveTileId);
  assert.ok(flipTileId);
  story.faceUp["living-room-shadow-1"] = false;
  story.tileFaceUp[moveTileId] = false;
  story.faceUp["living-room-shadow-2"] = true;
  story.tileFaceUp[flipTileId] = true;
  enterHakoTurn(setup.rooms, players.host, players.second);
  const hakoId = players.third.session.playerId;
  activateP04(setup.rooms, hakoId, "p04-resolve");
  setup.rooms.previewP04Room("TEST24", hakoId, "living-room");
  const visitorBefore = JSON.stringify(
    setup.rooms.getSnapshot("TEST24", players.host.session.playerId),
  );
  const action: GameActionPayload = {
    type: "power.p04.resolve",
    roomId: "living-room",
    moves: [
      {
        sourceShadowId: "living-room-shadow-1",
        tileId: moveTileId,
        targetShadowId: "living-room-shadow-3",
      },
    ],
    flipFaceDown: [flipTileId],
    actionId: "p04-resolve-once",
  };
  const resolved = setup.rooms.performAction(
    "TEST24",
    hakoId,
    action,
  );
  const duplicate = setup.rooms.performAction(
    "TEST24",
    hakoId,
    action,
  );

  assert.equal(resolved.duplicate, false);
  assert.equal(duplicate.duplicate, true);
  assert.equal(duplicate.snapshot.revision, resolved.snapshot.revision);
  assert.deepEqual(
    setup.getStory().slots["living-room-shadow-1"],
    sourceOriginal.filter((tileId) => tileId !== moveTileId),
  );
  assert.deepEqual(setup.getStory().slots["living-room-shadow-3"], [
    ...targetOriginal,
    moveTileId,
  ]);
  assert.equal(setup.getStory().tileFaceUp[flipTileId], false);
  assert.deepEqual(
    resolved.snapshot.hakoOnnaState?.power.hand.map((card) => card.id),
    ["P04"],
  );
  assert.equal(resolved.snapshot.hakoOnnaState?.power.setPowers.left, null);
  assert.equal(
    resolved.snapshot.hakoOnnaState?.power.pendingP04,
    null,
  );

  const visitorLogs = setup.rooms.getSnapshot(
    "TEST24",
    players.host.session.playerId,
  ).log;
  assert.equal(
    visitorLogs.filter((entry) => entry === "箱女使用了 Moving Things。")
      .length,
    1,
  );
  assert.equal(
    visitorLogs.some(
      (entry) =>
        entry.includes("Living Room") ||
        entry.includes("ST-DIARY") ||
        entry.includes("shadow-1"),
    ),
    false,
  );
  const visitorAfter = JSON.stringify(
    setup.rooms.getSnapshot("TEST24", players.host.session.playerId),
  );
  assert.equal(visitorBefore.includes(moveTileId), false);
  assert.equal(visitorAfter.includes(moveTileId), false);

  assert.throws(
    () =>
      setup.rooms.performAction("TEST24", hakoId, {
        ...action,
        moves: [],
      }),
    (error: unknown) =>
      error instanceof RuleError && error.code === "ACTION_ID_CONFLICT",
  );
});

test("failed P04 batch writes nothing and leaves the effect available for correction", () => {
  const setup = createManagerWithPowers(["P04"], (_board, story) => {
    story.slots["living-room-shadow-1"] = ["ST-DIARY-01"];
    story.slots["living-room-shadow-2"] = ["ST-DIARY-02"];
    story.faceUp["living-room-shadow-2"] = false;
  });
  const players = createThreePlayerRoom(setup.rooms);
  setup.rooms.startGame("TEST24", players.host.session.playerId);
  enterHakoTurn(setup.rooms, players.host, players.second);
  const hakoId = players.third.session.playerId;
  activateP04(setup.rooms, hakoId, "p04-invalid");
  setup.rooms.previewP04Room("TEST24", hakoId, "living-room");
  const before = JSON.stringify({
    board: setup.getBoard(),
    story: setup.getStory(),
    powers: setup.getPowers(),
  });

  assert.throws(
    () =>
      setup.rooms.performAction("TEST24", hakoId, {
        type: "power.p04.resolve",
        roomId: "living-room",
        moves: [
          {
            sourceShadowId: "living-room-shadow-1",
            tileId: "ST-DIARY-01",
            targetShadowId: "living-room-shadow-3",
          },
        ],
        flipFaceDown: ["ST-DIARY-02"],
        actionId: "p04-invalid-flip",
      }),
    (error: unknown) =>
      error instanceof RuleError &&
      error.code === "INVALID_P04_FLIP_TARGET",
  );
  assert.equal(
    JSON.stringify({
      board: setup.getBoard(),
      story: setup.getStory(),
      powers: setup.getPowers(),
    }),
    before,
  );
  const after = setup.rooms.getSnapshot("TEST24", hakoId);
  assert.equal(
    after.hakoOnnaState?.power.pendingP04?.stage,
    "PENDING_P04_REARRANGE",
  );
  assert.ok(
    after.hakoOnnaState?.allowedActions.includes("power.p04.resolve"),
  );
});

test("P04 synchronizes Hako, Hakobito, and Safe while keeping private state intact", () => {
  let locationBefore = "";
  let moveUsedBefore = false;
  let capturedHakoTarget: string | null = null;
  let capturedHakobitoTarget: string | null = null;
  const setup = createManagerWithPowers(["P04"]);
  const players = createThreePlayerRoom(setup.rooms);
  setup.rooms.startGame("TEST24", players.host.session.playerId);
  const board = setup.getBoard();
  const story = setup.getStory();
  const hakoSlot = board.shadowSlots.find((slot) =>
    story.slots[slot.shadowId]?.includes("ST-HAKO-01"),
  );
  assert.ok(hakoSlot);
  const sameRoom = board.shadowSlots.filter(
    (slot) =>
      slot.roomId === hakoSlot.roomId &&
      slot.shadowId !== hakoSlot.shadowId,
  );
  const hakoTarget = sameRoom[0];
  const hakobitoTarget = sameRoom[1];
  assert.ok(hakoTarget);
  assert.ok(hakobitoTarget);
  const death = createHakobitoFromDeath(
    board,
    story,
    "visitor-hakobito",
    hakoSlot.shadowId,
  );
  createHakobitoFromDeath(
    board,
    story,
    "other-hakobito",
    hakoSlot.shadowId,
  );
  const previousSafeShadow = story.safeShadowId;
  if (previousSafeShadow) {
    story.slots[previousSafeShadow] = (
      story.slots[previousSafeShadow] ?? []
    ).filter((tileId) => tileId !== "ST-ITEM-03");
  }
  story.slots[hakoSlot.shadowId] = [
    ...(story.slots[hakoSlot.shadowId] ?? []),
    "ST-ITEM-03",
  ];
  story.safeShadowId = hakoSlot.shadowId;
  capturedHakoTarget = hakoTarget.shadowId;
  capturedHakobitoTarget = hakobitoTarget.shadowId;

  enterHakoTurn(setup.rooms, players.host, players.second);
  death.moveUsed = true;
  death.ready = true;
  locationBefore = JSON.stringify(death.locationTiles);
  moveUsedBefore = death.moveUsed;
  const hakoId = players.third.session.playerId;
  activateP04(setup.rooms, hakoId, "p04-sync");
  const resolvedHakoTarget = capturedHakoTarget;
  const resolvedHakobitoTarget = capturedHakobitoTarget;
  assert.ok(resolvedHakoTarget);
  assert.ok(resolvedHakobitoTarget);
  setup.rooms.previewP04Room(
    "TEST24",
    hakoId,
    hakoSlot.roomId,
  );
  setup.rooms.performAction("TEST24", hakoId, {
    type: "power.p04.resolve",
    roomId: hakoSlot.roomId,
    moves: [
      {
        sourceShadowId: hakoSlot.shadowId,
        tileId: "ST-HAKO-01",
        targetShadowId: resolvedHakoTarget,
      },
      {
        sourceShadowId: hakoSlot.shadowId,
        tileId: "ST-HAKOBITO-01",
        targetShadowId: resolvedHakobitoTarget,
      },
      {
        sourceShadowId: hakoSlot.shadowId,
        tileId: "ST-ITEM-03",
        targetShadowId: resolvedHakoTarget,
      },
    ],
    flipFaceDown: [],
    actionId: "p04-sync-resolve",
  });

  assert.equal(story.hakoShadowId, resolvedHakoTarget);
  assert.equal(setup.getBoard().hakoRoomId, hakoSlot.roomId);
  const hakobito = story.hakobitoByPlayer["visitor-hakobito"];
  const otherHakobito = story.hakobitoByPlayer["other-hakobito"];
  assert.ok(hakobito);
  assert.ok(otherHakobito);
  assert.equal(hakobito.shadowId, resolvedHakobitoTarget);
  assert.equal(hakobito.roomId, hakoSlot.roomId);
  assert.equal(hakobito.moveUsed, moveUsedBefore);
  assert.equal(JSON.stringify(hakobito.locationTiles), locationBefore);
  assert.equal(otherHakobito.shadowId, hakoSlot.shadowId);
  assert.equal(otherHakobito.roomId, hakoSlot.roomId);
  assert.equal(otherHakobito.moveUsed, false);
  assert.equal(otherHakobito.ready, false);
  assert.equal(story.safeShadowId, resolvedHakoTarget);

  setup.rooms.performAction("TEST24", hakoId, {
    type: "hako.advanceSubPhase",
    actionId: "p04-sync-enter-move",
  });
  const movePreview = setup.rooms.previewHakoMove(
    "TEST24",
    hakoId,
    hakoSlot.roomId,
  );
  assert.equal(movePreview.currentShadowId, resolvedHakoTarget);
});

test("P04 preserves simultaneously activated P01, P02, and P03 effects in official order", () => {
  type Pair = readonly ["P01" | "P02" | "P03", "P04"];
  for (const [movementPower] of [
    ["P01", "P04"],
    ["P02", "P04"],
    ["P03", "P04"],
  ] satisfies Pair[]) {
    const setup = createManagerWithStoryState(
      (_board, story) => {
        if (movementPower === "P02") {
          story.diaryTiles.push(
            "ST-DIARY-01",
            "ST-DIARY-02",
            "ST-DIARY-03",
          );
        }
      },
      () => {
        const powers = createPowerState({
          shuffle: (values) => [...values],
        });
        powers.setPowers = { left: movementPower, right: "P04" };
        return powers;
      },
    );
    const players = createThreePlayerRoom(setup.rooms);
    setup.rooms.startGame("TEST24", players.host.session.playerId);
    enterHakoTurn(setup.rooms, players.host, players.second);
    const hakoId = players.third.session.playerId;
    setup.rooms.performAction("TEST24", hakoId, {
      type: "hako.advanceSubPhase",
      actionId: `${movementPower}-p04-to-set`,
    });
    setup.rooms.performAction("TEST24", hakoId, {
      type: "hako.advanceSubPhase",
      actionId: `${movementPower}-p04-to-activate`,
    });

    const doorLinkId =
      movementPower === "P03"
        ? setup
            .getBoard()
            .links.find((link) => link.kind === "door")?.linkId
        : undefined;
    setup.rooms.performAction("TEST24", hakoId, {
      type: "power.activate",
      cardId: movementPower,
      ...(doorLinkId ? { doorLinkId } : {}),
      actionId: `${movementPower}-p04-activate-movement`,
    });
    setup.rooms.performAction("TEST24", hakoId, {
      type: "power.activate",
      cardId: "P04",
      actionId: `${movementPower}-p04-activate-moving`,
    });
    assert.equal(
      setup.rooms.getSnapshot("TEST24", hakoId).hakoOnnaState?.power
        .pendingP04?.stage,
      "PENDING_P04_ROOM",
    );
    setup.rooms.previewP04Room("TEST24", hakoId, "living-room");
    const resolved = setup.rooms.performAction("TEST24", hakoId, {
      type: "power.p04.resolve",
      roomId: "living-room",
      moves: [],
      flipFaceDown: [],
      actionId: `${movementPower}-p04-resolve-moving`,
    });
    assert.equal(resolved.snapshot.hakoOnnaState?.power.pendingP04, null);
    assert.deepEqual(
      resolved.snapshot.hakoOnnaState?.power.activatedPowerIds,
      [movementPower, "P04"],
    );
    if (movementPower === "P01") {
      assert.equal(resolved.snapshot.hakoOnnaState?.moveLimit, 1);
    } else if (movementPower === "P02") {
      assert.equal(resolved.snapshot.hakoOnnaState?.moveLimit, 2);
    } else {
      assert.ok(
        resolved.snapshot.powerTable?.doorBarrier,
        "P03 barrier must survive P04 resolution",
      );
    }

    setup.rooms.performAction("TEST24", hakoId, {
      type: "hako.advanceSubPhase",
      actionId: `${movementPower}-p04-enter-move`,
    });
    const moveView = setup.rooms.getSnapshot(
      "TEST24",
      hakoId,
    ).hakoOnnaState;
    assert.equal(moveView?.power.currentSubPhase, "MOVE");
    if (movementPower === "P01") {
      const currentRoomId = setup.getBoard().hakoRoomId;
      assert.ok(currentRoomId);
      const connected = new Set(
        connectedRoomIds(setup.getBoard(), currentRoomId),
      );
      const sameFloor = roomIdsForFloor(
        setup.getBoard(),
        currentRoomId,
      ).find((roomId) => !connected.has(roomId));
      if (sameFloor) {
        assert.ok(moveView?.legalRoomIds.includes(sameFloor));
      }
    }
  }
});

test("P01 allows any room on the same floor but never another floor", () => {
  const setup = createManagerWithPowers(["P01"]);
  const players = createThreePlayerRoom(setup.rooms);
  setup.rooms.startGame("TEST24", players.host.session.playerId);
  enterHakoTurn(setup.rooms, players.host, players.second);
  const hakoId = players.third.session.playerId;
  setup.rooms.performAction("TEST24", hakoId, {
    type: "hako.advanceSubPhase",
    actionId: "p01-set-step",
  });
  setup.rooms.performAction("TEST24", hakoId, {
    type: "power.set",
    cardId: "P01",
    slot: "left",
    actionId: "p01-set",
  });
  setup.rooms.performAction("TEST24", hakoId, {
    type: "power.activate",
    cardId: "P01",
    actionId: "p01-activate",
  });
  setup.rooms.performAction("TEST24", hakoId, {
    type: "hako.advanceSubPhase",
    actionId: "p01-move-step",
  });

  const currentRoomId = setup.getBoard().hakoRoomId;
  assert.ok(currentRoomId);
  const connected = new Set(
    connectedRoomIds(setup.getBoard(), currentRoomId),
  );
  const targetRoomId = roomIdsForFloor(
    setup.getBoard(),
    currentRoomId,
  ).find((roomId) => !connected.has(roomId));
  assert.ok(targetRoomId);
  const preview = setup.rooms.previewHakoMove(
    "TEST24",
    hakoId,
    targetRoomId,
  );
  assert.ok(preview.legalRoomIds.includes(targetRoomId));
  assert.throws(
    () => setup.rooms.previewHakoMove("TEST24", hakoId, "basement"),
    (error: unknown) =>
      error instanceof RuleError && error.code === "ENEMY_ROOM_NOT_CONNECTED",
  );
  const targetShadow = preview.shadows[0];
  assert.ok(targetShadow);
  setup.rooms.performAction("TEST24", hakoId, {
    type: "hako.move",
    roomId: targetRoomId,
    shadowId: targetShadow.shadowId,
    flipFaceDown: [],
    actionId: "p01-move",
  });
  assert.equal(setup.getBoard().hakoRoomId, targetRoomId);
});

test("P02 performs two complete moves, keeps state consistent, and forbids a third", () => {
  const setup = createManagerWithPowers(["P02"], (_board, story) => {
    story.diaryTiles.push(
      "ST-DIARY-01",
      "ST-DIARY-02",
      "ST-DIARY-03",
    );
  });
  const players = createThreePlayerRoom(setup.rooms);
  setup.rooms.startGame("TEST24", players.host.session.playerId);
  enterHakoTurn(setup.rooms, players.host, players.second);
  const hakoId = players.third.session.playerId;
  const story = setup.getStory();
  const hallTarget = setup
    .getBoard()
    .shadowSlots.find((slot) => slot.roomId === "1f-hall");
  const secondTarget = setup
    .getBoard()
    .shadowSlots.find((slot) => slot.roomId === "2f-hall");
  assert.ok(hallTarget);
  assert.ok(secondTarget);
  story.slots[hallTarget.shadowId] = ["ST-DIARY-07"];
  if (story.safeShadowId && story.safeShadowId !== secondTarget.shadowId) {
    story.slots[story.safeShadowId] = [];
  }
  story.slots[secondTarget.shadowId] = ["ST-ITEM-03"];
  story.safeShadowId = secondTarget.shadowId;

  setup.rooms.performAction("TEST24", hakoId, {
    type: "hako.advanceSubPhase",
    actionId: "p02-set-step",
  });
  setup.rooms.performAction("TEST24", hakoId, {
    type: "power.set",
    cardId: "P02",
    slot: "right",
    actionId: "p02-set",
  });
  setup.rooms.performAction("TEST24", hakoId, {
    type: "power.activate",
    cardId: "P02",
    actionId: "p02-activate",
  });
  setup.rooms.performAction("TEST24", hakoId, {
    type: "hako.advanceSubPhase",
    actionId: "p02-move-step",
  });

  setup.rooms.previewHakoMove("TEST24", hakoId, "1f-hall");
  setup.rooms.performAction("TEST24", hakoId, {
    type: "hako.move",
    roomId: "1f-hall",
    shadowId: hallTarget.shadowId,
    flipFaceDown: [],
    actionId: "p02-first-move",
  });
  let hakoView = setup.rooms.getSnapshot("TEST24", hakoId).hakoOnnaState;
  assert.equal(hakoView?.movesUsed, 1);
  assert.equal(hakoView?.canMove, true);
  assert.equal(hakoView?.currentRoomId, "1f-hall");
  assert.equal(hakoView?.currentShadowId, hallTarget.shadowId);

  setup.rooms.previewHakoMove("TEST24", hakoId, "2f-hall");
  setup.rooms.performAction("TEST24", hakoId, {
    type: "hako.move",
    roomId: "2f-hall",
    shadowId: secondTarget.shadowId,
    flipFaceDown: [],
    actionId: "p02-second-move",
  });
  hakoView = setup.rooms.getSnapshot("TEST24", hakoId).hakoOnnaState;
  assert.equal(hakoView?.movesUsed, 2);
  assert.equal(hakoView?.canMove, false);
  assert.equal(hakoView?.currentRoomId, "2f-hall");
  assert.equal(hakoView?.currentShadowId, secondTarget.shadowId);
  assert.equal(story.safeShadowId, null);
  assert.deepEqual(story.slots[hallTarget.shadowId], ["ST-DIARY-07"]);
  assert.equal(story.slots[secondTarget.shadowId]?.includes("ST-HAKO-01"), true);
  assert.deepEqual(
    story.locationTiles.map((tile) => tile.tileId),
    ["ST-ITEM-03"],
  );
  assert.throws(
    () => setup.rooms.previewHakoMove("TEST24", hakoId, "2f-hall"),
    (error: unknown) =>
      error instanceof RuleError && error.code === "HAKO_MOVE_ALREADY_USED",
  );
});

test("P03 Door Barrier is public, blocks Visitors, and does not block Hako Onna", () => {
  const setup = createManagerWithPowers(["P03"]);
  const players = createThreePlayerRoom(setup.rooms);
  setup.rooms.startGame("TEST24", players.host.session.playerId);
  enterHakoTurn(setup.rooms, players.host, players.second);
  const hakoId = players.third.session.playerId;
  setup.rooms.performAction("TEST24", hakoId, {
    type: "hako.advanceSubPhase",
    actionId: "p03-set-step",
  });
  setup.rooms.performAction("TEST24", hakoId, {
    type: "power.set",
    cardId: "P03",
    slot: "left",
    actionId: "p03-set",
  });
  const options = setup.rooms.getSnapshot("TEST24", hakoId)
    .hakoOnnaState?.power.doorBarrierOptions;
  assert.ok(options);
  const barrierOption = options.find(
    (option) =>
      (option.fromRoomId === "red-bedroom" &&
        option.toRoomId === "study") ||
      (option.fromRoomId === "study" &&
        option.toRoomId === "red-bedroom"),
  );
  assert.ok(barrierOption);
  setup.rooms.performAction("TEST24", hakoId, {
    type: "power.activate",
    cardId: "P03",
    doorLinkId: barrierOption.linkId,
    actionId: "p03-activate",
  });
  const visitorView = setup.rooms.getSnapshot(
    "TEST24",
    players.host.session.playerId,
  );
  assert.equal(visitorView.powerTable?.doorBarrier?.linkId, barrierOption.linkId);
  assert.equal(visitorView.hakoOnnaState, null);
  const resumedHako = setup.rooms.reconnect(
    {
      roomCode: "TEST24",
      playerId: hakoId,
      reconnectToken: players.third.session.reconnectToken,
    },
    "socket-3-barrier-resume",
  );
  assert.equal(
    resumedHako.snapshot.hakoOnnaState?.power.doorBarrier?.linkId,
    barrierOption.linkId,
  );
  assert.deepEqual(
    resumedHako.snapshot.hakoOnnaState?.power.hand.map((card) => card.id),
    ["P03"],
  );

  setup.rooms.performAction("TEST24", hakoId, {
    type: "hako.advanceSubPhase",
    actionId: "p03-move-step",
  });
  setup.rooms.previewHakoMove("TEST24", hakoId, "study");
  const studyShadow = setup
    .getBoard()
    .shadowSlots.find((slot) => slot.roomId === "study");
  assert.ok(studyShadow);
  setup.rooms.performAction("TEST24", hakoId, {
    type: "hako.move",
    roomId: "study",
    shadowId: studyShadow.shadowId,
    flipFaceDown: [],
    actionId: "p03-hako-crosses-barrier",
  });
  assert.equal(setup.getBoard().hakoRoomId, "study");

  endHakoTurnAfterMove(setup.rooms, hakoId, "p03-end");
  const internalLink = setup
    .getBoard()
    .links.find((link) => link.kind === "internal");
  assert.equal(internalLink?.linkId, barrierOption.linkId);
  assert.equal(
    setup.rooms.getSnapshot("TEST24", players.host.session.playerId)
      .powerTable?.doorBarrier?.linkId,
    barrierOption.linkId,
  );
  setup.getBoard().positions[players.host.session.playerId] = "red-bedroom";
  setup.rooms.performAction("TEST24", players.host.session.playerId, {
    type: "noise.flip",
    cardPosition: 0,
    actionId: "p03-visitor-noise",
  });
  const blockedVisitor = setup.rooms.getSnapshot(
    "TEST24",
    players.host.session.playerId,
  );
  assert.equal(blockedVisitor.board?.availableMoves.includes("study"), false);
});

test("P03 Door Barrier does not block a Hakobito's move", () => {
  const setup = createManagerWithPowers(["P03"]);
  const players = createThreePlayerRoom(setup.rooms);
  setup.rooms.startGame("TEST24", players.host.session.playerId);
  const story = setup.getStory();
  const hallShadow = setup
    .getBoard()
    .shadowSlots.find((slot) => slot.roomId === "1f-hall");
  assert.ok(hallShadow);
  const originalHakoShadow = setup
    .getBoard()
    .shadowSlots.find((slot) =>
      story.slots[slot.shadowId]?.includes("ST-HAKO-01"),
    );
  assert.ok(originalHakoShadow);
  story.slots[originalHakoShadow.shadowId] =
    story.slots[originalHakoShadow.shadowId]?.filter(
      (tileId) => tileId !== "ST-HAKO-01",
    ) ?? [];
  story.slots[hallShadow.shadowId] = ["ST-HAKO-01"];
  story.hakoShadowId = hallShadow.shadowId;
  setup.getBoard().hakoRoomId = hallShadow.roomId;

  setup.rooms.performAction("TEST24", players.host.session.playerId, {
    type: "noise.flip",
    cardPosition: 0,
    actionId: "p03-hakobito-death-noise",
  });
  setup.rooms.performAction("TEST24", players.host.session.playerId, {
    type: "shadow.peek",
    shadowId: hallShadow.shadowId,
    actionId: "p03-hakobito-death-peek",
  });
  triggerHakoTurnForVisitor(
    setup.rooms,
    players.second.session.playerId,
  );
  const hakoId = players.third.session.playerId;
  setup.rooms.performAction("TEST24", hakoId, {
    type: "hako.advanceSubPhase",
    actionId: "p03-hakobito-set-step",
  });
  setup.rooms.performAction("TEST24", hakoId, {
    type: "power.set",
    cardId: "P03",
    slot: "left",
    actionId: "p03-hakobito-set",
  });
  const barrier = setup.rooms
    .getSnapshot("TEST24", hakoId)
    .hakoOnnaState?.power.doorBarrierOptions.find(
      (option) =>
        (option.fromRoomId === "1f-hall" &&
          option.toRoomId === "red-bedroom") ||
        (option.fromRoomId === "red-bedroom" &&
          option.toRoomId === "1f-hall"),
    );
  assert.ok(barrier);
  setup.rooms.performAction("TEST24", hakoId, {
    type: "power.activate",
    cardId: "P03",
    doorLinkId: barrier.linkId,
    actionId: "p03-hakobito-activate",
  });
  setup.rooms.performAction("TEST24", hakoId, {
    type: "hako.advanceSubPhase",
    actionId: "p03-hakobito-move-step",
  });
  const redShadow = setup
    .getBoard()
    .shadowSlots.find((slot) => slot.roomId === "red-bedroom");
  assert.ok(redShadow);
  setup.rooms.previewHakobitoMove(
    "TEST24",
    players.host.session.playerId,
    "red-bedroom",
  );
  setup.rooms.performAction("TEST24", players.host.session.playerId, {
    type: "hakobito.move",
    roomId: "red-bedroom",
    shadowId: redShadow.shadowId,
    flipFaceDown: [],
    actionId: "p03-hakobito-crosses-barrier",
  });
  assert.equal(
    setup.getStory().hakobitoByPlayer[players.host.session.playerId]?.roomId,
    "red-bedroom",
  );
});

test("only the Hako player can operate Scream and Power actions", () => {
  const setup = createManagerWithPowers(["P01"]);
  const players = createThreePlayerRoom(setup.rooms);
  setup.rooms.startGame("TEST24", players.host.session.playerId);
  enterHakoTurn(setup.rooms, players.host, players.second);
  for (const [actionId, action] of [
    ["visitor-scream", { type: "hako.scream" as const }],
    [
      "visitor-set",
      {
        type: "power.set" as const,
        cardId: "P01",
        slot: "left" as const,
      },
    ],
    [
      "visitor-take-back",
      { type: "power.takeBack" as const, cardId: "P01" },
    ],
    [
      "visitor-activate",
      { type: "power.activate" as const, cardId: "P01" },
    ],
    ["visitor-advance", { type: "hako.advanceSubPhase" as const }],
  ] as const) {
    assert.throws(
      () =>
        setup.rooms.performAction("TEST24", players.host.session.playerId, {
          ...action,
          actionId,
        }),
      (error: unknown) =>
        error instanceof RuleError && error.code === "NOT_HAKO_ONNA",
    );
  }
});

test("Power activation is idempotent and cannot be replaced by an early Move or End", () => {
  const setup = createManagerWithPowers(["P01"]);
  const players = createThreePlayerRoom(setup.rooms);
  setup.rooms.startGame("TEST24", players.host.session.playerId);
  enterHakoTurn(setup.rooms, players.host, players.second);
  const hakoId = players.third.session.playerId;
  setup.rooms.performAction("TEST24", hakoId, {
    type: "hako.advanceSubPhase",
    actionId: "activation-order-set",
  });
  setup.rooms.performAction("TEST24", hakoId, {
    type: "power.set",
    cardId: "P01",
    slot: "left",
    actionId: "activation-order-set-card",
  });
  const earlyMoveRoomId = setup.getBoard().hakoRoomId;
  const earlyMoveShadowId = setup.getStory().hakoShadowId;
  assert.ok(earlyMoveRoomId);
  assert.ok(earlyMoveShadowId);
  assert.throws(
    () =>
      setup.rooms.performAction("TEST24", hakoId, {
        type: "hako.move",
        roomId: earlyMoveRoomId,
        shadowId: earlyMoveShadowId,
        flipFaceDown: [],
        actionId: "activation-order-early-move",
      }),
    (error: unknown) =>
      error instanceof RuleError && error.code === "INVALID_HAKO_SUB_PHASE",
  );
  assert.throws(
    () =>
      setup.rooms.performAction("TEST24", hakoId, {
        type: "turn.endHakoOnna",
        actionId: "activation-order-early-end",
      }),
    (error: unknown) =>
      error instanceof RuleError && error.code === "INVALID_HAKO_SUB_PHASE",
  );

  const activateAction: GameActionPayload = {
    type: "power.activate",
    cardId: "P01",
    actionId: "activation-order-activate",
  };
  const activated = setup.rooms.performAction(
    "TEST24",
    hakoId,
    activateAction,
  );
  const duplicate = setup.rooms.performAction(
    "TEST24",
    hakoId,
    activateAction,
  );
  assert.equal(activated.duplicate, false);
  assert.equal(duplicate.duplicate, true);
  assert.equal(activated.snapshot.revision, duplicate.snapshot.revision);
  assert.deepEqual(
    duplicate.snapshot.hakoOnnaState?.power.activatedPowerIds,
    ["P01"],
  );
});

test("Power actions are rejected outside the Hako turn", () => {
  const setup = createManagerWithPowers(["P01"]);
  const { rooms, host } = createThreePlayerRoom(setup.rooms);
  rooms.startGame("TEST24", host.session.playerId);
  assert.throws(
    () =>
      rooms.performAction("TEST24", host.session.playerId, {
        type: "power.set",
        cardId: "P01",
        slot: "left",
        actionId: "power-outside-hako-turn",
      }),
    (error: unknown) =>
      error instanceof RuleError && error.code === "INVALID_PHASE",
  );
});

test("reconnect restores the same seat and replaces the old socket", () => {
  const { rooms, host, second } = createThreePlayerRoom();
  const reconnected = rooms.reconnect(
    {
      roomCode: "TEST24",
      playerId: second.session.playerId,
      reconnectToken: second.session.reconnectToken,
    },
    "socket-2-new",
  );

  assert.equal(reconnected.snapshot.players.length, 3);
  assert.equal(reconnected.snapshot.you.playerId, second.session.playerId);
  assert.equal(reconnected.replacedSocketId, "socket-2");

  rooms.markDisconnected("socket-2-new");
  const afterDisconnect = rooms.getSnapshot(
    "TEST24",
    host.session.playerId,
  );
  assert.equal(
    afterDisconnect.players.find(
      (player) => player.playerId === second.session.playerId,
    )?.connected,
    false,
  );
});

test("invalid reconnect credentials cannot take over a seat", () => {
  const { rooms, second } = createThreePlayerRoom();
  assert.throws(
    () =>
      rooms.reconnect(
        {
          roomCode: "TEST24",
          playerId: second.session.playerId,
          reconnectToken: "x".repeat(64),
        },
        "attacker",
      ),
    (error: unknown) =>
      error instanceof RoomError &&
      error.code === "INVALID_RECONNECT_TOKEN",
  );
});

test("only the host can start and a room accepts at most five players", () => {
  const { rooms, host, second } = createThreePlayerRoom();
  assert.throws(
    () => rooms.startGame("TEST24", second.session.playerId),
    (error: unknown) =>
      error instanceof RoomError && error.code === "HOST_ONLY",
  );

  rooms.joinRoom(
    { roomCode: "TEST24", displayName: "四号" },
    "socket-4",
  );
  rooms.joinRoom(
    { roomCode: "TEST24", displayName: "五号" },
    "socket-5",
  );
  assert.throws(
    () =>
      rooms.joinRoom(
        { roomCode: "TEST24", displayName: "六号" },
        "socket-6",
      ),
    (error: unknown) =>
      error instanceof RoomError && error.code === "ROOM_FULL",
  );
  rooms.startGame("TEST24", host.session.playerId);
});

test("setup waits for the Hako player and hides the choice from both visitors", () => {
  const setup = createManualSetupManager();
  const players = createThreePlayerRoom(setup.rooms);
  const hakoId = players.third.session.playerId;
  const started = setup.rooms.startGame(
    "TEST24",
    players.host.session.playerId,
  );

  assert.equal(started.status, "setup");
  assert.equal(started.game, null);
  assert.deepEqual(started.setup, {
    status: "waiting",
    message: "箱女正在秘密布置。",
  });
  assert.equal(started.hakoStartSetup, null);
  assert.equal(started.you.canAct, false);

  const hakoSnapshot = setup.rooms.getSnapshot("TEST24", hakoId);
  assert.equal(hakoSnapshot.you.canAct, true);
  assert.equal(hakoSnapshot.setup?.status, "hako");
  assert.equal(
    hakoSnapshot.setup?.step,
    "HAKO_START",
  );
  assert.equal(hakoSnapshot.hakoStartSetup?.canChoose, true);
  assert.equal(
    hakoSnapshot.board?.rooms.filter((room) => room.grudge).length,
    2,
  );

  assert.throws(
    () =>
      setup.rooms.performAction(
        "TEST24",
        players.host.session.playerId,
        {
          type: "noise.flip",
          cardPosition: 0,
          actionId: "setup-early-noise",
        },
      ),
    (error: unknown) =>
      error instanceof RuleError &&
      error.code === "NOT_HAKO_ONNA",
  );
  assert.throws(
    () =>
      setup.rooms.previewHakoStart(
        "TEST24",
        players.host.session.playerId,
        "kids-bedroom",
      ),
    (error: unknown) =>
      error instanceof RuleError && error.code === "NOT_HAKO_ONNA",
  );
});

test("Hako start preview validates GRUDGE rooms and choosing is atomic and idempotent", () => {
  const setup = createManualSetupManager();
  const players = createThreePlayerRoom(setup.rooms);
  const hakoId = players.third.session.playerId;
  setup.rooms.startGame("TEST24", players.host.session.playerId);

  assert.throws(
    () =>
      setup.rooms.previewHakoStart(
        "TEST24",
        hakoId,
        "living-room",
      ),
    (error: unknown) =>
      error instanceof RuleError &&
      error.code === "INVALID_HAKO_START_ROOM",
  );

  const preview = setup.rooms.previewHakoStart(
    "TEST24",
    hakoId,
    "kids-bedroom",
  );
  assert.equal(preview.shadows.length, 4);
  assert.deepEqual(
    preview.shadows.map((shadow) => shadow.label),
    [
      "IN THE SINK",
      "INSIDE THE DRAWERS",
      "UNDER THE BUNK BED",
      "UNDERNEATH THE TOYS",
    ],
  );
  const target = preview.shadows.find(
    (shadow) => shadow.tiles.length > 0,
  );
  assert.ok(target);
  const chosenTile = target.tiles[0];
  assert.ok(chosenTile);
  const safeShadowId = setup.getStory().safeShadowId;

  assert.throws(
    () =>
      setup.rooms.performAction("TEST24", hakoId, {
        type: "setup.hakoStart.choose",
        roomId: "living-room",
        shadowId: target.shadowId,
        tileId: chosenTile.id,
        actionId: "setup-invalid-room",
      }),
    (error: unknown) =>
      error instanceof RuleError &&
      error.code === "INVALID_HAKO_START_ROOM",
  );
  assert.equal(
    setup.rooms.getSnapshot("TEST24", hakoId).status,
    "setup",
  );
  assert.equal(setup.getBoard().hakoRoomId, null);
  assert.equal(setup.getStory().hakoShadowId, null);

  const action = {
    type: "setup.hakoStart.choose" as const,
    roomId: "kids-bedroom",
    shadowId: target.shadowId,
    tileId: chosenTile.id,
    actionId: "setup-kids-choice",
  };
  const chosen = setup.rooms.performAction("TEST24", hakoId, action);
  assert.equal(chosen.duplicate, false);
  assert.equal(chosen.snapshot.status, "setup");
  assert.equal(chosen.snapshot.setup?.status, "hako");
  assert.equal(chosen.snapshot.setup?.step, "INITIAL_POWER");
  assert.equal(chosen.snapshot.game, null);
  assert.equal(chosen.snapshot.hakoStartSetup, null);
  assert.equal(setup.getBoard().hakoRoomId, "kids-bedroom");
  assert.equal(setup.getStory().hakoShadowId, target.shadowId);
  assert.deepEqual(setup.getStory().locationTiles, [
    { tileId: chosenTile.id, faceUp: false },
  ]);
  assert.deepEqual(setup.getStory().slots[target.shadowId], [
    "ST-HAKO-01",
  ]);
  assert.equal(setup.getStory().safeShadowId, safeShadowId);
  assert.equal(
    Object.values(setup.getStory().slots)
      .flat()
      .filter((tileId) => tileId === "ST-HAKO-01").length,
    1,
  );

  const initialCandidates =
    chosen.snapshot.setup?.status === "hako"
      ? chosen.snapshot.setup.initialPowerCandidates
      : [];
  const initialCard = initialCandidates.find(
    (card) => card.id !== "P04",
  );
  assert.ok(initialCard);
  const completed = setup.rooms.performAction("TEST24", hakoId, {
    type: "setup.initialPower",
    cardId: initialCard.id,
    actionId: "setup-initial-power",
  });
  assert.equal(completed.snapshot.status, "playing");
  assert.ok(completed.snapshot.game);
  assert.equal(completed.snapshot.setup, null);

  const stateAfterChoice = JSON.stringify({
    board: setup.getBoard(),
    story: setup.getStory(),
  });
  const repeated = setup.rooms.performAction("TEST24", hakoId, action);
  assert.equal(repeated.duplicate, true);
  assert.equal(
    JSON.stringify({
      board: setup.getBoard(),
      story: setup.getStory(),
    }),
    stateAfterChoice,
  );
  assert.throws(
    () =>
      setup.rooms.performAction("TEST24", hakoId, {
        ...action,
        roomId: "red-bedroom",
      }),
    (error: unknown) =>
      error instanceof RuleError &&
      error.code === "ACTION_ID_CONFLICT",
  );

  for (const visitorId of [
    players.host.session.playerId,
    players.second.session.playerId,
  ]) {
    const snapshot = setup.rooms.getSnapshot("TEST24", visitorId);
    assert.equal(snapshot.status, "playing");
    assert.equal(snapshot.hakoOnnaState, null);
    assert.equal(snapshot.hakoStartSetup, null);
    assert.equal(JSON.stringify(snapshot).includes("locationTiles"), false);
    assert.equal(JSON.stringify(snapshot).includes(chosenTile.id), false);
    assert.equal(
      snapshot.log.some(
        (entry) =>
          entry.includes("kids-bedroom") ||
          entry.includes("Kid's Bedroom") ||
          entry.includes("IN THE SINK"),
      ),
      false,
    );
  }

  enterHakoTurn(setup.rooms, players.host, players.second);
  const hakoTurnSnapshot = setup.rooms.getSnapshot("TEST24", hakoId);
  assert.ok(hakoTurnSnapshot.hakoOnnaState);
  assert.deepEqual(
    hakoTurnSnapshot.hakoOnnaState.locationTiles.map((entry) => ({
      id: entry.tile.id,
      faceUp: entry.faceUp,
    })),
    [{ id: chosenTile.id, faceUp: false }],
  );
  assert.equal(
    hakoTurnSnapshot.hakoOnnaState.currentRoomId,
    "kids-bedroom",
  );

  const hakoResumed = setup.rooms.reconnect(
    {
      roomCode: "TEST24",
      playerId: hakoId,
      reconnectToken: players.third.session.reconnectToken,
    },
    "socket-hako-reconnect",
  );
  assert.equal(hakoResumed.snapshot.status, "playing");
  assert.equal(hakoResumed.snapshot.you.role, "hako-onna");
  assert.equal(hakoResumed.snapshot.game?.phase, "HAKO_TURN");
  assert.deepEqual(
    hakoResumed.snapshot.hakoOnnaState?.locationTiles.map(
      (entry) => entry.tile.id,
    ),
    [chosenTile.id],
  );
});

test("a reconnect during setup restores the Hako-only choice state", () => {
  const setup = createManualSetupManager();
  const players = createThreePlayerRoom(setup.rooms);
  const hakoId = players.third.session.playerId;
  setup.rooms.startGame("TEST24", players.host.session.playerId);

  const resumed = setup.rooms.reconnect(
    {
      roomCode: "TEST24",
      playerId: hakoId,
      reconnectToken: players.third.session.reconnectToken,
    },
    "socket-setup-hako-reconnect",
  );
  const visitor = setup.rooms.getSnapshot(
    "TEST24",
    players.host.session.playerId,
  );

  assert.equal(resumed.snapshot.status, "setup");
  const resumedSetup = resumed.snapshot.setup;
  assert.ok(resumedSetup?.status === "hako");
  assert.equal(resumedSetup.step, "HAKO_START");
  assert.equal(resumed.snapshot.hakoStartSetup?.canChoose, true);
  assert.equal(resumed.snapshot.you.canAct, true);
  assert.deepEqual(visitor.setup, {
    status: "waiting",
    message: "箱女正在秘密布置。",
  });
  assert.equal(visitor.hakoStartSetup, null);
  assert.equal(visitor.you.canAct, false);
  assert.equal(visitor.game, null);
});
