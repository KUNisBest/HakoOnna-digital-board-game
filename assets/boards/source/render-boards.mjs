import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const BOARD_ROOT = path.resolve(SCRIPT_DIR, "..");
const PROJECT_ROOT = path.resolve(BOARD_ROOT, "../..");
const EXPORT_SCALE = 1.5;
const OUTER_GUTTER = 24;
const CORNER_RADIUS = 42;
const SAFE_MARGIN = 64;

const COLORS = {
  ink: "#171514",
  charcoal: "#25211F",
  paper: "#D7C9B0",
  paperLight: "#E8DDC8",
  brass: "#9A7747",
  brassLight: "#C4A76B",
  blood: "#8E2027",
  bloodDark: "#5A171B",
  smoke: "#6B6258",
  whiteVariant: "#D5D0C2",
  yellowVariant: "#C9A348",
  greenVariant: "#6F8B70",
  blueVariant: "#4A8099",
};

const FONT_DISPLAY = "Georgia, 'Palatino Linotype', 'Times New Roman', serif";
const FONT_UI = "'Bahnschrift SemiCondensed', 'Arial Narrow', 'Microsoft YaHei', sans-serif";

const LANDSCAPE_CANVAS = { width: 1600, height: 1000 };
const PORTRAIT_CANVAS = { width: 1200, height: 1800 };

const VISITOR_VARIANTS = [
  {
    id: "B04",
    officialName: "Visitor Summary",
    variant: "white",
    accent: COLORS.whiteVariant,
    dark: "#8C877C",
  },
  {
    id: "B05",
    officialName: "Visitor Summary",
    variant: "yellow",
    accent: COLORS.yellowVariant,
    dark: "#84671F",
  },
  {
    id: "B06",
    officialName: "Visitor Summary",
    variant: "green",
    accent: COLORS.greenVariant,
    dark: "#415943",
  },
  {
    id: "B07",
    officialName: "Visitor Summary",
    variant: "blue",
    accent: COLORS.blueVariant,
    dark: "#285A70",
  },
];

