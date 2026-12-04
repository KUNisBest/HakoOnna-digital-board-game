# 《箱女》私人联机原型

基于 WizKids 英文第 4 版资料的私人 2D 网页版。当前服务端使用 Fastify、Socket.IO 与现有规则核心；对局权威状态通过 SQLite、Drizzle ORM 和可版本化迁移持久化。

## 环境

- Node.js 24
- npm 11

## 目录结构

```text
shared/  前后端共享的领域类型、Socket.IO 协议和 Zod Schema
server/  Fastify + Socket.IO 权威游戏服务
client/  React + Vite 联机界面
assets/  地图、卡牌和官方参考资源
data/    默认运行时数据库目录，不提交 Git
```

`shared` 必须先构建，服务端和客户端才能解析最新的协议产物。根目录脚本已经自动处理这个顺序。

## 安装

```powershell
cd "D:\app\HakoOnna-digital"
npm install
```

## 数据库

默认数据库：

```text
D:\app\HakoOnna-digital\data\hako-onna.sqlite
```

可通过环境变量指定其他路径；相对路径按当前工作目录解析：

```powershell
$env:HAKO_DATABASE_PATH = "D:\hako-data\production.sqlite"
```

SQLite 使用 WAL、`foreign_keys = ON`、`synchronous = FULL` 和 5000 ms busy timeout。当前明确为单进程本地部署，不支持多个服务实例共享同一数据库或依赖分布式锁。

服务启动时会通过 Drizzle migrator 自动应用 `server/migrations/` 中的迁移。也可以手动执行：

```powershell
cd "D:\app\HakoOnna-digital"
npm run db:migrate --workspace server
```

生成新迁移：

```powershell
npm run db:generate --workspace server
```

迁移文件必须提交。运行时数据库、WAL 和 SHM 文件已被 `.gitignore` 忽略。

既有数据库如果缺少已识别迁移结构、包含损坏状态、状态校验和不匹配，或状态格式版本高于当前服务端支持范围，服务端会明确报错并保留原文件，不会清空或自动创建替代房间。

当前持久化状态格式版本为 `9`。版本 `8` 及更早的测试局不会静默迁移，服务端会拒绝加载并保留原文件。版本 `9` 包含 P10 `completedAtActivation`、P08 `held | stolen` 绑定和接收者死亡回手结构。

服务端重启后会恢复大厅、设置和进行中的对局。玩家初始显示为离线，必须使用原 `reconnectToken` 重新绑定席位；旧 socket 或连接的 `socketId` 不会作为持久在线状态。

### 房间保留与清理

服务启动时会立即清理一次过期房间，之后按配置间隔清理。房间是否过期同时依据 SQLite 权威 `updated_at`、实时在线玩家、房间顶层状态与 `game.phase`；活动时间来自服务端成功提交的房间变更，不从 `eventLog` 文本猜测。

现有 `rooms.updated_at` 已由初始迁移建立，并由每次权威房间提交更新，因此本轮无需新增或静默修改 schema；继续使用持久化状态版本 `9`。

| 房间类型 | 默认保留 |
|---|---:|
| 未开局大厅 | 最后活动后 24 小时 |
| 设置中或进行中 | 无在线玩家时，最后活动后 30 天 |
| 已结束（`GAME_OVER`） | 最后活动后 7 天 |

只要房间内仍有一名在线玩家，任何类型都不会被清理。已结束房间在保留期内仍可使用原 `reconnectToken` 恢复并查看结果。清理前会再次检查最新在线状态；删除事务会同时移除房间、玩家与重连令牌、事件日志和 `processedActions`，并通过外键与孤立记录检查。

环境变量必须是大于 `0` 的十进制整数；空值使用默认值，非法值会在启动时明确报错且不会打开或改写数据库：

- `HAKO_LOBBY_RETENTION_HOURS`：默认 `24`。
- `HAKO_ACTIVE_ROOM_RETENTION_DAYS`：默认 `30`。
- `HAKO_FINISHED_ROOM_RETENTION_DAYS`：默认 `7`。
- `HAKO_ROOM_CLEANUP_INTERVAL_MINUTES`：默认 `60`。

只读预览：

```powershell
npm run db:cleanup:dry-run --workspace server
```

该命令只输出当前会清理的房间码、状态、最后活动时间、过期时间和原因。它使用只读 SQLite 连接，不运行迁移、不清理房间，也不改写数据库主文件。

