import { createHash } from "node:crypto";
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
const UI_ROOT = path.resolve(SCRIPT_DIR, "..");
const PROJECT_ROOT = path.resolve(UI_ROOT, "../..");
const EXPORT_SCALE = 2;

const C = {
  ink: "#171514",
  charcoal: "#2A2421",
  paper: "#D7C9B0",
  paperLight: "#E8DDC8",
  brass: "#9A7747",
  brassLight: "#C9A969",
  blood: "#8E2027",
  bloodDark: "#5A171B",
  sage: "#61746A",
  sageLight: "#94A99A",
  offWhite: "#ECE4D6",
};

function rel(...parts) {
  return path.join(...parts).replaceAll("\\", "/");
}

function projectFile(relativePath) {
  return path.join(PROJECT_ROOT, ...relativePath.split("/"));
}

function uiFile(relativePath) {
  return path.join(UI_ROOT, ...relativePath.split("/"));
}

function write(relativePath, content) {
  const target = uiFile(relativePath);
  mkdirSync(path.dirname(target), { recursive: true });
  writeFileSync(target, content, "utf8");
}

function esc(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function svg({ title, width, height, content }) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width * EXPORT_SCALE}" height="${height * EXPORT_SCALE}" viewBox="0 0 ${width} ${height}" preserveAspectRatio="xMidYMid meet" role="img" aria-labelledby="asset-title">
  <title id="asset-title">${esc(title)}</title>
  <defs>
    <linearGradient id="paperWash" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${C.paperLight}"/>
      <stop offset="1" stop-color="${C.paper}"/>
    </linearGradient>
    <linearGradient id="brassWash" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${C.brassLight}"/>
      <stop offset="1" stop-color="${C.brass}"/>
    </linearGradient>
    <filter id="softShadow" x="-20%" y="-20%" width="140%" height="145%">
      <feDropShadow dx="0" dy="4" stdDeviation="4" flood-color="#000000" flood-opacity=".42"/>
    </filter>
  </defs>
  ${content}
</svg>
`;
}

function iconPlate(content, { accent = C.brass, size = 128, title }) {
  return svg({
    title,
    width: size,
    height: size,
    content: `<g filter="url(#softShadow)">
      <circle cx="${size / 2}" cy="${size / 2}" r="${size / 2 - 5}" fill="${C.charcoal}" fill-opacity=".93" stroke="${accent}" stroke-width="3"/>
      <circle cx="${size / 2}" cy="${size / 2}" r="${size / 2 - 13}" fill="none" stroke="${C.paper}" stroke-opacity=".22" stroke-width="1.4"/>
      <path d="M${size / 2} 10V18M${size / 2} ${size - 18}V${size - 10}M10 ${size / 2}H18M${size - 18} ${size / 2}H${size - 10}" stroke="${C.brassLight}" stroke-width="1.5" opacity=".55"/>
      ${content}
    </g>`,
  });
}

function statusPlate(content, { accent = C.brass, size = 128, title }) {
  return svg({
    title,
    width: size,
    height: size,
    content: `<g filter="url(#softShadow)">
      <path d="M20 ${size / 2}L${size / 2} 20L${size - 20} ${size / 2}L${size / 2} ${size - 20}Z" fill="${C.charcoal}" fill-opacity=".92" stroke="${accent}" stroke-width="3"/>
      <path d="M28 ${size / 2}L${size / 2} 28L${size - 28} ${size / 2}L${size / 2} ${size - 28}Z" fill="none" stroke="${C.paper}" stroke-opacity=".2" stroke-width="1.2"/>
      ${content}
    </g>`,
  });
}

const assets = [];

function addAsset({
  id,
  title,
  category,
  purpose,
  directory,
  width,
  height,
  cssWidth,
  cssHeight = cssWidth,
  content,
  notes = "",
}) {
  const group = directory;
  const safeId = id;
  const svgPath = rel("assets/ui/svg", group, `${safeId}.svg`);
  const pngPath = rel("assets/ui/exports", group, `${safeId}@2x.png`);
  assets.push({
    id,
    title,
    category,
    purpose,
    svgPath,
    pngPath,
    transparent: true,
    recommendedCssSize: { width: cssWidth, height: cssHeight },
    designSize: { width, height },
    exportSize: { width: width * EXPORT_SCALE, height: height * EXPORT_SCALE },
    exportScale: EXPORT_SCALE,
    verification: "pending-render-validation",
    notes,
    _content: content,
  });
}

addAsset({
  id: "badge-private-house-rule",
  title: "私人房规徽标",
  category: "badge",
  purpose: "标记 V04-V06 与私人房规界面，绝不表示官方卡牌确认。",
  directory: "badges",
  width: 460,
  height: 96,
  cssWidth: 230,
  cssHeight: 48,
  content: svg({
    title: "私人房规徽标",
    width: 460,
    height: 96,
    content: `<g filter="url(#softShadow)">
      <path d="M5 13L27 5H433L455 13V83L433 91H27L5 83Z" fill="${C.charcoal}" stroke="${C.brass}" stroke-width="3"/>
      <path d="M44 20H416" stroke="${C.blood}" stroke-width="3" opacity=".7"/>
      <circle cx="45" cy="48" r="19" fill="none" stroke="${C.brassLight}" stroke-width="2"/>
      <path d="M35 48H55M45 38V58M38 41L52 55M52 41L38 55" stroke="${C.blood}" stroke-width="1.5" opacity=".8"/>
      <text x="82" y="51" fill="${C.paperLight}" font-family="Microsoft YaHei, sans-serif" font-size="29" font-weight="700" letter-spacing="2">私人房规</text>
      <text x="82" y="73" fill="${C.brassLight}" font-family="Georgia, serif" font-size="13" font-weight="700" letter-spacing="3">PRIVATE HOUSE RULE · v0.1</text>
      <text x="390" y="54" fill="${C.blood}" font-family="Arial Narrow, sans-serif" font-size="25" font-weight="700" text-anchor="end">非官方</text>
    </g>`,
  }),
});

const stepDefs = [
  {
    id: "step-safe",
    title: "Safe",
    purpose: "表示 Safe 打开与三位 Combination 决策步骤。",
    content: `<path d="M31 27H97L104 34V93L97 100H31L24 93V34Z" fill="url(#paperWash)" stroke="${C.brassLight}" stroke-width="4"/>
      <rect x="34" y="38" width="60" height="50" rx="5" fill="${C.charcoal}" stroke="${C.brass}" stroke-width="2"/>
      <circle cx="64" cy="63" r="15" fill="none" stroke="${C.paperLight}" stroke-width="4"/>
      <circle cx="64" cy="63" r="4" fill="${C.blood}"/>
      <path d="M46 49V77M82 49V77" stroke="${C.sageLight}" stroke-width="3" opacity=".65"/>
      <path d="M43 94H85" stroke="${C.blood}" stroke-width="5"/>`,
  },
  {
    id: "step-diary-reward",
    title: "V13 Diary reward",
    purpose: "表示 V13 揭示 Diary 后取得未使用 Visitor Item 的奖励步骤。",
    content: `<path d="M25 32C42 27 55 30 64 39C73 30 86 27 103 32V96C85 91 73 94 64 103C55 94 43 91 25 96Z" fill="url(#paperWash)" stroke="${C.brassLight}" stroke-width="4"/>
      <path d="M64 39V102" stroke="${C.bloodDark}" stroke-width="3"/>
      <path d="M36 48H55M36 60H55M36 72H55M73 48H92M73 60H92M73 72H92" stroke="${C.brassDark ?? C.bloodDark}" stroke-width="2" opacity=".6"/>
      <path d="M88 24L96 34L106 18" fill="none" stroke="${C.sageLight}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`,
  },
  {
    id: "step-portable",
    title: "Portable",
    purpose: "表示可携带 Story tile 的整组拿走或留下步骤。",
    content: `<g transform="rotate(-7 64 64)">
      <path d="M31 27H85L103 45V99L94 108H39L21 90V45Z" fill="url(#paperWash)" stroke="${C.brassLight}" stroke-width="4"/>
      <path d="M47 27V58C47 70 81 70 81 58V27" fill="none" stroke="${C.blood}" stroke-width="7"/>
      <path d="M40 82H84M49 92H75" stroke="${C.charcoal}" stroke-width="3" opacity=".7"/>
    </g>`,
  },
  {
    id: "step-replacement",
    title: "Replacement",
    purpose: "表示被移除的 Shadow 板块逐张补位。",
    content: `<path d="M38 25H81L99 43V94L90 103H47L29 85V42Z" fill="none" stroke="${C.paper}" stroke-width="4" stroke-dasharray="7 6"/>
      <path d="M50 35H72L89 52V82H58L42 68V43Z" fill="${C.charcoal}" stroke="${C.brass}" stroke-width="3"/>
      <path d="M31 77C18 88 19 101 34 110M92 35C105 24 111 33 111 43" fill="none" stroke="${C.sageLight}" stroke-width="5" stroke-linecap="round"/>
      <path d="M27 80L31 70L38 77M96 34L107 36L103 45" fill="none" stroke="${C.sageLight}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`,
  },
  {
    id: "step-complete",
    title: "Complete",
    purpose: "表示 Safe、奖励、Portable 与补位链已完成。",
    content: `<circle cx="64" cy="64" r="39" fill="none" stroke="${C.brassLight}" stroke-width="4"/>
      <circle cx="64" cy="64" r="30" fill="${C.bloodDark}" stroke="${C.paper}" stroke-width="1.5"/>
      <path d="M43 65L57 78L87 47" fill="none" stroke="${C.paperLight}" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M64 16V27M64 101V112M16 64H27M101 64H112" stroke="${C.sageLight}" stroke-width="3" opacity=".65"/>`,
  },
];

