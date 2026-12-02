import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

import {
  gameActionPayloadSchema,
  type GameActionPayload,
  type RoomSnapshot,
  type VisitorItemPoolMode,
} from "@hako/shared";

import {
  createPendingInfraredReward,
  takeUnusedVisitorItemCard,
  type StoryState,
} from "../game/story.ts";
import { RuleError } from "../rules/noise.ts";
import { openHakoDatabase } from "../persistence/database.ts";
import { SqliteRoomRepository } from "../persistence/room-repository.ts";
import {
  RoomManager,
  type RoomManagerOptions,
} from "./room-manager.ts";

const ROOM_CODE = "VITEMS";

type SetupContext = ReturnType<typeof createSetupContext>;

function deterministicOptions(
  order: (visitorIds: string[]) => string[] = (ids) => [...ids].reverse(),
  overrides: Omit<RoomManagerOptions, "repository"> = {},
): Omit<RoomManagerOptions, "repository"> {
  return {
    roomCodeFactory: () => ROOM_CODE,
    shuffleCards: (values) => [...values],
    shuffleRooms: (tileIds) => [...tileIds],
    shuffleStoryTiles: <T>(values: T[]) => [...values],
    shufflePowers: <T>(values: T[]) => [...values],
    selectHakoOnna: (playerIds) => playerIds.at(-1) ?? "",
    selectVisitorItemOrder: order,
    now: () => 1_800_002_000_000,
    ...overrides,
  };
}

function createSetupContext(options: {
  playerCount?: number;
  poolMode?: VisitorItemPoolMode;
  order?: (visitorIds: string[]) => string[];
  repository?: SqliteRoomRepository;
  overrides?: Omit<RoomManagerOptions, "repository">;
} = {}) {
  const playerCount = options.playerCount ?? 3;
  const poolMode = options.poolMode ?? "house-unused-pool";
  const rooms = new RoomManager({
    ...deterministicOptions(options.order, options.overrides),
    ...(options.repository ? { repository: options.repository } : {}),
  });
  const sessions = Array.from({ length: playerCount }, (_, index) => {
    const displayName = index === playerCount - 1
      ? "箱女"
      : `访客${index + 1}`;
    return index === 0
      ? rooms.createRoom(
          { displayName, visitorItemPoolMode: poolMode },
          `socket-${index}`,
        )
      : rooms.joinRoom(
          { roomCode: ROOM_CODE, displayName },
          `socket-${index}`,
        );
  });
  const host = sessions[0]!;
  rooms.startGame(ROOM_CODE, host.session.playerId);
  const hako = sessions.at(-1)!;
  const visitors = sessions.slice(0, -1);
  const snapshot = rooms.getSnapshot(ROOM_CODE, host.session.playerId);
  const setup = snapshot.setup;
  assert.ok(setup?.status === "visitor-items");
  return {
    rooms,
    sessions,
    visitors,
    host,
    hako,
    setup,
  };
}

function choose(
  context: SetupContext,
  playerId: string,
  cardId: string,
  actionId: string,
) {
  return context.rooms.performAction(ROOM_CODE, playerId, {
    type: "setup.visitorItem.choose",
    cardId: cardId as Extract<
      GameActionPayload,
      { type: "setup.visitorItem.choose" }
    >["cardId"],
    actionId,
  });
}

function completeChoices(
  context: SetupContext,
  cards: string[] = ["V01", "V02", "V03", "V04"],
) {
  const order = context.setup.order;
  for (const [index, entry] of order.entries()) {
    const cardId = cards[index];
    assert.ok(cardId);
    choose(
      context,
      entry.playerId,
      cardId,
      `complete-choice-${String(index + 1).padStart(2, "0")}`,
    );
  }
}

function ruleError(code: string) {
  return (error: unknown) =>
    error instanceof RuleError && error.code === code;
}

