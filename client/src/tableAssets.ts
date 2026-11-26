import boardB01Url from "../../assets/boards/exports/B01-hako-onna-board-front.png";
import boardB02Url from "../../assets/boards/exports/B02-hako-onna-summary-front.png";
import boardB03Url from "../../assets/boards/exports/B03-safe-board-front.png";
import boardB04Url from "../../assets/boards/exports/B04-visitor-summary-white-front.png";
import boardB05Url from "../../assets/boards/exports/B05-visitor-summary-yellow-front.png";
import boardB06Url from "../../assets/boards/exports/B06-visitor-summary-green-front.png";
import boardB07Url from "../../assets/boards/exports/B07-visitor-summary-blue-front.png";
import currentPlayerMarkerUrl from "../../assets/markers/exports/M06-current-player-marker.png";
import doorBarrierUrl from "../../assets/markers/exports/M01-door-barrier.png";
import locationMarkerUrl from "../../assets/markers/exports/M07-location-status-marker.png";
import visitorBlueUrl from "../../assets/markers/exports/M05-visitor-pawn-blue.png";
import visitorGreenUrl from "../../assets/markers/exports/M04-visitor-pawn-green.png";
import visitorWhiteUrl from "../../assets/markers/exports/M02-visitor-pawn-white.png";
import visitorYellowUrl from "../../assets/markers/exports/M03-visitor-pawn-yellow.png";

export interface TableAssetReference {
  id: string;
  label: string;
  note: string;
  src: string;
}

export const BOARD_ASSET_REFERENCES: readonly TableAssetReference[] = [
  {
    id: "B01",
    label: "Hako Onna board",
    note: "WEAKNESS · STOLEN ITEMS · LOCATION",
    src: boardB01Url,
  },
  {
    id: "B02",
    label: "Hako Onna Summary",
    note: "Important items and Hako Onna turn order",
    src: boardB02Url,
  },
  {
    id: "B03",
    label: "Safe board",
    note: "Combination and Key Ring reference",
    src: boardB03Url,
  },
  {
    id: "B04",
    label: "Visitor Summary · white",
    note: "Internal color variant",
    src: boardB04Url,
  },
  {
    id: "B05",
    label: "Visitor Summary · yellow",
    note: "Internal color variant",
    src: boardB05Url,
  },
  {
    id: "B06",
    label: "Visitor Summary · green",
    note: "Internal color variant",
    src: boardB06Url,
  },
  {
    id: "B07",
    label: "Visitor Summary · blue",
    note: "Internal color variant",
    src: boardB07Url,
  },
];

export const MARKER_ASSET_REFERENCES: readonly TableAssetReference[] = [
  {
    id: "M01",
    label: "Door Barrier",
    note: "Blocked door overlay",
    src: doorBarrierUrl,
  },
  {
    id: "M02",
    label: "Visitor Pawn · white",
    note: "Internal color variant",
    src: visitorWhiteUrl,
  },
  {
    id: "M03",
    label: "Visitor Pawn · yellow",
    note: "Internal color variant",
    src: visitorYellowUrl,
  },
  {
    id: "M04",
    label: "Visitor Pawn · green",
    note: "Internal color variant",
    src: visitorGreenUrl,
  },
  {
    id: "M05",
    label: "Visitor Pawn · blue",
    note: "Internal color variant",
    src: visitorBlueUrl,
  },
  {
    id: "M06",
    label: "Current Player",
    note: "Server-selected actor indicator",
    src: currentPlayerMarkerUrl,
  },
  {
    id: "M07",
    label: "LOCATION",
    note: "Displaced-tile status legend",
    src: locationMarkerUrl,
  },
];

export const VISITOR_PAWN_ASSETS = [
  visitorWhiteUrl,
  visitorYellowUrl,
  visitorGreenUrl,
  visitorBlueUrl,
] as const;

export const CURRENT_PLAYER_MARKER_ASSET = currentPlayerMarkerUrl;

export function visitorPawnAssetFor(
  playerId: string,
  visitorIds: readonly string[],
): string | undefined {
  const index = visitorIds.indexOf(playerId);
  return index < 0 ? undefined : VISITOR_PAWN_ASSETS[index % 4];
}