function xmlEscape(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function ensureDir(relativePath) {
  mkdirSync(path.join(BOARD_ROOT, relativePath), { recursive: true });
}

function writeText(relativePath, content) {
  const absolutePath = path.join(BOARD_ROOT, relativePath);
  mkdirSync(path.dirname(absolutePath), { recursive: true });
  writeFileSync(absolutePath, content, "utf8");
  return absolutePath;
}

function seededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

function scratches(seed, count, width, height, color = "#E7D8C0", opacity = 0.1) {
  const random = seededRandom(seed);
  return Array.from({ length: count }, () => {
    const x1 = 48 + random() * (width - 96);
    const y1 = 48 + random() * (height - 96);
    const x2 = Math.max(45, Math.min(width - 45, x1 + (random() - 0.5) * 170));
    const y2 = Math.max(45, Math.min(height - 45, y1 + (random() - 0.5) * 100));
    return `<path d="M${x1.toFixed(1)} ${y1.toFixed(1)}L${x2.toFixed(1)} ${y2.toFixed(1)}" stroke="${color}" stroke-width="${(0.4 + random() * 1.1).toFixed(2)}" opacity="${(opacity * (0.2 + random() * 0.8)).toFixed(3)}"/>`;
  }).join("");
}

function paperFibres(seed, width, height) {
  const random = seededRandom(seed);
  return Array.from({ length: Math.round((width * height) / 26000) }, () => {
    const x = 60 + random() * (width - 120);
    const y = 60 + random() * (height - 120);
    const length = 12 + random() * 56;
    return `<path d="M${x.toFixed(1)} ${y.toFixed(1)}q${(length * 0.4).toFixed(1)} ${(random() * 4 - 2).toFixed(1)} ${length.toFixed(1)} 0" fill="none" stroke="#4B3B2F" stroke-width=".55" opacity="${(0.035 + random() * 0.075).toFixed(3)}"/>`;
  }).join("");
}

function cornerBracket(x, y, rotation, color = COLORS.brass, size = 28) {
  return `<g transform="translate(${x} ${y}) rotate(${rotation})" fill="none" stroke="${color}" stroke-width="2" opacity=".8">
    <path d="M0 ${size}V0H${size}"/>
    <path d="M7 ${size - 7}V7H${size - 7}" opacity=".45"/>
    <circle cx="8" cy="8" r="2" fill="${color}" stroke="none"/>
  </g>`;
}

function defs(seed, width, height, accent) {
  return `<defs>
    <filter id="shadow" x="-12%" y="-12%" width="124%" height="128%">
      <feDropShadow dx="0" dy="10" stdDeviation="12" flood-color="#030202" flood-opacity=".78"/>
    </filter>
    <radialGradient id="boardBody" cx=".5" cy=".44" r=".76">
      <stop offset="0" stop-color="#4A3E33"/>
      <stop offset=".46" stop-color="#27221D"/>
      <stop offset="1" stop-color="#0D0B0A"/>
    </radialGradient>
    <radialGradient id="accentHalo" cx=".5" cy=".45" r=".72">
      <stop offset="0" stop-color="${accent}" stop-opacity=".23"/>
      <stop offset=".62" stop-color="${accent}" stop-opacity=".05"/>
      <stop offset="1" stop-color="#000" stop-opacity=".32"/>
    </radialGradient>
    <linearGradient id="slot" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#171310"/>
      <stop offset=".55" stop-color="#0C0A09"/>
      <stop offset="1" stop-color="#211A16"/>
    </linearGradient>
    <linearGradient id="paperPanel" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#D8C9AE"/>
      <stop offset=".5" stop-color="#BFAB8A"/>
      <stop offset="1" stop-color="#8B775B"/>
    </linearGradient>
    <pattern id="woodGrain" width="68" height="34" patternUnits="userSpaceOnUse">
      <path d="M0 8C15 4 23 12 37 8S56 6 68 10M0 24C13 20 27 27 42 23S60 20 68 27" fill="none" stroke="#D2B896" stroke-width=".8" opacity=".07"/>
      <path d="M0 16H68" stroke="#000" stroke-width=".7" opacity=".1"/>
    </pattern>
    <pattern id="hairlineGrid" width="24" height="24" patternUnits="userSpaceOnUse">
      <path d="M24 0H0V24" fill="none" stroke="${COLORS.brass}" stroke-width=".55" opacity=".12"/>
    </pattern>
    <clipPath id="tileClip">
      <rect x="${OUTER_GUTTER}" y="${OUTER_GUTTER}" width="${width - OUTER_GUTTER * 2}" height="${height - OUTER_GUTTER * 2}" rx="${CORNER_RADIUS}"/>
    </clipPath>
    <clipPath id="rectClip">
      <rect x="0" y="0" width="${width}" height="${height}"/>
    </clipPath>
    <filter id="roughEdge" x="-5%" y="-5%" width="110%" height="110%">
      <feTurbulence type="fractalNoise" baseFrequency=".035" numOctaves="2" seed="${seed}" result="noise"/>
      <feDisplacementMap in="SourceGraphic" in2="noise" scale=".7" xChannelSelector="R" yChannelSelector="G"/>
    </filter>
  </defs>`;
}

function baseFrame({ width, height, accent, seed, rounded = true }) {
  const x = rounded ? OUTER_GUTTER : 0;
  const y = rounded ? OUTER_GUTTER : 0;
  const frameWidth = rounded ? width - OUTER_GUTTER * 2 : width;
  const frameHeight = rounded ? height - OUTER_GUTTER * 2 : height;
  const radius = rounded ? CORNER_RADIUS : 0;
  const clip = rounded ? "url(#tileClip)" : "url(#rectClip)";
  return `<g ${rounded ? 'filter="url(#shadow)"' : ""}>
    <rect x="${x}" y="${y}" width="${frameWidth}" height="${frameHeight}" rx="${radius}" fill="#060505" stroke="#030202" stroke-width="4"/>
    <g clip-path="${clip}">
      <rect x="${x + 4}" y="${y + 4}" width="${frameWidth - 8}" height="${frameHeight - 8}" rx="${Math.max(0, radius - 3)}" fill="url(#boardBody)"/>
      <rect x="${x + 4}" y="${y + 4}" width="${frameWidth - 8}" height="${frameHeight - 8}" rx="${Math.max(0, radius - 3)}" fill="url(#accentHalo)"/>
      <rect x="${x + 4}" y="${y + 4}" width="${frameWidth - 8}" height="${frameHeight - 8}" rx="${Math.max(0, radius - 3)}" fill="url(#woodGrain)"/>
      <rect x="${x + 4}" y="${y + 4}" width="${frameWidth - 8}" height="${frameHeight - 8}" rx="${Math.max(0, radius - 3)}" fill="url(#hairlineGrid)"/>
      ${scratches(seed, Math.round((width * height) / 28000), width, height)}
      ${paperFibres(seed + 9, width, height)}
      <rect x="${x + 22}" y="${y + 22}" width="${frameWidth - 44}" height="${frameHeight - 44}" rx="${Math.max(0, radius - 17)}" fill="none" stroke="${accent}" stroke-width="2.2" opacity=".78"/>
      <rect x="${x + 32}" y="${y + 32}" width="${frameWidth - 64}" height="${frameHeight - 64}" rx="${Math.max(0, radius - 24)}" fill="none" stroke="${COLORS.brass}" stroke-width="1" opacity=".48"/>
      ${cornerBracket(x + 40, y + 40, 0, accent)}
      ${cornerBracket(x + frameWidth - 40, y + 40, 90, accent)}
      ${cornerBracket(x + frameWidth - 40, y + frameHeight - 40, 180, accent)}
      ${cornerBracket(x + 40, y + frameHeight - 40, 270, accent)}
    </g>
    <rect x="${x}" y="${y}" width="${frameWidth}" height="${frameHeight}" rx="${radius}" fill="none" stroke="${COLORS.brass}" stroke-width="2"/>
  </g>`;
}

function slotFrame({
  id,
  x,
  y,
  width,
  height,
  label,
  accent = COLORS.brass,
  compact = false,
  stacked = false,
  labelPosition = "bottom",
}) {
  const stackRings = stacked
    ? `<rect x="${x - 11}" y="${y + 8}" width="${width}" height="${height}" rx="8" fill="#100C0A" stroke="${accent}" stroke-width="1" opacity=".32"/>
       <rect x="${x - 6}" y="${y + 4}" width="${width}" height="${height}" rx="8" fill="#100C0A" stroke="${accent}" stroke-width="1.1" opacity=".48"/>`
    : "";
  const labelY = labelPosition === "top" ? y - 17 : y + height + (compact ? 23 : 31);
  return `<g id="${xmlEscape(id)}" data-slot-purpose="tile-placement">
    ${stackRings}
    <rect x="${x}" y="${y}" width="${width}" height="${height}" rx="7" fill="url(#slot)" stroke="${accent}" stroke-width="2.1"/>
    <rect x="${x + 8}" y="${y + 8}" width="${width - 16}" height="${height - 16}" rx="4" fill="none" stroke="${COLORS.paper}" stroke-width=".8" stroke-dasharray="5 6" opacity=".29"/>
    <path d="M${x + 17} ${y + 25}V${y + 17}H${x + 25}M${x + width - 25} ${y + 17}H${x + width - 17}V${y + 25}
      M${x + width - 17} ${y + height - 25}V${y + height - 17}H${x + width - 25}
      M${x + 25} ${y + height - 17}H${x + 17}V${y + height - 25}" fill="none" stroke="${accent}" stroke-width="2" opacity=".7"/>
    <text x="${x + width / 2}" y="${labelY}" text-anchor="middle" fill="${accent}" font-family="${FONT_UI}" font-size="${compact ? 13 : 17}" font-weight="700" letter-spacing="2.2">${xmlEscape(label)}</text>
  </g>`;
}

function ruleLines({ x, y, width, count, gap = 31, color = "#493C31", opacity = 0.32 }) {
  return Array.from({ length: count }, (_, index) => `<path d="M${x} ${y + index * gap}H${x + width}" stroke="${color}" stroke-width="1" opacity="${opacity}"/>`).join("");
}

function miniSeal({ x, y, radius, color, label }) {
  return `<g transform="translate(${x} ${y})">
    <circle r="${radius}" fill="#0B0908" stroke="${color}" stroke-width="2"/>
    <circle r="${radius - 9}" fill="none" stroke="${COLORS.brass}" stroke-width=".8" opacity=".62"/>
    <path d="M0 ${-radius - 12}V${-radius + 10}M0 ${radius - 10}V${radius + 12}M${-radius - 12} 0H${-radius + 10}M${radius - 10} 0H${radius + 12}" stroke="${color}" stroke-width="1.5" opacity=".7"/>
    <text x="0" y="6" text-anchor="middle" fill="${color}" font-family="${FONT_UI}" font-size="${Math.max(11, radius * 0.35)}" font-weight="700" letter-spacing="1.5">${xmlEscape(label)}</text>
  </g>`;
}

function b01Content() {
  const board = { x: 220, y: 100, width: 760, height: 1600 };
  return `
    <g id="layer-board-body">
      <rect x="${board.x}" y="${board.y}" width="${board.width}" height="${board.height}" rx="30" fill="#0B0908" stroke="${COLORS.bloodDark}" stroke-width="4"/>
      <rect x="${board.x + 18}" y="${board.y + 18}" width="${board.width - 36}" height="${board.height - 36}" rx="22" fill="url(#paperPanel)" opacity=".095"/>
      <rect x="${board.x + 28}" y="${board.y + 28}" width="${board.width - 56}" height="${board.height - 56}" rx="18" fill="none" stroke="${COLORS.brass}" stroke-width="1.4" opacity=".65"/>
      <path d="M600 676V1028" stroke="${COLORS.brass}" stroke-width="1" stroke-dasharray="4 9" opacity=".48"/>
      ${miniSeal({ x: 600, y: 804, radius: 112, color: COLORS.blood, label: "H" })}
      <text x="600" y="965" text-anchor="middle" fill="${COLORS.brassLight}" font-family="${FONT_UI}" font-size="12" letter-spacing="4">HAKO ONNA</text>
    </g>
    <g id="layer-slots">
      ${slotFrame({ id: "slot-weakness", x: 295, y: 258, width: 260, height: 260, label: "WEAKNESS", accent: COLORS.blood })}
      ${slotFrame({ id: "slot-stolen-items", x: 645, y: 258, width: 260, height: 260, label: "STOLEN ITEMS" })}
      ${slotFrame({ id: "slot-location", x: 470, y: 1195, width: 260, height: 260, label: "LOCATION", stacked: true })}
    </g>
    <g id="layer-set-power-zones">
      <rect x="62" y="802" width="126" height="196" rx="9" fill="#0B0908" stroke="${COLORS.brass}" stroke-width="1.5" stroke-dasharray="6 5" opacity=".82"/>
      <rect x="1012" y="802" width="126" height="196" rx="9" fill="#0B0908" stroke="${COLORS.brass}" stroke-width="1.5" stroke-dasharray="6 5" opacity=".82"/>
      <text x="125" y="900" text-anchor="middle" fill="${COLORS.brassLight}" font-family="${FONT_UI}" font-size="11" letter-spacing="2" transform="rotate(-90 125 900)">SET POWER</text>
      <text x="1075" y="900" text-anchor="middle" fill="${COLORS.brassLight}" font-family="${FONT_UI}" font-size="11" letter-spacing="2" transform="rotate(90 1075 900)">SET POWER</text>
    </g>
    <g id="layer-title">
      <text x="600" y="92" text-anchor="middle" fill="${COLORS.paperLight}" font-family="${FONT_DISPLAY}" font-size="38" font-weight="700" letter-spacing="7">HAKO ONNA BOARD</text>
      <path d="M290 113H910" stroke="${COLORS.brass}" stroke-width="1.3" opacity=".6"/>
    </g>`;
}

function b01({ rounded = true } = {}) {
  const width = PORTRAIT_CANVAS.width;
  const height = PORTRAIT_CANVAS.height;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%" viewBox="0 0 ${width} ${height}">
    ${defs(101, width, height, COLORS.blood)}
    ${baseFrame({ width, height, accent: COLORS.blood, seed: 101, rounded })}
    ${b01Content()}
  </svg>`;
}

function b02Content() {
  return `
    <g id="layer-header">
      <text x="70" y="86" fill="${COLORS.paperLight}" font-family="${FONT_DISPLAY}" font-size="37" font-weight="700" letter-spacing="5">HAKO ONNA SUMMARY</text>
      <path d="M70 110H1530" stroke="${COLORS.brass}" stroke-width="1.4" opacity=".62"/>
    </g>
    <g id="layer-important-items">
      <rect x="70" y="150" width="690" height="780" rx="16" fill="url(#paperPanel)" opacity=".9" stroke="#68533E" stroke-width="2"/>
      <rect x="82" y="162" width="666" height="756" rx="11" fill="none" stroke="#776047" stroke-width=".9" opacity=".7"/>
      <text x="106" y="207" fill="#38281F" font-family="${FONT_DISPLAY}" font-size="28" font-weight="700" letter-spacing="2">IMPORTANT ITEMS</text>
      <path d="M106 226H724" stroke="#765B40" stroke-width="1.4"/>
      ${["DIARY", "COMBINATION", "SAFE", "KEY RING", "ITEM", "WEAKNESS"].map((label, index) => {
        const col = index % 2;
        const row = Math.floor(index / 2);
        const x = 106 + col * 306;
        const y = 255 + row * 188;
        return `<g class="important-item-row">
          <rect x="${x}" y="${y}" width="274" height="150" rx="8" fill="#15110E" stroke="${COLORS.brass}" stroke-width="1.2" opacity=".9"/>
          <circle cx="${x + 31}" cy="${y + 31}" r="17" fill="none" stroke="${COLORS.brassLight}" stroke-width="1.5"/>
          <text x="${x + 31}" y="${y + 36}" text-anchor="middle" fill="${COLORS.brassLight}" font-family="${FONT_UI}" font-size="11">${String(index + 1).padStart(2, "0")}</text>
          <text x="${x + 60}" y="${y + 38}" fill="${COLORS.paperLight}" font-family="${FONT_UI}" font-size="16" font-weight="700" letter-spacing="2">${label}</text>
          ${ruleLines({ x: x + 22, y: y + 75, width: 230, count: 3, gap: 24, color: COLORS.paper, opacity: 0.16 })}
        </g>`;
      }).join("")}
    </g>
    <g id="layer-hako-turn">
      <rect x="784" y="150" width="746" height="780" rx="16" fill="#17110F" stroke="${COLORS.bloodDark}" stroke-width="2.5"/>
      <rect x="798" y="164" width="718" height="752" rx="10" fill="none" stroke="${COLORS.brass}" stroke-width=".9" opacity=".68"/>
      <text x="828" y="210" fill="${COLORS.paperLight}" font-family="${FONT_DISPLAY}" font-size="31" font-weight="700" letter-spacing="2.6">HAKO ONNA TURN</text>
      <path d="M828 232H1484" stroke="${COLORS.brass}" stroke-width="1.3" opacity=".65"/>
      ${[
        "Scream",
        "Set/Take back a Power",
        "Activate a Power",
        "Move",
      ].map((label, index) => {
        const y = 280 + index * 150;
        return `<g id="turn-step-${index + 1}">
          <text x="834" y="${y + 38}" fill="${COLORS.blood}" font-family="${FONT_DISPLAY}" font-size="45" font-weight="700">${String(index + 1).padStart(2, "0")}</text>
          <path d="M906 ${y + 21}H1462" stroke="${COLORS.brass}" stroke-width="1" opacity=".42"/>
          <text x="920" y="${y + 31}" fill="${COLORS.paperLight}" font-family="${FONT_DISPLAY}" font-size="27" font-weight="700">${xmlEscape(label)}</text>
          ${ruleLines({ x: 920, y: y + 61, width: 531, count: 2, gap: 25, color: COLORS.paper, opacity: 0.12 })}
        </g>`;
      }).join("")}
    </g>`;
}

function b02({ rounded = true } = {}) {
  const width = LANDSCAPE_CANVAS.width;
  const height = LANDSCAPE_CANVAS.height;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%" viewBox="0 0 ${width} ${height}">
    ${defs(202, width, height, COLORS.blood)}
    ${baseFrame({ width, height, accent: COLORS.blood, seed: 202, rounded })}
    ${b02Content()}
  </svg>`;
}

function keyRingMark() {
  return `<g transform="translate(0 0)" fill="none" stroke="${COLORS.paperLight}" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round">
    <circle cx="-38" cy="-20" r="27"/>
    <circle cx="-38" cy="-20" r="15"/>
    <path d="M-10 5L45 60M20 35L42 13M34 49L55 28"/>
    <circle cx="61" cy="76" r="9"/>
    <circle cx="48" cy="89" r="9"/>
  </g>`;
}

function b03Content() {
  return `
    <g id="layer-safe">
      <rect x="58" y="92" width="1484" height="816" rx="18" fill="#35433E" opacity=".55" stroke="#819083" stroke-width="1.3"/>
      <rect x="72" y="106" width="1456" height="788" rx="11" fill="none" stroke="${COLORS.brass}" stroke-width="1.1" opacity=".58"/>
      <text x="96" y="170" fill="${COLORS.paperLight}" font-family="${FONT_DISPLAY}" font-size="72" font-weight="700" letter-spacing="10">SAFE</text>
      <circle cx="1394" cy="146" r="53" fill="#0C0E0D" stroke="${COLORS.brass}" stroke-width="2"/>
      <circle cx="1394" cy="146" r="34" fill="none" stroke="${COLORS.brassLight}" stroke-width="1" stroke-dasharray="4 5" opacity=".62"/>
      <path d="M1394 84V105M1394 187V208M1332 146H1353M1435 146H1456" stroke="${COLORS.brassLight}" stroke-width="3"/>
      <text x="800" y="304" text-anchor="middle" fill="${COLORS.brassLight}" font-family="${FONT_UI}" font-size="16" letter-spacing="6">COMBINATION</text>
      ${slotFrame({ id: "slot-combination-1", x: 438, y: 330, width: 214, height: 214, label: "" })}
      ${slotFrame({ id: "slot-combination-2", x: 693, y: 330, width: 214, height: 214, label: "" })}
      ${slotFrame({ id: "slot-combination-3", x: 948, y: 330, width: 214, height: 214, label: "" })}
      <path d="M800 560V612" stroke="${COLORS.brass}" stroke-width="1.3" opacity=".56"/>
      <g id="slot-key-ring">
        <rect x="642" y="626" width="316" height="204" rx="12" fill="#12100E" stroke="${COLORS.brassLight}" stroke-width="1.8"/>
        <rect x="652" y="636" width="296" height="184" rx="8" fill="none" stroke="${COLORS.paper}" stroke-width=".8" stroke-dasharray="5 6" opacity=".26"/>
        <g transform="translate(800 711) scale(.78)">${keyRingMark()}</g>
        <text x="800" y="797" text-anchor="middle" fill="${COLORS.paperLight}" font-family="${FONT_UI}" font-size="15" font-weight="700" letter-spacing="3">KEY RING</text>
      </g>
    </g>`;
}

function b03({ rounded = true } = {}) {
  const width = LANDSCAPE_CANVAS.width;
  const height = LANDSCAPE_CANVAS.height;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%" viewBox="0 0 ${width} ${height}">
    ${defs(303, width, height, COLORS.brass)}
    ${baseFrame({ width, height, accent: COLORS.brass, seed: 303, rounded })}
    ${b03Content()}
  </svg>`;
}

function visitorPanelContent({ accent, dark }) {
  return `
    <g id="layer-visitor-header">
      <rect x="52" y="48" width="1496" height="8" rx="4" fill="${accent}" opacity=".8"/>
      <text x="72" y="104" fill="${COLORS.paperLight}" font-family="${FONT_DISPLAY}" font-size="36" font-weight="700" letter-spacing="5">VISITORS SUMMARY</text>
      <path d="M72 128H1528" stroke="${accent}" stroke-width="1.4" opacity=".72"/>
      <g transform="translate(1476 96)">
        <circle r="28" fill="#0D0B09" stroke="${accent}" stroke-width="2"/>
        <path d="M0-17L13 10H-13Z" fill="none" stroke="${accent}" stroke-width="2"/>
        <circle r="4" fill="${accent}"/>
      </g>
    </g>
    <g id="layer-left-summary">
      <rect x="70" y="152" width="704" height="784" rx="16" fill="url(#paperPanel)" opacity=".9" stroke="#69563F" stroke-width="2"/>
      <rect x="82" y="164" width="680" height="760" rx="11" fill="none" stroke="#7A634A" stroke-width=".9" opacity=".68"/>
      ${slotFrame({ id: "slot-visitor-noises", x: 102, y: 200, width: 640, height: 242, label: "NOISE", accent: dark, labelPosition: "top" })}
      <g transform="translate(420 381)">
        ${Array.from({ length: 5 }, (_, index) => `<circle cx="${(index - 2) * 74}" cy="0" r="${17 + index * 2}" fill="none" stroke="${accent}" stroke-width="2" opacity="${0.35 + index * 0.1}"/>`).join("")}
        <path d="M-192 0H192" stroke="${COLORS.brass}" stroke-width=".8" opacity=".32"/>
      </g>
      ${slotFrame({ id: "slot-visitor-actions", x: 102, y: 496, width: 640, height: 371, label: "VISITOR ACTIONS", accent: dark, labelPosition: "top" })}
      <text x="130" y="565" fill="#382A20" font-family="${FONT_UI}" font-size="18" font-weight="700" letter-spacing="2.5">MOVE · PEEK · USE AN ITEM</text>
      ${ruleLines({ x: 130, y: 600, width: 584, count: 7, gap: 34, color: "#5F4A36", opacity: 0.31 })}
    </g>
    <g id="layer-victory">
      <rect x="800" y="152" width="730" height="784" rx="16" fill="#15110E" stroke="${dark}" stroke-width="2.2"/>
      <rect x="814" y="166" width="702" height="756" rx="10" fill="none" stroke="${accent}" stroke-width=".9" opacity=".54"/>
      <text x="840" y="211" fill="${COLORS.paperLight}" font-family="${FONT_DISPLAY}" font-size="27" font-weight="700" letter-spacing="2">VISITOR WIN CONDITIONS</text>
      <path d="M840 230H1488" stroke="${accent}" stroke-width="1.2" opacity=".65"/>
      <g id="slot-victory-conditions">
        ${["A", "B", "C"].map((label, index) => {
          const y = 265 + index * 208;
          return `<g>
            <rect x="840" y="${y}" width="648" height="170" rx="9" fill="#0E0B09" stroke="${accent}" stroke-width="1.2"/>
            <text x="866" y="${y + 48}" fill="${accent}" font-family="${FONT_DISPLAY}" font-size="34" font-weight="700">${label}</text>
            ${ruleLines({ x: 866, y: y + 73, width: 595, count: 3, gap: 27, color: COLORS.paper, opacity: 0.18 })}
          </g>`;
        }).join("")}
      </g>
    </g>
    <g id="layer-variant-signature">
      <path d="M54 158H70V930H54Z" fill="${accent}" opacity=".42"/>
      <path d="M73 158H78V930H73Z" fill="${dark}" opacity=".72"/>
    </g>`;
}

function visitorBoard({ rounded = true, accent, dark, variant, seed }) {
  const width = LANDSCAPE_CANVAS.width;
  const height = LANDSCAPE_CANVAS.height;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%" viewBox="0 0 ${width} ${height}">
    ${defs(seed, width, height, accent)}
    ${baseFrame({ width, height, accent, seed, rounded })}
    ${visitorPanelContent({ accent, dark })}
  </svg>`;
}

function landscapeMasterSvg() {
  const width = LANDSCAPE_CANVAS.width;
  const height = LANDSCAPE_CANVAS.height;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%" viewBox="0 0 ${width} ${height}">
    ${defs(900, width, height, COLORS.brass)}
    ${baseFrame({ width, height, accent: COLORS.brass, seed: 900, rounded: false })}
    <rect x="${SAFE_MARGIN}" y="${SAFE_MARGIN}" width="${width - SAFE_MARGIN * 2}" height="${height - SAFE_MARGIN * 2}" fill="none" stroke="${COLORS.warning ?? "#E1B65A"}" stroke-width="1.5" stroke-dasharray="8 7"/>
    <path d="M800 64V936M64 500H1536" stroke="${COLORS.brass}" stroke-width="1" stroke-dasharray="3 8" opacity=".5"/>
    <text x="88" y="112" fill="${COLORS.paperLight}" font-family="${FONT_DISPLAY}" font-size="36">LANDSCAPE BOARD MASTER</text>
    <text x="88" y="145" fill="${COLORS.brassLight}" font-family="${FONT_UI}" font-size="12" letter-spacing="3">FRAME · MATERIAL · SLOTS · TYPOGRAPHY</text>
    <text x="104" y="218" fill="${COLORS.brassLight}" font-family="${FONT_UI}" font-size="13" letter-spacing="2">SAFE AREA / 64 DESIGN PX</text>
    <text x="828" y="218" fill="${COLORS.brassLight}" font-family="${FONT_UI}" font-size="13" letter-spacing="2">REFERENCE PANEL</text>
  </svg>`;
}

function portraitMasterSvg() {
  const width = PORTRAIT_CANVAS.width;
  const height = PORTRAIT_CANVAS.height;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%" viewBox="0 0 ${width} ${height}">
    ${defs(901, width, height, COLORS.blood)}
    ${baseFrame({ width, height, accent: COLORS.blood, seed: 901, rounded: false })}
    <rect x="${SAFE_MARGIN}" y="${SAFE_MARGIN}" width="${width - SAFE_MARGIN * 2}" height="${height - SAFE_MARGIN * 2}" fill="none" stroke="#E1B65A" stroke-width="1.5" stroke-dasharray="8 7"/>
    <path d="M600 64V1736" stroke="${COLORS.brass}" stroke-width="1" stroke-dasharray="3 8" opacity=".5"/>
    <text x="88" y="120" fill="${COLORS.paperLight}" font-family="${FONT_DISPLAY}" font-size="36">PORTRAIT BOARD MASTER</text>
    <text x="88" y="152" fill="${COLORS.brassLight}" font-family="${FONT_UI}" font-size="12" letter-spacing="3">BODY · SIDE POWER ZONES · STACKED SLOT</text>
  </svg>`;
}

function textureSvg() {
  const width = 1600;
  const height = 900;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%" viewBox="0 0 1600 900">
    ${defs(777, width, height, COLORS.brass)}
    <rect width="1600" height="900" fill="#100D0B"/>
    <rect x="52" y="52" width="1496" height="796" rx="20" fill="url(#boardBody)" stroke="${COLORS.brass}" stroke-width="2"/>
    <rect x="76" y="76" width="1448" height="748" rx="12" fill="url(#woodGrain)" opacity=".85"/>
    <rect x="76" y="76" width="1448" height="748" rx="12" fill="url(#hairlineGrid)" opacity=".75"/>
    ${scratches(779, 70, 1600, 900)}
    ${paperFibres(780, 1600, 900)}
    <text x="90" y="120" fill="${COLORS.paperLight}" font-family="${FONT_DISPLAY}" font-size="34">BOARD MATERIAL STUDY</text>
    <text x="90" y="154" fill="${COLORS.brassLight}" font-family="${FONT_UI}" font-size="12" letter-spacing="3">COMPRESSED PAPER · SMOKED WOOD · OXIDIZED BRASS</text>
    ${[
      ["INK BLACK", COLORS.ink],
      ["CHARCOAL", COLORS.charcoal],
      ["AGED PAPER", COLORS.paper],
      ["PAPER LIGHT", COLORS.paperLight],
      ["BRASS", COLORS.brass],
      ["DRIED BLOOD", COLORS.blood],
      ["BLOOD DARK", COLORS.bloodDark],
    ].map(([label, color], index) => {
      const x = 104 + index * 208;
      return `<g><rect x="${x}" y="704" width="168" height="74" rx="6" fill="${color}" stroke="${COLORS.paper}" stroke-width=".8" opacity=".96"/><text x="${x + 84}" y="806" text-anchor="middle" fill="${COLORS.paper}" font-family="${FONT_UI}" font-size="11" letter-spacing="1.5">${label}</text><text x="${x + 84}" y="826" text-anchor="middle" fill="${COLORS.brassLight}" font-family="${FONT_UI}" font-size="9">${color}</text></g>`;
    }).join("")}
  </svg>`;
}

const SLOT_LAYOUTS = {
  B01: [
    { id: "slot-weakness", x: 295, y: 258, width: 260, height: 260, purpose: "One facedown Weakness tile.", verification: "confirmed" },
    { id: "slot-stolen-items", x: 645, y: 258, width: 260, height: 260, purpose: "A tile stolen or temporarily held by the Hako Onna.", verification: "confirmed" },
    { id: "slot-location", x: 470, y: 1195, width: 260, height: 260, purpose: "Displaced tile returned to/from the Hako Onna board; stack-capable.", verification: "confirmed" },
    { id: "slot-set-power-left", x: 62, y: 802, width: 126, height: 196, purpose: "Display space outside the printed board for one set Power card.", verification: "confirmed" },
    { id: "slot-set-power-right", x: 1012, y: 802, width: 126, height: 196, purpose: "Display space outside the printed board for one set Power card.", verification: "confirmed" },
  ],
  B02: [
    { id: "slot-important-items", x: 70, y: 150, width: 690, height: 780, purpose: "IMPORTANT ITEMS reference area.", verification: "confirmed" },
    { id: "slot-hako-turn", x: 784, y: 150, width: 746, height: 780, purpose: "HAKO ONNA TURN reference area.", verification: "confirmed" },
  ],
  B03: [
    { id: "slot-combination-1", x: 438, y: 330, width: 214, height: 214, purpose: "First Safe combination tile.", verification: "confirmed" },
    { id: "slot-combination-2", x: 693, y: 330, width: 214, height: 214, purpose: "Second Safe combination tile.", verification: "confirmed" },
    { id: "slot-combination-3", x: 948, y: 330, width: 214, height: 214, purpose: "Third Safe combination tile.", verification: "confirmed" },
    { id: "slot-key-ring", x: 642, y: 626, width: 316, height: 204, purpose: "Key Ring tile storage below the combination row.", verification: "confirmed" },
  ],
  B04: [
    { id: "slot-visitor-noises", x: 102, y: 200, width: 640, height: 242, purpose: "Noise rules reference area.", verification: "confirmed" },
    { id: "slot-visitor-actions", x: 102, y: 496, width: 640, height: 371, purpose: "Visitor action rules reference area.", verification: "confirmed" },
    { id: "slot-victory-conditions", x: 840, y: 265, width: 648, height: 586, purpose: "A/B/C Visitor victory-condition reference area.", verification: "confirmed" },
  ],
};

SLOT_LAYOUTS.B05 = structuredClone(SLOT_LAYOUTS.B04);
SLOT_LAYOUTS.B06 = structuredClone(SLOT_LAYOUTS.B04);
SLOT_LAYOUTS.B07 = structuredClone(SLOT_LAYOUTS.B04);

const BOARDS = [
  {
    id: "B01",
    officialName: "Hako Onna board",
    orientation: "portrait",
    visitorVariant: null,
    canvas: PORTRAIT_CANVAS,
    svgPath: "assets/boards/boards/B01-hako-onna-board.svg",
    pngPath: "assets/boards/exports/B01-hako-onna-board-front.png",
    rectPngPath: "assets/boards/exports/B01-hako-onna-board-front-rect.png",
    svg: (rounded) => b01({ rounded }),
  },
  {
    id: "B02",
    officialName: "Hako Onna Summary",
    orientation: "landscape",
    visitorVariant: null,
    canvas: LANDSCAPE_CANVAS,
    svgPath: "assets/boards/boards/B02-hako-onna-summary.svg",
    pngPath: "assets/boards/exports/B02-hako-onna-summary-front.png",
    rectPngPath: "assets/boards/exports/B02-hako-onna-summary-front-rect.png",
    svg: (rounded) => b02({ rounded }),
  },
  {
    id: "B03",
    officialName: "Safe board",
    orientation: "landscape",
    visitorVariant: null,
    canvas: LANDSCAPE_CANVAS,
    svgPath: "assets/boards/boards/B03-safe-board.svg",
    pngPath: "assets/boards/exports/B03-safe-board-front.png",
    rectPngPath: "assets/boards/exports/B03-safe-board-front-rect.png",
    svg: (rounded) => b03({ rounded }),
  },
  ...VISITOR_VARIANTS.map((variant, index) => ({
    id: variant.id,
    officialName: variant.officialName,
    orientation: "landscape",
    visitorVariant: variant.variant,
    canvas: LANDSCAPE_CANVAS,
    svgPath: `assets/boards/boards/${variant.id}-visitor-summary-${variant.variant}.svg`,
    pngPath: `assets/boards/exports/${variant.id}-visitor-summary-${variant.variant}-front.png`,
    rectPngPath: `assets/boards/exports/${variant.id}-visitor-summary-${variant.variant}-front-rect.png`,
    svg: (rounded) =>
      visitorBoard({
        rounded,
        accent: variant.accent,
        dark: variant.dark,
        variant: variant.variant,
        seed: 404 + index,
      }),
  })),
];

function slotRecord(slot, canvas) {
  return {
    id: slot.id,
    x: slot.x,
    y: slot.y,
    width: slot.width,
    height: slot.height,
    coordinateSystem: "design-px",
    percent: {
      x: Number(((slot.x / canvas.width) * 100).toFixed(3)),
      y: Number(((slot.y / canvas.height) * 100).toFixed(3)),
      width: Number(((slot.width / canvas.width) * 100).toFixed(3)),
      height: Number(((slot.height / canvas.height) * 100).toFixed(3)),
    },
    purpose: slot.purpose,
    verification: slot.verification,
    geometryVerification: "pending",
  };
}

function buildAssets() {
  return BOARDS.map((board) => ({
    id: board.id,
    officialName: board.officialName,
    orientation: board.orientation,
    visitorVariant: board.visitorVariant,
    canvas: {
      dimensions: {
        width: board.canvas.width,
        height: board.canvas.height,
      },
      aspectRatio: Number((board.canvas.width / board.canvas.height).toFixed(4)),
      status: "project-internal-provisional",
      export: {
        width: board.canvas.width * EXPORT_SCALE,
        height: board.canvas.height * EXPORT_SCALE,
      },
      cornerRadius: CORNER_RADIUS,
      safeMargin: SAFE_MARGIN,
      transparentOuterGutter: OUTER_GUTTER,
    },
    svgPath: board.svgPath,
    pngPath: board.pngPath,
    rectPngPath: board.rectPngPath,
    verification: "pending",
    officialDimensions: null,
    bleed: "pending",
    colorVerification: board.visitorVariant ? "pending" : "not-applicable",
    copyVerification: board.id === "B02" || board.id.startsWith("B0") && Number(board.id.slice(1)) >= 4 ? "pending" : "partial",
    slots: SLOT_LAYOUTS[board.id].map((slot) => slotRecord(slot, board.canvas)),
    notes: board.visitorVariant
      ? "Internal digital layout. Exact official visitor color and complete instruction copy remain pending."
      : "Internal digital layout from official component direction. Exact official dimensions, bleed, safe margin, and full unconfirmed copy remain pending.",
    source: "RULEBOOK pp.2,3,4-6,16-19; local WizKids component photographs",
  }));
}

function validate(assets) {
  if (assets.length !== 7) {
    throw new Error(`Expected 7 boards, got ${assets.length}`);
  }
  const expectedIds = ["B01", "B02", "B03", "B04", "B05", "B06", "B07"];
  const ids = assets.map((asset) => asset.id);
  if (JSON.stringify(ids) !== JSON.stringify(expectedIds)) {
    throw new Error(`Unexpected board IDs: ${ids.join(",")}`);
  }
  const visitorSignature = (id) =>
    JSON.stringify(
      assets
        .find((asset) => asset.id === id)
        .slots.map(({ id: slotId, x, y, width, height }) => ({
          id: slotId,
          x,
          y,
          width,
          height,
        })),
    );
  const base = visitorSignature("B04");
  for (const id of ["B05", "B06", "B07"]) {
    if (visitorSignature(id) !== base) {
      throw new Error(`${id} slot geometry differs from B04`);
    }
  }
  for (const asset of assets) {
    if (!["pending", "confirmed", "conflict"].includes(asset.verification)) {
      throw new Error(`Invalid verification for ${asset.id}`);
    }
    if (!asset.svgPath || !asset.pngPath || !asset.rectPngPath) {
      throw new Error(`${asset.id} is missing an asset path`);
    }
    for (const slot of asset.slots) {
      if (
        slot.x < 0 ||
        slot.y < 0 ||
        slot.width <= 0 ||
        slot.height <= 0 ||
        slot.x + slot.width > asset.canvas.dimensions.width ||
        slot.y + slot.height > asset.canvas.dimensions.height
      ) {
        throw new Error(`${asset.id} has an out-of-bounds slot: ${slot.id}`);
      }
    }
  }
}

function validateRenderedSources(assets) {
  const forbiddenFormalText = /PENDING|\bB0[1-7]\b|ST-[A-Z]/i;
  for (const asset of assets) {
    const formalSvg = readFileSync(path.join(PROJECT_ROOT, asset.svgPath), "utf8");
    const rectSvg = readFileSync(
      path.join(BOARD_ROOT, "source/rect", `${path.basename(asset.rectPngPath, ".png")}.svg`),
      "utf8",
    );
    if (forbiddenFormalText.test(formalSvg) || forbiddenFormalText.test(rectSvg)) {
      throw new Error(`${asset.id} formal SVG contains an internal ID or pending marker`);
    }
    for (const relativePath of [asset.svgPath, asset.pngPath, asset.rectPngPath]) {
      if (!existsSync(path.join(PROJECT_ROOT, relativePath))) {
        throw new Error(`${asset.id} references a missing file: ${relativePath}`);
      }
    }
  }
}

function previewHtml(assets) {
  const card = (asset, className = "") => `<figure class="board-card ${className}">
    <div class="board-art ${asset.orientation}"><img src="../${asset.svgPath.replace("assets/boards/", "")}" alt="${xmlEscape(asset.officialName)}"></div>
    <figcaption><b>${asset.id}</b><span>${xmlEscape(asset.officialName)}${asset.visitorVariant ? ` · ${asset.visitorVariant}` : ""}</span></figcaption>
  </figure>`;
  const mini = assets
    .map(
      (asset) => `<figure class="mini"><div class="mini-art"><img src="../${asset.svgPath.replace("assets/boards/", "")}" alt=""></div><figcaption>${asset.id}</figcaption></figure>`,
    )
    .join("");
  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>箱女 · 长方形板块母版</title>
  <style>
    * { box-sizing: border-box; }
    html, body { margin: 0; background: #100d0b; }
    body {
      min-height: 100%;
      padding: 34px 38px 30px;
      color: #e8ddc8;
      font-family: "Microsoft YaHei", "Noto Sans CJK SC", sans-serif;
      background:
        radial-gradient(circle at 54% 0%, rgba(142,32,39,.13), transparent 38rem),
        linear-gradient(138deg, #171310, #090807 58%, #180d0e);
    }
    header { display: flex; justify-content: space-between; align-items: flex-end; margin-bottom: 20px; }
    h1 { margin: 0; font: 700 34px/1 Georgia, "Palatino Linotype", serif; letter-spacing: 2px; }
    .kicker { margin: 8px 0 0; color: #bfa66f; font: 11px/1.4 "Arial Narrow", sans-serif; letter-spacing: 3px; }
    .status { color: #c4a76b; border: 1px solid #9a7747; padding: 9px 13px; font: 700 10px/1.5 "Arial Narrow", sans-serif; letter-spacing: 2px; text-align: right; }
    .main-row { display: grid; grid-template-columns: 330px 1fr 1fr; gap: 20px; align-items: start; }
    .board-card { margin: 0; min-width: 0; }
    .board-art { background: transparent; }
    .board-art.portrait { width: 330px; height: 495px; }
    .board-art.landscape { width: 100%; aspect-ratio: 8 / 5; }
    .board-art img { display: block; width: 100%; height: 100%; }
    figcaption { display: flex; gap: 8px; justify-content: space-between; padding: 5px 3px 0; }
    figcaption b { color: #d2b375; font: 700 10px/1.3 "Arial Narrow", sans-serif; letter-spacing: 1px; white-space: nowrap; }
    figcaption span { color: #8e8375; font-size: 9px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .visitor-row { margin-top: 20px; border-top: 1px solid rgba(154,119,71,.4); padding-top: 18px; }
    .section-title { display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 12px; color: #c4a76b; font: 700 12px/1 "Arial Narrow", sans-serif; letter-spacing: 3px; }
    .section-title span { color: #76685a; font-size: 9px; letter-spacing: 1px; }
    .visitor-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 18px; }
    .mini-row { margin-top: 22px; border-top: 1px solid rgba(154,119,71,.4); padding-top: 16px; display: grid; grid-template-columns: repeat(7, 1fr); gap: 16px; align-items: end; }
    .mini { margin: 0; }
    .mini-art { height: 100px; display: flex; align-items: center; justify-content: center; }
    .mini-art img { display: block; max-width: 100px; max-height: 100px; }
    .mini figcaption { justify-content: center; color: #c4a76b; font: 700 9px/1 "Arial Narrow", sans-serif; letter-spacing: 1px; }
    footer { display: flex; justify-content: space-between; margin-top: 20px; color: #6f6256; font: 9px/1.5 "Arial Narrow", sans-serif; letter-spacing: 1.2px; }
  </style>
</head>
<body>
  <header>
    <div><h1>长方形板块 · Evidence Table</h1><p class="kicker">WIZKIDS ENGLISH 4TH EDITION · PROJECT INTERNAL PROVISIONAL GEOMETRY</p></div>
    <div class="status">7 STABLE IDS<br>2 ORIENTATIONS<br>4 MATCHED VARIANTS</div>
  </header>
  <main>
    <section class="main-row">
      ${card(assets[0])}
      ${card(assets[1])}
      ${card(assets[2])}
    </section>
    <section class="visitor-row">
      <div class="section-title"><b>VISITOR SUMMARY / MATCHED LAYOUT</b><span>same grid · restrained variant marks</span></div>
      <div class="visitor-grid">${assets.slice(3).map((asset) => card(asset)).join("")}</div>
    </section>
    <section class="mini-row">${mini}</section>
  </main>
  <footer><span>INTERNAL IDS AND STATUS ARE PREVIEW ONLY</span><span>FORMAL PNG: NO ID · NO PENDING MARK</span></footer>
</body>
</html>`;
}

function svgToPng(svgRelativePath, pngRelativePath, width, height, edge, profileDir) {
  const svgPath = path.join(BOARD_ROOT, svgRelativePath);
  const pngPath = path.join(BOARD_ROOT, pngRelativePath);
  mkdirSync(path.dirname(pngPath), { recursive: true });
  const args = [
    "--headless=new",
    "--disable-gpu",
    "--no-sandbox",
    "--hide-scrollbars",
    "--force-device-scale-factor=1",
    "--default-background-color=00000000",
    `--user-data-dir=${profileDir}`,
    `--window-size=${width},${height}`,
    `--screenshot=${pngPath}`,
    `file:///${svgPath.replaceAll("\\", "/")}`,
  ];
  execFileSync(edge, args, { stdio: "ignore", windowsHide: true });
  for (let index = 0; index < 30; index += 1) {
    if (existsSync(pngPath) && readFileSync(pngPath).length > 1000) {
      return;
    }
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 100);
  }
  throw new Error(`PNG render did not finish: ${pngRelativePath}`);
}

