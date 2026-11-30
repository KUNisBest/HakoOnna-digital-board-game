# 清晰组件素材导入审阅

日期：2026-11-30

素材目录：`C:\Users\31345\OneDrive\Desktop\箱女-第2页-清晰素材`

扫描图片：44 张；可用组件源：21 张；候选输出：24 个。

本目录所有输出均为 `review-candidate`，没有覆盖正式故事板块、标记或卡片资产，也没有把来源提升为 `officialOriginal`、`confirmed` 或 `exactOfficialArtwork`。

## 置信度

- high：20
- medium：4
- low：0

## 映射表

| Source | Stable ID | Type | Crop | Canvas | Confidence | Verification |
|---|---|---|---:|---:|---|---|
| `empty_tile.png` | `ST-EMPTY-01` | story-tile | 0,0,396×396 | 1440×1440 | high | review-candidate |
| `hako_onna_story_tile.png` | `ST-HAKO-01` | story-tile | 0,0,372×372 | 1440×1440 | high | review-candidate |
| `hakobito_gray.png` | `ST-HAKOBITO-01` | story-tile | 0,0,372×372 | 1440×1440 | high | review-candidate |
| `hakobito_gold.png` | `ST-HAKOBITO-02` | story-tile | 0,0,372×372 | 1440×1440 | high | review-candidate |
| `hakobito_green.png` | `ST-HAKOBITO-03` | story-tile | 0,0,372×372 | 1440×1440 | high | review-candidate |
| `hakobito_blue.png` | `ST-HAKOBITO-04` | story-tile | 0,0,372×372 | 1440×1440 | high | review-candidate |
| `item_01_bones.png` | `ST-ITEM-01` | story-tile | 0,0,372×372 | 1440×1440 | high | review-candidate |
| `item_02_secret_exit.png` | `ST-ITEM-02` | story-tile | 0,0,372×372 | 1440×1440 | high | review-candidate |
| `item_03_safe.png` | `ST-ITEM-03` | story-tile | 0,0,372×372 | 1440×1440 | high | review-candidate |
| `item_04_key_ring.png` | `ST-ITEM-04` | story-tile | 0,6,360×360 | 1440×1440 | high | review-candidate |
| `item_05_doll_mary.png` | `ST-ITEM-05` | story-tile | 0,6,360×360 | 1440×1440 | high | review-candidate |
| `item_06_fire_extinguisher.png` | `ST-ITEM-06` | story-tile | 0,0,372×372 | 1440×1440 | high | review-candidate |
| `item_07_strange_charm.png` | `ST-ITEM-07` | story-tile | 0,0,372×372 | 1440×1440 | high | review-candidate |
| `item_08_wooden_stake.png` | `ST-ITEM-08` | story-tile | 0,4,364×364 | 1440×1440 | high | review-candidate |
| `item_09_rusty_chain.png` | `ST-ITEM-09` | story-tile | 0,0,372×372 | 1440×1440 | high | review-candidate |
| `item_10_gasoline.png` | `ST-ITEM-10` | story-tile | 0,0,372×372 | 1440×1440 | high | review-candidate |
| `weakness_01_wooden_stake.png` | `ST-WEAKNESS-01` | story-tile | 0,0,372×372 | 1440×1440 | high | review-candidate |
| `weakness_02_rusty_chain.png` | `ST-WEAKNESS-02` | story-tile | 0,0,372×372 | 1440×1440 | high | review-candidate |
| `weakness_03_gasoline.png` | `ST-WEAKNESS-03` | story-tile | 0,0,372×372 | 1440×1440 | high | review-candidate |
| `door_barrier.png` | `M01` | marker | 6,15,666×300 | 1440×520 | high | review-candidate |
| `visitor_pawns_4.png` | `M02` | marker | 28,40,192×304 | 640×840 | medium | review-candidate |
| `visitor_pawns_4.png` | `M03` | marker | 218,40,202×304 | 640×840 | medium | review-candidate |
| `visitor_pawns_4.png` | `M04` | marker | 430,40,212×304 | 640×840 | medium | review-candidate |
| `visitor_pawns_4.png` | `M05` | marker | 648,40,204×304 | 640×840 | medium | review-candidate |

## 已确认可进入审阅

