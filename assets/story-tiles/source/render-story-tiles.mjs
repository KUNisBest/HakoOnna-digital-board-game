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

const SOURCE_DIR = path.dirname(fileURLToPath(import.meta.url));
const TILE_ROOT = path.resolve(SOURCE_DIR, "..");
const PROJECT_ROOT = path.resolve(TILE_ROOT, "../..");
const DESIGN_SIZE = 720;
const EXPORT_SIZE = 1440;
const OUTER_GUTTER = 24;
const SAFE_INSET = 56;
const CORNER_RADIUS = 42;

const FONT_DISPLAY = "Georgia, 'Palatino Linotype', 'Times New Roman', serif";
const FONT_HAND = "'Segoe Print', 'Bradley Hand', 'Microsoft YaHei', cursive";
const FONT_UI = "'Bahnschrift SemiCondensed', 'Arial Narrow', 'Microsoft YaHei', sans-serif";

const COLORS = {
  ink: "#171514",
  charcoal: "#25211F",
  paper: "#D7C9B0",
  paperLight: "#E8DDC8",
  brass: "#9A7747",
  brassLight: "#C4A76B",
  blood: "#8E2027",
  bloodDark: "#5A171B",
  warning: "#E1B65A",
  smoke: "#70675F",
};

const CATEGORY_LABELS = {
  empty: "EMPTY",
  diary: "DIARY PAGE",
  combination: "COMBINATION",
  hakobito: "HAKOBITO",
  item: "STORY ITEM",
  weakness: "WEAKNESS",
  "hako-onna": "HAKO ONNA",
};

const ITEMS = [
  { id: "ST-ITEM-01", name: "Bones", icon: "bones" },
  { id: "ST-ITEM-02", name: "Secret Exit", icon: "exit" },
  { id: "ST-ITEM-03", name: "Safe", icon: "safe" },
  { id: "ST-ITEM-04", name: "Key Ring", icon: "keys" },
  { id: "ST-ITEM-05", name: "Doll Mary", icon: "doll" },
  { id: "ST-ITEM-06", name: "Fire Extinguisher", icon: "extinguisher" },
  { id: "ST-ITEM-07", name: "Strange Charm", icon: "charm" },
  { id: "ST-ITEM-08", name: "Wooden Stake", icon: "stake" },
  { id: "ST-ITEM-09", name: "Rusty Chain", icon: "chain" },
  { id: "ST-ITEM-10", name: "Gasoline", icon: "gasoline" },
];

const WEAKNESSES = [
  { id: "ST-WEAKNESS-01", name: "Wooden Stake", icon: "stake" },
  { id: "ST-WEAKNESS-02", name: "Rusty Chain", icon: "chain" },
  { id: "ST-WEAKNESS-03", name: "Gasoline", icon: "gasoline" },
];

const HAKOBITO_COLORS = [
  { slot: "01", color: "#D5D0C2", label: "PALE SLOT" },
  { slot: "02", color: "#C9A348", label: "YELLOW SLOT" },
  { slot: "03", color: "#6F8B70", label: "GREEN SLOT" },
  { slot: "04", color: "#4A8099", label: "BLUE SLOT" },
];

