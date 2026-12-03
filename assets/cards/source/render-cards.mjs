import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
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
const CARDS_ROOT = path.resolve(SCRIPT_DIR, "..");
const PROJECT_ROOT = path.resolve(CARDS_ROOT, "../..");
const BASELINE_MANIFEST_PATH = path.join(PROJECT_ROOT, "assets/art-content-manifest.json");
const GENERATED_DATE = "2026-11-30";
const DESIGN = { width: 720, height: 1080 };
const EXPORT = { width: 1440, height: 2160 };
const SAFE = { left: 52, right: 668, top: 56, bottom: 1024 };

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
};

const FONT_DISPLAY = "Georgia, 'Palatino Linotype', 'Times New Roman', serif";
const FONT_HAND = "'Segoe Print', 'Bradley Hand', 'Palatino Linotype', cursive";
const FONT_UI = "'Bahnschrift SemiCondensed', 'Arial Narrow', 'Microsoft YaHei', sans-serif";

const CATEGORY = {
  power: "hako-power",
  time: "time-of-despair",
  diary: "diary",
  visitor: "visitor-item",
  noise: "noise",
};

const BACKS = [
  {
    id: "BACK-POWER",
    appliesTo: "P01-P12",
    filename: "card-BACK-POWER-1440x2160.png",
    source: "backs/card-BACK-POWER.svg",
    variant: "power",
  },
  {
    id: "BACK-TIME",
    appliesTo: "T01",
    filename: "card-BACK-TIME-1440x2160.png",
    source: "backs/card-BACK-TIME.svg",
    variant: "time",
  },
  {
    id: "BACK-DIARY",
    appliesTo: "D01-D12",
    filename: "card-BACK-DIARY-1440x2160.png",
    source: "backs/card-BACK-DIARY.svg",
    variant: "diary",
  },
  {
    id: "BACK-VISITOR-ITEM",
    appliesTo: "V01-V13",
    filename: "card-BACK-VISITOR-ITEM-1440x2160.png",
    source: "backs/card-BACK-VISITOR-ITEM.svg",
    variant: "visitor",
  },
  {
    id: "BACK-NOISE",
    appliesTo: "N01-N06",
    filename: "card-BACK-NOISE-1440x2160.png",
    source: "backs/card-BACK-NOISE.svg",
    variant: "noise",
  },
];

const LEGACY_NOISE_HASHES = {
  N01: "3D6884D88A491FCE4B7DCB2AED8A33B2D8E340D4730AEE6A63271F3426E10B3A",
  N02: "E0D08831F8FDA800BFEB497F9C982305ABC72708DE005D610A77C81650512EB6",
  N03: "8A94638A4FA7E359BE761B3D1DF2A232FDC01187A772310484C63168D6D7EB52",
  N04: "DC08EC1BEC75C2C7F3EF80AE02B625624B80CBDFC4EC6E7DED4475F2F4D8A30C",
  N05: "CFA793FBFE117055CFC7064EACD1CF6DA7487F446B01906D19F87649AE5DBAF2",
  N06: "D416A1E71B42FD7A1E13AC6397D1168E42690E7A81037E993341B2C3CFEADC3B",
};

const CONFLICT_IDS = new Set(["P11", "V12"]);
const PRIVATE_HOUSE_RULE_IDS = new Set(["V04", "V05", "V06"]);
const PRIVATE_HOUSE_RULE_WARNING =
  "IF THE HAKO ONNA IS IN YOUR ROOM, YOU DIE.\nTHE ITEM DOES NOT RESOLVE.";
const PRIVATE_HOUSE_RULE_FACE_COPY = Object.freeze({
  V04: {
    title: "Camera",
    action: "MAIN ACTION · USE ONCE.",
    body:
      "Choose any public room. You learn only whether that room currently contains at least one Diary tile in a Shadow.\nYou do not learn its number, Shadow, count, stack order, or any other tile type.",
  },
  V05: {
    title: "Flashlight",
    action: "MAIN ACTION · USE ONCE.",
    body:
      "Choose one occupied Shadow in your current room. You privately inspect every tile stacked there.\nDo not trigger, take, move, or change any tile. Finding an enemy does not kill you, but ends this item action immediately.",
  },
  V06: {
    title: "Crowbar",
    action: "MAIN ACTION · USE ONCE.",
    body:
      "If a Door Barrier is attached to a connection from your current room, remove it.\nCannot be used without a legal Barrier. Removing it does not alter P03's activation history.",
  },
});

const VISITOR_ICONS = {
  V01: `
    <rect x="-62" y="-132" width="124" height="264" rx="24" fill="#171514" stroke="#C4A76B" stroke-width="3"/>
    <rect x="-48" y="-106" width="96" height="198" rx="10" fill="#312B26" stroke="#80684A" stroke-width="1.5"/>
    <circle cx="0" cy="111" r="6" fill="#9A7747"/>
    <path d="M-28 -71C9 -99 44 -71 30 4C20 63 -5 78 -38 63" fill="none" stroke="#E8DDC8" stroke-width="4" opacity=".48"/>
    <path d="M-36 -54L32 59" stroke="#D7C9B0" stroke-width="7" opacity=".17"/>`,
  V02: `
    <path d="M-115 102C-63 24 -9 -46 65 -115M115 110C55 32 6 -39 -65 -115" fill="none" stroke="#E8DDC8" stroke-width="11" stroke-linecap="round"/>
    <path d="M-65 -115C-24 -76 14 -38 65 -115" fill="none" stroke="#C4A76B" stroke-width="8" stroke-linecap="round"/>
    <circle cx="-65" cy="-115" r="12" fill="#5A171B" stroke="#D7C9B0" stroke-width="2"/>
    <circle cx="65" cy="-115" r="12" fill="#5A171B" stroke="#D7C9B0" stroke-width="2"/>
    <path d="M-92 74C-37 86 38 84 96 56" fill="none" stroke="#9A7747" stroke-width="1.5" stroke-dasharray="4 7" opacity=".6"/>`,
  V03: `
    <circle cx="0" cy="-16" r="142" fill="#4A4034" stroke="#C4A76B" stroke-width="3"/>
    <circle cx="0" cy="-16" r="119" fill="none" stroke="#D7C9B0" stroke-width="1.2" stroke-dasharray="4 7" opacity=".45"/>
    <path d="M-48 82C-70 22 -49 -78 0 -104C50 -79 73 23 48 82L0 119Z" fill="#1C1815" stroke="#E8DDC8" stroke-width="3"/>
    <circle cx="0" cy="5" r="30" fill="none" stroke="#C4A76B" stroke-width="3"/>
    <path d="M-98 -43L-18 -13M98 -43L18 -13M-99 42L-11 15M99 42L11 15" stroke="#D7C9B0" stroke-width="2" opacity=".38"/>`,
  V04: `
    <rect x="-155" y="-91" width="310" height="184" rx="20" fill="#171411" stroke="#C4A76B" stroke-width="4"/>
    <path d="M-155 -50H-184V44H-155M155 -50H184V44H155" fill="#2D2420" stroke="#9A7747" stroke-width="3"/>
    <path d="M-120 -91L-98 -125H74L96 -91" fill="#403228" stroke="#C4A76B" stroke-width="3"/>
    <circle cx="15" cy="-3" r="77" fill="#090807" stroke="#E8DDC8" stroke-width="6"/>
    <circle cx="15" cy="-3" r="49" fill="none" stroke="#8E2027" stroke-width="3" opacity=".78"/>
    <circle cx="15" cy="-3" r="23" fill="#6B211F" stroke="#D7C9B0" stroke-width="2"/>
    <path d="M-18 -16C-2 -36 27 -34 44 -6C31 18 4 26 -16 14C-29 5 -30 -5 -18 -16Z" fill="#D7C9B0" opacity=".72"/>
    <circle cx="7" cy="-6" r="9" fill="#171514"/>
    <path d="M-133 -54H-53M-133 -22H-91M-133 10H-73" stroke="#D7C9B0" stroke-width="3" opacity=".28"/>
    <path d="M-81 -129H-41" stroke="#8E2027" stroke-width="8"/>
    <circle cx="121" cy="-45" r="16" fill="#8E2027" stroke="#D7C9B0" stroke-width="2"/>
    <path d="M-142 57H142" stroke="#9A7747" stroke-width="1.5" opacity=".55"/>`,
  V05: `
    <path d="M-221 44L84 -128L222 -55L-88 124Z" fill="#D7C9B0" opacity=".075"/>
    <g transform="rotate(-29)">
      <rect x="-168" y="-35" width="262" height="70" rx="30" fill="#27201B" stroke="#C4A76B" stroke-width="4"/>
      <path d="M58 -39H132L171 -61V61L132 39H58Z" fill="#514334" stroke="#E8DDC8" stroke-width="3"/>
      <path d="M91 -27H142L164 -43V43L142 27H91Z" fill="#BFAE8E"/>
      <path d="M-165 -18H-214V18H-165" fill="#171514" stroke="#9A7747" stroke-width="3"/>
      <path d="M-60 -35V35M-11 -35V35M38 -35V35" stroke="#9A7747" stroke-width="2" opacity=".5"/>
    </g>
    <path d="M-220 112C-47 143 96 133 222 102" fill="none" stroke="#9A7747" stroke-width="2" stroke-dasharray="6 8" opacity=".45"/>
    <g transform="translate(87 34) rotate(8)">
      <rect x="-64" y="-32" width="128" height="64" fill="#171311" stroke="#D7C9B0" stroke-width="2"/>
      <path d="M-44 -32V32M-13 -32V32M18 -32V32M49 -32V32" stroke="#8E2027" stroke-width="2" opacity=".72"/>
    </g>
    <g transform="translate(-90 55) rotate(-11)">
      <rect x="-60" y="-30" width="120" height="60" fill="#171311" stroke="#D7C9B0" stroke-width="2" opacity=".64"/>
      <path d="M-40 -30V30M-10 -30V30M20 -30V30M50 -30V30" stroke="#9A7747" stroke-width="2" opacity=".52"/>
    </g>`,
  V06: `
    <rect x="-242" y="-140" width="484" height="280" fill="#30241D" stroke="#6E4F35" stroke-width="3"/>
    <path d="M-242 -126H242M-238 -84H238M-236 -35H236M-234 16H234M-232 71H232M-230 126H230" stroke="#5E402E" stroke-width="2" opacity=".45"/>
    <path d="M54 -140L89 140L135 -140M75 -140L106 140L154 -140" fill="none" stroke="#120F0D" stroke-width="13"/>
    <path d="M36 -140L54 -56L79 -8L72 140M135 -140L122 -61L103 -10L115 140" fill="none" stroke="#BDA98A" stroke-width="4" opacity=".35"/>
    <path d="M-174 -192L79 -24L53 34L14 19L-6 140L-75 145L-42 15L-89 0L-135 79L-213 -22Z" fill="#191716" stroke="#C4A76B" stroke-width="4"/>
    <path d="M-174 -192L79 -24" stroke="#E8DDC8" stroke-width="6" opacity=".28"/>
    <path d="M-154 -170L-34 -87L-47 -59L-105 -103L-135 -49L-188 -91Z" fill="#171514" stroke="#9A7747" stroke-width="2"/>
    <path d="M-44 139L-12 92L18 126L52 68" fill="none" stroke="#8E2027" stroke-width="5" opacity=".64"/>
    <path d="M184 -99C151 -82 143 -33 171 -4C195 19 235 2 240 -31C243 -61 218 -75 197 -59C179 -44 188 -19 207 -23" fill="none" stroke="#C4A76B" stroke-width="4" opacity=".65"/>
    <circle cx="-166" cy="66" r="13" fill="#33241C" stroke="#9A7747" stroke-width="2"/>`,
  V07: `
    <rect x="-132" y="-86" width="264" height="180" rx="4" fill="#D7C9B0" stroke="#C4A76B" stroke-width="3"/>
    <path d="M-132 -86L0 18L132 -86M-132 94L-18 6M132 94L18 6" fill="none" stroke="#6D5B45" stroke-width="3"/>
    <path d="M-68 122C-43 82 43 82 68 122" fill="none" stroke="#8E2027" stroke-width="5" opacity=".65"/>
    <circle cx="83" cy="-114" r="34" fill="#5A171B" stroke="#D7C9B0" stroke-width="1.5"/>
    <path d="M71 -115H95M83 -127V-103" stroke="#E8DDC8" stroke-width="2"/>`,
  V08: `
    <rect x="-72" y="-137" width="144" height="274" rx="16" fill="#1A1816" stroke="#C4A76B" stroke-width="3"/>
    <rect x="-53" y="-104" width="106" height="77" rx="4" fill="#4B4035" stroke="#D7C9B0" stroke-width="1.4"/>
    <path d="M-35 157V236L-8 206L8 242L28 231L8 192L44 174L-35 157Z" fill="#151312" stroke="#D7C9B0" stroke-width="3"/>
    <path d="M-18 126H18M-18 145H18" stroke="#C4A76B" stroke-width="4"/>
    <circle cx="0" cy="-45" r="18" fill="#171514" stroke="#D7C9B0" stroke-width="1.5"/>`,
  V10: `
    <circle cx="0" cy="-82" r="83" fill="#BDA98A" stroke="#C4A76B" stroke-width="3"/>
    <path d="M-65 -44C-45 -7 45 -7 65 -44" fill="none" stroke="#6D5743" stroke-width="3"/>
    <circle cx="-30" cy="-98" r="8" fill="#171514"/>
    <circle cx="30" cy="-98" r="8" fill="#171514"/>
    <path d="M-44 -126L-85 -166M44 -126L85 -166M0 -165V-218" fill="none" stroke="#D7C9B0" stroke-width="2" opacity=".65"/>
    <path d="M-45 5L-82 146L82 146L45 5Z" fill="#332925" stroke="#9A7747" stroke-width="3"/>
    <path d="M-62 155L-110 226M62 155L110 226" stroke="#D7C9B0" stroke-width="4" opacity=".55"/>`,
  V11: `
    <rect x="-142" y="-82" width="284" height="206" rx="14" fill="#4A3E32" stroke="#C4A76B" stroke-width="4"/>
    <path d="M-50 -82V-118H50V-82M-142 19H142M-96 -42H96" fill="none" stroke="#E8DDC8" stroke-width="5"/>
    <rect x="-26" y="-68" width="52" height="38" rx="4" fill="#9A7747" stroke="#171514" stroke-width="2"/>
    <circle cx="-92" cy="88" r="17" fill="#171514"/>
    <circle cx="92" cy="88" r="17" fill="#171514"/>
    <path d="M-114 136H114" stroke="#D7C9B0" stroke-width="2" opacity=".45"/>`,
  V12: `
    <ellipse cx="0" cy="-50" rx="126" ry="45" fill="none" stroke="#C4A76B" stroke-width="16"/>
    <ellipse cx="0" cy="-50" rx="126" ry="45" fill="none" stroke="#171514" stroke-width="2" opacity=".55"/>
    <path d="M-75 17L57 124L99 23" fill="none" stroke="#E8DDC8" stroke-width="6" stroke-linejoin="round"/>
    <path d="M-87 -24L-44 35L15 28L61 -22" fill="none" stroke="#9A7747" stroke-width="2"/>
    <circle cx="93" cy="20" r="12" fill="#8E2027" stroke="#D7C9B0" stroke-width="2"/>`,
  V13: `
    <path d="M-168 -65C-120 -128 -34 -136 0 -81C34 -136 120 -128 168 -65L112 90C56 129 -56 129 -112 90Z" fill="#1B1917" stroke="#C4A76B" stroke-width="4"/>
    <path d="M-133 -51C-86 -83 -25 -74 0 -36C25 -74 86 -83 133 -51L87 65C49 84 -49 84 -87 65Z" fill="#5E1B20" stroke="#D7C9B0" stroke-width="2"/>
    <path d="M-48 -15C-27 -46 27 -46 48 -15" fill="none" stroke="#E8DDC8" stroke-width="4"/>
    <path d="M-168 -45L-230 -78M168 -45L230 -78" stroke="#D7C9B0" stroke-width="4" opacity=".6"/>`,
};