test("1. 3, 4, and 5 player rooms put only visitors in the selection order", () => {
  for (const playerCount of [3, 4, 5]) {
    const context = createSetupContext({ playerCount });
    const visitorIds = context.visitors.map(
      (session) => session.session.playerId,
    );
    const hakoId = context.hako.session.playerId;
    assert.equal(context.setup.order.length, playerCount - 1);
    assert.deepEqual(
      new Set(context.setup.order.map((entry) => entry.playerId)),
      new Set(visitorIds),
    );
    assert.equal(
      context.setup.order.some((entry) => entry.playerId === hakoId),
      false,
    );
  }
});

test("2. the Hako Onna can never choose an initial Visitor Item", () => {
  const context = createSetupContext();
  assert.throws(
    () =>
      choose(
        context,
        context.hako.session.playerId,
        "V01",
        "hako-cannot-choose",
      ),
    ruleError("NOT_CURRENT_VISITOR_ITEM_CHOOSER"),
  );
  assert.equal(
    context.rooms.getSnapshot(
      ROOM_CODE,
      context.hako.session.playerId,
    ).setup?.status,
    "visitor-items",
  );
});

test("3. the randomized order is public and remains stable after reconnect", () => {
  const context = createSetupContext();
  const before = context.setup.order.map((entry) => entry.playerId);
  const current = context.visitors.find(
    (session) => session.session.playerId === before[0],
  );
  assert.ok(current);
  const resumed = context.rooms.reconnect(
    current.session,
    "socket-order-resume",
  ).snapshot;
  assert.ok(resumed.setup?.status === "visitor-items");
  assert.deepEqual(
    resumed.setup.order.map((entry) => entry.playerId),
    before,
  );
});

test("4. only the current chooser may select a card", () => {
  const context = createSetupContext();
  const [first, second] = context.setup.order;
  assert.ok(first);
  assert.ok(second);
  assert.throws(
    () => choose(context, second.playerId, "V01", "wrong-current-chooser"),
    ruleError("NOT_CURRENT_VISITOR_ITEM_CHOOSER"),
  );
  const nonCurrentView = context.rooms.getSnapshot(
    ROOM_CODE,
    second.playerId,
  );
  assert.ok(nonCurrentView.setup?.status === "visitor-items");
  assert.equal(nonCurrentView.setup.canChoose, false);
  assert.equal(nonCurrentView.you.canAct, false);
  const chosen = choose(context, first.playerId, "V01", "right-current-chooser");
  assert.equal(
    chosen.snapshot.setup?.status === "visitor-items"
      ? chosen.snapshot.setup.currentChooserPlayerId
      : null,
    second.playerId,
  );
});

test("5. a non-current visitor cannot select even when using their own session", () => {
  const context = createSetupContext();
  const [first, second] = context.setup.order;
  assert.ok(first);
  assert.ok(second);
  choose(context, first.playerId, "V02", "non-current-first");
  assert.throws(
    () => context.rooms.startGame(ROOM_CODE, context.host.session.playerId),
    (error) =>
      error instanceof Error &&
      (error as { code?: string }).code === "GAME_ALREADY_STARTED",
  );
  assert.throws(
    () =>
      context.rooms.performAction(
        ROOM_CODE,
        second.playerId,
        {
          type: "setup.safeCombination",
          numbers: [1, 2, 3],
          actionId: "non-current-safe",
        },
      ),
    ruleError("SETUP_ACTION_PENDING"),
  );
});

test("6. the same Visitor Item card cannot be selected twice", () => {
  const context = createSetupContext();
  const [first, second] = context.setup.order;
  assert.ok(first);
  assert.ok(second);
  choose(context, first.playerId, "V04", "first-v04");
  assert.throws(
    () => choose(context, second.playerId, "V04", "second-v04"),
    ruleError("VISITOR_ITEM_CARD_ALREADY_SELECTED"),
  );
});

