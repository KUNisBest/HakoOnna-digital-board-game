# 《箱女》私人联机原型

基于 WizKids 英文第 4 版资料的私人 2D 网页版。当前稳定阶段是 Fastify + Socket.IO 房间服务与可操作的 3×2 杂音卡桌面；普通卡、故事板块和完整地图尚未接入。

## 环境

- Node.js 24
- npm 11

## 安装

```powershell
cd "D:\app\HakoOnna-digital"
npm install
```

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

## 验证

```powershell
npm test
npm run typecheck
npm run build
```

## 当前边界

- 房间和游戏快照只保存在内存中，服务端重启后房间消失。
- 三名玩家可开局：服务器随机分配 1 名箱女和 2 名访客；最多 5 名玩家。
- 已实现刷新或网络恢复后的席位重连，凭据保存在浏览器本地存储。
- 已实现杂音翻卡、取牌跳过、公开总和 11、Time Overdue、箱女回合结束重置和 `actionId` 幂等。
- 每个玩家的快照包含自己的身份与权限；非当前行动者不会收到可执行动作列表。
- 普通卡原文未补齐，因此未实现地图移动、暗格、物品、日记、箱女能力或完整胜负流程。
- SQLite、Drizzle、Docker Compose、Caddy 和持久化房间尚未接入。

官方资料与美术仅用于私人项目，不得公开传播或用于商业化。
