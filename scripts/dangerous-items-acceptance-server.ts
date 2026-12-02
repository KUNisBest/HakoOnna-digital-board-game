import { createGameServer } from "../server/src/app.ts";
import type { BoardState } from "../server/src/game/board.ts";
import {
  beginHakoPowerTurn,
  createPowerState,
  type PowerState,
} from "../server/src/game/powers.ts";
import {
  createHakobitoFromDeath,
  createStoryState,
  type HakobitoState,
  type StoryState,
} from "../server/src/game/story.ts";

const roomCodes = [
  "DGS234",
  "DGS235",
  "DGS236",
  "DGS237",
  "DGS238",
  "DGS239",
  "DGS242",
  "DGS243",
  "DGS245",
  "DGS246",
];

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
  story.emptyTileIds = story.emptyTileIds.filter(
    (candidate) => candidate !== tileId,
  );
  story.locationTiles = story.locationTiles.filter(
    (entry) => entry.tileId !== tileId,
  );
  delete story.tileFaceUp[tileId];
}

function hallShadow(board: BoardState) {
  const slot = board.shadowSlots.find(
    (candidate) => candidate.roomId === "1f-hall",
  );
  if (!slot) {
    throw new Error("Dangerous item fixture is missing the 1F Hall Shadow.");
  }
  return slot;
}

function moveHakoAway(board: BoardState, story: StoryState): void {
  detachTile(story, "ST-HAKO-01");
  const slot = board.shadowSlots.find(
    (candidate) =>
      candidate.roomId === "basement" && candidate.kind === "fixed",
  );
  if (!slot) {
    throw new Error("Dangerous item fixture is missing the Basement Shadow.");
  }
  story.slots[slot.shadowId] = [
    ...(story.slots[slot.shadowId] ?? []),
    "ST-HAKO-01",
  ];
  story.hakoShadowId = slot.shadowId;
  story.faceUp[slot.shadowId] = false;
  board.hakoRoomId = "basement";
}

function setHallStack(
  board: BoardState,
  story: StoryState,
  tileIds: string[],
): string {
  for (const tileId of tileIds) {
    detachTile(story, tileId);
  }
  const slot = hallShadow(board);
  story.slots[slot.shadowId] = [...tileIds];
  story.faceUp[slot.shadowId] = false;
  if (tileIds.includes("ST-HAKO-01")) {
    story.hakoShadowId = slot.shadowId;
    board.hakoRoomId = "1f-hall";
  }
  return slot.shadowId;
}

function eliminateHakobitoFixture(
  record: HakobitoState,
  itemId: "ST-ITEM-08" | "ST-ITEM-09" | "ST-ITEM-10",
): void {
  record.status = "eliminated";
  record.eliminatedAt = 1_800_000_000_000;
  record.eliminatedAtRound = 1;
  record.eliminatedByActionId = "browser-danger-eliminate";
  record.eliminatedByItemId = itemId;
  record.moveUsed = true;
  record.ready = true;
  record.previewRoomId = null;
}

let capturedPowers: PowerState | null = null;

