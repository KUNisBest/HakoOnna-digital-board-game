import type {
  PowerCardSnapshot,
  StoryTileSnapshot,
  VisitorItemCardSnapshot,
} from "@hako/shared";

import { storyTileAssetRecord } from "./storyTileAssetCatalog.ts";
import {
  OFFICIAL_CHINESE_NOTICE,
  PRIVATE_HOUSE_RULE_NOTICE,
  visitorItemInspectCopy,
  type VisitorItemInspectCopy,
} from "./visitorItemCopy.ts";

export type CardInspectKind = "power" | "story" | "visitor-item";

export type CardInspectSource =
  | "official"
  | "private-house-rule"
  | "pending"
  | "conflict";

export interface CardInspectContent {
  kind: CardInspectKind;
  categoryLabel: string;
  id: string;
  number: string;
  titleEn: string;
  titleZh: string;
  ruleEn: string;
  ruleZh: string;
  warningEn: string | null;
  warningZh: string | null;
  source: CardInspectSource;
  sourceLabel: string;
  translationNotice: string;
  linkedDiary?: {
    id: string;
    unlocked: boolean;
    narrativeStatus: "pending";
    narrativeNotice: string;
  };
}

export interface CardInspectAction {
  label: string;
  canUse: boolean;
  reason: string;
  onSelect: () => void;
}

interface PowerChineseCopy {
  titleZh: string;
  effectZh: string;
}

const POWER_CHINESE_COPY: Readonly<Record<string, PowerChineseCopy>> =
  Object.freeze({
    P01: {
      titleZh: "靠近你",
      effectZh:
        "本次移动中，你可以移动到同一楼层的任意房间。",
    },
    P02: {
      titleZh: "我会找到你",
      effectZh:
        "本次移动中，你可以移动两次。至少需要已经解锁 3 张 Power。",
    },
    P03: {
      titleZh: "上锁的门",
      effectZh:
        "不能连续两个箱女回合使用。将 Door Barrier 放在任一扇门上，访客不能通过；你的下个回合开始时移除它。",
    },
    P04: {
      titleZh: "移动之物",
      effectZh:
        "不能作为初始 Power。查看一个房间内全部板块，可将它们移动到同一房间的其他 Shadow，也可把正面板块翻回背面。",
    },
    P05: {
      titleZh: "我在你身后",
      effectZh:
        "发出声音时自动中断触发：与你同房的访客死亡。若已解锁至少 8 张 Power，与 Hakobito 同房的访客也死亡；死亡结算前向访客揭示相应敌人板块，随后翻回背面。",
    },
    P06: {
      titleZh: "打开它",
      effectZh:
        "作为中断使用。被中断的访客必须改为查看其所在房间的一个 Shadow；正面板块也可以被查看。",
    },
    P07: {
      titleZh: "我要她",
      effectZh:
        "作为中断使用。从被中断访客处抢走一张 Visitor Item 或一张随机板块，之后可查看它，并将其放到你的板上；若板上已有物品，将原物品交给被中断访客。",
    },
    P08: {
      titleZh: "我亲爱的玛丽",
      effectZh:
        "作为中断使用。把此牌面朝上交给持有 Mary 的访客。该访客每回合必须成功避开两次声音，且不能丢弃或交出 Mary；若无人持有 Mary，则不发生效果。",
    },
    P09: {
      titleZh: "虚假答案",
      effectZh:
        "被动：回答 Dowsing Rod 或 Ouija Board 造成的问题时可以撒谎，且回答时不需要公开此 Power 已设置。",
    },
    P10: {
      titleZh: "电话响起",
      effectZh:
        "每局只能使用一次，作为中断使用。所有访客在其回合只能向 Living Room 移动，直到有人到达；其他中断仍可使用。",
    },
  });

const STORY_CHINESE_ITEM_COPY: Readonly<Record<string, string>> =
  Object.freeze({
    "ST-ITEM-01": "尸骨。与 Doll Mary 一起构成访客的 Give Rest 胜利路线。",
    "ST-ITEM-02": "秘密出口。与 Key Ring 一起构成访客的 Escape 胜利路线。",
    "ST-ITEM-03": "保险箱。查看后可以尝试输入三个 Combination 数字。",
    "ST-ITEM-04": "钥匙环。与 Secret Exit 一起构成 Escape 胜利路线。",
    "ST-ITEM-05": "玛丽人偶。与 Bones 一起构成 Give Rest 胜利路线。",
    "ST-ITEM-06": "灭火器。可以在有人发出声音时响应，取消箱女回合并重置杂音。",
    "ST-ITEM-07":
      "神奇护符。可拾取并使用；将它放到箱女的任一非空 Set Power 槽后，此物品与该 Power 永久移出游戏，Power 已经产生的效果保留。使用本身不可被箱女中断。",
    "ST-ITEM-08": "木桩。危险故事物品，用于攻击当前房间的 Shadow；不可直接当作 Visitor Item 使用。",
    "ST-ITEM-09": "锈铁链。危险故事物品，用于攻击当前房间的 Shadow；不可直接当作 Visitor Item 使用。",
    "ST-ITEM-10": "汽油。危险故事物品，用于攻击当前房间的 Shadow；不可直接当作 Visitor Item 使用。",
    "ST-WEAKNESS-01": "木桩。箱女的一类真正弱点；不会直接显示当前牌是否正是弱点。",
    "ST-WEAKNESS-02": "锈铁链。箱女的一类真正弱点；不会直接显示当前牌是否正是弱点。",
    "ST-WEAKNESS-03": "汽油。箱女的一类真正弱点；不会直接显示当前牌是否正是弱点。",
    "ST-HAKO-01": "箱女。查看此板块的访客死亡，随后板块翻回背面。",
  });

