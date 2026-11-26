# 《箱女》第4版长方形板块母版规范

版本：v1.0  
日期：2026-11-26  
基准：WizKids 英文第4版（2019）  
用途：仅供本人和朋友私人联机游玩，不公开传播、不商业使用

机器可读清单：[`board-assets.json`](./board-assets.json)  
视觉哲学：[`BOARD_ART_PHILOSOPHY.md`](./BOARD_ART_PHILOSOPHY.md)  
总览预览：[`board-preview.png`](./board-preview.png)

## 1. 状态边界

本目录包含 7 块长方形板块的可编辑 SVG、正式 PNG、矩形导出 PNG、槽位清单和总览预览。正式 PNG 指当前电子版可直接使用的美术母版，不表示已经复刻官方平面印刷文件。

以下信息仍为 `pending`：

- 官方实体尺寸、厚度、出血、安全边距和印刷圆角。
- Hako Onna Summary 与 Visitor Summary 的完整逐字提示文案。
- 四名访客的官方精确颜色值，以及她们与 Visitor Summary 的准确对应。
- 官方平面插画、图标和纸材工艺。

已确认的是 7 块板件的名称、方向、主要槽位与规则标签；这些确认状态不自动提升整张图片为官方复刻。

## 2. 共同数字规格

| 项目 | 竖版 B01 | 横版 B02–B07 |
|---|---:|---:|
| 设计画布 | 1200 × 1800 | 1600 × 1000 |
| 导出画布 | 1800 × 2700 | 2400 × 1500 |
| 纵横比 | 2:3 | 8:5 |
| 设计安全边距 | 64 px | 64 px |
| 圆角半径 | 42 px | 42 px |
| 透明外缘 | 24 px | 24 px |

以上尺寸均为项目内部电子版规格。正式 PNG 保留透明圆角外缘；`*-rect.png` 为无网格排版、无透明外缘、无圆角的矩形审阅版本。

## 3. 共同视觉语言

视觉方向为 `Evidence Table`：

- 旧纸、烟熏木、氧化黄铜、陈旧墨迹和克制干血。
- 炭黑多层边框、黄铜登记线、四角校准标记和精准哑光阴影。
- 槽位使用同一套虚线和角标语言；叠放槽额外显示两层错位轮廓。
- 标题使用衬线字体，规则与槽位标签使用窄体无衬线字体。
- 正式图片不显示内部稳定 ID、`PENDING`、`ST-*` 或开发状态。

颜色基线：

```text
Ink Black      #171514
Charcoal       #25211F
Aged Paper     #D7C9B0
Paper Light    #E8DDC8
Brass          #9A7747
Dried Blood    #8E2027
Blood Dark     #5A171B
```

Visitor Summary 的白、黄、绿、蓝是内部区分色，只改变克制的主色签、边框和强调色，不改变共同版式。

## 4. 七块板块

### B01 Hako Onna board

- 方向：竖版。
- `WEAKNESS`：左上单槽。
- `STOLEN ITEMS`：右上单槽。
- `LOCATION`：下方中央叠放槽。
- 板体左右外侧各有一个 `SET POWER` 展示位；它们不印刷在 Hako Onna board 板面上。
- 中心纹章只为视觉定位，不是官方插画复刻。

### B02 Hako Onna Summary

- 方向：横版。
- 左栏：`IMPORTANT ITEMS`。
- 右栏：`HAKO ONNA TURN`。
- 回合步骤固定为 `Scream`、`Set/Take back a Power`、`Activate a Power`、`Move`。
- 尚未确认的完整说明以空白规则线保留，不填写推测文案。

### B03 Safe board

- 方向：横版。
- 顶部标题：`SAFE`。
- 中央：三个等宽 `COMBINATION` 槽。
- 下方：`KEY RING` 槽。
- 中央机械盘和钥匙图形均为原创占位语言。

### B04–B07 Visitor Summary

- B04：白色内部变体。
- B05：黄色内部变体。
- B06：绿色内部变体。
- B07：蓝色内部变体。
- 四块共用完全相同的画布、边距和槽位几何。
- 左侧保留 `NOISE` 与 `VISITOR ACTIONS`，右侧仅显示 `A`、`B`、`C` 三个胜利条件位。
- 不显示尚未逐字核实的具体胜利条件文案。

