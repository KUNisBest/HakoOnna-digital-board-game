import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

import type {
  GameActionPayload,
  VisitorItemActionCardId,
  VisitorItemUseRequest,
} from "@hako/shared";

import {
  boardLinks,
  createSuitcaseShadowSlot,
  type BoardState,
} from "../game/board.ts";
import {
  createPowerState,
  type PowerState,
} from "../game/powers.ts";
import {
  assertUniqueStoryObjectState,
  createStoryState,
  type StoryState,
} from "../game/story.ts";
import { RuleError } from "../rules/noise.ts";
import { openHakoDatabase } from "../persistence/database.ts";
import {
  SqliteRoomRepository,
  type RoomRepository,
} from "../persistence/room-repository.ts";
import { RoomManager, type RoomManagerOptions } from "./room-manager.ts";

const ROOM_CODE = "PV456X";

function ruleError(code: string) {
  return (error: unknown) =>
    error instanceof RuleError && error.code === code;
}

function deterministicOptions(
  overrides: Omit<RoomManagerOptions, "repository"> = {},
): Omit<RoomManagerOptions, "repository"> {
  return {
    roomCodeFactory: () => ROOM_CODE,
    shuffleCards: (values) => [...values],
    shuffleRooms: (tileIds) => [...tileIds],
    shuffleStoryTiles: <T>(values: T[]) => [...values],
    shufflePowers: <T>(values: T[]) => [...values],
    selectHakoOnna: (playerIds) => playerIds.at(-1) ?? "",
    autoCompleteHakoStartSetup: true,
    autoCompleteVisitorItemSetup: true,
    now: () => 1_800_000_600_000,
    ...overrides,
  };
}

function createV04V06Room(
  options: {
    cards?: VisitorItemActionCardId[];
    repository?: RoomRepository;
  } = {},
) {
  let boardState: BoardState | null = null;
  let storyState: StoryState | null = null;
  let powerState: PowerState | null = null;
  const rooms = new RoomManager({
    ...deterministicOptions({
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
    }),
    ...(options.repository ? { repository: options.repository } : {}),
  });
  const host = rooms.createRoom(
    { displayName: "相机访客", visitorItemPoolMode: "standard" },
    "v456-a",
  );
  const second = rooms.joinRoom(
    { roomCode: ROOM_CODE, displayName: "手电访客" },
    "v456-b",
  );
  const third = rooms.joinRoom(
    { roomCode: ROOM_CODE, displayName: "撬棍访客" },
    "v456-c",
  );
  const hako = rooms.joinRoom(
    { roomCode: ROOM_CODE, displayName: "箱女" },
    "v456-d",
  );
  rooms.startGame(ROOM_CODE, host.session.playerId);
  const board = boardState as unknown as BoardState;
  const story = storyState as unknown as StoryState;
  const powers = powerState as unknown as PowerState;
  delete story.visitorItemCards[host.session.playerId];
  delete story.visitorItemCards[second.session.playerId];
  delete story.visitorItemCards[third.session.playerId];
  story.visitorItemCards[host.session.playerId] = [
    ...(options.cards ?? ["V04", "V05", "V06"]),
  ];
  return {
    rooms,
    host,
    second,
    third,
    hako,
    getBoard: (): BoardState => board,
    getStory: (): StoryState => story,
    getPowers: (): PowerState => powers,
  };
}

type Context = ReturnType<typeof createV04V06Room>;

function enterMainAction(context: Context): void {
  const snapshot = context.rooms.getSnapshot(
    ROOM_CODE,
    context.host.session.playerId,
  );
  if (snapshot.game?.phase === "VISITOR_MAIN_ACTION") {
    return;
  }
  context.rooms.performAction(
    ROOM_CODE,
    context.host.session.playerId,
    {
      type: "noise.flip",
      cardPosition: 0,
      actionId: "v456-main-action",
    },
  );
}

function declareItem(
  context: Context,
  cardId: VisitorItemActionCardId,
  request: VisitorItemUseRequest,
  actionId = `v456-declare-${cardId}`,
  playerId = context.host.session.playerId,
) {
  return context.rooms.performAction(ROOM_CODE, playerId, {
    type: "visitor.action.declare",
    action: {
      type: "useVisitorItem",
      cardId,
      request,
    },
    actionId,
  });
}

function declineInterrupt(context: Context, actionId = "v456-no-interrupt") {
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
    {
      type: "power.p06.decline",
      actionId,
    },
  ).snapshot;
}