function xmlEscape(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

function normalizedRelative(relativePath) {
  return relativePath.replaceAll("\\", "/");
}

function projectPath(relativePath) {
  return path.join(PROJECT_ROOT, ...normalizedRelative(relativePath).split("/"));
}

function cardsPath(relativePath) {
  return path.join(CARDS_ROOT, ...normalizedRelative(relativePath).split("/"));
}

function ensureDir(relativePath) {
  mkdirSync(cardsPath(relativePath), { recursive: true });
}

function writeCardsText(relativePath, content) {
  const target = cardsPath(relativePath);
  mkdirSync(path.dirname(target), { recursive: true });
  writeFileSync(target, content, "utf8");
}

function sha256(filePath) {
  return createHash("sha256").update(readFileSync(filePath)).digest("hex").toUpperCase();
}

function seededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

function paperFibres(seed, count = 120) {
  const random = seededRandom(seed);
  return Array.from({ length: count }, () => {
    const x = random() * DESIGN.width;
    const y = random() * DESIGN.height;
    const length = 5 + random() * 44;
    const angle = -12 + random() * 24;
    return `<path d="M${x.toFixed(1)} ${y.toFixed(1)}l${length.toFixed(1)} 0" transform="rotate(${angle.toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)})" stroke="#1C1713" stroke-width="${(0.25 + random() * 0.55).toFixed(2)}" opacity="${(0.025 + random() * 0.055).toFixed(3)}"/>`;
  }).join("");
}

function scratches(seed, count = 24, light = COLORS.paperLight) {
  const random = seededRandom(seed);
  return Array.from({ length: count }, () => {
    const x1 = 34 + random() * 652;
    const y1 = 34 + random() * 1012;
    const x2 = x1 + (random() - 0.5) * 160;
    const y2 = y1 + (random() - 0.5) * 35;
    return `<path d="M${x1.toFixed(1)} ${y1.toFixed(1)}L${x2.toFixed(1)} ${y2.toFixed(1)}" stroke="${light}" stroke-width="${(0.35 + random()).toFixed(2)}" opacity="${(0.025 + random() * 0.09).toFixed(3)}"/>`;
  }).join("");
}

function cornerReg(x, y, rotation, color = COLORS.brass, size = 17) {
  return `<g transform="translate(${x} ${y}) rotate(${rotation})" fill="none" stroke="${color}" stroke-width="1.1" opacity=".7">
    <path d="M0 ${size}V0H${size}"/>
    <path d="M5 ${size - 5}V5H${size - 5}" opacity=".45"/>
    <circle cx="6" cy="6" r="1.4" fill="${color}" stroke="none"/>
  </g>`;
}

function baseDefs(seed, accent = COLORS.brass) {
  return `<defs>
    <filter id="roughInk" x="-10%" y="-10%" width="120%" height="120%">
      <feTurbulence type="fractalNoise" baseFrequency=".018" numOctaves="2" seed="${seed}" result="noise"/>
      <feDisplacementMap in="SourceGraphic" in2="noise" scale="1.1" xChannelSelector="R" yChannelSelector="G"/>
    </filter>
    <radialGradient id="bodySmoke" cx=".46" cy=".34" r=".78">
      <stop offset="0" stop-color="#4A4038"/>
      <stop offset=".45" stop-color="#25211F"/>
      <stop offset="1" stop-color="#100E0D"/>
    </radialGradient>
    <linearGradient id="paperWash" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#E8DDC8"/>
      <stop offset=".58" stop-color="#D7C9B0"/>
      <stop offset="1" stop-color="#BFAF93"/>
    </linearGradient>
    <pattern id="paperGrain" width="23" height="19" patternUnits="userSpaceOnUse">
      <circle cx="4" cy="7" r=".55" fill="#3A2D23" opacity=".13"/>
      <path d="M0 16C6 13 10 18 16 15S20 13 23 16" fill="none" stroke="#7B6852" stroke-width=".45" opacity=".12"/>
    </pattern>
    <pattern id="smokeGrain" width="31" height="27" patternUnits="userSpaceOnUse">
      <path d="M0 7C9 1 14 14 23 8S28 5 31 9M0 23C8 18 13 24 23 18S28 17 31 21" fill="none" stroke="#E8DDC8" stroke-width=".45" opacity=".055"/>
      <circle cx="13" cy="13" r=".6" fill="#E8DDC8" opacity=".12"/>
    </pattern>
    <clipPath id="cardClip"><rect x="0" y="0" width="720" height="1080" rx="20"/></clipPath>
    <clipPath id="innerSafe"><rect x="${SAFE.left}" y="${SAFE.top}" width="${SAFE.right - SAFE.left}" height="${SAFE.bottom - SAFE.top}" rx="7"/></clipPath>
    <linearGradient id="accentFade" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="${accent}" stop-opacity="0"/>
      <stop offset=".25" stop-color="${accent}" stop-opacity=".9"/>
      <stop offset=".75" stop-color="${accent}" stop-opacity=".9"/>
      <stop offset="1" stop-color="${accent}" stop-opacity="0"/>
    </linearGradient>
  </defs>`;
}

function frameShell({ seed, accent = COLORS.brass, body = "dark", content }) {
  const isPaper = body === "paper";
  const base = isPaper
    ? `<rect width="720" height="1080" fill="url(#paperWash)"/>
       <rect width="720" height="1080" fill="url(#paperGrain)" opacity=".75"/>
       ${paperFibres(seed + 4, 180)}
       ${scratches(seed + 7, 20, "#664D38")}`
    : `<rect width="720" height="1080" fill="url(#bodySmoke)"/>
       <rect width="720" height="1080" fill="url(#smokeGrain)"/>
       ${paperFibres(seed + 4, 115)}
       ${scratches(seed + 7, 28, COLORS.paperLight)}`;
  const ink = isPaper ? "#584633" : COLORS.paperLight;
  return `<g clip-path="url(#cardClip)">
    ${base}
    <rect x="10" y="10" width="700" height="1060" rx="16" fill="none" stroke="#080706" stroke-width="14"/>
    <rect x="20" y="20" width="680" height="1040" rx="11" fill="none" stroke="${accent}" stroke-width="2.2" opacity=".82"/>
    <rect x="28" y="28" width="664" height="1024" rx="8" fill="none" stroke="${ink}" stroke-width=".9" opacity=".38"/>
    <path d="M52 43H668" stroke="url(#accentFade)" stroke-width="1.2"/>
    <path d="M52 1037H668" stroke="url(#accentFade)" stroke-width="1.2"/>
    ${cornerReg(43, 43, 0, accent, 15)}
    ${cornerReg(677, 43, 90, accent, 15)}
    ${cornerReg(677, 1037, 180, accent, 15)}
    ${cornerReg(43, 1037, 270, accent, 15)}
    ${content}
  </g>`;
}

function cardSvg({ seed, accent = COLORS.brass, body = "dark", content }) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${EXPORT.width}" height="${EXPORT.height}" viewBox="0 0 ${DESIGN.width} ${DESIGN.height}" preserveAspectRatio="xMidYMid meet">
    ${baseDefs(seed, accent)}
    ${frameShell({ seed, accent, body, content })}
  </svg>`;
}

function textWidth(text, fontSize) {
  let units = 0;
  for (const char of String(text)) {
    if (char === " ") units += 0.28;
    else if (/[\u2E80-\u9FFF\uF900-\uFAFF\uFF00-\uFFEF]/.test(char)) units += 1;
    else if (/[MW@%]/.test(char)) units += 0.92;
    else if (/[A-Z]/.test(char)) units += 0.66;
    else if (/[ilI1.,:;!|']/.test(char)) units += 0.28;
    else if (/[mw]/.test(char)) units += 0.78;
    else if (/[0-9]/.test(char)) units += 0.56;
    else units += 0.51;
  }
  // Georgia's real advance widths are consistently wider than the compact
  // unit table above. The safety factor deliberately trades a little type size
  // for guaranteed clearance inside the official-text panel.
  return units * fontSize * 1.12;
}

function wrapParagraph(paragraph, maxWidth, fontSize) {
  const words = String(paragraph).trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [""];
  const lines = [];
  let current = "";
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (!current || textWidth(candidate, fontSize) <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function wrapParagraphs(text, maxWidth, fontSize) {
  const paragraphs = String(text).split(/\n+/);
  const result = [];
  paragraphs.forEach((paragraph, paragraphIndex) => {
    const wrapped = wrapParagraph(paragraph, maxWidth, fontSize);
    result.push(...wrapped);
    if (paragraphIndex < paragraphs.length - 1) result.push("");
  });
  return result;
}

function wrapMixedParagraph(paragraph, maxWidth, fontSize) {
  const rawTokens = String(paragraph).match(
    /[\u2E80-\u9FFF\uF900-\uFAFF]|[\uFF00-\uFFEF]|[^\s\u2E80-\u9FFF\uF900-\uFAFF\uFF00-\uFFEF]+|\s+/g,
  ) ?? [];
  const tokens = [];
  for (const token of rawTokens) {
    if (/^[，。；：、！？）】」』》〉]+$/.test(token)) {
      let previous = tokens.length - 1;
      while (previous >= 0 && /^\s+$/.test(tokens[previous])) previous -= 1;
      if (previous >= 0) tokens[previous] += token;
      else tokens.push(token);
    } else {
      tokens.push(token);
    }
  }
  const lines = [];
  let current = "";
  const pushToken = (token) => {
    const candidate = current ? `${current}${token}` : token;
    if (!current || textWidth(candidate, fontSize) <= maxWidth) {
      current = candidate.trimStart();
      return;
    }
    if (current.trim()) lines.push(current.trimEnd());
    if (textWidth(token.trim(), fontSize) <= maxWidth) {
      current = token.trimStart();
      return;
    }
    current = "";
    for (const character of token) {
      const next = `${current}${character}`;
      if (current && textWidth(next, fontSize) > maxWidth) {
        lines.push(current);
        current = character;
      } else {
        current = next;
      }
    }
  };
  for (const token of tokens) {
    if (!token) continue;
    if (/^\s+$/.test(token)) {
      if (current && !current.endsWith(" ")) current += " ";
      continue;
    }
    pushToken(token);
  }
  if (current.trim()) lines.push(current.trimEnd());
  return lines.length > 0 ? lines : [""];
}

function wrapMixedParagraphs(text, maxWidth, fontSize) {
  const paragraphs = String(text).split(/\n+/);
  const result = [];
  paragraphs.forEach((paragraph, paragraphIndex) => {
    result.push(...wrapMixedParagraph(paragraph, maxWidth, fontSize));
    if (paragraphIndex < paragraphs.length - 1) result.push("");
  });
  return result;
}

function fitMixedText(text, {
  maxWidth,
  maxHeight,
  minSize,
  maxSize,
  lineFactor = 1.32,
  paragraphGap = 0.48,
}) {
  for (let size = maxSize; size >= minSize; size -= 0.5) {
    const lines = wrapMixedParagraphs(text, maxWidth, size);
    let height = 0;
    for (const line of lines) {
      height += line ? size * lineFactor : size * paragraphGap;
    }
    if (height <= maxHeight) return { size, lines, height };
  }
  const lines = wrapMixedParagraphs(text, maxWidth, minSize);
  const height = lines.reduce(
    (sum, line) => sum + (line ? minSize * lineFactor : minSize * paragraphGap),
    0,
  );
  return { size: minSize, lines, height };
}

function fitText(text, {
  maxWidth,
  maxHeight,
  minSize,
  maxSize,
  lineFactor = 1.32,
  paragraphGap = 0.48,
}) {
  for (let size = maxSize; size >= minSize; size -= 0.5) {
    const lines = wrapParagraphs(text, maxWidth, size);
    let height = 0;
    for (const line of lines) {
      height += line ? size * lineFactor : size * paragraphGap;
    }
    if (height <= maxHeight) return { size, lines, height };
  }
  const lines = wrapParagraphs(text, maxWidth, minSize);
  const height = lines.reduce(
    (sum, line) => sum + (line ? minSize * lineFactor : minSize * paragraphGap),
    0,
  );
  return { size: minSize, lines, height };
}

function multilineText(lines, {
  x,
  y,
  size,
  fill,
  family = FONT_DISPLAY,
  weight = 400,
  lineFactor = 1.32,
  paragraphGap = 0.48,
  anchor = "start",
  letterSpacing = 0,
}) {
  let cursor = y;
  const spans = [];
  for (const line of lines) {
    if (!line) {
      cursor += size * paragraphGap;
      continue;
    }
    spans.push(`<tspan x="${x}" y="${cursor.toFixed(2)}">${xmlEscape(line)}</tspan>`);
    cursor += size * lineFactor;
  }
  return `<text fill="${fill}" font-family="${family}" font-size="${size}" font-weight="${weight}" text-anchor="${anchor}" letter-spacing="${letterSpacing}">${spans.join("")}</text>`;
}

function drawerLabel(text, color = COLORS.brassLight, y = 82) {
  return `<g>
    <rect x="52" y="${y - 17}" width="154" height="24" fill="#11100F" stroke="${color}" stroke-width=".8" opacity=".9"/>
    <text x="64" y="${y}" fill="${color}" font-family="${FONT_UI}" font-size="13" font-weight="700" letter-spacing="2.7">${xmlEscape(text)}</text>
  </g>`;
}

function officialNumberBlock({ officialNumber, printedNumber, color = COLORS.paperLight, x = 668, y = 82 }) {
  const detail = [
    officialNumber ? String(officialNumber).toUpperCase() : null,
    printedNumber ? `PRINT ${printedNumber}` : null,
  ].filter(Boolean).join("  ·  ");
  if (!detail) return "";
  return `<text x="${x}" y="${y}" text-anchor="end" fill="${color}" font-family="${FONT_UI}" font-size="12" font-weight="700" letter-spacing="2">${xmlEscape(detail)}</text>`;
}

function powerArt(index, seed) {
  const random = seededRandom(seed);
  const shards = Array.from({ length: 8 }, (_, shardIndex) => {
    const angle = (Math.PI * 2 * shardIndex) / 8 + random() * 0.24;
    const inner = 75 + random() * 20;
    const outer = 205 + random() * 58;
    const spread = 0.12 + random() * 0.11;
    const a1 = angle - spread;
    const a2 = angle + spread;
    const x1 = Math.cos(a1) * inner + 360;
    const y1 = Math.sin(a1) * inner + 466;
    const x2 = Math.cos(a1) * outer + 360;
    const y2 = Math.sin(a1) * outer + 466;
    const x3 = Math.cos(a2) * outer + 360;
    const y3 = Math.sin(a2) * outer + 466;
    return `<path d="M${x1.toFixed(1)} ${y1.toFixed(1)}L${x2.toFixed(1)} ${y2.toFixed(1)}L${x3.toFixed(1)} ${y3.toFixed(1)}Z" fill="#0D0B0A" stroke="${COLORS.paper}" stroke-opacity="${(0.1 + random() * 0.14).toFixed(2)}" stroke-width=".8"/>`;
  }).join("");

  const motifs = [
    `<path d="M172 528C225 452 250 408 333 392C406 377 432 424 488 361M223 559C262 506 306 468 359 445C411 422 447 432 495 408" fill="none" stroke="${COLORS.paperLight}" stroke-width="7" opacity=".48"/>`,
    `<path d="M190 582L273 346H449L532 582M273 346L360 466L449 346M253 529H467" fill="none" stroke="${COLORS.paper}" stroke-width="4" opacity=".5"/>`,
    `<rect x="252" y="327" width="216" height="288" rx="6" fill="none" stroke="${COLORS.paperLight}" stroke-width="6" opacity=".55"/><circle cx="463" cy="475" r="12" fill="${COLORS.blood}"/><path d="M252 454H468" stroke="${COLORS.brass}" stroke-width="2"/>`,
    `<g transform="rotate(-8 360 468)">${Array.from({ length: 6 }, (_, tileIndex) => `<rect x="${235 + (tileIndex % 3) * 79}" y="${365 + Math.floor(tileIndex / 3) * 91}" width="66" height="78" fill="#211B18" stroke="${COLORS.paper}" stroke-width="1.4" opacity=".7"/>`).join("")}</g>`,
    `<path d="M298 590C274 512 284 423 360 392C440 423 448 515 422 590L390 625H330Z" fill="#0A0908" stroke="${COLORS.paper}" stroke-width="3" opacity=".82"/><circle cx="335" cy="426" r="8" fill="${COLORS.paperLight}" opacity=".64"/><circle cx="384" cy="426" r="8" fill="${COLORS.paperLight}" opacity=".64"/>`,
    `<path d="M245 595V332H475V595" fill="none" stroke="${COLORS.paper}" stroke-width="7" opacity=".58"/><path d="M345 332L378 472L410 332M378 472L351 595" fill="none" stroke="${COLORS.blood}" stroke-width="5" opacity=".9"/>`,
    `<path d="M212 566C248 493 279 489 322 518C332 440 386 403 430 440C475 479 512 507 505 574" fill="none" stroke="${COLORS.paperLight}" stroke-width="8" opacity=".48"/><rect x="319" y="375" width="120" height="150" fill="#2C2420" stroke="${COLORS.brass}" stroke-width="2" transform="rotate(8 379 450)"/>`,
    `<circle cx="360" cy="436" r="82" fill="#AFA18D" opacity=".46"/><path d="M310 478C330 531 390 531 410 478M360 354V309M284 436H234M486 436H436" stroke="${COLORS.paperLight}" stroke-width="6" opacity=".52"/><circle cx="332" cy="428" r="8" fill="${COLORS.ink}"/><circle cx="388" cy="428" r="8" fill="${COLORS.ink}"/>`,
    `<path d="M360 329C423 329 474 380 474 443C474 507 423 558 360 558C297 558 246 507 246 443C246 380 297 329 360 329Z" fill="none" stroke="${COLORS.paper}" stroke-width="3" opacity=".7"/><path d="M360 358V534" stroke="${COLORS.paperLight}" stroke-width="5"/><path d="M279 407C321 435 325 476 292 508M441 407C399 435 395 476 428 508" fill="none" stroke="${COLORS.blood}" stroke-width="4" opacity=".7"/>`,
    `<rect x="211" y="369" width="298" height="183" rx="24" fill="#151211" stroke="${COLORS.paperLight}" stroke-width="5" opacity=".64"/><circle cx="360" cy="461" r="64" fill="#41332B" stroke="${COLORS.brass}" stroke-width="3"/><circle cx="360" cy="461" r="42" fill="none" stroke="${COLORS.paper}" stroke-width="1.5" stroke-dasharray="5 6"/><path d="M230 421H330M390 421H490M244 497H319M401 497H476" stroke="${COLORS.blood}" stroke-width="4" opacity=".7"/>`,
    `<path d="M245 600L334 458V345L385 314L437 345V458L475 600" fill="none" stroke="${COLORS.paper}" stroke-width="4" opacity=".62"/><path d="M256 359H464L386 462L464 579H256L334 462Z" fill="#171311" stroke="${COLORS.brass}" stroke-width="2"/>`,
    `<circle cx="360" cy="448" r="74" fill="#0C0A09" stroke="${COLORS.paperLight}" stroke-width="5"/><path d="M283 480C251 520 235 548 224 590M437 480C469 520 485 548 496 590M205 385C248 409 267 427 289 468M515 385C472 409 453 427 431 468" fill="none" stroke="${COLORS.paper}" stroke-width="5" opacity=".48"/><path d="M321 469C343 451 377 451 399 469" fill="none" stroke="${COLORS.blood}" stroke-width="7"/>`,
  ];

  return `<g id="layer-illustration" clip-path="url(#innerSafe)">
    <rect x="72" y="330" width="576" height="300" rx="5" fill="#0E0C0B" stroke="${COLORS.brass}" stroke-width="1.4"/>
    <rect x="82" y="340" width="556" height="280" fill="#1B1715" opacity=".8"/>
    <circle cx="360" cy="466" r="248" fill="#5F554D" opacity=".08"/>
    <circle cx="360" cy="466" r="173" fill="none" stroke="#AB9470" stroke-width=".8" stroke-dasharray="3 8" opacity=".25"/>
    ${shards}
    ${motifs[index % motifs.length]}
    <path d="M95 351H216M504 609H625M95 351V389M625 609V571" fill="none" stroke="${COLORS.brassLight}" stroke-width="1.3" opacity=".55"/>
  </g>`;
}

function reviewOverlay(card, status) {
  const color = status === "CONFLICT" ? COLORS.blood : "#8C6B34";
  return `<g id="layer-internal-review" pointer-events="none">
    <rect x="0" y="470" width="720" height="145" fill="#0B0908" opacity=".83"/>
    <path d="M0 500L720 454M0 609L720 563" stroke="${color}" stroke-width="3" opacity=".95"/>
    <text x="360" y="548" text-anchor="middle" fill="${COLORS.paperLight}" font-family="${FONT_UI}" font-size="32" font-weight="700" letter-spacing="5">${xmlEscape(status)}</text>
    <text x="360" y="581" text-anchor="middle" fill="${color}" font-family="${FONT_UI}" font-size="13" font-weight="700" letter-spacing="3.5">INTERNAL REVIEW · ${xmlEscape(card.id)} · NOT PRODUCTION</text>
    <rect x="42" y="42" width="636" height="996" fill="none" stroke="${color}" stroke-width="4" opacity=".85"/>
  </g>`;
}

function powerCard(card, { review = false } = {}) {
  const index = Number(card.id.slice(1)) - 1;
  const seed = 1100 + index * 29;
  const titleFit = fitText(card.officialName.toUpperCase(), {
    maxWidth: 562,
    maxHeight: 96,
    minSize: 28,
    maxSize: 43,
    lineFactor: 1.05,
  });
  const effectFit = fitText(card.officialText, {
    maxWidth: 528,
    maxHeight: 198,
    minSize: 14,
    maxSize: 22,
    lineFactor: 1.34,
  });
  const content = `
    ${drawerLabel("HAKO ONNA POWER")}
    ${officialNumberBlock({ officialNumber: card.officialNumber, printedNumber: card.printedNumber, color: COLORS.paper })}
    ${multilineText(titleFit.lines, { x: 72, y: 139, size: titleFit.size, fill: COLORS.paperLight, family: FONT_DISPLAY, weight: 700, lineFactor: 1.05, letterSpacing: -0.8 })}
    <g id="layer-quote-space" opacity=".48">
      <path d="M78 211C132 204 182 220 239 208M450 208C510 219 562 203 626 213" fill="none" stroke="${COLORS.paper}" stroke-width="1.4"/>
      <path d="M94 232C139 226 166 235 201 228M493 228C534 221 566 233 606 225" fill="none" stroke="${COLORS.blood}" stroke-width="1.2" opacity=".55"/>
    </g>
    ${powerArt(index, seed)}
    <g id="layer-effect">
      <rect x="70" y="646" width="580" height="260" rx="4" fill="#E6DAC3" stroke="#765E43" stroke-width="2"/>
      <rect x="79" y="655" width="562" height="242" rx="2" fill="none" stroke="#957E61" stroke-width=".8" opacity=".55"/>
      <path d="M91 670H171" stroke="${COLORS.blood}" stroke-width="4"/>
      ${multilineText(effectFit.lines, { x: 91, y: 707, size: effectFit.size, fill: COLORS.ink, family: FONT_DISPLAY, weight: 600, lineFactor: 1.34 })}
    </g>
    <g id="layer-footer">
      <rect x="52" y="925" width="616" height="99" rx="3" fill="${COLORS.bloodDark}" stroke="#421317" stroke-width="2"/>
      <rect x="52" y="925" width="616" height="99" rx="3" fill="${COLORS.blood}" opacity=".42"/>
      <text x="75" y="978" fill="${COLORS.paperLight}" font-family="${FONT_DISPLAY}" font-size="27" font-weight="700">${xmlEscape(card.officialNumber ?? "ADVANCED")}</text>
      <text x="646" y="965" text-anchor="end" fill="${COLORS.paperLight}" font-family="${FONT_UI}" font-size="12" font-weight="700" letter-spacing="2">HAKO ONNA POWER</text>
      <text x="646" y="992" text-anchor="end" fill="#D8C5A4" font-family="${FONT_UI}" font-size="12" letter-spacing="1.5">${card.printedNumber ? `PRINTED ${xmlEscape(card.printedNumber)}` : "ADVANCED CARD"}</text>
    </g>
    ${review ? reviewOverlay(card, "CONFLICT") : ""}
  `;
  return cardSvg({ seed, accent: COLORS.blood, content });
}

function timeCard(card) {
  const effectFit = fitText(card.officialText, {
    maxWidth: 520,
    maxHeight: 166,
    minSize: 15,
    maxSize: 23,
  });
  const content = `
    ${drawerLabel("TIME OF DESPAIR")}
    ${officialNumberBlock({ officialNumber: card.officialNumber, printedNumber: card.printedNumber })}
    <text x="72" y="145" fill="${COLORS.paperLight}" font-family="${FONT_DISPLAY}" font-size="38" font-weight="700" letter-spacing="-1">${xmlEscape(card.officialName)}</text>
    <g id="layer-illustration">
      <circle cx="360" cy="430" r="218" fill="#221B18" stroke="${COLORS.brass}" stroke-width="1.5"/>
      ${Array.from({ length: 24 }, (_, tick) => {
        const angle = (tick / 24) * Math.PI * 2;
        const x1 = 360 + Math.cos(angle) * 179;
        const y1 = 430 + Math.sin(angle) * 179;
        const x2 = 360 + Math.cos(angle) * (tick % 6 === 0 ? 197 : 188);
        const y2 = 430 + Math.sin(angle) * (tick % 6 === 0 ? 197 : 188);
        return `<path d="M${x1.toFixed(1)} ${y1.toFixed(1)}L${x2.toFixed(1)} ${y2.toFixed(1)}" stroke="${tick % 6 === 0 ? COLORS.blood : COLORS.brassLight}" stroke-width="${tick % 6 === 0 ? 2.5 : 1}" opacity=".72"/>`;
      }).join("")}
      <path d="M273 292H447M285 310H435L393 421L425 548H295L327 421Z" fill="#100E0D" stroke="${COLORS.paperLight}" stroke-width="4"/>
      <path d="M360 318V420M360 420C348 458 340 491 333 530" fill="none" stroke="${COLORS.blood}" stroke-width="7"/>
      <ellipse cx="360" cy="559" rx="108" ry="17" fill="${COLORS.brass}" opacity=".28"/>
      <path d="M170 590C225 558 267 572 307 601M413 601C461 571 504 557 550 590" fill="none" stroke="${COLORS.paper}" stroke-width="2" opacity=".45"/>
    </g>
    <g id="layer-effect">
      <rect x="72" y="649" width="576" height="239" rx="3" fill="#E4D5BA" stroke="${COLORS.brass}" stroke-width="2"/>
      <path d="M91 670H169" stroke="${COLORS.blood}" stroke-width="4"/>
      ${multilineText(effectFit.lines, { x: 93, y: 708, size: effectFit.size, fill: COLORS.ink, family: FONT_DISPLAY, weight: 600, lineFactor: 1.34 })}
    </g>
    <g id="layer-footer">
      <rect x="52" y="925" width="616" height="99" fill="#1A1110" stroke="${COLORS.blood}" stroke-width="2"/>
      <text x="74" y="980" fill="${COLORS.paperLight}" font-family="${FONT_DISPLAY}" font-size="28" font-weight="700">SPECIAL · 36</text>
      <text x="646" y="971" text-anchor="end" fill="${COLORS.brassLight}" font-family="${FONT_UI}" font-size="12" font-weight="700" letter-spacing="2">TIME OF DESPAIR</text>
      <path d="M74 997H646" stroke="${COLORS.brass}" stroke-width="1" opacity=".55"/>
    </g>
  `;
  return cardSvg({ seed: 2401, accent: COLORS.bloodDark, content });
}

function diaryCard(card, { review = false } = {}) {
  const number = card.officialNumber ?? "";
  const content = `
    <g id="layer-binding">
      <path d="M42 58V1022" stroke="${COLORS.brass}" stroke-width="3" opacity=".72"/>
      ${Array.from({ length: 18 }, (_, stitch) => `<path d="M35 ${93 + stitch * 50}H57" stroke="${COLORS.bloodDark}" stroke-width="2" opacity=".62"/>`).join("")}
    </g>
    ${drawerLabel("DIARY PAGE", "#6A4B36")}
    <text x="668" y="82" text-anchor="end" fill="#5C4230" font-family="${FONT_UI}" font-size="12" font-weight="700" letter-spacing="2">${xmlEscape(number)}</text>
    <g id="layer-title-space">
      <text x="92" y="145" fill="#513A2B" font-family="${FONT_HAND}" font-size="26" opacity=".9">Diary Page</text>
      <path d="M92 165H648" stroke="#6F563E" stroke-width="1.2" opacity=".55"/>
    </g>
    <g id="layer-portrait-space" opacity=".28">
      <ellipse cx="360" cy="283" rx="110" ry="78" fill="none" stroke="#5D4330" stroke-width="1.3" stroke-dasharray="8 8"/>
      <circle cx="360" cy="276" r="39" fill="none" stroke="#5D4330" stroke-width="1"/>
      <path d="M292 390C306 338 344 315 360 315C376 315 414 338 428 390" fill="none" stroke="#5D4330" stroke-width="1"/>
    </g>
    <g id="layer-diary-writing-area">
      ${Array.from({ length: 10 }, (_, line) => `<path d="M93 ${435 + line * 49}H646" stroke="#806B54" stroke-width="1.1" opacity="${line % 4 === 0 ? ".35" : ".23"}"/>`).join("")}
      <path d="M646 402V944" stroke="${COLORS.bloodDark}" stroke-width="1.8" opacity=".42"/>
      <path d="M105 457C177 448 234 462 296 451M402 554C478 546 540 559 616 548" fill="none" stroke="#4A3528" stroke-width="1.2" opacity=".14"/>
    </g>
    <g id="layer-footer">
      <rect x="52" y="977" width="616" height="47" fill="#D1C0A4" stroke="#836A4D" stroke-width="1"/>
      <text x="72" y="1007" fill="#483329" font-family="${FONT_UI}" font-size="12" font-weight="700" letter-spacing="2.4">HAKO ONNA · DIARY</text>
      <text x="648" y="1007" text-anchor="end" fill="#6A342D" font-family="${FONT_DISPLAY}" font-size="18" font-weight="700">${xmlEscape(number)}</text>
    </g>
    ${review ? reviewOverlay(card, "PENDING") : ""}
  `;
  return cardSvg({ seed: 3100 + Number(card.id.slice(1)), accent: "#7C603F", body: "paper", content });
}

function visitorCard(card, { review = false, placeholder = false } = {}) {
  const houseRule = card.houseRule ?? null;
  const privateFaceCopy = houseRule
    ? PRIVATE_HOUSE_RULE_FACE_COPY[card.id]
    : null;
  if (houseRule && !privateFaceCopy) {
    throw new Error(`${card.id}: English private house-rule face copy missing`);
  }
  const [houseTitle] = houseRule
    ? houseRule.houseRuleName.split(/\s*\/\s*/, 2)
    : [null];
  const titleText = privateFaceCopy?.title ?? (houseRule ? houseTitle : card.officialName ?? "");
  const titleFit = fitText(titleText, {
    maxWidth: 548,
    maxHeight: 77,
    minSize: 24,
    maxSize: 39,
    lineFactor: 1.05,
  });
  const effectText = privateFaceCopy?.body ?? (houseRule ? houseRule.houseRuleText : card.officialText ?? "");
  const effectFit = houseRule
    ? fitText(effectText, {
        maxWidth: 530,
        maxHeight: 215,
        minSize: 11.5,
        maxSize: 17,
        lineFactor: 1.36,
      })
    : fitText(effectText, {
    maxWidth: 530,
    maxHeight: 225,
    minSize: 13,
    maxSize: 21,
    lineFactor: 1.31,
  });
  const warningText = card.houseRuleWarningText ?? card.warningText;
  const warningFit = warningText ? fitText(warningText, {
    maxWidth: 585,
    maxHeight: 70,
    minSize: 9,
    maxSize: 12,
    lineFactor: 1.2,
  }) : null;
  const icon = placeholder ? "" : VISITOR_ICONS[card.id] ?? "";
  const number = card.officialNumber ?? "";
  const content = `
    <g id="layer-paper-label">
      <path d="M20 20H700V256L606 286H20Z" fill="#E5D8BE"/>
      <path d="M20 20H700V256L606 286H20Z" fill="url(#paperGrain)" opacity=".7"/>
      <path d="M38 239C178 222 264 250 397 231C506 216 596 238 680 226" fill="none" stroke="#8C7658" stroke-width="1.3" opacity=".55"/>
      ${
        houseRule
          ? `<g>
              <rect x="52" y="53" width="236" height="24" fill="#11100F" stroke="#6A4A31" stroke-width=".8" opacity=".92"/>
              <text x="64" y="70" fill="${COLORS.brassLight}" font-family="${FONT_UI}" font-size="12" font-weight="700" letter-spacing="2.2">PRIVATE HOUSE RULE</text>
            </g>`
          : drawerLabel("VISITOR ITEM", "#6A4A31", 70)
      }
      ${
        houseRule
          ? `<text x="668" y="70" text-anchor="end" fill="${COLORS.bloodDark}" font-family="${FONT_UI}" font-size="13" font-weight="700" letter-spacing="1.5">ONCE ONLY · v${xmlEscape(houseRule.houseRuleVersion)}</text>`
          : number
            ? `<text x="668" y="70" text-anchor="end" fill="#5B3C2D" font-family="${FONT_UI}" font-size="13" font-weight="700" letter-spacing="2">NO. ${xmlEscape(number)}</text>`
            : ""
      }
      ${placeholder ? `<text x="72" y="138" fill="#7B6855" font-family="${FONT_UI}" font-size="13" font-weight="700" letter-spacing="2.3">UNRESOLVED FACE</text>` : multilineText(titleFit.lines, { x: 72, y: houseRule ? 134 : 135, size: titleFit.size, fill: "#32221B", family: FONT_DISPLAY, weight: 700, lineFactor: 1.05, letterSpacing: -0.5 })}
      ${
        placeholder
          ? ""
          : houseRule
            ? `<g>
                <rect x="72" y="166" width="210" height="34" rx="2" fill="${COLORS.bloodDark}" stroke="#5F3030" stroke-width="1"/>
                <text x="88" y="188" fill="${COLORS.paperLight}" font-family="${FONT_UI}" font-size="13" font-weight="700" letter-spacing="2.1">PRIVATE RULE · v${xmlEscape(houseRule.houseRuleVersion)}</text>
                <text x="304" y="187" fill="#5A4130" font-family="${FONT_UI}" font-size="12" font-weight="700" letter-spacing="1.8">VISITOR ITEM · HOUSE COPY</text>
                <path d="M72 219H400" stroke="${COLORS.blood}" stroke-width="4"/>
                <text x="668" y="216" text-anchor="end" fill="#70543B" font-family="${FONT_DISPLAY}" font-size="12" font-style="italic">Not an official card</text>
              </g>`
            : `<path d="M72 194H248" stroke="${COLORS.blood}" stroke-width="4"/>`
      }
    </g>
    <g id="layer-illustration">
      <rect x="72" y="311" width="576" height="294" rx="4" fill="#504438" stroke="#261D17" stroke-width="5"/>
      <rect x="82" y="321" width="556" height="274" fill="#B8A689" stroke="#69543E" stroke-width="1.4"/>
      <rect x="94" y="333" width="532" height="250" fill="none" stroke="#6E5840" stroke-width=".8" stroke-dasharray="3 6" opacity=".55"/>
      <g transform="translate(360 457)">${icon}</g>
      <path d="M100 350H184M536 566H620M100 566V530M620 350V386" fill="none" stroke="#4A3426" stroke-width="1.2" opacity=".55"/>
    </g>
    <g id="layer-effect">
      <rect x="58" y="628" width="604" height="288" rx="3" fill="#211D1A" stroke="${COLORS.brass}" stroke-width="1.5"/>
      <rect x="68" y="638" width="584" height="268" fill="none" stroke="${COLORS.paper}" stroke-width=".8" opacity=".2"/>
      ${
        placeholder
          ? ""
          : houseRule
            ? `<text x="86" y="664" fill="${COLORS.brassLight}" font-family="${FONT_UI}" font-size="12" font-weight="700" letter-spacing="1.7">${xmlEscape(privateFaceCopy.action)}</text>
               <path d="M86 677H634" stroke="${COLORS.brass}" stroke-width=".8" opacity=".34"/>
               ${multilineText(effectFit.lines, { x: 86, y: 701, size: effectFit.size, fill: COLORS.paperLight, family: FONT_UI, weight: 500, lineFactor: 1.36 })}`
            : multilineText(effectFit.lines, { x: 86, y: 675, size: effectFit.size, fill: COLORS.paperLight, family: FONT_DISPLAY, weight: 500, lineFactor: 1.31 })
      }
    </g>
    <g id="layer-danger">
      <rect x="52" y="929" width="616" height="95" rx="2" fill="${COLORS.bloodDark}" stroke="#351012" stroke-width="2"/>
      ${warningFit ? multilineText(warningFit.lines, { x: 360, y: 963, size: warningFit.size, fill: COLORS.paperLight, family: FONT_UI, weight: 700, lineFactor: 1.2, anchor: "middle", letterSpacing: 0.2 }) : `<path d="M91 977H629" stroke="${COLORS.paper}" stroke-width="1.2" stroke-dasharray="5 9" opacity=".25"/>`}
    </g>
    ${review ? reviewOverlay(card, card.verification === "conflict" ? "CONFLICT" : "PENDING") : ""}
  `;
  return cardSvg({ seed: 4200 + Number(card.id.slice(1)) * 17, accent: COLORS.brass, body: "paper", content });
}

function backMotif(variant) {
  if (variant === "power") {
    return `<g>
      <circle cx="360" cy="505" r="214" fill="none" stroke="${COLORS.brass}" stroke-width="1.2" opacity=".38"/>
      <circle cx="360" cy="505" r="156" fill="none" stroke="${COLORS.blood}" stroke-width="2" stroke-dasharray="4 11" opacity=".55"/>
      <path d="M360 250L310 473L366 716L410 473Z" fill="#0D0B0A" stroke="${COLORS.paper}" stroke-width="1.4" opacity=".8"/>
      <path d="M190 340L306 435M530 340L414 435M202 685L306 568M518 685L414 568" stroke="${COLORS.blood}" stroke-width="5" opacity=".68"/>
      <path d="M360 296V374M360 636V714" stroke="${COLORS.brassLight}" stroke-width="2"/>
    </g>`;
  }
  if (variant === "time") {
    return `<g>
      <circle cx="360" cy="504" r="226" fill="none" stroke="${COLORS.brass}" stroke-width="1.4" opacity=".45"/>
      ${Array.from({ length: 24 }, (_, tick) => {
        const angle = (tick / 24) * Math.PI * 2;
        const x1 = 360 + Math.cos(angle) * 186;
        const y1 = 504 + Math.sin(angle) * 186;
        const x2 = 360 + Math.cos(angle) * (tick % 6 === 0 ? 211 : 199);
        const y2 = 504 + Math.sin(angle) * (tick % 6 === 0 ? 211 : 199);
        return `<path d="M${x1.toFixed(1)} ${y1.toFixed(1)}L${x2.toFixed(1)} ${y2.toFixed(1)}" stroke="${tick % 6 === 0 ? COLORS.blood : COLORS.brassLight}" stroke-width="${tick % 6 === 0 ? 2.2 : 1}" opacity=".6"/>`;
      }).join("")}
      <path d="M276 333H444M288 351H432L390 501L432 651H288L330 501Z" fill="#0D0B0A" stroke="${COLORS.paper}" stroke-width="2.5" opacity=".72"/>
      <path d="M360 365V500M360 512L338 620" stroke="${COLORS.blood}" stroke-width="6"/>
    </g>`;
  }
  if (variant === "diary") {
    return `<g>
      <rect x="137" y="266" width="446" height="562" rx="5" fill="#D7C9B0" stroke="#6C5238" stroke-width="4" transform="rotate(-3 360 547)"/>
      ${Array.from({ length: 13 }, (_, line) => `<path d="M177 ${336 + line * 34}H552" stroke="#8B7258" stroke-width="1" opacity="${line % 4 === 0 ? ".32" : ".19"}" transform="rotate(-3 360 547)"/>`).join("")}
      <path d="M164 286V815" stroke="${COLORS.bloodDark}" stroke-width="5" opacity=".54" transform="rotate(-3 360 547)"/>
      <path d="M225 441C294 415 351 448 420 419C461 401 493 421 512 449" fill="none" stroke="#4A3428" stroke-width="2" opacity=".18" transform="rotate(-3 360 547)"/>
      <path d="M214 661C286 632 325 683 388 648C446 616 490 638 519 667" fill="none" stroke="${COLORS.bloodDark}" stroke-width="2" opacity=".22" transform="rotate(-3 360 547)"/>
    </g>`;
  }
  if (variant === "visitor") {
    return `<g>
      <rect x="152" y="311" width="416" height="392" rx="5" fill="none" stroke="${COLORS.brassLight}" stroke-width="2.5" opacity=".62"/>
      <rect x="170" y="329" width="380" height="356" rx="2" fill="#171311" stroke="${COLORS.brass}" stroke-width="1"/>
      ${Array.from({ length: 7 }, (_, line) => `<path d="M194 ${374 + line * 41}H526" stroke="${COLORS.paper}" stroke-width=".8" opacity=".12"/>`).join("")}
      <path d="M237 425H483M237 512H407M237 599H455" stroke="${COLORS.blood}" stroke-width="4" opacity=".56"/>
      <circle cx="509" cy="272" r="37" fill="none" stroke="${COLORS.brass}" stroke-width="1.4" opacity=".66"/>
      <path d="M120 781H600" stroke="${COLORS.brass}" stroke-width="1.1" opacity=".36"/>
    </g>`;
  }
  return `<g>
    <circle cx="360" cy="505" r="241" fill="none" stroke="${COLORS.bloodDark}" stroke-width="2" opacity=".62"/>
    ${[58, 96, 137, 181, 228].map((radius, ring) => `<circle cx="360" cy="505" r="${radius}" fill="none" stroke="${COLORS.brass}" stroke-width="${ring === 2 ? 1.5 : .8}" stroke-dasharray="${ring % 2 ? "2 7" : "11 5"}" opacity="${(.18 + ring * .055).toFixed(2)}"/>`).join("")}
    <path d="M360 264C390 346 398 418 360 505C323 592 331 663 360 746" fill="none" stroke="${COLORS.blood}" stroke-width="4" opacity=".62"/>
    <path d="M245 391C291 436 307 469 304 516M475 391C429 436 413 469 416 516" fill="none" stroke="${COLORS.paper}" stroke-width="2" opacity=".2"/>
    <circle cx="360" cy="505" r="25" fill="#0B0908" stroke="${COLORS.paper}" stroke-width="1.2" opacity=".7"/>
  </g>`;
}

function backCard(back) {
  const accents = { power: COLORS.blood, time: COLORS.bloodDark, diary: "#7D5F40", visitor: COLORS.brass, noise: COLORS.blood };
  const content = `
    <g id="layer-anonymous-motif">${backMotif(back.variant)}</g>
    <g id="layer-registration" opacity=".64">
      <path d="M87 122V87H122M598 87H633V122M87 958V993H122M633 958V993H598" fill="none" stroke="${COLORS.brassLight}" stroke-width="1.4"/>
      <circle cx="360" cy="98" r="3" fill="${COLORS.brass}"/>
      <circle cx="360" cy="982" r="3" fill="${COLORS.brass}"/>
    </g>
  `;
  return cardSvg({ seed: 6000 + BACKS.indexOf(back) * 97, accent: accents[back.variant], body: back.variant === "diary" ? "paper" : "dark", content });
}

function masterCard(category) {
  const accents = { power: COLORS.blood, time: COLORS.bloodDark, diary: "#7D5F40", visitor: COLORS.brass, noise: COLORS.blood };
  const labels = { power: "HAKO ONNA POWER", time: "TIME OF DESPAIR", diary: "DIARY PAGE", visitor: "VISITOR ITEM", noise: "NOISE" };
  const content = `
    ${drawerLabel(labels[category], category === "diary" ? "#6A4B36" : COLORS.brassLight)}
    <g id="layer-master-guides" fill="none" stroke="${COLORS.paper}" stroke-width="1.2" opacity=".55">
      <rect x="${SAFE.left}" y="105" width="360" height="66" rx="3" stroke-dasharray="7 7"/>
      <text x="${SAFE.left + 12}" y="131" fill="${COLORS.paper}" stroke="none" font-family="${FONT_UI}" font-size="10" letter-spacing="2">TITLE LAYER</text>
      <rect x="${SAFE.left}" y="218" width="616" height="86" rx="3" stroke-dasharray="7 7"/>
      <text x="${SAFE.left + 12}" y="244" fill="${COLORS.paper}" stroke="none" font-family="${FONT_UI}" font-size="10" letter-spacing="2">QUOTE / ARTIFACT LAYER</text>
      <rect x="${SAFE.left}" y="338" width="616" height="267" rx="3" stroke-dasharray="7 7"/>
      <text x="${SAFE.left + 12}" y="364" fill="${COLORS.paper}" stroke="none" font-family="${FONT_UI}" font-size="10" letter-spacing="2">ILLUSTRATION LAYER</text>
      <rect x="${SAFE.left}" y="648" width="616" height="245" rx="3" stroke-dasharray="7 7"/>
      <text x="${SAFE.left + 12}" y="674" fill="${COLORS.paper}" stroke="none" font-family="${FONT_UI}" font-size="10" letter-spacing="2">OFFICIAL TEXT LAYER</text>
      <rect x="${SAFE.left}" y="928" width="616" height="96" rx="3" stroke-dasharray="7 7"/>
      <text x="${SAFE.left + 12}" y="954" fill="${COLORS.paper}" stroke="none" font-family="${FONT_UI}" font-size="10" letter-spacing="2">NUMBER / STATUS LAYER</text>
    </g>
  `;
  return cardSvg({ seed: 7100 + Object.keys(labels).indexOf(category) * 53, accent: accents[category], body: category === "diary" ? "paper" : "dark", content });
}

function neutralMasterCard() {
  const content = `
    ${drawerLabel("CARD BACK MASTER")}
    <g id="layer-anonymous-back" fill="none" stroke="${COLORS.paper}" stroke-width="1.2" opacity=".5">
      <circle cx="360" cy="505" r="202" stroke-dasharray="8 9"/>
      <circle cx="360" cy="505" r="126" stroke="${COLORS.brass}" stroke-width="2"/>
      <rect x="${SAFE.left}" y="${SAFE.top}" width="616" height="968" rx="4" stroke-dasharray="7 7"/>
      <text x="${SAFE.left + 12}" y="${SAFE.top + 25}" fill="${COLORS.paper}" stroke="none" font-family="${FONT_UI}" font-size="10" letter-spacing="2">SAFE AREA · NO IDENTITY TEXT</text>
      <text x="360" y="512" text-anchor="middle" fill="${COLORS.paper}" stroke="none" font-family="${FONT_UI}" font-size="12" letter-spacing="3">ANONYMOUS MOTIF LAYER</text>
    </g>
  `;
  return cardSvg({ seed: 7999, accent: COLORS.brass, content });
}

function formalPath(id) {
  return id.startsWith("N")
    ? `assets/cards/noise/card-${id}-1440x2160.png`
    : `assets/cards/exports/card-${id}-1440x2160.png`;
}

function reviewPath(id) {
  return `assets/cards/exports/review/card-${id}-REVIEW-1440x2160.png`;
}

function backForId(id) {
  const mapping = {
    P: ["POWER", "BACK-POWER"],
    T: ["TIME", "BACK-TIME"],
    D: ["DIARY", "BACK-DIARY"],
    V: ["VISITOR-ITEM", "BACK-VISITOR-ITEM"],
    N: ["NOISE", "BACK-NOISE"],
  };
  const [suffix, backId] = mapping[id[0]];
  return {
    backPath: `assets/cards/exports/card-BACK-${suffix}-1440x2160.png`,
    cardBackId: backId,
  };
}

function sourceSvgPath(id, verification) {
  if (id.startsWith("P")) return `assets/cards/power/${id}-${verification === "conflict" ? "review-conflict" : "front"}.svg`;
  if (id.startsWith("T")) return `assets/cards/time/${id}-front.svg`;
  if (id.startsWith("D")) return `assets/cards/diary/${id}-front.svg`;
  if (id.startsWith("V")) {
    const suffix = verification === "conflict" ? "review-conflict" : verification === "pending" ? "review-placeholder" : "front";
    return `assets/cards/visitor-items/${id}-${suffix}.svg`;
  }
  return `assets/cards/noise/card-${id}-1440x2160.png`;
}

/**
 * 私人房规正文以生产规则实现为唯一来源。这里只读取 houseRule(...) 的两项
 * 文本，不修改 server/，也不会把名称或正文写进 official* 字段。
 */
function loadPrivateHouseRulesFromStory() {
  const storyPath = path.join(PROJECT_ROOT, "server/src/game/story.ts");
  const source = readFileSync(storyPath, "utf8");
  const boundaries = ["V04", "V05", "V06", "V07"].map((id) => {
    const marker = new RegExp(`visitorItemCard\\(\\s*"${id}"`);
    return source.match(marker)?.index ?? -1;
  });
  if (boundaries.some((index) => index < 0)) {
    throw new Error("Unable to locate V04-V07 in server/src/game/story.ts");
  }
  const result = new Map();
  for (let index = 0; index < 3; index += 1) {
    const id = `V${String(index + 4).padStart(2, "0")}`;
    const block = source.slice(boundaries[index], boundaries[index + 1]);
    const match = block.match(
      /houseRule\(\s*"([^"]+)"\s*,\s*"([^"]+)"\s*,?\s*\)/,
    );
    if (!match) throw new Error(`${id}: houseRule(...) could not be parsed`);
    result.set(id, {
      houseRuleName: match[1],
      houseRuleText: match[2],
      houseRuleVersion: "0.1",
      houseRuleApproval: "user-confirmed",
      source: "private-house-rule",
      warningText: PRIVATE_HOUSE_RULE_WARNING,
    });
  }
  return result;
}

function allCardsFromBaseline() {
  const baseline = JSON.parse(readFileSync(BASELINE_MANIFEST_PATH, "utf8"));
  const sourceCards = new Map(baseline.cards.map((card) => [card.id, card]));
  const privateHouseRules = loadPrivateHouseRulesFromStory();
  const ids = [
    ...Array.from({ length: 12 }, (_, index) => `P${String(index + 1).padStart(2, "0")}`),
    "T01",
    ...Array.from({ length: 12 }, (_, index) => `D${String(index + 1).padStart(2, "0")}`),
    ...Array.from({ length: 13 }, (_, index) => `V${String(index + 1).padStart(2, "0")}`),
    ...Array.from({ length: 6 }, (_, index) => `N${String(index + 1).padStart(2, "0")}`),
  ];
  const categoryByPrefix = { P: CATEGORY.power, T: CATEGORY.time, D: CATEGORY.diary, V: CATEGORY.visitor, N: CATEGORY.noise };
  return ids.map((id) => {
    const source = sourceCards.get(id);
    if (!source) throw new Error(`Baseline manifest is missing ${id}`);
    const verification = id.startsWith("N") ? "confirmed" : source.verification;
    const formal = verification === "confirmed";
    const houseRule = privateHouseRules.get(id) ?? null;
    const privateHouseRuleArt = houseRule !== null;
    const artPreviewAllowed = formal || privateHouseRuleArt;
    const back = backForId(id);
    const record = {
      id,
      category: categoryByPrefix[id[0]],
      officialNumber: source.officialNumber ?? null,
      printedNumber: source.printedNumber ?? null,
      officialName: source.officialName ?? null,
      officialText: source.officialText ?? null,
      flavorText: null,
      warningText: source.warning ?? null,
      frontPath: artPreviewAllowed ? formalPath(id) : verification === "conflict" ? reviewPath(id) : null,
      reviewPath: formal ? null : reviewPath(id),
      sourceSvgPath: privateHouseRuleArt
        ? `assets/cards/visitor-items/${id}-front.svg`
        : sourceSvgPath(id, verification),
      legacyFrontPath: id.startsWith("N") ? `assets/cards/exports/card-${id}-1440x2160.png` : null,
      backPath: back.backPath,
      cardBackId: back.cardBackId,
      verification,
      artStatus: id.startsWith("N")
        ? "digital-face-retained-internal-caption-official-art-pending"
        : privateHouseRuleArt
          ? "private-house-rule-art-complete-official-art-pending"
          : formal
            ? "provisional-original-official-art-pending"
            : "internal-review-only",
      source: source.source ?? (id.startsWith("N") ? "RULEBOOK pp.2-3; existing electronic Noise face" : "RULEBOOK pp.2-3,5,24"),
      notes: source.notes ?? (
        formal
          ? "Electronic face uses an original provisional illustration; official card art remains pending."
          : verification === "conflict"
            ? "Mapping and official source text are retained for internal review; the final physical-card wording is unresolved."
            : "Stable ID and empty layout slot are retained; official name, text, and illustration remain unavailable."
      ),
      productionPreviewAllowed: artPreviewAllowed,
      reviewPreviewAllowed: true,
      verificationBasis: privateHouseRuleArt
        ? "Private house-rule name and text are user-confirmed in server/src/game/story.ts; official face content and verification remain pending."
        : formal
          ? "Official name and text confirmed; illustration is an original provisional composition."
          : verification === "conflict"
            ? "Official source conflict remains unresolved; review export only."
            : "Official face content is unavailable; stable ID and empty slot retained.",
    };
    if (privateHouseRuleArt) {
      Object.assign(record, {
        houseRule,
        houseRuleWarningText: PRIVATE_HOUSE_RULE_WARNING,
        officialProductionReady: false,
        artProductionScope: "private-house-rule",
        source: "server/src/game/story.ts private houseRule v0.1; official face source pending",
        notes: "Original private house-rule face. The rule text is user-confirmed and sourced from the production game data; official card name, text, number, illustration, and verification remain pending.",
      });
    }
    if (id.startsWith("N")) Object.assign(record, {
      value: source.value,
      notes: "Canonical RGBA copy preserves the existing face exactly. The retained electronic face contains a project-internal Chinese helper caption; it is not official card artwork. The legacy RGB file remains in exports/.",
    });
    if (verification === "pending") Object.assign(record, {
      officialName: null,
      officialText: null,
      warningText: null,
      flavorText: null,
    });
    return record;
  });
}

function buildSourceFiles(records) {
  ["source", "master", "power", "time", "diary", "visitor-items", "noise", "backs", "exports", "exports/review"].forEach(ensureDir);
  for (const record of records) {
    if (record.id.startsWith("P")) writeCardsText(`power/${record.id}-${record.verification === "conflict" ? "review-conflict" : "front"}.svg`, `${powerCard(record, { review: record.verification === "conflict" })}\n`);
    if (record.id.startsWith("T")) writeCardsText(`time/${record.id}-front.svg`, `${timeCard(record)}\n`);
    if (record.id.startsWith("D")) {
      writeCardsText(`diary/${record.id}-front.svg`, `${diaryCard(record)}\n`);
      writeCardsText(`diary/${record.id}-review.svg`, `${diaryCard(record, { review: true })}\n`);
    }
    if (record.id.startsWith("V")) {
      if (record.artProductionScope === "private-house-rule") {
        writeCardsText(`visitor-items/${record.id}-front.svg`, `${visitorCard(record)}\n`);
        writeCardsText(`visitor-items/${record.id}-review-private-house-rule.svg`, `${visitorCard(record, { review: true })}\n`);
      } else if (record.verification === "confirmed") writeCardsText(`visitor-items/${record.id}-front.svg`, `${visitorCard(record)}\n`);
      else if (record.verification === "conflict") writeCardsText(`visitor-items/${record.id}-review-conflict.svg`, `${visitorCard(record, { review: true })}\n`);
      else writeCardsText(`visitor-items/${record.id}-review-placeholder.svg`, `${visitorCard(record, { review: true, placeholder: true })}\n`);
    }
  }
  for (const back of BACKS) writeCardsText(back.source, `${backCard(back)}\n`);
  writeCardsText("master/power-master.svg", `${masterCard("power")}\n`);
  writeCardsText("master/time-master.svg", `${masterCard("time")}\n`);
  writeCardsText("master/diary-master.svg", `${masterCard("diary")}\n`);
  writeCardsText("master/visitor-item-master.svg", `${masterCard("visitor")}\n`);
  writeCardsText("master/noise-master.svg", `${masterCard("noise")}\n`);
  writeCardsText("master/card-back-master.svg", `${neutralMasterCard()}\n`);
  writeCardsText("noise/README.md", `# Noise canonical faces

The six existing electronic Noise faces remain byte-for-byte unchanged in
\`assets/cards/exports/card-N01-1440x2160.png\` through
\`assets/cards/exports/card-N06-1440x2160.png\`.

The formal card manifest points to the canonical copies in this directory. Those
copies only add an opaque alpha channel and preserve the RGB pixel values. No
digit face was redesigned.
`);
}