function renderHtmlToPng(relativeHtmlPath, pngRelativePath, width, height, edge, profileDir) {
  const htmlPath = path.join(BOARD_ROOT, relativeHtmlPath);
  const pngPath = path.join(BOARD_ROOT, pngRelativePath);
  execFileSync(
    edge,
    [
      "--headless=new",
      "--disable-gpu",
      "--no-sandbox",
      "--hide-scrollbars",
      "--force-device-scale-factor=1",
      `--user-data-dir=${profileDir}`,
      `--window-size=${width},${height}`,
      `--screenshot=${pngPath}`,
      `file:///${htmlPath.replaceAll("\\", "/")}`,
    ],
    { stdio: "ignore", windowsHide: true },
  );
  for (let index = 0; index < 30; index += 1) {
    if (existsSync(pngPath) && readFileSync(pngPath).length > 1000) {
      return;
    }
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 100);
  }
  throw new Error(`Preview render did not finish: ${pngRelativePath}`);
}

function renderPreview(edge, profileDir) {
  renderHtmlToPng("source/board-gallery.html", "board-preview.png", 2000, 1250, edge, profileDir);
}

function findBrowser() {
  const candidates = [
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  ];
  const browser = candidates.find((candidate) => existsSync(candidate));
  if (!browser) {
    throw new Error("No Chromium browser available for PNG rendering");
  }
  return browser;
}

