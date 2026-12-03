import type {
  PowerInterruptEnemyView,
  PowerInterruptResultView,
  PowerInterruptVictimView,
} from "@hako/shared";

import { roomName, type BoardState } from "./board.ts";
import {
  returnP08BindingToHand,
  unlockedPowerIdsFromDiary,
  type PowerState,
} from "./powers.ts";
import {
  createHakobitoFromDeath,
  discardCarriedTiles,
  discardVisitorItemCards,
  reconcileP08Binding,
  storyTileSnapshot,
  type PowerInterruptState,
  type StoryState,
} from "./story.ts";
import {
  eliminateVisitors,
  type NoiseGameState,
} from "../rules/noise.ts";

const HAKO_TILE_ID = "ST-HAKO-01";

interface VictimPlan {
  playerId: string;
  causingEnemyTileIds: string[];
  deathShadowId: string;
}

interface P05InterruptPlan {
  unlockedPowerCount: number;
  victims: VictimPlan[];
  revealedEnemies: PowerInterruptEnemyView[];
}

export interface P05InterruptResolution {
  game: NoiseGameState;
  board: BoardState;
  story: StoryState;
  powers: PowerState;
  result: PowerInterruptResultView;
  victimPlayerIds: string[];
}

/**
 * P05 是 Made Noise 的自动中断，不是 POWER_ACTIVATE。
 * 本函数在服务器副本上一次性完成触发、目标锁定、死亡转换和公开结果。
 */
export function resolveP05PowerInterrupt(args: {
  game: NoiseGameState;
  board: BoardState;
  story: StoryState;
  powers: PowerState;
  resolvedByActionId: string;
}): P05InterruptResolution | null {
  const { game, powers } = args;
  if (
    game.phase !== "FIRE_EXTINGUISHER_RESPONSE" ||
    game.pendingTrigger !== "made-noise" ||
    !isP05Set(powers)
  ) {
    return null;
  }

  const nextGame = structuredClone(game);
  const nextBoard = structuredClone(args.board);
  const nextStory = structuredClone(args.story);
  let nextPowers = structuredClone(args.powers);
  const plan = createP05Plan(
    nextBoard,
    nextStory,
    nextGame,
    unlockedPowerIdsFromDiary(nextStory.diaryTiles).length,
  );
  const pending: PowerInterruptState = {
    kind: "P05_IMMEDIATELY_BEHIND_YOU",
    sourceEvent: "made-noise",
    status: "pending",
    triggerPlayerId:
      nextGame.visitorOrder[nextGame.currentVisitorIndex] ?? "",
    unlockedPowerCount: plan.unlockedPowerCount,
    victimPlayerIds: plan.victims.map((victim) => victim.playerId),
    revealedEnemyTileIds: plan.revealedEnemies.map(
      (enemy) => enemy.tile.id,
    ),
    resolvedByActionId: null,
    result: null,
  };
  nextStory.powerInterrupt = pending;

  const victimViews: PowerInterruptVictimView[] = [];
  for (const victim of plan.victims) {
    const discardedTiles = discardCarriedTiles(nextStory, victim.playerId);
    const discardedVisitorItemCards = discardVisitorItemCards(
      nextStory,
      victim.playerId,
    );
    const hakobito = createHakobitoFromDeath(
      nextBoard,
      nextStory,
      victim.playerId,
      victim.deathShadowId,
    );
    delete nextBoard.positions[victim.playerId];
    victimViews.push({
      playerId: victim.playerId,
      discardedTiles,
      discardedVisitorItemCards,
      hakobitoTileId: hakobito.tileId,
      causingEnemyTileIds: [...victim.causingEnemyTileIds],
    });
  }

  const resolvedGame =
    plan.victims.length > 0
      ? eliminateVisitors(
          nextGame,
          plan.victims.map((victim) => victim.playerId),
        )
      : nextGame;
  if (reconcileP08Binding(nextStory, resolvedGame.visitorOrder)) {
    nextPowers = returnP08BindingToHand(nextPowers);
  }
  const result: PowerInterruptResultView = {
    kind: "P05_IMMEDIATELY_BEHIND_YOU",
    officialName: "I'm Behind You",
    sourceEvent: "made-noise",
    status: "resolved",
    unlockedPowerCount: plan.unlockedPowerCount,
    victimPlayerIds: victimViews.map((victim) => victim.playerId),
    victims: victimViews,
    revealedEnemies: plan.revealedEnemies,
    revealedEnemyTileIds: plan.revealedEnemies.map(
      (enemy) => enemy.tile.id,
    ),
    winner: resolvedGame.winner,
    message:
      victimViews.length > 0
        ? `I'm Behind You 已触发：${victimViews.length} 名访客死亡并转为 Hakobito。公开的敌人板块已按规则重新翻回背面。`
        : "I'm Behind You 已触发，但没有访客与箱女或符合条件的 Hakobito 同房；敌人板块未公开。",
  };
  nextStory.powerInterrupt = {
    ...pending,
    status: "resolved",
    resolvedByActionId: args.resolvedByActionId,
    result,
  };

  return {
    game: resolvedGame,
    board: nextBoard,
    story: nextStory,
    powers: nextPowers,
    result,
    victimPlayerIds: result.victimPlayerIds,
  };
}