test("7. V07-V13 cannot enter the basic initial deal", () => {
  const context = createSetupContext();
  const chooser = context.setup.order[0];
  assert.ok(chooser);
  for (const cardId of ["V07", "V08", "V09", "V10", "V11", "V12", "V13"]) {
    assert.throws(
      () => choose(context, chooser.playerId, cardId, `invalid-${cardId}`),
      ruleError("VISITOR_ITEM_CARD_NOT_IN_BASIC_POOL"),
    );
  }
  assert.equal(
    context.rooms.getSnapshot(ROOM_CODE, chooser.playerId).setup?.status,
    "visitor-items",
  );
});

test("8. every visitor ends the phase holding exactly one basic card", () => {
  const context = createSetupContext({ playerCount: 5 });
  const cards = ["V01", "V02", "V03", "V04"];
  completeChoices(context, cards);
  for (const [index, entry] of context.setup.order.entries()) {
    const snapshot = context.rooms.getSnapshot(ROOM_CODE, entry.playerId);
    assert.deepEqual(
      snapshot.yourVisitorItemCards.map((card) => card.id),
      [cards[index]],
    );
  }
});

test("9. all players see the same public selection order and ownership", () => {
  const context = createSetupContext({ playerCount: 4 });
  const chooser = context.setup.order[0];
  assert.ok(chooser);
  choose(context, chooser.playerId, "V06", "public-choice");
  const snapshots = context.sessions.map((session) =>
    context.rooms.getSnapshot(ROOM_CODE, session.session.playerId),
  );
  const publicOrders = snapshots.map((snapshot) => {
    assert.ok(snapshot.setup?.status === "visitor-items");
    return snapshot.setup.order.map((entry) => ({
      playerId: entry.playerId,
      cardId: entry.selectedCard?.id ?? null,
      status: entry.status,
    }));
  });
  for (const order of publicOrders.slice(1)) {
    assert.deepEqual(order, publicOrders[0]);
  }
  assert.deepEqual(
    snapshots.map((snapshot) =>
      snapshot.visitorItemTable.map((entry) => ({
        playerId: entry.playerId,
        cardId: entry.card.id,
      })),
    ),
    snapshots.map(() => [
      { playerId: chooser.playerId, cardId: "V06" },
    ]),
  );
});

test("10. standard mode removes unselected basic cards from the unused pool", () => {
  let storyRef: StoryState | null = null;
  const context = createSetupContext({
    poolMode: "standard",
    playerCount: 4,
    overrides: {
      gameStateFixture: ({ story }) => {
        storyRef = story;
      },
    },
  });
  completeChoices(context);
  assert.ok(storyRef);
  assert.deepEqual((storyRef as StoryState).unusedVisitorItemCardIds, []);
  const hako = context.rooms.getSnapshot(
    ROOM_CODE,
    context.hako.session.playerId,
  );
  assert.ok(hako.setup?.status === "hako");
  assert.equal(JSON.stringify(hako).includes("unusedVisitorItemCardIds"), false);
  const serialized = JSON.stringify(hako);
  for (const cardId of ["V05", "V06"]) {
    assert.equal(serialized.includes(`\"${cardId}\"`), false);
  }
});

test("11. house-unused-pool stores the exact unselected cards in stable order", () => {
  let storyRef: StoryState | null = null;
  const context = createSetupContext({
    poolMode: "house-unused-pool",
    playerCount: 4,
    overrides: {
      gameStateFixture: ({ story }) => {
        storyRef = story;
      },
    },
  });
  completeChoices(context, ["V02", "V04", "V05", "V06"]);
  assert.ok(storyRef);
  assert.deepEqual(
    (storyRef as StoryState).unusedVisitorItemCardIds,
    ["V01", "V03", "V06"],
  );
  const hako = context.rooms.getSnapshot(
    ROOM_CODE,
    context.hako.session.playerId,
  );
  assert.ok(hako.setup?.status === "hako");
  const setupJson = JSON.stringify(hako.setup);
  assert.equal(setupJson.includes("unusedVisitorItemCardIds"), false);
  assert.equal(setupJson.includes("V01,V03"), false);
});