## 5. 槽位坐标

完整机器可读坐标、百分比、用途和验证状态以 [`board-assets.json`](./board-assets.json) 为准。设计空间坐标如下。

| 板件 | 槽位 | x | y | 宽 | 高 |
|---|---|---:|---:|---:|---:|
| B01 | `slot-weakness` | 295 | 258 | 260 | 260 |
| B01 | `slot-stolen-items` | 645 | 258 | 260 | 260 |
| B01 | `slot-location` | 470 | 1195 | 260 | 260 |
| B01 | `slot-set-power-left` | 62 | 802 | 126 | 196 |
| B01 | `slot-set-power-right` | 1012 | 802 | 126 | 196 |
| B02 | `slot-important-items` | 70 | 150 | 690 | 780 |
| B02 | `slot-hako-turn` | 784 | 150 | 746 | 780 |
| B03 | `slot-combination-1` | 438 | 330 | 214 | 214 |
| B03 | `slot-combination-2` | 693 | 330 | 214 | 214 |
| B03 | `slot-combination-3` | 948 | 330 | 214 | 214 |
| B03 | `slot-key-ring` | 642 | 626 | 316 | 204 |
| B04–B07 | `slot-visitor-noises` | 102 | 200 | 640 | 242 |
| B04–B07 | `slot-visitor-actions` | 102 | 496 | 640 | 371 |
| B04–B07 | `slot-victory-conditions` | 840 | 265 | 648 | 586 |

## 6. 文件结构

```text
assets/boards/
  BOARD_ART_PHILOSOPHY.md
  BOARD_MASTER_SPEC.md
  board-assets.json
  board-preview.png
  boards/
    B01-hako-onna-board.svg
    B02-hako-onna-summary.svg
    B03-safe-board.svg
    B04-visitor-summary-white.svg
    B05-visitor-summary-yellow.svg
    B06-visitor-summary-green.svg
    B07-visitor-summary-blue.svg
  exports/
    B*-front.png
    B*-front-rect.png
  master/
    board-master.svg
    board-master-portrait.svg
    board-texture.svg
  source/
    render-boards.mjs
    board-gallery.html
    rect/
      B*-front-rect.svg
```

`boards/` 是圆角、透明外缘的正式电子版源文件；`source/rect/` 是矩形审阅源文件。二者均由同一生成脚本产生，避免版式漂移。

## 7. 生成与校验

当前环境使用本机 Chromium/Edge 无头模式导出 PNG。完整重建命令：

```powershell
& 'C:\Program Files\WindowsApps\OpenAI.CodexPrimaryRuntime.v26-1112-737-0_26.1112.737.0_x64__3k8sg7r9htsxt\dependencies\node\bin\node.exe' 'assets\boards\source\render-boards.mjs'
```

如运行器路径变化，可使用满足项目 `>=24` 要求的 Node：

```powershell
node assets/boards/source/render-boards.mjs
```

脚本在写出源文件或 PNG 前校验：

- 板件数量必须恰好为 7。
- 稳定 ID 必须恰好为 `B01`–`B07` 且顺序稳定。
- B04–B07 的槽位几何必须完全一致。
- 所有槽位必须位于设计画布内。
- 每个槽位必须使用允许的验证状态。
- 清单引用的 SVG、圆角 PNG 和矩形 PNG 必须存在。
- 正式圆角 SVG 与矩形 SVG 不得包含内部 ID、`ST-*` 或 `PENDING` 文字。

正式 PNG 由上述已校验源文件导出。PNG 的尺寸和 RGBA 属性以 `board-assets.json` 的导出画布为基准。

## 8. 更新规则

- 取得官方尺寸或平面资料前，不把 `verification` 改为 `confirmed`。
- 完整 Visitor Summary 文案确认前，保留 A/B/C 空条件位，不写推测规则。
- 精确访客颜色确认前，白、黄、绿、蓝只表示内部变体，不称为官方色值。
- 新增槽位时同时更新 `render-boards.mjs`、`board-assets.json`、本规范、总览预览和美术资料同步表。
- 正式图改动后检查全部 7 张 PNG、7 个圆角 SVG、7 个矩形 SVG 和 7 个矩形 PNG。
