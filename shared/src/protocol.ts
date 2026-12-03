import { z } from "zod";

export const displayNameSchema = z
  .string()
  .trim()
  .min(1, "玩家名称不能为空。")
  .max(20, "玩家名称最多 20 个字符。");

export const roomCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z2-9]{6}$/, "房间码必须是 6 位大写字母或数字。");

export const createRoomPayloadSchema = z
  .object({
    displayName: displayNameSchema,
    visitorItemPoolMode: z
      .enum(["standard", "house-unused-pool"])
      .default("house-unused-pool"),
  })
  .strict();

export const joinRoomPayloadSchema = z.object({
  roomCode: roomCodeSchema,
  displayName: displayNameSchema,
});

export const reconnectPayloadSchema = z.object({
  roomCode: roomCodeSchema,
  playerId: z.string().uuid("玩家凭据无效。"),
  reconnectToken: z.string().min(32, "重连凭据无效。").max(128),
});

const actionIdSchema = z
  .string()
  .trim()
  .min(8, "actionId 至少需要 8 个字符。")
  .max(100, "actionId 过长。");

const cardPositionSchema = z.number().int().min(0).max(5);
const combinationNumberSchema = z.number().int().min(1).max(6);
const roomIdSchema = z
  .string()
  .trim()
  .min(1)
  .max(64)
  .regex(/^[a-z0-9-]+$/, "目标房间无效。");
const shadowIdSchema = z
  .string()
  .trim()
  .min(1)
  .max(100)
  .regex(/^[a-z0-9-]+$/, "目标暗格无效。");
const storyTileIdSchema = z
  .string()
  .trim()
  .min(1)
  .max(100)
  .regex(/^ST-[A-Z0-9-]+$/, "目标故事板块无效。");
const dangerousItemIdSchema = z.enum([
  "ST-ITEM-08",
  "ST-ITEM-09",
  "ST-ITEM-10",
]);
const storyItemActionIdSchema = z.literal("ST-ITEM-07");
const weaknessTileIdSchema = z.enum([
  "ST-WEAKNESS-01",
  "ST-WEAKNESS-02",
  "ST-WEAKNESS-03",
]);
const visitorItemCardIdSchema = z
  .string()
  .trim()
  .regex(/^V(?:0[1-9]|1[0-3])$/, "目标 Visitor Item card 无效。");
const basicVisitorItemCardIdSchema = z.enum([
  "V01",
  "V02",
  "V03",
  "V04",
  "V05",
  "V06",
]);
const visitorItemActionCardIdSchema = z.enum([
  "V01",
  "V02",
  "V03",
  "V04",
  "V05",
  "V06",
  "V07",
  "V10",
  "V11",
]);
const floorSchema = z.enum(["basement", "first", "second"]);
const powerCardIdSchema = z
  .string()
  .trim()
  .regex(/^P(?:0[1-9]|1[0-2])$/, "目标 Power 卡牌无效。");
const powerSlotSchema = z.enum(["left", "right"]);
const linkIdSchema = z
  .string()
  .trim()
  .min(3)
  .max(140)
  .regex(/^[a-z]+:[a-z0-9_-]+$/, "目标门连接无效。");

export const hakoMovePreviewPayloadSchema = z
  .object({
    roomId: roomIdSchema,
  })
  .strict();
export const hakobitoMovePreviewPayloadSchema = hakoMovePreviewPayloadSchema;
export const hakoStartPreviewPayloadSchema = hakoMovePreviewPayloadSchema;
export const p04PreviewPayloadSchema = hakoMovePreviewPayloadSchema;

const p04MoveSchema = z
  .object({
    sourceShadowId: shadowIdSchema,
    tileId: storyTileIdSchema,
    targetShadowId: shadowIdSchema,
  })
  .strict();