test("12. both modes expose correct remaining sets and final unused counts", () => {
  for (const poolMode of [
    "standard",
    "house-unused-pool",
  ] as const) {
    let storyRef: StoryState | null = null;
    const context = createSetupContext({
      poolMode,
      playerCount: 5,
      overrides: {
        gameStateFixture: ({ story }) => {
          storyRef = story;
        },
      },
    });
    const afterFirst = choose(
      context,
      context.setup.order[0]!.playerId,
      "V03",
      `remaining-${poolMode}`,
    );
    assert.ok(afterFirst.snapshot.setup?.status === "visitor-items");
    assert.deepEqual(
      afterFirst.snapshot.setup.remainingCards.map((card) => card.id),
      ["V01", "V02", "V04", "V05", "V06"],
    );
    for (const [index, cardId] of ["V04", "V01", "V05"].entries()) {
      const chooser = afterFirst.snapshot.setup.order[index + 1];
      assert.ok(chooser);
      choose(
        context,
        chooser.playerId,
        cardId,
        `complete-${poolMode}-${index + 1}`,
      );
    }
    assert.ok(storyRef);
    assert.deepEqual(
      (storyRef as StoryState).unusedVisitorItemCardIds,
      poolMode === "standard" ? [] : ["V02", "V06"],
    );
  }
});

test("13. the current chooser disconnecting pauses setup without auto-selection", () => {
  const context = createSetupContext();
  const chooser = context.setup.order[0];
  assert.ok(chooser);
  const socketIndex = context.sessions.findIndex(
    (session) => session.session.playerId === chooser.playerId,
  );
  context.rooms.markDisconnected(`socket-${socketIndex}`);
  const waiting = context.rooms.getSnapshot(
    ROOM_CODE,
    context.hako.session.playerId,
  );
  assert.ok(waiting.setup?.status === "visitor-items");
  assert.equal(waiting.setup.currentChooserPlayerId, chooser.playerId);
  assert.equal(waiting.setup.canChoose, false);
  assert.match(waiting.setup.message, /重连后继续选择/);
  assert.deepEqual(
    waiting.setup.remainingCards.map((card) => card.id),
    ["V01", "V02", "V03", "V04", "V05", "V06"],
  );
});

test("14. a non-current visitor disconnecting does not change the chooser", () => {
  const context = createSetupContext();
  const chooser = context.setup.order[0];
  const other = context.setup.order[1];
  assert.ok(chooser);
  assert.ok(other);
  const socketIndex = context.sessions.findIndex(
    (session) => session.session.playerId === other.playerId,
  );
  context.rooms.markDisconnected(`socket-${socketIndex}`);
  const resumed = context.rooms.getSnapshot(ROOM_CODE, chooser.playerId);
  assert.ok(resumed.setup?.status === "visitor-items");
  assert.equal(resumed.setup.currentChooserPlayerId, chooser.playerId);
  assert.equal(resumed.setup.canChoose, true);
});

test("15. the current chooser reconnects with the original token and continues", () => {
  const context = createSetupContext();
  const chooser = context.setup.order[0];
  assert.ok(chooser);
  const socketIndex = context.sessions.findIndex(
    (session) => session.session.playerId === chooser.playerId,
  );
  context.rooms.markDisconnected(`socket-${socketIndex}`);
  const chooserSession = context.sessions[socketIndex]?.session;
  assert.ok(chooserSession);
  const resumed = context.rooms.reconnect(
    chooserSession,
    "socket-current-reconnected",
  ).snapshot;
  assert.ok(resumed.setup?.status === "visitor-items");
  assert.equal(resumed.setup.canChoose, true);
  const chosen = choose(
    context,
    chooser.playerId,
    "V01",
    "chooser-after-reconnect",
  );
  assert.equal(chosen.duplicate, false);
});

