import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import test from "node:test";

import type { VisitorItemCardSnapshot } from "@hako/shared";

import { CardInspectWarning } from "./CardInspectWarning.ts";
import { visitorItemInspectContent } from "./cardInspectCopy.ts";
import {
  OFFICIAL_CHINESE_NOTICE,
  PRIVATE_HOUSE_RULE_NOTICE,
  VISITOR_ITEM_INSPECT_IDS,
  VISITOR_ITEM_SAME_ROOM_DEATH_WARNING_EN,
  VISITOR_ITEM_SAME_ROOM_DEATH_WARNING_ZH,
  V13_SAME_ROOM_DIARY_DEATH_WARNING_EN,
  V13_SAME_ROOM_DIARY_DEATH_WARNING_ZH,
  visitorItemInspectCopy,
} from "./visitorItemCopy.ts";

const OFFICIAL_TEXTS: Readonly<Record<string, string>> = {
  V01:
    "You may look at either one of the set Hako Onna powers, or any one power in her hand.",
  V02:
    'Ask, "On which floor are you located?" The Hako Onna answers by pointing with both her index fingers to each floor of Room boards (Basement, 1st, & 2nd). Her fingers remain parallel when pointing to a floor she is not on. Her fingers will move outward when she points to a floor she is on.',
  V03:
    'Can only be used if another Visitor is in the same room. Ask, "Are you in the ____ room?". The Hako Onna replies by shaking her head (no) or nodding (yes).',
  V07:
    'Take out the "Time of Despair" from the Hako Onna\'s deck, and put it on the bottom of the deck.',
  V08:
    "'Check In' Free Action: You may check in with another Visitor who has a Walkie Talkie. Show each other items and share info without speaking aloud.",
  V10:
    'Pick a room. The Hako Onna looks at all tiles in that room. If she finds the Doll Mary, she says "I am Mary!". If she finds a Diary tile, she reveals it, and places it on the corresponding Diary card.',
  V11:
    'Use once only. Place under the room you are in, and place an "Empty" tile facedown anywhere in the room. This "Empty" tile is now "inside the suitcase" and becomes an extra Shadow in that room.',
  V13:
    "To use this item, flip it facedown during your Peek action, before looking at a tile. If you use it, and it's a Diary tile, you may take an unused Visitor item.",
};

const HOUSE_RULE_TEXTS: Readonly<Record<string, string>> = {
  V04:
    "主动作，使用一次。选择任意一个公开房间，仅告知使用者该房间当前 Shadow 中是否至少存在一张 Diary tile；不提供编号、所在 Shadow、数量、叠放顺序或其他板块内容。",
  V05:
    "主动作，使用一次。选择自己当前房间中一个有板块的 Shadow，仅向使用者返回该 Shadow 当前全部真实叠放板块；不触发板块效果，不改变板块、朝向或其他玩家可见信息。发现敌人不会使使用者死亡，但本次主行动立即结束。",
  V06:
    "主动作，使用一次。若当前房间连接上存在 Door Barrier，则移除该 Barrier；没有合法 Barrier 时不可使用。移除 Barrier 不改变 P03 的历史激活限制。",
};

function card(
  id: string,
  overrides: Partial<VisitorItemCardSnapshot> = {},
): VisitorItemCardSnapshot {
  return {
    id,
    officialNumber: null,
    officialName: null,
    officialText: null,
    group: id === "V07" || id === "V08" || id === "V10" ||
        id === "V11" || id === "V13"
      ? "advanced"
      : "basic",
    verification: "pending",
    ...overrides,
  };
}

function officialCard(id: string): VisitorItemCardSnapshot {
  return card(id, {
    officialName: id,
    officialText: OFFICIAL_TEXTS[id] ?? null,
    verification: "confirmed",
  });
}

function houseRuleCard(id: string): VisitorItemCardSnapshot {
  return card(id, {
    houseRule: {
      houseRuleName: id,
      houseRuleText: HOUSE_RULE_TEXTS[id] ?? "",
      houseRuleVersion: "0.1",
      houseRuleApproval: "user-confirmed",
      source: "private-house-rule",
    },
  });
}

test("all implemented Visitor Item cards expose inspection copy", () => {
  for (const id of VISITOR_ITEM_INSPECT_IDS) {
    const snapshot = id === "V04" || id === "V05" || id === "V06"
      ? houseRuleCard(id)
      : officialCard(id);
    const copy = visitorItemInspectCopy(snapshot);

    assert.equal(copy.id, id);
    assert.ok(copy.titleEn);
    assert.ok(copy.titleZh);
    assert.ok(copy.effectEn);
    assert.ok(copy.effectZh);
  }
});

