import assert from "node:assert/strict";
import test from "node:test";

import { createBoard } from "./board.ts";
import {
  assertUniqueStoryObjectState,
  choosePendingReplacement,
  createPendingReplacement,
  createStoryState,
  pendingReplacementStatusView,
  pendingReplacementView,
  peekShadow,
  resolvePendingPeek,
  type StoryState,
} from "./story.ts";
import { RuleError } from "../rules/noise.ts";

function setup(): {
  story: StoryState;
  shadowId: string;
} {
  const board = createBoard({
    shuffle: (tileIds) => [...tileIds],
  });
  const story = createStoryState(board, {
    shuffle: (values) => [...values],
  });
  const hall = board.shadowSlots.find(
    (slot) => slot.roomId === "1f-hall",
  );
  assert.ok(hall);
  return { story, shadowId: hall.shadowId };
}

function detach(story: StoryState, tileIds: readonly string[]): void {
  const ids = new Set(tileIds);
  for (const shadowId of Object.keys(story.slots)) {
    story.slots[shadowId] = (story.slots[shadowId] ?? []).filter(
      (tileId) => !ids.has(tileId),
    );
  }
  for (const playerId of Object.keys(story.carried)) {
    story.carried[playerId] = (story.carried[playerId] ?? []).filter(
      (tileId) => !ids.has(tileId),
    );
  }
  story.locationTiles = story.locationTiles.filter(
    (entry) => !ids.has(entry.tileId),
  );
  for (const tileId of tileIds) {
    delete story.tileFaceUp[tileId];
  }
}

function place(
  story: StoryState,
  shadowId: string,
  tileIds: readonly string[],
): void {
  detach(story, tileIds);
  story.slots[shadowId] = [...tileIds];
}

function startReplacement(
  story: StoryState,
  shadowId: string,
  removedTileIds: readonly string[],
  source: "visitor-peek" | "p06-forced-peek" | "ventriloquist-doll" =
    "visitor-peek",
) {
  const result = peekShadow(story, shadowId, "v1");
  return createPendingReplacement({
    story,
    pendingReplacementId: "11111111-1111-4111-8111-111111111111",
    playerId: "v1",
    source,
    sourceActionId: "action-12345678",
    roomId: "1f-hall",
    stacks: [
      {
        shadowId,
        originalTileIds: result.tiles.map((tile) => tile.id),
      },
    ],
    removedTileIds,
    peekResult: result,
  });
}

function ruleError(code: string) {
  return (error: unknown) =>
    error instanceof RuleError && error.code === code;
}

test("one Diary creates one replacement and consumes no Empty before choice", () => {
  const { story, shadowId } = setup();
  place(story, shadowId, ["ST-DIARY-01"]);

  const pending = startReplacement(story, shadowId, ["ST-DIARY-01"]);

  assert.ok(pending);
  assert.equal(pending.entries.length, 1);
  assert.equal(pending.currentIndex, 0);
  assert.deepEqual(story.slots[shadowId], []);
  assert.equal(story.emptyTileIds.length, 24);
  const result = choosePendingReplacement({
    story,
    playerId: "v1",
    pendingReplacementId: pending.pendingReplacementId,
    choice: { kind: "empty" },
  });
  assert.equal(result.completed, true);
  assert.deepEqual(story.slots[shadowId], ["ST-EMPTY-01"]);
  assert.equal(story.emptyTileIds.length, 23);
});

test("Diary plus two Portable creates three independent replacement steps", () => {
  const { story, shadowId } = setup();
  place(story, shadowId, [
    "ST-DIARY-02",
    "ST-ITEM-05",
    "ST-COMBINATION-01",
  ]);
  const peek = peekShadow(story, shadowId, "v1");
  assert.ok(story.pendingPeek);
  resolvePendingPeek(story, "v1", true);
  const pending = createPendingReplacement({
    story,
    pendingReplacementId: "22222222-2222-4222-8222-222222222222",
    playerId: "v1",
    source: "visitor-peek",
    sourceActionId: "action-12345678",
    roomId: "1f-hall",
    stacks: [
      {
        shadowId,
        originalTileIds: peek.tiles.map((tile) => tile.id),
      },
    ],
    removedTileIds: [
      "ST-DIARY-02",
      "ST-ITEM-05",
      "ST-COMBINATION-01",
    ],
    peekResult: story.lastPeek.v1 ?? null,
  });
  assert.ok(pending);
  assert.equal(pending.entries.length, 3);
  assert.equal(
    pendingReplacementView(
      story,
      "v1",
      () => "访客一",
      () => true,
    )?.currentStep,
    1,
  );
});

