# 《箱女》显示底板处理记录

生成时间：2026-12-03T15:32:08+08:00

本轮从既有 `importedArt` 和用户已同意使用的 M02–M05 medium-confidence 棋子候选生成非破坏性 `displayBase`。未修改 `front`、`importedArt`、客户端、规则或 provisional 正式文件。

## 产出

- 故事板块：19 张唯一底板，映射 42 个已处理 ID；`ST-EMPTY-01`–`ST-EMPTY-24` 共用 `ST-EMPTY-01-base.png`。
- 故事底板：720×720 设计画布、1440×1440 RGBA 导出、24 px 设计透明外缘、42 px 圆角遮罩。
- Door Barrier：1440×520 RGBA，保留原横纵比，清理接触阴影。
- Visitor Pawn：M02–M05 均为 640×840 RGBA；统一 752 px 视觉高度、y=808 底边并居中。
- SVG 为对相应 PNG 的薄包装，不内嵌重绘内容。

## 处理原则

- 仅使用确定性裁切、降采样、逐主体有限调色、透明边缘清理、圆角和重新导出。
- 不使用生成模型重绘、不补画缺失身体、不添加卡名、编号、效果文字、UI 标记或“私人房规”。
- 整体保持旧纸、烟熏、氧化黄铜和干燥血红方向，但 Items、Hakobito、Weakness 和 Empty 采用逐主体参数。
- 深色图片保留暗部可辨性；Hako Onna 面部/手部与四色 Hakobito 不统一压黑。
- Weakness 保留原始红叉视觉；普通 Item 不额外添加同样的红叉。

## 来源限制

- 19 张故事板块与 M01 源自 high-confidence `user-processed-reference`；不是官方原图。
- M02–M05 源自 `review-candidate` / medium confidence。仓库的 `assets/markers/imported/` 中没有这四个候选文件，因此 `displayBase` 来源明确记录为 `assets/import-review/previews/final/`，不复制或覆盖导入目录。
- M02–M05 从白/黄/绿/蓝合成候选进一步侵蚀透明边 10 px 并羽化 1.2 px，清除嵌入接触阴影；边缘仍保留少量候选级误差。
- Hakobito 与 Visitor Pawn 的颜色只对应项目内部 white/yellow/green/blue 槽位；官方角色颜色对应仍为 pending。
- 所有来源含 4× 处理或页面合成痕迹，微纹理、物理尺寸、印刷出血和真实品牌色仍不能视为已确认。

## 机器映射

- `assets/import-review/applied-base-art-manifest.json`
- `assets/story-tiles/story-tile-assets.json#displayBase`
- `assets/markers/marker-assets.json#displayBase`

## 预览

- `assets/story-tiles/display-base/previews/story-base-contact-sheet.png`
- `assets/story-tiles/display-base/previews/story-base-mobile-check.png`
- `assets/markers/display-base/previews/visitor-pawn-color-comparison.png`
- `assets/markers/display-base/previews/door-barrier-transparency-check.png`
- `assets/import-review/previews/display-base-comparison.png`

客户端尚未引用这些路径。本轮没有覆盖任何 provisional 正式图。
