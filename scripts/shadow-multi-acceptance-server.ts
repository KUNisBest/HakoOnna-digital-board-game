import { createGameServer } from "../server/src/app.ts";
import type { BoardState } from "../server/src/game/board.ts";
import { createPowerState } from "../server/src/game/powers.ts";
import {
  createStoryState,
  type StoryState,
} from "../server/src/game/story.ts";

const scenario = process.env.HAKO_MULTI_SCENARIO ?? "safe-chain";
const roomCode =
  scenario === "death"
    ? "DETH24"
    : scenario === "win"
      ? "WIN224"
      : scenario === "wrong-safe"
        ? "WRNG24"
        : "MULT24";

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

function hallShadowId(board: BoardState): string {
  const shadow = board.shadowSlots.find(
    (slot) => slot.roomId === "1f-hall",
  );
  if (!shadow) {
    throw new Error("Shadow multi-tile fixture requires 1F Hall.");
  }
  return shadow.shadowId;
}

function moveHako(
  board: BoardState,
  story: StoryState,
  roomId: "basement" | "1f-hall",
): string {
  detachTile(story, "ST-HAKO-01");
  const shadow = board.shadowSlots.find(
    (slot) =>
      slot.roomId === roomId && slot.kind === "fixed",
  );
  if (!shadow) {
    throw new Error(`Shadow multi-tile fixture is missing ${roomId}.`);
  }
  story.slots[shadow.shadowId] = [
    ...(story.slots[shadow.shadowId] ?? []),
    "ST-HAKO-01",
  ];
  story.hakoShadowId = shadow.shadowId;
  board.hakoRoomId = roomId;
  story.faceUp[shadow.shadowId] = false;
  return shadow.shadowId;
}

const gameServer = createGameServer({
  roomCodeFactory: () => roomCode,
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
      throw new Error("Shadow multi-tile fixture requires a visitor.");
    }
    const shadowId = hallShadowId(board);
    moveHako(board, story, "basement");
    for (const tileId of [
      "ST-ITEM-01",
      "ST-ITEM-02",
      "ST-ITEM-03",
      "ST-ITEM-04",
      "ST-ITEM-05",
      "ST-ITEM-09",
      "ST-COMBINATION-01",
      "ST-DIARY-03",
      "ST-DIARY-06",
      "ST-HAKOBITO-01",
    ]) {
      detachTile(story, tileId);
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
      return;
    }
    if (scenario === "wrong-safe") {
      story.slots[shadowId] = [
        "ST-ITEM-03",
        "ST-ITEM-05",
        "ST-COMBINATION-01",
      ];
      story.safeShadowId = shadowId;
      story.safeCombination = [1, 2, 3];
      return;
    }
    if (scenario === "death") {
      story.slots[shadowId] = [
        "ST-HAKO-01",
        "ST-HAKOBITO-01",
        "ST-DIARY-06",
        "ST-ITEM-05",
      ];
      story.hakoShadowId = shadowId;
      board.hakoRoomId = "1f-hall";
      return;
    }
    if (scenario === "win") {
      story.slots[shadowId] = ["ST-ITEM-02", "ST-HAKO-01"];
      story.hakoShadowId = shadowId;
      board.hakoRoomId = "1f-hall";
      story.carried[first] = ["ST-ITEM-04"];
      return;
    }
    throw new Error(`Unknown HAKO_MULTI_SCENARIO: ${scenario}`);
  },
  serveClient: false,
  logger: false,
});

await gameServer.app.listen({
  host: "127.0.0.1",
  port: Number(process.env.HAKO_TEST_SERVER_PORT ?? 3107),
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
