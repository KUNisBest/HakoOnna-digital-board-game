# 《箱女》服务器

当前实现 Fastify、Socket.IO、官方第 4 版替代杂音卡规则，以及 SQLite + Drizzle 的完整对局持久化与重启恢复。

## 环境

- Node.js 24 或更高版本。
- 在项目根目录运行 `npm install`。

## 测试

```powershell
cd "D:\app\HakoOnna-digital"
npm test
npm run typecheck
```

仅运行持久化专项测试：

```powershell
cd "D:\app\HakoOnna-digital\server"
node --test --test-concurrency=1 src/persistence/persistence.test.ts
```

## 数据库迁移

默认数据库为项目根目录的 `data/hako-onna.sqlite`。可通过 `HAKO_DATABASE_PATH` 覆盖：

```powershell
$env:HAKO_DATABASE_PATH = "D:\hako-data\development.sqlite"
npm run db:migrate --workspace server
```

启动服务时也会自动应用迁移。生成新的 Drizzle 迁移：

```powershell
npm run db:generate --workspace server
```

迁移 SQL 和 `server/migrations/meta/` 必须提交；数据库、WAL 与 SHM 不提交。

## 当前边界

- `src/rules/noise.ts` 维护服务器端真实杂音值、翻卡、取卡、阈值、Time Overdue 和回合切换。
- `publicNoiseView()` 不返回面朝下或已取走卡牌的真实数值。
- 每个动作都必须携带 `actionId`；同一动作重试不会重复翻卡。
- `shared/src/protocol.ts` 使用 Zod 校验房间和动作请求。
- `src/rooms/room-manager.ts` 管理 3–5 人房间、随机角色、快照、权限和个人视图。
- `src/app.ts` 提供 Fastify 健康接口、房间摘要和 Socket.IO 私有事件。
- `src/persistence/` 维护 Drizzle schema、数据库连接、迁移和事务仓储。
- SQLite 是重启恢复来源，内存 `Map` 仅作为单进程运行时缓存。
- 房间与会话变更在返回确认和广播前落盘；写库失败会回滚本次内存动作并返回 `ROOM_PERSISTENCE_FAILED`。
- 重启恢复把玩家显示为离线；只有正确 `reconnectToken` 才能重新绑定席位。
- `processedActions` 的 actionId 与签名持久化，重启后继续返回 `duplicate` 或 `ACTION_ID_CONFLICT`。
- 当前房间状态格式版本为 `3`；版本 `2` 及更早记录会明确拒载并保留原文件，升级前应结束或放弃旧测试局。
- 生产开局先进入 `SETUP / VISITOR_ITEMS`，服务器随机排列访客并由当前访客选择 V01–V06；选卡完成前不会进入 Safe 或执行箱女秘密设置。
- 创建房间严格接受 `visitorItemPoolMode: "standard" | "house-unused-pool"`，默认私人房规模式。标准模式移出未选卡；私人房规模式将稳定顺序的未选基础卡写入 `unusedVisitorItemCardIds`。
- 当前选择者掉线时阶段保持不动，无计时、自动随机或代选；原 `reconnectToken` 重连后继续。
- `autoCompleteVisitorItemSetup` 与 `autoCompleteHakoStartSetup` 只供测试/夹具启用；生产入口不自动完成。
- 当前仅支持单进程访问一个数据库；Docker Compose 和 Caddy 尚未接入。

## 持久化测试

`src/persistence/persistence.test.ts` 覆盖：

- 创建/加入后重启恢复与离线席位。
- 设置中途恢复箱女私有候选及访客裁剪视图。
- 进行中恢复当前回合、杂音、秘密区域、私有物品、私有查看结果与日志。
- 原令牌重连、错误/截断令牌拒绝。
- 重启后的 actionId 幂等与冲突。
- 写库失败时的内存回滚和 Socket 成功/广播抑制。
- 损坏 JSON、未知状态版本和原文件保留。
- 访客初始物品选择的顺序、当前选择者、已选卡和剩余卡在 SQLite 重启后恢复。
- 真实 Socket.IO 创建、加入、开局、操作、关闭服务、重建服务、重连并继续操作。

## 启动

开发：

```powershell
cd "D:\app\HakoOnna-digital"
npm run dev
```

生产构建后：

```powershell
cd "D:\app\HakoOnna-digital"
npm run build
npm start
```