清理日志只记录 `roomCode`、`status`、`lastActivityAt` 和 `reason`，不输出重连令牌、卡牌内容、Hako 位置或其他秘密状态。清理定时器使用 `unref()`，并在服务关闭时停止。

### SQLite 在线备份

服务运行期间使用 SQLite 在线备份 API，不会只复制主文件而漏掉 WAL。备份按页分步执行并在步骤间让出事件循环；同一备份目录通过进程内状态和 `.backup.lock` 保证一次只运行一个备份任务。

```powershell
npm run db:backup --workspace server
npm run db:backup --workspace server -- --output "D:\hako-backups\manual.sqlite"
```

默认数据库仍由 `HAKO_DATABASE_PATH` 决定。默认备份目录为 `data/backups`，文件名使用 UTC 时间；可通过 `HAKO_BACKUP_DIR` 修改。显式 `--output` 已存在时会拒绝覆盖。

每个备份先写临时文件，然后执行以下检查，全部通过后才原子重命名为正式文件：

- `PRAGMA integrity_check` 为 `ok`。
- `PRAGMA foreign_key_check` 没有外键孤儿。
- Drizzle 迁移表、`rooms`、`players`、`event_log` 与 `processed_actions` 均存在。
- `rooms.updated_at` 与 `rooms.state_version` 可用，状态版本不高于当前服务端 `9`。
- 所有房间都能由现有 `SqliteRoomRepository` 解析，JSON、P08/P10 结构、元数据与状态校验和一致。

默认只清理本项目自动命名的 `hako-onna-<UTC时间>.sqlite`：

- `HAKO_BACKUP_RETENTION_DAYS`：默认保留 `30` 天。
- `HAKO_BACKUP_MAX_COUNT`：默认最多保留 `30` 份。

手工命名文件不会被自动删除。不要把运行中的主 `.sqlite` 文件单独复制；需要运行期快照时应使用 `db:backup`。

### SQLite 停服恢复

恢复前停止服务并等待进程退出。恢复命令会持有与生产服务相同的数据库单实例锁；若服务仍在使用数据库，会拒绝继续。

```powershell
npm run db:restore --workspace server -- `
  --backup "D:\hako-backups\manual.sqlite"
```

默认目标仍为 `HAKO_DATABASE_PATH` 或 `data/hako-onna.sqlite`，也可显式传入 `--database`。命令会先校验备份的完整性、外键和 schema，再把备份复制到目标目录的临时文件并再次校验。随后把现有数据库及可能的 `-wal` / `-shm` 移入 `*.pre-restore-*` 保留目录、安装恢复文件并再次校验记录数量。失败时会回滚到原文件；成功后原库仍保留在回滚目录，供人工确认。

确认恢复结果无误后，再人工清理保留目录。强制终止服务可能遗留 `.server.lock`；下次启动会按锁内 PID 识别已退出进程并自动回收，只有锁内 PID 仍存活时才拒绝启动或恢复。

## 开发运行

```powershell
npm run dev
```

浏览器打开 `http://localhost:5173`。Vite 会把 Socket.IO 和 API 请求代理到 `http://127.0.0.1:3000`。

## 生产构建与运行

```powershell
npm run build
npm start
```

浏览器打开 `http://localhost:3000`。服务端会直接托管已构建的前端。

可用环境变量：

- `HAKO_DATABASE_PATH`：SQLite 数据库路径。
- `PORT`：HTTP 端口，默认 `3000`。
- `HOST`：监听地址，默认 `0.0.0.0`。
- 房间保留、在线备份与恢复变量见数据库章节。

## Docker 本地部署演练

Docker 部署保持单实例拓扑：`app` 只在 Compose 内部暴露 `3000`，宿主机唯一入口是 Caddy 的 `8080`。Caddy 同时代理 Fastify HTTP API、Socket.IO WebSocket 和生产前端文件。

本机需要 Docker Engine 与 Docker Compose v2。首次运行：

```powershell
cd "D:\app\HakoOnna-digital"
Copy-Item .\deploy\.env.example .\.env
docker compose config
docker compose build
docker compose up -d
docker compose ps
```

浏览器访问：

- 本机：`http://localhost:8080`
- 同一局域网手机：`http://<电脑局域网IP>:8080`

