import { createGameServer } from "../server/src/app.ts";
import { createPowerState } from "../server/src/game/powers.ts";
import { createStoryState } from "../server/src/game/story.ts";

const scenario = process.env.HAKO_VISITOR_ITEM_SCENARIO ?? "default";
const roomCode = process.env.HAKO_ACCEPTANCE_ROOM ?? "ITEM24";

const gameServer = createGameServer({
  roomCodeFactory: () => roomCode,
  shuffleCards: () => [0, 1, 2, 3, 4, 5],
  shuffleRooms: (tileIds) => [...tileIds],
  shuffleStoryTiles: <T>(values: T[]) => [...values],
  shufflePowers: <T>(values: T[]) => [...values],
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
    if (scenario === "no-p09") {
      powers.hand = ["P02", "P09"];
      powers.setPowers = { left: "P01", right: null };
    } else if (scenario === "interrupt") {
      powers.hand = ["P02"];
      powers.setPowers = { left: "P06", right: null };
    } else if (scenario === "same-room") {
      powers.hand = ["P01"];
      powers.setPowers = { left: "P09", right: null };
    } else {
      powers.hand = ["P02"];
      powers.setPowers = { left: "P09", right: "P07" };
    }
    return powers;
  },
  gameStateFixture: ({ board, story, visitorIds }) => {
    const [first, second, third] = visitorIds;
    if (!first || !second || !third) {
      throw new Error("Visitor Item acceptance requires three visitors.");
    }
    story.visitorItemCards[first] = [
      scenario === "no-peer"
        ? "V03"
        : scenario === "no-p09"
          ? "V02"
          : "V01",
    ];
    story.visitorItemCards[second] = ["V02"];
    story.visitorItemCards[third] = ["V03"];
    if (scenario === "no-peer" && second && third) {
      board.positions[second] = "2f-hall";
      board.positions[third] = "2f-hall";
    }
    if (scenario === "same-room" && first) {
      for (const tileIds of Object.values(story.slots)) {
        const index = tileIds.indexOf("ST-HAKO-01");
        if (index >= 0) {
          tileIds.splice(index, 1);
        }
      }
      const hallShadow = board.shadowSlots.find(
        (slot) => slot.roomId === "1f-hall",
      );
      if (!hallShadow) {
        throw new Error("Same-room acceptance requires 1F Hall.");
      }
      story.slots[hallShadow.shadowId] = [
        ...(story.slots[hallShadow.shadowId] ?? []),
        "ST-HAKO-01",
      ];
      story.hakoShadowId = hallShadow.shadowId;
      board.hakoRoomId = "1f-hall";
    }
    if (scenario === "interrupt") {
      const hallShadow = board.shadowSlots.find(
        (slot) => slot.roomId === "1f-hall",
      );
      if (
        hallShadow &&
        (story.slots[hallShadow.shadowId]?.length ?? 0) === 0
      ) {
        const source = board.shadowSlots.find(
          (slot) =>
            slot.shadowId !== hallShadow.shadowId &&
            (story.slots[slot.shadowId]?.length ?? 0) > 0,
        );
        if (source) {
          story.slots[hallShadow.shadowId] = [
            ...(story.slots[source.shadowId] ?? []),
          ];
          story.slots[source.shadowId] = [];
        }
      }
    }
  },
  serveClient: false,
  logger: false,
});

await gameServer.app.listen({
  host: "127.0.0.1",
  port: Number(process.env.HAKO_TEST_SERVER_PORT ?? 3101),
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
