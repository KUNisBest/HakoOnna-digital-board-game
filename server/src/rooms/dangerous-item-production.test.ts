import assert from "node:assert/strict";
import test from "node:test";

import type { GameActionPayload } from "@hako/shared";

import type { BoardState } from "../game/board.ts";
import { createPowerState, type PowerState } from "../game/powers.ts";
import {
  createHakobitoMovePreview,
  createHakobitoFromDeath,
  createStoryState,
  finishHakobitoTurn,
  hakoTurnView,
  isAllHakobitoReady,
  moveHakobito,
  type StoryState,
} from "../game/story.ts";
import { RuleError } from "../rules/noise.ts";
import { RoomManager } from "./room-manager.ts";

const ROOM_CODE = "DNGMAT";

function ruleError(code: string) {
  return (error: unknown) =>
    error instanceof RuleError && error.code === code;
}

function createDangerousItemRoom(options: { setP06?: boolean } = {}) {
  let boardState: BoardState | null = null;
  let storyState: StoryState | null = null;
  let powerState: PowerState | null = null;
  const rooms = new RoomManager({
    roomCodeFactory: () => ROOM_CODE,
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
        initialHand: options.setP06 ? ["P06"] : [],
      });
      if (options.setP06) {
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
    "socket-danger-a",
  );
  const second = rooms.joinRoom(
    { roomCode: ROOM_CODE, displayName: "访客乙" },
    "socket-danger-b",
  );
  const hako = rooms.joinRoom(
    { roomCode: ROOM_CODE, displayName: "箱女" },
    "socket-danger-c",
  );
  rooms.startGame(ROOM_CODE, host.session.playerId);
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

function hallShadow(context: ReturnType<typeof createDangerousItemRoom>) {
  const shadow = context
    .getBoard()
    .shadowSlots.find((slot) => slot.roomId === "1f-hall");
  assert.ok(shadow);
  return shadow;
}

function setTargetStack(
  context: ReturnType<typeof createDangerousItemRoom>,
  shadowId: string,
  tileIds: string[],
) {
  const board = context.getBoard();
  const story = context.getStory();
  for (const slots of Object.values(story.slots)) {
    for (const tileId of tileIds) {
      const index = slots.indexOf(tileId);
      if (index >= 0) {
        slots.splice(index, 1);
      }
    }
  }
  story.slots[shadowId] = [...tileIds];
  if (tileIds.includes("ST-HAKO-01")) {
    const slot = board.shadowSlots.find(
      (candidate) => candidate.shadowId === shadowId,
    );
    assert.ok(slot);
    story.hakoShadowId = shadowId;
    board.hakoRoomId = slot.roomId;
  }
}

function moveHakoAwayFromHall(
  context: ReturnType<typeof createDangerousItemRoom>,
) {
  const board = context.getBoard();
  const story = context.getStory();
  for (const slots of Object.values(story.slots)) {
    const index = slots.indexOf("ST-HAKO-01");
    if (index >= 0) {
      slots.splice(index, 1);
    }
  }
  const target = board.shadowSlots.find(
    (slot) => slot.roomId !== "1f-hall",
  );
  assert.ok(target);
  story.slots[target.shadowId] = [
    ...(story.slots[target.shadowId] ?? []),
    "ST-HAKO-01",
  ];
  story.hakoShadowId = target.shadowId;
  board.hakoRoomId = target.roomId;
}

function enterMainAction(
  context: ReturnType<typeof createDangerousItemRoom>,
  playerId: string,
  cardPosition: number,
  suffix: string,
) {
  return context.rooms.performAction(ROOM_CODE, playerId, {
    type: "noise.flip",
    cardPosition,
    actionId: `danger-${suffix}-noise`,
  }).snapshot;
}

function declare(
  context: ReturnType<typeof createDangerousItemRoom>,
  playerId: string,
  action: Extract<
    GameActionPayload,
    { type: "visitor.action.declare" }
  >["action"],
  suffix: string,
) {
  return context.rooms.performAction(ROOM_CODE, playerId, {
    type: "visitor.action.declare",
    action,
    actionId: `danger-${suffix}-declare`,
  });
}

function declineInterrupt(
  context: ReturnType<typeof createDangerousItemRoom>,
  suffix: string,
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
    {
      type: "power.p06.decline",
      actionId: `danger-${suffix}-decline`,
    },
  ).snapshot;
}

function resolve(
  context: ReturnType<typeof createDangerousItemRoom>,
  playerId: string,
  suffix: string,
) {
  return context.rooms.performAction(ROOM_CODE, playerId, {
    type: "visitor.action.resolve",
    actionId: `danger-${suffix}-resolve`,
  });
}