Windows 首次从手机访问时，需要允许防火墙放行 TCP `8080`；这是宿主机网络权限，不是应用或 Caddy 配置。

### 镜像和构建输入

- `Dockerfile` 使用 Node.js 24 多阶段构建。构建阶段执行 `npm ci --include=dev`、`npm run typecheck`、shared/client/server 生产构建，再通过 `npm prune --omit=dev` 删除 TypeScript、Vite、测试等开发依赖。
- `better-sqlite3` 在 Node.js 24 / Debian 构建阶段安装，最终运行阶段保持相同 Node.js 主版本和 Debian ABI，不复制宿主机原生模块。
- Docker 构建直接使用仓库中已提交的 `assets/optimized/*.webp`。它不会执行依赖本机 Chrome 的 `npm run optimize:images`，因此 Linux 容器构建可重复。
- 运行镜像只复制 `server/dist`、`client/dist`、`shared/dist`、迁移文件、包清单和剪除后的生产依赖；不包含原始美术全集、参考 PDF、验收截图、开发文档或 TypeScript 源码。
- Node 依赖层先于源码复制，并使用 BuildKit npm 缓存。网络缺失时，只要缓存中已有全部锁定包，依赖层仍可重建；代码与产物由提交内容决定。
- 容器使用镜像内置的非 root `node` 用户。`/app/data` 和 `/app/backups` 已授予该用户写权限。

`.dockerignore` 排除了 Git、依赖、构建产物、运行数据库、日志、`_backup`、`artifacts`、参考/导入核对资产，以及 Vite 未引用的卡牌、长板和故事板块子目录。按同一排除规则核算，当前构建源为 457 个文件、约 `124.98 MiB`；Docker 实际 `transferring context` 数值应在具备 Docker Engine 的机器上由 `docker compose build` 再确认。

### Compose 配置

| 项目 | 默认值 |
|---|---|
| 宿主 HTTP 入口 | `0.0.0.0:8080` |
| app 监听 | 仅容器网络 `3000` |
| SQLite | 命名卷 `hako-data` → `/app/data` |
| 自动备份 | 命名卷 `hako-backups` → `/app/backups` |
| Caddy 数据 | 命名卷 `caddy-data` → `/data` |
| Caddy 配置状态 | 命名卷 `caddy-config` → `/config` |
| app 内存上限 | `512m` |
| Caddy 内存上限 | `128m` |
| Docker 日志 | 单文件 `10m`，保留 `5` 个 |

`app` 的健康检查请求 `http://127.0.0.1:3000/health`。`start_period` 为 45 秒，连续 6 次失败后标记 unhealthy；Caddy 使用 `depends_on.condition: service_healthy`，因此 app 完成 SQLite 迁移并开始监听后才启动。两个服务都是 `restart: unless-stopped`。

`docker compose down` 只删除容器和网络，不删除四个命名卷。只有显式执行 `docker compose down --volumes` 才会删除 SQLite、备份和 Caddy 持久数据；该命令不可恢复。

### Caddy、缓存与日志

`deploy/Caddyfile` 从环境变量读取站点地址，默认 `:80`。本地必须继续使用 HTTP，Caddy 不做本地 TLS 或域名申请。未来云端可保持同一文件，将 `HAKO_SITE_ADDRESS` 设为实际域名，并在云部署配置中公开 Caddy 的 HTTP/HTTPS 端口；本轮没有创建或修改任何云资源。

Caddy 对可压缩文本响应启用 gzip，并跳过 PNG/WebP/AVIF 等已压缩媒体。当前官方 `caddy:2.10.2-alpine` 构建未包含 Brotli 模块；Node 服务已有的 Brotli/gzip 响应会由 Caddy 原样转发，不会重复压缩。

`/assets/*` 由 Vite 输出的哈希资源组成，使用一年 immutable 缓存；`index.html` 使用 `no-cache`；API、Socket.IO 和健康检查使用 `no-store`。反向代理保留真实客户端 IP 的 `X-Forwarded-*`/`X-Real-IP` 头，Caddy 自动处理 WebSocket Upgrade，立即刷新流式响应，并将空闲连接上限设为 2 小时。

响应包含 `X-Content-Type-Options: nosniff`、`Referrer-Policy: strict-origin-when-cross-origin` 和 `X-Frame-Options: DENY`。当前没有强加 CSP，避免破坏现有页面。

