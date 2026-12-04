import { createGameServer } from "../server/src/app.ts";
import {
  createPowerState,
  type PowerState,
} from "../server/src/game/powers.ts";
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

let fixturePowers: PowerState | null = null;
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
  return `HF${suffix.padStart(4, "2")}`;
}

const gameServer = createGameServer({
  roomCodeFactory: () => nextRoomCode(roomCounter++),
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
      initialHand: ["P01", "P02", "P10"],
    });
    powers.drawPile = powers.drawPile.filter(
      (cardId) => cardId !== "P03" && cardId !== "P04",
    );
    powers.setPowers.left = "P03";
    fixturePowers = powers;
    return powers;
  },
  gameStateFixture: ({ board, story, visitorIds }) => {
    if (!fixturePowers) {
      throw new Error("Performance fixture requires a Power state.");
    }
    const study = board.shadowSlots.find(
      (slot) => slot.roomId === "study",
    );
    if (!study) {
      throw new Error("Performance fixture requires a Study Shadow.");
    }
    detach(story, "ST-HAKO-01");
    story.slots[study.shadowId] = [
      ...(story.slots[study.shadowId] ?? []),
      "ST-HAKO-01",
    ];
    story.hakoShadowId = study.shadowId;
    board.hakoRoomId = "study";
    story.diaryTiles = ["ST-DIARY-01", "ST-DIARY-02"];
    fixturePowers.outOfPlay = [
      {
        cardId: "P04",
        originalSlot: "left",
        sourcePlayerId: visitorIds[0] ?? "visitor",
        actionId: "performance-fixture-out-of-play",
        turnId: "performance-fixture-turn",
        gameRound: 1,
      },
    ];
    fixturePowers.p10State.usedThisGame = true;
    fixturePowers.p10State.status = "complete";
    fixturePowers.p10State.triggeredByPlayerId =
      visitorIds[0] ?? "visitor";
    fixturePowers.p10State.triggerTurnId = "performance-fixture-trigger";
    fixturePowers.p10State.completedByPlayerId =
      visitorIds[1] ?? visitorIds[0] ?? "visitor";
  },
  serveClient: true,
  logger: false,
});

await gameServer.app.listen({
  host: "127.0.0.1",
  port: Number(process.env.HAKO_TEST_SERVER_PORT ?? 3118),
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