for (const def of stepDefs) {
  addAsset({
    id: def.id,
    title: def.title,
    category: "step",
    purpose: def.purpose,
    directory: "steps",
    width: 128,
    height: 128,
    cssWidth: 56,
    content: iconPlate(def.content, { title: def.title, size: 128 }),
  });
}

addAsset({
  id: "choice-empty-tile",
  title: "Empty tile",
  category: "choice",
  purpose: "补位时选择使用真实 Empty 板块。",
  directory: "choices",
  width: 128,
  height: 128,
  cssWidth: 64,
  content: iconPlate(
    `<path d="M38 31H97L112 46V108L101 119H47L32 104V46Z" fill="none" stroke="${C.paper}" stroke-width="4" stroke-dasharray="8 6"/>
     <path d="M47 54H98V101H47Z" fill="${C.charcoal}" stroke="${C.brass}" stroke-width="2"/>
     <path d="M58 63L86 92M86 63L58 92" stroke="${C.paperLight}" stroke-width="7" stroke-linecap="round"/>
     <text x="72" y="134" text-anchor="middle" fill="${C.sageLight}" font-family="Arial Narrow, sans-serif" font-size="10" font-weight="700" letter-spacing="2">EMPTY</text>`,
    { title: "Empty tile", size: 128 },
  ),
});

addAsset({
  id: "choice-own-story-tile",
  title: "Own Story tile",
  category: "choice",
  purpose: "补位时选择自己持有且当前可放弃的 Story tile。",
  directory: "choices",
  width: 128,
  height: 128,
  cssWidth: 56,
  content: iconPlate(
    `<g transform="rotate(-6 64 64)">
      <path d="M34 25H88L104 41V101L92 113H43L28 98V40Z" fill="url(#paperWash)" stroke="${C.brassLight}" stroke-width="4"/>
      <circle cx="66" cy="70" r="18" fill="none" stroke="${C.blood}" stroke-width="4"/>
      <circle cx="66" cy="70" r="7" fill="${C.bloodDark}"/>
      <path d="M40 42H79M40 53H58" stroke="${C.charcoal}" stroke-width="3" opacity=".62"/>
      <path d="M92 23L104 34L93 45" fill="none" stroke="${C.sageLight}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
    </g>`,
    { title: "Own Story tile", size: 128 },
  ),
});

