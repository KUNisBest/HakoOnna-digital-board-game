import { createGameServer } from "../server/src/app.ts";
import { createPowerState } from "../server/src/game/powers.ts";
import { createStoryState } from "../server/src/game/story.ts";

let roomCounter = 0;
const roomCodes = ["PXSIXT", "PXSIXU", "PXSIXV"];

const gameServer = createGameServer({
  roomCodeFactory: () =>
    roomCodes[roomCounter++] ?? `PXAC${String(roomCounter).padStart(2, "0")}`,
  shuffleCards: (values) => [...values],
  shuffleRooms: (tileIds) => [...tileIds],
  shuffleStoryTiles: <T>(values: T[]) => [...values],
  shufflePowers: <T>(values: T[]) => [...values],
  selectHakoOnna: (playerIds) => playerIds[2] ?? playerIds[0] ?? "",
  autoCompleteHakoStartSetup: true,
  storyStateFactory: (board) => {
    const story = createStoryState(board, {
      shuffle: (values) => [...values],
    });
    const hall = board.shadowSlots.find(
      (slot) => slot.roomId === "1f-hall",
    );
    if (!hall) {
      throw new Error("Acceptance fixture requires the 1F Hall Shadow.");
    }
    story.slots[hall.shadowId] = ["ST-DIARY-06"];
    return story;
  },
  powerStateFactory: () => {
    const powers = createPowerState({
      shuffle: (values) => [...values],
      initialHand: ["P06"],
    });
    return powers;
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