test("16. SQLite restart restores the same order, chooser, selections, and remaining cards", () => {
  const temporaryDirectory = mkdtempSync(join(tmpdir(), "hako-visitor-items-"));
  const databasePath = join(temporaryDirectory, "hako.sqlite");
  let database: ReturnType<typeof openHakoDatabase> | null = null;
  let context: SetupContext | null = null;
  try {
    database = openHakoDatabase(databasePath);
    context = createSetupContext({
      repository: new SqliteRoomRepository(database),
    });
    const first = context.setup.order[0];
    assert.ok(first);
    choose(context, first.playerId, "V04", "restart-first-choice");
    const before = context.rooms.getSnapshot(
      ROOM_CODE,
      context.hako.session.playerId,
    );
    assert.ok(before.setup?.status === "visitor-items");
    const beforePublic = {
      order: before.setup.order,
      currentChooser: before.setup.currentChooserPlayerId,
      remainingCards: before.setup.remainingCards.map((card) => card.id),
    };

    context.rooms.close();
    database = openHakoDatabase(databasePath);
    const restarted = new RoomManager({
      ...deterministicOptions(),
      repository: new SqliteRoomRepository(database),
    });
    const after = restarted.getSnapshot(
      ROOM_CODE,
      context.hako.session.playerId,
    );
    assert.ok(after.setup?.status === "visitor-items");
    assert.deepEqual(
      {
        order: after.setup.order,
        currentChooser: after.setup.currentChooserPlayerId,
        remainingCards: after.setup.remainingCards.map((card) => card.id),
      },
      beforePublic,
    );
    assert.equal(
      after.visitorItemTable.some(
        (entry) =>
          entry.playerId === first.playerId &&
          entry.card.id === "V04",
      ),
      true,
    );
    restarted.close();
  } finally {
    try {
      context?.rooms.close();
    } catch {
      // The manager may already be closed by the successful restart path.
    }
    try {
      database?.close();
    } catch {
      // The repository may already own the close.
    }
    rmSync(temporaryDirectory, { recursive: true, force: true });
  }
});

test("17. actionId duplicate and conflict semantics apply to initial selection", () => {
  const context = createSetupContext();
  const first = context.setup.order[0];
  const second = context.setup.order[1];
  assert.ok(first);
  assert.ok(second);
  const action = {
    type: "setup.visitorItem.choose" as const,
    cardId: "V01" as const,
    actionId: "visitor-item-idempotent",
  };
  const accepted = context.rooms.performAction(
    ROOM_CODE,
    first.playerId,
    action,
  );
  const duplicate = context.rooms.performAction(
    ROOM_CODE,
    first.playerId,
    action,
  );
  assert.equal(accepted.duplicate, false);
  assert.equal(duplicate.duplicate, true);
  assert.equal(duplicate.snapshot.revision, accepted.snapshot.revision);
  assert.throws(
    () =>
      context.rooms.performAction(ROOM_CODE, second.playerId, {
        ...action,
        cardId: "V02",
      }),
    ruleError("ACTION_ID_CONFLICT"),
  );
});

test("18. illegal cards, forged player fields, and unknown fields are rejected", () => {
  assert.throws(() =>
    gameActionPayloadSchema.parse({
      type: "setup.visitorItem.choose",
      cardId: "V07",
      actionId: "protocol-v07",
    }),
  );
  assert.throws(() =>
    gameActionPayloadSchema.parse({
      type: "setup.visitorItem.choose",
      cardId: "V01",
      playerId: "11111111-1111-4111-8111-111111111111",
      actionId: "protocol-player",
    }),
  );
  assert.throws(() =>
    gameActionPayloadSchema.parse({
      type: "setup.visitorItem.choose",
      cardId: "V01",
      currentChooserPlayerId: "11111111-1111-4111-8111-111111111111",
      actionId: "protocol-chooser",
    }),
  );
  assert.throws(() =>
    gameActionPayloadSchema.parse({
      type: "setup.visitorItem.choose",
      cardId: "V01",
      remainingCardIds: ["V01"],
      actionId: "protocol-deck",
    }),
  );
});