addAsset({
  id: "choice-skip-replacement",
  title: "No replacement",
  category: "choice",
  purpose: "明确选择不补位，保留空 Shadow。",
  directory: "choices",
  width: 128,
  height: 128,
  cssWidth: 56,
  content: iconPlate(
    `<path d="M33 30H95L105 40V100L95 110H33L23 100V40Z" fill="${C.charcoal}" stroke="${C.paper}" stroke-width="3" stroke-dasharray="7 6"/>
     <path d="M31 106L97 28" stroke="${C.blood}" stroke-width="7" stroke-linecap="round"/>
     <path d="M43 45H84M43 95H84" stroke="${C.brass}" stroke-width="2" opacity=".55"/>`,
    { title: "No replacement", size: 128 },
  ),
});

addAsset({
  id: "banner-hako-onna-revealed",
  title: "Hako Onna revealed",
  category: "banner",
  purpose: "公开敌人揭示横幅；用箱中睁眼表达揭示，不复刻官方角色。",
  directory: "banners",
  width: 960,
  height: 180,
  cssWidth: 480,
  cssHeight: 90,
  content: svg({
    title: "Hako Onna revealed",
    width: 960,
    height: 180,
    content: `<g filter="url(#softShadow)">
      <path d="M19 29L78 10H882L941 29V151L882 170H78L19 151Z" fill="${C.charcoal}" fill-opacity=".96" stroke="${C.brass}" stroke-width="3"/>
      <path d="M41 48H919" stroke="${C.blood}" stroke-width="3" opacity=".76"/>
      <path d="M41 137H919" stroke="${C.bloodDark}" stroke-width="2" opacity=".7"/>
      <path d="M372 58H588L616 88V126H344V88Z" fill="${C.ink}" stroke="${C.paper}" stroke-width="3"/>
      <path d="M344 92L310 72M616 92L650 72" stroke="${C.brass}" stroke-width="3"/>
      <path d="M379 99C407 58 470 48 510 68C544 84 569 73 581 99C557 132 499 141 460 122C429 106 404 112 379 99Z" fill="${C.paperLight}" stroke="${C.bloodDark}" stroke-width="3"/>
      <ellipse cx="480" cy="99" rx="24" ry="20" fill="${C.bloodDark}"/>
      <ellipse cx="480" cy="99" rx="9" ry="16" fill="${C.ink}"/>
      <circle cx="486" cy="93" r="3" fill="${C.paperLight}" opacity=".85"/>
      <text x="258" y="88" text-anchor="end" fill="${C.paperLight}" font-family="Georgia, serif" font-size="31" font-weight="700" letter-spacing="1">HAKO ONNA</text>
      <text x="258" y="119" text-anchor="end" fill="${C.blood}" font-family="Arial Narrow, sans-serif" font-size="18" font-weight="700" letter-spacing="5">REVEALED</text>
      <text x="691" y="88" fill="${C.paperLight}" font-family="Microsoft YaHei, sans-serif" font-size="23" font-weight="700">箱中睁眼</text>
      <text x="691" y="119" fill="${C.brassLight}" font-family="Arial Narrow, sans-serif" font-size="14" font-weight="700" letter-spacing="3">PUBLIC ENEMY REVEAL</text>
      <path d="M302 90H340M620 90H658" stroke="${C.blood}" stroke-width="4" opacity=".7"/>
    </g>`,
  }),
});

addAsset({
  id: "panel-discarded-items-public",
  title: "Discarded items public reveal",
  category: "panel",
  purpose: "死亡或永久移出时公开物品的档案封套面板。",
  directory: "panels",
  width: 560,
  height: 340,
  cssWidth: 280,
  cssHeight: 170,
  content: svg({
    title: "Discarded items public reveal",
    width: 560,
    height: 340,
    content: `<g filter="url(#softShadow)">
      <path d="M24 33H536V307H24Z" fill="${C.charcoal}" stroke="${C.brass}" stroke-width="3"/>
      <path d="M50 24H510L535 49V317H25V49Z" fill="url(#paperWash)" stroke="${C.brassLight}" stroke-width="3"/>
      <path d="M50 24H506L530 48H74L50 72Z" fill="${C.paper}" stroke="${C.brass}" stroke-width="2"/>
      <path d="M72 49H496M72 83H488M72 286H488" stroke="${C.brass}" stroke-width="1.5" opacity=".6"/>
      <text x="88" y="114" fill="${C.charcoal}" font-family="Arial Narrow, sans-serif" font-size="18" font-weight="700" letter-spacing="4">PUBLIC ARCHIVE</text>
      <text x="88" y="145" fill="${C.bloodDark}" font-family="Microsoft YaHei, sans-serif" font-size="22" font-weight="700">公开移出物品</text>
      <path d="M96 179H238V266H96Z" fill="${C.paperLight}" stroke="${C.brass}" stroke-width="2"/>
      <circle cx="167" cy="217" r="28" fill="none" stroke="${C.brass}" stroke-width="8"/>
      <path d="M151 237L184 259" stroke="${C.brass}" stroke-width="9" stroke-linecap="round"/>
      <path d="M282 180H403L423 200V266H262V200Z" fill="${C.paperLight}" stroke="${C.brass}" stroke-width="2"/>
      <path d="M284 209H400M284 225H382M284 241H394" stroke="${C.bloodDark}" stroke-width="2" opacity=".55"/>
      <path d="M442 187L480 225L451 266H414L387 234L414 196Z" fill="${C.charcoal}" stroke="${C.brass}" stroke-width="2"/>
      <path d="M421 233C438 216 458 220 468 235C455 252 435 254 421 242Z" fill="none" stroke="${C.paper}" stroke-width="3"/>
      <circle cx="443" cy="135" r="28" fill="${C.bloodDark}" stroke="${C.blood}" stroke-width="3"/>
      <path d="M428 135H458M443 120V150" stroke="${C.paperLight}" stroke-width="2"/>
      <path d="M71 311H489" stroke="${C.bloodDark}" stroke-width="4"/>
    </g>`,
  }),
});

