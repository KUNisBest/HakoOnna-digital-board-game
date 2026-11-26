# 《箱女》第4版故事板块母版规范

版本：v0.1
日期：2026-11-26
基准：WizKids 英文第4版（2019）
用途：仅供私人联机游玩的电子版故事板块美术母版

## 1. 本轮资料结论

已完整核对本地规则书全部 24 页，以及 `assets/reference/official-wizkids-4e/` 下全部 16 张官方参考图。

| 项目 | 结论 | 状态 |
|---|---|---|
| 板块形状 | 实体板为近似正方形 | 已确认 |
| 实体尺寸 | 官方规则书和现有参考图未给出可测量尺寸 | pending |
| 纵横比 | 电子母版采用 `1:1` | 项目内部规格 |
| 官方出血 | 无平面印刷文件，不能确认 | pending |
| 官方安全边距 | 无平面印刷文件，不能确认 | pending |
| 官方圆角 | 照片可见圆角，但无法测量 | pending |
| 背面 | 多张官方照片显示故事板块共用眼形背面方向 | 共版方向确认，平面母版 pending |
| Diary 1–10 | 大编号、旧纸/纸片方向可见 | 布局方向确认，精确正面 pending |
| Combination 1–6 | 大编号为主要视觉 | 布局方向确认，精确正面 pending |
| Hakobito 四色 | 官方组件存在四名访客颜色 | 精确色值和 ID 对应 pending |
| Item 10 种 | 名称已确认 | 官方图标和正面裁切 pending |
| Weakness 3 种 | 名称与红十字叠图标方向已确认 | 精确图标和正面 pending |
| Hako Onna | 存在最高危险等级身份板 | 官方平面美术 pending |

因此，本轮所有 58 个故事板块记录均为 `pending`。当前图片是可编辑原型，不是官方卡面复刻。

## 2. 电子版数字规格

以下尺寸是项目内部统一规格，不是官方实体尺寸：

- 设计画布：`720 × 720`
- 导出画布：`1440 × 1440`
- 比例：`1:1`
- 安全边距：四周 `56px`（以 720 设计画布计）
- 圆角半径：`42px`（以 720 设计画布计）
- 透明外缘：`24px`，用于阴影、选中描边和防止相邻板块视觉粘连
- PNG：RGBA、透明圆角外缘
- 所有正面与背面尺寸必须完全一致

真实实体尺寸、印刷出血和工艺圆角在取得平面印刷资料前不得标记为 confirmed。

## 3. 视觉语言

设计哲学见 [`DESIGN_PHILOSOPHY.md`](./DESIGN_PHILOSOPHY.md)。

共同视觉层：

1. `frame`：炭黑外框、黄铜双线、四角登记标记。
2. `material`：旧纸、烟熏木板、划痕与纤维。
3. `evidence`：类别主图、数字、物品示意图形。
4. `typography`：类别、名称与编号。
5. `status`：`PENDING / DANGER / MASTER` 状态章与底边提示。

配色继续沿用卡牌母版：

- Ink Black `#171514`
- Charcoal `#25211F`
- Aged Paper `#D7C9B0`
- Paper Light `#E8DDC8`
- Brass `#9A7747`
- Dried Blood `#8E2027`
- Blood Dark `#5A171B`

## 4. 类别设计

### Empty

- 唯一一张正面，由 24 个 `ST-EMPTY-*` ID 共用。
- 使用暗木、黄铜框和低饱和红色叉记。
- 中心 `EMPTY` 作为 100px 缩略状态的主识别信号。
- 官方 Empty 精确图样仍为 pending。

### Diary

- 10 张，编号 1–10。
- 旧纸、横线、折角和铅笔/手写数字层次。
- 编号是主要识别信号。
- 不添加未确认的日记剧情文字。

### Combination

- 6 张，编号 1–6。
- 石墨绿底、黄铜刻度环、超大浅色数字。
- 编号是主要识别信号。
- 不使用未经确认的 Safe 密码提示文字。

### Hakobito

- 4 张，分别占用白、黄、绿、蓝四个内部颜色槽。
- 使用无面部身份信息的抽象幽影图形，避免复制或伪造官方人物肖像。
- `COLOR SLOT 01–04` 不是官方编号。
- 精确访客颜色与 Hakobito ID 的对应关系保持 pending。

### Item

- 10 张，名称使用规则书确认的英文名称。
- 使用原创线稿示意图形，不冒充官方插画。
- 黄铜圆盘和浅纸名称条保持统一。
- 所有图标均明确标为 provisional。

### Weakness

- 3 张：Wooden Stake、Rusty Chain、Gasoline。
- 沿用官方确认的“红十字/红叉叠加物品图标”方向。
- 与普通 Item 通过干血色、红叉和缺陷状态明显区分。

### Hako Onna