export function createP05Plan(
  board: BoardState,
  story: StoryState,
  game: NoiseGameState,
  unlockedPowerCount: number,
): P05InterruptPlan {
  if (!board.hakoRoomId || !story.hakoShadowId) {
    throw new Error("P05 requires an established Hako Onna position.");
  }
  const hakoRoomId = board.hakoRoomId;
  const hakoShadowId = story.hakoShadowId;
  const hakobitoRecords = Object.values(story.hakobitoByPlayer).filter(
    (record) => record.status === "active",
  );
  const victimPlans: VictimPlan[] = [];

  for (const playerId of game.visitorOrder) {
    const visitorRoomId = board.positions[playerId];
    if (!visitorRoomId) {
      continue;
    }
    const causingEnemyTileIds: string[] = [];
    let deathShadowId: string | null = null;
    if (visitorRoomId === hakoRoomId) {
      causingEnemyTileIds.push(HAKO_TILE_ID);
      deathShadowId = hakoShadowId;
    }
    if (unlockedPowerCount >= 8) {
      for (const hakobito of hakobitoRecords) {
        if (hakobito.roomId === visitorRoomId) {
          causingEnemyTileIds.push(hakobito.tileId);
          deathShadowId ??= hakobito.shadowId;
        }
      }
    }
    if (deathShadowId) {
      victimPlans.push({
        playerId,
        causingEnemyTileIds: [...new Set(causingEnemyTileIds)],
        deathShadowId,
      });
    }
  }

  const revealedEnemies: PowerInterruptEnemyView[] = [];
  const hakoVictims = victimPlans
    .filter((victim) => victim.causingEnemyTileIds.includes(HAKO_TILE_ID))
    .map((victim) => victim.playerId);
  if (hakoVictims.length > 0) {
    revealedEnemies.push(
      enemyView(HAKO_TILE_ID, hakoRoomId, hakoVictims),
    );
  }
  if (unlockedPowerCount >= 8) {
    for (const hakobito of hakobitoRecords) {
      const victims = victimPlans
        .filter((victim) =>
          victim.causingEnemyTileIds.includes(hakobito.tileId),
        )
        .map((victim) => victim.playerId);
      if (victims.length > 0) {
        revealedEnemies.push(
          enemyView(hakobito.tileId, hakobito.roomId, victims),
        );
      }
    }
  }

  return {
    unlockedPowerCount,
    victims: victimPlans,
    revealedEnemies,
  };
}

function isP05Set(powers: PowerState): boolean {
  return (
    powers.setPowers.left === "P05" ||
    powers.setPowers.right === "P05"
  );
}

function enemyView(
  tileId: string,
  roomId: string,
  victimPlayerIds: string[],
): PowerInterruptEnemyView {
  return {
    tile: storyTileSnapshot(tileId),
    roomId,
    roomName: roomName(roomId),
    victimPlayerIds: [...victimPlayerIds],
  };
}