function p10Asset(id, title, purpose, mode) {
  const active = mode === "active";
  const complete = mode === "complete";
  const reached = mode === "reached";
  const accent = active || reached ? C.sageLight : complete ? C.brassLight : C.brass;
  const phone = `<g transform="rotate(${complete ? 4 : -4} 96 96)">
    <path d="M73 42H119L128 51V142L119 151H73L64 142V51Z" fill="${C.ink}" stroke="${accent}" stroke-width="4"/>
    <rect x="75" y="53" width="42" height="72" rx="5" fill="${C.charcoal}" stroke="${C.paper}" stroke-opacity=".35" stroke-width="2"/>
    <circle cx="96" cy="138" r="5" fill="${accent}"/>
    <path d="M70 36H122" stroke="${C.blood}" stroke-width="5"/>
  </g>`;
  const marks = active
    ? `<path d="M43 73C30 82 30 108 43 119M54 60C34 77 34 115 54 132M36 96H52" fill="none" stroke="${C.sageLight}" stroke-width="4" stroke-linecap="round" opacity=".8"/>
       <path d="M129 96H166L151 82M166 96L151 110" fill="none" stroke="${C.brassLight}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>`
    : complete
      ? `<path d="M42 96H59M133 96L149 82M133 96L149 110" stroke="${C.brass}" stroke-width="4" opacity=".6"/>
         <path d="M57 70L135 122M135 70L57 122" stroke="${C.blood}" stroke-width="5" opacity=".8"/>`
      : reached
        ? `<path d="M38 69L57 88L37 108" fill="none" stroke="${C.sageLight}" stroke-width="4" stroke-linecap="round"/>
           <path d="M155 69L136 88L156 108" fill="none" stroke="${C.sageLight}" stroke-width="4" stroke-linecap="round"/>
           <path d="M136 96H165V58L151 42H171V96Z" fill="${C.charcoal}" stroke="${C.paper}" stroke-width="2"/>`
        : `<path d="M38 96H59M133 96H154" stroke="${C.brass}" stroke-width="4" opacity=".45"/>
           <path d="M61 63L131 129" stroke="${C.blood}" stroke-width="7" stroke-linecap="round"/>`;
  return `<g filter="url(#softShadow)">
    <circle cx="96" cy="96" r="84" fill="${C.charcoal}" fill-opacity=".94" stroke="${accent}" stroke-width="3"/>
    <circle cx="96" cy="96" r="72" fill="none" stroke="${C.paper}" stroke-opacity=".16" stroke-width="1.5"/>
    ${phone}
    ${marks}
  </g>`;
}

for (const [id, title, purpose, mode] of [
  ["status-p10-inactive", "P10 inactive", "P10 尚未使用时的状态图标。", "inactive"],
  ["status-p10-active", "P10 active", "P10 持续强制访客向 Living Room 移动。", "active"],
  ["status-p10-complete", "P10 complete", "已有访客抵达 Living Room，P10 完成。", "complete"],
  ["status-p10-already-reached", "P10 already reached at activation", "激活前已有访客在 Living Room 的待决/拒绝状态。", "reached"],
]) {
  addAsset({
    id,
    title,
    category: "power-status",
    purpose,
    directory: "status",
    width: 192,
    height: 192,
    cssWidth: 80,
    content: svg({ title, width: 192, height: 192, content: p10Asset(id, title, purpose, mode) }),
  });
}

function p08Asset(title, mode) {
  const stolen = mode === "stolen";
  const dead = mode === "dead";
  const returned = mode === "returned";
  const accent = dead ? C.blood : returned ? C.brassLight : C.sageLight;
  const card = `<g transform="rotate(-7 64 96)">
    <path d="M28 57H80L100 77V147L88 159H42L22 139V77Z" fill="${C.paper}" stroke="${C.brassLight}" stroke-width="3"/>
    <path d="M45 80H78M45 92H70" stroke="${C.bloodDark}" stroke-width="3" opacity=".6"/>
    <path d="M37 121C49 108 64 109 73 122C61 136 47 137 37 130Z" fill="none" stroke="${C.blood}" stroke-width="3"/>
  </g>`;
  const doll = `<g transform="translate(131 94)">
    <circle cx="0" cy="-20" r="20" fill="${C.charcoal}" stroke="${accent}" stroke-width="3"/>
    <circle cx="-7" cy="-23" r="3" fill="${C.paperLight}"/><circle cx="7" cy="-23" r="3" fill="${C.paperLight}"/>
    <path d="M-15 2L-30 45M15 2L30 45M-22 -5L-41 16M22 -5L41 16" stroke="${accent}" stroke-width="4" stroke-linecap="round"/>
    <path d="M-8 -13C-2 -6 2 -6 8 -13" fill="none" stroke="${C.blood}" stroke-width="2"/>
  </g>`;
  const effect = stolen
    ? `<path d="M98 70C116 58 127 62 127 78C127 93 113 98 95 96" fill="none" stroke="${C.brass}" stroke-width="4" stroke-dasharray="7 6"/>
       <path d="M100 57L109 68L96 71" fill="none" stroke="${C.brassLight}" stroke-width="3"/>
       <path d="M86 121L106 111" stroke="${C.blood}" stroke-width="4"/>`
    : dead
      ? `<path d="M94 86L114 104L101 124L118 142L98 154" fill="none" stroke="${C.blood}" stroke-width="5" stroke-linecap="round"/>
         <path d="M110 48L136 68M118 145L144 161" stroke="${C.bloodDark}" stroke-width="4" opacity=".7"/>
         <path d="M119 119L141 141M141 119L119 141" stroke="${C.blood}" stroke-width="5"/>`
      : returned
        ? `<path d="M92 89C102 57 129 46 157 62C178 74 176 104 157 118" fill="none" stroke="${C.brassLight}" stroke-width="4" stroke-linecap="round"/>
           <path d="M152 108L160 118L148 124" fill="none" stroke="${C.brassLight}" stroke-width="3"/>
           <path d="M96 151H168M112 143V159M152 143V159" stroke="${C.paper}" stroke-width="4" opacity=".7"/>`
        : `<path d="M96 79C118 58 132 64 125 84C117 106 98 104 95 119C92 135 117 143 150 129" fill="none" stroke="${C.sageLight}" stroke-width="4" stroke-linecap="round"/>
           <circle cx="94" cy="79" r="7" fill="${C.sageLight}"/><path d="M144 124L154 131L144 138" fill="none" stroke="${C.sageLight}" stroke-width="3"/>`;
  return `<g filter="url(#softShadow)">
    <circle cx="96" cy="96" r="84" fill="${C.charcoal}" fill-opacity=".94" stroke="${accent}" stroke-width="3"/>
    <circle cx="96" cy="96" r="72" fill="none" stroke="${C.paper}" stroke-opacity=".16" stroke-width="1.5"/>
    ${card}${doll}${effect}
  </g>`;
}