function resolveItem(
  context: Context,
  actionId = "v456-resolve",
) {
  return context.rooms.performAction(
    ROOM_CODE,
    context.host.session.playerId,
    {
      type: "visitor.action.resolve",
      actionId,
    },
  );
}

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
  story.emptyTileIds = story.emptyTileIds.filter(
    (candidate) => candidate !== tileId,
  );
  story.locationTiles = story.locationTiles.filter(
    (entry) => entry.tileId !== tileId,
  );
  for (const record of Object.values(story.hakobitoByPlayer)) {
    record.locationTiles = record.locationTiles.filter(
      (entry) => entry.tileId !== tileId,
    );
  }
  if (
    story.hakoStolenItem?.kind === "story-tile" &&
    story.hakoStolenItem.tileId === tileId
  ) {
    story.hakoStolenItem = null;
  }
  delete story.tileFaceUp[tileId];
}

function placeRoomStacks(
  context: Context,
  roomId: string,
  stacks: string[][],
): string[] {
  const board = context.getBoard();
  const story = context.getStory();
  const slots = board.shadowSlots.filter((slot) => slot.roomId === roomId);
  assert.ok(slots.length >= stacks.length);
  for (const tileId of stacks.flat()) {
    detachTile(story, tileId);
  }
  for (const slot of slots) {
    story.slots[slot.shadowId] = [];
    story.faceUp[slot.shadowId] = false;
  }
  stacks.forEach((tileIds, index) => {
    const slot = slots[index];
    assert.ok(slot);
    story.slots[slot.shadowId] = [...tileIds];
    story.faceUp[slot.shadowId] = tileIds.some(
      (tileId) => story.tileFaceUp[tileId] ?? false,
    );
  });
  return slots.slice(0, stacks.length).map((slot) => slot.shadowId);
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
  const slot = board.shadowSlots.find(
    (candidate) => candidate.roomId === roomId,
  );
  assert.ok(slot);
  story.slots[slot.shadowId] = [
    ...(story.slots[slot.shadowId] ?? []),
    "ST-HAKO-01",
  ];
  story.hakoShadowId = slot.shadowId;
  board.hakoRoomId = roomId;
}

function adjacentBarrier(context: Context) {
  const currentRoomId =
    context.getBoard().positions[context.host.session.playerId];
  assert.ok(currentRoomId);
  const link = boardLinks(context.getBoard()).find(
    (candidate) =>
      candidate.fromRoomId === currentRoomId ||
      candidate.toRoomId === currentRoomId,
  );
  assert.ok(link);
  return {
    ...link,
    barrierId: "M01" as const,
    placedOnTurn: 4,
    removeOnTurn: 5,
  };
}

