import { sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
} from "drizzle-orm/sqlite-core";

import { ROOM_STATE_FORMAT_VERSION } from "./state-format.ts";

export const rooms = sqliteTable(
  "rooms",
  {
    code: text("code").primaryKey(),
    hostPlayerId: text("host_player_id").notNull(),
    status: text("status", {
      enum: ["lobby", "setup", "playing"],
    }).notNull(),
    revision: integer("revision").notNull(),
    stateVersion: integer("state_version")
      .notNull()
      .default(ROOM_STATE_FORMAT_VERSION),
    stateJson: text("state_json").notNull(),
    stateChecksum: text("state_checksum").notNull(),
    createdAt: integer("created_at").notNull(),
    updatedAt: integer("updated_at").notNull(),
  },
  (table) => [
    check("rooms_revision_non_negative", sql`${table.revision} >= 0`),
    check(
      "rooms_state_version_positive",
      sql`${table.stateVersion} >= 1`,
    ),
  ],
);

export const players = sqliteTable(
  "players",
  {
    roomCode: text("room_code")
      .notNull()
      .references(() => rooms.code, { onDelete: "cascade" }),
    playerId: text("player_id").notNull(),
    displayName: text("display_name").notNull(),
    reconnectToken: text("reconnect_token").notNull(),
    role: text("role", {
      enum: ["unassigned", "hako-onna", "visitor", "hakobito"],
    }).notNull(),
    joinedAt: integer("joined_at").notNull(),
    seatOrder: integer("seat_order").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.roomCode, table.playerId] }),
    index("players_room_seat_idx").on(table.roomCode, table.seatOrder),
  ],
);

export const eventLog = sqliteTable(
  "event_log",
  {
    roomCode: text("room_code")
      .notNull()
      .references(() => rooms.code, { onDelete: "cascade" }),
    sequence: integer("sequence").notNull(),
    message: text("message").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.roomCode, table.sequence] }),
  ],
);

export const processedActions = sqliteTable(
  "processed_actions",
  {
    roomCode: text("room_code")
      .notNull()
      .references(() => rooms.code, { onDelete: "cascade" }),
    actionId: text("action_id").notNull(),
    signature: text("signature").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.roomCode, table.actionId] }),
  ],
);

export type RoomRow = typeof rooms.$inferSelect;
export type PlayerRow = typeof players.$inferSelect;
export type EventLogRow = typeof eventLog.$inferSelect;
export type ProcessedActionRow = typeof processedActions.$inferSelect;