for (const [id, title, purpose, mode] of [
  ["status-p08-bound", "P08 bound", "Mary 持有者被 P08 绑定并要求每回合两次避噪。", "bound"],
  ["status-p08-mary-stolen", "P08 Mary stolen", "P07 抢走 Mary 后的 pending 状态。", "stolen"],
  ["status-p08-recipient-dead", "P08 recipient dead", "P08 接收者死亡，卡牌位置待决。", "dead"],
  ["status-p08-returned-to-hako-hand", "P08 returned to Hako hand", "没有存活 Mary 持有者时，P08 返回箱女手牌。", "returned"],
]) {
  addAsset({
    id,
    title,
    category: "power-status",
    purpose,
    directory: "status",
    width: 192,
    height: 192,
    cssWidth: 80,
    content: svg({ title, width: 192, height: 192, content: p08Asset(title, mode) }),
  });
}

const genericDefs = [
  ["status-current-actor", "Current actor", "当前行动者。", `<circle cx="64" cy="64" r="25" fill="none" stroke="${C.brassLight}" stroke-width="3"/><path d="M64 30L72 55L98 64L72 73L64 98L56 73L30 64L56 55Z" fill="${C.blood}"/><circle cx="64" cy="64" r="6" fill="${C.paperLight}"/>`, C.brassLight],
  ["status-waiting-for-player", "Waiting for player", "等待另一名玩家操作。", `<circle cx="64" cy="64" r="32" fill="none" stroke="${C.brass}" stroke-width="3" stroke-dasharray="5 7"/><circle cx="43" cy="67" r="6" fill="${C.paper}"/><circle cx="64" cy="67" r="6" fill="${C.brassLight}"/><circle cx="85" cy="67" r="6" fill="${C.paper}"/>`, C.brass],
  ["status-disconnected-waiting", "Disconnected waiting", "玩家掉线，流程等待重连。", `<circle cx="64" cy="64" r="32" fill="none" stroke="${C.blood}" stroke-width="3"/><path d="M41 45L55 57M41 83L55 71M87 45L73 57M87 83L73 71" stroke="${C.paper}" stroke-width="5" stroke-linecap="round"/><path d="M49 52L79 52M49 76L79 76" stroke="${C.bloodDark}" stroke-width="4"/>`, C.blood],
  ["status-legal-target", "Legal target", "当前可选择的目标。", `<path d="M64 31L97 64L64 97L31 64Z" fill="none" stroke="${C.sageLight}" stroke-width="4"/><path d="M64 43L85 64L64 85L43 64Z" fill="${C.sage}" fill-opacity=".35" stroke="${C.paperLight}" stroke-width="2"/><circle cx="64" cy="64" r="5" fill="${C.brassLight}"/><path d="M64 19V31M64 97V109M19 64H31M97 64H109" stroke="${C.sageLight}" stroke-width="3"/>`, C.sageLight],
  ["status-unavailable", "Unavailable", "目标或操作当前不可用。", `<circle cx="64" cy="64" r="33" fill="none" stroke="${C.blood}" stroke-width="4"/><path d="M42 42L86 86" stroke="${C.blood}" stroke-width="9" stroke-linecap="round"/><path d="M47 64H81" stroke="${C.paper}" stroke-width="2" opacity=".28"/>`, C.blood],
  ["status-confirmed", "Confirmed", "已确认或结算完成。", `<circle cx="64" cy="64" r="34" fill="${C.bloodDark}" stroke="${C.brassLight}" stroke-width="4"/><path d="M43 65L57 79L87 47" fill="none" stroke="${C.paperLight}" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>`, C.brassLight],
  ["status-private-result", "Private result", "仅当前查看者可见的结果。", `<path d="M28 48H100V96L64 112L28 96Z" fill="${C.charcoal}" stroke="${C.paper}" stroke-width="3"/><path d="M28 48L64 77L100 48" fill="none" stroke="${C.brass}" stroke-width="3"/><circle cx="64" cy="90" r="10" fill="${C.bloodDark}" stroke="${C.brassLight}" stroke-width="2"/><path d="M64 88V95" stroke="${C.paperLight}" stroke-width="2"/>`, C.paper],
  ["status-public-result", "Public result", "已公开揭示的结果。", `<path d="M29 48H72L98 74V107H29Z" fill="url(#paperWash)" stroke="${C.brassLight}" stroke-width="3"/><path d="M39 63H72M39 76H84M39 89H68" stroke="${C.charcoal}" stroke-width="3" opacity=".6"/><path d="M31 35C45 16 82 16 98 35M20 24C40 -2 89 -2 109 24" fill="none" stroke="${C.sageLight}" stroke-width="3" stroke-linecap="round"/>`, C.sageLight],
];

for (const [id, title, purpose, content, accent] of genericDefs) {
  addAsset({
    id,
    title,
    category: "status",
    purpose,
    directory: "status",
    width: 128,
    height: 128,
    cssWidth: 56,
    content: statusPlate(content, { title, size: 128, accent }),
  });
}

function writeSvgAssets() {
  for (const asset of assets) {
    write(asset.svgPath.replace("assets/ui/", ""), asset._content);
  }
}

function browserPath() {
  const candidates = [
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  ];
  const found = candidates.find((candidate) => existsSync(candidate));
  if (!found) throw new Error("No Chromium browser found.");
  return found;
}

