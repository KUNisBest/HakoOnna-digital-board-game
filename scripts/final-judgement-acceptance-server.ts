import { createGameServer } from "../server/src/app.ts";
import type { StoryState } from "../server/src/game/story.ts";
import { recordPermanentStoryTileRemovals } from "../server/src/game/story.ts";

const scenarios = [
  "one-route",
  "all-routes",
  "surrender",
  "cancel",
  "disconnect",
  "visitors-escaped",
  "hako-onna-defeated",
  "hako-onna-given-rest",
  "all-visitors-dead",
  "visitors-no-longer-can-win",
  "visitors-surrendered",
] as const;
type Scenario = (typeof scenarios)[number];

const roomCodes = [
  "FINR22",
  "FINA22",
  "FINS22",
  "FINC22",
  "FIND22",
  "FINE22",
  "FINF22",
  "FING22",
  "FINH22",
  "FINJ22",
  "FINK22",
];

let roomIndex = 0;
let currentScenario: Scenario = scenarios[0];

function roomCodeFactory(): string {
  currentScenario = scenarios[roomIndex] ?? "surrender";
  const code = roomCodes[roomIndex] ?? "FINDEF";
  roomIndex += 1;
  return code;
}

function detachTile(story: StoryState, tileId: string): void {
  for (const tileIds of Object.values(story.slots)) {
    const index = tileIds.indexOf(tileId);
    if (index >= 0) {
      tileIds.splice(index, 1);
    }
  }
  for (const tileIds of Object.values(story.carried)) {
    const index = tileIds.indexOf(tileId);
    if (index >= 0) {
      tileIds.splice(index, 1);
    }
  }
  story.locationTiles = story.locationTiles.filter(
    (entry) => entry.tileId !== tileId,
  );
  if (tileId === "ST-ITEM-03") {
    story.safeShadowId = null;
  }
}

function removeStoryTiles(story: StoryState, tileIds: string[]): void {
  for (const tileId of tileIds) {
    detachTile(story, tileId);
  }
  recordPermanentStoryTileRemovals(
    story,
    tileIds.map(() => ({
      reason: "dangerous-target" as const,
      playerId: null,
      actionId: "final-judgement-browser-fixture",
      turnId: null,
      gameRound: 1,
    })),
    tileIds,
  );
}

const gameServer = createGameServer({
  roomCodeFactory,
  shuffleCards: (values) => [...values],
  shuffleRooms: (tileIds) => [...tileIds],
  shuffleStoryTiles: <T>(values: T[]) => [...values],
  shufflePowers: <T>(values: T[]) => [...values],
  selectHakoOnna: (playerIds) => playerIds.at(-1) ?? "",
  autoCompleteVisitorItemSetup: true,
  autoCompleteHakoStartSetup: true,
  gameStateFixture: ({ game, story }) => {
    if (currentScenario === "one-route") {
      removeStoryTiles(story, ["ST-ITEM-02"]);
      return;
    }
    if (currentScenario === "all-routes") {
      story.weaknessTileId = "ST-WEAKNESS-03";
      const bonesShadowId = story.bonesShadowId;
      removeStoryTiles(story, [
        "ST-ITEM-02",
        "ST-ITEM-04",
        "ST-ITEM-10",
        "ST-ITEM-05",
        "ST-ITEM-01",
      ]);
      story.bonesShadowId = bonesShadowId;
      return;
    }
    if (
      currentScenario === "visitors-escaped" ||
      currentScenario === "hako-onna-defeated" ||
      currentScenario === "hako-onna-given-rest" ||
      currentScenario === "all-visitors-dead" ||
      currentScenario === "visitors-no-longer-can-win" ||
      currentScenario === "visitors-surrendered"
    ) {
      game.phase = "GAME_OVER";
      game.winner =
        currentScenario === "visitors-escaped" ||
        currentScenario === "hako-onna-defeated" ||
        currentScenario === "hako-onna-given-rest"
          ? "visitors"
          : "hako-onna";
      game.endReason = currentScenario;
      game.pendingTrigger = "none";
    }
  },
  serveClient: false,
  logger: false,
});

const port = Number(process.env.HAKO_FINAL_SERVER_PORT ?? 3108);
await gameServer.app.listen({
  host: "127.0.0.1",
  port,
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