function buildHtml(records) {
  const formal = [
    ...records.filter((record) => record.productionPreviewAllowed).map((record) => ({ src: record.frontPath })),
    ...BACKS.map((back) => ({ src: `assets/cards/exports/${back.filename}` })),
  ];
  const review = records.filter((record) => record.verification !== "confirmed").map((record) => ({
    src: record.reviewPath,
    name: record.officialName ?? "Unresolved face",
    id: record.id,
    status: record.verification,
  }));
  const formalCount = formal.length - BACKS.length;
  const privateHouseRuleCount = records.filter(
    (record) => record.artProductionScope === "private-house-rule",
  ).length;
  writeCardsText("source/card-gallery.html", `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>箱女 · 普通卡牌美术系统</title>
<style>
*{box-sizing:border-box}html,body{margin:0;min-height:100%;background:#0D0B0A}body{padding:32px;color:#E8DDC8;font-family:"Microsoft YaHei",sans-serif;background:radial-gradient(circle at 50% 0,rgba(142,32,39,.16),transparent 34rem),linear-gradient(140deg,#181411,#090807 60%,#160e0f)}
header{display:flex;align-items:flex-end;justify-content:space-between;gap:24px;border-bottom:1px solid rgba(215,201,176,.26);padding-bottom:18px;margin-bottom:26px}h1{margin:0;font:700 34px/1.05 Georgia,serif}.kicker{margin:8px 0 0;color:#BCA26D;font:700 10px/1.4 "Arial Narrow";letter-spacing:3px}.counts{color:#A99982;font:700 10px/1.6 "Arial Narrow";letter-spacing:1.8px;text-align:right}
h2{margin:26px 0 14px;color:#C9AD79;font:700 12px/1 "Arial Narrow";letter-spacing:3px}.formal{display:grid;grid-template-columns:repeat(7,1fr);gap:24px 16px}.review{display:grid;grid-template-columns:repeat(5,1fr);gap:24px 18px}figure{margin:0;min-width:0}.art{aspect-ratio:2/3;background:#070606;border:1px solid rgba(154,119,71,.26)}.art img{display:block;width:100%;height:100%;object-fit:cover}figcaption{display:flex;justify-content:space-between;gap:8px;padding-top:6px;color:#897C6D;font-size:9px;line-height:1.4}figcaption b{color:#C3A66F;white-space:nowrap;font:700 9px/1.4 "Arial Narrow";letter-spacing:.7px}.review .art{outline:2px solid rgba(142,32,39,.54);outline-offset:3px}.review figcaption b{color:#C85D5D}
</style></head><body><header><div><h1>卡牌美术系统 · Archive Evidence</h1><p class="kicker">WIZKIDS ENGLISH 4TH EDITION · PRIVATE DIGITAL USE</p></div><div class="counts">26 FORMAL FACES · 5 PROVISIONAL BACKS<br>16 PENDING · 2 CONFLICT · REVIEW ISOLATED</div></header><main><h2>Formal faces and provisional card backs</h2><section class="formal">${formal.map((asset) => `<figure><div class="art"><img src="../${asset.src.replace("assets/cards/", "")}" alt=""></div></figure>`).join("")}</section><h2>Internal review · not production</h2><section class="review">${review.map((asset) => `<figure><div class="art"><img src="../${asset.src.replace("assets/cards/", "")}" alt="${xmlEscape(asset.id)}"></div><figcaption><b>${xmlEscape(asset.id)}</b><span>${xmlEscape(asset.status)}</span></figcaption></figure>`).join("")}</section></main></body></html>`);
  writeCardsText("source/formal-preview.html", `<!doctype html><html><head><meta charset="utf-8"><style>*{box-sizing:border-box}html,body{margin:0;width:1200px;height:1320px;overflow:hidden;background:#0D0B0A;color:#E8DDC8;font-family:Georgia,serif}body{padding:30px 34px}.head{height:74px;display:flex;justify-content:space-between;align-items:end;border-bottom:1px solid #745A3B;margin-bottom:20px}h1{font-size:29px;letter-spacing:1px;margin:0}.meta{font:700 10px/1.6 "Arial Narrow";letter-spacing:2px;color:#B79C68;text-align:right}.grid{display:grid;grid-template-columns:repeat(7,1fr);gap:18px 14px}.card{aspect-ratio:2/3;background:#070606;border:1px solid rgba(154,119,71,.34)}img{display:block;width:100%;height:100%;object-fit:cover}</style></head><body><div class="head"><h1>Formal card faces · provisional backs</h1><div class="meta">26 FORMAL FACES<br>5 ANONYMOUS BACKS</div></div><main class="grid">${formal.map((asset) => `<div class="card"><img src="../${asset.src.replace("assets/cards/", "")}" alt=""></div>`).join("")}</main></body></html>`);
  writeCardsText("source/review-preview.html", `<!doctype html><html><head><meta charset="utf-8"><style>*{box-sizing:border-box}html,body{margin:0;width:1080px;height:1520px;overflow:hidden;background:#0D0B0A;color:#E8DDC8;font-family:Georgia,serif}body{padding:30px 34px}.head{height:82px;display:flex;justify-content:space-between;align-items:end;border-bottom:1px solid #713239;margin-bottom:22px}h1{font-size:29px;letter-spacing:1px;margin:0}.meta{font:700 10px/1.6 "Arial Narrow";letter-spacing:2px;color:#C06060;text-align:right}.grid{display:grid;grid-template-columns:repeat(5,1fr);gap:18px}.card{aspect-ratio:2/3;background:#070606;outline:2px solid rgba(142,32,39,.66);outline-offset:3px}img{display:block;width:100%;height:100%;object-fit:cover}.label{display:flex;justify-content:space-between;margin-top:6px;color:#918171;font:700 10px/1.3 "Arial Narrow";letter-spacing:1px}.label b{color:#D26A6A}</style></head><body><div class="head"><h1>Internal review board</h1><div class="meta">16 PENDING · 2 CONFLICT<br>NOT PRODUCTION</div></div><main class="grid">${review.map((asset) => `<div><div class="card"><img src="../${asset.src.replace("assets/cards/", "")}" alt=""></div><div class="label"><b>${xmlEscape(asset.id)}</b><span>${xmlEscape(asset.status.toUpperCase())}</span></div></div>`).join("")}</main></body></html>`);
  const replaceGeneratedText = (relativePath, replacements) => {
    let html = readFileSync(cardsPath(relativePath), "utf8");
    for (const [from, to] of replacements) html = html.replaceAll(from, to);
    writeCardsText(relativePath, html);
  };
  replaceGeneratedText("source/card-gallery.html", [
    ["26 FORMAL FACES · 5 PROVISIONAL BACKS", `${formalCount} ART FACES · ${privateHouseRuleCount} PRIVATE HOUSE RULES · 5 BACKS`],
    ["16 PENDING · 2 CONFLICT · REVIEW ISOLATED", `${review.length} REVIEW-ONLY FACES · REVIEW ISOLATED`],
    ["Formal faces and provisional card backs", "Art faces and provisional card backs"],
    ["Internal review · not production", "Internal review · not official confirmation"],
  ]);
  replaceGeneratedText("source/formal-preview.html", [
    ["Formal card faces · provisional backs", "Card faces · provisional backs"],
    ["26 FORMAL FACES", `${formalCount} ART FACES`],
    ["5 ANONYMOUS BACKS", `${privateHouseRuleCount} PRIVATE RULES · 5 BACKS`],
  ]);
  replaceGeneratedText("source/review-preview.html", [
    ["16 PENDING · 2 CONFLICT", "16 PENDING · 2 CONFLICT"],
    ["NOT PRODUCTION", "NOT OFFICIAL CONFIRMATION"],
  ]);
  const privateCards = records.filter(
    (record) => record.artProductionScope === "private-house-rule",
  );
  writeCardsText("source/house-rule-preview.html", `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><style>
*{box-sizing:border-box}html,body{margin:0;width:1500px;height:1000px;overflow:hidden;background:#0D0B0A;color:#E8DDC8;font-family:Georgia,serif}
body{padding:44px 54px;background:radial-gradient(circle at 50% 10%,rgba(142,32,39,.18),transparent 34rem),linear-gradient(145deg,#191513,#080706)}
.head{display:flex;align-items:end;justify-content:space-between;gap:30px;border-bottom:1px solid rgba(196,167,107,.5);padding-bottom:18px}
.kicker{margin:0 0 9px;color:#C4A76B;font:700 12px/1.3 "Arial Narrow";letter-spacing:4px}.head h1{margin:0;font:700 40px/1 Georgia,serif}.head p{margin:10px 0 0;color:#998B79;font-size:14px}.stamp{border:1px solid #8E2027;padding:12px 16px;color:#E8C6B8;font:700 12px/1.5 "Arial Narrow";letter-spacing:2px;text-align:right}
.grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:35px;margin-top:30px}.card{position:relative;min-width:0}.card:after{position:absolute;inset:10px;border:1px solid rgba(196,167,107,.22);content:"";pointer-events:none}.card img{display:block;width:100%;aspect-ratio:2/3;object-fit:contain;filter:drop-shadow(0 22px 35px rgba(0,0,0,.55))}.caption{display:flex;justify-content:space-between;gap:12px;border-top:1px solid rgba(196,167,107,.25);margin-top:10px;padding-top:8px}.caption strong{font:700 16px/1.2 Georgia,serif}.caption span{color:#A99A84;font:700 10px/1.4 "Arial Narrow";letter-spacing:1.5px;text-align:right}
</style></head><body><header class="head"><div><p class="kicker">PRIVATE HOUSE RULE v0.1 · ORIGINAL VECTOR ILLUSTRATION</p><h1>V04–V06 Private House Rule Faces</h1><p>English face copy; official number, name, text, and verification remain pending.</p></div><div class="stamp">ART COMPLETE<br>OFFICIAL ART PENDING</div></header><main class="grid">${privateCards.map((card) => `<figure class="card" style="margin:0"><img src="../${card.frontPath.replace("assets/cards/", "")}" alt=""><figcaption class="caption"><strong>${xmlEscape(PRIVATE_HOUSE_RULE_FACE_COPY[card.id].title)}</strong><span>${xmlEscape(card.id)} · ONCE ONLY<br>NOT AN OFFICIAL CARD</span></figcaption></figure>`).join("")}</main></body></html>`);
}