export function powerInspectContent(
  card: PowerCardSnapshot,
  options: {
    diaryId?: string;
    diaryUnlocked?: boolean;
  } = {},
): CardInspectContent {
  const chinese = POWER_CHINESE_COPY[card.id];
  const source =
    card.verification === "conflict" || card.effectStatus === "conflict"
      ? "conflict"
      : card.verification === "pending" || card.effectStatus === "pending"
        ? "pending"
        : "official";

  return {
    kind: "power",
    categoryLabel:
      card.group === "basic" ? "基础 Hako Onna Power" : "进阶 Hako Onna Power",
    id: card.id,
    number: `${card.officialNumber} · PRINT ${card.printedNumber}`,
    titleEn: card.officialName,
    titleZh: source === "official" && chinese ? chinese.titleZh : "中文提示待补",
    ruleEn: card.officialText || "Official card text unavailable.",
    ruleZh:
      source === "official" && chinese
        ? chinese.effectZh
        : source === "conflict"
          ? "官方文本存在冲突，暂不提供中文规则提示或效果解释。"
          : "官方资料待补，暂不提供中文规则提示或效果解释。",
    warningEn: null,
    warningZh: null,
    source,
    sourceLabel: sourceLabel(source),
    translationNotice:
      source === "official"
        ? OFFICIAL_CHINESE_NOTICE
        : "中文状态说明 · 非官方译文",
    ...(options.diaryId
      ? {
          linkedDiary: {
            id: options.diaryId,
            unlocked: options.diaryUnlocked ?? false,
            narrativeStatus: "pending" as const,
            narrativeNotice:
              "官方 Diary 叙事文字待补；不得根据编号补写日记内容。",
          },
        }
      : {}),
  };
}

export function visitorItemInspectContent(
  card: VisitorItemCardSnapshot,
): CardInspectContent {
  const copy = visitorItemInspectCopy(card);
  const source: CardInspectSource =
    copy.translationStatus === "private-house-rule"
      ? "private-house-rule"
      : card.verification === "conflict"
        ? "conflict"
        : card.verification === "pending"
          ? "pending"
          : "official";

  return visitorCopyToContent(card, copy, source);
}

export function storyTileInspectContent(
  tile: StoryTileSnapshot,
  options: { faceUp?: boolean } = {},
): CardInspectContent {
  const faceUp = options.faceUp ?? true;
  const record = storyTileAssetRecord(tile.id);
  if (!faceUp) {
    return {
      kind: "story",
      categoryLabel: "面朝下的故事板块",
      id: "FACE-DOWN",
      number: "隐藏",
      titleEn: "Face-down Story Tile",
      titleZh: "面朝下的故事板块",
      ruleEn:
        "Only the common tile back may be shown while this tile is face down.",
      ruleZh: "板块面朝下时只能显示统一背面，不能通过检视泄露真实内容。",
      warningEn: null,
      warningZh: null,
      source: "pending",
      sourceLabel: "隐藏内容",
      translationNotice: "状态说明 · 非官方译文",
    };
  }

  const titleEn = tile.displayName;
  const titleZh = storyTileChineseName(tile);
  const ruleEn = storyTileEnglishRule(tile);
  const ruleZh = storyTileChineseRule(tile);
  return {
    kind: "story",
    categoryLabel: storyTileCategoryLabel(tile.category),
    id: tile.id,
    number:
      record?.officialNumber === null || record?.officialNumber === undefined
        ? "无公开编号"
        : String(record.officialNumber),
    titleEn,
    titleZh,
    ruleEn,
    ruleZh,
    warningEn:
      tile.category === "hako-onna" || tile.category === "hakobito"
        ? "THE VISITOR WHO REVEALS THIS TILE DIES."
        : null,
    warningZh:
      tile.category === "hako-onna" || tile.category === "hakobito"
        ? "揭示此板块的访客会死亡。"
        : null,
    source: "pending",
    sourceLabel: "官方资料待补",
    translationNotice: "中文提示 · 非官方译文",
  };
}