function xmlEscape(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function ensureDir(relativePath) {
  mkdirSync(path.join(TILE_ROOT, relativePath), { recursive: true });
}

function writeText(relativePath, content) {
  const absolutePath = path.join(TILE_ROOT, relativePath);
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

function scratches(seed, count, color, opacity = 0.12) {
  const random = seededRandom(seed);
  return Array.from({ length: count }, (_, index) => {
    const x1 = 52 + random() * 616;
    const y1 = 52 + random() * 616;
    const x2 = Math.min(670, Math.max(46, x1 + (random() - 0.5) * 150));
    const y2 = Math.min(670, Math.max(46, y1 + (random() - 0.5) * 90));
    const width = 0.45 + random() * 1.15;
    const localOpacity = opacity * (0.35 + random() * 0.65);
    return `<path d="M${x1.toFixed(1)} ${y1.toFixed(1)} L${x2.toFixed(1)} ${y2.toFixed(1)}" fill="none" stroke="${color}" stroke-width="${width.toFixed(2)}" opacity="${localOpacity.toFixed(3)}"/>`;
  }).join("");
}

function paperFibres(seed) {
  const random = seededRandom(seed);
  return Array.from({ length: 22 }, () => {
    const x = 66 + random() * 570;
    const y = 86 + random() * 520;
    const length = 10 + random() * 38;
    return `<path d="M${x.toFixed(1)} ${y.toFixed(1)} q${(length * 0.45).toFixed(1)} ${(random() * 4 - 2).toFixed(1)} ${length.toFixed(1)} 0" fill="none" stroke="#4E4034" stroke-width=".55" opacity="${(0.05 + random() * 0.09).toFixed(3)}"/>`;
  }).join("");
}

function cornerBracket(x, y, rotation, color = COLORS.brass) {
  return `<g transform="translate(${x} ${y}) rotate(${rotation})" fill="none" stroke="${color}" stroke-width="2.2" opacity=".88">
    <path d="M0 28V0H28"/>
    <path d="M7 21V7H21" opacity=".55"/>
    <circle cx="9" cy="9" r="2.2" fill="${color}" stroke="none"/>
  </g>`;
}

function tileShell({
  category,
  accent,
  bodyA,
  bodyB,
  content,
  seed,
  title = CATEGORY_LABELS[category],
  footer = "DIGITAL PROTOTYPE · OFFICIAL REFERENCE PENDING",
  status = "PENDING",
  back = false,
}) {
  const safeX = OUTER_GUTTER + SAFE_INSET;
  const safeY = OUTER_GUTTER + SAFE_INSET;
  const safeSize = DESIGN_SIZE - safeX * 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%" viewBox="0 0 720 720" role="img" aria-label="${xmlEscape(title)}">
  <defs>
    <filter id="shadow" x="-18%" y="-18%" width="136%" height="142%">
      <feDropShadow dx="0" dy="12" stdDeviation="13" flood-color="#050403" flood-opacity=".78"/>
    </filter>
    <filter id="rough" x="-10%" y="-10%" width="120%" height="120%">
      <feTurbulence type="fractalNoise" baseFrequency=".035" numOctaves="2" seed="${seed}" result="noise"/>
      <feDisplacementMap in="SourceGraphic" in2="noise" scale="1.3" xChannelSelector="R" yChannelSelector="G"/>
    </filter>
    <linearGradient id="body" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${bodyA}"/>
      <stop offset=".54" stop-color="${bodyB}"/>
      <stop offset="1" stop-color="#171412"/>
    </linearGradient>
    <radialGradient id="halo" cx=".48" cy=".36" r=".72">
      <stop offset="0" stop-color="${accent}" stop-opacity=".2"/>
      <stop offset=".55" stop-color="${accent}" stop-opacity=".05"/>
      <stop offset="1" stop-color="#000" stop-opacity=".38"/>
    </radialGradient>
    <pattern id="wood" width="54" height="28" patternUnits="userSpaceOnUse">
      <path d="M0 8C12 5 19 10 31 7S47 5 54 9M0 20C11 17 22 22 35 19S49 17 54 21" fill="none" stroke="#B9A083" stroke-width=".8" opacity=".08"/>
      <path d="M0 14H54" stroke="#000" stroke-width=".7" opacity=".09"/>
    </pattern>
    <clipPath id="tileClip">
      <rect x="${OUTER_GUTTER}" y="${OUTER_GUTTER}" width="${DESIGN_SIZE - OUTER_GUTTER * 2}" height="${DESIGN_SIZE - OUTER_GUTTER * 2}" rx="${CORNER_RADIUS}"/>
    </clipPath>
  </defs>
  <g filter="url(#shadow)">
    <rect x="${OUTER_GUTTER}" y="${OUTER_GUTTER}" width="672" height="672" rx="${CORNER_RADIUS}" fill="#080706" stroke="#050404" stroke-width="4"/>
    <g clip-path="url(#tileClip)">
      <rect x="${OUTER_GUTTER + 4}" y="${OUTER_GUTTER + 4}" width="664" height="664" rx="39" fill="url(#body)"/>
      <rect x="${OUTER_GUTTER + 4}" y="${OUTER_GUTTER + 4}" width="664" height="664" rx="39" fill="url(#wood)"/>
      <rect x="${OUTER_GUTTER + 4}" y="${OUTER_GUTTER + 4}" width="664" height="664" rx="39" fill="url(#halo)"/>
      ${scratches(seed, 18, "#F0E5CF", 0.12)}
      <rect x="42" y="42" width="636" height="636" rx="29" fill="none" stroke="${COLORS.brass}" stroke-width="2" opacity=".72"/>
      <rect x="53" y="53" width="614" height="614" rx="22" fill="none" stroke="${accent}" stroke-width="1.1" opacity=".55"/>
      ${cornerBracket(62, 62, 0, accent)}
      ${cornerBracket(658, 62, 90, accent)}
      ${cornerBracket(658, 658, 180, accent)}
      ${cornerBracket(62, 658, 270, accent)}
      ${
        back
          ? ""
          : `<g>
        <text x="${safeX}" y="${safeY}" fill="${COLORS.brassLight}" font-family="${FONT_UI}" font-size="15" font-weight="700" letter-spacing="4">${xmlEscape(title)}</text>
        <rect x="526" y="64" width="110" height="28" rx="14" fill="${COLORS.ink}" stroke="${COLORS.warning}" stroke-width="1.2"/>
        <circle cx="544" cy="78" r="3.2" fill="${COLORS.warning}"/>
        <text x="555" y="83" fill="${COLORS.warning}" font-family="${FONT_UI}" font-size="11" font-weight="700" letter-spacing="1.7">${xmlEscape(status)}</text>
      </g>`
      }
      <g transform="translate(${safeX} 118)">
        <g>${content}</g>
      </g>
      ${
        back
          ? ""
          : `<g>
        <path d="M74 619H646" stroke="${COLORS.brass}" stroke-width="1.2" opacity=".6"/>
        <rect x="74" y="632" width="572" height="22" rx="11" fill="#0D0B0A" opacity=".72"/>
        <text x="91" y="648" fill="${COLORS.warning}" font-family="${FONT_UI}" font-size="10.5" font-weight="700" letter-spacing="1.5">${xmlEscape(footer)}</text>
        <text x="625" y="648" text-anchor="end" fill="${COLORS.paper}" opacity=".58" font-family="${FONT_UI}" font-size="9" letter-spacing="1">720 / ${EXPORT_SIZE}</text>
      </g>`
      }
    </g>
    <rect x="${OUTER_GUTTER}" y="${OUTER_GUTTER}" width="672" height="672" rx="${CORNER_RADIUS}" fill="none" stroke="${COLORS.brass}" stroke-width="2"/>
  </g>
  <!-- layer: frame -->
  <!-- layer: material -->
  <!-- layer: evidence -->
  <!-- layer: typography -->
  <!-- layer: status -->
  <rect x="0" y="0" width="${safeSize}" height="0" fill="none"/>
</svg>`;
}

function emptyFront() {
  return tileShell({
    category: "empty",
    title: "EMPTY / REPLACEMENT",
    accent: COLORS.brass,
    bodyA: "#4A4036",
    bodyB: "#2C2722",
    seed: 101,
    content: `
      <g transform="translate(304 238)">
        <path d="M-170-128L170 138M170-128L-170 138" stroke="#671B1D" stroke-width="34" stroke-linecap="rough" opacity=".28"/>
        <path d="M-158-122L158 130M158-122L-158 130" stroke="#C7473A" stroke-width="7" stroke-linecap="round" opacity=".76"/>
        <circle cx="0" cy="4" r="154" fill="none" stroke="${COLORS.brass}" stroke-width="2.4" opacity=".6"/>
        <text x="0" y="22" text-anchor="middle" fill="${COLORS.paperLight}" font-family="${FONT_DISPLAY}" font-size="58" font-weight="700" letter-spacing="9">EMPTY</text>
        <text x="0" y="60" text-anchor="middle" fill="${COLORS.brassLight}" font-family="${FONT_UI}" font-size="12" letter-spacing="3.5">REPLACEMENT SLOT</text>
      </g>`,
  });
}

function diaryFront(number) {
  const label = String(number).padStart(2, "0");
  return tileShell({
    category: "diary",
    title: `DIARY PAGE / NO. ${number}`,
    accent: COLORS.blood,
    bodyA: "#D9C9A8",
    bodyB: "#B29C78",
    seed: 200 + number,
    content: `
      <path d="M12 12H490L526 54V446L12 486Z" fill="#E4D7BE" opacity=".96"/>
      <path d="M12 12H490L526 54V446L12 486Z" fill="none" stroke="#6B5942" stroke-width="2"/>
      ${Array.from({ length: 8 }, (_, index) => `<path d="M35 ${146 + index * 42}H482" stroke="#765F43" stroke-width="1.1" opacity="${0.12 + index * 0.025}"/>`).join("")}
      <path d="M450 12L526 54L489 77L403 17Z" fill="#A48E6B" opacity=".48"/>
      <path d="M12 456L526 416V446L12 486Z" fill="#7C6448" opacity=".18"/>
      <text x="53" y="100" fill="${COLORS.bloodDark}" font-family="${FONT_HAND}" font-size="24" opacity=".8" transform="rotate(-3 53 100)">recovered record</text>
      <text x="245" y="340" text-anchor="middle" fill="#5C2A27" font-family="${FONT_HAND}" font-size="250" font-weight="700" opacity=".83" transform="rotate(-4 245 340)">${label}</text>
      <text x="53" y="434" fill="#5A4938" font-family="${FONT_UI}" font-size="13" letter-spacing="3">CATALOGUE / DIARY ${number} OF 10</text>
      ${scratches(800 + number, 10, "#60472F", 0.16)}
    `,
  });
}

function combinationFront(number) {
  return tileShell({
    category: "combination",
    title: `COMBINATION / ${number}`,
    accent: COLORS.brassLight,
    bodyA: "#53605A",
    bodyB: "#29322F",
    seed: 300 + number,
    content: `
      <circle cx="278" cy="250" r="198" fill="#1C2522" stroke="${COLORS.brass}" stroke-width="4" opacity=".9"/>
      <circle cx="278" cy="250" r="170" fill="none" stroke="${COLORS.brassLight}" stroke-width="1.5" stroke-dasharray="3 8" opacity=".7"/>
      ${Array.from({ length: 12 }, (_, index) => {
        const angle = (index * Math.PI) / 6;
        const x1 = 278 + Math.cos(angle) * 180;
        const y1 = 250 + Math.sin(angle) * 180;
        const x2 = 278 + Math.cos(angle) * 194;
        const y2 = 250 + Math.sin(angle) * 194;
        return `<path d="M${x1.toFixed(1)} ${y1.toFixed(1)}L${x2.toFixed(1)} ${y2.toFixed(1)}" stroke="${COLORS.brassLight}" stroke-width="2" opacity=".55"/>`;
      }).join("")}
      <text x="278" y="348" text-anchor="middle" fill="${COLORS.paperLight}" font-family="${FONT_DISPLAY}" font-size="285" font-weight="700" stroke="#0B0E0D" stroke-width="3" paint-order="stroke">${number}</text>
      <text x="278" y="418" text-anchor="middle" fill="${COLORS.brassLight}" font-family="${FONT_UI}" font-size="13" letter-spacing="4">SAFE CODE FRAGMENT</text>
    `,
  });
}

function hakobitoFront(index, color, label) {
  const slot = String(index + 1).padStart(2, "0");
  return tileShell({
    category: "hakobito",
    title: `HAKOBITO / COLOR SLOT ${slot}`,
    footer: "COLOR MAPPING PENDING · ORIGINAL PROVISIONAL FIGURE",
    accent: color,
    bodyA: "#171817",
    bodyB: "#242724",
    seed: 400 + index,
    content: `
      <g transform="translate(278 220)">
        <ellipse cx="0" cy="0" rx="185" ry="218" fill="none" stroke="${color}" stroke-width="1.4" stroke-dasharray="2 9" opacity=".28"/>
        <path d="M-114 201C-151 127-143 32-84-31C-18-101 84-84 132-7C174 61 153 159 98 214C42 270-70 261-114 201Z" fill="${color}" opacity=".13"/>
        <path d="M-95 192C-128 111-105 18-43-37C20-93 93-67 123 1C151 66 125 148 77 196C28 244-62 252-95 192Z" fill="#090807" stroke="${color}" stroke-width="3.4"/>
        <path d="M-73-20C-38-59 40-59 78-18C101 8 101 67 68 102C37 136-28 142-65 108C-101 73-103 15-73-20Z" fill="#020202"/>
        <path d="M-55 30C-37 17-17 17-1 31C-18 47-40 48-55 30Z" fill="${color}" opacity=".7"/>
        <path d="M9 29C27 14 51 16 68 31C50 48 26 47 9 29Z" fill="${color}" opacity=".7"/>
        <path d="M-48 33L-15 32M13 31L53 32" stroke="#050404" stroke-width="4"/>
        <path d="M3 66C12 78 10 96-5 110C-18 96-15 79 3 66Z" fill="#050404"/>
        <path d="M19 84L12 168" stroke="${COLORS.blood}" stroke-width="4.5" opacity=".62"/>
        <path d="M-86 155C-43 137 41 139 92 160" fill="none" stroke="${color}" stroke-width="1.8" opacity=".48"/>
        <path d="M-125 208C-58 180 64 177 126 210" fill="none" stroke="${color}" stroke-width="2.4" opacity=".38"/>
      </g>
      <text x="278" y="448" text-anchor="middle" fill="${color}" font-family="${FONT_DISPLAY}" font-size="42" font-weight="700" letter-spacing="7">HAKOBITO</text>
      <text x="278" y="480" text-anchor="middle" fill="${COLORS.paper}" font-family="${FONT_UI}" font-size="11" letter-spacing="3">${xmlEscape(label)}</text>
    `,
  });
}

function itemIcon(kind, color = COLORS.paperLight) {
  const common = `fill="none" stroke="${color}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"`;
  switch (kind) {
    case "bones":
      return `<g ${common}>
        <path d="M-104-58C-132-84-173-50-151-18L-28 105C-4 133 37 103 11 72Z"/>
        <path d="M94-58C122-84 163-50 141-18L24 99C0 127-41 97-15 66Z"/>
        <circle cx="-133" cy="-76" r="16"/><circle cx="-160" cy="-50" r="16"/>
        <circle cx="123" cy="-76" r="16"/><circle cx="150" cy="-50" r="16"/>
      </g>`;
    case "exit":
      return `<g ${common}>
        <path d="M-104-128H54V128H-104Z"/>
        <circle cx="30" cy="12" r="8" fill="${color}" stroke="none"/>
        <path d="M60 0H154M126-28L154 0L126 28"/>
      </g>`;
    case "safe":
      return `<g ${common}>
        <rect x="-128" y="-120" width="256" height="240" rx="22"/>
        <circle cx="0" cy="0" r="71"/><circle cx="0" cy="0" r="42"/>
        <path d="M0-99V-69M0 69V99M-99 0H-69M69 0H99M-35-82H35"/>
        <circle cx="0" cy="0" r="12" fill="${color}" stroke="none"/>
      </g>`;
    case "keys":
      return `<g ${common}>
        <circle cx="-44" cy="-58" r="67"/>
        <circle cx="-44" cy="-58" r="39"/>
        <path d="M3-11L112 98M72 58L105 25M95 81L126 50"/>
        <circle cx="134" cy="120" r="15"/><circle cx="115" cy="139" r="15"/>
      </g>`;
    case "doll":
      return `<g ${common}>
        <circle cx="0" cy="-104" r="55"/>
        <path d="M-72-37H72L101 115H-101Z"/>
        <path d="M-72-1L-135 87M72-1L135 87M-62 116V148M62 116V148"/>
        <circle cx="-20" cy="-112" r="7" fill="${color}" stroke="none"/>
        <circle cx="20" cy="-112" r="7" fill="${color}" stroke="none"/>
      </g>`;
    case "extinguisher":
      return `<g ${common}>
        <path d="M-70-87H70L53 116C48 145-48 145-53 116Z"/>
        <path d="M-42-130H42V-86H-42Z"/>
        <path d="M31-107C94-90 116-48 96-8"/>
        <path d="M-54-45H54M-48 18H48"/>
      </g>`;
    case "charm":
      return `<g ${common}>
        <path d="M-118-96C-70-172 72-172 118-96"/>
        <path d="M0-67L90 14L0 119L-90 14Z"/>
        <circle cx="0" cy="22" r="38"/>
        <path d="M-18 22H18M0 4V40"/>
      </g>`;
    case "stake":
      return `<g ${common}>
        <path d="M-28-140H28L54 85L0 140L-54 85Z"/>
        <path d="M-9-115C-22-55 30-41 8 20C-13 76 21 94 0 118"/>
      </g>`;
    case "chain":
      return `<g ${common}>
        <ellipse cx="-90" cy="-70" rx="58" ry="31" transform="rotate(-35 -90 -70)"/>
        <ellipse cx="-20" cy="-10" rx="58" ry="31" transform="rotate(-35 -20 -10)"/>
        <ellipse cx="50" cy="50" rx="58" ry="31" transform="rotate(-35 50 50)"/>
        <ellipse cx="120" cy="110" rx="58" ry="31" transform="rotate(-35 120 110)"/>
      </g>`;
    case "gasoline":
      return `<g ${common}>
        <path d="M-88-103H55L80 124H-105Z"/>
        <path d="M-54-104V-151H14V-104M-105-42H80"/>
        <path d="M21-111L94-151V-83"/>
        <path d="M-25 12H28M-25 52H28"/>
      </g>`;
    default:
      return "";
  }
}

function itemFront(item, index) {
  return tileShell({
    category: "item",
    title: "STORY ITEM / PROVISIONAL ICON",
    accent: COLORS.brassLight,
    bodyA: "#57483B",
    bodyB: "#2D2823",
    seed: 500 + index,
    content: `
      <circle cx="278" cy="220" r="172" fill="#161311" stroke="${COLORS.brass}" stroke-width="3"/>
      <circle cx="278" cy="220" r="156" fill="none" stroke="${COLORS.brassLight}" stroke-width="1.2" stroke-dasharray="4 6" opacity=".65"/>
      <g transform="translate(278 220) scale(.78)">${itemIcon(item.icon)}</g>
      <rect x="42" y="408" width="472" height="58" rx="8" fill="${COLORS.paper}" opacity=".93"/>
      <text x="278" y="448" text-anchor="middle" fill="#31251F" font-family="${FONT_DISPLAY}" font-size="${item.name.length > 15 ? 26 : 31}" font-weight="700" letter-spacing="1.2">${xmlEscape(item.name)}</text>
      <text x="278" y="488" text-anchor="middle" fill="${COLORS.brassLight}" font-family="${FONT_UI}" font-size="10" letter-spacing="3">ORIGINAL PLACEHOLDER · ICON SOURCE PENDING</text>
    `,
  });
}

function weaknessFront(item, index) {
  return tileShell({
    category: "weakness",
    title: "WEAKNESS / PROVISIONAL ICON",
    accent: COLORS.blood,
    bodyA: "#3A2422",
    bodyB: "#211716",
    seed: 600 + index,
    content: `
      <g opacity=".36">
        <path d="M-20 25L552 500M552 25L-20 500" stroke="${COLORS.bloodDark}" stroke-width="90" stroke-linecap="round"/>
      </g>
      <circle cx="278" cy="220" r="170" fill="#140E0D" stroke="${COLORS.blood}" stroke-width="5"/>
      <g transform="translate(278 220) scale(.72)" filter="url(#rough)">${itemIcon(item.icon, "#D8C4AD")}</g>
      <path d="M74 54L482 454M482 54L74 454" stroke="#B53932" stroke-width="12" stroke-linecap="round" opacity=".9"/>
      <rect x="42" y="408" width="472" height="58" rx="8" fill="#E0D2B9" opacity=".95"/>
      <text x="278" y="448" text-anchor="middle" fill="#421D1B" font-family="${FONT_DISPLAY}" font-size="29" font-weight="700" letter-spacing="1.2">${xmlEscape(item.name)}</text>
      <text x="278" y="488" text-anchor="middle" fill="#D39A7F" font-family="${FONT_UI}" font-size="10" letter-spacing="3.5">WEAKNESS CLUE · ICON PENDING</text>
    `,
  });
}

function hakoFront() {
  return tileShell({
    category: "hako-onna",
    title: "HAKO ONNA / HIGHEST DANGER",
    accent: COLORS.blood,
    bodyA: "#0B0A09",
    bodyB: "#201011",
    seed: 700,
    status: "DANGER",
    content: `
      <g transform="translate(278 207)">
        <ellipse cx="0" cy="4" rx="209" ry="224" fill="none" stroke="${COLORS.blood}" stroke-width="1.5" stroke-dasharray="3 10" opacity=".28"/>
        <path d="M-151 131C-186 39-119-90-15-119C106-153 201-55 172 57C148 151 61 224-45 207C-105 198-135 169-151 131Z" fill="#040303" stroke="${COLORS.bloodDark}" stroke-width="4"/>
        <path d="M-121-57C-72-113 31-130 100-80C149-44 160 21 137 69C72 78-1 73-105 49C-135 18-138-28-121-57Z" fill="#BFB3A1" opacity=".38"/>
        <path d="M-111-28C-55-67 54-67 131 12C132 93 68 168-16 182C-101 196-168 112-148 35C-140 4-127-15-111-28Z" fill="#080706" opacity=".96"/>
        <path d="M-97 27C-76 4-38-2-4 13C-24 44-67 54-97 27Z" fill="#E1D4BC" opacity=".8"/>
        <path d="M20 12C54-9 94 0 116 26C86 55 43 50 20 12Z" fill="#E1D4BC" opacity=".8"/>
        <path d="M-81 23L-23 18M38 17L101 24" stroke="#070606" stroke-width="7"/>
        <path d="M-39 103C-14 88 20 88 45 104C26 132-18 140-39 103Z" fill="${COLORS.bloodDark}"/>
        <path d="M2 73L-9 157" stroke="${COLORS.blood}" stroke-width="5.5" opacity=".66"/>
        <path d="M-138 86L-81 107M126 73L69 112M-116 149L-70 119M111 159L67 124" stroke="#7B2A2D" stroke-width="2.4" opacity=".62"/>
        <path d="M-159 191C-82 159 67 159 151 198" fill="none" stroke="${COLORS.bloodDark}" stroke-width="2.2" opacity=".55"/>
      </g>
      <text x="278" y="454" text-anchor="middle" fill="#E5D8C1" font-family="${FONT_DISPLAY}" font-size="42" font-weight="700" letter-spacing="8">HAKO ONNA</text>
      <text x="278" y="486" text-anchor="middle" fill="#D16A61" font-family="${FONT_UI}" font-size="11" letter-spacing="4">PROVISIONAL DANGER ART</text>
    `,
  });
}

function backSvg() {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%" viewBox="0 0 720 720" role="img" aria-label="Story tile back">
  <defs>
    <filter id="shadow" x="-18%" y="-18%" width="136%" height="142%">
      <feDropShadow dx="0" dy="12" stdDeviation="13" flood-color="#030202" flood-opacity=".82"/>
    </filter>
    <radialGradient id="backBody" cx=".5" cy=".43" r=".72">
      <stop offset="0" stop-color="#453B32"/>
      <stop offset=".48" stop-color="#221E1A"/>
      <stop offset="1" stop-color="#0C0A09"/>
    </radialGradient>
    <radialGradient id="iris" cx=".42" cy=".38" r=".65">
      <stop offset="0" stop-color="#E0D3B8"/>
      <stop offset=".34" stop-color="#9E8967"/>
      <stop offset=".6" stop-color="#3A3027"/>
      <stop offset="1" stop-color="#080706"/>
    </radialGradient>
    <clipPath id="tileClip">
      <rect x="24" y="24" width="672" height="672" rx="${CORNER_RADIUS}"/>
    </clipPath>
  </defs>
  <g filter="url(#shadow)">
    <rect x="24" y="24" width="672" height="672" rx="42" fill="#070606" stroke="#040303" stroke-width="4"/>
    <g clip-path="url(#tileClip)">
      <rect x="28" y="28" width="664" height="664" rx="39" fill="url(#backBody)"/>
      <g transform="translate(360 336)">
        <circle r="224" fill="none" stroke="${COLORS.brass}" stroke-width="2" opacity=".33"/>
        <circle r="193" fill="none" stroke="${COLORS.brass}" stroke-width="1" stroke-dasharray="3 9" opacity=".4"/>
        <path d="M0-184C97-184 178-109 184 0C190 112 101 190 0 190C-105 190-184 98-184 0C-184-100-104-184 0-184Z" fill="url(#iris)" opacity=".54"/>
        <ellipse rx="57" ry="91" fill="#090807"/>
        <circle cx="-17" cy="-31" r="19" fill="${COLORS.paperLight}" opacity=".46"/>
        ${Array.from({ length: 30 }, (_, index) => {
          const angle = (index * Math.PI * 2) / 30;
          const inner = 76 + (index % 3) * 8;
          const outer = 166 + (index % 4) * 7;
          return `<path d="M${(Math.cos(angle) * inner).toFixed(1)} ${(Math.sin(angle) * inner).toFixed(1)}L${(Math.cos(angle) * outer).toFixed(1)} ${(Math.sin(angle) * outer).toFixed(1)}" stroke="#C3A56E" stroke-width="${index % 4 === 0 ? 1.2 : 0.55}" opacity="${index % 4 === 0 ? 0.34 : 0.2}"/>`;
        }).join("")}
      </g>
      <rect x="45" y="45" width="630" height="630" rx="27" fill="none" stroke="${COLORS.brass}" stroke-width="2" opacity=".54"/>
      ${cornerBracket(62, 62, 0, COLORS.brass)}
      ${cornerBracket(658, 62, 90, COLORS.brass)}
      ${cornerBracket(658, 658, 180, COLORS.brass)}
      ${cornerBracket(62, 658, 270, COLORS.brass)}
      <text x="360" y="642" text-anchor="middle" fill="${COLORS.warning}" opacity=".72" font-family="${FONT_UI}" font-size="10" font-weight="700" letter-spacing="2.4">BACK MASTER · ART PENDING</text>
    </g>
    <rect x="24" y="24" width="672" height="672" rx="42" fill="none" stroke="${COLORS.brass}" stroke-width="2"/>
  </g>
  <!-- layer: unified anonymous back -->
</svg>`;
}

function masterFrontSvg() {
  return tileShell({
    category: "empty",
    title: "STORY TILE / FRONT MASTER",
    status: "MASTER",
    accent: COLORS.brass,
    bodyA: "#3A332C",
    bodyB: "#1E1A17",
    seed: 999,
    footer: "SAFE AREA 56 PX · DIGITAL CANVAS 720 · EXPORT 1440",
    content: `
      <rect x="8" y="8" width="548" height="448" rx="5" fill="#0C0A09" opacity=".48" stroke="${COLORS.paper}" stroke-width="1.2" stroke-dasharray="7 7"/>
      <path d="M274 8V456M8 232H556" stroke="${COLORS.brass}" stroke-width="1" stroke-dasharray="3 7" opacity=".55"/>
      <text x="16" y="35" fill="${COLORS.warning}" font-family="${FONT_UI}" font-size="11" letter-spacing="2">SAFE CONTENT AREA</text>
      <text x="16" y="248" fill="${COLORS.paper}" opacity=".6" font-family="${FONT_UI}" font-size="10" letter-spacing="2">EVIDENCE / ICON LAYER</text>
      <text x="288" y="38" fill="${COLORS.paper}" opacity=".6" font-family="${FONT_UI}" font-size="10" letter-spacing="2">CATEGORY MARK</text>
      <text x="288" y="248" fill="${COLORS.paper}" opacity=".6" font-family="${FONT_UI}" font-size="10" letter-spacing="2">TYPE / NUMBER LAYER</text>
    `,
  });
}

function statePreviewMarkup() {
  return `
    <section class="states">
      <div class="section-head">
        <span>UI STATE CONTRACT</span>
        <small>Identical dimensions · no hidden identity on back</small>
      </div>
      <div class="state-grid">
        <figure class="state">
          <div class="state-art"><img src="../backs/story-tile-back.svg" alt=""></div>
          <figcaption><b>FACE DOWN</b><span>统一背面</span></figcaption>
        </figure>
        <figure class="state">
          <div class="state-art"><img src="../fronts/diary/ST-DIARY-03-front.svg" alt=""></div>
          <figcaption><b>FACE UP</b><span>正面，已揭示</span></figcaption>
        </figure>
        <figure class="state state-selected">
          <div class="state-art"><img src="../fronts/combination/ST-COMBINATION-03-front.svg" alt=""></div>
          <figcaption><b>SELECTED</b><span>黄铜细光</span></figcaption>
        </figure>
        <figure class="state state-taken">
          <div class="state-art"><img src="../fronts/item/ST-ITEM-03-front.svg" alt=""></div>
          <figcaption><b>TAKEN</b><span>离场 / 弱化</span></figcaption>
        </figure>
      </div>
    </section>`;
}

function previewHtml(uniqueAssets) {
  const figures = uniqueAssets
    .map(
      (asset) => `<figure class="tile">
        <div class="art"><img src="../${asset.sourceRelative.replace("\\\\", "/")}" alt="${xmlEscape(asset.name)}" loading="eager"></div>
        <figcaption><b>${xmlEscape(asset.id)}</b><span>${xmlEscape(asset.name)}</span></figcaption>
      </figure>`,
    )
    .join("");
  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>箱女 · 故事板块母版</title>
  <style>
    * { box-sizing: border-box; }
    html, body { margin: 0; min-height: 100%; background: #100e0c; }
    body {
      color: #e8ddc8;
      font-family: "Microsoft YaHei", "Noto Sans CJK SC", sans-serif;
      background:
        radial-gradient(circle at 50% 0%, rgba(142,32,39,.16), transparent 32rem),
        linear-gradient(135deg, #181411, #090807 58%, #17100f);
      padding: 34px 36px 44px;
    }
    header { display: flex; align-items: flex-end; justify-content: space-between; gap: 24px; margin-bottom: 22px; }
    h1 { margin: 0; font: 700 34px/1 Georgia, "Palatino Linotype", serif; letter-spacing: 2px; color: #e8ddc8; }
    .kicker { margin: 8px 0 0; color: #bfa66f; font-size: 11px; letter-spacing: 3px; text-transform: uppercase; }
    .status { border: 1px solid #9a7747; padding: 10px 14px; color: #e1b65a; font: 700 11px/1.5 "Arial Narrow", sans-serif; letter-spacing: 2px; text-align: right; }
    .grid { display: grid; grid-template-columns: repeat(6, 216px); gap: 18px; }
    .tile { margin: 0; min-width: 0; }
    .art { width: 216px; height: 216px; background: transparent; }
    .art img { display: block; width: 100%; height: 100%; }
    figcaption { padding: 5px 3px 0; display: flex; justify-content: space-between; gap: 8px; min-width: 0; }
    figcaption b { color: #c4a76b; font: 700 9px/1.3 "Arial Narrow", sans-serif; letter-spacing: .8px; white-space: nowrap; }
    figcaption span { color: #8e8375; font-size: 9px; line-height: 1.3; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .states { margin-top: 26px; border-top: 1px solid rgba(154,119,71,.45); padding-top: 18px; }
    .section-head { display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 12px; }
    .section-head span { color: #c4a76b; font: 700 13px/1 "Arial Narrow", sans-serif; letter-spacing: 3px; }
    .section-head small { color: #76695b; font-size: 9px; letter-spacing: 1.4px; }
    .state-grid { display: grid; grid-template-columns: repeat(4, 216px); gap: 18px; }
    .state { margin: 0; }
    .state-art { width: 216px; height: 216px; transition: filter .2s, box-shadow .2s; }
    .state-art img { display: block; width: 100%; height: 100%; }
    .state figcaption { display: flex; flex-direction: column; gap: 2px; }
    .state figcaption b { color: #e1b65a; }
    .state figcaption span { color: #8e8375; font-size: 9px; }
    .state-selected .state-art { box-shadow: 0 0 0 2px #c4a76b, 0 0 24px rgba(196,167,107,.5); border-radius: 22px; filter: brightness(1.08) saturate(1.08); }
    .state-taken .state-art { filter: grayscale(.78) brightness(.42); opacity: .6; }
    footer { margin-top: 24px; display: flex; justify-content: space-between; color: #6e6257; font: 10px/1.5 "Arial Narrow", sans-serif; letter-spacing: 1.2px; }
  </style>
</head>
<body>
  <header>
    <div>
      <h1>故事板块母版 · Archive Afterimage</h1>
      <p class="kicker">WizKids English 4th Edition reference · all art provisional</p>
    </div>
    <div class="status">35 UNIQUE FRONTS<br>1 SHARED BACK<br>58 STABLE IDS</div>
  </header>
  <main class="grid">${figures}
    <figure class="tile">
      <div class="art"><img src="../backs/story-tile-back.svg" alt="Unified provisional story tile back"></div>
      <figcaption><b>BACK</b><span>统一背面母版</span></figcaption>
    </figure>
  </main>
  ${statePreviewMarkup().trimStart()}
  <footer>
    <span>720 × 720 DESIGN / 1440 × 1440 EXPORT</span>
    <span>NO CATEGORY, NUMBER, OR NAME ON BACK</span>
  </footer>
</body>
</html>`;
}

function buildUniqueAssets() {
  const assets = [];
  assets.push({
    id: "ST-EMPTY-01",
    category: "empty",
    name: "Empty",
    sourceRelative: "fronts/empty/ST-EMPTY-01-front.svg",
    svg: emptyFront(),
  });
  for (let number = 1; number <= 10; number += 1) {
    const id = `ST-DIARY-${String(number).padStart(2, "0")}`;
    assets.push({
      id,
      category: "diary",
      officialNumber: number,
      name: `Diary Page ${number}`,
      sourceRelative: `fronts/diary/${id}-front.svg`,
      svg: diaryFront(number),
    });
  }
  for (let number = 1; number <= 6; number += 1) {
    const id = `ST-COMBINATION-${String(number).padStart(2, "0")}`;
    assets.push({
      id,
      category: "combination",
      officialNumber: number,
      name: `Combination ${number}`,
      sourceRelative: `fronts/combination/${id}-front.svg`,
      svg: combinationFront(number),
    });
  }
  HAKOBITO_COLORS.forEach((entry, index) => {
    const id = `ST-HAKOBITO-${entry.slot}`;
    assets.push({
      id,
      category: "hakobito",
      name: `Hakobito Color Slot ${entry.slot}`,
      sourceRelative: `fronts/hakobito/${id}-front.svg`,
      svg: hakobitoFront(index, entry.color, entry.label),
    });
  });
  ITEMS.forEach((item, index) => {
    assets.push({
      id: item.id,
      category: "item",
      name: item.name,
      sourceRelative: `fronts/item/${item.id}-front.svg`,
      svg: itemFront(item, index),
    });
  });
  WEAKNESSES.forEach((item, index) => {
    assets.push({
      id: item.id,
      category: "weakness",
      name: item.name,
      sourceRelative: `fronts/weakness/${item.id}-front.svg`,
      svg: weaknessFront(item, index),
    });
  });
  assets.push({
    id: "ST-HAKO-01",
    category: "hako-onna",
    name: "Hako Onna",
    sourceRelative: "fronts/hako-onna/ST-HAKO-01-front.svg",
    svg: hakoFront(),
  });
  return assets;
}

function makeAssetRecord(unique, overrides = {}) {
  return {
    id: unique.id,
    category: unique.category,
    officialNumber: unique.officialNumber ?? null,
    displayName: unique.name,
    front: `assets/story-tiles/exports/${unique.id}-front.png`,
    back: "assets/story-tiles/exports/story-tile-back.png",
    verification: "pending",
    source: "RULEBOOK pp.2,5; WizKids official component photographs",
    notes: "Digital layout prototype. Physical dimensions, flat official artwork, and production bleed remain pending.",
    ...overrides,
  };
}

function buildMappings(uniqueAssets) {
  const uniqueById = new Map(uniqueAssets.map((asset) => [asset.id, asset]));
  const mappings = [];
  const empty = uniqueById.get("ST-EMPTY-01");
  for (let number = 1; number <= 24; number += 1) {
    const id = `ST-EMPTY-${String(number).padStart(2, "0")}`;
    mappings.push(
      makeAssetRecord(empty, {
        id,
        displayName: "Empty",
        notes: "Shares the single Empty front. Category and replacement role are confirmed; exact official face and physical size remain pending.",
      }),
    );
  }
  for (let number = 1; number <= 10; number += 1) {
    const unique = uniqueById.get(`ST-DIARY-${String(number).padStart(2, "0")}`);
    mappings.push(
      makeAssetRecord(unique, {
        source: "RULEBOOK pp.2,5; official story-tile and Diary-card photographs",
        notes: "Diary number and generic Peek placement are confirmed. Exact official face art and physical specification remain pending.",
      }),
    );
  }
  for (let number = 1; number <= 6; number += 1) {
    const unique = uniqueById.get(`ST-COMBINATION-${String(number).padStart(2, "0")}`);
    mappings.push(
      makeAssetRecord(unique, {
        source: "RULEBOOK pp.2,4,5,21; official component photograph",
        notes: "Combination number and generic Peek/pickup rule are confirmed. Exact official face art and physical specification remain pending.",
      }),
    );
  }
  for (let number = 1; number <= 4; number += 1) {
    const id = `ST-HAKOBITO-${String(number).padStart(2, "0")}`;
    const unique = uniqueById.get(id);
    mappings.push(
      makeAssetRecord(unique, {
        source: "RULEBOOK pp.2,4,5,23; official component photograph",
        notes: "Official Hakobito death effect is confirmed. Precise visitor-color-to-ID mapping, exact hues, and official face art remain pending.",
      }),
    );
  }
  ITEMS.forEach((item) => {
    const unique = uniqueById.get(item.id);
    mappings.push(
      makeAssetRecord(unique, {
        source: "RULEBOOK pp.2,5,14,20-22; official component photograph",
        notes: "Official item name is confirmed; icon and front artwork are original provisional placeholders. Physical specification remains pending.",
      }),
    );
  });
  WEAKNESSES.forEach((item) => {
    const unique = uniqueById.get(item.id);
    mappings.push(
      makeAssetRecord(unique, {
        source: "RULEBOOK pp.2,4,5,22; official component photograph",
        notes: "Weakness name and red-cross visual direction are confirmed. Exact official icon art and physical specification remain pending.",
      }),
    );
  });
  const hako = uniqueById.get("ST-HAKO-01");
  mappings.push(
    makeAssetRecord(hako, {
      source: "RULEBOOK pp.2,5,8,14,23; official component photographs",
      notes: "Hako Onna identity and lethal Peek effect are confirmed. The danger image is an original provisional composition; official art remains pending.",
    }),
  );
  return mappings;
}

function validate(uniqueAssets, mappings) {
  if (uniqueAssets.length !== 35) {
    throw new Error(`Expected 35 unique fronts, got ${uniqueAssets.length}`);
  }
  if (mappings.length !== 58) {
    throw new Error(`Expected 58 mappings, got ${mappings.length}`);
  }
  const counts = Object.fromEntries(
    Object.keys(CATEGORY_LABELS).map((category) => [category, 0]),
  );
  for (const asset of mappings) {
    counts[asset.category] += 1;
  }
  const expected = {
    empty: 24,
    diary: 10,
    combination: 6,
    hakobito: 4,
    item: 10,
    weakness: 3,
    "hako-onna": 1,
  };
  for (const [category, count] of Object.entries(expected)) {
    if (counts[category] !== count) {
      throw new Error(`Category ${category}: expected ${count}, got ${counts[category]}`);
    }
  }
  const ids = mappings.map((asset) => asset.id);
  if (new Set(ids).size !== ids.length) {
    throw new Error("Duplicate story tile IDs detected");
  }
  return counts;
}

function svgToPng(svgRelativePath, pngRelativePath, size = EXPORT_SIZE, edgePath, profileDir) {
  const svgPath = path.join(TILE_ROOT, svgRelativePath);
  const pngPath = path.join(TILE_ROOT, pngRelativePath);
  mkdirSync(path.dirname(pngPath), { recursive: true });
  const fileUrl = `file:///${svgPath.replaceAll("\\", "/")}`;
  execFileSync(
    edgePath,
    [
      "--headless=new",
      "--disable-gpu",
      "--no-sandbox",
      "--hide-scrollbars",
      "--default-background-color=00000000",
      `--user-data-dir=${profileDir}`,
      `--window-size=${size},${size}`,
      `--screenshot=${pngPath}`,
      fileUrl,
    ],
    { stdio: "ignore", windowsHide: true },
  );
  for (let attempt = 0; attempt < 30; attempt += 1) {
    if (existsSync(pngPath) && readFileSync(pngPath).length > 1000) {
      return;
    }
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 100);
  }
  throw new Error(`PNG render did not finish: ${pngRelativePath}`);
}

function renderPreview(edgePath, profileDir) {
  const previewPath = path.join(TILE_ROOT, "story-tile-preview.png");
  execFileSync(
    edgePath,
    [
      "--headless=new",
      "--disable-gpu",
      "--no-sandbox",
      "--hide-scrollbars",
      `--user-data-dir=${profileDir}`,
      "--window-size=1600,1900",
      `--screenshot=${previewPath}`,
      `file:///${path.join(TILE_ROOT, "source/story-tile-gallery.html").replaceAll("\\", "/")}`,
    ],
    { stdio: "ignore", windowsHide: true },
  );
  for (let attempt = 0; attempt < 30; attempt += 1) {
    if (existsSync(previewPath) && readFileSync(previewPath).length > 1000) {
      return;
    }
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 100);
  }
  throw new Error("Preview PNG render did not finish");
}

function findEdge() {
  const candidates = [
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  ];
  const found = candidates.find((candidate) => existsSync(candidate));
  if (!found) {
    throw new Error("No Chromium browser found for SVG rendering");
  }
  return found;
}

function main() {
  ensureDir("fronts");
  ensureDir("backs");
  ensureDir("exports");

  const uniqueAssets = buildUniqueAssets();
  const mappings = buildMappings(uniqueAssets);
  const counts = validate(uniqueAssets, mappings);

  for (const asset of uniqueAssets) {
    writeText(asset.sourceRelative, `${asset.svg}\n`);
  }
  writeText("backs/story-tile-back.svg", `${backSvg()}\n`);
  writeText("master/story-tile-front-master.svg", `${masterFrontSvg()}\n`);
  writeText("master/story-tile-back-master.svg", `${backSvg()}\n`);

  const manifest = {
    schemaVersion: 1,
    generatedAt: "2026-11-26",
    baseline: "WizKids English 4th Edition (2019)",
    purpose: "Private digital story-tile art masters and 58 stable ID mappings",
    specification: {
      aspectRatio: "1:1",
      designCanvas: { width: 720, height: 720 },
      exportCanvas: { width: EXPORT_SIZE, height: EXPORT_SIZE },
      safeMargin: SAFE_INSET,
      cornerRadius: CORNER_RADIUS,
      transparentOuterGutter: OUTER_GUTTER,
      physicalSize: "pending",
      officialBleed: "pending",
      physicalCornerRadius: "pending",
      unifiedBack: "visually indicated by official photographs; exact flat master and print specification pending",
      hakobitoColorMapping: "pending",
    },
    summary: {
      stableIds: mappings.length,
      uniqueFronts: uniqueAssets.length,
      sharedBacks: 1,
      categoryCounts: counts,
      verification: {
        confirmed: 0,
        pending: mappings.length,
        conflict: 0,
      },
    },
    states: {
      faceDown: "Use the unified back; expose no category, number, or name.",
      faceUp: "Use the mapped front asset.",
      selected: "Add a 2px brass outline and restrained brass glow outside the tile.",
      taken: "Reduce to 42% brightness and 22% desaturation when retained in a tray; otherwise hide.",
      disabled: "Reduce saturation but preserve number and primary silhouette."
    },
    assets: mappings,
  };
  writeText("story-tile-assets.json", `${JSON.stringify(manifest, null, 2)}\n`);

  const galleryHtml = previewHtml(uniqueAssets);
  writeText("source/story-tile-gallery.html", galleryHtml);

  if (process.argv.includes("--svg-only")) {
    console.log(JSON.stringify({ uniqueFronts: uniqueAssets.length, mappings: mappings.length, counts }, null, 2));
    return;
  }

  const edge = findEdge();
  const profileDir = path.join(os.tmpdir(), `hako-story-tile-render-${process.pid}`);
  mkdirSync(profileDir, { recursive: true });
  if (process.argv.includes("--preview-only")) {
    renderPreview(edge, profileDir);
    return;
  }
  for (const [index, asset] of uniqueAssets.entries()) {
    const pngRelative = `exports/${asset.id}-front.png`;
    svgToPng(asset.sourceRelative, pngRelative, EXPORT_SIZE, edge, profileDir);
    console.log(`rendered ${index + 1}/${uniqueAssets.length}: ${pngRelative}`);
  }
  svgToPng(
    "backs/story-tile-back.svg",
    "exports/story-tile-back.png",
    EXPORT_SIZE,
    edge,
    profileDir,
  );

  renderPreview(edge, profileDir);

  console.log(JSON.stringify({ uniqueFronts: uniqueAssets.length, mappings: mappings.length, counts }, null, 2));
}

main();