test("mixed choices rebuild the original stack without splice drift", () => {
  const { story, shadowId } = setup();
  place(story, shadowId, [
    "ST-DIARY-01",
    "ST-ITEM-05",
    "ST-DIARY-02",
    "ST-COMBINATION-01",
  ]);
  detach(story, ["ST-ITEM-08"]);
  story.carried.v1 = ["ST-ITEM-08"];
  const peek = peekShadow(story, shadowId, "v1");
  resolvePendingPeek(story, "v1", true);
  const pending = createPendingReplacement({
    story,
    pendingReplacementId: "33333333-3333-4333-8333-333333333333",
    playerId: "v1",
    source: "visitor-peek",
    sourceActionId: "action-12345678",
    roomId: "1f-hall",
    stacks: [
      {
        shadowId,
        originalTileIds: peek.tiles.map((tile) => tile.id),
      },
    ],
    removedTileIds: [
      "ST-DIARY-01",
      "ST-ITEM-05",
      "ST-DIARY-02",
      "ST-COMBINATION-01",
    ],
    peekResult: story.lastPeek.v1 ?? null,
  });
  assert.ok(pending);
  const choices = [
    { kind: "empty" as const },
    { kind: "own-tile" as const, tileId: "ST-ITEM-08" },
    { kind: "empty" as const },
    { kind: "none" as const },
  ];
  for (const choice of choices) {
    choosePendingReplacement({
      story,
      playerId: "v1",
      pendingReplacementId: pending.pendingReplacementId,
      choice,
    });
  }
  assert.deepEqual(story.slots[shadowId], [
    "ST-EMPTY-01",
    "ST-ITEM-08",
    "ST-EMPTY-02",
  ]);
  assert.deepEqual(story.carried.v1, [
    "ST-ITEM-05",
    "ST-COMBINATION-01",
  ]);
  assert.equal(story.emptyTileIds.length, 22);
  assert.equal(story.pendingReplacement, null);
  assertUniqueStoryObjectState(story);
  const records =
    story.lastPeek.v1?.results.filter((entry) => entry.replacement) ?? [];
  assert.deepEqual(
    records.map((entry) => entry.replacement?.replacementKind),
    ["empty", "own-tile", "empty", "none"],
  );
});

test("Empty exhaustion rejects empty choice but still permits none", () => {
  const { story, shadowId } = setup();
  place(story, shadowId, ["ST-DIARY-03"]);
  story.emptyTileIds = [];
  const pending = startReplacement(story, shadowId, ["ST-DIARY-03"]);
  assert.ok(pending);
  const view = pendingReplacementView(
    story,
    "v1",
    () => "访客一",
    () => true,
  );
  assert.equal(view?.canChooseEmpty, false);
  assert.equal(view?.canChooseOwnTile, false);
  assert.equal(view?.canSkip, true);
  assert.throws(
    () =>
      choosePendingReplacement({
        story,
        playerId: "v1",
        pendingReplacementId: pending.pendingReplacementId,
        choice: { kind: "empty" },
      }),
    ruleError("EMPTY_SUPPLY_UNAVAILABLE"),
  );
  choosePendingReplacement({
    story,
    playerId: "v1",
    pendingReplacementId: pending.pendingReplacementId,
    choice: { kind: "none" },
  });
  assert.deepEqual(story.slots[shadowId], []);
});

test("own candidates exclude nonportable, removed, and P08-locked Mary", () => {
  const { story, shadowId } = setup();
  place(story, shadowId, ["ST-DIARY-04", "ST-ITEM-05"]);
  detach(story, ["ST-ITEM-05", "ST-ITEM-08", "ST-HAKO-01"]);
  story.carried.v1 = ["ST-ITEM-05", "ST-ITEM-08", "ST-HAKO-01"];
  story.p08Binding = {
    recipientPlayerId: "v1",
    maryTileId: "ST-ITEM-05",
    cardLocation: "recipient",
    status: "active",
    faceUp: true,
    maryLinkStatus: "held",
    assignedVisitorTurnId: "turn-1",
    resolvedByActionId: "p08-action",
  };
  const pending = startReplacement(story, shadowId, ["ST-DIARY-04"]);
  assert.ok(pending);
  const view = pendingReplacementView(
    story,
    "v1",
    () => "访客一",
    () => true,
  );
  assert.deepEqual(
    view?.ownTileCandidates.map((tile) => tile.id),
    ["ST-ITEM-08"],
  );
  assert.throws(
    () =>
      choosePendingReplacement({
        story,
        playerId: "v1",
        pendingReplacementId: pending.pendingReplacementId,
        choice: { kind: "own-tile", tileId: "ST-ITEM-05" },
      }),
    ruleError("P08_MARY_LOCKED"),
  );
  assert.throws(
    () =>
      choosePendingReplacement({
        story,
        playerId: "v1",
        pendingReplacementId: pending.pendingReplacementId,
        choice: { kind: "own-tile", tileId: "ST-HAKO-01" },
      }),
    ruleError("REPLACEMENT_TILE_NOT_LEGAL"),
  );
});

