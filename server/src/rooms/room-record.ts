import type {
  PlayerRole,
  RoomStatus,
  VisitorItemPoolMode,
} from "@hako/shared";

import type { BoardState } from "../game/board.ts";
import type { PowerState } from "../game/powers.ts";
import type { StoryState } from "../game/story.ts";
import type { NoiseGameState } from "../rules/noise.ts";

export interface PlayerRecord {
  id: string;
  displayName: string;
  reconnectToken: string;
  role: PlayerRole;
  connected: boolean;
  socketId: string | null;
  joinedAt: number;
}

/**
 * 运行时权威记录。
 *
 * connected/socketId 只是单进程内的传输状态，不会写入 SQLite。
 * 其余字段均由持久化仓储保存，或者可从玩家、事件、动作表恢复。
 */
export interface RoomRecord {
  code: string;
  hostPlayerId: string;
  status: RoomStatus;
  revision: number;
  visitorItemPoolMode: VisitorItemPoolMode;
  players: PlayerRecord[];
  game: NoiseGameState | null;
  board: BoardState | null;
  story: StoryState | null;
  powers: PowerState | null;
  processedActions: Record<string, string>;
  eventLog: string[];
  createdAt: number;
  updatedAt: number;
}
