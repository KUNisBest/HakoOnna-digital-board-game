# 《箱女》第4版卡牌母版规范

版本：v0.1  
日期：2026-11-25  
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

当前母版只验证结构和视觉方向，不代表 38 张普通卡已经完成。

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

中文只作为设计阶段的阅读辅助；正式卡面保留官方英文原文。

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

## 当前样卡范围

样卡页 `card-master-preview.html` 使用：

- `I Will Reach You`：官方画廊中可辨认的名称和规则句。
- `Smartphone`：官方画廊中可辨认的完整卡面和规则句。
- `Dowsing Rod`：官方规则书第3页中的完整卡面和规则句。
- `Noise 3`：验证数字卡层级。
- Hako Onna 卡背：验证卡组背面方向。

其余普通卡的内容仍需逐张补齐。

## 当前导出

- 总览：`card-master-preview.png`
- 杂音牌六张总览：`card-noise-set-preview.png`
- 单卡目录：`exports/`
- 单卡尺寸：1440 × 2160
- `card-P02-1440x2160.png`：Hako Onna Power 母版
- `card-V01-1440x2160.png`：Visitor Item 母版
- `card-V02-1440x2160.png`：长规则文本压力测试
- `card-N01-1440x2160.png` 至 `card-N06-1440x2160.png`：Noise 0–5 六张电子牌面
- `card-BACK-1440x2160.png`：卡背方向

当前卡背、普通卡插画和部分日记/物品文字仍为 `pending`。样卡中的卡背只用于验证构图方向，不得标注为官方复刻。
