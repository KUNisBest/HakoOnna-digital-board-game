import { createGameServer } from "../server/src/app.ts";
import { createPowerState } from "../server/src/game/powers.ts";
import {
  createStoryState,
  type StoryState,
} from "../server/src/game/story.ts";

function detach(story: StoryState, tileId: string): void {
  for (const tileIds of Object.values(story.slots)) {
    const index = tileIds.indexOf(tileId);
    if (index >= 0) {
      tileIds.splice(index, 1);
    }
  }
}

const gameServer = createGameServer({
  roomCodeFactory: () => "PHASE2",
  shuffleCards: () => [5, 4, 3, 2, 0, 1],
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
      initialHand: ["P01", "P02"],
    });
    powers.hand = ["P01", "P02"];
    powers.setPowers = { left: null, right: null };
    return powers;
  },
  gameStateFixture: ({ board, story }) => {
    const hall = board.shadowSlots.find(
      (slot) => slot.roomId === "2f-hall",
    );
    if (!hall) {
      throw new Error("Phase-two fixture requires the 2F Hall Shadow.");
    }
    detach(story, "ST-HAKO-01");
    story.slots[hall.shadowId] = [
      ...(story.slots[hall.shadowId] ?? []),
      "ST-HAKO-01",
    ];
    story.hakoShadowId = hall.shadowId;
    board.hakoRoomId = "2f-hall";
  },
  serveClient: false,
  logger: false,
});

await gameServer.app.listen({
  host: "127.0.0.1",
  port: Number(process.env.HAKO_TEST_SERVER_PORT ?? 3112),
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