function buildManifest(records) {
  const counts = {};
  for (const record of records) counts[record.category] = (counts[record.category] ?? 0) + 1;
  const privateHouseRuleFaces = records.filter(
    (record) => record.artProductionScope === "private-house-rule",
  );
  const summary = {
    stableIds: records.length,
    normalCards: records.filter((record) => record.category !== CATEGORY.noise).length,
    noiseCards: counts[CATEGORY.noise] ?? 0,
    categoryCounts: {
      hakoPower: counts[CATEGORY.power] ?? 0,
      timeOfDespair: counts[CATEGORY.time] ?? 0,
      diary: counts[CATEGORY.diary] ?? 0,
      visitorItem: counts[CATEGORY.visitor] ?? 0,
      noise: counts[CATEGORY.noise] ?? 0,
    },
    verification: {
      confirmed: records.filter((record) => record.verification === "confirmed").length,
      pending: records.filter((record) => record.verification === "pending").length,
      conflict: records.filter((record) => record.verification === "conflict").length,
    },
    artPreviewFaces: records.filter((record) => record.productionPreviewAllowed).length,
    confirmedOfficialFaces: records.filter(
      (record) => record.verification === "confirmed",
    ).length,
    privateHouseRuleFaces: privateHouseRuleFaces.length,
    reviewOnlyCards: records.filter((record) => record.verification !== "confirmed").length,
    cardBacks: BACKS.length,
  };
  const manifest = {
    schemaVersion: 2,
    generatedAt: GENERATED_DATE,
    baseline: "WizKids English 4th Edition (2019)",
    purpose: "Private digital card faces, provisional anonymous backs, and 44 stable IDs",
    sourceBaseline: "assets/art-content-manifest.json",
    specification: {
      aspectRatio: "2:3",
      designCanvas: DESIGN,
      exportCanvas: EXPORT,
      safeMargin: { left: SAFE.left, right: DESIGN.width - SAFE.right, top: SAFE.top, bottom: DESIGN.height - SAFE.bottom },
      pngColorType: "RGBA",
      officialArt: "pending for every card",
      cardBackStatus: "provisional",
      officialFacesEnglishOnly: true,
      internalChineseOnFaces: false,
      privateHouseRuleFaces: "User-confirmed private house-rule text only; never treated as official card copy.",
    },
    summary,
    rules: {
      verifiedContent: "Only baseline-confirmed officialName and officialText enter formal faces.",
      unverifiedContent: "pending and conflict content is null or review-only; no speculative card copy is created.",
      flavorText: "All flavorText values are null because no official flavor copy is confirmed.",
      cardBacks: "All five backs are anonymous provisional originals, not official physical card backs.",
      reviewIsolation: "PENDING and CONFLICT wording exists only under exports/review and card-review-preview.png.",
      noisePreservation: "Legacy Noise RGB PNGs remain unchanged; canonical RGBA copies preserve their RGB pixels.",
      privateHouseRules: "V04-V06 names and text are read from server/src/game/story.ts; official fields and verification remain pending/null.",
    },
    cardBacks: BACKS.map((back) => ({ id: back.id, appliesTo: back.appliesTo, status: "provisional", officialArt: null, path: `assets/cards/exports/${back.filename}`, source: `assets/cards/${back.source}`, notes: "Original anonymous provisional design; no official card-back claim." })),
    cards: records,
  };
  writeCardsText("card-assets.json", `${JSON.stringify(manifest, null, 2)}\n`);
  return manifest;
}

