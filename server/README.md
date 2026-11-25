# 《箱女》服务器

当前实现 Fastify、Socket.IO、房间快照和官方第 4 版替代杂音卡规则。

## 环境

- Node.js 24 或更高版本。
- 在项目根目录运行 `npm install`。

## 测试

```powershell
cd "D:\app\HakoOnna-digital"
npm test
npm run typecheck
```

## 当前边界

- `src/rules/noise.ts` 维护服务器端真实杂音值、翻卡、取卡、阈值、Time Overdue 和回合切换。
- `publicNoiseView()` 不返回面朝下或已取走卡牌的真实数值。
- 每个动作都必须携带 `actionId`；同一动作重试不会重复翻卡。
- `src/protocol.ts` 使用 Zod 校验房间和动作请求。
- `src/rooms/room-manager.ts` 管理 3–5 人房间、随机角色、快照、权限和个人视图。
- `src/app.ts` 提供 Fastify 健康接口、房间摘要和 Socket.IO 私有事件。
- 房间状态当前仅保存在内存中；服务端重启后不可恢复。
- SQLite、Drizzle、Docker Compose 和 Caddy 尚未接入。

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
