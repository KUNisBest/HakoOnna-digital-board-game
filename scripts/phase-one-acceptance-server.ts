import { createGameServer } from "../server/src/app.ts";
import { createPowerState } from "../server/src/game/powers.ts";
import {
  createStoryState,
  type StoryState,
} from "../server/src/game/story.ts";

let roomCounter = 0;
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function nextRoomCode(index: number): string {
  let value = index;
  let suffix = "";
  do {
    suffix =
      CODE_ALPHABET[value % CODE_ALPHABET.length] + suffix;
    value = Math.floor(value / CODE_ALPHABET.length);
  } while (value > 0);
  return `VF${suffix.padStart(4, "2")}`;
}

function detach(story: StoryState, tileId: string): void {
  for (const tileIds of Object.values(story.slots)) {
    const index = tileIds.indexOf(tileId);
    if (index >= 0) {
      tileIds.splice(index, 1);
    }
  }
}

const gameServer = createGameServer({
  roomCodeFactory: () => nextRoomCode(roomCounter++),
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
    const powers = createPowerState({
      shuffle: (values) => [...values],
    });
    powers.hand = ["P02"];
    powers.setPowers = {
      left: "P03",
      right: "P07",
    };
    return powers;
  },
  gameStateFixture: ({ story, visitorIds, game }) => {
    const first = visitorIds[0];
    if (!first) {
      throw new Error("Phase-one UI fixture requires visitors.");
    }
    story.visitorItemCards[first] = ["V01", "V07"];
    game.visitorOrder = [...visitorIds];
    game.currentVisitorId = first;
    game.actorId = first;
    detach(story, "ST-COMBINATION-01");
    story.carried[first] = ["ST-COMBINATION-01"];
  },
  serveClient: false,
  logger: false,
});

await gameServer.app.listen({
  host: "127.0.0.1",
  port: Number(process.env.HAKO_TEST_SERVER_PORT ?? 3110),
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
