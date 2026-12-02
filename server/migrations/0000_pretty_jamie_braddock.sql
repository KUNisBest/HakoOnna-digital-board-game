CREATE TABLE `event_log` (
	`room_code` text NOT NULL,
	`sequence` integer NOT NULL,
	`message` text NOT NULL,
	PRIMARY KEY(`room_code`, `sequence`),
	FOREIGN KEY (`room_code`) REFERENCES `rooms`(`code`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `players` (
	`room_code` text NOT NULL,
	`player_id` text NOT NULL,
	`display_name` text NOT NULL,
	`reconnect_token` text NOT NULL,
	`role` text NOT NULL,
	`joined_at` integer NOT NULL,
	`seat_order` integer NOT NULL,
	PRIMARY KEY(`room_code`, `player_id`),
	FOREIGN KEY (`room_code`) REFERENCES `rooms`(`code`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `players_room_seat_idx` ON `players` (`room_code`,`seat_order`);--> statement-breakpoint
CREATE TABLE `processed_actions` (
	`room_code` text NOT NULL,
	`action_id` text NOT NULL,
	`signature` text NOT NULL,
	PRIMARY KEY(`room_code`, `action_id`),
	FOREIGN KEY (`room_code`) REFERENCES `rooms`(`code`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `rooms` (
	`code` text PRIMARY KEY NOT NULL,
	`host_player_id` text NOT NULL,
	`status` text NOT NULL,
	`revision` integer NOT NULL,
	`state_version` integer DEFAULT 1 NOT NULL,
	`state_json` text NOT NULL,
	`state_checksum` text NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT "rooms_revision_non_negative" CHECK("rooms"."revision" >= 0),
	CONSTRAINT "rooms_state_version_positive" CHECK("rooms"."state_version" >= 1)
);