test("V04 Camera returns only a private boolean for any public room and is consumed once", () => {
  const withDiary = createV04V06Room({ cards: ["V04"] });
  const diaryShadow = placeRoomStacks(withDiary, "basement", [
    ["ST-DIARY-09"],
  ])[0];
  assert.ok(diaryShadow);
  enterMainAction(withDiary);
  const available = withDiary.rooms.getSnapshot(
    ROOM_CODE,
    withDiary.host.session.playerId,
  );
  assert.ok(available.visitorItemAction);
  assert.ok(
    available.visitorItemAction.cameraRoomIds.includes("basement"),
  );
  assert.ok(
    available.visitorItemAction.cameraRoomIds.includes("living-room"),
  );
  declareItem(
    withDiary,
    "V04",
    { kind: "camera", roomId: "basement" },
    "v04-camera-declare",
  );
  declineInterrupt(withDiary, "v04-camera-no-interrupt");
  const resolved = resolveItem(withDiary, "v04-camera-resolve");
  const camera = resolved.snapshot.lastVisitorItemUse?.cameraResult;
  assert.equal(camera?.hasDiary, true);
  assert.equal(camera?.roomId, "basement");
  const serialized = JSON.stringify(resolved.snapshot.lastVisitorItemUse);
  assert.equal(serialized.includes("ST-DIARY-09"), false);
  assert.equal(serialized.includes(diaryShadow), false);
  assert.equal(serialized.includes('"count"'), false);
  assert.equal(
    withDiary.rooms.getSnapshot(
      ROOM_CODE,
      withDiary.second.session.playerId,
    ).lastVisitorItemUse,
    null,
  );
  assert.deepEqual(
    resolved.snapshot.yourVisitorItemCards.map((card) => card.id),
    [],
  );
  assert.equal(
    resolved.snapshot.visitorItemTable.some(
      (entry) => entry.card.id === "V04",
    ),
    false,
  );
  assert.equal(
    withDiary.rooms.getSnapshot(
      ROOM_CODE,
      withDiary.second.session.playerId,
    ).visitorItemTable.some((entry) => entry.card.id === "V04"),
    false,
  );
  assert.equal(withDiary.getStory().visitorItemsOutOfPlay.length, 1);
  assert.equal(
    withDiary.getStory().visitorItemsOutOfPlay[0]?.ownerPlayerId,
    withDiary.host.session.playerId,
  );
  const duplicate = resolveItem(withDiary, "v04-camera-resolve");
  assert.equal(duplicate.duplicate, true);
  assert.equal(withDiary.getStory().visitorItemsOutOfPlay.length, 1);
  withDiary.rooms.reconnect(
    withDiary.host.session,
    "v04-camera-reconnected",
  );
  assert.equal(
    withDiary.rooms.getSnapshot(
      ROOM_CODE,
      withDiary.host.session.playerId,
    ).lastVisitorItemUse?.cameraResult?.hasDiary,
    true,
  );
  withDiary.rooms.performAction(
    ROOM_CODE,
    withDiary.host.session.playerId,
    {
      type: "turn.endVisitor",
      actionId: "v04-end-used-card-turn",
    },
  );
  const secondSnapshot = withDiary.rooms.getSnapshot(
    ROOM_CODE,
    withDiary.second.session.playerId,
  );
  const nextNoise = secondSnapshot.game?.noise.cards.find(
    (card) => card.status === "face-down",
  );
  assert.ok(nextNoise);
  withDiary.rooms.performAction(
    ROOM_CODE,
    withDiary.second.session.playerId,
    {
      type: "noise.flip",
      cardPosition: nextNoise.position,
      actionId: "v04-second-main-action",
    },
  );
  const moveTarget = withDiary.rooms.getSnapshot(
    ROOM_CODE,
    withDiary.second.session.playerId,
  ).board?.availableMoves[0];
  assert.ok(moveTarget);
  withDiary.getPowers().setPowers.left = "P07";
  const noLegalP07 = withDiary.rooms.performAction(
    ROOM_CODE,
    withDiary.second.session.playerId,
    {
      type: "visitor.action.declare",
      action: { type: "move", roomId: moveTarget },
      actionId: "v04-second-declare",
    },
  );
  assert.equal(
    noLegalP07.snapshot.game?.phase,
    "VISITOR_ACTION_DECLARED",
  );
  assert.throws(
    () =>
      withDiary.rooms.performAction(
        ROOM_CODE,
        withDiary.hako.session.playerId,
        {
          type: "power.p07.stealVisitorItem",
          cardId: "V04",
          actionId: "v04-p07-used-card",
        },
      ),
    ruleError("INVALID_PHASE"),
  );

  const withoutDiary = createV04V06Room({ cards: ["V04"] });
  placeRoomStacks(withoutDiary, "living-room", [["ST-ITEM-06"]]);
  enterMainAction(withoutDiary);
  declareItem(
    withoutDiary,
    "V04",
    { kind: "camera", roomId: "living-room" },
    "v04-camera-empty-declare",
  );
  declineInterrupt(withoutDiary, "v04-camera-empty-no-interrupt");
  const empty = resolveItem(withoutDiary, "v04-camera-empty-resolve");
  assert.equal(empty.snapshot.lastVisitorItemUse?.cameraResult?.hasDiary, false);
});

test("V04-V06 keep official pending data separate from private house rule data", () => {
  const context = createV04V06Room();
  const cards = context.rooms.getSnapshot(
    ROOM_CODE,
    context.host.session.playerId,
  ).yourVisitorItemCards;
  for (const cardId of ["V04", "V05", "V06"] as const) {
    const card = cards.find((candidate) => candidate.id === cardId);
    assert.ok(card);
    assert.equal(card.officialNumber, null);
    assert.equal(card.officialName, null);
    assert.equal(card.officialText, null);
    assert.equal(card.verification, "pending");
    assert.equal(card.houseRule?.houseRuleVersion, "0.1");
    assert.equal(card.houseRule?.houseRuleApproval, "user-confirmed");
    assert.equal(card.houseRule?.source, "private-house-rule");
    assert.ok(card.houseRule?.houseRuleName);
    assert.ok(card.houseRule?.houseRuleText);
  }

  const conflict = createV04V06Room({ cards: ["V04"] });
  enterMainAction(conflict);
  declareItem(
    conflict,
    "V04",
    { kind: "camera", roomId: "basement" },
    "v04-conflict-id",
  );
  assert.throws(
    () =>
      declareItem(
        conflict,
        "V04",
        { kind: "camera", roomId: "living-room" },
        "v04-conflict-id",
      ),
    ruleError("ACTION_ID_CONFLICT"),
  );

  const used = createV04V06Room({ cards: ["V04"] });
  enterMainAction(used);
  declareItem(
    used,
    "V04",
    { kind: "camera", roomId: "living-room" },
    "v04-out-of-play-declare",
  );
  declineInterrupt(used, "v04-out-of-play-no-interrupt");
  resolveItem(used, "v04-out-of-play-resolve");
  used.getStory().visitorItemCards[used.host.session.playerId] = ["V04"];
  assert.throws(
    () => assertUniqueStoryObjectState(used.getStory()),
    ruleError("DUPLICATE_VISITOR_ITEM_CARD_STATE"),
  );
});

