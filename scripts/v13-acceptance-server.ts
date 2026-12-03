import { createGameServer } from "../server/src/app.ts";
import type { BoardState } from "../server/src/game/board.ts";
import { createPowerState } from "../server/src/game/powers.ts";
import {
  createStoryState,
  type StoryState,
} from "../server/src/game/story.ts";

const mode = process.env.HAKO_V13_FIXTURE ?? "diary";
const roomCode =
  process.env.HAKO_ACCEPTANCE_ROOM ??
  (mode === "p07"
    ? "VGPQ73"
    : mode === "death"
      ? "VGDTH2"
      : mode === "empty"
        ? "VGEMPT"
        : mode === "nondiary"
          ? "VGLENS"
          : "VGBOX2");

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

function moveHako(
  board: BoardState,
  story: StoryState,
  roomId: "basement" | "1f-hall",
): string {
  detachTile(story, "ST-HAKO-01");
  const slot = board.shadowSlots.find(
    (candidate) =>
      candidate.roomId === roomId && candidate.kind === "fixed",
  );
  if (!slot) {
    throw new Error(`V13 acceptance fixture is missing ${roomId}.`);
  }
  story.slots[slot.shadowId] = [
    ...(story.slots[slot.shadowId] ?? []),
    "ST-HAKO-01",
  ];
  story.hakoShadowId = slot.shadowId;
  board.hakoRoomId = roomId;
  story.faceUp[slot.shadowId] = false;
  return slot.shadowId;
}

function placeHallPeek(
  board: BoardState,
  story: StoryState,
  tileId: string,
  withHako: boolean,
): void {
  detachTile(story, tileId);
  if (withHako) {
    detachTile(story, "ST-HAKO-01");
  }
  const hallShadowId = forEachHallShadow(board);
  story.slots[hallShadowId] = [
    ...(withHako ? ["ST-HAKO-01"] : []),
    tileId,
  ];
  story.faceUp[hallShadowId] = false;
  if (withHako) {
    story.hakoShadowId = hallShadowId;
    board.hakoRoomId = "1f-hall";
  }
}

function forEachHallShadow(board: BoardState): string {
  const slot = board.shadowSlots.find(
    (candidate) => candidate.roomId === "1f-hall",
  );
  if (!slot) {
    throw new Error("V13 acceptance fixture requires the 1F Hall Shadow.");
  }
  return slot.shadowId;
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
  powerStateFactory: () => {
    const powers = createPowerState({
      shuffle: (values) => [...values],
    });
    if (mode === "p07") {
      powers.hand = [];
      powers.setPowers = { left: "P07", right: null };
    }
    return powers;
  },
  gameStateFixture: ({ board, story, visitorIds }) => {
    const [first] = visitorIds;
    if (!first) {
      throw new Error("V13 acceptance requires a visitor.");
    }
    story.visitorItemCards[first] = ["V13"];
    story.unusedVisitorItemCardIds =
      mode === "empty" ? [] : ["V01", "V04"];
    moveHako(board, story, "basement");
    placeHallPeek(
      board,
      story,
      mode === "nondiary" ? "ST-ITEM-05" : "ST-DIARY-03",
      mode === "death",
    );
  },
  serveClient: false,
  logger: false,
});

await gameServer.app.listen({
  host: "127.0.0.1",
  port: Number(process.env.HAKO_TEST_SERVER_PORT ?? 3106),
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
