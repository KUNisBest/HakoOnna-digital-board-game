import { createGameServer } from "../server/src/app.ts";
import { randomBytes } from "node:crypto";
import type { BoardState } from "../server/src/game/board.ts";
import { createPowerState } from "../server/src/game/powers.ts";
import {
  createStoryState,
  type StoryState,
} from "../server/src/game/story.ts";

const scenario = process.env.HAKO_REPLACEMENT_SCENARIO ?? "mixed";
if (!["mixed", "exhausted", "safe-chain", "v10"].includes(scenario)) {
  throw new Error(`Unknown HAKO_REPLACEMENT_SCENARIO: ${scenario}`);
}

const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function roomCodeFactory(): string {
  const code = [...randomBytes(6)]
    .map((byte) => alphabet[byte % alphabet.length] ?? "A")
    .join("");
  return code;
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
  story.locationTiles = story.locationTiles.filter(
    (entry) => entry.tileId !== tileId,
  );
  delete story.tileFaceUp[tileId];
}

function detachTiles(story: StoryState, tileIds: readonly string[]): void {
  for (const tileId of tileIds) {
    detachTile(story, tileId);
  }
}

function hallShadowId(board: BoardState): string {
  const shadow = board.shadowSlots.find(
    (slot) => slot.roomId === "1f-hall",
  );
  if (!shadow) {
    throw new Error("Replacement fixture requires 1F Hall.");
  }
  return shadow.shadowId;
}

function moveHakoToBasement(board: BoardState, story: StoryState): void {
  detachTile(story, "ST-HAKO-01");
  const shadow = board.shadowSlots.find(
    (slot) => slot.roomId === "basement" && slot.kind === "fixed",
  );
  if (!shadow) {
    throw new Error("Replacement fixture requires Basement.");
  }
  story.slots[shadow.shadowId] = [
    ...(story.slots[shadow.shadowId] ?? []),
    "ST-HAKO-01",
  ];
  story.hakoShadowId = shadow.shadowId;
  board.hakoRoomId = "basement";
}

const gameServer = createGameServer({
  databasePath: process.env.HAKO_DATABASE_PATH?.trim() || undefined,
  roomCodeFactory,
  shuffleCards: () => [1, 2, 3, 4, 5, 0],
  shuffleRooms: (tileIds) => [...tileIds],
  shuffleStoryTiles: <T>(values: T[]) => [...values],
  shufflePowers: <T>(values: T[]) => [...values],
  selectHakoOnna: (playerIds) => playerIds.at(-1) ?? "",
  autoCompleteHakoStartSetup: true,
  autoCompleteVisitorItemSetup: true,
  storyStateFactory: (board) =>
    createStoryState(board, {
      shuffle: (values) => [...values],
    }),
  powerStateFactory: () =>
    createPowerState({
      shuffle: (values) => [...values],
    }),
  gameStateFixture: ({ board, story, visitorIds }) => {
    const first = visitorIds[0];
    if (!first) {
      throw new Error("Replacement fixture requires a visitor.");
    }
    moveHakoToBasement(board, story);
    const shadowId = hallShadowId(board);
    detachTiles(story, [
      "ST-ITEM-01",
      "ST-ITEM-02",
      "ST-ITEM-03",
      "ST-ITEM-04",
      "ST-ITEM-05",
      "ST-ITEM-08",
      "ST-COMBINATION-01",
      "ST-DIARY-01",
      "ST-DIARY-02",
      "ST-DIARY-03",
    ]);

    if (scenario === "mixed") {
      story.slots[shadowId] = [
        "ST-DIARY-01",
        "ST-ITEM-05",
        "ST-COMBINATION-01",
      ];
      story.carried[first] = ["ST-ITEM-08"];
      return;
    }
    if (scenario === "exhausted") {
      story.slots[shadowId] = ["ST-DIARY-02"];
      story.emptyTileIds = [];
      story.carried[first] = ["ST-ITEM-05", "ST-ITEM-08"];
      story.p08Binding = {
        recipientPlayerId: first,
        maryTileId: "ST-ITEM-05",
        cardLocation: "recipient",
        status: "active",
        faceUp: true,
        maryLinkStatus: "held",
        assignedVisitorTurnId: "fixture-turn",
        resolvedByActionId: "fixture-p08",
      };
      return;
    }
    if (scenario === "safe-chain") {
      story.slots[shadowId] = [
        "ST-ITEM-03",
        "ST-DIARY-03",
        "ST-ITEM-05",
        "ST-COMBINATION-01",
      ];
      story.safeShadowId = shadowId;
      story.safeCombination = [1, 2, 3];
      story.visitorItemCards[first] = ["V13"];
      story.unusedVisitorItemCardIds = ["V01"];
      story.carried[first] = ["ST-ITEM-08"];
      return;
    }

    story.visitorItemCards[first] = ["V10"];
    const [livingA, livingB] = board.shadowSlots.filter(
      (slot) => slot.roomId === "living-room",
    );
    if (!livingA || !livingB) {
      throw new Error("Replacement fixture requires Living Room Shadows.");
    }
    story.slots[livingA.shadowId] = ["ST-DIARY-01"];
    story.slots[livingB.shadowId] = ["ST-DIARY-02"];
  },
  serveClient: false,
  logger: false,
});

await gameServer.app.listen({
  host: "127.0.0.1",
  port: Number(process.env.HAKO_TEST_SERVER_PORT ?? 3112),
});

async function shutdown(): Promise<void> {
  await gameServer.app.close();
  process.exit(0);
}

process.once("SIGINT", () => {
  void shutdown();
});
process.once("SIGTERM", () => {
  void shutdown();
});
