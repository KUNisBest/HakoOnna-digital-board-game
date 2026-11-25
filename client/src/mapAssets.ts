import bathUrl from "../../assets/hako-map-tile-07-bath-room-toilet.svg";
import basementUrl from "../../assets/hako-map-tile-08-basement.svg";
import blueHallUrl from "../../assets/hako-map-tile-03-blue-room-hall-2f.svg";
import diningUrl from "../../assets/hako-map-tile-09-dining.svg";
import hallUrl from "../../assets/hako-map-tile-01-hall-2f.svg";
import kidsUrl from "../../assets/hako-map-tile-06-kids-room.svg";
import livingUrl from "../../assets/hako-map-tile-05-Living.svg";
import storageUrl from "../../assets/hako-map-tile-04-lumber-room-kitchen.svg";
import studyRedUrl from "../../assets/hako-map-tile-02-study-red-room.svg";

const MAP_TILE_ASSETS: Record<string, string> = {
  hall: hallUrl,
  "study-red": studyRedUrl,
  "blue-2f": blueHallUrl,
  bath: bathUrl,
  storage: storageUrl,
  living: livingUrl,
  kids: kidsUrl,
  dining: diningUrl,
  basement: basementUrl,
};

export function mapTileAsset(tileId: string): string | undefined {
  return MAP_TILE_ASSETS[tileId];
}