function validateRecords(records) {
  if (records.length !== 44 || new Set(records.map((record) => record.id)).size !== 44) throw new Error("Card IDs are not exactly 44 unique IDs");
  const counts = {};
  for (const record of records) counts[record.category] = (counts[record.category] ?? 0) + 1;
  const expected = { [CATEGORY.power]: 12, [CATEGORY.time]: 1, [CATEGORY.diary]: 12, [CATEGORY.visitor]: 13, [CATEGORY.noise]: 6 };
  for (const [category, count] of Object.entries(expected)) if (counts[category] !== count) throw new Error(`${category}: expected ${count}, got ${counts[category]}`);
  if (records.filter((record) => record.category !== CATEGORY.noise).length !== 38) throw new Error("Normal card count is not 38");
  for (const record of records) {
    if (!["confirmed", "pending", "conflict"].includes(record.verification)) throw new Error(`${record.id}: invalid verification`);
    if (record.flavorText !== null) throw new Error(`${record.id}: flavorText must be null`);
    if (record.verification === "confirmed") {
      if (!record.frontPath || !record.productionPreviewAllowed) throw new Error(`${record.id}: confirmed production mapping incomplete`);
      if (!record.officialName) throw new Error(`${record.id}: confirmed card lacks officialName`);
      if (record.category !== CATEGORY.noise && !record.officialText) throw new Error(`${record.id}: confirmed normal card lacks officialText`);
    }
    if (record.verification === "pending") {
      const privateHouseRule = record.artProductionScope === "private-house-rule";
      if (privateHouseRule) {
        if (!record.houseRule?.houseRuleName || !record.houseRule?.houseRuleText) throw new Error(`${record.id}: private house rule lacks source text`);
        if (!record.frontPath || record.frontPath.includes("/review/")) throw new Error(`${record.id}: private house-rule art path is invalid`);
        if (!record.productionPreviewAllowed || record.officialProductionReady !== false) throw new Error(`${record.id}: private house-rule separation incomplete`);
        if (!record.houseRuleWarningText) throw new Error(`${record.id}: private house-rule warning missing`);
      } else if (record.frontPath !== null || record.productionPreviewAllowed) {
        throw new Error(`${record.id}: pending card entered production`);
      }
      if (record.officialName !== null || record.officialText !== null) throw new Error(`${record.id}: pending card contains speculative copy`);
    }
    if (record.verification === "conflict") {
      if (!record.frontPath?.startsWith("assets/cards/exports/review/") || record.productionPreviewAllowed) throw new Error(`${record.id}: conflict is not review-isolated`);
    }
  }
  if (new Set(records.map((record) => record.cardBackId)).size !== 5) throw new Error("Five card-back IDs are not represented");
  return counts;
}

