# 《箱女》交互 UI 视觉资产规范

版本：v1.0  
日期：2026-12-03  
状态：SVG 源、2× 透明 PNG、总览预览与机器清单已完成；尚未接入客户端代码

机器清单：[`ui-assets.json`](./ui-assets.json)

## 一、范围

本轮提供 27 个可复用的 SVG UI 视觉资产，覆盖：

- 私人房规徽标。
- Safe → V13 Diary reward → Portable → Replacement → Complete 待决链。
- 补位时的 Empty、自有 Story tile 与明确不补位。
- 箱女公开揭示横幅。
- 死亡物品公开档案面板。
- P10 的 inactive、active、complete、already reached 状态。
- P08 的 bound、Mary stolen、recipient dead、returned to Hako hand 状态。
- 当前行动者、等待玩家、掉线等待、合法目标、不可用、已确认、私密结果和公开结果。

本包只负责视觉资产和接入说明。没有修改 `client/`、`server/`、`shared/`、协议、规则、测试或交互行为。

## 二、视觉语言

```text
Ink             #171514
Charcoal        #2A2421
Aged Paper      #D7C9B0
Paper Light     #E8DDC8
Brass           #9A7747
Dried Blood     #8E2027
Blood Dark      #5A171B
Muted Sage      #61746A
Off White       #ECE4D6
```

- 深炭底板负责与地图和面板融合。
- 旧纸与氧化黄铜用于可操作、可确认和档案信息。
- 干燥血红只用于危险、死亡、强势状态与封条。
- 灰绿只用于安全、合法方向、信息与完成辅助，不形成霓虹高亮。
- 不使用通用 SaaS 蓝色、全屏血红、玻璃拟态或亮金渐变。

## 三、技术与导出规格

- SVG 透明背景，无外部图片、无外部字体、无 `@font-face`。
- 每个 SVG 都有固定 `viewBox`，可缩放而不改变构图。
- PNG 为 2× 设计尺寸、8-bit RGBA，并保留透明通道。
- 关键图形在 390px 手机宽度下仍清晰；推荐 CSS 尺寸已写入 JSON。
- 细线只用于登记装饰；主体轮廓至少使用 3–4 个设计单位。
- 图标不自带权限判断、玩家身份、Shadow ID、卡牌 ID 或服务器状态。

## 四、资产目录

```text
assets/ui/
  UI_ASSET_SPEC.md
  ui-assets.json
  source/
    render-ui-assets.mjs
    ui-preview.html
    ui-mobile-preview.html
    ui-state-composition-preview.html
  svg/
    badges/
    steps/
    choices/
    banners/
    panels/
    status/
  exports/
    badges/
    steps/
    choices/
    banners/
    panels/
    status/
  preview/
    ui-preview.png
    ui-mobile-preview.png
    ui-state-composition-preview.png
```

## 五、资产清单