function main() {
  ensureDir("boards");
  ensureDir("source/rect");
  ensureDir("exports");

  const assets = buildAssets();
  validate(assets);

  for (const board of BOARDS) {
    writeText(`boards/${path.basename(board.svgPath)}`, `${board.svg(true)}\n`);
    writeText(`source/rect/${path.basename(board.rectPngPath, ".png")}.svg`, `${board.svg(false)}\n`);
  }
  writeText("master/board-master.svg", `${landscapeMasterSvg()}\n`);
  writeText("master/board-master-portrait.svg", `${portraitMasterSvg()}\n`);
  writeText("master/board-texture.svg", `${textureSvg()}\n`);

  const manifest = {
    schemaVersion: 1,
    baseline: "WizKids English 4th Edition (2019)",
    generatedAt: "2026-11-26",
    purpose: "Private digital masters and stable mappings for the seven rectangular boards",
    specificationStatus: "project-internal-provisional",
    officialDimensions: null,
    officialBleed: null,
    safeMargin: "project-internal-provisional",
    boardCount: assets.length,
    pendingNotes: {
      dimensions: "Official physical dimensions, bleed, thickness, and print radius are not available.",
      copy: "Hako Onna Summary and Visitor Summary complete instruction copy is not available.",
      color: "Visitor Summary exact official colors remain pending; white/yellow/green/blue are internal variants.",
      artwork: "All visual artwork is an original provisional interpretation, not an official flat-art reproduction.",
    },
    assets,
  };
  writeText("board-assets.json", `${JSON.stringify(manifest, null, 2)}\n`);
  writeText("source/board-gallery.html", previewHtml(assets));
  validateRenderedSources(assets);

  if (process.argv.includes("--svg-only")) {
    console.log(JSON.stringify({ boards: assets.length, ids: assets.map((asset) => asset.id) }, null, 2));
    return;
  }

  const edge = findBrowser();
  const profileDir = path.join(os.tmpdir(), `hako-board-render-${process.pid}`);
  mkdirSync(profileDir, { recursive: true });
  if (process.argv.includes("--preview-only")) {
    renderPreview(edge, profileDir);
    return;
  }
  for (const asset of assets) {
    const exportWidth = asset.canvas.export.width;
    const exportHeight = asset.canvas.export.height;
    svgToPng(
      asset.svgPath.replace("assets/boards/", ""),
      asset.pngPath.replace("assets/boards/", ""),
      exportWidth,
      exportHeight,
      edge,
      profileDir,
    );
    svgToPng(
      `source/rect/${path.basename(asset.rectPngPath, ".png")}.svg`,
      asset.rectPngPath.replace("assets/boards/", ""),
      exportWidth,
      exportHeight,
      edge,
      profileDir,
    );
    console.log(`rendered ${asset.id}`);
  }

  renderPreview(edge, profileDir);
  console.log(JSON.stringify({ boards: assets.length, ids: assets.map((asset) => asset.id) }, null, 2));
}

main();
