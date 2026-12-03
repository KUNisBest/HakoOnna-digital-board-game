import assert from "node:assert/strict";
import test from "node:test";

import {
  createRoomPayloadSchema,
  gameActionPayloadSchema,
  hakoMovePreviewPayloadSchema,
  p04PreviewPayloadSchema,
  hakobitoMovePreviewPayloadSchema,
  joinRoomPayloadSchema,
  reconnectPayloadSchema,
  roomCodeSchema,
  visitorDeclaredActionSchema,
} from "./protocol.ts";

test("room codes are normalized and restricted to six safe characters", () => {
  assert.equal(roomCodeSchema.parse(" ab2c3d "), "AB2C3D");
  assert.throws(() => roomCodeSchema.parse("ABC10O"));
  assert.throws(() => roomCodeSchema.parse("ABCDE"));
});

test("display names are trimmed and payloads reject invalid values", () => {
  assert.deepEqual(
    createRoomPayloadSchema.parse({ displayName: "  小夜  " }),
    {
      displayName: "小夜",
      visitorItemPoolMode: "house-unused-pool",
    },
  );
  assert.deepEqual(
    createRoomPayloadSchema.parse({
      displayName: "标准访客",
      visitorItemPoolMode: "standard",
    }),
    {
      displayName: "标准访客",
      visitorItemPoolMode: "standard",
    },
  );
  assert.throws(() =>
    createRoomPayloadSchema.parse({
      displayName: "额外字段",
      visitorItemPoolMode: "standard",
      unrestrictedPool: true,
    }),
  );
  assert.throws(() =>
    joinRoomPayloadSchema.parse({
      roomCode: "ABC234",
      displayName: "",
    }),
  );
});

test("dangerous item declarations cannot forge stack or result fields", () => {
  assert.deepEqual(
    visitorDeclaredActionSchema.parse({
      type: "useItem",
      itemId: "ST-ITEM-08",
      shadowId: "living-room-shadow-1",
    }),
    {
      type: "useItem",
      itemId: "ST-ITEM-08",
      shadowId: "living-room-shadow-1",
    },
  );
  for (const forged of [
    { hakobitoPlayerIds: ["forged"] },
    { hakoPresent: false },
    { weaknessResult: "correct" },
    { winner: "visitors" },
  ]) {
    assert.throws(() =>
      visitorDeclaredActionSchema.parse({
        type: "useItem",
        itemId: "ST-ITEM-08",
        shadowId: "living-room-shadow-1",
        ...forged,
      }),
    );
  }
  assert.throws(() =>
    visitorDeclaredActionSchema.parse({
      type: "useItem",
      itemId: "ST-WEAKNESS-01",
      shadowId: "living-room-shadow-1",
    }),
  );
});

