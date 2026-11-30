# 清晰组件素材：高置信度导入

生成时间：2026-11-30T23:56:51+08:00

本批仅提升 20 个 high-confidence 候选：19 个故事板块唯一正面与 M01 Door Barrier。

- 原有 provisional `front` 路径未覆盖，导入图以 `importedArt` 独立来源层记录。
- `M02`–`M05` 继续留在 `review-candidate`，不进入导入层。
- 所有来源均为 `user-processed-reference`，不宣称 `officialOriginal` 或 `exactOfficialArtwork`。
- 机器清单：`assets/import-review/approved-import-manifest.json`。

## 正式清单新增字段

`assets/story-tiles/story-tile-assets.json` 与 `assets/markers/marker-assets.json` 为对应记录增加：

```text
importedArt.path
importedArt.svgPath
importedArt.sha256
importedArt.sourceType
importedArt.sourceFile
importedArt.sourceHash
importedArt.crop
importedArt.transform
importedArt.colorProfile
importedArt.verification
importedArt.limitations
artBaseStatus
```

## 导入文件

- 故事板块：`assets/story-tiles/imported/`
- 标记：`assets/markers/imported/`

现有 `front` 与客户端静态导入保持不变；将导入图切换为游戏显示面需要在后续经视觉确认后单独进行。
