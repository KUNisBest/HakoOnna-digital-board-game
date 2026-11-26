# 《箱女》第4版标记与棋子母版规范

版本：v0.1  
日期：2026-11-26  
基准：WizKids 英文第4版（2019）  
用途：仅供本人和朋友私人联机游玩

机器可读清单：[`marker-assets.json`](./marker-assets.json)  
总览预览：[`marker-preview.png`](./marker-preview.png)

## 1. 本轮范围

本阶段制作 7 个稳定内部资产：

| ID | 资产 | 数量 | 当前性质 |
|---|---|---:|---|
| M01 | Door Barrier | 1 | 官方组件；视觉与尺寸 provisional |
| M02–M05 | Visitor Pawn ×4 | 4 | 官方数量；白/黄/绿/蓝为内部变体 |
| M06 | Current Player Marker | 1 | 项目 UI 状态标记 |
| M07 | LOCATION Status Marker | 1 | 项目 UI 状态标记 |

所有正式 PNG 均为透明背景、2 倍导出。`marker-assets.json` 是坐标与路径的唯一机器可读入口。

## 2. 已确认与 pending

已确认：

- Door Barrier 的数量、名称和“放在门上，访客不能通过”的角色。
- Visitor Pawn 共 4 个。
- 白、黄、绿、蓝是四名访客的内部区分方向。

仍为 `pending`：

- Door Barrier 与 Visitor Pawn 的官方实体尺寸、厚度、工艺和出血。
- 四名访客的官方精确色值及颜色与角色名的准确对应。
- Door Barrier、Visitor Pawn 的官方平面图稿。
- 当前行动者标记和 LOCATION 状态标记的官方实体对应；两者是电子版 UI 辅助资产。

## 3. 画布与文件

| ID | 设计画布 | PNG 导出 |
|---|---:|---:|
| M01 | 720 × 260 | 1440 × 520 |
| M02–M05 | 320 × 420 | 640 × 840 |
| M06 | 320 × 320 | 640 × 640 |
| M07 | 420 × 420 | 840 × 840 |

文件结构：

```text
assets/markers/
  MARKER_MASTER_SPEC.md
  marker-assets.json
  marker-preview.png
  svg/
    M01-door-barrier.svg
    M02-visitor-pawn-white.svg
    M03-visitor-pawn-yellow.svg
    M04-visitor-pawn-green.svg
    M05-visitor-pawn-blue.svg
    M06-current-player-marker.svg
    M07-location-status-marker.svg
  exports/
    *.png
  source/
    render-markers.mjs
    marker-gallery.html
```

## 4. 视觉语言

沿用 `Evidence Table`：

- 旧木、旧纸、氧化黄铜、炭黑和克制干血。
- Door Barrier 是横向木梁与黄铜题牌，作为门位覆盖物。
- Visitor Pawn 采用无官方人物肖像的抽象棋子剪影，四种内部颜色只作用于材质和识别线。
- Current Player Marker 使用指南针式箭头与 `CURRENT TURN`，属于界面状态语言。
- LOCATION Marker 使用三层错位板和堆叠符号，提示该位置保存被替换板块。
- 正式图片不显示稳定 ID、`PENDING`、`ST-*` 或开发状态。

## 5. 生成与校验

```powershell
node assets/markers/source/render-markers.mjs
```

脚本校验：

- 恰好 7 个唯一 ID：`M01`–`M07`。
- 四名 Visitor Pawn 使用四个唯一内部变体，且共享同一画布。
- 正式 SVG 不含内部 ID 或 pending 标记。
- 所有 PNG 尺寸与清单一致且为 RGBA。

只重建 SVG、JSON 和预览 HTML：

```powershell
node assets/markers/source/render-markers.mjs --svg-only
```

## 6. 下一步接入边界

- Door Barrier 接入时必须使用服务器权威的门位/封锁状态，客户端图片仅作表现。
- Visitor Pawn 按玩家席位显示；白、黄、绿、蓝不得被解释为已确认的官方角色映射。
- Current Player Marker 只能反映服务器快照中的行动者。
- LOCATION Marker 只能引用服务器已裁剪给当前查看者的 LOCATION 状态，不能泄露箱女或 Hakobito 的隐藏位置。
