import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import test from "node:test";

import type {
  PowerCardSnapshot,
  StoryTileSnapshot,
} from "@hako/shared";

import {
  powerInspectContent,
  storyTileInspectContent,
  visitorItemInspectContent,
} from "./cardInspectCopy.ts";
import {
  diaryPowerStateLabel,
  HAKO_SIDEBAR_SECTIONS,
  VISITOR_SIDEBAR_SECTIONS,
  powerSidebarStatus,
} from "./gameSidebarModel.ts";

function power(
  id: string,
  overrides: Partial<PowerCardSnapshot> = {},
): PowerCardSnapshot {
  return {
    id,
    officialNumber: `No.${id.slice(1)}`,
    printedNumber: id.slice(1),
    officialName: `Power ${id}`,
    officialText: `Official text for ${id}.`,
    group: Number(id.slice(1)) > 10 ? "advanced" : "basic",
    verification: "confirmed",
    effectStatus: "implemented",
    unlocked: true,
    requiredUnlockedPowers: 0,
    ...overrides,
  };
}

test("P01-P10 have Chinese hints while P11 and P12 remain pending or conflicting", () => {
  for (let index = 1; index <= 10; index += 1) {
    const content = powerInspectContent(
      power(`P${String(index).padStart(2, "0")}`),
    );
    assert.equal(content.source, "official");
    assert.doesNotMatch(content.titleZh, /待补|冲突/);
    assert.doesNotMatch(content.ruleZh, /待补|冲突/);
  }

  const p11 = powerInspectContent(
    power("P11", {
      verification: "conflict",
      effectStatus: "conflict",
    }),
  );
  assert.equal(p11.source, "conflict");
  assert.match(p11.ruleZh, /冲突/);
  assert.doesNotMatch(p11.titleZh, /不可能|倒置/);

  const p12 = powerInspectContent(
    power("P12", {
      verification: "confirmed",
      effectStatus: "pending",
    }),
  );
  assert.equal(p12.source, "pending");
  assert.match(p12.ruleZh, /待补/);
  assert.doesNotMatch(p12.titleZh, /假尖叫|虚假尖叫/);
});

test("V04-V06 inspection keeps the private house-rule version visible", () => {
  const content = visitorItemInspectContent({
    id: "V04",
    officialNumber: null,
    officialName: null,
    officialText: null,
    group: "basic",
    verification: "pending",
    houseRule: {
      houseRuleName: "Camera",
      houseRuleText: "私人房规相机效果。",
      houseRuleVersion: "0.1",
      houseRuleApproval: "user-confirmed",
      source: "private-house-rule",
    },
  });
  assert.equal(content.source, "private-house-rule");
  assert.match(content.sourceLabel, /私人房规/);
  assert.match(content.sourceLabel, /v0\.1/);
  assert.match(content.warningEn ?? "", /YOU DIE/);
  assert.match(content.warningZh ?? "", /你会死亡/);
});

test("Diary has its P mapping but no invented narrative", () => {
  const diary: StoryTileSnapshot = {
    id: "ST-DIARY-04",
    category: "diary",
    displayName: "Diary Page 4",
    effectText: "揭示后放到对应的 Diary 卡上。",
    portable: false,
  };
  const content = storyTileInspectContent(diary);

  assert.equal(content.source, "pending");
  assert.match(content.titleZh, /第 4 页/);
  assert.match(content.ruleZh, /P04/);
  assert.match(content.ruleZh, /官方叙事文字待补/);
  assert.doesNotMatch(content.ruleZh, /很久|那一天|她曾经|我的日记/);
  assert.match(content.ruleEn, /pending/i);
});

test("Diary-linked Power inspection names the D card and keeps narrative pending", () => {
  const content = powerInspectContent(power("P04"), {
    diaryId: "D04",
    diaryUnlocked: true,
  });

  assert.equal(content.linkedDiary?.id, "D04");
  assert.equal(content.linkedDiary?.unlocked, true);
  assert.equal(content.linkedDiary?.narrativeStatus, "pending");
  assert.match(content.linkedDiary?.narrativeNotice ?? "", /叙事文字待补/);
  assert.doesNotMatch(
    content.linkedDiary?.narrativeNotice ?? "",
    /很久|那一天|她曾经|我的日记/,
  );
});

test("face-down Story inspection never exposes the real tile name or ID", () => {
  const hidden = storyTileInspectContent(
    {
      id: "ST-ITEM-05",
      category: "item",
      displayName: "Doll Mary",
      effectText: null,
      portable: true,
    },
    { faceUp: false },
  );

  assert.equal(hidden.id, "FACE-DOWN");
  assert.doesNotMatch(hidden.titleEn, /Doll Mary/);
  assert.doesNotMatch(hidden.titleZh, /玛丽/);
  assert.match(hidden.ruleZh, /统一背面/);
});

test("sidebar order matches the phase-one information architecture", () => {
  assert.deepEqual(
    [...VISITOR_SIDEBAR_SECTIONS],
    [
      "identity-room",
      "visitor-items",
      "story-tiles",
      "actions",
      "public-visitor-items",
    ],
  );
  assert.deepEqual(
    [...HAKO_SIDEBAR_SECTIONS],
    [
      "true-weakness",
      "set-power-left",
      "set-power-right",
      "power-hand",
      "diary-archive",
      "secret-location",
      "public-visitor-items",
    ],
  );
  assert.equal(powerSidebarStatus(power("P01"), "set-left"), "已设置");
  assert.match(
    powerSidebarStatus(power("P02", { unlocked: false }), "hand"),
    /未解锁/,
  );
  assert.match(
    powerSidebarStatus(
      power("P10", { effectStatus: "implemented" }),
      "hand",
      { usedThisGame: true },
    ),
    /本局已使用/,
  );
  assert.equal(diaryPowerStateLabel("not-acquired"), "尚未获得");
  assert.equal(diaryPowerStateLabel("left-slot"), "左侧 Set Power");
  assert.equal(diaryPowerStateLabel("right-slot"), "右侧 Set Power");
  assert.equal(diaryPowerStateLabel("out-of-play"), "已永久移出");
});

test("public Visitor Items are disclosed in the sidebar and removed from center", () => {
  const app = readFileSync(
    fileURLToPath(new URL("./App.tsx", import.meta.url)),
    "utf8",
  );
  const sidebar = readFileSync(
    fileURLToPath(new URL("./GameSidebar.tsx", import.meta.url)),
    "utf8",
  );

  assert.doesNotMatch(app, /<VisitorItemTablePanel/);
  assert.match(app, /<GameSidebar/);
  assert.match(sidebar, /useState\(true\)/);
  assert.match(sidebar, /aria-expanded=\{expanded\}/);
  assert.match(sidebar, /aria-controls=\{panelId\}/);
});