test("unknown and unimplemented cards do not receive guessed effects", () => {
  for (const id of ["V09", "V12", "V99"]) {
    const copy = visitorItemInspectCopy(card(id));

    assert.equal(copy.effectZh, "中文提示待补");
    assert.match(copy.effectEn, /unavailable/i);
    assert.doesNotMatch(copy.effectZh, /相机|手电筒|撬棍|护目镜/);
    assert.equal(copy.warningEn, null);
    assert.equal(copy.warningZh, null);
  }
});

test("official Visitor Items share the same-room death warning", () => {
  for (const id of ["V01", "V02", "V03", "V07", "V08", "V10", "V11"]) {
    const copy = visitorItemInspectCopy(officialCard(id));

    assert.equal(
      copy.warningEn,
      VISITOR_ITEM_SAME_ROOM_DEATH_WARNING_EN,
      `${id} English warning`,
    );
    assert.equal(
      copy.warningZh,
      VISITOR_ITEM_SAME_ROOM_DEATH_WARNING_ZH,
      `${id} Chinese warning`,
    );
  }
});

test("V04-V06 are marked as private house rules with art and source text", () => {
  for (const id of ["V04", "V05", "V06"]) {
    const copy = visitorItemInspectCopy(houseRuleCard(id));

    assert.equal(copy.translationStatus, "private-house-rule");
    assert.equal(copy.effectZh, HOUSE_RULE_TEXTS[id]);
    assert.equal(
      copy.warningEn,
      VISITOR_ITEM_SAME_ROOM_DEATH_WARNING_EN,
    );
    assert.equal(
      copy.warningZh,
      VISITOR_ITEM_SAME_ROOM_DEATH_WARNING_ZH,
    );
    assert.equal(
      PRIVATE_HOUSE_RULE_NOTICE,
      "私人房规 · 用户确认规则",
    );
  }

  assert.match(
    visitorItemInspectCopy(houseRuleCard("V06")).effectEn,
    /Cannot be used without a legal Barrier/,
  );
});

test("V13 uses its Diary-target warning instead of the ordinary warning", () => {
  const copy = visitorItemInspectCopy(officialCard("V13"));

  assert.equal(copy.warningEn, V13_SAME_ROOM_DIARY_DEATH_WARNING_EN);
  assert.equal(copy.warningZh, V13_SAME_ROOM_DIARY_DEATH_WARNING_ZH);
  assert.match(copy.warningEn ?? "", /CHOSEN SHADOW CONTAINS A DIARY/);
  assert.match(copy.warningZh ?? "", /选择查看的暗格包含 Diary/);
  assert.notEqual(
    copy.warningEn,
    VISITOR_ITEM_SAME_ROOM_DEATH_WARNING_EN,
  );
  assert.notEqual(
    copy.warningZh,
    VISITOR_ITEM_SAME_ROOM_DEATH_WARNING_ZH,
  );
});

test("V09 and V12 do not receive guessed warnings", () => {
  for (const id of ["V09", "V12"]) {
    const copy = visitorItemInspectCopy(card(id));

    assert.equal(copy.warningEn, null);
    assert.equal(copy.warningZh, null);
  }
});

test("unified inspection content preserves Visitor Item warnings", () => {
  for (const id of ["V01", "V04", "V13"]) {
    const snapshot =
      id === "V04" ? houseRuleCard(id) : officialCard(id);
    const copy = visitorItemInspectCopy(snapshot);
    const content = visitorItemInspectContent(snapshot);

    assert.equal(content.warningEn, copy.warningEn);
    assert.equal(content.warningZh, copy.warningZh);
  }
});

test("official cards use current official text and an unofficial Chinese notice", () => {
  for (const [id, text] of Object.entries(OFFICIAL_TEXTS)) {
    const copy = visitorItemInspectCopy(officialCard(id));

    assert.equal(copy.effectEn, text);
    assert.equal(
      copy.translationStatus,
      "official-text-with-unofficial-zh",
    );
  }
  assert.equal(OFFICIAL_CHINESE_NOTICE, "中文提示 · 非官方译文");
});

test("shared warning component renders red warning text and no empty bar", () => {
  const warningHtml = renderToStaticMarkup(
    createElement(CardInspectWarning, {
      warning: visitorItemInspectCopy(
        officialCard("V01"),
      ).warningEn,
    }),
  );
  const emptyHtml = renderToStaticMarkup(
    createElement(CardInspectWarning, { warning: null }),
  );

  assert.match(
    warningHtml,
    /class="visitor-item-inspect-warning"/,
  );
  assert.match(warningHtml, /IF THE HAKO ONNA IS IN YOUR ROOM/);
  assert.equal(emptyHtml, "");
});