test("V04 Camera includes dynamic Suitcase Shadows and rejects P10 or same-room Hako use", () => {
  const dynamic = createV04V06Room({ cards: ["V04"] });
  const board = dynamic.getBoard();
  const story = dynamic.getStory();
  const suitcase = createSuitcaseShadowSlot(board, "basement");
  board.shadowSlots.push(suitcase);
  detachTile(story, "ST-DIARY-10");
  story.slots[suitcase.shadowId] = ["ST-DIARY-10"];
  story.faceUp[suitcase.shadowId] = false;
  enterMainAction(dynamic);
  declareItem(
    dynamic,
    "V04",
    { kind: "camera", roomId: "basement" },
    "v04-dynamic-declare",
  );
  declineInterrupt(dynamic, "v04-dynamic-no-interrupt");
  assert.equal(
    resolveItem(dynamic, "v04-dynamic-resolve").snapshot.lastVisitorItemUse
      ?.cameraResult?.hasDiary,
    true,
  );

  const p10 = createV04V06Room({ cards: ["V04"] });
  enterMainAction(p10);
  p10.getPowers().p10State = {
    cardId: "P10",
    usedThisGame: true,
    status: "active",
    triggeredByPlayerId: p10.hako.session.playerId,
    triggerTurnId: "p10-turn",
    targetRoomId: "living-room",
    completedByPlayerId: null,
    completedAtActivation: false,
  };
  assert.equal(
    p10.rooms.getSnapshot(ROOM_CODE, p10.host.session.playerId)
      .visitorItemAction,
    null,
  );
  assert.throws(
    () =>
      declareItem(
        p10,
        "V04",
        { kind: "camera", roomId: "living-room" },
        "v04-p10-declare",
      ),
    ruleError("P10_MOVE_ONLY"),
  );

  const sameRoom = createV04V06Room({ cards: ["V04"] });
  enterMainAction(sameRoom);
  moveHakoToRoom(
    sameRoom,
    sameRoom.getBoard().positions[sameRoom.host.session.playerId] ?? "",
  );
  const died = declareItem(
    sameRoom,
    "V04",
    { kind: "camera", roomId: "living-room" },
    "v04-same-room",
  );
  assert.equal(died.snapshot.lastVisitorItemUse, null);
  assert.equal(died.snapshot.you.role, "hakobito");
  assert.equal(
    died.snapshot.lastPublicEnemyReveal?.sourceCardId,
    "V04",
  );
  assert.equal(
    died.snapshot.lastPublicEnemyReveal?.tile.id,
    "ST-HAKO-01",
  );
  assert.equal(sameRoom.getStory().visitorItemsOutOfPlay.length, 0);
  assert.deepEqual(
    sameRoom.getStory().visitorItemCards[sameRoom.host.session.playerId] ??
      [],
    [],
  );
});

test("V04 Camera remains unused when P06 or P07 interrupts the declaration", () => {
  const p06 = createV04V06Room({ cards: ["V04"] });
  placeRoomStacks(p06, "1f-hall", [["ST-ITEM-06"]]);
  p06.getPowers().setPowers.left = "P06";
  enterMainAction(p06);
  declareItem(
    p06,
    "V04",
    { kind: "camera", roomId: "living-room" },
    "v04-p06-declare",
  );
  p06.rooms.performAction(
    ROOM_CODE,
    p06.hako.session.playerId,
    { type: "power.p06.interrupt", actionId: "v04-p06-interrupt" },
  );
  assert.equal(
    p06.getStory().visitorItemCards[p06.host.session.playerId]?.includes("V04"),
    true,
  );
  assert.equal(p06.getStory().visitorItemsOutOfPlay.length, 0);

  const p07 = createV04V06Room({ cards: ["V04"] });
  p07.getPowers().setPowers.right = "P07";
  enterMainAction(p07);
  declareItem(
    p07,
    "V04",
    { kind: "camera", roomId: "living-room" },
    "v04-p07-declare",
  );
  p07.rooms.performAction(
    ROOM_CODE,
    p07.hako.session.playerId,
    {
      type: "power.p07.stealVisitorItem",
      cardId: "V04",
      actionId: "v04-p07-steal",
    },
  );
  assert.equal(p07.getStory().visitorItemsOutOfPlay.length, 0);
  const stolen = p07.getStory().hakoStolenItem;
  assert.ok(stolen?.kind === "visitor-item");
  assert.equal(stolen.cardId, "V04");
});