| ID | 类别 | 用途 | 推荐 CSS 尺寸 |
|---|---|---|---:|
| `badge-private-house-rule` | badge | 私人房规标识，明确“非官方” | 230 × 48 |
| `step-safe` | step | Safe 与三位 Combination | 56 × 56 |
| `step-diary-reward` | step | V13 揭示 Diary 后取得奖励 | 56 × 56 |
| `step-portable` | step | Portable 整组拿走／留下 | 56 × 56 |
| `step-replacement` | step | 被移除板块逐张补位 | 56 × 56 |
| `step-complete` | step | 待决链完成 | 56 × 56 |
| `choice-empty-tile` | choice | 使用真实 Empty 补位 | 56 × 56 |
| `choice-own-story-tile` | choice | 使用合法自有 Story tile | 56 × 56 |
| `choice-skip-replacement` | choice | 明确不补位 | 56 × 56 |
| `banner-hako-onna-revealed` | banner | 箱中睁眼的原创公开揭示 | 480 × 90 |
| `panel-discarded-items-public` | panel | 死亡或移出物品的公开档案 | 280 × 170 |
| `status-p10-inactive` | power status | P10 未使用 | 80 × 80 |
| `status-p10-active` | power status | P10 持续生效 | 80 × 80 |
| `status-p10-complete` | power status | P10 已完成 | 80 × 80 |
| `status-p10-already-reached` | power status | 激活前已有访客抵达 | 80 × 80 |
| `status-p08-bound` | power status | P08 绑定与两次避噪 | 80 × 80 |
| `status-p08-mary-stolen` | power status | Mary 被 P07 抢走 | 80 × 80 |
| `status-p08-recipient-dead` | power status | P08 接收者死亡 | 80 × 80 |
| `status-p08-returned-to-hako-hand` | power status | P08 返回箱女手牌 | 80 × 80 |
| `status-current-actor` | status | 当前行动者 | 56 × 56 |
| `status-waiting-for-player` | status | 等待另一名玩家 | 56 × 56 |
| `status-disconnected-waiting` | status | 掉线等待重连 | 56 × 56 |
| `status-legal-target` | status | 当前合法目标 | 56 × 56 |
| `status-unavailable` | status | 当前不可用 | 56 × 56 |
| `status-confirmed` | status | 已确认／结算 | 56 × 56 |
| `status-private-result` | status | 仅当前查看者可见 | 56 × 56 |
| `status-public-result` | status | 已公开结果 | 56 × 56 |

完整路径、设计尺寸、导出尺寸、透明性和 SHA-256 见 `ui-assets.json`。

## 六、使用边界

- 图标只表达已经存在于快照中的状态；不能从图标推断未公开信息。
- 私密结果图标不代表内容可公开，仍需遵守既有玩家视图裁剪。
- `status-p10-already-reached` 只表达当前 pending／拒绝边界，不能替代服务器裁决。
- `status-p08-mary-stolen` 与 `recipient dead` 继续保留对应的 pending 后续规则，不自行补写结果。
- 公开横幅只使用原创“箱中睁眼”几何构图，不复刻官方 Hako Onna 角色。
- 物证面板只用档案袋、封条和物件轮廓，不绘制官方卡图。

## 七、预览与校验

生成：

```powershell
node assets/ui/source/render-ui-assets.mjs
```

只重新生成三张预览：

```powershell
node assets/ui/source/render-ui-assets.mjs --preview-only
```

校验：

- 27 个资产 ID 唯一。
- 所有 SVG 引用存在且 `viewBox` 与清单一致。
- SVG 无外部图片、外部字体、项目内部卡牌/Shadow ID。
- 所有 PNG 尺寸等于 2× 设计尺寸。
- 所有 PNG 为 8-bit RGBA。
- 深色、浅纸和低对比背景总览均包含全部 27 个资产。
- 390×844 手机预览无横向溢出，图标与标签仍可辨认。

预览：

- [`ui-preview.png`](./preview/ui-preview.png)
- [`ui-mobile-preview.png`](./preview/ui-mobile-preview.png)
- [`ui-state-composition-preview.png`](./preview/ui-state-composition-preview.png)

## 八、客户端接入点

开发智能体下一阶段可按现有快照字段接入，但不需要修改资产含义：

- `pendingReplacement` 与 `pendingReplacementStatus`：step/choice 图标。
- `pendingInfraredReward`：Diary reward 与 Portable 顺序提示。
- `safeAttempt`：Safe、Complete 与 private result。
- `lastHako...`／公开揭示状态：enemy reveal 横幅。
- `p10State.status` 与 `P10_ARRIVAL_TIMING_PENDING`：P10 四态。
- `p08Binding.status`、P07 抢 Mary 与死亡边界：P08 四态。
- `you.canAct`、连接状态、合法目标和既有公开/私密结果：通用状态。

客户端仍需保留原有文本、ARIA 标签、服务器权限和隐私裁剪；图标不能单独承担状态说明。

## 九、仍未确认

- 官方 UI 或印刷版组件中是否存在对应图形样式。
- 官方 Hako Onna 人物的完整视觉资料；本包不使用或复刻该角色。
- P10 激活前已有访客位于 Living Room 的官方裁决。
- P08 接收者死亡或 Mary 被 P07 抢走后的官方卡牌后续位置。