const server = createGameServer({
  roomCodeFactory: () => {
    const code = roomCodes.shift();
    if (!code) {
      throw new Error("Dangerous item acceptance room codes exhausted.");
    }
    return code;
  },
  shuffleCards: () => [0, 1, 2, 3, 4, 5],
  shuffleRooms: (tileIds) => [...tileIds],
  shuffleStoryTiles: <T>(values: T[]) => [...values],
  shufflePowers: <T>(values: T[]) => [...values],
  selectHakoOnna: (playerIds) => playerIds.at(-1) ?? "",
  autoCompleteHakoStartSetup: true,
  autoCompleteVisitorItemSetup: true,
  selectRandomStoryTile: (tileIds) =>
    tileIds.includes("ST-ITEM-09")
      ? "ST-ITEM-09"
      : (tileIds[0] ?? ""),
  storyStateFactory: (board) =>
    createStoryState(board, {
      shuffle: (values) => [...values],
    }),
  powerStateFactory: () => {
    const powers = createPowerState({
      shuffle: (values) => [...values],
    });
    capturedPowers = powers;
    return powers;
  },
  gameStateFixture: ({ board, story, visitorIds, game, players }) => {
    const host = players.find((player) =>
      player.displayName.startsWith("Danger-"),
    );
    if (!host || !visitorIds.includes(host.id) || !capturedPowers) {
      throw new Error("Dangerous item fixture did not receive a visitor host.");
    }
    const mode = host.displayName.slice("Danger-".length);
    const hall = hallShadow(board);

    if (mode === "p06") {
      capturedPowers.hand = [];
      capturedPowers.setPowers = { left: "P06", right: null };
    }
    if (mode === "p07") {
      capturedPowers.hand = [];
      capturedPowers.setPowers = { left: "P07", right: null };
    }

    if (mode === "eliminated" || mode === "hako-end") {
      story.slots[hall.shadowId] = ["ST-HAKO-01"];
      story.hakoShadowId = hall.shadowId;
      board.hakoRoomId = "1f-hall";
      const record = createHakobitoFromDeath(
        board,
        story,
        host.id,
        hall.shadowId,
      );
      eliminateHakobitoFixture(record, "ST-ITEM-08");
      story.slots[hall.shadowId] = (
        story.slots[hall.shadowId] ?? []
      ).filter((tileId) => tileId !== record.tileId);
      delete board.positions[host.id];
      host.role = "hakobito";
      game.visitorOrder = visitorIds.filter(
        (playerId) => playerId !== host.id,
      );
      game.currentVisitorIndex = 0;
      game.phase = "VISITOR_NOISE_STEP";
      moveHakoAway(board, story);
      if (mode === "hako-end") {
        game.phase = "HAKO_TURN";
        game.pendingTrigger = "made-noise";
        const hakoTurn = beginHakoPowerTurn(capturedPowers);
        hakoTurn.state.currentTurn = {
          ...hakoTurn.state.currentTurn!,
          currentSubPhase: "HAKO_TURN_END",
        };
        Object.assign(capturedPowers, hakoTurn.state);
      }
      return;
    }

    const dangerousItemId =
      mode === "mixed-correct" ||
      mode === "mixed-wrong" ||
      mode === "same-room"
        ? "ST-ITEM-09"
        : "ST-ITEM-08";
    detachTile(story, dangerousItemId);
    story.carried[host.id] = [dangerousItemId];
    if (mode === "mixed-correct") {
      story.weaknessTileId = "ST-WEAKNESS-02";
    } else if (mode === "mixed-wrong" || mode === "same-room") {
      story.weaknessTileId = "ST-WEAKNESS-01";
    }

    if (mode === "empty") {
      moveHakoAway(board, story);
      story.slots[hall.shadowId] = [];
      return;
    }
    if (mode === "same-room" || mode === "p06") {
      setHallStack(board, story, ["ST-HAKO-01", "ST-DIARY-03"]);
      return;
    }
    if (mode === "p07") {
      setHallStack(board, story, ["ST-DIARY-03"]);
      moveHakoAway(board, story);
      return;
    }
    if (mode === "single") {
      const record = createHakobitoFromDeath(
        board,
        story,
        "fixture-hakobito-1",
        hall.shadowId,
      );
      story.slots[hall.shadowId] = [record.tileId];
      moveHakoAway(board, story);
      return;
    }
    if (mode === "multiple") {
      const first = createHakobitoFromDeath(
        board,
        story,
        "fixture-hakobito-1",
        hall.shadowId,
      );
      const second = createHakobitoFromDeath(
        board,
        story,
        "fixture-hakobito-2",
        hall.shadowId,
      );
      story.slots[hall.shadowId] = [first.tileId, second.tileId];
      moveHakoAway(board, story);
      return;
    }
    if (mode === "mixed-correct" || mode === "mixed-wrong") {
      const record = createHakobitoFromDeath(
        board,
        story,
        "fixture-hakobito-mixed",
        hall.shadowId,
      );
      setHallStack(board, story, [
        "ST-HAKO-01",
        record.tileId,
        "ST-DIARY-03",
      ]);
      return;
    }
    throw new Error(`Unknown dangerous item fixture mode: ${mode}`);
  },
  serveClient: false,
  logger: false,
});

await server.app.listen({
  host: "127.0.0.1",
  port: Number(process.env.HAKO_TEST_SERVER_PORT ?? 3126),
});

async function shutdown(): Promise<void> {
  await server.app.close();
  process.exit(0);
}

process.once("SIGINT", () => {
  void shutdown();
});
process.once("SIGTERM", () => {
  void shutdown();
});