test("V05 Flashlight reveals every stacked tile in order without changing board state", () => {
  const context = createV04V06Room({ cards: ["V05"] });
  const roomId =
    context.getBoard().positions[context.host.session.playerId];
  assert.ok(roomId);
  placeRoomStacks(context, roomId, [
    ["ST-ITEM-06", "ST-HAKOBITO-02", "ST-DIARY-03"],
  ]);
  assert.equal(context.getStory().tileFaceUp["ST-ITEM-06"], undefined);
  const slotsBefore = structuredClone(context.getStory().slots);
  const faceUpBefore = structuredClone(context.getStory().faceUp);
  const tileFaceUpBefore = structuredClone(context.getStory().tileFaceUp);
  const emptyBefore = [...context.getStory().emptyTileIds];
  enterMainAction(context);
  const visible = context.rooms.getSnapshot(
    ROOM_CODE,
    context.host.session.playerId,
  );
  const shadowId = visible.visitorItemAction?.flashlightShadowIds[0];
  assert.ok(shadowId);
  declareItem(
    context,
    "V05",
    { kind: "flashlight", shadowId },
    "v05-flashlight-declare",
  );
  declineInterrupt(context, "v05-flashlight-no-interrupt");
  const resolved = resolveItem(context, "v05-flashlight-resolve");
  const flashlight = resolved.snapshot.lastVisitorItemUse?.flashlightResult;
  assert.deepEqual(
    flashlight?.inspectedTiles.map((tile) => tile.id),
    ["ST-ITEM-06", "ST-HAKOBITO-02", "ST-DIARY-03"],
  );
  assert.equal(flashlight?.enemyDetected, true);
  assert.equal(resolved.snapshot.you.role, "visitor");
  assert.equal(
    context.getStory().hakobitoByPlayer[context.host.session.playerId],
    undefined,
  );
  assert.deepEqual(context.getStory().slots, slotsBefore);
  assert.deepEqual(context.getStory().faceUp, faceUpBefore);
  assert.deepEqual(context.getStory().tileFaceUp, tileFaceUpBefore);
  assert.deepEqual(context.getStory().emptyTileIds, emptyBefore);
  const thirdSnapshot = context.rooms.getSnapshot(
    ROOM_CODE,
    context.third.session.playerId,
  );
  assert.equal(thirdSnapshot.lastVisitorItemUse, null);
  assert.equal(thirdSnapshot.log.join("\n").includes("敌人"), false);
  assert.equal(thirdSnapshot.log.join("\n").includes("Diary Page 3"), false);
  assert.equal(context.getStory().visitorItemsOutOfPlay[0]?.cardId, "V05");
  const duplicate = resolveItem(context, "v05-flashlight-resolve");
  assert.equal(duplicate.duplicate, true);
  context.rooms.reconnect(context.host.session, "v05-reconnected");
  assert.equal(
    context.rooms.getSnapshot(
      ROOM_CODE,
      context.host.session.playerId,
    ).lastVisitorItemUse?.flashlightResult?.enemyDetected,
    true,
  );
});

