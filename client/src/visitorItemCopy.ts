import type { VisitorItemCardSnapshot } from "@hako/shared";

export const VISITOR_ITEM_INSPECT_IDS = Object.freeze([
  "V01",
  "V02",
  "V03",
  "V04",
  "V05",
  "V06",
  "V07",
  "V08",
  "V10",
  "V11",
  "V13",
] as const);

export const OFFICIAL_CHINESE_NOTICE =
  "中文提示 · 非官方译文";

export const PRIVATE_HOUSE_RULE_NOTICE =
  "私人房规 · 用户确认规则";

export const VISITOR_ITEM_SAME_ROOM_DEATH_WARNING_EN =
  "IF THE HAKO ONNA IS IN YOUR ROOM, YOU DIE. THE ITEM DOES NOT RESOLVE.";

export const VISITOR_ITEM_SAME_ROOM_DEATH_WARNING_ZH =
  "如果箱女与你同房，你会死亡；物品效果不会结算。";

export const V13_SAME_ROOM_DIARY_DEATH_WARNING_EN =
  "IF THE HAKO ONNA IS IN YOUR ROOM AND THE CHOSEN SHADOW CONTAINS A DIARY, YOU DIE. INFRARED GOGGLES DOES NOT RESOLVE.";

export const V13_SAME_ROOM_DIARY_DEATH_WARNING_ZH =
  "如果箱女与你同房，且你选择查看的暗格包含 Diary，你会死亡；红外护目镜效果不会结算。";

export interface VisitorItemInspectCopy {
  id: string;
  titleEn: string;
  titleZh: string;
  effectEn: string;
  effectZh: string;
  warningEn: string | null;
  warningZh: string | null;
  translationStatus:
    | "official-text-with-unofficial-zh"
    | "private-house-rule";
}

interface StaticVisitorItemCopy {
  titleEn: string;
  titleZh: string;
  effectZh: string;
}

const OFFICIAL_COPY: Readonly<Record<string, StaticVisitorItemCopy>> =
  Object.freeze({
    V01: {
      titleEn: "Smartphone",
      titleZh: "智能手机",
      effectZh:
        "你可以查看箱女已设置的能力牌中的一张，或她手牌中的任意一张能力牌。",
    },
    V02: {
      titleEn: "Dowsing Rod",
      titleZh: "占卜棒",
      effectZh:
        "询问“你位于哪一层？”箱女会用双手食指指向楼层板作答。",
    },
    V03: {
      titleEn: "Ouija Board",
      titleZh: "通灵板",
      effectZh:
        "仅当另一名访客与你同房时可以使用。询问“你在指定房间吗？”箱女以点头或摇头回答。",
    },
    V07: {
      titleEn: "Letter from the Black Dream",
      titleZh: "黑梦来信",
      effectZh:
        "将箱女牌堆中的“绝望时刻”取出，并放到牌堆底部。",
    },
    V08: {
      titleEn: "Walkie Talkie",
      titleZh: "对讲机",
      effectZh:
        "免费行动：与另一名持有 Walkie Talkie 的访客 Check In，互相查看物品并在不发声的情况下分享信息。",
    },
    V10: {
      titleEn: "Ventriloquist Doll",
      titleZh: "腹语人偶",
      effectZh:
        "选择一个房间。箱女查看该房间的全部板块；发现 Doll Mary 时说出“I am Mary!”，发现 Diary 时揭示该板块。",
    },
    V11: {
      titleEn: "Suitcase",
      titleZh: "手提箱",
      effectZh:
        "仅使用一次。放到你所在房间下方，并在该房间任意位置面朝下放一张 Empty，使其成为额外 Shadow。",
    },
    V13: {
      titleEn: "Infrared Goggles",
      titleZh: "红外护目镜",
      effectZh:
        "在你的 Peek 行动中、查看板块前将这张卡翻为背面。若目标包含 Diary，你可以取得一张未使用的 Visitor Item。",
    },
  });

