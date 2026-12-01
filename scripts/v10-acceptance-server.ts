import { createGameServer } from "../server/src/app.ts";
import { createPowerState } from "../server/src/game/powers.ts";
import {
  createStoryState,
  type StoryState,
} from "../server/src/game/story.ts";
import type { BoardState } from "../server/src/game/board.ts";

const mode = process.env.HAKO_V10_FIXTURE ?? "mary";
const roomCode =
  mode === "death"
    ? "VTENDS"
    : mode === "p07"
      ? "VTENPW"
      : "VTENDO";

function detachTile(story: StoryState, tileId: string): void {
  for (const tileIds of Object.values(story.slots)) {
    const index = tileIds.indexOf(tileId);
    if (index >= 0) {
      tileIds.splice(index, 1);
    }
  }
  story.locationTiles = story.locationTiles.filter(
    (entry) => entry.tileId !== tileId,
  );
}

function prepareRoom(
  board: BoardState,
  story: StoryState,
  modeName: string,
): void {
  for (const tileId of [
    "ST-HAKO-01",
    "ST-ITEM-05",
    "ST-DIARY-03",
    "ST-DIARY-04",
    "ST-ITEM-06",
    "ST-ITEM-08",
  ]) {
    detachTile(story, tileId);
  }
  const targetRoom = modeName === "death" ? "living-room" : "living-room";
  const slots = board.shadowSlots.filter((slot) => slot.roomId === targetRoom);
  if (slots.length < 3) {
    throw new Error("V10 acceptance fixture requires three Living Room Shadows.");
  }
  for (const slot of slots) {
    story.slots[slot.shadowId] = [];
    story.faceUp[slot.shadowId] = false;
  }

  if (modeName === "death") {
    const hall = board.shadowSlots.find((slot) => slot.roomId === "1f-hall");
    if (!hall) {
      throw new Error("V10 acceptance fixture requires 1F Hall.");
    }
    story.slots[hall.shadowId] = ["ST-HAKO-01"];
    story.hakoShadowId = hall.shadowId;
    board.hakoRoomId = "1f-hall";
    story.slots[slots[0]!.shadowId] = ["ST-DIARY-03"];
    return;
  }

  story.slots[slots[0]!.shadowId] = [
    "ST-HAKO-01",
    "ST-ITEM-05",
    "ST-DIARY-03",
  ];
  story.slots[slots[1]!.shadowId] = ["ST-DIARY-04"];
  story.slots[slots[2]!.shadowId] = [
    "ST-ITEM-06",
    "ST-ITEM-08",
  ];
  story.hakoShadowId = slots[0]!.shadowId;
  board.hakoRoomId = "living-room";
}

const gameServer = createGameServer({
  roomCodeFactory: () => roomCode,
  shuffleCards: () => [1, 2, 3, 4, 5, 0],
  shuffleRooms: (tileIds) => [...tileIds],
  shuffleStoryTiles: <T>(values: T[]) => [...values],
  shufflePowers: <T>(values: T[]) => [...values],
  selectHakoOnna: (playerIds) => playerIds.at(-1) ?? "",
  autoCompleteHakoStartSetup: true,
  storyStateFactory: (board) =>
    createStoryState(board, {
      shuffle: (values) => [...values],
    }),
  powerStateFactory: () => {
    const powers = createPowerState({
      initialHand: mode === "p07" ? ["P06", "P07"] : [],
      shuffle: (values) => [...values],
    });
    if (mode === "p07") {
      powers.hand = [];
      powers.setPowers = { left: "P07", right: "P06" };
    }
    return powers;
  },
  gameStateFixture: ({ board, story, visitorIds }) => {
    const [first] = visitorIds;
    if (!first) {
      throw new Error("V10 acceptance requires a visitor.");
    }
    story.visitorItemCards[first] = ["V10"];
    prepareRoom(board, story, mode);
  },
  serveClient: false,
  logger: false,
});

await gameServer.app.listen({
  host: "127.0.0.1",
  port: Number(process.env.HAKO_TEST_SERVER_PORT ?? 3104),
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
