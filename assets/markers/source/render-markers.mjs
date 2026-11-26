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
const MARKER_ROOT = path.resolve(SCRIPT_DIR, "..");
const PROJECT_ROOT = path.resolve(MARKER_ROOT, "../..");
const EXPORT_SCALE = 2;

const COLORS = {
  ink: "#171514",
  charcoal: "#25211F",
  paper: "#D7C9B0",
  paperLight: "#E8DDC8",
  brass: "#9A7747",
  brassLight: "#C4A76B",
  blood: "#8E2027",
  bloodDark: "#5A171B",
  whiteVariant: "#D5D0C2",
  yellowVariant: "#C9A348",
  greenVariant: "#6F8B70",
  blueVariant: "#4A8099",
};

const FONT_DISPLAY = "Georgia, 'Palatino Linotype', 'Times New Roman', serif";
const FONT_UI = "'Bahnschrift SemiCondensed', 'Arial Narrow', 'Microsoft YaHei', sans-serif";

const PAWNS = [
  { id: "M02", variant: "white", accent: COLORS.whiteVariant, dark: "#8C877C" },
  { id: "M03", variant: "yellow", accent: COLORS.yellowVariant, dark: "#84671F" },
  { id: "M04", variant: "green", accent: COLORS.greenVariant, dark: "#415943" },
  { id: "M05", variant: "blue", accent: COLORS.blueVariant, dark: "#285A70" },
];

const ASSETS = [
  {
    id: "M01",
    kind: "door-barrier",
    officialName: "Door Barrier",
    internalVariant: null,
    width: 720,
    height: 260,
    svgPath: "assets/markers/svg/M01-door-barrier.svg",
    pngPath: "assets/markers/exports/M01-door-barrier.png",
  },
  ...PAWNS.map((pawn) => ({
    id: pawn.id,
    kind: "visitor-pawn",
    officialName: "Visitor Pawn",
    internalVariant: pawn.variant,
    width: 320,
    height: 420,
    svgPath: `assets/markers/svg/${pawn.id}-visitor-pawn-${pawn.variant}.svg`,
    pngPath: `assets/markers/exports/${pawn.id}-visitor-pawn-${pawn.variant}.png`,
    accent: pawn.accent,
    dark: pawn.dark,
  })),
  {
    id: "M06",
    kind: "active-player-marker",
    officialName: "Current Player Marker",
    internalVariant: null,
    width: 320,
    height: 320,
    svgPath: "assets/markers/svg/M06-current-player-marker.svg",
    pngPath: "assets/markers/exports/M06-current-player-marker.png",
  },
  {
    id: "M07",
    kind: "location-status",
    officialName: "LOCATION Status Marker",
    internalVariant: null,
    width: 420,
    height: 420,
    svgPath: "assets/markers/svg/M07-location-status-marker.svg",
    pngPath: "assets/markers/exports/M07-location-status-marker.png",
  },
];

