# 《箱女》加载性能优化验收

采集日期：2026-12-04  
环境：本地生产构建、Chrome headless、`127.0.0.1:3118`、隔离验收房间  
数据来源：浏览器 Performance Resource Timing + Playwright 截图

## 测量口径

- `before/` 是优化前生产构建；浏览器未发送压缩响应。
- `after-compression/` 是只启用 Brotli/gzip 与缓存头、尚未使用缩略图时。
- `after/` 是最终构建，覆盖 `1280×900`、`390×844`、`844×390`。
- 游戏阶段字节是相对点击“开始游戏”后新增的传输量；地图阶段是翻开首张杂音牌后新增的传输量。
- 最终入口总量包含 HTML；优化前 Resource Timing 只记录 JS/CSS，另有 0.86 KiB
  `index.html`，下表以约 691.5 KiB 作同口径近似。
- 本轮验收夹具不会覆盖正式数据库，也没有访问现有用户对局。

复现命令：

```powershell
npm run build
npm run performance:fixture
$env:HAKO_TEST_CLIENT_URL = "http://127.0.0.1:3118"
$env:HAKO_VIEWPORT = "390x844"
npm run performance:capture
npm run performance:headers
```

## 前后对比

| 项目 | 优化前 | 最终（390×844） | 变化 |
|---|---:|---:|---:|
| 入口 HTML/JS/CSS | 约 691.5 KiB | 175.4 KiB | -74.6% |
| 访客进入游戏新增 | 1030.6 KiB | 59.3 KiB | -94.2% |
| 箱女进入游戏新增 | 3840.4 KiB | 57.5 KiB | -98.5% |
| 访客首次显示地图新增 | 1356.3 KiB | 56.9 KiB | -95.8% |
| 箱女首次显示地图新增 | 1348.7 KiB | 49.3 KiB | -96.3% |
| 390×844 点击翻牌到地图可见 | 210 ms | 171 ms | -39 ms |

最终桌面 `1280×900` 的访客/箱女进入游戏新增分别为 88.8 / 71.5 KiB；
这是因为桌面侧栏会立即加载独立侧栏分包。移动端闭合侧栏不挂载，因此为
59.3 / 57.5 KiB。

## 最终视口数据

| 视口 | 入口 | 访客游戏 | 箱女游戏 | 访客地图 | 箱女地图 | 展开侧栏 | 点击原图 |
|---|---:|---:|---:|---:|---:|---:|---:|
| 390×844 | 175.4 KiB | 59.3 KiB | 57.5 KiB | 56.9 KiB | 49.3 KiB | +14.0 KiB | +456.5 KiB |
| 844×390（reduced motion） | 175.4 KiB | 59.3 KiB | 57.5 KiB | 56.9 KiB | 49.3 KiB | +14.0 KiB | +456.5 KiB |
| 1280×900 | 175.4 KiB | 88.8 KiB | 71.5 KiB | 56.9 KiB | 49.3 KiB | 已随桌面侧栏 | +456.5 KiB |

- 三种视口均无页面级横向溢出。
- 控制台错误为 0。
- 初始、进入游戏和地图阶段均未请求 1440×2160 完整卡图。
- 统一故事板块背面只请求一份 6.7 KiB WebP，无重复请求。
- 手机闭合侧栏的 DOM 中不挂载 `#game-sidebar`。
- 缩略图生成 94 个文件，共 768.6 KiB，单张最大 20.5 KiB。
- 点击检视后才请求 1440×2160 原图，本夹具 V01 为 456.5 KiB。

## 静态响应头

实测见 `after/static-headers.json`：

- `index.html`：`Cache-Control: no-cache`。
- hashed JS/CSS/SVG：`Cache-Control: public, max-age=31536000, immutable`。
- JS/CSS/SVG：`Content-Encoding: br`，响应含 `Vary: accept-encoding`。
- WebP：不套用文本压缩，仍保留 hashed 长期缓存。

## 代码分包

- 主 JS：557.80 KiB，gzip 154.43 KiB。
- 游戏侧栏：49.00 KiB，gzip 13.51 KiB。
- 卡牌检视器：5.04 KiB，gzip 2.03 KiB。
- CSS：138.78 KiB，gzip 24.53 KiB。

最终 `client/dist` 为 74.95 MiB、201 个文件。体积因新增 87 个实际进入构建的
优化图片而略增；原始 1440px PNG/SVG 继续保留，首次加载不再下载它们。

## 截图索引

`after/` 内每个视口均保存：

- `*-entry-*.png`
- `*-visitor-game-*.png`
- `*-hako-game-*.png`
- `*-visitor-map-*.png`
- `*-hako-map-*.png`
- `*-visitor-sidebar-*.png`
- `*-hako-sidebar-*.png`
- `*-card-inspect-*.png`
- `*-network.json`