function killHostAtHako(
  context: ReturnType<typeof createDangerousItemRoom>,
) {
  const hall = hallShadow(context);
  setTargetStack(context, hall.shadowId, ["ST-HAKO-01"]);
  const hostId = context.host.session.playerId;
  enterMainAction(context, hostId, 0, "host-kill");
  declare(
    context,
    hostId,
    { type: "peek", shadowId: hall.shadowId },
    "host-kill",
  );
  declineInterrupt(context, "host-kill");
  resolve(context, hostId, "host-kill");
  assert.equal(
    context.getStory().hakobitoByPlayer[hostId]?.tileId,
    "ST-HAKOBITO-01",
  );
  return hall;
}

function secondAttacks(
  context: ReturnType<typeof createDangerousItemRoom>,
  itemId: "ST-ITEM-08" | "ST-ITEM-09" | "ST-ITEM-10",
  shadowId: string,
  suffix: string,
) {
  const secondId = context.second.session.playerId;
  context.getStory().carried[secondId] = [itemId];
  enterMainAction(context, secondId, 1, suffix);
  declare(
    context,
    secondId,
    { type: "useItem", itemId, shadowId },
    suffix,
  );
  declineInterrupt(context, suffix);
  return resolve(context, secondId, suffix);
}

test("production danger path removes one or multiple Hakobito without killing the attacker", () => {
  const single = createDangerousItemRoom();
  const singleHall = killHostAtHako(single);
  moveHakoAwayFromHall(single);
  const singleResult = secondAttacks(
    single,
    "ST-ITEM-08",
    singleHall.shadowId,
    "single-hakobito",
  ).snapshot;
  const hostId = single.host.session.playerId;
  assert.equal(
    singleResult.lastDangerousItemUse?.outcome,
    "hakobito-removed",
  );
  assert.equal(singleResult.lastDangerousItemUse?.userDied, false);
  assert.equal(singleResult.you.role, "visitor");
  assert.deepEqual(single.getStory().slots[singleHall.shadowId], []);
  assert.equal(
    single.getStory().hakobitoByPlayer[hostId]?.status,
    "eliminated",
  );
  assert.equal(isAllHakobitoReady(single.getStory()), true);
  const hakoView = hakoTurnView(single.getBoard(), single.getStory(), {
    legalRoomIds: [],
  });
  assert.equal(hakoView.allHakobitoReady, true);
  assert.equal(hakoView.allowedActions.includes("turn.endHakoOnna"), true);
  const hostView = single.rooms.getSnapshot(ROOM_CODE, hostId);
  assert.equal(hostView.hakobitoState?.status, "eliminated");
  assert.deepEqual(hostView.hakobitoState?.allowedActions, []);
  assert.equal(hostView.hakobitoState?.message.includes("无可用动作"), true);
  assert.throws(
    () =>
      single.rooms.previewHakobitoMove(
        ROOM_CODE,
        hostId,
        "1f-hall",
      ),
    ruleError("HAKOBITO_ELIMINATED"),
  );
  assert.throws(
    () =>
      createHakobitoMovePreview(
        single.getBoard(),
        single.getStory(),
        hostId,
        "1f-hall",
      ),
    ruleError("HAKOBITO_ELIMINATED"),
  );
  assert.throws(
    () => finishHakobitoTurn(single.getStory(), hostId),
    ruleError("HAKOBITO_ELIMINATED"),
  );
  assert.throws(
    () =>
      moveHakobito(single.getBoard(), single.getStory(), hostId, {
        roomId: "1f-hall",
        shadowId: singleHall.shadowId,
        flipFaceDown: [],
      }),
    ruleError("HAKOBITO_ELIMINATED"),
  );
  assert.throws(
    () =>
      single.rooms.performAction(ROOM_CODE, hostId, {
        type: "hakobito.finish",
        actionId: "eliminated-finish",
      }),
    (error: unknown) =>
      error instanceof RuleError &&
      ["HAKOBITO_ELIMINATED", "INVALID_PHASE"].includes(error.code),
  );

  const multiple = createDangerousItemRoom();
  const multipleHall = killHostAtHako(multiple);
  createHakobitoFromDeath(
    multiple.getBoard(),
    multiple.getStory(),
    "synthetic-hakobito",
    multipleHall.shadowId,
  );
  moveHakoAwayFromHall(multiple);
  const multipleResult = secondAttacks(
    multiple,
    "ST-ITEM-09",
    multipleHall.shadowId,
    "multiple-hakobito",
  ).snapshot;
  assert.equal(
    multipleResult.lastDangerousItemUse?.outcome,
    "hakobito-removed",
  );
  assert.deepEqual(
    multipleResult.lastDangerousItemUse?.removedHakobitoPlayerIds,
    [multiple.host.session.playerId, "synthetic-hakobito"],
  );
  assert.deepEqual(multiple.getStory().slots[multipleHall.shadowId], []);
});