function visibleText(svg) {
  return [...svg.matchAll(/<text[^>]*>([\s\S]*?)<\/text>/g)]
    .map((match) => match[1].replace(/<[^>]+>/g, " "))
    .join(" ")
    .replaceAll("&apos;", "'")
    .replaceAll("&quot;", '"')
    .replaceAll("&amp;", "&")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replace(/\s+/g, " ")
    .trim();
}

function validateSources(records) {
  for (const record of records.filter((item) => item.productionPreviewAllowed && !item.id.startsWith("N"))) {
    const text = visibleText(readFileSync(projectPath(record.sourceSvgPath), "utf8")).toUpperCase();
    const squash = (value) => value.replace(/\s+/g, "");
    for (const forbidden of ["PENDING", "CONFLICT", "INTERNAL REVIEW", "NOT PRODUCTION"]) if (text.includes(forbidden)) throw new Error(`${record.id}: production source contains ${forbidden}`);
    const privateFaceCopy = record.houseRule
      ? PRIVATE_HOUSE_RULE_FACE_COPY[record.id]
      : null;
    const sourceText = privateFaceCopy?.body ?? record.officialText;
    if (!sourceText || !squash(text).includes(squash(sourceText.toUpperCase()))) {
      throw new Error(`${record.id}: source text missing`);
    }
    if (record.houseRule && !text.includes("PRIVATE HOUSE RULE")) {
      throw new Error(`${record.id}: private house-rule badge missing`);
    }
    if (
      record.houseRule &&
      (!privateFaceCopy || !text.includes(privateFaceCopy.action.toUpperCase()))
    ) {
      throw new Error(`${record.id}: private house-rule action label missing`);
    }
    if (
      record.houseRule &&
      /[\u2E80-\u9FFF\uF900-\uFAFF\uFF00-\uFFEF]/u.test(text)
    ) {
      throw new Error(`${record.id}: private house-rule production face contains CJK text`);
    }
    if (record.houseRuleWarningText && !squash(text).includes(squash(record.houseRuleWarningText.toUpperCase()))) {
      throw new Error(`${record.id}: private house-rule danger warning missing`);
    }
  }
  for (const back of BACKS) {
    const text = visibleText(readFileSync(cardsPath(back.source), "utf8")).trim();
    if (text) throw new Error(`${back.id}: anonymous back contains visible text`);
  }
}

