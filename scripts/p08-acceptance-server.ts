import { createGameServer } from "../server/src/app.ts";
import { createPowerState } from "../server/src/game/powers.ts";
import { createStoryState } from "../server/src/game/story.ts";

const MARY = "ST-ITEM-05";
let roomCounter = 0;
const roomCodes = ["PXS8AA", "PXS8AB", "PXS8AC"];

const gameServer = createGameServer({
  roomCodeFactory: () => {
    const code =
      roomCodes[roomCounter++] ??
      `PXS8${String(roomCounter).padStart(2, "0")}`;
    return code;
  },
  shuffleCards: () => [1, 2, 0, 3, 4, 5],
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
      initialHand: ["P08"],
    });
    powers.hand = [];
    powers.setPowers = { left: "P08", right: null };
    return powers;
  },
  gameStateFixture: ({ story, visitorIds }) => {
    const holderId = visitorIds[0];
    if (!holderId) {
      throw new Error("P08 acceptance fixture requires a visitor.");
    }
    for (const tileIds of Object.values(story.slots)) {
      const index = tileIds.indexOf(MARY);
      if (index >= 0) {
        tileIds.splice(index, 1);
      }
    }
    story.carried[holderId] = [MARY];
  },
  serveClient: false,
  logger: false,
});

await gameServer.app.listen({ host: "127.0.0.1", port: 3000 });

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