function xmlEscape(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function writeText(relativePath, content) {
  const target = path.join(MARKER_ROOT, relativePath);
  mkdirSync(path.dirname(target), { recursive: true });
  writeFileSync(target, content, "utf8");
}

function seededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

function scratches(seed, count, width, height) {
  const random = seededRandom(seed);
  return Array.from({ length: count }, () => {
    const x1 = 12 + random() * (width - 24);
    const y1 = 12 + random() * (height - 24);
    const x2 = x1 + (random() - 0.5) * 80;
    const y2 = y1 + (random() - 0.5) * 36;
    return `<path d="M${x1.toFixed(1)} ${y1.toFixed(1)}L${x2.toFixed(1)} ${y2.toFixed(1)}" stroke="${COLORS.paperLight}" stroke-width="${(0.4 + random()).toFixed(2)}" opacity="${(0.04 + random() * 0.1).toFixed(3)}"/>`;
  }).join("");
}

function defs(seed, accent) {
  return `<defs>
    <filter id="shadow" x="-20%" y="-20%" width="140%" height="150%">
      <feDropShadow dx="0" dy="10" stdDeviation="10" flood-color="#030202" flood-opacity=".72"/>
    </filter>
    <filter id="soft" x="-10%" y="-10%" width="120%" height="120%">
      <feGaussianBlur stdDeviation="7"/>
    </filter>
    <linearGradient id="wood" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#594532"/>
      <stop offset=".45" stop-color="#30251C"/>
      <stop offset="1" stop-color="#17110D"/>
    </linearGradient>
    <linearGradient id="paper" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${COLORS.paperLight}"/>
      <stop offset=".52" stop-color="${COLORS.paper}"/>
      <stop offset="1" stop-color="#A99576"/>
    </linearGradient>
    <radialGradient id="pawnBody" cx=".38" cy=".24" r=".82">
      <stop offset="0" stop-color="${accent}" stop-opacity=".94"/>
      <stop offset=".6" stop-color="${accent}" stop-opacity=".5"/>
      <stop offset="1" stop-color="#171310"/>
    </radialGradient>
    <pattern id="grain" width="48" height="28" patternUnits="userSpaceOnUse">
      <path d="M0 7C9 4 15 10 24 7S39 5 48 9M0 19C11 16 18 22 30 19S42 17 48 21" fill="none" stroke="${COLORS.paperLight}" stroke-width=".6" opacity=".07"/>
    </pattern>
    <filter id="rough" x="-5%" y="-5%" width="110%" height="110%">
      <feTurbulence type="fractalNoise" baseFrequency=".045" numOctaves="2" seed="${seed}" result="n"/>
      <feDisplacementMap in="SourceGraphic" in2="n" scale=".55" xChannelSelector="R" yChannelSelector="G"/>
    </filter>
  </defs>`;
}

function doorBarrierSvg() {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%" viewBox="0 0 720 260">
    ${defs(111, COLORS.blood)}
    <g filter="url(#shadow)">
      <rect x="28" y="72" width="664" height="116" rx="15" fill="#0D0A08" stroke="${COLORS.brass}" stroke-width="3"/>
      <rect x="38" y="82" width="644" height="96" rx="10" fill="url(#wood)" stroke="${COLORS.bloodDark}" stroke-width="2"/>
      <rect x="38" y="82" width="644" height="96" rx="10" fill="url(#grain)"/>
      ${scratches(112, 24, 720, 260)}
      <path d="M72 92L124 170M154 90L206 170M236 91L288 171M556 91L608 171M628 90L680 170" stroke="#080605" stroke-width="5" opacity=".56"/>
      <g fill="#B6925C" stroke="#4A3826" stroke-width="2">
        <circle cx="64" cy="100" r="6"/><circle cx="64" cy="160" r="6"/>
        <circle cx="656" cy="100" r="6"/><circle cx="656" cy="160" r="6"/>
      </g>
      <rect x="246" y="91" width="228" height="78" rx="8" fill="#17120E" stroke="${COLORS.brassLight}" stroke-width="1.5"/>
      <text x="360" y="126" text-anchor="middle" fill="${COLORS.paperLight}" font-family="${FONT_DISPLAY}" font-size="25" font-weight="700" letter-spacing="3">DOOR BARRIER</text>
      <text x="360" y="151" text-anchor="middle" fill="${COLORS.brassLight}" font-family="${FONT_UI}" font-size="10" letter-spacing="3">BLOCKED PASSAGE</text>
      <path d="M40 208H680" stroke="${COLORS.brass}" stroke-width="1.2" opacity=".55"/>
      <text x="360" y="233" text-anchor="middle" fill="${COLORS.brassLight}" font-family="${FONT_UI}" font-size="11" letter-spacing="4">PLACE ACROSS A DOOR</text>
    </g>
  </svg>`;
}

function pawnSvg(asset) {
  const accent = asset.accent;
  const dark = asset.dark;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%" viewBox="0 0 320 420">
    ${defs(200 + Number(asset.id.slice(1)), accent)}
    <g filter="url(#shadow)">
      <ellipse cx="160" cy="384" rx="94" ry="18" fill="#050403" opacity=".62" filter="url(#soft)"/>
      <path d="M92 360C104 304 124 267 139 238C107 218 91 187 96 151C102 107 128 79 160 78C192 79 218 107 224 151C229 187 213 218 181 238C196 267 216 304 228 360C231 373 221 383 208 385H112C99 383 89 373 92 360Z"
        fill="#0B0908" stroke="${COLORS.brassLight}" stroke-width="3"/>
      <path d="M105 351C117 299 135 263 149 236C119 216 104 188 108 153C113 116 134 92 160 91C186 92 207 116 212 153C216 188 201 216 171 236C185 263 203 299 215 351C217 360 211 366 202 368H118C109 366 103 360 105 351Z"
        fill="url(#pawnBody)" stroke="${dark}" stroke-width="1.3"/>
      <path d="M122 332C133 286 147 254 160 232C173 254 187 286 198 332Z" fill="${COLORS.ink}" opacity=".58"/>
      <circle cx="160" cy="157" r="28" fill="#0C0908" stroke="${accent}" stroke-width="3"/>
      <circle cx="160" cy="157" r="17" fill="none" stroke="${COLORS.brass}" stroke-width="1" opacity=".7"/>
      <path d="M160 132V182M135 157H185" stroke="${accent}" stroke-width="1" opacity=".56"/>
      <path d="M101 365H219" stroke="${COLORS.brass}" stroke-width="1.3" opacity=".58"/>
      <text x="160" y="357" text-anchor="middle" fill="${COLORS.paperLight}" font-family="${FONT_UI}" font-size="11" font-weight="700" letter-spacing="3">VISITOR</text>
      <path d="M142 390H178" stroke="${accent}" stroke-width="5" opacity=".72"/>
    </g>
  </svg>`;
}

function currentPlayerSvg() {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%" viewBox="0 0 320 320">
    ${defs(606, COLORS.brass)}
    <g filter="url(#shadow)">
      <circle cx="160" cy="158" r="112" fill="#0B0908" stroke="${COLORS.brass}" stroke-width="3"/>
      <circle cx="160" cy="158" r="95" fill="none" stroke="${COLORS.brassLight}" stroke-width="1" stroke-dasharray="5 7" opacity=".64"/>
      <circle cx="160" cy="158" r="66" fill="url(#grain)" stroke="${COLORS.blood}" stroke-width="2"/>
      <path d="M160 29L139 70H181ZM160 287L139 246H181ZM29 158L70 137V179ZM291 158L250 137V179Z" fill="${COLORS.brassLight}" opacity=".9"/>
      <path d="M144 122L176 158L144 194V172H118V144H144Z" fill="${COLORS.paperLight}"/>
      <circle cx="160" cy="158" r="8" fill="${COLORS.blood}"/>
      <text x="160" y="218" text-anchor="middle" fill="${COLORS.brassLight}" font-family="${FONT_UI}" font-size="11" font-weight="700" letter-spacing="2.4">CURRENT TURN</text>
      ${scratches(607, 12, 320, 320)}
    </g>
  </svg>`;
}

function locationSvg() {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%" viewBox="0 0 420 420">
    ${defs(707, COLORS.blood)}
    <g filter="url(#shadow)">
      <rect x="88" y="102" width="248" height="248" rx="15" fill="#0B0908" stroke="${COLORS.bloodDark}" stroke-width="2" opacity=".58"/>
      <rect x="72" y="86" width="248" height="248" rx="15" fill="#0B0908" stroke="${COLORS.brass}" stroke-width="2" opacity=".78"/>
      <rect x="56" y="70" width="248" height="248" rx="15" fill="url(#wood)" stroke="${COLORS.brassLight}" stroke-width="2.5"/>
      <rect x="68" y="82" width="224" height="224" rx="9" fill="none" stroke="${COLORS.paper}" stroke-width=".8" stroke-dasharray="5 7" opacity=".32"/>
      ${scratches(708, 16, 420, 420)}
      <path d="M92 106H112V86M264 86H284V106M92 282V262H112M284 262V282H264" fill="none" stroke="${COLORS.blood}" stroke-width="2.2"/>
      <g transform="translate(180 172)">
        <rect x="-42" y="-38" width="84" height="84" rx="5" fill="#100C0A" stroke="${COLORS.brass}" stroke-width="1.4"/>
        <path d="M-24 24L24-24M-11 24L24-11" stroke="${COLORS.paperLight}" stroke-width="3" opacity=".8"/>
        <circle cx="22" cy="21" r="4" fill="${COLORS.blood}"/>
      </g>
      <text x="180" y="262" text-anchor="middle" fill="${COLORS.paperLight}" font-family="${FONT_DISPLAY}" font-size="25" font-weight="700" letter-spacing="3">LOCATION</text>
      <text x="180" y="285" text-anchor="middle" fill="${COLORS.brassLight}" font-family="${FONT_UI}" font-size="9" letter-spacing="2.2">STACKED STATUS</text>
    </g>
  </svg>`;
}

function assetSvg(asset) {
  if (asset.kind === "door-barrier") return doorBarrierSvg();
  if (asset.kind === "visitor-pawn") return pawnSvg(asset);
  if (asset.kind === "active-player-marker") return currentPlayerSvg();
  if (asset.kind === "location-status") return locationSvg();
  throw new Error(`Unknown marker kind: ${asset.kind}`);
}

function validate(assets, svgs) {
  const expectedIds = ["M01", "M02", "M03", "M04", "M05", "M06", "M07"];
  const ids = assets.map((asset) => asset.id);
  if (assets.length !== expectedIds.length || new Set(ids).size !== expectedIds.length) {
    throw new Error(`Expected 7 unique marker IDs, got ${ids.join(",")}`);
  }
  if (JSON.stringify(ids) !== JSON.stringify(expectedIds)) {
    throw new Error(`Unexpected marker IDs: ${ids.join(",")}`);
  }
  const pawns = assets.filter((asset) => asset.kind === "visitor-pawn");
  if (pawns.length !== 4 || new Set(pawns.map((asset) => asset.internalVariant)).size !== 4) {
    throw new Error("Expected four unique internal Visitor variants");
  }
  if (new Set(pawns.map((asset) => `${asset.width}x${asset.height}`)).size !== 1) {
    throw new Error("Visitor Pawns must share one canvas");
  }
  const forbiddenFormalText = /PENDING|\bM0[1-7]\b|ST-[A-Z]/i;
  for (const [asset, svg] of svgs) {
    if (forbiddenFormalText.test(svg)) {
      throw new Error(`${asset.id} formal SVG contains an internal ID or pending marker`);
    }
  }
}

function markerManifest(assets) {
  return {
    schemaVersion: 1,
    baseline: "WizKids English 4th Edition (2019)",
    generatedAt: "2026-11-26",
    purpose: "Private digital marker and pawn masters for the Hako Onna web edition",
    specificationStatus: "project-internal-provisional",
    markerCount: assets.length,
    pendingNotes: {
      dimensions: "Official marker dimensions and manufacturing specifications are not available.",
      colors: "Visitor exact brand colors and their official relationship to the four names remain pending.",
      artwork: "All marker artwork is original provisional interpretation, not official component art.",
      statusMarkers: "Current-player and LOCATION status markers are project UI aids rather than confirmed physical components.",
    },
    assets: assets.map((asset) => ({
      id: asset.id,
      kind: asset.kind,
      officialName: asset.officialName,
      internalVariant: asset.internalVariant,
      canvas: {
        width: asset.width,
        height: asset.height,
        exportWidth: asset.width * EXPORT_SCALE,
        exportHeight: asset.height * EXPORT_SCALE,
        status: "project-internal-provisional",
      },
      svgPath: asset.svgPath,
      pngPath: asset.pngPath,
      verification: "pending",
      officialDimensions: null,
      colorVerification: asset.kind === "visitor-pawn" ? "pending" : "not-applicable",
      notes:
        asset.kind === "visitor-pawn"
          ? "Internal white/yellow/green/blue variant. Exact official hue and visitor mapping remain pending."
          : asset.kind === "door-barrier"
            ? "Official Door Barrier role is confirmed; this visual form and its dimensions remain provisional."
            : "Project UI status marker derived from confirmed game state; this is not claimed as a physical component.",
      source:
        asset.kind === "door-barrier"
          ? "RULEBOOK pp.5,16-19; local WizKids component photographs"
          : asset.kind === "visitor-pawn"
            ? "RULEBOOK p.2; local WizKids component photographs; exact visitor colors remain pending"
          : "Project UI requirement; official physical asset and exact print specification pending",
    })),
  };
}

function previewHtml(assets) {
  const cards = assets.map((asset) => {
      const className = asset.kind === "door-barrier" ? "door" : asset.kind === "visitor-pawn" ? "pawn" : "status";
      return `<figure class="marker ${className}">
        <div class="art"><img src="../${asset.svgPath.replace("assets/markers/", "")}" alt="${xmlEscape(asset.officialName)}"></div>
        <figcaption><b>${asset.internalVariant ?? asset.kind.replaceAll("-", " ").toUpperCase()}</b><span>${xmlEscape(asset.officialName)}</span></figcaption>
      </figure>`;
    });
  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>箱女 · 标记与棋子母版</title>
  <style>
    * { box-sizing: border-box; }
    html, body { height: 100%; margin: 0; background: #0b0908; }
    body {
      height: 100vh;
      overflow: hidden;
      padding: 46px 52px;
      color: #e8ddc8;
      font-family: "Microsoft YaHei", "Noto Sans CJK SC", sans-serif;
      background:
        radial-gradient(circle at 50% 18%, rgba(142,32,39,.16), transparent 35rem),
        linear-gradient(135deg, #1c1713, #090807 62%, #160c0d);
    }
    header { display: flex; justify-content: space-between; align-items: flex-end; margin-bottom: 28px; }
    h1 { margin: 0; font: 700 38px/1 Georgia, "Palatino Linotype", serif; letter-spacing: 3px; }
    .kicker { margin: 10px 0 0; color: #bfa66f; font: 11px/1.4 "Arial Narrow", sans-serif; letter-spacing: 3px; }
    .status { color: #c4a76b; border: 1px solid #9a7747; padding: 10px 14px; font: 700 10px/1.6 "Arial Narrow", sans-serif; letter-spacing: 2px; text-align: right; }
    .door-row { display: grid; grid-template-columns: 1fr 1fr; gap: 34px; align-items: center; }
    .pawn-row { display: grid; grid-template-columns: repeat(4, 1fr); gap: 28px; margin-top: 26px; padding-top: 26px; border-top: 1px solid rgba(154,119,71,.42); }
    .marker { margin: 0; min-width: 0; }
    .art { display: flex; align-items: center; justify-content: center; min-height: 260px; }
    .door .art { min-height: 220px; }
    .pawn .art { min-height: 330px; }
    .art img { display: block; max-width: 100%; max-height: 100%; }
    .door .art img { width: 100%; }
    .pawn .art img { height: 320px; }
    .status .art img { height: 260px; }
    figcaption { display: flex; justify-content: space-between; gap: 8px; padding: 7px 4px 0; border-top: 1px solid rgba(154,119,71,.28); }
    figcaption b { color: #d2b375; font: 700 9px/1.3 "Arial Narrow", sans-serif; letter-spacing: 1.4px; text-transform: uppercase; }
    figcaption span { color: #8e8375; font-size: 9px; }
    footer { margin-top: 30px; color: #6f6256; font: 9px/1.5 "Arial Narrow", sans-serif; letter-spacing: 1.3px; display: flex; justify-content: space-between; }
  </style>
</head>
<body>
  <header>
    <div><h1>标记与棋子 · Evidence Table</h1><p class="kicker">WIZKIDS ENGLISH 4TH EDITION · PROJECT INTERNAL PROVISIONAL</p></div>
    <div class="status">DOOR BARRIER<br>4 INTERNAL PAWNS<br>2 UI STATUS MARKERS</div>
  </header>
  <main>
    <section class="door-row">${cards[0]}${cards[5]}</section>
    <section class="pawn-row">${cards.slice(1, 5).join("")}</section>
    <section class="door-row" style="margin-top:26px;padding-top:26px;border-top:1px solid rgba(154,119,71,.42)">${cards[6]}</section>
  </main>
  <footer><span>INTERNAL IDS APPEAR ONLY IN THIS PREVIEW</span><span>FORMAL ASSETS: NO ID · NO PENDING MARK</span></footer>
</body>
</html>`;
}

function findBrowser() {
  const candidates = [
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  ];
  const browser = candidates.find((candidate) => existsSync(candidate));
  if (!browser) throw new Error("No Chromium browser available for PNG rendering");
  return browser;
}

function screenshot(edge, profileDir, inputPath, outputPath, width, height, transparent = false) {
  mkdirSync(path.dirname(outputPath), { recursive: true });
  const args = [
    "--headless=new",
    "--disable-gpu",
    "--no-sandbox",
    "--hide-scrollbars",
    "--force-device-scale-factor=1",
    `--user-data-dir=${profileDir}`,
    `--window-size=${width},${height}`,
    `--screenshot=${outputPath}`,
    `file:///${inputPath.replaceAll("\\", "/")}`,
  ];
  if (transparent) args.splice(6, 0, "--default-background-color=00000000");
  execFileSync(edge, args, { stdio: "ignore", windowsHide: true });
  for (let index = 0; index < 40; index += 1) {
    if (existsSync(outputPath) && readFileSync(outputPath).length > 1000) return;
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 100);
  }
  throw new Error(`PNG render did not finish: ${outputPath}`);
}

function validatePngOutputs(assets) {
  for (const asset of assets) {
    const file = path.join(PROJECT_ROOT, asset.pngPath);
    if (!existsSync(file)) throw new Error(`Missing rendered PNG: ${asset.pngPath}`);
    const buffer = readFileSync(file);
    const width = buffer.readUInt32BE(16);
    const height = buffer.readUInt32BE(20);
    const colorType = buffer[25];
    if (width !== asset.width * EXPORT_SCALE || height !== asset.height * EXPORT_SCALE) {
      throw new Error(`${asset.id} PNG mismatch: ${width}x${height}`);
    }
    if (colorType !== 6) throw new Error(`${asset.id} PNG is not RGBA`);
  }
}

function main() {
  mkdirSync(path.join(MARKER_ROOT, "svg"), { recursive: true });
  mkdirSync(path.join(MARKER_ROOT, "exports"), { recursive: true });
  mkdirSync(path.join(MARKER_ROOT, "source"), { recursive: true });

  const svgs = ASSETS.map((asset) => [asset, `${assetSvg(asset)}\n`]);
  validate(ASSETS, svgs);
  for (const [asset, svg] of svgs) writeText(asset.svgPath.replace("assets/markers/", ""), svg);
  writeText("marker-assets.json", `${JSON.stringify(markerManifest(ASSETS), null, 2)}\n`);
  writeText("source/marker-gallery.html", previewHtml(ASSETS));

  if (process.argv.includes("--svg-only")) {
    console.log(JSON.stringify({ markers: ASSETS.length, ids: ASSETS.map((asset) => asset.id) }, null, 2));
    return;
  }

  const edge = findBrowser();
  const profileDir = path.join(os.tmpdir(), `hako-marker-render-${process.pid}`);
  mkdirSync(profileDir, { recursive: true });
  const renderPreview = () =>
    screenshot(
      edge,
      profileDir,
      path.join(MARKER_ROOT, "source/marker-gallery.html"),
      path.join(MARKER_ROOT, "marker-preview.png"),
      1800,
      1200,
    );
  if (process.argv.includes("--preview-only")) {
    renderPreview();
    return;
  }
  for (const asset of ASSETS) {
    screenshot(
      edge,
      profileDir,
      path.join(PROJECT_ROOT, asset.svgPath),
      path.join(PROJECT_ROOT, asset.pngPath),
      asset.width * EXPORT_SCALE,
      asset.height * EXPORT_SCALE,
      true,
    );
    console.log(`rendered ${asset.id}`);
  }
  renderPreview();
  validatePngOutputs(ASSETS);
  console.log(JSON.stringify({ markers: ASSETS.length, ids: ASSETS.map((asset) => asset.id) }, null, 2));
}

main();
