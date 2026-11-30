import { createGameServer } from "../server/src/app.ts";
import { createPowerState } from "../server/src/game/powers.ts";
import { createStoryState } from "../server/src/game/story.ts";

let roomIndex = 0;

const gameServer = createGameServer({
  roomCodeFactory: () => `PXF${String(222 + roomIndex++)}`,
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
      initialHand: ["P08"],
    });
    powers.hand = [];
    powers.setPowers = { left: "P08", right: null };
    powers.p10State = {
      ...powers.p10State,
      usedThisGame: true,
      status: "active",
      triggeredByPlayerId: null,
      triggerTurnId: "acceptance-p10",
    };
    return powers;
  },
  gameStateFixture: ({ board, story, visitorIds }) => {
    const visitorId = visitorIds[0];
    if (!visitorId) {
      throw new Error("Free-action acceptance requires a visitor.");
    }
    const separatedVisitorId = visitorIds[2];
    if (separatedVisitorId) {
      board.positions[separatedVisitorId] = "2f-hall";
    }
    const carriedIds = [
      "ST-ITEM-05",
      "ST-COMBINATION-01",
      "ST-COMBINATION-02",
      "ST-COMBINATION-03",
      "ST-COMBINATION-05",
    ];
    for (const tileIds of Object.values(story.slots)) {
      for (const tileId of carriedIds) {
        const index = tileIds.indexOf(tileId);
        if (index >= 0) {
          tileIds.splice(index, 1);
        }
      }
    }
    story.carried[visitorId] = carriedIds;
    story.p08Binding = {
      recipientPlayerId: visitorId,
      maryTileId: "ST-ITEM-05",
      cardLocation: "recipient",
      status: "active",
      faceUp: true,
      maryLinkStatus: "held",
      assignedVisitorTurnId: "visitor-turn-1",
      resolvedByActionId: "free-action-acceptance-p08",
    };
    const hallShadows = board.shadowSlots.filter(
      (slot) => slot.roomId === "1f-hall",
    );
    const emptyHallShadow = hallShadows.find(
      (slot) =>
        (story.slots[slot.shadowId]?.length ?? 0) === 0,
    );
    if (emptyHallShadow) {
      story.slots[emptyHallShadow.shadowId] = [];
    } else {
      const source = hallShadows[0];
      const target =
        hallShadows[1] ??
        board.shadowSlots.find(
          (slot) => slot.roomId !== "1f-hall",
        );
      if (source && target) {
        const movedTiles = story.slots[source.shadowId] ?? [];
        story.slots[source.shadowId] = [];
        story.slots[target.shadowId] = [
          ...(story.slots[target.shadowId] ?? []),
          ...movedTiles,
        ];
        story.faceUp[target.shadowId] = false;
      }
    }
    const visitorRoomId = board.positions[visitorId];
    const emptyAfterFixture = board.shadowSlots.some(
      (slot) =>
        slot.roomId === visitorRoomId &&
        (story.slots[slot.shadowId]?.length ?? 0) === 0,
    );
    if (!emptyAfterFixture) {
      throw new Error(
        `Free-action fixture could not prepare an empty Shadow in ${visitorRoomId ?? "unknown"}.`,
      );
    }
  },
  serveClient: false,
  logger: false,
});

await gameServer.app.listen({
  host: "127.0.0.1",
  port: Number(process.env.HAKO_TEST_SERVER_PORT ?? 3100),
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