const visitorItemUseRequestSchema = z.discriminatedUnion("kind", [
  z
    .object({
      kind: z.literal("smartphone-set-power"),
      slot: z.enum(["left", "right"]),
    })
    .strict(),
  z
    .object({
      kind: z.literal("smartphone-hand"),
      position: z.number().int().min(0).max(20),
    })
    .strict(),
  z.object({ kind: z.literal("dowsing-rod") }).strict(),
  z
    .object({
      kind: z.literal("ouija-board"),
      roomId: roomIdSchema,
    })
    .strict(),
  z
    .object({
      kind: z.literal("camera"),
      roomId: roomIdSchema,
    })
    .strict(),
  z
    .object({
      kind: z.literal("flashlight"),
      shadowId: shadowIdSchema,
    })
    .strict(),
  z.object({ kind: z.literal("crowbar") }).strict(),
  z.object({ kind: z.literal("letter-from-black-dream") }).strict(),
  z
    .object({
      kind: z.literal("ventriloquist-doll"),
      roomId: roomIdSchema,
    })
    .strict(),
  z.object({ kind: z.literal("suitcase") }).strict(),
]);

export const visitorItemAnswerSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("floor"), floor: floorSchema }).strict(),
  z.object({ kind: z.literal("yes-no"), value: z.boolean() }).strict(),
]);

export const peekReplacementChoiceSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("empty") }).strict(),
  z
    .object({
      kind: z.literal("own-tile"),
      tileId: storyTileIdSchema,
    })
    .strict(),
  z.object({ kind: z.literal("none") }).strict(),
]);

export const visitorDeclaredActionSchema = z.discriminatedUnion("type", [
  z
    .object({
      type: z.literal("move"),
      roomId: roomIdSchema,
    })
    .strict(),
  z
    .object({
      type: z.literal("peek"),
      shadowId: shadowIdSchema,
      useInfraredGoggles: z.boolean().optional(),
    })
    .strict(),
  z
    .object({
      type: z.literal("useItem"),
      itemId: dangerousItemIdSchema,
      shadowId: shadowIdSchema,
    })
    .strict(),
  z
    .object({
      type: z.literal("useVisitorItem"),
      cardId: visitorItemActionCardIdSchema,
      request: visitorItemUseRequestSchema,
    })
    .strict()
    .superRefine((action, context) => {
      const expectedKind: string = {
        V01: "smartphone",
        V02: "dowsing-rod",
        V03: "ouija-board",
        V04: "camera",
        V05: "flashlight",
        V06: "crowbar",
        V07: "letter-from-black-dream",
        V10: "ventriloquist-doll",
        V11: "suitcase",
      }[action.cardId];
      if (!action.request.kind.startsWith(expectedKind)) {
        context.addIssue({
          code: "custom",
          message: "物品目标类型与 Visitor Item card 不匹配。",
          path: ["request", "kind"],
        });
      }
      if (
        action.cardId === "V07" &&
        action.request.kind !== "letter-from-black-dream"
      ) {
        context.addIssue({
          code: "custom",
          message: "Letter from the Black Dream 不需要额外目标。",
          path: ["request", "kind"],
        });
      }
      if (
        action.cardId === "V10" &&
        action.request.kind !== "ventriloquist-doll"
      ) {
        context.addIssue({
          code: "custom",
          message: "Ventriloquist Doll 必须选择一个公开房间。",
          path: ["request", "kind"],
        });
      }
      if (
        action.cardId === "V11" &&
        action.request.kind !== "suitcase"
      ) {
        context.addIssue({
          code: "custom",
          message: "Suitcase 不需要客户端目标字段。",
          path: ["request", "kind"],
        });
      }
      if (
        action.cardId === "V04" &&
        action.request.kind !== "camera"
      ) {
        context.addIssue({
          code: "custom",
          message: "Camera 必须选择一个公开房间。",
          path: ["request", "kind"],
        });
      }
      if (
        action.cardId === "V05" &&
        action.request.kind !== "flashlight"
      ) {
        context.addIssue({
          code: "custom",
          message: "Flashlight 必须选择一个当前房间的 Shadow。",
          path: ["request", "kind"],
        });
      }
      if (
        action.cardId === "V06" &&
        action.request.kind !== "crowbar"
      ) {
        context.addIssue({
          code: "custom",
          message: "Crowbar 不接受额外目标字段。",
          path: ["request", "kind"],
        });
      }
    }),
  z
    .object({
      type: z.literal("useStoryItem"),
      itemId: storyItemActionIdSchema,
      target: z
        .object({
          kind: z.literal("set-power-slot"),
          slot: powerSlotSchema,
        })
        .strict(),
    })
    .strict(),
]);