test("V05 survives Hakobito discovery but still dies from the common Hako same-room rule", () => {
  const context = createV04V06Room({ cards: ["V05"] });
  const roomId =
    context.getBoard().positions[context.host.session.playerId];
  assert.ok(roomId);
  const shadowId = placeRoomStacks(context, roomId, [
    ["ST-HAKOBITO-02", "ST-DIARY-02"],
  ])[0];
  assert.ok(shadowId);
  enterMainAction(context);
  declareItem(
    context,
    "V05",
    { kind: "flashlight", shadowId },
    "v05-hako-shadow-declare",
  );
  declineInterrupt(context, "v05-hako-shadow-no-interrupt");
  const result = resolveItem(context, "v05-hako-shadow-resolve");
  assert.equal(result.snapshot.lastVisitorItemUse?.flashlightResult?.enemyDetected, true);
  assert.equal(result.snapshot.you.role, "visitor");

  const sameRoom = createV04V06Room({ cards: ["V05"] });
  enterMainAction(sameRoom);
  const currentRoom =
    sameRoom.getBoard().positions[sameRoom.host.session.playerId];
  assert.ok(currentRoom);
  const target = placeRoomStacks(sameRoom, currentRoom, [
    ["ST-ITEM-06"],
  ])[0];
  assert.ok(target);
  moveHakoToRoom(sameRoom, currentRoom);
  const died = declareItem(
    sameRoom,
    "V05",
    { kind: "flashlight", shadowId: target },
    "v05-same-room",
  );
  assert.equal(died.snapshot.lastVisitorItemUse, null);
  assert.equal(died.snapshot.you.role, "hakobito");
  assert.equal(
    died.snapshot.lastPublicEnemyReveal?.sourceCardId,
    "V05",
  );
  assert.equal(
    died.snapshot.lastPublicEnemyReveal?.tile.displayName,
    "Hako Onna",
  );
  assert.equal(sameRoom.getStory().visitorItemsOutOfPlay.length, 0);
});

test("same-room V06 publicly reveals Hako before Crowbar resolves", () => {
  const context = createV04V06Room({ cards: ["V06"] });
  const roomId =
    context.getBoard().positions[context.host.session.playerId];
  assert.ok(roomId);
  context.getPowers().doorBarrier = adjacentBarrier(context);
  moveHakoToRoom(context, roomId);
  enterMainAction(context);
  const died = declareItem(
    context,
    "V06",
    { kind: "crowbar" },
    "v06-same-room-declare",
  );
  assert.equal(died.snapshot.you.role, "hakobito");
  assert.equal(
    died.snapshot.lastPublicEnemyReveal?.sourceCardId,
    "V06",
  );
  assert.equal(
    died.snapshot.lastPublicEnemyReveal?.roomId,
    roomId,
  );
  assert.equal(context.getPowers().doorBarrier?.barrierId, "M01");
  assert.equal(context.getStory().visitorItemsOutOfPlay.length, 0);
});

test("V05 Flashlight is preserved by P06/P07 and blocked by P10", () => {
  const p06 = createV04V06Room({ cards: ["V05"] });
  const p06Room = p06.getBoard().positions[p06.host.session.playerId];
  assert.ok(p06Room);
  const p06Shadow = placeRoomStacks(p06, p06Room, [["ST-ITEM-06"]])[0];
  assert.ok(p06Shadow);
  p06.getPowers().setPowers.left = "P06";
  enterMainAction(p06);
  declareItem(
    p06,
    "V05",
    { kind: "flashlight", shadowId: p06Shadow },
    "v05-p06-declare",
  );
  p06.rooms.performAction(
    ROOM_CODE,
    p06.hako.session.playerId,
    { type: "power.p06.interrupt", actionId: "v05-p06-interrupt" },
  );
  assert.equal(
    p06.getStory().visitorItemCards[p06.host.session.playerId]?.includes("V05"),
    true,
  );

  const p07 = createV04V06Room({ cards: ["V05"] });
  const p07Room = p07.getBoard().positions[p07.host.session.playerId];
  assert.ok(p07Room);
  const p07Shadow = placeRoomStacks(p07, p07Room, [["ST-ITEM-06"]])[0];
  assert.ok(p07Shadow);
  p07.getPowers().setPowers.left = "P07";
  enterMainAction(p07);
  declareItem(
    p07,
    "V05",
    { kind: "flashlight", shadowId: p07Shadow },
    "v05-p07-declare",
  );
  p07.rooms.performAction(
    ROOM_CODE,
    p07.hako.session.playerId,
    {
      type: "power.p07.stealVisitorItem",
      cardId: "V05",
      actionId: "v05-p07-steal",
    },
  );
  assert.equal(p07.getStory().visitorItemsOutOfPlay.length, 0);

  const p10 = createV04V06Room({ cards: ["V05"] });
  const p10Room = p10.getBoard().positions[p10.host.session.playerId];
  assert.ok(p10Room);
  const p10Shadow = placeRoomStacks(p10, p10Room, [["ST-ITEM-06"]])[0];
  assert.ok(p10Shadow);
  enterMainAction(p10);
  p10.getPowers().p10State = {
    cardId: "P10",
    usedThisGame: true,
    status: "active",
    triggeredByPlayerId: p10.hako.session.playerId,
    triggerTurnId: "p10-turn",
    targetRoomId: "living-room",
    completedByPlayerId: null,
    completedAtActivation: false,
  };
  assert.throws(
    () =>
      declareItem(
        p10,
        "V05",
        { kind: "flashlight", shadowId: p10Shadow },
        "v05-p10-declare",
      ),
    ruleError("P10_MOVE_ONLY"),
  );
});

