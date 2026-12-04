import smartphoneUrl from "../../assets/cards/exports/card-V01-1440x2160.png";
import dowsingRodUrl from "../../assets/cards/exports/card-V02-1440x2160.png";
import ouijaBoardUrl from "../../assets/cards/exports/card-V03-1440x2160.png";
import cameraUrl from "../../assets/cards/exports/card-V04-1440x2160.png";
import flashlightUrl from "../../assets/cards/exports/card-V05-1440x2160.png";
import crowbarUrl from "../../assets/cards/exports/card-V06-1440x2160.png";
import letterFromBlackDreamUrl from "../../assets/cards/exports/card-V07-1440x2160.png";
import walkieTalkieUrl from "../../assets/cards/exports/card-V08-1440x2160.png";
import ventriloquistDollUrl from "../../assets/cards/exports/card-V10-1440x2160.png";
import suitcaseUrl from "../../assets/cards/exports/card-V11-1440x2160.png";
import infraredGogglesUrl from "../../assets/cards/exports/card-V13-1440x2160.png";
import visitorItemBackUrl from "../../assets/cards/exports/card-BACK-VISITOR-ITEM-1440x2160.png";
import p01Url from "../../assets/cards/exports/card-P01-1440x2160.png";
import p02Url from "../../assets/cards/exports/card-P02-1440x2160.png";
import p03Url from "../../assets/cards/exports/card-P03-1440x2160.png";
import p04Url from "../../assets/cards/exports/card-P04-1440x2160.png";
import p05Url from "../../assets/cards/exports/card-P05-1440x2160.png";
import p06Url from "../../assets/cards/exports/card-P06-1440x2160.png";
import p07Url from "../../assets/cards/exports/card-P07-1440x2160.png";
import p08Url from "../../assets/cards/exports/card-P08-1440x2160.png";
import p09Url from "../../assets/cards/exports/card-P09-1440x2160.png";
import p10Url from "../../assets/cards/exports/card-P10-1440x2160.png";
import timeOfDespairUrl from "../../assets/cards/exports/card-T01-1440x2160.png";
import { optimizedCardThumbnail } from "./optimizedImageAssets.generated.ts";

const VISITOR_ITEM_URLS: Readonly<Record<string, string>> = Object.freeze({
  V01: smartphoneUrl,
  V02: dowsingRodUrl,
  V03: ouijaBoardUrl,
  V04: cameraUrl,
  V05: flashlightUrl,
  V06: crowbarUrl,
  V07: letterFromBlackDreamUrl,
  V08: walkieTalkieUrl,
  V10: ventriloquistDollUrl,
  V11: suitcaseUrl,
  V13: infraredGogglesUrl,
});

const POWER_URLS: Readonly<Record<string, string>> = Object.freeze({
  P01: p01Url,
  P02: p02Url,
  P03: p03Url,
  P04: p04Url,
  P05: p05Url,
  P06: p06Url,
  P07: p07Url,
  P08: p08Url,
  P09: p09Url,
  P10: p10Url,
  T01: timeOfDespairUrl,
});

export function visitorItemCardAsset(cardId: string): string | undefined {
  return VISITOR_ITEM_URLS[cardId];
}

export function visitorItemCardBackAsset(): string {
  return visitorItemBackUrl;
}

export function visiblePowerCardAsset(cardId: string): string | undefined {
  return POWER_URLS[cardId];
}

export function visitorItemCardThumbnailAsset(
  cardId: string,
): string | undefined {
  return optimizedCardThumbnail(cardId);
}

export function visitorItemCardBackThumbnailAsset(): string | undefined {
  return optimizedCardThumbnail("BACK");
}

export function visiblePowerCardThumbnailAsset(
  cardId: string,
): string | undefined {
  return optimizedCardThumbnail(cardId);
}