function pngHeader(filePath) {
  const buffer = readFileSync(filePath);
  if (buffer.subarray(1, 4).toString("ascii") !== "PNG") throw new Error(`Not a PNG: ${filePath}`);
  return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20), bitDepth: buffer[24], colorType: buffer[25] };
}

function validatePng(filePath, label, expected = EXPORT, requireRgba = true) {
  if (!existsSync(filePath)) throw new Error(`Missing ${label}: ${filePath}`);
  const header = pngHeader(filePath);
  if (header.width !== expected.width || header.height !== expected.height) throw new Error(`${label}: wrong dimensions ${header.width}x${header.height}`);
  if (requireRgba && (header.colorType !== 6 || header.bitDepth !== 8)) throw new Error(`${label}: not 8-bit RGBA`);
}

function validateLegacyNoise() {
  for (const [id, expectedHash] of Object.entries(LEGACY_NOISE_HASHES)) {
    const file = projectPath(`assets/cards/exports/card-${id}-1440x2160.png`);
    if (!existsSync(file) || sha256(file) !== expectedHash) throw new Error(`${id}: legacy Noise PNG was modified or is missing`);
  }
}

function createRgbaNoiseCopies() {
  validateLegacyNoise();
  const lines = [
    "Add-Type -AssemblyName System.Drawing",
    "$ErrorActionPreference = 'Stop'",
    `$root = '${CARDS_ROOT.replaceAll("'", "''")}'`,
    "1..6 | ForEach-Object {",
    "  $id = 'N{0:d2}' -f $_",
    "  $source = Join-Path $root \"exports\\card-$id-1440x2160.png\"",
    "  $target = Join-Path $root \"noise\\card-$id-1440x2160.png\"",
    "  $input = [System.Drawing.Bitmap]::FromFile($source)",
    "  try {",
    "    $output = New-Object System.Drawing.Bitmap 1440, 2160, ([System.Drawing.Imaging.PixelFormat]::Format32bppArgb)",
    "    try {",
    "      $graphics = [System.Drawing.Graphics]::FromImage($output)",
    "      try {",
    "        $graphics.CompositingMode = [System.Drawing.Drawing2D.CompositingMode]::SourceCopy",
    "        $graphics.DrawImageUnscaled($input, 0, 0)",
    "      } finally { $graphics.Dispose() }",
    "      $output.Save($target, [System.Drawing.Imaging.ImageFormat]::Png)",
    "    } finally { $output.Dispose() }",
    "  } finally { $input.Dispose() }",
    "}",
  ];
  execFileSync("pwsh.exe", ["-NoProfile", "-NonInteractive", "-Command", lines.join("\n")], { windowsHide: true, stdio: "ignore" });
}

