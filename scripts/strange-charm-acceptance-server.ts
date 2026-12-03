import { createGameServer } from "../server/src/app.ts";
import type { BoardState } from "../server/src/game/board.ts";
import {
  createPowerState,
  type PowerState,
} from "../server/src/game/powers.ts";
import {
  createStoryState,
  STRANGE_CHARM_TILE_ID,
  type StoryState,
} from "../server/src/game/story.ts";

const mode = process.env.HAKO_STRANGE_MODE ?? "default";
const roomCode = process.env.HAKO_ACCEPTANCE_ROOM ?? "STRCHM";
let acceptancePowers: PowerState | null = null;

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
}

function moveHako(
  board: BoardState,
  story: StoryState,
  roomId: string,
): void {
  detachTile(story, "ST-HAKO-01");
  const slot = board.shadowSlots.find(
    (candidate) =>
      candidate.roomId === roomId && candidate.kind === "fixed",
  );
  if (!slot) {
    throw new Error(`Strange Charm acceptance fixture is missing ${roomId}.`);
  }
  story.slots[slot.shadowId] = [
    ...(story.slots[slot.shadowId] ?? []),
    "ST-HAKO-01",
  ];
  story.hakoShadowId = slot.shadowId;
  board.hakoRoomId = roomId;
}

function putPower(
  powers: PowerState,
  slot: "left" | "right",
  cardId: string,
): void {
  powers.hand = powers.hand.filter((candidate) => candidate !== cardId);
  powers.drawPile = powers.drawPile.filter(
    (candidate) => candidate !== cardId,
  );
  powers.setPowers[slot] = cardId;
}

const gameServer = createGameServer({
  roomCodeFactory: () => roomCode,
  shuffleCards: () => [0, 1, 2, 3, 4, 5],
  shuffleRooms: (tileIds) => [...tileIds],
  shuffleStoryTiles: <T,>(values: T[]) => [...values],
  shufflePowers: <T,>(values: T[]) => [...values],
  selectHakoOnna: (playerIds) => playerIds.at(-1) ?? "",
  autoCompleteHakoStartSetup: true,
  autoCompleteVisitorItemSetup: true,
  storyStateFactory: (board) =>
    createStoryState(board, {
      shuffle: (values) => [...values],
    }),
  powerStateFactory: () => {
    const powers = createPowerState({
      shuffle: (values) => [...values],
    });
    if (mode === "death" || mode === "interrupt") {
      putPower(powers, "left", "P06");
      putPower(powers, "right", "P07");
    } else {
      putPower(powers, "left", "P03");
      putPower(powers, "right", "P09");
    }
    acceptancePowers = powers;
    return powers;
  },
  gameStateFixture: ({ board, story, visitorIds }) => {
    const first = visitorIds[0];
    if (!first || !acceptancePowers) {
      throw new Error("Strange Charm acceptance requires four players.");
    }
    detachTile(story, STRANGE_CHARM_TILE_ID);
    story.carried[first] = [STRANGE_CHARM_TILE_ID];
    if (mode === "default") {
      const link = board.links.find(
        (candidate) =>
          candidate.kind === "door" || candidate.kind === "internal",
      );
      if (!link) {
        throw new Error("Strange Charm acceptance requires a door.");
      }
      acceptancePowers.doorBarrier = {
        ...link,
        barrierId: "M01",
        placedOnTurn: 1,
        removeOnTurn: 2,
      };
    }
    moveHako(
      board,
      story,
      mode === "death" ? "1f-hall" : "basement",
    );
  },
  serveClient: false,
  logger: false,
});

await gameServer.app.listen({
  host: "127.0.0.1",
  port: Number(process.env.HAKO_TEST_SERVER_PORT ?? 3107),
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