Caddy 访问日志输出到容器标准输出，由 Docker `json-file` 轮转。Caddy 不记录请求体；重连令牌位于 Socket.IO 动作载荷，不进入 URL，因此不会写入访问日志。

### 运维命令

```powershell
docker compose ps
docker compose logs --tail=100 app
docker compose logs --tail=100 caddy
docker compose restart app
docker compose down
```

在服务运行期间创建经过完整性校验的 SQLite 在线备份：

```powershell
docker compose exec app npm run db:backup:prod --workspace server
```

停服恢复必须保持 `app` 停止，并使用同一命名卷：

```powershell
docker compose stop app
docker compose run --rm --no-deps app npm run db:restore:prod --workspace server -- --backup /app/backups/<备份文件>.sqlite
docker compose up -d app
```

### Docker 环境变量

`.env` 从 `deploy/.env.example` 复制，已被 `.gitignore` 排除；示例文件本身明确保留在 Git 中。

| 变量 | 默认值 | 用途 |
|---|---|---|
| `TZ` | `Asia/Shanghai` | app/Caddy 时区 |
| `HAKO_SITE_ADDRESS` | `:80` | Caddy 内部监听地址；未来云端可换为域名 |
| `HAKO_HTTP_BIND` | `0.0.0.0` | 宿主端口绑定地址 |
| `HAKO_HTTP_PORT` | `8080` | 宿主 HTTP 端口 |
| `HAKO_DATABASE_PATH` | `/app/data/hako-onna.sqlite` | SQLite 文件 |
| `HAKO_BACKUP_DIR` | `/app/backups` | 自动备份目录 |
| `HAKO_LOBBY_RETENTION_HOURS` | `24` | 大厅保留小时数 |
| `HAKO_ACTIVE_ROOM_RETENTION_DAYS` | `30` | 设置/进行中房间保留天数 |
| `HAKO_FINISHED_ROOM_RETENTION_DAYS` | `7` | 已结束房间保留天数 |
| `HAKO_ROOM_CLEANUP_INTERVAL_MINUTES` | `60` | 房间清理间隔 |
| `HAKO_BACKUP_RETENTION_DAYS` | `30` | 自动备份保留天数 |
| `HAKO_BACKUP_MAX_COUNT` | `30` | 自动备份最大数量 |
| `HAKO_APP_MEMORY_LIMIT` | `512m` | app 内存上限 |
| `HAKO_CADDY_MEMORY_LIMIT` | `128m` | Caddy 内存上限 |
| `HAKO_LOG_MAX_SIZE` | `10m` | 单份 Docker 日志上限 |
| `HAKO_LOG_MAX_FILES` | `5` | 每服务日志保留数量 |

### Tailscale Funnel 云端访问

没有域名时，可使用 Tailscale Funnel 为服务器本机 Caddy 提供公网 HTTPS 地址。朋友只需打开网址，不需要安装 Tailscale。

云端 `.env` 必须设置：

```text
HAKO_HTTP_BIND=127.0.0.1
HAKO_HTTP_PORT=8080
```

服务器启动 Tailscale 后执行：

```bash
tailscale funnel --bg 8080
tailscale funnel status
```

Funnel 会输出类似 `https://<node>.<tailnet>.ts.net/` 的公网地址。阿里云安全组不需要开放 8080、3000 或 80/443。

注意：Funnel 地址是公网入口，知道网址的人都能尝试访问。正式分享前必须增加全站共享访问密码、房间创建/加入限流和异常日志监控；房间码不能代替网站入口保护。

## 验证

```powershell
npm test
npm run typecheck
npm run build
```

## 当前边界