function validateReferences(manifest) {
  const refs = [...manifest.cards.flatMap((record) => [record.frontPath, record.reviewPath, record.sourceSvgPath, record.backPath, record.legacyFrontPath]), ...manifest.cardBacks.flatMap((back) => [back.path, back.source])].filter(Boolean);
  for (const relativePath of refs) if (!existsSync(projectPath(relativePath))) throw new Error(`Missing reference: ${relativePath}`);
}

function findBrowser() {
  const candidates = ["C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe", "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe", "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe"];
  const browser = candidates.find((candidate) => existsSync(candidate));
  if (!browser) throw new Error("No Chromium browser available");
  return browser;
}

function renderSvg(svgRelativePath, pngRelativePath, browser, profileDir) {
  const svgPath = projectPath(svgRelativePath);
  const pngPath = projectPath(pngRelativePath);
  mkdirSync(path.dirname(pngPath), { recursive: true });
  execFileSync(browser, ["--headless=new", "--disable-gpu", "--no-sandbox", "--hide-scrollbars", "--force-device-scale-factor=1", "--default-background-color=00000000", `--user-data-dir=${profileDir}`, `--window-size=${EXPORT.width},${EXPORT.height}`, `--screenshot=${pngPath}`, `file:///${svgPath.replaceAll("\\", "/")}`], { stdio: "ignore", windowsHide: true });
  if (!existsSync(pngPath) || readFileSync(pngPath).length < 1000) throw new Error(`PNG render failed: ${pngRelativePath}`);
}

function renderHtml(htmlRelativePath, pngRelativePath, width, height, browser, profileDir) {
  const htmlPath = cardsPath(htmlRelativePath);
  const pngPath = projectPath(pngRelativePath);
  mkdirSync(path.dirname(pngPath), { recursive: true });
  execFileSync(browser, ["--headless=new", "--disable-gpu", "--no-sandbox", "--hide-scrollbars", "--force-device-scale-factor=1", `--user-data-dir=${profileDir}`, `--window-size=${width},${height}`, `--screenshot=${pngPath}`, `file:///${htmlPath.replaceAll("\\", "/")}`], { stdio: "ignore", windowsHide: true });
  if (!existsSync(pngPath) || readFileSync(pngPath).length < 1000) throw new Error(`Preview render failed: ${pngRelativePath}`);
}

function renderAll(records, manifest, browser, profileDir) {
  for (const record of records.filter((item) => item.productionPreviewAllowed && !item.id.startsWith("N"))) {
    renderSvg(record.sourceSvgPath, record.frontPath, browser, profileDir);
    console.log(`formal ${record.id}`);
  }
  for (const back of BACKS) {
    renderSvg(`assets/cards/${back.source}`, `assets/cards/exports/${back.filename}`, browser, profileDir);
    console.log(`back ${back.id}`);
  }
  for (const record of records.filter((item) => item.verification !== "confirmed")) {
    const source = record.id.startsWith("D")
      ? `assets/cards/diary/${record.id}-review.svg`
      : record.artProductionScope === "private-house-rule"
        ? `assets/cards/visitor-items/${record.id}-review-private-house-rule.svg`
        : record.sourceSvgPath;
    renderSvg(source, record.reviewPath, browser, profileDir);
    console.log(`review ${record.id}`);
  }
  renderHtml("source/formal-preview.html", "assets/cards/card-preview.png", 1200, 1320, browser, profileDir);
  renderHtml("source/review-preview.html", "assets/cards/card-review-preview.png", 1080, 1520, browser, profileDir);
  renderHtml("source/house-rule-preview.html", "assets/cards/card-house-rule-preview.png", 1500, 1000, browser, profileDir);
}

function validateRendered(manifest, browser, profileDir) {
  validateLegacyNoise();
  for (const record of manifest.cards.filter((item) => item.productionPreviewAllowed)) validatePng(projectPath(record.frontPath), record.id);
  for (const record of manifest.cards.filter((item) => item.verification !== "confirmed")) validatePng(projectPath(record.reviewPath), `${record.id} review`);
  for (const back of BACKS) validatePng(projectPath(`assets/cards/exports/${back.filename}`), back.id);
  validatePng(projectPath("assets/cards/card-preview.png"), "card-preview", { width: 1200, height: 1320 }, false);
  validatePng(projectPath("assets/cards/card-review-preview.png"), "card-review-preview", { width: 1080, height: 1520 }, false);
  validatePng(projectPath("assets/cards/card-house-rule-preview.png"), "card-house-rule-preview", { width: 1500, height: 1000 }, false);
  const dump = execFileSync(
    browser,
    [
      "--headless=new",
      "--disable-gpu",
      "--no-sandbox",
      "--allow-file-access-from-files",
      `--user-data-dir=${profileDir}`,
      "--virtual-time-budget=10000",
      "--dump-dom",
      `file:///${cardsPath("source/noise-pixel-check.html").replaceAll("\\", "/")}`,
    ],
    { encoding: "utf8", windowsHide: true, stdio: ["ignore", "pipe", "ignore"] },
  );
  const noiseResult = dump.match(/<pre id="result">([\s\S]*?)<\/pre>/)?.[1] ?? "";
  if (!noiseResult.startsWith("ALL_PASS") || (noiseResult.match(/PASS RGBA pixels identical/g) ?? []).length !== 6) {
    throw new Error("Canonical Noise RGBA pixels do not exactly match the legacy faces");
  }
}

function main() {
  buildSourceFiles([]);
  const records = allCardsFromBaseline();
  const counts = validateRecords(records);
  buildSourceFiles(records);
  buildHtml(records);
  const manifest = buildManifest(records);
  validateSources(records);
  validateLegacyNoise();

  if (process.argv.includes("--svg-only")) {
    console.log(JSON.stringify({ counts, summary: manifest.summary }, null, 2));
    return;
  }

  createRgbaNoiseCopies();
  const browser = findBrowser();
  const profileDir = path.join(os.tmpdir(), `hako-card-render-${process.pid}`);
  mkdirSync(profileDir, { recursive: true });
  if (process.argv.includes("--validate-only")) {
    validateReferences(manifest);
    validateRendered(manifest, browser, profileDir);
    console.log(JSON.stringify({ counts, summary: manifest.summary }, null, 2));
    return;
  }
  if (process.argv.includes("--preview-only")) {
    renderHtml("source/formal-preview.html", "assets/cards/card-preview.png", 1200, 1320, browser, profileDir);
    renderHtml("source/review-preview.html", "assets/cards/card-review-preview.png", 1080, 1520, browser, profileDir);
    renderHtml("source/house-rule-preview.html", "assets/cards/card-house-rule-preview.png", 1500, 1000, browser, profileDir);
  } else {
    renderAll(records, manifest, browser, profileDir);
  }
  validateReferences(manifest);
  validateRendered(manifest, browser, profileDir);
  console.log(JSON.stringify({ counts, summary: manifest.summary }, null, 2));
}

main();
