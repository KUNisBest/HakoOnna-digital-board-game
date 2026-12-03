import privateHouseRuleUrl from "../../assets/ui/exports/badges/badge-private-house-rule@2x.png";
import hakoRevealedUrl from "../../assets/ui/exports/banners/banner-hako-onna-revealed@2x.png";
import choiceEmptyTileUrl from "../../assets/ui/exports/choices/choice-empty-tile@2x.png";
import choiceOwnStoryTileUrl from "../../assets/ui/exports/choices/choice-own-story-tile@2x.png";
import choiceSkipReplacementUrl from "../../assets/ui/exports/choices/choice-skip-replacement@2x.png";
import discardedItemsUrl from "../../assets/ui/exports/panels/panel-discarded-items-public@2x.png";
import stepCompleteUrl from "../../assets/ui/exports/steps/step-complete@2x.png";
import stepDiaryRewardUrl from "../../assets/ui/exports/steps/step-diary-reward@2x.png";
import stepPortableUrl from "../../assets/ui/exports/steps/step-portable@2x.png";
import stepReplacementUrl from "../../assets/ui/exports/steps/step-replacement@2x.png";
import stepSafeUrl from "../../assets/ui/exports/steps/step-safe@2x.png";
import statusConfirmedUrl from "../../assets/ui/exports/status/status-confirmed@2x.png";
import statusCurrentActorUrl from "../../assets/ui/exports/status/status-current-actor@2x.png";
import statusDisconnectedWaitingUrl from "../../assets/ui/exports/status/status-disconnected-waiting@2x.png";
import statusLegalTargetUrl from "../../assets/ui/exports/status/status-legal-target@2x.png";
import statusP08BoundUrl from "../../assets/ui/exports/status/status-p08-bound@2x.png";
import statusP08MaryStolenUrl from "../../assets/ui/exports/status/status-p08-mary-stolen@2x.png";
import statusP08RecipientDeadUrl from "../../assets/ui/exports/status/status-p08-recipient-dead@2x.png";
import statusP08ReturnedUrl from "../../assets/ui/exports/status/status-p08-returned-to-hako-hand@2x.png";
import statusP10ActiveUrl from "../../assets/ui/exports/status/status-p10-active@2x.png";
import statusP10AlreadyReachedUrl from "../../assets/ui/exports/status/status-p10-already-reached@2x.png";
import statusP10CompleteUrl from "../../assets/ui/exports/status/status-p10-complete@2x.png";
import statusP10InactiveUrl from "../../assets/ui/exports/status/status-p10-inactive@2x.png";
import statusPrivateResultUrl from "../../assets/ui/exports/status/status-private-result@2x.png";
import statusPublicResultUrl from "../../assets/ui/exports/status/status-public-result@2x.png";
import statusUnavailableUrl from "../../assets/ui/exports/status/status-unavailable@2x.png";
import statusWaitingForPlayerUrl from "../../assets/ui/exports/status/status-waiting-for-player@2x.png";

export type UiAssetId =
  | "badge-private-house-rule"
  | "step-safe"
  | "step-diary-reward"
  | "step-portable"
  | "step-replacement"
  | "step-complete"
  | "choice-empty-tile"
  | "choice-own-story-tile"
  | "choice-skip-replacement"
  | "banner-hako-onna-revealed"
  | "panel-discarded-items-public"
  | "status-p10-inactive"
  | "status-p10-active"
  | "status-p10-complete"
  | "status-p10-already-reached"
  | "status-p08-bound"
  | "status-p08-mary-stolen"
  | "status-p08-recipient-dead"
  | "status-p08-returned-to-hako-hand"
  | "status-current-actor"
  | "status-waiting-for-player"
  | "status-disconnected-waiting"
  | "status-legal-target"
  | "status-unavailable"
  | "status-confirmed"
  | "status-private-result"
  | "status-public-result";

export const UI_ASSET_PATHS = Object.freeze({
  "badge-private-house-rule":
    "assets/ui/exports/badges/badge-private-house-rule@2x.png",
  "step-safe": "assets/ui/exports/steps/step-safe@2x.png",
  "step-diary-reward":
    "assets/ui/exports/steps/step-diary-reward@2x.png",
  "step-portable": "assets/ui/exports/steps/step-portable@2x.png",
  "step-replacement":
    "assets/ui/exports/steps/step-replacement@2x.png",
  "step-complete": "assets/ui/exports/steps/step-complete@2x.png",
  "choice-empty-tile":
    "assets/ui/exports/choices/choice-empty-tile@2x.png",
  "choice-own-story-tile":
    "assets/ui/exports/choices/choice-own-story-tile@2x.png",
  "choice-skip-replacement":
    "assets/ui/exports/choices/choice-skip-replacement@2x.png",
  "banner-hako-onna-revealed":
    "assets/ui/exports/banners/banner-hako-onna-revealed@2x.png",
  "panel-discarded-items-public":
    "assets/ui/exports/panels/panel-discarded-items-public@2x.png",
  "status-p10-inactive":
    "assets/ui/exports/status/status-p10-inactive@2x.png",
  "status-p10-active":
    "assets/ui/exports/status/status-p10-active@2x.png",
  "status-p10-complete":
    "assets/ui/exports/status/status-p10-complete@2x.png",
  "status-p10-already-reached":
    "assets/ui/exports/status/status-p10-already-reached@2x.png",
  "status-p08-bound":
    "assets/ui/exports/status/status-p08-bound@2x.png",
  "status-p08-mary-stolen":
    "assets/ui/exports/status/status-p08-mary-stolen@2x.png",
  "status-p08-recipient-dead":
    "assets/ui/exports/status/status-p08-recipient-dead@2x.png",
  "status-p08-returned-to-hako-hand":
    "assets/ui/exports/status/status-p08-returned-to-hako-hand@2x.png",
  "status-current-actor":
    "assets/ui/exports/status/status-current-actor@2x.png",
  "status-waiting-for-player":
    "assets/ui/exports/status/status-waiting-for-player@2x.png",
  "status-disconnected-waiting":
    "assets/ui/exports/status/status-disconnected-waiting@2x.png",
  "status-legal-target":
    "assets/ui/exports/status/status-legal-target@2x.png",
  "status-unavailable":
    "assets/ui/exports/status/status-unavailable@2x.png",
  "status-confirmed":
    "assets/ui/exports/status/status-confirmed@2x.png",
  "status-private-result":
    "assets/ui/exports/status/status-private-result@2x.png",
  "status-public-result":
    "assets/ui/exports/status/status-public-result@2x.png",
} satisfies Record<UiAssetId, string>);

