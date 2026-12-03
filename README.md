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

当前持久化状态格式版本为 `7`。版本 `6` 及更早的测试局不会迁移，服务端会拒绝加载并保留原文件；升级前应先结束或放弃旧测试局。版本 `7` 新增逐张移除板块的补位待决、原始栈、逐项选择进度、已消耗 Empty 与已移出 carried 的自有板块字段。

服务端重启后会恢复大厅、设置和进行中的对局。玩家初始显示为离线，必须使用原 `reconnectToken` 重新绑定席位；旧 socket 或连接的 `socketId` 不会作为持久在线状态。

备份建议先停止服务，等待数据库连接关闭和 WAL 检查点完成，再复制主数据库文件：

```powershell
Copy-Item -LiteralPath "D:\app\HakoOnna-digital\data\hako-onna.sqlite" `
  -Destination "D:\hako-backups\hako-onna-2026-12-02.sqlite"
```

不要在服务运行期间只复制主数据库而忽略 `-wal` 与 `-shm`；停止服务后复制主文件是当前阶段的推荐备份方式。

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
- Docker Compose 和 Caddy 尚未接入，作为下一阶段单独实施。
- V04–V06 作为私人房规 v0.1 参与基础发牌；官方字段仍为 `pending`。V09、V12 与 P11 等未确认或冲突内容继续保持 `pending/conflict`。
- V07–V13 不进入本次初始发牌；完整进阶牌组和进阶物品选择留到后续阶段。

当前自动化测试基线为 451 项：共享协议 5、服务端 437、客户端资产 9。

官方资料与美术仅用于私人项目，不得公开传播或用于商业化。