test("V06 Crowbar removes only an adjacent public Barrier and preserves P03 history", () => {
  const context = createV04V06Room({ cards: ["V06"] });
  const barrier = adjacentBarrier(context);
  context.getPowers().doorBarrier = barrier;
  context.getPowers().lastP03ActivationTurn = 7;
  enterMainAction(context);
  const availability = context.rooms.getSnapshot(
    ROOM_CODE,
    context.host.session.playerId,
  ).visitorItemAction;
  assert.equal(availability?.crowbarAvailable, true);
  assert.equal(availability?.crowbarBarrier?.fromRoomId, barrier.fromRoomId);
  declareItem(
    context,
    "V06",
    { kind: "crowbar" },
    "v06-crowbar-declare",
  );
  declineInterrupt(context, "v06-crowbar-no-interrupt");
  const resolved = resolveItem(context, "v06-crowbar-resolve");
  assert.equal(context.getPowers().doorBarrier, null);
  assert.equal(context.getPowers().lastP03ActivationTurn, 7);
  assert.equal(
    resolved.snapshot.lastVisitorItemUse?.crowbarResult?.removedBarrier.linkId,
    barrier.linkId,
  );
  assert.equal(
    resolved.snapshot.powerTable?.doorBarrier,
    null,
  );
  assert.equal(
    context.rooms.getSnapshot(
      ROOM_CODE,
      context.second.session.playerId,
    ).powerTable?.doorBarrier,
    null,
  );
  assert.equal(
    context.rooms.getSnapshot(
      ROOM_CODE,
      context.second.session.playerId,
    ).lastVisitorItemUse,
    null,
  );
  assert.equal(context.getStory().visitorItemsOutOfPlay.length, 1);
  assert.equal(
    resolveItem(context, "v06-crowbar-resolve").duplicate,
    true,
  );
  assert.equal(context.getStory().visitorItemsOutOfPlay.length, 1);

  const nonAdjacent = createV04V06Room({ cards: ["V06"] });
  const currentRoom =
    nonAdjacent.getBoard().positions[nonAdjacent.host.session.playerId];
  const link = boardLinks(nonAdjacent.getBoard()).find(
    (candidate) =>
      candidate.fromRoomId !== currentRoom &&
      candidate.toRoomId !== currentRoom,
  );
  assert.ok(link);
  nonAdjacent.getPowers().doorBarrier = {
    ...link,
    barrierId: "M01",
    placedOnTurn: 2,
    removeOnTurn: 3,
  };
  enterMainAction(nonAdjacent);
  assert.throws(
    () =>
      declareItem(
        nonAdjacent,
        "V06",
        { kind: "crowbar" },
        "v06-non-adjacent",
      ),
    ruleError("CROWBAR_BARRIER_UNAVAILABLE"),
  );
  assert.equal(nonAdjacent.getBoard().mainActionUsed, false);
  assert.equal(
    nonAdjacent.getStory().visitorItemCards[
      nonAdjacent.host.session.playerId
    ]?.includes("V06"),
    true,
  );
});

test("V06 Crowbar fails atomically without a Barrier and is preserved by P06/P07", () => {
  const missing = createV04V06Room({ cards: ["V06"] });
  enterMainAction(missing);
  assert.throws(
    () =>
      declareItem(
        missing,
        "V06",
        { kind: "crowbar" },
        "v06-missing-barrier",
      ),
    ruleError("CROWBAR_BARRIER_UNAVAILABLE"),
  );
  assert.equal(missing.getBoard().mainActionUsed, false);
  assert.equal(missing.getStory().visitorItemsOutOfPlay.length, 0);

  const p06 = createV04V06Room({ cards: ["V06"] });
  p06.getPowers().doorBarrier = adjacentBarrier(p06);
  p06.getPowers().setPowers.left = "P06";
  placeRoomStacks(
    p06,
    p06.getBoard().positions[p06.host.session.playerId] ?? "",
    [["ST-ITEM-06"]],
  );
  enterMainAction(p06);
  declareItem(
    p06,
    "V06",
    { kind: "crowbar" },
    "v06-p06-declare",
  );
  p06.rooms.performAction(
    ROOM_CODE,
    p06.hako.session.playerId,
    { type: "power.p06.interrupt", actionId: "v06-p06-interrupt" },
  );
  assert.notEqual(p06.getPowers().doorBarrier, null);
  assert.equal(
    p06.getStory().visitorItemCards[p06.host.session.playerId]?.includes("V06"),
    true,
  );

  const p07 = createV04V06Room({ cards: ["V06"] });
  p07.getPowers().doorBarrier = adjacentBarrier(p07);
  p07.getPowers().setPowers.right = "P07";
  enterMainAction(p07);
  declareItem(
    p07,
    "V06",
    { kind: "crowbar" },
    "v06-p07-declare",
  );
  p07.rooms.performAction(
    ROOM_CODE,
    p07.hako.session.playerId,
    {
      type: "power.p07.stealVisitorItem",
      cardId: "V06",
      actionId: "v06-p07-steal",
    },
  );
  assert.notEqual(p07.getPowers().doorBarrier, null);
  assert.equal(p07.getStory().visitorItemsOutOfPlay.length, 0);
});

