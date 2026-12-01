import { createGameServer } from "../server/src/app.ts";
import {
  createSuitcaseShadowSlot,
  type BoardState,
} from "../server/src/game/board.ts";
import { createPowerState } from "../server/src/game/powers.ts";
import {
  createStoryState,
  type StoryState,
} from "../server/src/game/story.ts";

const mode = process.env.HAKO_V11_FIXTURE ?? "default";
let acceptancePowers: ReturnType<typeof createPowerState> | null = null;
const roomCode =
  mode === "death"
    ? "VXDST2"
    : mode === "p07"
      ? "VXPQ73"
      : mode === "free"
        ? "VXFR34"
        : mode === "p04"
          ? "VXPQ74"
          : "VXBOX2";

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

function placeSuitcase(
  board: BoardState,
  story: StoryState,
  sourcePlayerId: string,
  emptyFirst: boolean,
): void {
  const slot = createSuitcaseShadowSlot(board, "1f-hall");
  const emptyTileId = story.emptyTileIds.shift();
  if (!emptyTileId) {
    throw new Error("V11 acceptance requires an Empty tile.");
  }
  board.shadowSlots.push(slot);
  story.slots[slot.shadowId] = emptyFirst ? [emptyTileId] : [];
  story.faceUp[slot.shadowId] = false;
  story.tileFaceUp[emptyTileId] = false;
  story.suitcaseShadows.push({
    suitcaseId: slot.shadowId,
    roomId: "1f-hall",
    sourcePlayerId,
    cardId: "V11",
    shadowId: slot.shadowId,
    emptyTileId,
    status: "active",
  });
  if (!emptyFirst) {
    const fixedHall = board.shadowSlots.find(
      (candidate) =>
        candidate.roomId === "1f-hall" &&
        candidate.kind === "fixed",
    );
    if (!fixedHall) {
      throw new Error("V11 acceptance requires the fixed 1F Hall Shadow.");
    }
    story.slots[fixedHall.shadowId] = [
      ...(story.slots[fixedHall.shadowId] ?? []),
      emptyTileId,
    ];
  }
}

function moveHako(
  board: BoardState,
  story: StoryState,
  roomId: string,
): void {
  for (const tileIds of Object.values(story.slots)) {
    const index = tileIds.indexOf("ST-HAKO-01");
    if (index >= 0) {
      tileIds.splice(index, 1);
    }
  }
  const slot = board.shadowSlots.find(
    (candidate) => candidate.roomId === roomId,
  );
  if (!slot) {
    throw new Error(`V11 acceptance fixture is missing ${roomId}.`);
  }
  story.slots[slot.shadowId] = [
    ...(story.slots[slot.shadowId] ?? []),
    "ST-HAKO-01",
  ];
  story.hakoShadowId = slot.shadowId;
  board.hakoRoomId = roomId;
  story.faceUp[slot.shadowId] = false;
}

const gameServer = createGameServer({
  roomCodeFactory: () => roomCode,
  shuffleCards: () =>
    mode === "p04"
      ? [5, 4, 2, 3, 1, 0]
      : [1, 2, 3, 4, 5, 0],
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
      shuffle: (values) => [...values],
    });
    if (mode === "p07") {
      powers.hand = [];
      powers.setPowers = { left: "P07", right: null };
    }
    acceptancePowers = powers;
    return powers;
  },
  gameStateFixture: ({ board, story, visitorIds }) => {
    const [first] = visitorIds;
    if (!first) {
      throw new Error("V11 acceptance requires at least one visitor.");
    }
    if (mode === "free" || mode === "p04") {
      placeSuitcase(board, story, first, mode === "p04");
      if (mode === "free") {
        detachTile(story, "ST-COMBINATION-01");
        story.carried[first] = [
          ...(story.carried[first] ?? []),
          "ST-COMBINATION-01",
        ];
      }
    } else {
      story.visitorItemCards[first] = ["V11"];
    }
    if (mode === "p04") {
      if (!acceptancePowers) {
        throw new Error("V11 P04 acceptance requires Power state.");
      }
      acceptancePowers.hand = ["P04"];
      acceptancePowers.setPowers = { left: null, right: null };
    }
    moveHako(
      board,
      story,
      mode === "death" ? "1f-hall" : "basement",
    );
  },
  serveClient: false,
  logger: false,
});

await gameServer.app.listen({
  host: "127.0.0.1",
  port: Number(process.env.HAKO_TEST_SERVER_PORT ?? 3105),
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