export function storyTileBackInspectContent(): CardInspectContent {
  return {
    kind: "story",
    categoryLabel: "故事板块",
    id: "STORY-BACK",
    number: "统一背面",
    titleEn: "Story Tile Back",
    titleZh: "故事板块背面",
    ruleEn: "The reverse side is identical for every face-down Story tile.",
    ruleZh: "所有面朝下的故事板块共用同一背面，不显示类别、编号或名称。",
    warningEn: null,
    warningZh: null,
    source: "pending",
    sourceLabel: "隐藏内容",
    translationNotice: "状态说明 · 非官方译文",
  };
}

function visitorCopyToContent(
  card: VisitorItemCardSnapshot,
  copy: VisitorItemInspectCopy,
  source: CardInspectSource,
): CardInspectContent {
  return {
    kind: "visitor-item",
    categoryLabel:
      card.group === "basic" ? "基础 Visitor Item" : "进阶 Visitor Item",
    id: card.id,
    number: card.officialNumber ?? card.id,
    titleEn: copy.titleEn,
    titleZh: copy.titleZh,
    ruleEn: copy.effectEn,
    ruleZh: copy.effectZh,
    warningEn: copy.warningEn,
    warningZh: copy.warningZh,
    source,
    sourceLabel:
      source === "private-house-rule" && card.houseRule
        ? `${PRIVATE_HOUSE_RULE_NOTICE} · v${card.houseRule.houseRuleVersion}`
        : sourceLabel(source),
    translationNotice:
      source === "private-house-rule"
        ? PRIVATE_HOUSE_RULE_NOTICE
        : source === "pending" || source === "conflict"
          ? "中文状态说明 · 非官方译文"
          : OFFICIAL_CHINESE_NOTICE,
  };
}

function storyTileChineseName(tile: StoryTileSnapshot): string {
  const record = storyTileAssetRecord(tile.id);
  if (tile.category === "diary") {
    return `日记第 ${record?.officialNumber ?? tile.id.slice(-2)} 页`;
  }
  if (tile.category === "combination") {
    return `组合数字 ${record?.officialNumber ?? tile.id.slice(-2)}`;
  }
  if (tile.category === "empty") {
    return "空";
  }
  if (tile.category === "hakobito") {
    return `箱人颜色槽 ${tile.id.slice(-2)}`;
  }
  if (tile.category === "hako-onna") {
    return "箱女";
  }
  return STORY_CHINESE_ITEM_COPY[tile.id]?.split("。")[0] ?? "中文名称待补";
}

function storyTileChineseRule(tile: StoryTileSnapshot): string {
  if (tile.category === "diary") {
    const record = storyTileAssetRecord(tile.id);
    const powerId = `P${String(record?.officialNumber ?? tile.id.slice(-2)).padStart(2, "0")}`;
    return `对应 ${powerId}。官方叙事文字待补；不得根据编号猜写日记正文。`;
  }
  if (tile.category === "combination") {
    return "可以面朝下拿走并放在自己面前，或留在原处。用于尝试打开 Safe。";
  }
  if (tile.category === "empty") {
    return "空板块。面朝下时只显示统一背面。";
  }
  if (tile.category === "hakobito") {
    return "查看此板块的访客死亡，随后板块翻回背面。四色与访客的准确对应仍待确认。";
  }
  if (tile.category === "hako-onna") {
    return "查看此板块的访客死亡，随后板块翻回背面。";
  }
  return (
    STORY_CHINESE_ITEM_COPY[tile.id] ??
    tile.effectText ??
    "官方作用文字待补。"
  );
}

function storyTileEnglishRule(tile: StoryTileSnapshot): string {
  if (tile.id === "ST-ITEM-07") {
    return "May be picked up. May be used by placing it on one of Hako Onna's set powers. This item and that power are put out of play. Any effect of that power remains.";
  }
  if (tile.category === "diary") {
    return "Official Diary narrative text pending.";
  }
  return "Official Story tile text is pending verification.";
}

function storyTileCategoryLabel(category: StoryTileSnapshot["category"]) {
  switch (category) {
    case "empty":
      return "Empty";
    case "diary":
      return "Diary";
    case "combination":
      return "Combination";
    case "hakobito":
      return "Hakobito";
    case "item":
      return "Story Item";
    case "weakness":
      return "Weakness";
    case "hako-onna":
      return "Hako Onna";
  }
}

function sourceLabel(source: CardInspectSource): string {
  switch (source) {
    case "official":
      return "官方文本";
    case "private-house-rule":
      return PRIVATE_HOUSE_RULE_NOTICE;
    case "pending":
      return "官方资料待补";
    case "conflict":
      return "官方资料冲突";
  }
}