test("19. Safe setup appears only after every visitor has completed selection", () => {
  const context = createSetupContext({ playerCount: 4 });
  completeChoices(context);
  const hako = context.rooms.getSnapshot(
    ROOM_CODE,
    context.hako.session.playerId,
  );
  assert.ok(hako.setup?.status === "hako");
  assert.equal(hako.setup.step, "SAFE_COMBINATION");
  assert.equal(hako.setup.stepNumber, 2);
  assert.equal(hako.setup.totalSteps, 6);
  assert.equal(hako.game, null);
});

test("20. visitor and Hako snapshots never expose internal selection or Power secrets", () => {
  const context = createSetupContext();
  choose(
    context,
    context.setup.order[0]!.playerId,
    "V05",
    "privacy-first",
  );
  for (const session of context.sessions) {
    const snapshot = context.rooms.getSnapshot(
      ROOM_CODE,
      session.session.playerId,
    );
    const serialized = JSON.stringify(snapshot);
    for (const secret of [
      "visitorItemSelection",
      "selectedAssignments",
      "unusedVisitorItemCardIds",
      "safeCombination",
      "weaknessTileId",
      "pendingInitialPower",
      "drawPile",
      "\"hand\":",
      "\"P01\"",
    ]) {
      assert.equal(serialized.includes(secret), false, secret);
    }
    assert.equal(snapshot.game, null);
    assert.equal(snapshot.hakoOnnaState, null);
  }
});

test("21. the Hako sees the same public cards but no submit-capable chooser view", () => {
  const context = createSetupContext();
  const hako = context.rooms.getSnapshot(
    ROOM_CODE,
    context.hako.session.playerId,
  );
  assert.ok(hako.setup?.status === "visitor-items");
  assert.equal(hako.setup.canChoose, false);
  assert.equal(hako.you.canAct, false);
  assert.deepEqual(
    hako.setup.remainingCards.map((card) => card.id),
    ["V01", "V02", "V03", "V04", "V05", "V06"],
  );
});

test("22. house-unused-pool keeps V01-V06 only and leaves V07-V13 out of setup", () => {
  const context = createSetupContext({
    poolMode: "house-unused-pool",
    playerCount: 4,
  });
  completeChoices(context, ["V01", "V02", "V03"]);
  const hako = context.rooms.getSnapshot(
    ROOM_CODE,
    context.hako.session.playerId,
  );
  assert.ok(hako.setup?.status === "hako");
  const serialized = JSON.stringify(hako);
  for (const cardId of ["V07", "V08", "V09", "V10", "V11", "V12", "V13"]) {
    assert.equal(serialized.includes(`\"${cardId}\"`), false);
  }
});

test("23. V13 reads the remaining basic cards from house-unused-pool atomically", () => {
  let storyRef: StoryState | null = null;
  const context = createSetupContext({
    poolMode: "house-unused-pool",
    playerCount: 4,
    overrides: {
      gameStateFixture: ({ story }) => {
        storyRef = story;
      },
    },
  });
  completeChoices(context, ["V01", "V02", "V03"]);
  assert.ok(storyRef);
  const story = storyRef as StoryState;
  assert.deepEqual(story.unusedVisitorItemCardIds, [
    "V04",
    "V05",
    "V06",
  ]);
  const reward = createPendingInfraredReward({
    story,
    pendingPeekId: "11111111-1111-4111-8111-111111111111",
    playerId: context.setup.order[0]!.playerId,
    source: "visitor-peek",
    sourceActionId: "v13-house-pool",
    diaryTileIds: ["ST-DIARY-01"],
  });
  assert.ok(reward);
  assert.deepEqual(
    reward.candidateCardIds,
    ["V04", "V05", "V06"],
  );
  takeUnusedVisitorItemCard({
    story,
    playerId: context.setup.order[0]!.playerId,
    pendingPeekId: reward.pendingPeekId,
    cardId: "V04",
  });
  assert.deepEqual(story.unusedVisitorItemCardIds, ["V05", "V06"]);
  assert.deepEqual(
    story.visitorItemCards[context.setup.order[0]!.playerId],
    ["V01", "V04"],
  );
});
