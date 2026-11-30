# Archive Evidence — 卡牌美术哲学

版本：v1.0  
日期：2026-11-30  
基准：WizKids 英文第 4 版（2019）  
用途：仅供用户与朋友私人联机游玩的电子卡牌系统

## 一、统一视觉语言

普通卡被设计成从同一栋房子里回收的档案证物，而不是现代应用卡片。旧纸、烟熏木、氧化黄铜、沉积墨迹和少量干血共同构成材质层；炭黑外沿保护一块更小的证据区域，四角登记线与黄铜细框建立秩序。纹理必须服务于被反复触摸、受潮和收存的感受，不能只是平铺在矩形上的装饰。

正式卡面只使用官方确认的英文名称、正文、编号和危险提示。卡面不写内部 ID、设计备注、`PENDING`、`CONFLICT` 或中文辅助文案。插画全部是原创 provisional 构图，不复制或冒充官方插画。

统一色板：

- Ink Black `#171514`
- Charcoal `#25211F`
- Aged Paper `#D7C9B0`
- Paper Light `#E8DDC8`
- Brass `#9A7747`
- Dried Blood `#8E2027`
- Blood Dark `#5A171B`

干血只用于能力编号、危险提示和极少量登记批注，不形成高饱和警示灯效果。避免霓虹、玻璃拟态、亮金渐变、纯白与现代 App 卡片感。

## 二、五类视觉差异

### Hako Onna Power

暗灰纸面和干血红能力条建立最高压的类别识别。顶部保留官方标题与无文字惊惧短句区，中部用破碎剪影、抽象房间结构或证据残片承担视觉重心，下部浅纸正文块保证长规则可读。每张能力牌有独立原创残影，但版式家族保持一致。

### Time of Despair

不计作普通 Power。近黑背景、黄铜刻度环、沙漏和垂直坠落线构成单向倒计时结构；正文区、编号与底部形制均与 Hako Onna Power 区分。它的陌生感来自时间和失衡，而不是另一张能力牌换色。

### Diary

旧纸、装订针脚、横向书写线、铅笔轮廓和留白构成“被找到的记录”。当前只使用 `DIARY PAGE` 与已确认编号，不写推测日记叙事。标题、正文、插画区域保持独立，便于取得实体卡资料后原位替换。

### Visitor Item

浅纸姓名标签、证物框、原创物件线稿和深炭正文区形成访客“携带物证”的层级。底部固定使用已确认英文危险提示。物件图标只解释该物品的可见类别，不代表官方插画复刻。

### Noise

保留既有六张数字牌面，数字继续是第一视觉层级。规范映射只增加不透明 Alpha 通道，不重新设计数字；卡片背面使用独立匿名声纹。既有牌面中的项目内部中文说明也随像素原样保留，因此它明确不是官方英文卡面，需等官方 Noise 美术补齐后替换。

## 三、插画图层与文字图层

每个 720×1080 SVG 源文件至少按以下职责分层：

1. 卡胚、材质与边框。
2. 类别登记信息。
3. 官方标题、编号与正文。
4. 原创 provisional 插画或物件剪影。
5. 危险提示和能力/特殊编号条。
6. 仅 review 使用的状态覆盖层。

正文由脚本测量可用宽高并自动选择字号和换行；官方文本来自 `assets/art-content-manifest.json`，不做人工重抄。以后替换官方插画时，只替换插画层，不应改动文字、编号、安全区和背面。

左右安全边距为 52，上下安全边距为 56。任何可读文本、状态和主要插画信息都必须落在安全区内；背景与裁切纹理可延伸到卡边。

## 四、卡背匿名原则

五张卡背全部是 provisional 原创视觉，不是官方实体卡背。每类通过边缘装饰、材质密度、纹样比例和克制色差区分：

- `BACK-POWER`：纵向裂隙与四向压痕。
- `BACK-TIME`：刻度圆环与沙漏负形。
- `BACK-DIARY`：斜置旧纸、横线和装订脊。
- `BACK-VISITOR-ITEM`：证物框、档案行和登记圆记。
- `BACK-NOISE`：同心声纹、不规则裂纹与中心脉点。

卡背不出现类别名、卡名、编号、内部 ID、正面图标或可推断身份的单一符号。六张 Noise 共用 `BACK-NOISE`；P01–P12 共用 `BACK-POWER`；T01 使用 `BACK-TIME`；D01–D12 共用 `BACK-DIARY`；V01–V13 共用 `BACK-VISITOR-ITEM`。

## 五、Pending 与 Conflict

只有 `verification: confirmed` 的卡牌进入正式卡面和生产总览。P11 与 V12 始终保持 `conflict`，只输出到 `exports/review/`，并由明显内部审阅水印标识。D01–D12、V04–V06、V09 保持 `pending`：

- Diary 只生成无正文模板，不写推测故事。
- Visitor Item 只生成无官方名称、正文和插画的占位结构。
- pending 卡的 `frontPath` 为 `null`。
- pending/conflict 不进入 `card-preview.png`。
- review 预览可以显示内部 ID 和状态，但不能被当成正式牌组。

## 六、可重复生成

完整生成：

```powershell
node assets/cards/source/render-cards.mjs
```

只生成 SVG、HTML 与 `card-assets.json`：

```powershell
node assets/cards/source/render-cards.mjs --svg-only
```

只重新生成两张总览：

```powershell
node assets/cards/source/render-cards.mjs --preview-only
```

只校验现有映射、引用、旧 Noise 哈希与 PNG：

```powershell
node assets/cards/source/render-cards.mjs --validate-only
```

生成脚本内建 44 个 ID 唯一性、38 张普通卡分类闭合、6 张 Noise、5 张卡背、正式/review 路径隔离、官方正文来源、无推测 pending 内容、RGBA 与尺寸检查。修改卡文基线或母版后应完整重跑，不手工替换单张 PNG。