export const gameActionPayloadSchema = z.discriminatedUnion("type", [
  z
    .object({
      type: z.literal("setup.visitorItem.choose"),
      cardId: basicVisitorItemCardIdSchema,
      actionId: actionIdSchema,
    })
    .strict(),
  z
    .object({
      type: z.literal("setup.safeCombination"),
      numbers: z
        .tuple([
          combinationNumberSchema,
          combinationNumberSchema,
          combinationNumberSchema,
        ])
        .refine(
          (numbers) => new Set(numbers).size === numbers.length,
          "Safe 的三个 Combination 数字必须互不相同。",
        ),
      actionId: actionIdSchema,
    })
    .strict(),
  z
    .object({
      type: z.literal("setup.weakness"),
      weaknessTileId: weaknessTileIdSchema,
      actionId: actionIdSchema,
    })
    .strict(),
  z
    .object({
      type: z.literal("setup.bones"),
      shadowId: shadowIdSchema,
      actionId: actionIdSchema,
    })
    .strict(),
  z
    .object({
      type: z.literal("setup.hakoStart.choose"),
      roomId: roomIdSchema,
      shadowId: shadowIdSchema,
      tileId: storyTileIdSchema,
      actionId: actionIdSchema,
    })
    .strict(),
  z
    .object({
      type: z.literal("setup.initialPower"),
      cardId: powerCardIdSchema,
      actionId: actionIdSchema,
    })
    .strict(),
  // 杂音阶段动作。
  z.object({
    type: z.literal("noise.flip"),
    cardPosition: cardPositionSchema,
    actionId: actionIdSchema,
  }),
  z.object({
    type: z.literal("noise.pass"),
    cardPosition: cardPositionSchema,
    actionId: actionIdSchema,
  }),
  z.object({
    type: z.literal("turn.endVisitor"),
    actionId: actionIdSchema,
  }),
  z.object({
    type: z.literal("turn.endHakoOnna"),
    actionId: actionIdSchema,
  }),
  // 一致放弃协议；胜负与参与者集合只能由服务器生成。
  z
    .object({
      type: z.literal("visitor.surrender.start"),
      actionId: actionIdSchema,
    })
    .strict(),
  z
    .object({
      type: z.literal("visitor.surrender.approve"),
      requestId: z.string().uuid("放弃请求无效。"),
      actionId: actionIdSchema,
    })
    .strict(),
  z
    .object({
      type: z.literal("visitor.surrender.withdraw"),
      requestId: z.string().uuid("放弃请求无效。"),
      actionId: actionIdSchema,
    })
    .strict(),
  z
    .object({
      type: z.literal("visitor.surrender.cancel"),
      requestId: z.string().uuid("放弃请求无效。"),
      actionId: actionIdSchema,
    })
    .strict(),
  // 访客主动作与暗格调查动作。
  z.object({
    type: z.literal("visitor.move"),
    roomId: roomIdSchema,
    actionId: actionIdSchema,
  }),
  z.object({
    type: z.literal("shadow.peek"),
    shadowId: shadowIdSchema,
    actionId: actionIdSchema,
  }),
  z.object({
    type: z.literal("shadow.take"),
    actionId: actionIdSchema,
  }),
  z.object({
    type: z.literal("shadow.leave"),
    actionId: actionIdSchema,
  }),
  z
    .object({
      type: z.literal("safe.attempt"),
      shadowId: shadowIdSchema,
      numbers: z.tuple([
        combinationNumberSchema,
        combinationNumberSchema,
        combinationNumberSchema,
      ]),
      actionId: actionIdSchema,
    })
    .strict(),
  z
    .object({
      type: z.literal("item.useDangerous"),
      itemId: dangerousItemIdSchema,
      shadowId: shadowIdSchema,
      actionId: actionIdSchema,
    })
    .strict(),
  z
    .object({
      type: z.literal("fireExtinguisher.use"),
      actionId: actionIdSchema,
    })
    .strict(),
  z
    .object({
      type: z.literal("fireExtinguisher.decline"),
      actionId: actionIdSchema,
    })
    .strict(),
  z
    .object({
      type: z.literal("hako.move"),
      roomId: roomIdSchema,
      shadowId: shadowIdSchema,
      flipFaceDown: z
        .array(storyTileIdSchema)
        .max(25)
        .refine(
          (tileIds) => new Set(tileIds).size === tileIds.length,
          "翻回背面的板块不能重复。",
        ),
      actionId: actionIdSchema,
    })
    .strict(),
  z
    .object({
      type: z.literal("hako.scream"),
      actionId: actionIdSchema,
    })
    .strict(),
  z
    .object({
      type: z.literal("power.set"),
      cardId: powerCardIdSchema,
      slot: powerSlotSchema,
      actionId: actionIdSchema,
    })
    .strict(),
  z
    .object({
      type: z.literal("power.takeBack"),
      cardId: powerCardIdSchema,
      actionId: actionIdSchema,
    })
    .strict(),
  z
    .object({
      type: z.literal("power.activate"),
      cardId: powerCardIdSchema,
      doorLinkId: linkIdSchema.optional(),
      actionId: actionIdSchema,
    })
    .strict(),
  z
    .object({
      type: z.literal("power.p04.resolve"),
      roomId: roomIdSchema,
      moves: z
        .array(p04MoveSchema)
        .max(58)
        .refine(
          (moves) =>
            new Set(moves.map((move) => move.tileId)).size === moves.length,
          "同一板块不能在同一个 P04 批次中移动两次。",
        ),
      flipFaceDown: z
        .array(storyTileIdSchema)
        .max(58)
        .refine(
          (tileIds) => new Set(tileIds).size === tileIds.length,
          "翻回背面的板块不能重复。",
        ),
      actionId: actionIdSchema,
    })
    .strict(),
  z
    .object({
      type: z.literal("visitor.action.declare"),
      actionId: actionIdSchema,
      action: visitorDeclaredActionSchema,
    })
    .strict(),
  z
    .object({
      type: z.literal("power.p06.decline"),
      actionId: actionIdSchema,
    })
    .strict(),
  z
    .object({
      type: z.literal("power.p06.interrupt"),
      actionId: actionIdSchema,
    })
    .strict(),
  z
    .object({
      type: z.literal("visitor.action.resolve"),
      actionId: actionIdSchema,
    })
    .strict(),
  z
    .object({
      type: z.literal("visitor.item.answer"),
      pendingUseId: z.string().uuid("待处理物品问题无效。"),
      answer: visitorItemAnswerSchema,
      actionId: actionIdSchema,
    })
    .strict(),
  z
    .object({
      type: z.literal("power.p06.peek"),
      shadowId: shadowIdSchema,
      useInfraredGoggles: z.boolean().optional(),
      actionId: actionIdSchema,
    })
    .strict(),
  z
    .object({
      type: z.literal("visitor.item.takeUnused"),
      pendingPeekId: z.string().uuid("待处理 V13 奖励无效。"),
      cardId: visitorItemCardIdSchema,
      actionId: actionIdSchema,
    })
    .strict(),
  z
    .object({
      type: z.literal("visitor.item.declineUnused"),
      pendingPeekId: z.string().uuid("待处理 V13 奖励无效。"),
      actionId: actionIdSchema,
    })
    .strict(),
  z
    .object({
      type: z.literal("peek.replacement.choose"),
      pendingReplacementId: z.string().uuid("待处理补位无效。"),
      choice: peekReplacementChoiceSchema,
      actionId: actionIdSchema,
    })
    .strict(),
  z
    .object({
      type: z.literal("power.p07.stealVisitorItem"),
      cardId: visitorItemCardIdSchema,
      actionId: actionIdSchema,
    })
    .strict(),
  z
    .object({
      type: z.literal("power.p07.stealRandomTile"),
      actionId: actionIdSchema,
    })
    .strict(),
  z
    .object({
      type: z.literal("power.p08.interrupt"),
      actionId: actionIdSchema,
    })
    .strict(),
  z
    .object({
      type: z.literal("power.p10.interrupt"),
      actionId: actionIdSchema,
    })
    .strict(),
  z
    .object({
      type: z.literal("visitor.freeAction.showTile"),
      tileId: storyTileIdSchema,
      recipientPlayerId: z.string().uuid("目标访客无效。"),
      actionId: actionIdSchema,
    })
    .strict(),
  z
    .object({
      type: z.literal("visitor.freeAction.offerTile"),
      tileId: storyTileIdSchema,
      recipientPlayerId: z.string().uuid("目标访客无效。"),
      actionId: actionIdSchema,
    })
    .strict(),
  z
    .object({
      type: z.literal("visitor.freeAction.respondToTileOffer"),
      offerId: z.string().uuid("交换请求无效。"),
      accept: z.boolean(),
      actionId: actionIdSchema,
    })
    .strict(),
  z
    .object({
      type: z.literal("visitor.freeAction.cancelTileOffer"),
      offerId: z.string().uuid("交换请求无效。"),
      actionId: actionIdSchema,
    })
    .strict(),
  z
    .object({
      type: z.literal("visitor.freeAction.requestTile"),
      tileId: storyTileIdSchema,
      ownerPlayerId: z.string().uuid("板块持有者无效。"),
      actionId: actionIdSchema,
    })
    .strict(),
  z
    .object({
      type: z.literal("visitor.freeAction.respondToTileRequest"),
      offerId: z.string().uuid("交换请求无效。"),
      accept: z.boolean(),
      actionId: actionIdSchema,
    })
    .strict(),
  z
    .object({
      type: z.literal("visitor.freeAction.discardTile"),
      tileId: storyTileIdSchema,
      shadowId: shadowIdSchema,
      actionId: actionIdSchema,
    })
    .strict(),
  z
    .object({
      type: z.literal("visitor.freeAction.shareInformation"),
      actionId: actionIdSchema,
    })
    .strict(),
  z
    .object({
      type: z.literal("visitor.freeAction.offerWalkieCheckIn"),
      targetPlayerId: z.string().uuid("目标访客无效。"),
      actionId: actionIdSchema,
    })
    .strict(),
  z
    .object({
      type: z.literal("visitor.freeAction.respondWalkieCheckIn"),
      checkInId: z.string().uuid("Check In 请求无效。"),
      accept: z.boolean(),
      actionId: actionIdSchema,
    })
    .strict(),
  z
    .object({
      type: z.literal("visitor.freeAction.cancelWalkieCheckIn"),
      checkInId: z.string().uuid("Check In 请求无效。"),
      actionId: actionIdSchema,
    })
    .strict(),
  z
    .object({
      type: z.literal("visitor.freeAction.endWalkieCheckIn"),
      checkInId: z.string().uuid("Check In 请求无效。"),
      actionId: actionIdSchema,
    })
    .strict(),
  z
    .object({
      type: z.literal("visitor.freeAction.sendWalkieMessage"),
      checkInId: z.string().uuid("Check In 请求无效。"),
      text: z
        .string()
        .trim()
        .min(1, "私密消息不能为空。")
        .max(500, "私密消息最多 500 个字符。"),
      actionId: actionIdSchema,
    })
    .strict(),
  z
    .object({
      type: z.literal("hako.advanceSubPhase"),
      actionId: actionIdSchema,
    })
    .strict(),
  z
    .object({
      type: z.literal("hakobito.move"),
      roomId: roomIdSchema,
      shadowId: shadowIdSchema,
      flipFaceDown: z
        .array(storyTileIdSchema)
        .max(25)
        .refine(
          (tileIds) => new Set(tileIds).size === tileIds.length,
          "翻回背面的板块不能重复。",
        ),
      actionId: actionIdSchema,
    })
    .strict(),
  z
    .object({
      type: z.literal("hakobito.finish"),
      actionId: actionIdSchema,
    })
    .strict(),
]);

export type CreateRoomPayload = z.input<typeof createRoomPayloadSchema>;
export type JoinRoomPayload = z.infer<typeof joinRoomPayloadSchema>;
export type ReconnectPayload = z.infer<typeof reconnectPayloadSchema>;
export type HakoMovePreviewPayload = z.infer<
  typeof hakoMovePreviewPayloadSchema
>;
export type HakobitoMovePreviewPayload = z.infer<
  typeof hakobitoMovePreviewPayloadSchema
>;
export type HakoStartPreviewPayload = z.infer<
  typeof hakoStartPreviewPayloadSchema
>;
export type P04PreviewPayload = z.infer<typeof p04PreviewPayloadSchema>;
export type GameActionPayload = z.infer<typeof gameActionPayloadSchema>;

export interface SocketError {
  code: string;
  message: string;
}

export type SocketAck<T> =
  | {
      ok: true;
      data: T;
    }
  | {
      ok: false;
      error: SocketError;
    };