function renderSvg(asset, browser, profileDir) {
  const source = projectFile(asset.svgPath);
  const target = projectFile(asset.pngPath);
  mkdirSync(path.dirname(target), { recursive: true });
  execFileSync(
    browser,
    [
      "--headless=new",
      "--disable-gpu",
      "--no-sandbox",
      "--hide-scrollbars",
      "--default-background-color=00000000",
      "--force-device-scale-factor=1",
      `--user-data-dir=${profileDir}`,
      `--window-size=${asset.exportSize.width},${asset.exportSize.height}`,
      `--screenshot=${target}`,
      `file:///${source.replaceAll("\\", "/")}`,
    ],
    { windowsHide: true, stdio: "ignore" },
  );
}

function renderHtml(relativeHtml, relativePng, width, height, browser, profileDir) {
  const source = uiFile(relativeHtml);
  const target = projectFile(relativePng);
  mkdirSync(path.dirname(target), { recursive: true });
  execFileSync(
    browser,
    [
      "--headless=new",
      "--disable-gpu",
      "--no-sandbox",
      "--hide-scrollbars",
      "--force-device-scale-factor=1",
      `--user-data-dir=${profileDir}`,
      `--window-size=${width},${height}`,
      `--screenshot=${target}`,
      `file:///${source.replaceAll("\\", "/")}`,
    ],
    { windowsHide: true, stdio: "ignore" },
  );
}

function cardTile(pathValue, title, subtitle = "") {
  const browserPath = "../" + pathValue.replace("assets/ui/", "");
  return `<article class="asset-card"><div class="asset-art"><img src="${browserPath}" alt=""></div><strong>${esc(title)}</strong><small>${esc(subtitle)}</small></article>`;
}

function previewGroups() {
  const groupNames = [
    ["badges", "私人房规徽标"],
    ["steps", "待决链步骤"],
    ["choices", "补位选择"],
    ["banners", "公开敌人揭示"],
    ["panels", "死亡物品公开"],
    ["status", "Power 与通用状态"],
  ];
  return groupNames.map(([group, label]) => {
    const items = assets.filter((asset) => asset.pngPath.includes(`/exports/${group}/`));
    return `<section class="band band-${group}"><header><span>${esc(label)}</span><b>${String(items.length).padStart(2, "0")} ASSETS</b></header><div class="row">${items.map((asset) => cardTile(asset.pngPath, asset.title, asset.purpose)).join("")}</div></section>`;
  }).join("");
}