test("Hako plus Hakobito uses the real weakness and stops before clearing the stack", () => {
  const context = createDangerousItemRoom();
  const hall = killHostAtHako(context);
  context.getStory().weaknessTileId = "ST-WEAKNESS-02";
  const result = secondAttacks(
    context,
    "ST-ITEM-09",
    hall.shadowId,
    "mixed-correct",
  ).snapshot;
  assert.equal(result.game?.phase, "GAME_OVER");
  assert.equal(result.game?.winner, "visitors");
  assert.equal(result.game?.endReason, "hako-onna-defeated");
  assert.equal(result.lastDangerousItemUse?.outcome, "hako-defeated");
  assert.equal(result.lastDangerousItemUse?.userDied, false);
  assert.deepEqual(result.lastDangerousItemUse?.removedTileIds, []);
  assert.deepEqual(context.getStory().slots[hall.shadowId], [
    "ST-HAKO-01",
    "ST-HAKOBITO-01",
  ]);
  assert.equal(
    context.getStory().hakobitoByPlayer[
      context.host.session.playerId
    ]?.status,
    "active",
  );
});

test("Hako plus Hakobito on a wrong weakness keeps Hako and creates the attacker Hakobito", () => {
  const context = createDangerousItemRoom();
  const hall = killHostAtHako(context);
  context.getStory().weaknessTileId = "ST-WEAKNESS-01";
  const result = secondAttacks(
    context,
    "ST-ITEM-09",
    hall.shadowId,
    "mixed-wrong",
  ).snapshot;
  assert.equal(result.lastDangerousItemUse?.outcome, "wrong-weakness");
  assert.equal(result.lastDangerousItemUse?.userDied, true);
  assert.deepEqual(context.getStory().slots[hall.shadowId], [
    "ST-HAKO-01",
    "ST-HAKOBITO-02",
  ]);
  assert.equal(
    context.getStory().hakobitoByPlayer[
      context.host.session.playerId
    ]?.status,
    "eliminated",
  );
  assert.equal(
    context.getStory().hakobitoByPlayer[
      context.second.session.playerId
    ]?.status,
    "active",
  );
  assert.equal(result.game?.winner, "hako-onna");
});

test("Hako plus an ordinary tile on a wrong weakness keeps only Hako in the Shadow", () => {
  const context = createDangerousItemRoom();
  const hall = hallShadow(context);
  setTargetStack(context, hall.shadowId, ["ST-HAKO-01", "ST-DIARY-03"]);
  context.getStory().weaknessTileId = "ST-WEAKNESS-01";
  const hostId = context.host.session.playerId;
  context.getStory().carried[hostId] = ["ST-ITEM-09"];
  enterMainAction(context, hostId, 0, "hako-ordinary");
  declare(
    context,
    hostId,
    { type: "useItem", itemId: "ST-ITEM-09", shadowId: hall.shadowId },
    "hako-ordinary",
  );
  declineInterrupt(context, "hako-ordinary");
  const result = resolve(context, hostId, "hako-ordinary").snapshot;
  assert.equal(result.lastDangerousItemUse?.outcome, "wrong-weakness");
  assert.equal(result.lastDangerousItemUse?.userDied, true);
  assert.deepEqual(context.getStory().slots[hall.shadowId], [
    "ST-HAKO-01",
    "ST-HAKOBITO-01",
  ]);
  assert.deepEqual(
    context.getStory().hakobitoByPlayer[hostId]?.locationTiles,
    [],
  );
});

test("an ordinary multi-tile target is fully removed without Empty or Diary unlock", () => {
  const context = createDangerousItemRoom();
  const hall = hallShadow(context);
  moveHakoAwayFromHall(context);
  setTargetStack(context, hall.shadowId, [
    "ST-DIARY-06",
    "ST-ITEM-05",
  ]);
  const hostId = context.host.session.playerId;
  context.getStory().carried[hostId] = ["ST-ITEM-10"];
  const emptyBefore = [...context.getStory().emptyTileIds];
  const diaryBefore = [...context.getStory().diaryTiles];
  enterMainAction(context, hostId, 0, "ordinary-stack");
  declare(
    context,
    hostId,
    { type: "useItem", itemId: "ST-ITEM-10", shadowId: hall.shadowId },
    "ordinary-stack",
  );
  declineInterrupt(context, "ordinary-stack");
  const result = resolve(context, hostId, "ordinary-stack").snapshot;
  assert.equal(result.lastDangerousItemUse?.outcome, "not-hako");
  assert.deepEqual(result.lastDangerousItemUse?.removedTileIds, [
    "ST-DIARY-06",
    "ST-ITEM-05",
  ]);
  assert.deepEqual(context.getStory().slots[hall.shadowId], []);
  assert.deepEqual(context.getStory().emptyTileIds, emptyBefore);
  assert.deepEqual(context.getStory().diaryTiles, diaryBefore);
  assert.equal(result.board?.mainActionUsed, true);
  assert.equal(result.you.role, "visitor");
});