- SQLite 是重启恢复来源；内存 `Map` 仅作为单进程运行时缓存。
- 权威动作先在内存中按现有规则结算，完整状态事务落盘成功后才返回确认和广播；写入失败会回滚本次内存变更并返回 `ROOM_PERSISTENCE_FAILED`。
- 房间码、创建者、revision、房间/游戏/棋盘/故事/Power 私有状态、玩家席位、重连令牌、事件日志和 `processedActions` 都会持久化。
- `actionId` 签名在重启后继续生效：相同动作返回 `duplicate`，同 ID 不同动作返回 `ACTION_ID_CONFLICT`。
- 普通玩家快照、日志、REST 响应和调试输出不会包含 `reconnectToken`。
- 三名玩家可开局：服务器随机分配 1 名箱女和 2 名访客；最多 5 名玩家。
- 开局先由服务器随机排列全部访客，每名访客依次从 V01–V06 公开选择一张；箱女只能观看，不能替选。
- 创建房间可选择标准或私人房规未选牌模式；默认私人房规模式保留未选基础 V 卡供 V13 后续读取。
- 选卡阶段当前选择者离线时游戏停住，不使用超时、自动选择或房主代选；原令牌重连后可继续。
- 所有访客选卡完成后才进入原有 Safe、Weakness、Bones、Hako 起点和初始 Power 设置。
- `visitorItemTable` 向全桌公开 Visitor Item card 的持有者、卡名、ID、私人房规标记和正反面；卡牌效果结果仍按原隐私规则裁剪。
- 已实现服务端重启后的席位重连，凭据保存在浏览器本地存储。
- 已实现杂音翻卡、取牌跳过、公开总和 11、Time Overdue、箱女回合结束重置和 `actionId` 幂等。
- 每个玩家的快照包含自己的身份与权限；非当前行动者不会收到可执行动作列表。
- 房间视图、Socket.IO 事件和请求校验统一由 `@hako/shared` 定义，前后端不再维护重复协议。
- 已按门位生成一楼地图，展示 13 个房间，并实现访客通过门或楼梯移动。
- 已实现 25 个 Shadow、22 张初始故事板块与私有 Peek。同一次 Peek 同时处理目标 Shadow 全部 Diary、Safe、Secret Exit、Bones、Portable 与敌人；多个 Portable 仍只形成整组拿走/留下决策。
- 普通 Peek、P06 强制 Peek 与 V10 实际揭示或拿走的板块按“每张移除单独补位”处理。每项可选择真实 Empty、自己持有且当前允许放弃的合法 Story tile，或明确不补位；原栈按 `originalIndex` 稳定重建。
- 补位候选只发送给当前行动者；第三方只看到等待玩家、当前第 N / 总 M 次和在线状态。P08 锁定的 Doll Mary、同一次 Peek 刚拿走的板块、其他玩家持有物和不可携带对象不会进入候选。
- Peek 导致访客死亡时按可用的真实 Empty 自动补 Diary 且不开放选择；访客胜利时立即结束，不消耗 Empty 或自有板块。
- 同次 Peek 满足访客胜利时优先结束为访客阵营胜利，不再执行同栈敌人死亡；敌人与 Diary 同栈仍记录 Diary，但 Hako/Hakobito 最终翻回背面且只生成一个新 Hakobito。
- Safe、V13、Portable 与补位同时存在时按 Safe → V13 → Portable → Replacement 单链推进；重连与 SQLite 重启恢复同一待决与同一步。
- 危险 Story Item 支持完整 Shadow 叠放结算与 Hakobito 永久消除；同房危险物品仍经过 P06/P07/P08/P10 中断链。
- 自动终局只按 Escape、Defeat、Give Rest 三条访客胜利路线是否永久不可行判断；LOCATION、STOLEN ITEMS、Shadow、暂时占据或无法到达不会被误判为永久失败。
- 全部存活访客可以发起一致放弃。发起者自动同意，其他玩家逐一确认；掉线时请求保持 pending，不设倒计时，也不会自动代投；pending 期间正常游戏动作继续可用。
- 六类 `game.endReason` 会公开并随重连、SQLite 重启恢复；GAME_OVER 后状态动作继续拒绝。
- Docker Compose、Caddy 和本地持久卷已通过真实容器运行、三席 WebSocket、容器重建与 `down/up` 持久化验收；正式云部署仍未实施。
- V04–V06 作为私人房规 v0.1 参与基础发牌；官方字段仍为 `pending`。V09、V12 与 P11 等未确认或冲突内容继续保持 `pending/conflict`。
- V07–V13 不进入本次初始发牌；完整进阶牌组和进阶物品选择留到后续阶段。

当前自动化测试基线为 526 项：共享协议 5、服务端 480（含 1 项仅 Linux 执行的跳过项）、客户端 41。该 Linux-only 锁恢复场景已在 Docker 容器重启中实际验证。

官方资料与美术仅用于私人项目，不得公开传播或用于商业化。
