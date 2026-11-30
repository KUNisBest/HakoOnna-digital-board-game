import { createGameServer } from "../server/src/app.ts";
import { createPowerState } from "../server/src/game/powers.ts";
import { createStoryState } from "../server/src/game/story.ts";

let roomIndex = 0;
const roomCodes = ["PXATN2", "PXATN3", "PXATN4"];

const gameServer = createGameServer({
  roomCodeFactory: () =>
    roomCodes[roomIndex++] ??
    `PXAT${String(roomIndex + 1).padStart(2, "0")}`,
  shuffleCards: () => [0, 1, 2, 3, 4, 5],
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
      initialHand: ["P10", "P07"],
    });
    powers.hand = [];
    powers.setPowers = { left: "P10", right: "P07" };
    return powers;
  },
  gameStateFixture: ({ board, story, visitorIds }) => {
    const visitorId = visitorIds[0];
    if (!visitorId) {
      throw new Error("P10 acceptance requires at least one visitor.");
    }
    const livingLink = board.links.find(
      (link) =>
        link.fromRoomId === "living-room" ||
        link.toRoomId === "living-room",
    );
    if (!livingLink) {
      throw new Error("P10 acceptance requires a room adjacent to Living Room.");
    }
    board.positions[visitorId] =
      livingLink.fromRoomId === "living-room"
        ? livingLink.toRoomId
        : livingLink.fromRoomId;
    story.visitorItemCards[visitorId] = ["V01"];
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