interface PrivateHouseRuleCopy {
  titleEn: string;
  titleZh: string;
  effectEn: string;
}

const PRIVATE_HOUSE_RULE_COPY: Readonly<
  Record<string, PrivateHouseRuleCopy>
> = Object.freeze({
  V04: {
    titleEn: "Camera",
    titleZh: "相机",
    effectEn:
      "Choose any public room. You learn only whether that room currently contains at least one Diary tile in a Shadow. You do not learn its number, Shadow, count, stack order, or any other tile type.",
  },
  V05: {
    titleEn: "Flashlight",
    titleZh: "手电筒",
    effectEn:
      "Choose one occupied Shadow in your current room. You privately inspect every tile stacked there. Do not trigger, take, move, or change any tile. Finding an enemy does not kill you, but ends this item action immediately.",
  },
  V06: {
    titleEn: "Crowbar",
    titleZh: "撬棍",
    effectEn:
      "If a Door Barrier is attached to a connection from your current room, remove it. Cannot be used without a legal Barrier. Removing it does not alter P03's activation history.",
  },
});

interface VisitorItemWarning {
  warningEn: string;
  warningZh: string;
}

const SAME_ROOM_DEATH_WARNING: VisitorItemWarning = Object.freeze({
  warningEn: VISITOR_ITEM_SAME_ROOM_DEATH_WARNING_EN,
  warningZh: VISITOR_ITEM_SAME_ROOM_DEATH_WARNING_ZH,
});

const V13_SAME_ROOM_DIARY_DEATH_WARNING: VisitorItemWarning =
  Object.freeze({
    warningEn: V13_SAME_ROOM_DIARY_DEATH_WARNING_EN,
    warningZh: V13_SAME_ROOM_DIARY_DEATH_WARNING_ZH,
  });

const VISITOR_ITEM_WARNING_BY_ID: Readonly<
  Record<string, VisitorItemWarning>
> = Object.freeze({
  V01: SAME_ROOM_DEATH_WARNING,
  V02: SAME_ROOM_DEATH_WARNING,
  V03: SAME_ROOM_DEATH_WARNING,
  V04: SAME_ROOM_DEATH_WARNING,
  V05: SAME_ROOM_DEATH_WARNING,
  V06: SAME_ROOM_DEATH_WARNING,
  V07: SAME_ROOM_DEATH_WARNING,
  V08: SAME_ROOM_DEATH_WARNING,
  V10: SAME_ROOM_DEATH_WARNING,
  V11: SAME_ROOM_DEATH_WARNING,
  V13: V13_SAME_ROOM_DIARY_DEATH_WARNING,
});

export function visitorItemInspectCopy(
  card: VisitorItemCardSnapshot,
): VisitorItemInspectCopy {
  const houseRule = PRIVATE_HOUSE_RULE_COPY[card.id];
  const warning = VISITOR_ITEM_WARNING_BY_ID[card.id] ?? null;
  if (houseRule) {
    return {
      id: card.id,
      titleEn: houseRule.titleEn,
      titleZh: houseRule.titleZh,
      effectEn: houseRule.effectEn,
      effectZh:
        card.houseRule?.houseRuleText ?? "中文提示待补",
      warningEn: warning?.warningEn ?? null,
      warningZh: warning?.warningZh ?? null,
      translationStatus: "private-house-rule",
    };
  }

  const official = OFFICIAL_COPY[card.id];
  const effectEn =
    card.officialText?.trim() || "English card text unavailable.";

  return {
    id: card.id,
    titleEn:
      card.officialName?.trim() ||
      official?.titleEn ||
      `Visitor Item ${card.id}`,
    titleZh:
      official?.titleZh ||
      "中文卡名待补",
    effectEn,
    effectZh:
      official?.effectZh ||
      "中文提示待补",
    warningEn: warning?.warningEn ?? null,
    warningZh: warning?.warningZh ?? null,
    translationStatus: "official-text-with-unofficial-zh",
  };
}