test("an empty Shadow fails atomically with DANGEROUS_TARGET_EMPTY", () => {
  const context = createDangerousItemRoom();
  const hall = hallShadow(context);
  moveHakoAwayFromHall(context);
  context.getStory().slots[hall.shadowId] = [];
  const hostId = context.host.session.playerId;
  context.getStory().carried[hostId] = ["ST-ITEM-08"];
  enterMainAction(context, hostId, 0, "empty-target");
  const before = structuredClone({
    slots: context.getStory().slots,
    carried: context.getStory().carried,
    mainActionUsed: context.getBoard().mainActionUsed,
  });
  assert.throws(
    () =>
      declare(
        context,
        hostId,
        { type: "useItem", itemId: "ST-ITEM-08", shadowId: hall.shadowId },
        "empty-target",
      ),
    ruleError("DANGEROUS_TARGET_EMPTY"),
  );
  assert.deepEqual(
    {
      slots: context.getStory().slots,
      carried: context.getStory().carried,
      mainActionUsed: context.getBoard().mainActionUsed,
    },
    before,
  );
});

test("P06 cancels a same-room dangerous declaration before item or target changes", () => {
  const context = createDangerousItemRoom({ setP06: true });
  const hall = hallShadow(context);
  setTargetStack(context, hall.shadowId, ["ST-HAKO-01"]);
  const hostId = context.host.session.playerId;
  context.getStory().carried[hostId] = ["ST-ITEM-08"];
  enterMainAction(context, hostId, 0, "p06-same-room");
  declare(
    context,
    hostId,
    { type: "useItem", itemId: "ST-ITEM-08", shadowId: hall.shadowId },
    "p06-same-room",
  );
  const hakoView = context.rooms.getSnapshot(
    ROOM_CODE,
    context.hako.session.playerId,
  );
  assert.equal(
    hakoView.game?.allowedActions.includes("power.p06.interrupt"),
    true,
  );
  context.rooms.performAction(
    ROOM_CODE,
    context.hako.session.playerId,
    {
      type: "power.p06.interrupt",
      actionId: "danger-p06-same-room-interrupt",
    },
  );
  assert.equal(context.getStory().carried[hostId]?.includes("ST-ITEM-08"), true);
  assert.deepEqual(context.getStory().slots[hall.shadowId], ["ST-HAKO-01"]);
  assert.equal(context.getStory().dangerousItemUseByPlayer[hostId], undefined);
});

test("dangerous resolution is idempotent and a reused declaration id conflicts", () => {
  const context = createDangerousItemRoom();
  const hall = hallShadow(context);
  const secondHallTarget = {
    ...hall,
    shadowId: "1f-hall-shadow-extra",
  };
  context.getBoard().shadowSlots.push(secondHallTarget);
  moveHakoAwayFromHall(context);
  setTargetStack(context, hall.shadowId, ["ST-DIARY-01"]);
  context.getStory().slots[secondHallTarget.shadowId] = ["ST-DIARY-02"];
  const hostId = context.host.session.playerId;
  context.getStory().carried[hostId] = ["ST-ITEM-08"];
  enterMainAction(context, hostId, 0, "idempotent");
  declare(
    context,
    hostId,
    { type: "useItem", itemId: "ST-ITEM-08", shadowId: hall.shadowId },
    "idempotent",
  );
  declineInterrupt(context, "idempotent");
  const first = resolve(context, hostId, "idempotent");
  const duplicate = resolve(context, hostId, "idempotent");
  assert.equal(first.duplicate, false);
  assert.equal(duplicate.duplicate, true);
  assert.deepEqual(context.getStory().slots[hall.shadowId], []);
  assert.deepEqual(context.getStory().slots[secondHallTarget.shadowId], [
    "ST-DIARY-02",
  ]);
  assert.throws(
    () =>
      declare(
        context,
        hostId,
        {
          type: "useItem",
          itemId: "ST-ITEM-08",
          shadowId: secondHallTarget.shadowId,
        },
        "idempotent",
      ),
    ruleError("ACTION_ID_CONFLICT"),
  );
});