test("V06 Crowbar is blocked by P10 Move-only", () => {
  const context = createV04V06Room({ cards: ["V06"] });
  context.getPowers().doorBarrier = adjacentBarrier(context);
  enterMainAction(context);
  context.getPowers().p10State = {
    cardId: "P10",
    usedThisGame: true,
    status: "active",
    triggeredByPlayerId: context.hako.session.playerId,
    triggerTurnId: "v06-p10-turn",
    targetRoomId: "living-room",
    completedByPlayerId: null,
    completedAtActivation: false,
  };
  assert.throws(
    () =>
      declareItem(
        context,
        "V06",
        { kind: "crowbar" },
        "v06-p10-declare",
      ),
    ruleError("P10_MOVE_ONLY"),
  );
  assert.notEqual(context.getPowers().doorBarrier, null);
});

test("V06 Barrier removal, out-of-play card, and private result survive SQLite restart", () => {
  const directory = mkdtempSync(join(tmpdir(), "hako-v456-"));
  const databasePath = join(directory, "v456.sqlite");
  let firstDatabase: ReturnType<typeof openHakoDatabase> | null = null;
  let secondDatabase: ReturnType<typeof openHakoDatabase> | null = null;
  try {
    firstDatabase = openHakoDatabase(databasePath);
    const firstRepository = new SqliteRoomRepository(firstDatabase);
    const first = createV04V06Room({
      cards: ["V06"],
      repository: firstRepository,
    });
    const initialBarrier = adjacentBarrier(first);
    first.getPowers().doorBarrier = initialBarrier;
    const removedLinkId = initialBarrier.linkId;
    first.getPowers().lastP03ActivationTurn = 11;
    enterMainAction(first);
    declareItem(
      first,
      "V06",
      { kind: "crowbar" },
      "v06-restart-declare",
    );
    declineInterrupt(first, "v06-restart-no-interrupt");
    resolveItem(first, "v06-restart-resolve");
    assert.equal(first.getPowers().doorBarrier, null);
    firstRepository.close();
    firstDatabase = null;

    secondDatabase = openHakoDatabase(databasePath);
    const secondRepository = new SqliteRoomRepository(secondDatabase);
    const restoredRecord = secondRepository.loadRooms()[0];
    assert.ok(restoredRecord);
    const restoredStory = restoredRecord.story as StoryState;
    const restoredPowers = restoredRecord.powers as PowerState;
    assert.equal(restoredPowers.doorBarrier, null);
    assert.equal(restoredPowers.lastP03ActivationTurn, 11);
    assert.deepEqual(
      restoredStory.visitorItemsOutOfPlay.map((record) => record.cardId),
      ["V06"],
    );
    assert.equal(
      restoredStory.visitorItemCards[first.host.session.playerId]?.includes(
        "V06",
      ) ?? false,
      false,
    );
    const restoredRooms = new RoomManager({
      ...deterministicOptions({
        roomCodeFactory: () => ROOM_CODE,
      }),
      repository: secondRepository,
    });
    const restoredSnapshot = restoredRooms.getSnapshot(
      ROOM_CODE,
      first.host.session.playerId,
    );
    assert.equal(
      restoredSnapshot.lastVisitorItemUse?.crowbarResult?.removedBarrier.linkId,
      removedLinkId,
    );
    assert.equal(restoredSnapshot.powerTable?.doorBarrier, null);
    secondRepository.close();
    secondDatabase = null;
  } finally {
    if (firstDatabase) {
      firstDatabase.close();
    }
    if (secondDatabase) {
      secondDatabase.close();
    }
    rmSync(directory, { recursive: true, force: true });
  }
});
