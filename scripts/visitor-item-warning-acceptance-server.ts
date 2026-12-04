import { createGameServer } from "../server/src/app.ts";
import { createPowerState } from "../server/src/game/powers.ts";
import { createStoryState } from "../server/src/game/story.ts";

const roomCode = process.env.HAKO_ACCEPTANCE_ROOM ?? "ITEM24";
const scenario =
  process.env.HAKO_VISITOR_WARNING_SCENARIO ?? "playing";
const autoCompleteSetup = scenario === "playing";

const gameServer = createGameServer({
  roomCodeFactory: () => roomCode,
  shuffleCards: () => [0, 1, 2, 3, 4, 5],
  shuffleRooms: (tileIds) => [...tileIds],
  shuffleStoryTiles: <T>(values: T[]) => [...values],
  shufflePowers: <T>(values: T[]) => [...values],
  selectHakoOnna: (playerIds) => playerIds.at(-1) ?? "",
  autoCompleteVisitorItemSetup: autoCompleteSetup,
  autoCompleteHakoStartSetup: autoCompleteSetup,
  storyStateFactory: (board) =>
    createStoryState(board, {
      shuffle: (values) => [...values],
    }),
  powerStateFactory: () =>
    createPowerState({
      shuffle: (values) => [...values],
    }),
  gameStateFixture: ({ story, visitorIds }) => {
    const first = visitorIds[0];
    if (!first) {
      throw new Error(
        "Visitor Item warning acceptance requires a visitor.",
      );
    }

    story.visitorItemCards[first] = ["V01", "V04", "V13"];
  },
  serveClient: true,
  logger: false,
});

await gameServer.app.listen({
  host: "127.0.0.1",
  port: Number(process.env.HAKO_TEST_SERVER_PORT ?? 3120),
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