const UI_ASSET_URLS: Readonly<Record<UiAssetId, string>> = Object.freeze({
  "badge-private-house-rule": privateHouseRuleUrl,
  "step-safe": stepSafeUrl,
  "step-diary-reward": stepDiaryRewardUrl,
  "step-portable": stepPortableUrl,
  "step-replacement": stepReplacementUrl,
  "step-complete": stepCompleteUrl,
  "choice-empty-tile": choiceEmptyTileUrl,
  "choice-own-story-tile": choiceOwnStoryTileUrl,
  "choice-skip-replacement": choiceSkipReplacementUrl,
  "banner-hako-onna-revealed": hakoRevealedUrl,
  "panel-discarded-items-public": discardedItemsUrl,
  "status-p10-inactive": statusP10InactiveUrl,
  "status-p10-active": statusP10ActiveUrl,
  "status-p10-complete": statusP10CompleteUrl,
  "status-p10-already-reached": statusP10AlreadyReachedUrl,
  "status-p08-bound": statusP08BoundUrl,
  "status-p08-mary-stolen": statusP08MaryStolenUrl,
  "status-p08-recipient-dead": statusP08RecipientDeadUrl,
  "status-p08-returned-to-hako-hand": statusP08ReturnedUrl,
  "status-current-actor": statusCurrentActorUrl,
  "status-waiting-for-player": statusWaitingForPlayerUrl,
  "status-disconnected-waiting": statusDisconnectedWaitingUrl,
  "status-legal-target": statusLegalTargetUrl,
  "status-unavailable": statusUnavailableUrl,
  "status-confirmed": statusConfirmedUrl,
  "status-private-result": statusPrivateResultUrl,
  "status-public-result": statusPublicResultUrl,
});

const UI_ASSET_LABELS: Readonly<Record<UiAssetId, string>> = Object.freeze({
  "badge-private-house-rule": "私人房规",
  "step-safe": "Safe 组合步骤",
  "step-diary-reward": "V13 Diary 奖励步骤",
  "step-portable": "Portable 拿取步骤",
  "step-replacement": "空暗格补位步骤",
  "step-complete": "Peek 链完成",
  "choice-empty-tile": "使用 Empty 补位",
  "choice-own-story-tile": "使用自有故事板块补位",
  "choice-skip-replacement": "明确不补位",
  "banner-hako-onna-revealed": "箱女公开揭示",
  "panel-discarded-items-public": "公开移出物品",
  "status-p10-inactive": "P10 尚未使用",
  "status-p10-active": "P10 持续生效",
  "status-p10-complete": "P10 已完成",
  "status-p10-already-reached": "P10 激活时已有人到达",
  "status-p08-bound": "P08 绑定生效",
  "status-p08-mary-stolen": "Mary 已被抢走，P08 仍绑定",
  "status-p08-recipient-dead": "P08 接收者已死亡",
  "status-p08-returned-to-hako-hand": "P08 已返回箱女手牌",
  "status-current-actor": "当前行动者",
  "status-waiting-for-player": "等待玩家操作",
  "status-disconnected-waiting": "等待玩家重连",
  "status-legal-target": "当前合法目标",
  "status-unavailable": "当前不可用",
  "status-confirmed": "服务器已确认",
  "status-private-result": "仅你可见的结果",
  "status-public-result": "公开结果",
});

export function uiAsset(id: UiAssetId): string {
  return UI_ASSET_URLS[id];
}

export function uiAssetLabel(id: UiAssetId): string {
  return UI_ASSET_LABELS[id];
}

export function p10StatusUiAsset(state: {
  status: "inactive" | "active" | "complete";
  usedThisGame: boolean;
  completedAtActivation: boolean;
}): UiAssetId {
  if (state.completedAtActivation) {
    return "status-p10-already-reached";
  }
  if (state.status === "active") {
    return "status-p10-active";
  }
  if (state.status === "complete") {
    return "status-p10-complete";
  }
  return "status-p10-inactive";
}

export function p08BindingUiAsset(binding: {
  status: string;
  maryLinkStatus: "held" | "stolen";
} | null | undefined): UiAssetId | null {
  if (binding?.status !== "active") {
    return null;
  }
  return binding.maryLinkStatus === "stolen"
    ? "status-p08-mary-stolen"
    : "status-p08-bound";
}

export function p08InterruptUiAsset(result: {
  outcome: "bound" | "nothing-happened";
  cardLocation: "recipient" | "hand";
}): UiAssetId {
  if (result.cardLocation === "hand") {
    return "status-p08-returned-to-hako-hand";
  }
  return "status-p08-bound";
}