test("all supported game actions require a usable actionId", () => {
  const actions = [
    {
      type: "setup.visitorItem.choose",
      cardId: "V04",
      actionId: "action-visitor-item",
    },
    {
      type: "setup.safeCombination",
      numbers: [1, 3, 6],
      actionId: "action-setup-safe",
    },
    {
      type: "setup.weakness",
      weaknessTileId: "ST-WEAKNESS-02",
      actionId: "action-setup-weakness",
    },
    {
      type: "setup.bones",
      shadowId: "study-shadow-1",
      actionId: "action-setup-bones",
    },
    {
      type: "setup.hakoStart.choose",
      roomId: "kids-bedroom",
      shadowId: "kids-bedroom-shadow-1",
      tileId: "ST-DIARY-01",
      actionId: "action-000",
    },
    {
      type: "setup.initialPower",
      cardId: "P02",
      actionId: "action-setup-power",
    },
    {
      type: "noise.flip",
      cardPosition: 0,
      actionId: "action-001",
    },
    {
      type: "noise.pass",
      cardPosition: 5,
      actionId: "action-002",
    },
    {
      type: "turn.endVisitor",
      actionId: "action-003",
    },
    {
      type: "turn.endHakoOnna",
      actionId: "action-004",
    },
    {
      type: "visitor.surrender.start",
      actionId: "action-surrender-start",
    },
    {
      type: "visitor.surrender.approve",
      requestId: "30ee3ef4-229a-4c86-9538-08e05b7208bc",
      actionId: "action-surrender-approve",
    },
    {
      type: "visitor.surrender.withdraw",
      requestId: "30ee3ef4-229a-4c86-9538-08e05b7208bc",
      actionId: "action-surrender-withdraw",
    },
    {
      type: "visitor.surrender.cancel",
      requestId: "30ee3ef4-229a-4c86-9538-08e05b7208bc",
      actionId: "action-surrender-cancel",
    },
    {
      type: "visitor.move",
      roomId: "living-room",
      actionId: "action-005",
    },
    {
      type: "shadow.peek",
      shadowId: "living-room-shadow-1",
      actionId: "action-006",
    },
    {
      type: "shadow.take",
      actionId: "action-007",
    },
    {
      type: "shadow.leave",
      actionId: "action-008",
    },
    {
      type: "safe.attempt",
      shadowId: "study-shadow-1",
      numbers: [1, 2, 6],
      actionId: "action-009",
    },
    {
      type: "item.useDangerous",
      itemId: "ST-ITEM-08",
      shadowId: "living-room-shadow-1",
      actionId: "action-009-1",
    },
    {
      type: "fireExtinguisher.use",
      actionId: "action-009-2",
    },
    {
      type: "fireExtinguisher.decline",
      actionId: "action-009-3",
    },
    {
      type: "hako.move",
      roomId: "living-room",
      shadowId: "living-room-shadow-1",
      flipFaceDown: ["ST-DIARY-01"],
      actionId: "action-010",
    },
    {
      type: "hakobito.move",
      roomId: "living-room",
      shadowId: "living-room-shadow-1",
      flipFaceDown: ["ST-DIARY-02"],
      actionId: "action-011",
    },
    {
      type: "hakobito.finish",
      actionId: "action-012",
    },
    {
      type: "hako.scream",
      actionId: "action-013",
    },
    {
      type: "power.set",
      cardId: "P01",
      slot: "left",
      actionId: "action-014",
    },
    {
      type: "power.takeBack",
      cardId: "P01",
      actionId: "action-015",
    },
    {
      type: "power.activate",
      cardId: "P03",
      doorLinkId: "door:study__red-bedroom",
      actionId: "action-016",
    },
    {
      type: "power.p04.resolve",
      roomId: "living-room",
      moves: [
        {
          sourceShadowId: "living-room-shadow-1",
          tileId: "ST-DIARY-01",
          targetShadowId: "living-room-shadow-2",
        },
      ],
      flipFaceDown: ["ST-DIARY-02"],
      actionId: "action-016-p04",
    },
    {
      type: "visitor.action.declare",
      action: {
        type: "move",
        roomId: "living-room",
      },
      actionId: "action-visitor-declare",
    },
    {
      type: "visitor.action.declare",
      action: {
        type: "peek",
        shadowId: "living-room-shadow-1",
        useInfraredGoggles: true,
      },
      actionId: "action-v13-peek-declare",
    },
    {
      type: "visitor.action.declare",
      action: {
        type: "useVisitorItem",
        cardId: "V02",
        request: { kind: "dowsing-rod" },
      },
      actionId: "action-visitor-item-declare",
    },
    {
      type: "visitor.action.declare",
      action: {
        type: "useVisitorItem",
        cardId: "V01",
        request: { kind: "smartphone-hand", position: 0 },
      },
      actionId: "action-v01-hand-declare",
    },
    {
      type: "visitor.action.declare",
      action: {
        type: "useVisitorItem",
        cardId: "V04",
        request: { kind: "camera", roomId: "living-room" },
      },
      actionId: "action-v04-declare",
    },
    {
      type: "visitor.action.declare",
      action: {
        type: "useVisitorItem",
        cardId: "V05",
        request: {
          kind: "flashlight",
          shadowId: "living-room-shadow-1",
        },
      },
      actionId: "action-v05-declare",
    },
    {
      type: "visitor.action.declare",
      action: {
        type: "useVisitorItem",
        cardId: "V06",
        request: { kind: "crowbar" },
      },
      actionId: "action-v06-declare",
    },
    {
      type: "visitor.action.declare",
      action: {
        type: "useVisitorItem",
        cardId: "V10",
        request: {
          kind: "ventriloquist-doll",
          roomId: "living-room",
        },
      },
      actionId: "action-v10-declare",
    },
    {
      type: "visitor.action.declare",
      action: {
        type: "useVisitorItem",
        cardId: "V11",
        request: { kind: "suitcase" },
      },
      actionId: "action-v11-declare",
    },
    {
      type: "visitor.action.declare",
      action: {
        type: "useStoryItem",
        itemId: "ST-ITEM-07",
        target: {
          kind: "set-power-slot",
          slot: "left",
        },
      },
      actionId: "action-strange-charm",
    },
    {
      type: "power.p06.decline",
      actionId: "action-p06-decline",
    },
    {
      type: "power.p06.interrupt",
      actionId: "action-p06-interrupt",
    },
    {
      type: "visitor.action.resolve",
      actionId: "action-visitor-resolve",
    },
    {
      type: "visitor.item.answer",
      pendingUseId: "30ee3ef4-229a-4c86-9538-08e05b7208bc",
      answer: { kind: "floor", floor: "first" },
      actionId: "action-visitor-item-answer",
    },
    {
      type: "visitor.item.takeUnused",
      pendingPeekId: "30ee3ef4-229a-4c86-9538-08e05b7208bc",
      cardId: "V01",
      actionId: "action-v13-take-unused",
    },
    {
      type: "visitor.item.declineUnused",
      pendingPeekId: "30ee3ef4-229a-4c86-9538-08e05b7208bc",
      actionId: "action-v13-decline-unused",
    },
    {
      type: "peek.replacement.choose",
      pendingReplacementId: "30ee3ef4-229a-4c86-9538-08e05b7208bc",
      choice: { kind: "own-tile", tileId: "ST-ITEM-08" },
      actionId: "action-replacement-own",
    },
    {
      type: "power.p06.peek",
      shadowId: "living-room-shadow-1",
      useInfraredGoggles: true,
      actionId: "action-p06-peek",
    },
    {
      type: "power.p07.stealVisitorItem",
      cardId: "V01",
      actionId: "action-p07-item",
    },
    {
      type: "power.p07.stealRandomTile",
      actionId: "action-p07-tile",
    },
    {
      type: "power.p08.interrupt",
      actionId: "action-p08-interrupt",
    },
    {
      type: "power.p10.interrupt",
      actionId: "action-p10-interrupt",
    },
    {
      type: "visitor.freeAction.showTile",
      tileId: "ST-COMBINATION-01",
      recipientPlayerId: "30ee3ef4-229a-4c86-9538-08e05b7208bc",
      actionId: "action-free-show",
    },
    {
      type: "visitor.freeAction.offerTile",
      tileId: "ST-COMBINATION-01",
      recipientPlayerId: "30ee3ef4-229a-4c86-9538-08e05b7208bc",
      actionId: "action-free-offer",
    },
    {
      type: "visitor.freeAction.respondToTileOffer",
      offerId: "30ee3ef4-229a-4c86-9538-08e05b7208bc",
      accept: true,
      actionId: "action-free-offer-response",
    },
    {
      type: "visitor.freeAction.cancelTileOffer",
      offerId: "30ee3ef4-229a-4c86-9538-08e05b7208bc",
      actionId: "action-free-cancel",
    },
    {
      type: "visitor.freeAction.requestTile",
      tileId: "ST-ITEM-04",
      ownerPlayerId: "30ee3ef4-229a-4c86-9538-08e05b7208bc",
      actionId: "action-free-request",
    },
    {
      type: "visitor.freeAction.respondToTileRequest",
      offerId: "30ee3ef4-229a-4c86-9538-08e05b7208bc",
      accept: false,
      actionId: "action-free-request-response",
    },
    {
      type: "visitor.freeAction.discardTile",
      tileId: "ST-COMBINATION-02",
      shadowId: "1f-hall-shadow-1",
      actionId: "action-free-discard",
    },
    {
      type: "visitor.freeAction.shareInformation",
      actionId: "action-free-share",
    },
    {
      type: "hako.advanceSubPhase",
      actionId: "action-017",
    },
  ];

  for (const action of actions) {
    assert.equal(gameActionPayloadSchema.parse(action).type, action.type);
  }
  assert.throws(() =>
    gameActionPayloadSchema.parse({
      type: "noise.flip",
      cardPosition: 6,
      actionId: "action-009",
    }),
  );
  assert.throws(() =>
    gameActionPayloadSchema.parse({
      type: "setup.visitorItem.choose",
      cardId: "V07",
      actionId: "action-v07-initial",
    }),
  );
  assert.throws(() =>
    gameActionPayloadSchema.parse({
      type: "setup.visitorItem.choose",
      cardId: "V01",
      playerId: "30ee3ef4-229a-4c86-9538-08e05b7208bc",
      actionId: "action-forged-player",
    }),
  );
  assert.throws(() =>
    gameActionPayloadSchema.parse({
      type: "setup.safeCombination",
      numbers: [1, 1, 6],
      actionId: "action-setup-safe-duplicate",
    }),
  );
  assert.throws(() =>
    gameActionPayloadSchema.parse({
      type: "setup.weakness",
      weaknessTileId: "ST-ITEM-08",
      actionId: "action-setup-weakness-invalid",
    }),
  );
  assert.throws(() =>
    gameActionPayloadSchema.parse({
      type: "setup.bones",
      shadowId: "study-shadow-1",
      hakoShadowId: "forged",
      actionId: "action-setup-bones-strict",
    }),
  );
  assert.throws(() =>
    gameActionPayloadSchema.parse({
      type: "power.set",
      cardId: "P13",
      slot: "left",
      actionId: "action-018",
    }),
  );
  assert.throws(() =>
    gameActionPayloadSchema.parse({
      type: "power.set",
      cardId: "P01",
      slot: "middle",
      actionId: "action-019",
    }),
  );
  assert.throws(() =>
    gameActionPayloadSchema.parse({
      type: "power.set",
      cardId: "P01",
      slot: "left",
      actionId: "action-020",
      roomId: "1f-hall",
    }),
  );
  assert.throws(() =>
    gameActionPayloadSchema.parse({
      type: "visitor.item.takeUnused",
      pendingPeekId: "30ee3ef4-229a-4c86-9538-08e05b7208bc",
      cardId: "V14",
      actionId: "action-v13-invalid-card",
    }),
  );
  assert.throws(() =>
    gameActionPayloadSchema.parse({
      type: "peek.replacement.choose",
      pendingReplacementId: "30ee3ef4-229a-4c86-9538-08e05b7208bc",
      choice: { kind: "empty", emptyTileId: "ST-EMPTY-01" },
      actionId: "action-replacement-empty-id",
    }),
  );
  assert.throws(() =>
    gameActionPayloadSchema.parse({
      type: "peek.replacement.choose",
      pendingReplacementId: "30ee3ef4-229a-4c86-9538-08e05b7208bc",
      choice: { kind: "own-tile", tileId: "ST-ITEM-08" },
      playerId: "30ee3ef4-229a-4c86-9538-08e05b7208bc",
      actionId: "action-replacement-forged-player",
    }),
  );
  assert.throws(() =>
    gameActionPayloadSchema.parse({
      type: "power.p06.peek",
      shadowId: "living-room-shadow-1",
      useInfraredGoggles: true,
      forgedRewardCardId: "V01",
      actionId: "action-v13-forged-peek",
    }),
  );
  assert.throws(() =>
    gameActionPayloadSchema.parse({
      type: "power.activate",
      cardId: "P03",
      doorLinkId: "https://example.invalid/door",
      actionId: "action-021",
    }),
  );
  assert.throws(() =>
    gameActionPayloadSchema.parse({
      type: "turn.endVisitor",
      actionId: "short",
    }),
  );
  assert.throws(() =>
    gameActionPayloadSchema.parse({
      type: "safe.attempt",
      shadowId: "study-shadow-1",
      numbers: [1, 2],
      actionId: "action-010",
    }),
  );
  assert.throws(() =>
    gameActionPayloadSchema.parse({
      type: "safe.attempt",
      shadowId: "study-shadow-1",
      numbers: [1, 2, 7],
      actionId: "action-011",
    }),
  );
  assert.throws(() =>
    gameActionPayloadSchema.parse({
      type: "safe.attempt",
      shadowId: "study-shadow-1",
      numbers: [1, 2, 6],
      actionId: "action-012",
      safeCombination: [1, 2, 6],
    }),
  );
  assert.throws(() =>
    gameActionPayloadSchema.parse({
      type: "item.useDangerous",
      itemId: "ST-WEAKNESS-01",
      shadowId: "living-room-shadow-1",
      actionId: "action-009-4",
    }),
  );
  assert.throws(() =>
    gameActionPayloadSchema.parse({
      type: "item.useDangerous",
      itemId: "ST-ITEM-08",
      shadowId: "living-room-shadow-1",
      weaknessTileId: "ST-WEAKNESS-01",
      actionId: "action-009-5",
    }),
  );
  assert.throws(() =>
    gameActionPayloadSchema.parse({
      type: "fireExtinguisher.use",
      itemId: "ST-ITEM-06",
      actionId: "action-009-6",
    }),
  );
  assert.throws(() =>
    gameActionPayloadSchema.parse({
      type: "hako.move",
      roomId: "living-room",
      shadowId: "living-room-shadow-1",
      flipFaceDown: ["ST-DIARY-01", "ST-DIARY-01"],
      actionId: "action-013",
    }),
  );
  assert.deepEqual(
    hakoMovePreviewPayloadSchema.parse({ roomId: "living-room" }),
    { roomId: "living-room" },
  );
  assert.throws(() =>
    hakoMovePreviewPayloadSchema.parse({
      roomId: "living-room",
      hakoShadowId: "secret",
    }),
  );
  assert.throws(() =>
    gameActionPayloadSchema.parse({
      type: "hakobito.move",
      roomId: "living-room",
      shadowId: "living-room-shadow-1",
      actionId: "action-014",
    }),
  );
  assert.deepEqual(
    hakobitoMovePreviewPayloadSchema.parse({ roomId: "living-room" }),
    { roomId: "living-room" },
  );
  assert.deepEqual(
    p04PreviewPayloadSchema.parse({ roomId: "living-room" }),
    { roomId: "living-room" },
  );
  assert.throws(() =>
    gameActionPayloadSchema.parse({
      type: "power.p04.resolve",
      roomId: "living-room",
      moves: [
        {
          sourceShadowId: "living-room-shadow-1",
          tileId: "ST-DIARY-01",
          targetShadowId: "living-room-shadow-2",
        },
        {
          sourceShadowId: "living-room-shadow-2",
          tileId: "ST-DIARY-01",
          targetShadowId: "living-room-shadow-3",
        },
      ],
      flipFaceDown: [],
      actionId: "action-p04-duplicate",
    }),
  );
  assert.throws(() =>
    gameActionPayloadSchema.parse({
      type: "power.p04.resolve",
      roomId: "living-room",
      moves: [],
      flipFaceDown: ["ST-DIARY-01", "ST-DIARY-01"],
      actionId: "action-p04-duplicate-flip",
    }),
  );
  assert.throws(() =>
    gameActionPayloadSchema.parse({
      type: "visitor.action.declare",
      action: {
        type: "peek",
        shadowId: "living-room-shadow-1",
        weaknessTileId: "ST-WEAKNESS-01",
      },
      actionId: "action-declare-strict",
    }),
  );
  assert.throws(() =>
    gameActionPayloadSchema.parse({
      type: "visitor.action.declare",
      action: {
        type: "useVisitorItem",
        cardId: "V01",
        request: { kind: "dowsing-rod" },
      },
      actionId: "action-item-request-mismatch",
    }),
  );
  assert.throws(() =>
    gameActionPayloadSchema.parse({
      type: "visitor.action.declare",
      action: {
        type: "useVisitorItem",
        cardId: "V04",
        request: { kind: "flashlight", shadowId: "living-room-shadow-1" },
      },
      actionId: "action-v04-request-mismatch",
    }),
  );
  assert.throws(() =>
    gameActionPayloadSchema.parse({
      type: "visitor.action.declare",
      action: {
        type: "useVisitorItem",
        cardId: "V05",
        request: {
          kind: "flashlight",
          shadowId: "living-room-shadow-1",
          hasDiary: true,
        },
      },
      actionId: "action-v05-forged-result",
    }),
  );
  assert.throws(() =>
    gameActionPayloadSchema.parse({
      type: "visitor.action.declare",
      action: {
        type: "useVisitorItem",
        cardId: "V06",
        request: { kind: "crowbar", barrierLinkId: "door:study__red-bedroom" },
      },
      actionId: "action-v06-forged-target",
    }),
  );
  assert.throws(() =>
    gameActionPayloadSchema.parse({
      type: "visitor.action.declare",
      action: {
        type: "useVisitorItem",
        cardId: "V04",
        request: { kind: "camera", roomId: "NOT A ROOM" },
      },
      actionId: "action-v04-invalid-room",
    }),
  );
  assert.throws(() =>
    gameActionPayloadSchema.parse({
      type: "visitor.action.declare",
      action: {
        type: "useVisitorItem",
        cardId: "V05",
        request: { kind: "flashlight", shadowId: "not a shadow" },
      },
      actionId: "action-v05-invalid-shadow",
    }),
  );
  assert.throws(() =>
    gameActionPayloadSchema.parse({
      type: "visitor.action.declare",
      action: {
        type: "useVisitorItem",
        cardId: "V10",
        request: { kind: "ventriloquist-doll", shadowId: "secret" },
      },
      actionId: "action-v10-forged-shadow",
    }),
  );
  assert.throws(() =>
    gameActionPayloadSchema.parse({
      type: "visitor.action.declare",
      action: {
        type: "useVisitorItem",
        cardId: "V11",
        request: {
          kind: "suitcase",
          roomId: "living-room",
        },
      },
      actionId: "action-v11-forged-room",
    }),
  );
  assert.throws(() =>
    gameActionPayloadSchema.parse({
      type: "visitor.action.declare",
      action: {
        type: "useStoryItem",
        itemId: "ST-ITEM-06",
        target: {
          kind: "set-power-slot",
          slot: "left",
        },
      },
      actionId: "action-strange-charm-invalid-item",
    }),
  );
  assert.throws(() =>
    gameActionPayloadSchema.parse({
      type: "visitor.action.declare",
      action: {
        type: "useStoryItem",
        itemId: "ST-ITEM-07",
        target: {
          kind: "set-power-slot",
          slot: "left",
          cardId: "P07",
        },
      },
      actionId: "action-strange-charm-forged-power",
    }),
  );
  assert.throws(() =>
    gameActionPayloadSchema.parse({
      type: "visitor.item.answer",
      pendingUseId: "30ee3ef4-229a-4c86-9538-08e05b7208bc",
      answer: { kind: "yes-no", value: true },
      wasLie: true,
      actionId: "action-item-answer-forged-lie",
    }),
  );
  assert.throws(() =>
    gameActionPayloadSchema.parse({
      type: "visitor.item.answer",
      pendingUseId: "30ee3ef4-229a-4c86-9538-08e05b7208bc",
      answer: { kind: "floor", floor: "attic" },
      actionId: "action-item-answer-invalid-floor",
    }),
  );
  assert.throws(() =>
    gameActionPayloadSchema.parse({
      type: "power.p06.peek",
      shadowId: "living-room-shadow-1",
      resolvedBy: "client",
      actionId: "action-p06-strict",
    }),
  );
  assert.throws(() =>
    gameActionPayloadSchema.parse({
      type: "power.p07.stealRandomTile",
      tileId: "ST-ITEM-04",
      actionId: "action-p07-rand-strict",
    }),
  );
  assert.throws(() =>
    gameActionPayloadSchema.parse({
      type: "power.p07.stealVisitorItem",
      cardId: "V14",
      actionId: "action-p07-item-invalid",
    }),
  );
  assert.throws(() =>
    gameActionPayloadSchema.parse({
      type: "power.p08.interrupt",
      targetPlayerId: "visitor-forged-target",
      actionId: "action-p08-strict",
    }),
  );
  assert.throws(() =>
    gameActionPayloadSchema.parse({
      type: "visitor.freeAction.showTile",
      tileId: "ST-COMBINATION-01",
      recipientPlayerId: "30ee3ef4-229a-4c86-9538-08e05b7208bc",
      safeCombination: [1, 2, 3],
      actionId: "action-free-show-strict",
    }),
  );
  assert.throws(() =>
    gameActionPayloadSchema.parse({
      type: "visitor.freeAction.offerTile",
      tileId: "ST-ITEM-03",
      recipientPlayerId: "not-a-uuid",
      actionId: "action-free-offer-invalid",
    }),
  );
  assert.throws(() =>
    gameActionPayloadSchema.parse({
      type: "visitor.freeAction.respondToTileOffer",
      offerId: "not-a-uuid",
      accept: "yes",
      actionId: "action-free-response-invalid",
    }),
  );
  assert.throws(() =>
    gameActionPayloadSchema.parse({
      type: "visitor.freeAction.discardTile",
      tileId: "ST-ITEM-05",
      shadowId: "1f-hall-shadow-1",
      bypassMaryLock: true,
      actionId: "action-free-discard-strict",
    }),
  );
  assert.throws(() =>
    gameActionPayloadSchema.parse({
      type: "visitor.freeAction.shareInformation",
      text: "forged chat",
      actionId: "action-free-share-strict",
    }),
  );
  for (const forged of [
    {
      type: "visitor.surrender.start",
      requiredPlayerIds: ["forged"],
      actionId: "action-surrender-start-strict",
    },
    {
      type: "visitor.surrender.approve",
      requestId: "30ee3ef4-229a-4c86-9538-08e05b7208bc",
      approvedPlayerIds: ["forged"],
      actionId: "action-surrender-approve-strict",
    },
    {
      type: "visitor.surrender.cancel",
      requestId: "30ee3ef4-229a-4c86-9538-08e05b7208bc",
      winner: "hako-onna",
      actionId: "action-surrender-cancel-strict",
    },
  ]) {
    assert.throws(() => gameActionPayloadSchema.parse(forged));
  }
  assert.throws(() =>
    gameActionPayloadSchema.parse({
      type: "visitor.surrender.approve",
      requestId: "not-a-uuid",
      actionId: "action-surrender-invalid-id",
    }),
  );
});

test("reconnect credentials reject truncated player and token values", () => {
  assert.throws(() =>
    reconnectPayloadSchema.parse({
      roomCode: "ABC234",
      playerId: "not-a-uuid",
      reconnectToken: "x".repeat(64),
    }),
  );
  assert.throws(() =>
    reconnectPayloadSchema.parse({
      roomCode: "ABC234",
      playerId: "30ee3ef4-229a-4c86-9538-08e05b7208bc",
      reconnectToken: "short",
    }),
  );
});