- 19 张故事板块图像与现有 `ST-*` 类别、名称和内部顺序清晰对应。
- Empty 单图拟复用至 `ST-EMPTY-01`–`ST-EMPTY-24`。
- Hakobito 灰/金/绿/蓝与现有内部 pale/yellow/green/blue 槽位顺序对应。
- 10 个 Item 和 3 个 Weakness 的视觉主题及序号均可清晰核对。
- Door Barrier 为单一、轮廓完整的深色物件，可安全分割。

## 需要人工判断

- `M02`–`M05` 来自同一张四棋子合成图，背景纹理和接触阴影是后处理对象；颜色与内部槽位可见，但透明边质量需人工确认，所以保持 medium。
- `ST-HAKOBITO-01`–`04` 的稳定 ID 对应现有内部颜色槽，不代表官方角色颜色映射；官方角色对应仍为 pending。
- 19 张 `enhanced-4x` 来自 Real-ESRGAN 4× 处理，可能重建少量表面微纹理；没有用它补写文字或替换主体。

## 无法确认

- 当前素材不含房间地图、7 块长板、普通卡、Diary、Combination 或 Noise 卡。
- `M06` 与 `M07` 是项目 UI 辅助标记，本素材包没有对应组件源。
- 所有官方实体尺寸、厚度、出血和印刷圆角仍为 pending。

## 不应替代的原始资产

- 9 张房间地图的既有正式 SVG/PNG。
- `B01`–`B07` 长板及其槽位文档。
- 普通卡、Noise、Diary 和 Combination 的任何正式资产。
- 现有故事板块背面。
- `M06`/`M07` 项目状态标记。

## 重复与版本

- SHA-256 完全相同：`B38883AC28322472ED0B271F7B16B9CDB056DE1EDC84E466B03F4E70F127C71D` → `source/visitor_pawns_4.png`、`vector-renders/visitor_pawns_4.png`
- SHA-256 完全相同：`FB6EDA616AE9C1EFBDD09EB7C0C333EC8A4E625404621ED2667D6B4E1EF44667` → `source/door_barrier.png`、`vector-renders/door_barrier.png`

`source/` 与 `enhanced-4x/` 是同一组件的原始小图与 4× 版本；`vector-renders/` 是 Door Barrier 与 Pawn 的另一份渲染；两张 contact sheet 只是总览，不作为组件源。

## 处理参数

- 所有故事板块：中心方形裁切，不拉伸；1440×1440 RGBA；透明外缘 48px；圆角 84px。
- 所有故事板块颜色：统一白平衡、0.25%/0.15% 自动对比裁切、亮度 1.02、对比 1.04、饱和 0.94、锐度 1.06。
- Door Barrier：亮度软键去浅背景，保持横纵比，1440×520 RGBA。
- Visitor Pawn：每组内同轮廓遮罩、透明背景、640×840 RGBA；该组仍为 medium。
- 原桌面素材只读；`source/` 中是逐字节一致的副本。

## 输出

- 全尺寸候选：`previews/final/`
- SVG 包装：`previews/svg/`
- 裁切中间稿：`crops/`
- 调色/透明中间稿：`color/`
- 机器映射：`candidate-manifest.json`
- 待确认 manifest 补丁：`manifest-patch-candidate.json`
- 来源清单：`source-inventory.json`
- 原图/处理图对照：`comparison-sheet.png`
- 透明边/色板/分组图：`previews/`

## 正式提升门槛

1. 用户确认故事板块作为底图或插图层的具体接入方式。
2. 用户确认 `M02`–`M05` 的透明边与内部颜色槽。
3. 再按对应 manifest 写入 `sourceType`、`sourceFile`、`sourceHash`、`crop`、`transform`、`colorProfile`、`processedAt`、`verification`、`limitations`。
4. 在正式提升前不覆盖任何现有 PNG/SVG。

## 高置信度导入状态（已执行）

批准时间：2026-11-30T23:56:51+08:00

- 20 个 high-confidence 候选已写入 `importedArt` 独立来源层，覆盖 42 个故事板块 ID 与 M01。
- 未提供源文件的 Diary、Combination、卡牌、长板与地图目标没有被伪造或替换。
- `M02`–`M05` 仍为 medium，只在审阅区保留。
- 原有正式 `front` 文件和客户端引用未被覆盖；游戏显示切换仍需下一轮视觉确认。
- 批准后的机器映射见 `approved-import-manifest.json`。

