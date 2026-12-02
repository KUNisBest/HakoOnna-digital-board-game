import { createGameServer } from "../server/src/app.ts";
import {
  boardLinks,
  createSuitcaseShadowSlot,
  type BoardState,
} from "../server/src/game/board.ts";
import {
  createPowerState,
  type PowerState,
} from "../server/src/game/powers.ts";
import {
  createStoryState,
  type StoryState,
} from "../server/src/game/story.ts";

const mode = process.env.HAKO_V456_FIXTURE ?? "camera";
const roomCode =
  mode === "flashlight"
    ? "FLASHL"
    : mode === "crowbar"
      ? "CROWB4"
      : "CAMERA";

function detachTile(story: StoryState, tileId: string): void {
  for (const tileIds of Object.values(story.slots)) {
    const index = tileIds.indexOf(tileId);
    if (index >= 0) {
      tileIds.splice(index, 1);
    }
  }
  story.emptyTileIds = story.emptyTileIds.filter(
    (candidate) => candidate !== tileId,
  );
  delete story.tileFaceUp[tileId];
}

function placeCurrentRoomStack(
  board: BoardState,
  story: StoryState,
  tileIds: string[],
): string {
  for (const tileId of tileIds) {
    detachTile(story, tileId);
  }
  const slot = board.shadowSlots.find(
    (candidate) => candidate.roomId === "1f-hall",
  );
  if (!slot) {
    throw new Error("V04-V06 fixture is missing the 1F Hall Shadow.");
  }
  story.slots[slot.shadowId] = [...tileIds];
  story.faceUp[slot.shadowId] = false;
  return slot.shadowId;
}

let capturedBoard: BoardState | null = null;
let capturedPowers: PowerState | null = null;

const server = createGameServer({
  roomCodeFactory: () => roomCode,
  shuffleCards: () => [0, 1, 2, 3, 4, 5],
  shuffleRooms: (tileIds) => [...tileIds],
  shuffleStoryTiles: <T>(values: T[]) => [...values],
  shufflePowers: <T>(values: T[]) => [...values],
  selectHakoOnna: (playerIds) => playerIds.at(-1) ?? "",
  autoCompleteHakoStartSetup: true,
  storyStateFactory: (board) => {
    capturedBoard = board;
    return createStoryState(board, {
      shuffle: (values) => [...values],
    });
  },
  powerStateFactory: () => {
    const powers = createPowerState({
      shuffle: (values) => [...values],
    });
    capturedPowers = powers;
    return powers;
  },
  gameStateFixture: ({ board, story, visitorIds }) => {
    const first = visitorIds[0];
    if (!first || !capturedBoard || !capturedPowers) {
      throw new Error("V04-V06 fixture did not receive a complete game.");
    }
    story.visitorItemCards[first] = ["V04", "V05", "V06"];
    if (mode === "flashlight") {
      placeCurrentRoomStack(board, story, [
        "ST-ITEM-06",
        "ST-HAKOBITO-02",
        "ST-DIARY-03",
      ]);
    } else if (mode === "crowbar") {
      const link = boardLinks(board).find(
        (candidate) =>
          candidate.fromRoomId === "1f-hall" ||
          candidate.toRoomId === "1f-hall",
      );
      if (!link) {
        throw new Error("Crowbar fixture is missing an adjacent link.");
      }
      capturedPowers.doorBarrier = {
        ...link,
        barrierId: "M01",
        placedOnTurn: 2,
        removeOnTurn: 3,
      };
      capturedPowers.lastP03ActivationTurn = 2;
    } else {
      detachTile(story, "ST-DIARY-09");
      const cellar = board.shadowSlots.find(
        (candidate) => candidate.roomId === "basement",
      );
      if (!cellar) {
        throw new Error("Camera fixture is missing the Basement Shadow.");
      }
      story.slots[cellar.shadowId] = [
        ...(story.slots[cellar.shadowId] ?? []),
        "ST-DIARY-09",
      ];
      const suitcase = createSuitcaseShadowSlot(board, "basement");
      board.shadowSlots.push(suitcase);
      story.slots[suitcase.shadowId] = [];
    }
  },
  serveClient: false,
  logger: false,
});

await server.app.listen({
  host: "127.0.0.1",
  port: Number(process.env.HAKO_TEST_SERVER_PORT ?? 3116),
});

async function shutdown(): Promise<void> {
  await server.app.close();
  process.exit(0);
}

process.once("SIGINT", () => {
  void shutdown();
});
process.once("SIGTERM", () => {
  void shutdown();
});
