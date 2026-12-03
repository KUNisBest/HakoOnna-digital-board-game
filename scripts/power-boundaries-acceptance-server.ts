import { createGameServer } from "../server/src/app.ts";
import type { BoardState } from "../server/src/game/board.ts";
import { createPowerState } from "../server/src/game/powers.ts";
import {
  createStoryState,
  type StoryState,
} from "../server/src/game/story.ts";

const MARY = "ST-ITEM-05";
const HAKO = "ST-HAKO-01";
const EMPTY = "ST-EMPTY-02";
let roomIndex = 0;
let startIndex = 0;
let activeScenario: Scenario = "p10-arrival";
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function nextRoomCode(index: number): string {
  let value = index;
  let suffix = "";
  do {
    suffix = CODE_ALPHABET[value % CODE_ALPHABET.length] + suffix;
    value = Math.floor(value / CODE_ALPHABET.length);
  } while (value > 0);
  return `PB${suffix.padStart(4, "A")}`;
}

type Scenario =
  | "p10-arrival"
  | "p10-then-p06"
  | "p06-then-p10"
  | "p08-stolen"
  | "p08-death";

const allScenarios: Scenario[] = [
  "p10-arrival",
  "p10-then-p06",
  "p06-then-p10",
  "p08-stolen",
  "p08-death",
];
const requestedScenario = process.env.HAKO_BOUNDARY_SCENARIO;
const scenarios: Scenario[] =
  requestedScenario && allScenarios.includes(requestedScenario as Scenario)
    ? [requestedScenario as Scenario]
    : allScenarios;

function currentScenario(): Scenario {
  return activeScenario;
}

function detach(story: StoryState, tileId: string): void {
  for (const tileIds of Object.values(story.slots)) {
    const index = tileIds.indexOf(tileId);
    if (index >= 0) {
      tileIds.splice(index, 1);
    }
  }
  story.locationTiles = story.locationTiles.filter(
    (entry) => entry.tileId !== tileId,
  );
  story.emptyTileIds = story.emptyTileIds.filter(
    (candidate) => candidate !== tileId,
  );
}

function putTile(
  board: BoardState,
  story: StoryState,
  roomId: string,
  tileId: string,
): string {
  const slot = board.shadowSlots.find(
    (candidate) => candidate.roomId === roomId,
  );
  if (!slot) {
    throw new Error(`Fixture room ${roomId} has no Shadow.`);
  }
  detach(story, tileId);
  story.slots[slot.shadowId] = [tileId];
  story.faceUp[slot.shadowId] = false;
  story.tileFaceUp[tileId] = false;
  return slot.shadowId;
}

const gameServer = createGameServer({
  roomCodeFactory: () => {
    const index = roomIndex++;
    activeScenario = scenarios[index] ?? "p10-arrival";
    return nextRoomCode(index);
  },
  shuffleCards: () => [0, 1, 2, 3, 4, 5],
  shuffleRooms: (tileIds) => [...tileIds],
  shuffleStoryTiles: <T>(values: T[]) => [...values],
  shufflePowers: <T>(values: T[]) => [...values],
  selectHakoOnna: (playerIds) => playerIds.at(-1) ?? "",
  autoCompleteVisitorItemSetup: true,
  autoCompleteHakoStartSetup: true,
  storyStateFactory: (board) =>
    createStoryState(board, {
      shuffle: (values) => [...values],
    }),
  powerStateFactory: () => {
    const scenario = currentScenario();
    const cards =
      scenario === "p10-arrival"
        ? ["P10"]
        : scenario === "p10-then-p06" ||
            scenario === "p06-then-p10"
          ? ["P10", "P06"]
          : scenario === "p08-stolen"
            ? ["P08", "P07"]
            : ["P08"];
    const powers = createPowerState({
      shuffle: (values) => [...values],
      initialHand: cards,
    });
    powers.hand = [];
    powers.setPowers = {
      left: cards[0] ?? null,
      right: cards[1] ?? null,
    };
    return powers;
  },
  gameStateFixture: ({ board, story, visitorIds }) => {
    const scenario = scenarios[startIndex++] ?? "p10-arrival";
    const hostId = visitorIds[0];
    if (!hostId) {
      throw new Error("Power boundary fixture requires a visitor.");
    }
    if (scenario === "p10-arrival") {
      board.positions[hostId] = "living-room";
      const secondId = visitorIds[1];
      if (secondId) {
        board.positions[secondId] = "living-room";
      }
      putTile(board, story, "living-room", EMPTY);
      return;
    }
    if (scenario === "p10-then-p06" || scenario === "p06-then-p10") {
      putTile(board, story, "1f-hall", EMPTY);
      return;
    }
    story.carried[hostId] = [MARY];
    for (const tileIds of Object.values(story.slots)) {
      const index = tileIds.indexOf(MARY);
      if (index >= 0) {
        tileIds.splice(index, 1);
      }
    }
    if (scenario === "p08-death") {
      const hakoShadowId = putTile(board, story, "1f-hall", HAKO);
      story.hakoShadowId = hakoShadowId;
      board.hakoRoomId = "1f-hall";
    }
  },
  serveClient: false,
  logger: false,
});

await gameServer.app.listen({
  host: "127.0.0.1",
  port: Number(process.env.HAKO_BOUNDARY_PORT ?? 3000),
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