function buildPreviews() {
  const previewStyles = `<style>
*{box-sizing:border-box}html,body{margin:0;background:#11100f;color:#E8DDC8;font-family:"Microsoft YaHei",sans-serif}
body{padding:38px 42px;background:radial-gradient(circle at 45% -10%,rgba(142,32,39,.22),transparent 34rem),linear-gradient(140deg,#191513,#080706)}
.mast{display:flex;justify-content:space-between;align-items:end;gap:30px;border-bottom:1px solid rgba(215,201,176,.28);padding-bottom:18px;margin-bottom:22px}.kicker{margin:0 0 8px;color:#C9A969;font:700 11px/1.4 "Arial Narrow";letter-spacing:4px}.mast h1{margin:0;font:700 37px/1 Georgia,serif}.mast p{margin:9px 0 0;color:#9B9183;font-size:13px}.meta{border:1px solid #8E2027;padding:10px 14px;color:#E7BCB3;font:700 10px/1.55 "Arial Narrow";letter-spacing:2px;text-align:right}
.band{border:1px solid rgba(154,119,71,.24);padding:16px;margin:14px 0;background:rgba(26,22,19,.82)}.band-paper{background:#C3B091;color:#171514;border-color:#73593B}.band-low{background:#4C5C52;border-color:#829183}.band header{display:flex;justify-content:space-between;border-bottom:1px solid currentColor;padding-bottom:7px;margin-bottom:12px;opacity:.82}.band header span{font-size:13px;font-weight:700;letter-spacing:.08em}.band header b{font:700 9px/1.3 "Arial Narrow";letter-spacing:2px}.row{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:12px}.band-paper .row,.band-low .row{grid-template-columns:repeat(9,minmax(0,1fr))}.asset-card{display:grid;align-content:start;gap:5px;min-width:0}.asset-art{display:grid;min-height:88px;place-items:center;border:1px solid rgba(215,201,176,.12);background:rgba(0,0,0,.16);padding:8px}.asset-art img{display:block;max-width:100%;max-height:74px;object-fit:contain}.band-banners .asset-art img,.band-panels .asset-art img{max-height:96px}.asset-card strong{overflow-wrap:anywhere;font-size:9px;font-weight:600;line-height:1.35}.asset-card small{display:-webkit-box;overflow:hidden;-webkit-box-orient:vertical;-webkit-line-clamp:2;color:inherit;opacity:.62;font-size:7px;line-height:1.45}
</style>`;
  write("source/ui-preview.html", `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">${previewStyles}</head><body style="width:1800px;height:2800px;overflow:hidden"><header class="mast"><div><p class="kicker">DARK MAP · AGED PAPER · LOW-CONTRAST BACKGROUND TEST</p><h1>新交互 UI 视觉资产</h1><p>全部 SVG 透明底、2× PNG；不含官方角色复刻、外部字体或外部图片依赖。</p></div><div class="meta">27 ORIGINAL SVG ASSETS<br>TRANSPARENT · 390PX SAFE</div></header>${previewGroups()}<section class="band band-paper"><header><span>浅纸背景复检</span><b>PAPER TEST</b></header><div class="row">${assets.map((asset) => cardTile(asset.pngPath, asset.title, "")).join("")}</div></section><section class="band band-low"><header><span>低对比灰绿背景复检</span><b>LOW-CONTRAST TEST</b></header><div class="row">${assets.map((asset) => cardTile(asset.pngPath, asset.title, "")).join("")}</div></section></body></html>`);

  const chain = ["step-safe", "step-diary-reward", "step-portable", "step-replacement"]
    .map((id) => assets.find((asset) => asset.id === id))
    .map((asset) => `<li><img src="../${asset.pngPath.replace("assets/ui/", "")}" alt=""><strong>${esc(asset.title)}</strong><span>STEP</span></li>`)
    .join("");
  write("source/ui-state-composition-preview.html", `<!doctype html><html><head><meta charset="utf-8">${previewStyles}<style>
body{width:1600px;height:1000px;padding:36px 42px;overflow:hidden}.state-grid{display:grid;grid-template-columns:1.05fr .95fr;gap:18px}.panel{border:1px solid rgba(154,119,71,.3);padding:20px;background:rgba(27,23,20,.9)}.panel h2{margin:0 0 12px;font:700 21px/1.2 Georgia,serif}.chain{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin:0;padding:0;list-style:none}.chain li{display:grid;justify-items:center;gap:7px;border:1px solid rgba(215,201,176,.12);padding:12px}.chain img{width:64px;height:64px;object-fit:contain}.chain strong{font-size:11px}.chain span{color:#C9A969;font:700 8px/1.4 "Arial Narrow";letter-spacing:2px}.wide{grid-column:1/-1;display:grid;grid-template-columns:1.1fr .9fr;gap:18px;align-items:center}.wide img{display:block;width:100%;max-height:190px;object-fit:contain}.state-copy h2{margin:0 0 8px;font:700 28px/1.1 Georgia,serif}.state-copy p{margin:0;color:#A99C8A;font-size:13px;line-height:1.65}.two{display:grid;grid-template-columns:1fr 1fr;gap:18px}.two article{display:grid;grid-template-columns:96px 1fr;gap:12px;align-items:center;border:1px solid rgba(215,201,176,.14);padding:14px}.two img{width:96px;height:96px}.two strong{display:block;font:700 16px/1.25 Georgia,serif}.two small{display:block;margin-top:7px;color:#A99C8A;font-size:11px;line-height:1.5}</style></head><body><header class="mast"><div><p class="kicker">STATE COMPOSITION · FOCUSED PREVIEW</p><h1>重点状态组合</h1><p>仅用于视觉接入评估；状态来源与权限仍由服务器快照决定。</p></div><div class="meta">SAFE → V13 → PORTABLE → REPLACEMENT<br>P08 · P10 · REVEAL</div></header><main class="state-grid"><section class="panel"><h2>待决链</h2><ol class="chain">${chain}</ol></section><section class="panel"><h2>Power 状态</h2><div class="two"><article><img src="../${assets.find((asset) => asset.id === "status-p08-mary-stolen").pngPath.replace("assets/ui/", "")}" alt=""><div><strong>P08 · Mary stolen</strong><small>Mary 已被抢走；绑定卡位置仍等待明确裁决。</small></div></article><article><img src="../${assets.find((asset) => asset.id === "status-p10-already-reached").pngPath.replace("assets/ui/", "")}" alt=""><div><strong>P10 · Already reached</strong><small>激活前已有访客在 Living Room，保持 pending 拒绝。</small></div></article></div></section><section class="panel wide"><img src="../${assets.find((asset) => asset.id === "banner-hako-onna-revealed").pngPath.replace("assets/ui/", "")}" alt=""><div class="state-copy"><h2>敌人公开揭示</h2><p>箱中睁眼为原创几何构图；不复制官方 Hako Onna 角色或卡面。横幅在 390px 手机宽度下由外部容器等比缩小。</p></div></section></main></body></html>`);

  const mobileChain = ["step-safe", "step-diary-reward", "step-portable", "step-replacement", "step-complete"]
    .map((id) => assets.find((asset) => asset.id === id))
    .map((asset, index) => `<li><img src="../${asset.pngPath.replace("assets/ui/", "")}" alt=""><div><strong>${esc(asset.title)}</strong><span>${index < 3 ? "已处理" : index === 3 ? "当前步骤" : "完成"}</span></div></li>`)
    .join("");
  write("source/ui-mobile-preview.html", `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>
*{box-sizing:border-box}html,body{margin:0;width:390px;height:844px;overflow:hidden;background:#11100f;color:#E8DDC8;font-family:"Microsoft YaHei",sans-serif}
body{padding:19px 16px;background:radial-gradient(circle at 85% 0,rgba(142,32,39,.25),transparent 18rem),linear-gradient(145deg,#1b1714,#090807)}
.top{display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid rgba(215,201,176,.22);padding-bottom:12px}.top h1{margin:0;font:700 21px/1.1 Georgia,serif}.top span{color:#C9A969;font:700 8px/1.4 "Arial Narrow";letter-spacing:2px}.badge{width:144px;margin:14px 0 12px}.badge img{display:block;width:100%}
.chain{margin:0;padding:0;list-style:none;display:grid;gap:7px}.chain li{display:grid;grid-template-columns:49px 1fr;gap:9px;align-items:center;border:1px solid rgba(215,201,176,.14);padding:7px 9px;background:rgba(10,8,7,.45)}.chain li.current{border-color:#9A7747;background:rgba(101,70,36,.2)}.chain li img{width:44px;height:44px}.chain li div{display:grid;gap:2px}.chain li strong{font-size:11px}.chain li span{color:#A99C8A;font-size:8px}.section{margin-top:13px;border-top:1px solid rgba(215,201,176,.16);padding-top:12px}.section h2{margin:0 0 9px;font:700 14px/1.2 Georgia,serif}.row{display:grid;grid-template-columns:50px 1fr;gap:9px;align-items:center;margin:7px 0;padding:7px;border:1px solid rgba(215,201,176,.12)}.row img{width:46px;height:46px}.row strong{display:block;font-size:10px}.row small{display:block;margin-top:3px;color:#A99C8A;font-size:8px;line-height:1.4}.reveal{width:100%;height:63px;object-fit:contain;padding:4px;border:1px solid rgba(154,119,71,.2)}.foot{position:absolute;bottom:11px;left:16px;right:16px;display:flex;justify-content:space-between;color:#786F64;font:700 7px/1.4 "Arial Narrow";letter-spacing:1.5px}
</style></head><body><header class="top"><h1>调查后待决</h1><span>390 × 844</span></header><div class="badge"><img src="../${assets.find((asset) => asset.id === "badge-private-house-rule").pngPath.replace("assets/ui/", "")}" alt=""></div><ol class="chain">${mobileChain}</ol><section class="section"><h2>持续状态</h2><div class="row"><img src="../${assets.find((asset) => asset.id === "status-p08-mary-stolen").pngPath.replace("assets/ui/", "")}" alt=""><div><strong>My Dear Mary · Mary stolen</strong><small>Doll Mary 被抢走；原接收者绑定卡后续位置仍为 pending。</small></div></div><div class="row"><img src="../${assets.find((asset) => asset.id === "status-p10-already-reached").pngPath.replace("assets/ui/", "")}" alt=""><div><strong>The Phone Rings · Already reached</strong><small>激活前已有访客抵达 Living Room；不消耗卡牌，等待规则裁决。</small></div></div></section><img class="reveal" src="../${assets.find((asset) => asset.id === "banner-hako-onna-revealed").pngPath.replace("assets/ui/", "")}" alt=""><footer class="foot"><span>ORIGINAL SVG SET</span><span>NO OFFICIAL CHARACTER ART</span></footer></body></html>`);
}

