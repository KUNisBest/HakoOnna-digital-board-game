import { createGameServer } from "../server/src/app.ts";
import { createPowerState } from "../server/src/game/powers.ts";
import { createStoryState } from "../server/src/game/story.ts";

const gameServer = createGameServer({
  roomCodeFactory: () => "WALKI8",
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
      initialHand: ["P05"],
      shuffle: (values) => [...values],
    });
    powers.drawPile = ["P03", "T01", "P01", "P02"];
    return powers;
  },
  gameStateFixture: ({ board, story, visitorIds }) => {
    const [first, second, third] = visitorIds;
    if (!first || !second || !third) {
      throw new Error("V07/V08 acceptance requires three visitors.");
    }
    story.visitorItemCards[first] = ["V07", "V08"];
    story.visitorItemCards[second] = ["V08"];
    board.positions[second] = "2f-hall";
    board.positions[third] = "basement";
  },
  serveClient: false,
  logger: false,
});

await gameServer.app.listen({
  host: "127.0.0.1",
  port: Number(process.env.HAKO_TEST_SERVER_PORT ?? 3103),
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