- 唯一一张。
- 使用最高危险等级：近黑背景、干血红框、中心异形面具和高对比浅色眼部。
- 是原创占位构图，不是官方肖像复刻。
- 正面身份与规则危险已确认；精确官方美术仍为 pending。

## 5. 背面规范

- 58 个 ID 全部映射到唯一一张 `story-tile-back.png`。
- 背面采用统一的匿名眼形纹章方向，与官方照片中可见的故事板块背面一致。
- 当前平面纹样为原创 provisional 重绘，精确官方背图 pending。
- 背面不包含：类别、编号、名称、`ST-*`、物品图标或可推断正面的状态符号。
- 唯一的文字是低对比度状态标记 `BACK MASTER · ART PENDING`，不属于游戏身份信息。

## 6. UI 状态

| 状态 | 表现 |
|---|---|
| 面朝下 | 使用统一背面，不暴露任何身份 |
| 面朝上 | 使用对应 ID 的正面图 |
| 选中 | 黄铜细外框和克制的外发光，不改动原图 |
| 已拿走 | 在调查托盘内降亮度、降饱和；主棋盘位置由 Empty/空位规则接管 |
| 禁用 | 保留数字和主要轮廓，只降低饱和度 |
| 空 Shadow | 使用地图已有的虚线热点，不生成假故事板块 |

缩略验收：

- 推荐 100px 时仍可区分 Empty、Diary、Combination、Hakobito、Item、Weakness、Hako Onna。
- 类别主要依赖图形和色域，不能只依赖小字。
- 放大后 `PENDING`、类别、数字和名称必须可读。

## 7. 资产结构

```text
assets/story-tiles/
  DESIGN_PHILOSOPHY.md
  STORY_TILE_MASTER_SPEC.md
  master/
    story-tile-front-master.svg
    story-tile-back-master.svg
  source/
    render-story-tiles.mjs
    story-tile-gallery.html
  fronts/
    empty/
    diary/
    combination/
    hakobito/
    item/
    weakness/
    hako-onna/
  backs/
    story-tile-back.svg
  exports/
    ST-*-front.png
    story-tile-back.png
  story-tile-assets.json
  story-tile-preview.png
```

## 8. 唯一正面和映射

| 类别 | 唯一正面 | 58 ID 映射数量 |
|---|---:|---:|
| Empty | 1 | 24 |
| Diary | 10 | 10 |
| Combination | 6 | 6 |
| Hakobito | 4 | 4 |
| Item | 10 | 10 |
| Weakness | 3 | 3 |
| Hako Onna | 1 | 1 |
| 合计 | 35 | 58 |

背面只有 1 张。

## 9. 状态和来源字段

`story-tile-assets.json` 中每个 ID 都有：

- `id`
- `category`
- `officialNumber`
- `displayName`
- `front`
- `back`
- `verification`
- `source`
- `notes`

本轮验证统计：

- `confirmed`: 0
- `pending`: 58
- `conflict`: 0

没有官方平面尺寸、完整正面美术和 Hakobito 精确颜色映射时，不得把任何故事板块图片提升为 `confirmed`。

## 10. 重新生成

只生成 SVG、JSON 和 HTML 源：

```powershell
& 'C:\Program Files\WindowsApps\OpenAI.CodexPrimaryRuntime.v26-1112-737-0_26.1112.737.0_x64__3k8sg7r9htsxt\dependencies\node\bin\node.exe' 'assets\story-tiles\source\render-story-tiles.mjs' --svg-only
```

只重新生成总览预览：

```powershell
& 'C:\Program Files\WindowsApps\OpenAI.CodexPrimaryRuntime.v26-1112-737-0_26.1112.737.0_x64__3k8sg7r9htsxt\dependencies\node\bin\node.exe' 'assets\story-tiles\source\render-story-tiles.mjs' --preview-only
```

完整重建 SVG、JSON、HTML、36 张 PNG 和总览预览：

```powershell
& 'C:\Program Files\WindowsApps\OpenAI.CodexPrimaryRuntime.v26-1112-737-0_26.1112.737.0_x64__3k8sg7r9htsxt\dependencies\node\bin\node.exe' 'assets\story-tiles\source\render-story-tiles.mjs'
```

## 11. 仍需官方资料

1. 故事板块实体尺寸、厚度、出血、安全边距和圆角半径。
2. 官方故事板块背面的平面设计或清晰正面扫描。
3. 10 张 Diary pages 的完整正面。
4. 6 张 Combination 的完整正面。
5. 4 张 Hakobito 的正面及与访客颜色的准确对应。
6. 10 张 Item tiles 的官方图标和正面。
7. 3 张 Weakness tiles 的官方图标和正面。
8. Hako Onna tile 的官方正面美术。

在补齐上述资料后，才可以把对应的 `verification` 从 `pending` 更新为 `confirmed`，并重新导出正式 PNG。