test("a Portable just taken by the same Peek cannot immediately refill it", () => {
  const { story, shadowId } = setup();
  place(story, shadowId, ["ST-ITEM-05"]);
  const peek = peekShadow(story, shadowId, "v1");
  resolvePendingPeek(story, "v1", true);
  const pending = createPendingReplacement({
    story,
    pendingReplacementId: "44444444-4444-4444-8444-444444444444",
    playerId: "v1",
    source: "visitor-peek",
    sourceActionId: "action-12345678",
    roomId: "1f-hall",
    stacks: [
      {
        shadowId,
        originalTileIds: peek.tiles.map((tile) => tile.id),
      },
    ],
    removedTileIds: ["ST-ITEM-05"],
    peekResult: story.lastPeek.v1 ?? null,
  });
  assert.ok(pending);
  assert.deepEqual(
    pendingReplacementView(
      story,
      "v1",
      () => "访客一",
      () => true,
    )?.ownTileCandidates,
    [],
  );
  assert.throws(
    () =>
      choosePendingReplacement({
        story,
        playerId: "v1",
        pendingReplacementId: pending.pendingReplacementId,
        choice: { kind: "own-tile", tileId: "ST-ITEM-05" },
      }),
    ruleError("REPLACEMENT_TILE_JUST_REMOVED"),
  );
});

test("death auto-consumes one Empty per Diary without opening replacement", () => {
  const { story, shadowId } = setup();
  place(story, shadowId, [
    "ST-HAKO-01",
    "ST-DIARY-05",
    "ST-DIARY-06",
  ]);
  const result = peekShadow(story, shadowId, "v1");
  assert.equal(result.visitorDied, true);
  assert.equal(story.pendingReplacement, null);
  assert.equal(story.emptyTileIds.length, 22);
  assert.equal(story.slots[shadowId]?.[0], "ST-HAKO-01");
  assert.match(story.slots[shadowId]?.[1] ?? "", /^ST-EMPTY-/);
  assert.match(story.slots[shadowId]?.[2] ?? "", /^ST-EMPTY-/);
});

test("visitor victory removes Diary without Empty or replacement choice", () => {
  const { story, shadowId } = setup();
  place(story, shadowId, ["ST-ITEM-02", "ST-DIARY-07"]);
  story.carried.v1 = ["ST-ITEM-04"];
  const result = peekShadow(story, shadowId, "v1");
  assert.equal(result.visitorsWinRoute, "secret-exit");
  assert.equal(story.pendingReplacement, null);
  assert.equal(story.emptyTileIds.length, 24);
  assert.deepEqual(story.slots[shadowId], ["ST-ITEM-02"]);
});

test("public replacement status omits every private ID and candidate", () => {
  const { story, shadowId } = setup();
  place(story, shadowId, ["ST-DIARY-08"]);
  detach(story, ["ST-ITEM-08"]);
  story.carried.v1 = ["ST-ITEM-08"];
  const pending = startReplacement(story, shadowId, ["ST-DIARY-08"]);
  assert.ok(pending);
  const publicView = pendingReplacementStatusView(
    story,
    () => "访客一",
    () => false,
  );
  const actorView = pendingReplacementView(
    story,
    "v1",
    () => "访客一",
    () => false,
  );
  assert.ok(publicView);
  assert.equal(publicView.waitingPlayerConnected, false);
  assert.equal("ownTileCandidates" in publicView, false);
  assert.equal(JSON.stringify(publicView).includes("ST-ITEM-08"), false);
  assert.equal(JSON.stringify(publicView).includes("ST-DIARY-08"), false);
  assert.equal(actorView?.pendingReplacementId, pending.pendingReplacementId);
  assert.deepEqual(
    actorView?.ownTileCandidates.map((tile) => tile.id),
    ["ST-ITEM-08"],
  );
});
