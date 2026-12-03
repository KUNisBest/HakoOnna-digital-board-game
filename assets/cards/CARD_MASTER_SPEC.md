# 《箱女》第4版卡牌母版规范

版本：v1.0

日期：2026-11-30

设计依据：WizKids 英文第4版官方规则书及官网画廊

数据基线：[`assets/art-content-manifest.json`](../art-content-manifest.json)
资料同步与冲突记录：[`美术资料同步表.md`](../../美术资料同步表.md)

## 目标

为五类卡牌建立同一套可编辑版式：

1. 基础 Hako Onna Power 卡
2. 进阶 Hako Onna Power 卡
3. Diary 卡
4. Visitor Item 卡
5. Noise 卡

当前系统已建立 5 类统一母版、5 张 provisional 匿名卡背、全部已确认正式卡面、16 张 pending 空位映射和 2 张 conflict review 稿。它仍不代表官方插画或官方实体卡背已经取得。

正式绑定内容前必须先读取 `art-content-manifest.json`：

- 只有 `verification: "confirmed"` 的卡名和正文才可以进入正式样卡。
- `pending` 保持空值或显示明确占位，不得用暂译自动填充。
- `conflict` 只能进入内部审阅稿，不得导出为正式成品。

## 共同规格

- 比例：`2:3` 纵向。
- 设计画布：`720 × 1080`。
- 导出画布：`1440 × 2160` PNG。
- 安全边距：左右 `52`，上下 `56`。
- 所有文字、图形和卡背使用可替换 HTML/CSS/SVG。
- 原版插画以后作为独立图层替换，不把文字烘焙进图片。
- 每张卡显示类别、编号、标题、叙事短句、效果正文和危险提示。

## 色彩

```text
Ink Black      #171514
Charcoal       #25211F
Aged Paper     #D7C9B0
Paper Light    #E8DDC8
Brass          #9A7747
Dried Blood    #8E2027
Blood Dark     #5A171B
```

避免高饱和红、纯白和现代霓虹色。血红只用于编号、印章、分类线和危险提示。

## 字体

- 展示标题：`Georgia` / `Palatino Linotype`，不规则字距和轻微旋转。
- 手写引语：`Segoe Print` / `Bradley Hand`。
- 正文：`Microsoft YaHei` / `Noto Sans CJK SC`。
- 编号：窄体无衬线，数字为主，不用装饰性图标代替编号。

中文只作为设计阶段的阅读辅助；新生成的正式卡面保留官方英文原文。已有六张 Noise 依用户“不重做、像素一致”要求原样保留，其中残留的项目内部中文说明已在 `card-assets.json` 明确标注为非官方内容，待取得官方 Noise 美术后替换。

## 版式原则

### Hako Onna Power

- 暗灰纸面。
- 顶部为手写式标题和惊恐引语。
- 中部以破碎照片作为视觉重心。
- 规则正文放在浅纸区，必须保持高可读性。
- 底部用血红色横条显示能力编号和类别。

### Diary

- 横线纸、铅笔字和旧日记质感。
- 编号与对应 Hako Onna Power 保持一致。
- 视觉重点是“被找到的记录”，不是普通信息卡。
- 不额外添加未出现在官方卡面的剧情。

### Visitor Item

- 上部为浅纸标签和物品名称。
- 中部展示物品照片或清晰剪影，保留足够留白。
- 下部为深色规则块，白字显示效果。
- 底边固定显示危险提示。

### Noise

- 深色卡边和旧纸中心。
- 数字是第一视觉层级，不做插画型收藏卡。
- 卡面数字必须与官方编号 `0–5` 一致。

## 卡牌状态

- 默认正面。
- 选中：旧铜外光和编号强调。
- 禁用：降低对比度，但文字仍可读。
- 背面：仅显示卡组标识，不暴露私有信息。

## 数据绑定

每张卡至少绑定：

```json
{
  "id": "",
  "category": "",
  "number": "",
  "title": "",
  "flavor": "",
  "effect": "",
  "warning": "",
  "art": "",
  "back": ""
}
```

未确认字段在数据中必须为 `null`，界面不得使用推测内容自动补全。

## 五类母版与源目录

- `master/power-master.svg`
- `master/time-master.svg`
- `master/diary-master.svg`
- `master/visitor-item-master.svg`
- `master/noise-master.svg`
- `master/card-back-master.svg`
- `power/`、`time/`、`diary/`、`visitor-items/`、`noise/`、`backs/`

插画、文字、边框、状态与卡背按 SVG 图层和独立源文件拆分。美术哲学见 [`CARD_ART_PHILOSOPHY.md`](./CARD_ART_PHILOSOPHY.md)。

## 当前导出

- 正式与 review 机器映射：`card-assets.json`
- 正式总览：`card-preview.png`
- 内部审阅总览：`card-review-preview.png`
- 正式卡面：`exports/card-<ID>-1440x2160.png`
- 五张 provisional 卡背：`exports/card-BACK-*-1440x2160.png`
- review-only 卡面：`exports/review/card-<ID>-REVIEW-1440x2160.png`
- Noise 规范副本：`noise/card-N01-1440x2160.png` 至 `noise/card-N06-1440x2160.png`
- 旧方向样卡：`exports/card-BACK-1440x2160.png`，仅作历史样卡

当前正式卡面为 26 张：20 张普通已确认卡加 6 张既有 Noise 的规范 RGBA 副本。16 张 pending 和 2 张 conflict 只进入 review。所有普通卡官方插画及全部官方实体卡背仍为 `pending`。

## 私人房规卡面例外

2026-12-03 为 V04 Camera / 相机、V05 Flashlight / 手电筒、V06 Crowbar / 撬棍新增私人房规 v0.1 卡面。

- 卡名与效果正文由 `source/render-cards.mjs` 直接读取 `server/src/game/story.ts` 中的 `houseRule(...)`。
- `officialNumber`、`officialName`、`officialText`、`printedNumber` 与 `warningText` 继续为 `null`；`verification` 继续为 `pending`。
- 私人字段独立保存在 `houseRule`，并额外记录 `houseRuleWarningText`。卡面明确显示“私人房规”“非官方”与 `ONCE ONLY`。
- 标准同房危险提示为 `IF THE HAKO ONNA IS IN YOUR ROOM, YOU DIE. THE ITEM DOES NOT RESOLVE.`。
- 这三张卡的 `frontPath`、正式 PNG 与正式总览表示“私人房规美术完成”，不表示官方卡面确认；`officialProductionReady` 固定为 `false`。
- Review 总览另外保存带 `PENDING` 覆盖的审阅稿，用于持续提醒官方字段仍未补齐。
- 插画为原创矢量构图：相机镜头中的视线与调查房间、手电筒光束中的叠放板块、撬棍与门缝／爪痕。没有复制官方角色或官方插画。

因此 `card-preview.png` 当前显示 29 个美术正面（26 个既有正式美术 + 3 个私人房规美术）和 5 张 provisional 卡背；官方 confirmed 集合仍为 26。

## 重新生成

入口为 `source/render-cards.mjs`。完整生成、仅生成源、仅生成预览和只读校验命令见美术哲学文档及同步表。生成脚本从 `assets/art-content-manifest.json` 读取已确认官方名称与正文，并自动校验分类闭合、引用、尺寸、RGBA、匿名卡背和 review 隔离。