function pngHeader(filePath) {
  const buffer = readFileSync(filePath);
  return {
    width: buffer.readUInt32BE(16),
    height: buffer.readUInt32BE(20),
    bitDepth: buffer[24],
    colorType: buffer[25],
  };
}

function sha256(filePath) {
  return createHash("sha256").update(readFileSync(filePath)).digest("hex").toUpperCase();
}

function writeManifest() {
  if (assets.length !== 27 || new Set(assets.map((asset) => asset.id)).size !== assets.length) {
    throw new Error("UI asset IDs must be 27 unique records");
  }
  const records = assets.map(({ _content, ...asset }) => {
    const png = projectFile(asset.pngPath);
    const header = pngHeader(png);
    const checksum = sha256(png);
    if (
      header.width !== asset.exportSize.width ||
      header.height !== asset.exportSize.height ||
      header.colorType !== 6 ||
      header.bitDepth !== 8
    ) {
      throw new Error(`Invalid transparent PNG: ${asset.pngPath} ${header.width}x${header.height}`);
    }
    return {
      ...asset,
      png: { ...header, sha256: checksum },
      verification: {
        status: "verified-structure-and-render",
        transparentPng: true,
        externalImages: false,
        externalFonts: false,
        checks: [
          "SVG exists and contains a matching viewBox",
          "PNG dimensions match 2x design size",
          "PNG is 8-bit RGBA",
          "Asset has no external image references",
        ],
      },
    };
  });
  const manifest = {
    schemaVersion: 1,
    generatedAt: "2026-12-03",
    baseline: "Private visual language for the Hako Onna digital table",
    scope: "Reusable SVG UI artwork only; no client integration is performed by this package.",
    palette: C,
    exportScale: EXPORT_SCALE,
    transparentBackgrounds: true,
    externalAssets: false,
    assetCount: records.length,
    categories: Object.fromEntries(
      [...new Set(records.map((record) => record.category))].map((category) => [
        category,
        records.filter((record) => record.category === category).length,
      ]),
    ),
    previews: [
      "assets/ui/preview/ui-preview.png",
      "assets/ui/preview/ui-mobile-preview.png",
      "assets/ui/preview/ui-state-composition-preview.png",
    ],
    assets: records,
  };
  write("ui-assets.json", `${JSON.stringify(manifest, null, 2)}\n`);
}

function validateSvgs() {
  for (const asset of assets) {
    const source = readFileSync(projectFile(asset.svgPath), "utf8");
    if (!source.includes(`viewBox="0 0 ${asset.designSize.width} ${asset.designSize.height}"`)) {
      throw new Error(`${asset.id}: viewBox mismatch`);
    }
    if (/<image\b|@font-face|(?:href|src)=["']https?:/.test(source)) {
      throw new Error(`${asset.id}: external asset or font dependency`);
    }
    if (/PENDING|INTERNAL|V04|V05|V06|ROOM-|SHADOW-/.test(source)) {
      throw new Error(`${asset.id}: internal project ID leaked into SVG`);
    }
  }
}

function main() {
  writeSvgAssets();
  validateSvgs();
  const browser = browserPath();
  const profileDir = path.join(os.tmpdir(), `hako-ui-render-${process.pid}`);
  mkdirSync(profileDir, { recursive: true });
  if (!process.argv.includes("--preview-only")) {
    for (const asset of assets) {
      renderSvg(asset, browser, profileDir);
      console.log(`rendered ${asset.id}`);
    }
  }
  buildPreviews();
  renderHtml(
    "source/ui-preview.html",
    "assets/ui/preview/ui-preview.png",
    1800,
    2800,
    browser,
    profileDir,
  );
  renderHtml(
    "source/ui-mobile-preview.html",
    "assets/ui/preview/ui-mobile-preview.png",
    390,
    844,
    browser,
    profileDir,
  );
  renderHtml(
    "source/ui-state-composition-preview.html",
    "assets/ui/preview/ui-state-composition-preview.png",
    1600,
    1000,
    browser,
    profileDir,
  );
  for (const [relativePath, width, height] of [
    ["assets/ui/preview/ui-preview.png", 1800, 2800],
    ["assets/ui/preview/ui-mobile-preview.png", 390, 844],
    ["assets/ui/preview/ui-state-composition-preview.png", 1600, 1000],
  ]) {
    const header = pngHeader(projectFile(relativePath));
    if (header.width !== width || header.height !== height) {
      throw new Error(`${relativePath}: expected ${width}x${height}, got ${header.width}x${header.height}`);
    }
  }
  writeManifest();
  console.log(
    JSON.stringify(
      {
        assetCount: assets.length,
        categories: Object.fromEntries(
          [...new Set(assets.map((asset) => asset.category))].map((category) => [
            category,
            assets.filter((asset) => asset.category === category).length,
          ]),
        ),
      },
      null,
      2,
    ),
  );
}

main();
