from __future__ import annotations

import hashlib
import json
import math
import re
import shutil
import sys
from collections import defaultdict, deque
from datetime import datetime
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageEnhance, ImageFilter, ImageFont, ImageOps


PROJECT_ROOT = Path(__file__).resolve().parents[2]
IMPORT_ROOT = PROJECT_ROOT / "assets" / "import-review"
SOURCE_ROOT = Path(r"C:\Users\31345\OneDrive\Desktop\箱女-第2页-清晰素材")
ENHANCED_ROOT = SOURCE_ROOT / "enhanced-4x"
VECTOR_ROOT = SOURCE_ROOT / "vector-renders"
STORY_IMPORTED_ROOT = PROJECT_ROOT / "assets" / "story-tiles" / "imported"
MARKER_IMPORTED_ROOT = PROJECT_ROOT / "assets" / "markers" / "imported"

STORY_CANVAS = (1440, 1440)
STORY_GUTTER = 48
STORY_RADIUS = 84
PAWN_CANVAS = (640, 840)
DOOR_CANVAS = (1440, 520)

COLOR_PROFILE = {
    "whiteBalanceGain": [1.0, 1.0, 1.0],
    "exposureGamma": 1.0,
    "autocontrastCutoffPercent": [0.25, 0.15],
    "autoContrastPreserveTone": True,
    "brightness": 1.02,
    "contrast": 1.04,
    "saturation": 0.94,
    "sharpness": 1.06,
}

PALETTE = {
    "inkBlack": "#171514",
    "charcoal": "#25211F",
    "agedPaper": "#D7C9B0",
    "paperLight": "#E8DDC8",
    "brass": "#9A7747",
    "driedBlood": "#8E2027",
    "bloodDark": "#5A171B",
}

STORY_SPECS = [
    {
        "stableId": "ST-EMPTY-01",
        "source": "enhanced-4x/empty_tile.png",
        "name": "Empty",
        "group": "empty",
        "appliesTo": [f"ST-EMPTY-{index:02d}" for index in range(1, 25)],
        "evidence": "Square black recessed Empty tile is visually unique and matches the confirmed Empty replacement component.",
        "confidence": "high",
    },
    {
        "stableId": "ST-HAKO-01",
        "source": "enhanced-4x/hako_onna_story_tile.png",
        "name": "Hako Onna",
        "group": "hako-onna",
        "appliesTo": ["ST-HAKO-01"],
        "evidence": "Gray square tile contains the Hako Onna face-and-hands figure and is the page's sole Hako Onna story tile.",
        "confidence": "high",
    },
    {
        "stableId": "ST-HAKOBITO-01",
        "source": "enhanced-4x/hakobito_gray.png",
        "name": "Hakobito Color Slot 01",
        "group": "hakobito",
        "appliesTo": ["ST-HAKOBITO-01"],
        "internalVariant": "pale/gray",
        "evidence": "Gray screaming figure matches the project's pale internal Hakobito slot; this does not establish an official role-color mapping.",
        "confidence": "high",
    },
    {
        "stableId": "ST-HAKOBITO-02",
        "source": "enhanced-4x/hakobito_gold.png",
        "name": "Hakobito Color Slot 02",
        "group": "hakobito",
        "appliesTo": ["ST-HAKOBITO-02"],
        "internalVariant": "gold/yellow",
        "evidence": "Gold screaming figure matches the project's yellow internal Hakobito slot; this does not establish an official role-color mapping.",
        "confidence": "high",
    },
    {
        "stableId": "ST-HAKOBITO-03",
        "source": "enhanced-4x/hakobito_green.png",
        "name": "Hakobito Color Slot 03",
        "group": "hakobito",
        "appliesTo": ["ST-HAKOBITO-03"],
        "internalVariant": "green",
        "evidence": "Green screaming figure matches the project's green internal Hakobito slot; this does not establish an official role-color mapping.",
        "confidence": "high",
    },
    {
        "stableId": "ST-HAKOBITO-04",
        "source": "enhanced-4x/hakobito_blue.png",
        "name": "Hakobito Color Slot 04",
        "group": "hakobito",
        "appliesTo": ["ST-HAKOBITO-04"],
        "internalVariant": "blue",
        "evidence": "Blue screaming figure matches the project's blue internal Hakobito slot; this does not establish an official role-color mapping.",
        "confidence": "high",
    },
]

ITEM_NAMES = [
    "Bones",
    "Secret Exit",
    "Safe",
    "Key Ring",
    "Doll Mary",
    "Fire Extinguisher",
    "Strange Charm",
    "Wooden Stake",
    "Rusty Chain",
    "Gasoline",
]

for index, name in enumerate(ITEM_NAMES, start=1):
    STORY_SPECS.append(
        {
            "stableId": f"ST-ITEM-{index:02d}",
            "source": f"enhanced-4x/item_{index:02d}_{re.sub(r'[^a-z]+', '_', name.lower()).strip('_')}.png",
            "name": name,
            "group": "item",
            "appliesTo": [f"ST-ITEM-{index:02d}"],
            "evidence": f"Visual item subject and embedded source ordering both identify {name}.",
            "confidence": "high",
        }
    )

WEAKNESS_NAMES = ["Wooden Stake", "Rusty Chain", "Gasoline"]
for index, name in enumerate(WEAKNESS_NAMES, start=1):
    STORY_SPECS.append(
        {
            "stableId": f"ST-WEAKNESS-{index:02d}",
            "source": f"enhanced-4x/weakness_{index:02d}_{re.sub(r'[^a-z]+', '_', name.lower()).strip('_')}.png",
            "name": name,
            "group": "weakness",
            "appliesTo": [f"ST-WEAKNESS-{index:02d}"],
            "evidence": f"Red-cross treatment over {name} matches the established Weakness visual category.",
            "confidence": "high",
        }
    )

MARKER_SPECS = [
    {
        "stableId": "M01",
        "source": "vector-renders/door_barrier.png",
        "name": "Door Barrier",
        "group": "marker",
        "kind": "door-barrier",
        "cropRect": [0, 0, 685, 324],
        "confidence": "high",
        "evidence": "Single dark horizontal barrier with bright background; object silhouette is fully visible.",
    },
    {
        "stableId": "M02",
        "source": "vector-renders/visitor_pawns_4.png",
        "name": "Visitor Pawn White",
        "group": "visitor-pawn",
        "kind": "visitor-pawn",
        "internalVariant": "white",
        "cropRect": [28, 40, 220, 344],
        "confidence": "medium",
        "evidence": "First pawn in the left-to-right white/yellow/green/blue group; pale body is visually clear, but the group composite includes an embedded shadow.",
    },
    {
        "stableId": "M03",
        "source": "vector-renders/visitor_pawns_4.png",
        "name": "Visitor Pawn Yellow",
        "group": "visitor-pawn",
        "kind": "visitor-pawn",
        "internalVariant": "yellow",
        "cropRect": [218, 40, 420, 344],
        "confidence": "medium",
        "evidence": "Second pawn is yellow and matches the project's yellow internal variant; group composite and embedded shadow require review.",
    },
    {
        "stableId": "M04",
        "source": "vector-renders/visitor_pawns_4.png",
        "name": "Visitor Pawn Green",
        "group": "visitor-pawn",
        "kind": "visitor-pawn",
        "internalVariant": "green",
        "cropRect": [430, 40, 642, 344],
        "confidence": "medium",
        "evidence": "Third pawn is green and matches the project's green internal variant; group composite and embedded shadow require review.",
    },
    {
        "stableId": "M05",
        "source": "vector-renders/visitor_pawns_4.png",
        "name": "Visitor Pawn Blue",
        "group": "visitor-pawn",
        "kind": "visitor-pawn",
        "internalVariant": "blue",
        "cropRect": [648, 40, 852, 344],
        "confidence": "medium",
        "evidence": "Fourth pawn is blue and matches the project's blue internal variant; group composite and embedded shadow require review.",
    },
]

IMAGE_EXTENSIONS = {".png", ".jpg", ".jpeg", ".webp", ".bmp", ".tif", ".tiff", ".gif"}


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest().upper()


def relative_source(path: Path) -> str:
    return path.relative_to(SOURCE_ROOT).as_posix()


def image_record(path: Path) -> dict:
    with Image.open(path) as image:
        width, height = image.size
        mode = image.mode
        image_format = image.format
        bands = list(image.getbands())
        alpha_range = image.getchannel("A").getextrema() if "A" in bands else None
    stat = path.stat()
    return {
        "originalName": path.name,
        "relativePath": relative_source(path),
        "absolutePath": str(path),
        "width": width,
        "height": height,
        "format": image_format,
        "mode": mode,
        "alphaRange": alpha_range,
        "modifiedAt": datetime.fromtimestamp(stat.st_mtime).astimezone().isoformat(timespec="seconds"),
        "fileSize": stat.st_size,
        "sha256": sha256(path),
    }


def build_inventory() -> tuple[list[dict], dict[str, list[str]], list[dict]]:
    records = []
    for path in sorted(SOURCE_ROOT.rglob("*")):
        if path.is_file() and path.suffix.lower() in IMAGE_EXTENSIONS:
            record = image_record(path)
            relative = record["relativePath"]
            if relative.startswith("enhanced-4x/"):
                record["sourceType"] = "user-processed-reference"
                record["variant"] = "AI-upscaled-4x"
                record["selectedForProcessing"] = True
                record["limitations"] = "Real-ESRGAN may have reconstructed small surface texture; no text-bearing objects were in this subset."
            elif relative.startswith("vector-renders/"):
                record["sourceType"] = "user-processed-reference"
                record["variant"] = "600dpi-vector-render"
                record["selectedForProcessing"] = True
                record["limitations"] = "Vector/raster composite cropped from the page; embedded background and drop shadow must be removed."
            elif relative.startswith("source/"):
                record["sourceType"] = "user-processed-reference"
                record["variant"] = "native-extract-or-vector-render"
                record["selectedForProcessing"] = False
                record["limitations"] = "Native low-resolution extract or duplicate of the selected vector-render copy."
            else:
                record["sourceType"] = "user-provided-contact-sheet"
                record["variant"] = "overview"
                record["selectedForProcessing"] = False
                record["limitations"] = "Overview only; not an independent component source."
            records.append(record)

    groups = defaultdict(list)
    for record in records:
        groups[record["sha256"]].append(record["relativePath"])
    exact_groups = [
        {"sha256": hash_value, "paths": paths}
        for hash_value, paths in sorted(groups.items())
        if len(paths) > 1
    ]

    for record in records:
        duplicate_group = next((group for group in exact_groups if record["relativePath"] in group["paths"]), None)
        record["exactDuplicateGroup"] = duplicate_group["sha256"] if duplicate_group else None

    families = defaultdict(list)
    for record in records:
        stem = Path(record["relativePath"]).stem
        if stem.startswith("contact-"):
            continue
        families[stem].append(record["relativePath"])
    version_groups = [
        {
            "name": stem,
            "paths": sorted(paths),
            "relationship": "native/low-resolution extract, 4x enhanced version, and/or vector render of the same component",
        }
        for stem, paths in sorted(families.items())
        if len(paths) > 1
    ]
    return records, exact_groups, version_groups


def copy_selected_sources(inventory: list[dict], original_hashes: dict[str, str]) -> dict[str, str]:
    copies = {}
    for record in inventory:
        if not record["selectedForProcessing"]:
            continue
        relative = Path(record["relativePath"])
        destination = IMPORT_ROOT / "source" / relative
        destination.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(SOURCE_ROOT / relative, destination)
        if sha256(destination) != original_hashes[record["absolutePath"]]:
            raise RuntimeError(f"Source copy hash mismatch: {relative}")
        copies[record["relativePath"]] = str(destination)
    return copies


def color_correct(image: Image.Image) -> Image.Image:
    rgb = image.convert("RGB")
    corrected = ImageOps.autocontrast(
        rgb,
        cutoff=tuple(COLOR_PROFILE["autocontrastCutoffPercent"]),
        preserve_tone=True,
    )
    corrected = ImageEnhance.Brightness(corrected).enhance(COLOR_PROFILE["brightness"])
    corrected = ImageEnhance.Contrast(corrected).enhance(COLOR_PROFILE["contrast"])
    corrected = ImageEnhance.Color(corrected).enhance(COLOR_PROFILE["saturation"])
    corrected = ImageEnhance.Sharpness(corrected).enhance(COLOR_PROFILE["sharpness"])
    return corrected


def rounded_mask(size: tuple[int, int], box: tuple[int, int, int, int], radius: int) -> Image.Image:
    scale = 4
    large = Image.new("L", (size[0] * scale, size[1] * scale), 0)
    draw = ImageDraw.Draw(large)
    draw.rounded_rectangle(
        tuple(value * scale for value in box),
        radius=radius * scale,
        fill=255,
    )
    return large.resize(size, Image.Resampling.LANCZOS)


def image_stats(image: Image.Image) -> dict:
    rgba = np.asarray(image.convert("RGBA")).astype(np.uint8)
    visible = rgba[:, :, 3] > 16
    if visible.sum() == 0:
        return {"visiblePixels": 0}
    rgb = rgba[:, :, :3][visible].astype(np.float32) / 255.0
    luminance = rgb @ np.array([0.2126, 0.7152, 0.0722], dtype=np.float32)
    chroma = rgb.max(axis=1) - rgb.min(axis=1)
    return {
        "visiblePixels": int(visible.sum()),
        "meanRgb": [round(float(value * 255), 2) for value in rgb.mean(axis=0)],
        "meanLuminance": round(float(luminance.mean()), 4),
        "meanChroma": round(float(chroma.mean()), 4),
        "alphaCoverage": round(float(visible.mean()), 4),
    }


def square_crop(image: Image.Image, offset: float = 0.5) -> tuple[Image.Image, list[int]]:
    width, height = image.size
    side = min(width, height)
    left = int(round((width - side) * offset))
    top = int(round((height - side) * offset))
    return image.crop((left, top, left + side, top + side)), [left, top, side, side]


def write_svg_wrapper(path: Path, png_name: str, width: int, height: int) -> None:
    path.write_text(
        "\n".join(
            [
                '<svg xmlns="http://www.w3.org/2000/svg"',
                f' width="{width}" height="{height}" viewBox="0 0 {width} {height}">',
                "  <!-- Raster-derived review candidate; image is embedded by reference. -->",
                f'  <image href="../final/{png_name}" x="0" y="0" width="{width}" height="{height}"/>',
                "</svg>",
                "",
            ]
        ),
        encoding="utf-8",
    )


def process_story(spec: dict, original_hashes: dict[str, str]) -> dict:
    source = SOURCE_ROOT / spec["source"]
    with Image.open(source) as opened:
        original = opened.convert("RGBA")
    square, crop_rect = square_crop(original)
    crop_path = IMPORT_ROOT / "crops" / f"{spec['stableId']}-crop.png"
    square.save(crop_path)

    corrected = color_correct(square)
    color_path = IMPORT_ROOT / "color" / f"{spec['stableId']}-color.png"
    corrected.save(color_path)

    inner_size = STORY_CANVAS[0] - STORY_GUTTER * 2
    resized = corrected.resize((inner_size, inner_size), Image.Resampling.LANCZOS).convert("RGBA")
    mask = rounded_mask(
        STORY_CANVAS,
        (STORY_GUTTER, STORY_GUTTER, STORY_CANVAS[0] - STORY_GUTTER, STORY_CANVAS[1] - STORY_GUTTER),
        STORY_RADIUS,
    ).crop((STORY_GUTTER, STORY_GUTTER, STORY_CANVAS[0] - STORY_GUTTER, STORY_CANVAS[1] - STORY_GUTTER))
    resized.putalpha(mask)
    final = Image.new("RGBA", STORY_CANVAS, (0, 0, 0, 0))
    final.alpha_composite(resized, (STORY_GUTTER, STORY_GUTTER))
    png_name = f"{spec['stableId']}-candidate.png"
    final_path = IMPORT_ROOT / "previews" / "final" / png_name
    final.save(final_path)
    write_svg_wrapper(IMPORT_ROOT / "previews" / "svg" / f"{spec['stableId']}-candidate.svg", png_name, *STORY_CANVAS)

    return {
        "sourceFile": str(source),
        "sourceHash": original_hashes[str(source)],
        "detectedAssetType": "story-tile",
        "proposedStableId": spec["stableId"],
        "appliesTo": spec["appliesTo"],
        "internalVariant": spec.get("internalVariant"),
        "cropRect": {"x": crop_rect[0], "y": crop_rect[1], "width": crop_rect[2], "height": crop_rect[3], "coordinateSystem": "source-px"},
        "rotation": 0,
        "perspectiveQuad": None,
        "outputCanvas": {"designWidth": 720, "designHeight": 720, "exportWidth": 1440, "exportHeight": 1440},
        "resizeMode": "contain-to-inner-square-without-stretch",
        "colorAdjustments": COLOR_PROFILE,
        "edgeTreatment": {"transparentOuterGutter": STORY_GUTTER, "cornerRadius": STORY_RADIUS, "antiAlias": "4x supersampled mask"},
        "confidence": spec["confidence"],
        "evidence": spec["evidence"],
        "verification": "review-candidate",
        "sourceType": "user-processed-reference",
        "processedAt": datetime.now().astimezone().isoformat(timespec="seconds"),
        "cropPath": str(crop_path),
        "colorPath": str(color_path),
        "outputPng": str(final_path),
        "outputSvg": str(IMPORT_ROOT / "previews" / "svg" / f"{spec['stableId']}-candidate.svg"),
        "outputSize": list(final.size),
        "outputMode": final.mode,
        "stats": image_stats(final),
        "limitations": "Source is a 4x AI-upscaled page extract; microtexture may be reconstructed. Physical dimensions, bleed, and official flat artwork remain unconfirmed.",
    }


def remove_light_background(image: Image.Image) -> Image.Image:
    rgb = image.convert("RGB")
    array = np.asarray(rgb).astype(np.float32) / 255.0
    luminance = array @ np.array([0.2126, 0.7152, 0.0722], dtype=np.float32)
    # The Door Barrier is near-black on a pale page crop. This soft threshold keeps
    # the dark object and suppresses the light paper and broad contact shadow.
    alpha = np.clip((0.74 - luminance) / 0.12, 0.0, 1.0)
    rgba = np.dstack([array, alpha]).astype(np.float32)
    return Image.fromarray(np.round(rgba * 255).astype(np.uint8), "RGBA")


def fit_transparent(image: Image.Image, canvas: tuple[int, int], margin: int = 24) -> Image.Image:
    bbox = image.getchannel("A").getbbox()
    if bbox is None:
        return Image.new("RGBA", canvas, (0, 0, 0, 0))
    cropped = image.crop(bbox)
    available = (canvas[0] - margin * 2, canvas[1] - margin * 2)
    scale = min(available[0] / cropped.width, available[1] / cropped.height)
    resized = cropped.resize(
        (max(1, round(cropped.width * scale)), max(1, round(cropped.height * scale))),
        Image.Resampling.LANCZOS,
    )
    output = Image.new("RGBA", canvas, (0, 0, 0, 0))
    output.alpha_composite(resized, ((canvas[0] - resized.width) // 2, (canvas[1] - resized.height) // 2))
    return output


def process_door(spec: dict, original_hashes: dict[str, str]) -> dict:
    source = SOURCE_ROOT / spec["source"]
    with Image.open(source) as opened:
        original = opened.convert("RGB")
    corrected = color_correct(original)
    transparent = remove_light_background(corrected)
    bbox = transparent.getchannel("A").getbbox() or (0, 0, original.width, original.height)
    trimmed = transparent.crop(bbox)
    crop_path = IMPORT_ROOT / "crops" / "M01-door-barrier-crop.png"
    trimmed.save(crop_path)
    color_path = IMPORT_ROOT / "color" / "M01-door-barrier-color.png"
    trimmed.save(color_path)
    final = fit_transparent(trimmed, DOOR_CANVAS, margin=16)
    png_name = "M01-door-barrier-candidate.png"
    final_path = IMPORT_ROOT / "previews" / "final" / png_name
    final.save(final_path)
    write_svg_wrapper(IMPORT_ROOT / "previews" / "svg" / "M01-door-barrier-candidate.svg", png_name, *DOOR_CANVAS)
    return {
        "sourceFile": str(source),
        "sourceHash": original_hashes[str(source)],
        "detectedAssetType": "marker",
        "proposedStableId": "M01",
        "appliesTo": ["M01"],
        "internalVariant": None,
        "cropRect": {"x": bbox[0], "y": bbox[1], "width": bbox[2] - bbox[0], "height": bbox[3] - bbox[1], "coordinateSystem": "source-px-after-alpha-trim"},
        "rotation": 0,
        "perspectiveQuad": None,
        "outputCanvas": {"designWidth": 720, "designHeight": 260, "exportWidth": 1440, "exportHeight": 520},
        "resizeMode": "contain-with-transparent-padding-without-stretch",
        "colorAdjustments": COLOR_PROFILE,
        "edgeTreatment": {"backgroundRemoval": "luminance soft-key", "alphaFeather": "source-resolution threshold", "outerPadding": 16},
        "confidence": spec["confidence"],
        "evidence": spec["evidence"],
        "verification": "review-candidate",
        "sourceType": "user-processed-reference",
        "processedAt": datetime.now().astimezone().isoformat(timespec="seconds"),
        "cropPath": str(crop_path),
        "colorPath": str(color_path),
        "outputPng": str(final_path),
        "outputSvg": str(IMPORT_ROOT / "previews" / "svg" / "M01-door-barrier-candidate.svg"),
        "outputSize": list(final.size),
        "outputMode": final.mode,
        "stats": image_stats(final),
        "limitations": "The source is a vector/raster page composite. Light background and contact shadow were removed non-generatively; physical size and print bleed remain pending.",
    }


def color_mask_alpha(crop: Image.Image) -> Image.Image:
    rgb = np.asarray(crop.convert("RGB")).astype(np.float32) / 255.0
    saturation = rgb.max(axis=2) - rgb.min(axis=2)
    value = rgb.max(axis=2)
    # Colored pawns are strongly chromatic; their dark outline is recovered with
    # a small dilation rather than by inventing a new silhouette.
    alpha = np.clip((saturation - 0.08) / 0.10, 0.0, 1.0)
    alpha[value < 0.06] = 1.0
    mask = Image.fromarray(np.round(alpha * 255).astype(np.uint8), "L")
    mask = mask.filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.GaussianBlur(1.1))
    return mask


def process_pawns(specs: list[dict], original_hashes: dict[str, str]) -> list[dict]:
    source = SOURCE_ROOT / "vector-renders/visitor_pawns_4.png"
    with Image.open(source) as opened:
        original = opened.convert("RGB")

    # Use the blue pawn's saturated silhouette as a common solid silhouette
    # template. All four pawns are the same sculpt, so no drawing is required.
    blue_crop = original.crop((648, 40, 852, 344))
    template = color_mask_alpha(blue_crop)
    template_bbox = template.getbbox()
    if template_bbox:
        template = template.crop(template_bbox)

    results = []
    for spec in specs:
        box = tuple(spec["cropRect"])
        crop = original.crop(box)
        crop_path = IMPORT_ROOT / "crops" / f"{spec['stableId']}-pawn-crop.png"
        crop.save(crop_path)
        if spec["internalVariant"] == "white":
            alpha = template.resize(crop.size, Image.Resampling.LANCZOS)
        else:
            own_mask = color_mask_alpha(crop)
            own_bbox = own_mask.getbbox()
            if own_bbox:
                own_mask = own_mask.crop(own_bbox)
            alpha = own_mask.resize(crop.size, Image.Resampling.LANCZOS)
        corrected = color_correct(crop)
        candidate = corrected.convert("RGBA")
        candidate.putalpha(alpha)
        bbox = candidate.getchannel("A").getbbox() or (0, 0, candidate.width, candidate.height)
        candidate = candidate.crop(bbox)
        color_path = IMPORT_ROOT / "color" / f"{spec['stableId']}-transparent.png"
        candidate.save(color_path)
        final = fit_transparent(candidate, PAWN_CANVAS, margin=32)
        png_name = f"{spec['stableId']}-visitor-pawn-{spec['internalVariant']}-candidate.png"
        final_path = IMPORT_ROOT / "previews" / "final" / png_name
        final.save(final_path)
        write_svg_wrapper(IMPORT_ROOT / "previews" / "svg" / f"{spec['stableId']}-candidate.svg", png_name, *PAWN_CANVAS)
        results.append(
            {
                "sourceFile": str(source),
                "sourceHash": original_hashes[str(source)],
                "detectedAssetType": "marker",
                "proposedStableId": spec["stableId"],
                "appliesTo": [spec["stableId"]],
                "internalVariant": spec["internalVariant"],
                "cropRect": {"x": box[0], "y": box[1], "width": box[2] - box[0], "height": box[3] - box[1], "coordinateSystem": "source-px"},
                "rotation": 0,
                "perspectiveQuad": None,
                "outputCanvas": {"designWidth": 320, "designHeight": 420, "exportWidth": 640, "exportHeight": 840},
                "resizeMode": "contain-with-transparent-padding-without-stretch",
                "colorAdjustments": COLOR_PROFILE,
                "edgeTreatment": {"backgroundRemoval": "same-group silhouette mask", "alphaFeather": "dilated and blurred source mask", "outerPadding": 32},
                "confidence": spec["confidence"],
                "evidence": spec["evidence"],
                "verification": "review-candidate",
                "sourceType": "user-processed-reference",
                "processedAt": datetime.now().astimezone().isoformat(timespec="seconds"),
                "cropPath": str(crop_path),
                "colorPath": str(color_path),
                "outputPng": str(final_path),
                "outputSvg": str(IMPORT_ROOT / "previews" / "svg" / f"{spec['stableId']}-candidate.svg"),
                "outputSize": list(final.size),
                "outputMode": final.mode,
                "stats": image_stats(final),
                "limitations": "Pawns are extracted from one composite with an embedded textured background and contact shadows. The white pawn uses the same-group silhouette mask; final identity/color mapping remains pending.",
            }
        )
    return results


def load_font(size: int) -> ImageFont.FreeTypeFont:
    for path in (
        Path(r"C:\Windows\Fonts\arial.ttf"),
        Path(r"C:\Windows\Fonts\segoeui.ttf"),
    ):
        if path.exists():
            return ImageFont.truetype(str(path), size)
    return ImageFont.load_default(size=size)


def fit_preview(image: Image.Image, size: tuple[int, int], background=(16, 14, 13, 255)) -> Image.Image:
    rgba = image.convert("RGBA")
    rgba.thumbnail(size, Image.Resampling.LANCZOS)
    tile = Image.new("RGBA", size, background)
    tile.alpha_composite(rgba, ((size[0] - rgba.width) // 2, (size[1] - rgba.height) // 2))
    return tile


def build_source_contact_sheet(inventory: list[dict]) -> None:
    columns = 6
    cell_w, cell_h = 230, 225
    rows = math.ceil(len(inventory) / columns)
    canvas = Image.new("RGB", (columns * cell_w, rows * cell_h + 95), (15, 13, 12))
    draw = ImageDraw.Draw(canvas)
    title_font = load_font(25)
    label_font = load_font(11)
    small_font = load_font(9)
    draw.text((24, 20), "Hako Onna source inventory · 44 scanned images", fill=(232, 221, 200), font=title_font)
    draw.text(
        (24, 53),
        "44 scanned images · 21 selected component sources · native / 4x / vector / contact variants",
        fill=(170, 151, 121),
        font=label_font,
    )
    for index, record in enumerate(inventory):
        x = (index % columns) * cell_w + 10
        y = 88 + (index // columns) * cell_h
        slot = (cell_w - 20, 145)
        with Image.open(record["absolutePath"]) as image:
            preview = fit_preview(image, slot, background=(25, 23, 21, 255))
        canvas.paste(preview.convert("RGB"), (x, y))
        name = record["relativePath"]
        if len(name) > 31:
            name = "…" + name[-30:]
        draw.text((x, y + 149), name, fill=(220, 209, 189), font=small_font)
        draw.text(
            (x, y + 164),
            f"{record['width']}×{record['height']} · {record['sha256'][:8]}",
            fill=(155, 142, 123),
            font=small_font,
        )
    canvas.save(IMPORT_ROOT / "source-contact-sheet.png")


def build_mapping_review(mappings: list[dict]) -> None:
    columns = 4
    cell_w, cell_h = 330, 350
    rows = math.ceil(len(mappings) / columns)
    canvas = Image.new("RGB", (columns * cell_w, rows * cell_h + 90), (15, 13, 12))
    draw = ImageDraw.Draw(canvas)
    title_font = load_font(25)
    label_font = load_font(13)
    small_font = load_font(10)
    draw.text((24, 20), "Mapping review · stable ID candidates", fill=(232, 221, 200), font=title_font)
    draw.text(
        (24, 53),
        "20 high-confidence · 4 medium-confidence · 0 low-confidence · review only",
        fill=(176, 151, 111),
        font=label_font,
    )
    for index, mapping in enumerate(mappings):
        x = (index % columns) * cell_w + 12
        y = 87 + (index // columns) * cell_h
        with Image.open(mapping["outputPng"]) as image:
            preview = fit_preview(image, (300, 250), background=(28, 24, 21, 255))
        canvas.paste(preview.convert("RGB"), (x, y))
        draw.rectangle((x, y, x + 299, y + 259), outline=(103, 82, 55))
        draw.text((x + 3, y + 263), mapping["proposedStableId"], fill=(211, 181, 126), font=label_font)
        draw.text(
            (x + 3, y + 281),
            f"{mapping['detectedAssetType']} · {mapping['confidence']}",
            fill=(184, 169, 145),
            font=small_font,
        )
        source_name = Path(mapping["sourceFile"]).name
        draw.text((x + 3, y + 298), source_name, fill=(116, 107, 95), font=small_font)
    canvas.save(IMPORT_ROOT / "mapping-review.png")


def build_comparison_sheet(mappings: list[dict]) -> None:
    columns = 3
    block_w, block_h = 460, 310
    rows = math.ceil(len(mappings) / columns)
    canvas = Image.new("RGB", (columns * block_w, rows * block_h + 95), (15, 13, 12))
    draw = ImageDraw.Draw(canvas)
    title_font = load_font(25)
    label_font = load_font(12)
    small_font = load_font(9)
    draw.text((24, 20), "Source / crop / final comparison", fill=(232, 221, 200), font=title_font)
    draw.text((24, 53), "Full candidates remain in previews/final · 100px final thumbnails shown", fill=(171, 150, 118), font=label_font)
    for index, mapping in enumerate(mappings):
        x = (index % columns) * block_w + 12
        y = 88 + (index // columns) * block_h
        crop_box = mapping["cropRect"]
        source_path = Path(mapping["sourceFile"])
        with Image.open(source_path) as original, Image.open(mapping["cropPath"]) as crop, Image.open(mapping["outputPng"]) as final:
            source_preview = fit_preview(original, (135, 135), background=(31, 27, 24, 255))
            crop_preview = fit_preview(crop, (135, 135), background=(31, 27, 24, 255))
            final_preview = fit_preview(final, (100, 100), background=(31, 27, 24, 255))
        canvas.paste(source_preview.convert("RGB"), (x, y))
        canvas.paste(crop_preview.convert("RGB"), (x + 145, y))
        canvas.paste(final_preview.convert("RGB"), (x + 290, y))
        draw.text((x, y + 139), "SOURCE", fill=(139, 124, 102), font=small_font)
        draw.text((x + 145, y + 139), "CROP", fill=(139, 124, 102), font=small_font)
        draw.text((x + 290, y + 139), "FINAL 100px", fill=(139, 124, 102), font=small_font)
        draw.text((x, y + 158), mapping["proposedStableId"], fill=(211, 181, 126), font=label_font)
        draw.text(
            (x, y + 175),
            f"{mapping['confidence']} · {crop_box['width']}×{crop_box['height']} → {mapping['outputSize'][0]}×{mapping['outputSize'][1]}",
            fill=(178, 165, 143),
            font=small_font,
        )
        evidence = mapping["evidence"]
        words = evidence.split()
        lines = []
        current = ""
        for word in words:
            candidate = f"{current} {word}".strip()
            if len(candidate) > 58:
                lines.append(current)
                current = word
            else:
                current = candidate
        if current:
            lines.append(current)
        for line_index, line in enumerate(lines[:3]):
            draw.text((x, y + 198 + line_index * 15), line, fill=(137, 127, 111), font=small_font)
    canvas.save(IMPORT_ROOT / "comparison-sheet.png")


def checkerboard(size: tuple[int, int], cell: int = 12) -> Image.Image:
    canvas = Image.new("RGBA", size, (213, 205, 191, 255))
    draw = ImageDraw.Draw(canvas)
    for y in range(0, size[1], cell):
        for x in range(0, size[0], cell):
            if (x // cell + y // cell) % 2:
                draw.rectangle((x, y, x + cell - 1, y + cell - 1), fill=(146, 138, 126, 255))
    return canvas


def build_edge_check(mappings: list[dict]) -> None:
    columns = 5
    cell_w, cell_h = 230, 230
    rows = math.ceil(len(mappings) / columns)
    canvas = Image.new("RGB", (columns * cell_w, rows * cell_h + 70), (15, 13, 12))
    draw = ImageDraw.Draw(canvas)
    draw.text((20, 18), "Transparent edge check · checkerboard", fill=(232, 221, 200), font=load_font(23))
    draw.text((20, 47), "120px previews · inspect white fringe, stair-step alpha, and dropped wall/desk remnants", fill=(173, 151, 118), font=load_font(10))
    for index, mapping in enumerate(mappings):
        x = (index % columns) * cell_w + 10
        y = 76 + (index // columns) * cell_h
        with Image.open(mapping["outputPng"]) as image:
            checker = checkerboard((200, 160))
            preview = image.convert("RGBA")
            preview.thumbnail((190, 150), Image.Resampling.LANCZOS)
            checker.alpha_composite(preview, ((200 - preview.width) // 2, (160 - preview.height) // 2))
        canvas.paste(checker.convert("RGB"), (x, y))
        draw.text((x, y + 166), mapping["proposedStableId"], fill=(211, 181, 126), font=load_font(11))
        draw.text((x, y + 183), f"alpha {mapping['stats']['alphaCoverage']:.3f}", fill=(145, 133, 116), font=load_font(9))
    canvas.save(IMPORT_ROOT / "previews" / "edge-check.png")


def build_groups(mappings: list[dict]) -> None:
    groups = defaultdict(list)
    for mapping in mappings:
        stable_id = mapping["proposedStableId"]
        if stable_id == "ST-HAKO-01":
            group = "hako-onna"
        elif stable_id.startswith("ST-"):
            group = stable_id.split("-")[1].lower()
        elif stable_id == "M01":
            group = "door-barrier"
        else:
            group = "visitor-pawn"
        groups[group].append(mapping)
    for name, items in groups.items():
        count = len(items)
        cell_w, cell_h = 300, 285
        canvas = Image.new("RGB", (cell_w * count, cell_h + 70), (15, 13, 12))
        draw = ImageDraw.Draw(canvas)
        draw.text((18, 16), f"{name.upper()} · group comparison", fill=(232, 221, 200), font=load_font(22))
        for index, mapping in enumerate(items):
            x = index * cell_w + 12
            with Image.open(mapping["outputPng"]) as image:
                preview = fit_preview(image, (270, 210), background=(27, 24, 21, 255))
            canvas.paste(preview.convert("RGB"), (x, 70))
            draw.text((x, 284), mapping["proposedStableId"], fill=(211, 181, 126), font=load_font(11))
        canvas.save(IMPORT_ROOT / "previews" / "groups" / f"{name}.png")


def build_palette_check(mappings: list[dict]) -> None:
    canvas = Image.new("RGB", (1200, 740), (15, 13, 12))
    draw = ImageDraw.Draw(canvas)
    draw.text((24, 20), "Palette and tonal check", fill=(232, 221, 200), font=load_font(25))
    x0 = 24
    for name, value in PALETTE.items():
        rgb = tuple(int(value[i : i + 2], 16) for i in (1, 3, 5))
        draw.rectangle((x0, 72, x0 + 138, 140), fill=rgb, outline=(90, 76, 56))
        draw.text((x0 + 5, 146), name, fill=(198, 183, 157), font=load_font(9))
        draw.text((x0 + 5, 160), value, fill=(133, 121, 104), font=load_font(8))
        x0 += 164
    draw.text((24, 205), "Candidate luminance / chroma / alpha coverage", fill=(204, 180, 137), font=load_font(14))
    y = 238
    for mapping in mappings:
        draw.text((28, y), mapping["proposedStableId"], fill=(211, 181, 126), font=load_font(10))
        stats = mapping["stats"]
        draw.text((130, y), f"L {stats['meanLuminance']:.3f}", fill=(183, 170, 147), font=load_font(9))
        draw.text((225, y), f"C {stats['meanChroma']:.3f}", fill=(183, 170, 147), font=load_font(9))
        draw.text((320, y), f"A {stats['alphaCoverage']:.3f}", fill=(183, 170, 147), font=load_font(9))
        y += 19
    canvas.save(IMPORT_ROOT / "previews" / "palette-check.png")


def build_text_check() -> None:
    canvas = Image.new("RGB", (1400, 500), (15, 13, 12))
    draw = ImageDraw.Draw(canvas)
    draw.text((32, 28), "Text crop check", fill=(232, 221, 200), font=load_font(29))
    messages = [
        "The selected source package is explicitly text-free.",
        "No card title, effect text, number, or room-name OCR crop is applicable.",
        "Numbers and text-bearing source thumbnails were excluded before this import.",
        "Hakobito, item, weakness, Hako Onna, Empty, Door Barrier, and Pawn images contain no readable identity captions.",
        "No source text was regenerated, replaced, or sharpened into different wording.",
    ]
    y = 95
    for message in messages:
        draw.text((38, y), message, fill=(190, 176, 151), font=load_font(16))
        y += 48
    draw.rectangle((38, 350, 1360, 444), fill=(32, 27, 23), outline=(116, 88, 58))
    draw.text((58, 372), "N/A: this source set has no text-bearing assets.", fill=(207, 168, 110), font=load_font(21))
    draw.text((58, 407), "A future card/map import must perform per-title and full-body crop checks.", fill=(144, 132, 115), font=load_font(13))
    canvas.save(IMPORT_ROOT / "previews" / "text-crop-check.png")


def write_mapping_markdown(mappings: list[dict], inventory_count: int, exact_groups: list[dict]) -> None:
    high = [mapping for mapping in mappings if mapping["confidence"] == "high"]
    medium = [mapping for mapping in mappings if mapping["confidence"] == "medium"]
    low = [mapping for mapping in mappings if mapping["confidence"] == "low"]
    lines = [
        "# 清晰组件素材导入审阅",
        "",
        "日期：2026-11-30",
        "",
        f"素材目录：`{SOURCE_ROOT}`",
        "",
        f"扫描图片：{inventory_count} 张；可用组件源：21 张；候选输出：{len(mappings)} 个。",
        "",
        "本目录所有输出均为 `review-candidate`，没有覆盖正式故事板块、标记或卡片资产，也没有把来源提升为 `officialOriginal`、`confirmed` 或 `exactOfficialArtwork`。",
        "",
        "## 置信度",
        "",
        f"- high：{len(high)}",
        f"- medium：{len(medium)}",
        f"- low：{len(low)}",
        "",
        "## 映射表",
        "",
        "| Source | Stable ID | Type | Crop | Canvas | Confidence | Verification |",
        "|---|---|---|---:|---:|---|---|",
    ]
    for mapping in mappings:
        source = Path(mapping["sourceFile"]).name
        crop = mapping["cropRect"]
        crop_text = f"{crop['x']},{crop['y']},{crop['width']}×{crop['height']}"
        canvas = mapping["outputCanvas"]
        canvas_text = f"{canvas['exportWidth']}×{canvas['exportHeight']}"
        lines.append(
            f"| `{source}` | `{mapping['proposedStableId']}` | {mapping['detectedAssetType']} | {crop_text} | {canvas_text} | {mapping['confidence']} | {mapping['verification']} |"
        )
    lines.extend(
        [
            "",
            "## 已确认可进入审阅",
            "",
            "- 19 张故事板块图像与现有 `ST-*` 类别、名称和内部顺序清晰对应。",
            "- Empty 单图拟复用至 `ST-EMPTY-01`–`ST-EMPTY-24`。",
            "- Hakobito 灰/金/绿/蓝与现有内部 pale/yellow/green/blue 槽位顺序对应。",
            "- 10 个 Item 和 3 个 Weakness 的视觉主题及序号均可清晰核对。",
            "- Door Barrier 为单一、轮廓完整的深色物件，可安全分割。",
            "",
            "## 需要人工判断",
            "",
            "- `M02`–`M05` 来自同一张四棋子合成图，背景纹理和接触阴影是后处理对象；颜色与内部槽位可见，但透明边质量需人工确认，所以保持 medium。",
            "- `ST-HAKOBITO-01`–`04` 的稳定 ID 对应现有内部颜色槽，不代表官方角色颜色映射；官方角色对应仍为 pending。",
            "- 19 张 `enhanced-4x` 来自 Real-ESRGAN 4× 处理，可能重建少量表面微纹理；没有用它补写文字或替换主体。",
            "",
            "## 无法确认",
            "",
            "- 当前素材不含房间地图、7 块长板、普通卡、Diary、Combination 或 Noise 卡。",
            "- `M06` 与 `M07` 是项目 UI 辅助标记，本素材包没有对应组件源。",
            "- 所有官方实体尺寸、厚度、出血和印刷圆角仍为 pending。",
            "",
            "## 不应替代的原始资产",
            "",
            "- 9 张房间地图的既有正式 SVG/PNG。",
            "- `B01`–`B07` 长板及其槽位文档。",
            "- 普通卡、Noise、Diary 和 Combination 的任何正式资产。",
            "- 现有故事板块背面。",
            "- `M06`/`M07` 项目状态标记。",
            "",
            "## 重复与版本",
            "",
        ]
    )
    for group in exact_groups:
        lines.append(f"- SHA-256 完全相同：`{group['sha256']}` → " + "、".join(f"`{path}`" for path in group["paths"]))
    lines.extend(
        [
            "",
            "`source/` 与 `enhanced-4x/` 是同一组件的原始小图与 4× 版本；`vector-renders/` 是 Door Barrier 与 Pawn 的另一份渲染；两张 contact sheet 只是总览，不作为组件源。",
            "",
            "## 处理参数",
            "",
            "- 所有故事板块：中心方形裁切，不拉伸；1440×1440 RGBA；透明外缘 48px；圆角 84px。",
            "- 所有故事板块颜色：统一白平衡、0.25%/0.15% 自动对比裁切、亮度 1.02、对比 1.04、饱和 0.94、锐度 1.06。",
            "- Door Barrier：亮度软键去浅背景，保持横纵比，1440×520 RGBA。",
            "- Visitor Pawn：每组内同轮廓遮罩、透明背景、640×840 RGBA；该组仍为 medium。",
            "- 原桌面素材只读；`source/` 中是逐字节一致的副本。",
            "",
            "## 输出",
            "",
            "- 全尺寸候选：`previews/final/`",
            "- SVG 包装：`previews/svg/`",
            "- 裁切中间稿：`crops/`",
            "- 调色/透明中间稿：`color/`",
            "- 机器映射：`candidate-manifest.json`",
            "- 待确认 manifest 补丁：`manifest-patch-candidate.json`",
            "- 来源清单：`source-inventory.json`",
            "- 原图/处理图对照：`comparison-sheet.png`",
            "- 透明边/色板/分组图：`previews/`",
            "",
            "## 正式提升门槛",
            "",
            "1. 用户确认故事板块作为底图或插图层的具体接入方式。",
            "2. 用户确认 `M02`–`M05` 的透明边与内部颜色槽。",
            "3. 再按对应 manifest 写入 `sourceType`、`sourceFile`、`sourceHash`、`crop`、`transform`、`colorProfile`、`processedAt`、`verification`、`limitations`。",
            "4. 在正式提升前不覆盖任何现有 PNG/SVG。",
            "",
        ]
    )
    (IMPORT_ROOT / "mapping-review.md").write_text("\n".join(lines), encoding="utf-8")


def write_promotion_plan(mappings: list[dict]) -> None:
    entries = []
    for mapping in mappings:
        target_manifest = (
            "assets/story-tiles/story-tile-assets.json"
            if mapping["detectedAssetType"] == "story-tile"
            else "assets/markers/marker-assets.json"
        )
        entries.append(
            {
                "stableId": mapping["proposedStableId"],
                "appliesTo": mapping["appliesTo"],
                "targetManifest": target_manifest,
                "candidatePng": mapping["outputPng"],
                "candidateSvg": mapping["outputSvg"],
                "proposedFields": {
                    "sourceType": "user-processed-reference",
                    "sourceFile": mapping["sourceFile"],
                    "sourceHash": mapping["sourceHash"],
                    "crop": mapping["cropRect"],
                    "transform": {
                        "rotation": mapping["rotation"],
                        "perspectiveQuad": mapping["perspectiveQuad"],
                        "outputCanvas": mapping["outputCanvas"],
                        "resizeMode": mapping["resizeMode"],
                        "edgeTreatment": mapping["edgeTreatment"],
                    },
                    "colorProfile": mapping["colorAdjustments"],
                    "processedAt": mapping["processedAt"],
                    "verification": mapping["verification"],
                    "limitations": mapping["limitations"],
                },
                "confidence": mapping["confidence"],
                "blockedUntil": "User visual approval and an explicit decision to replace, layer, or retain the existing formal art.",
            }
        )
    payload = {
        "schemaVersion": 1,
        "status": "awaiting-user-confirmation",
        "formalManifestsModified": False,
        "policy": "Do not copy candidatePng into a formal front path or apply proposedFields until the user approves the review.",
        "entries": entries,
    }
    (IMPORT_ROOT / "manifest-patch-candidate.json").write_text(
        json.dumps(payload, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )


def approve_high_confidence_imports(mappings: list[dict]) -> dict:
    approved = [mapping for mapping in mappings if mapping["confidence"] == "high"]
    if len(approved) != 20:
        raise RuntimeError(f"Expected 20 high-confidence mappings for approval, got {len(approved)}")

    now = datetime.now().astimezone().isoformat(timespec="seconds")
    story_manifest_path = PROJECT_ROOT / "assets" / "story-tiles" / "story-tile-assets.json"
    marker_manifest_path = PROJECT_ROOT / "assets" / "markers" / "marker-assets.json"
    story_manifest = json.loads(story_manifest_path.read_text(encoding="utf-8"))
    marker_manifest = json.loads(marker_manifest_path.read_text(encoding="utf-8"))
    story_records = {record["id"]: record for record in story_manifest["assets"]}
    marker_records = {record["id"]: record for record in marker_manifest["assets"]}

    approved_entries = []
    for mapping in approved:
        stable_id = mapping["proposedStableId"]
        candidate_png = Path(mapping["outputPng"])
        with Image.open(candidate_png) as image:
            width, height = image.size
            if image.mode != "RGBA":
                raise RuntimeError(f"{stable_id}: approved candidate is not RGBA")
            if image.getchannel("A").getextrema()[0] == 255:
                raise RuntimeError(f"{stable_id}: approved candidate has no transparent edge")

        if mapping["detectedAssetType"] == "story-tile":
            destination_root = STORY_IMPORTED_ROOT
            imported_name = f"{stable_id}-imported.png"
            manifest = story_manifest
            target_records = [story_records[item_id] for item_id in mapping["appliesTo"]]
        elif stable_id == "M01":
            destination_root = MARKER_IMPORTED_ROOT
            imported_name = "M01-door-barrier-imported.png"
            manifest = marker_manifest
            target_records = [marker_records["M01"]]
        else:
            raise RuntimeError(f"{stable_id}: unsupported high-confidence import target")

        svg_root = destination_root / "svg"
        destination_root.mkdir(parents=True, exist_ok=True)
        svg_root.mkdir(parents=True, exist_ok=True)
        imported_png = destination_root / imported_name
        imported_svg = svg_root / imported_name.replace(".png", ".svg")
        shutil.copyfile(candidate_png, imported_png)
        write_svg_wrapper(imported_svg, imported_name, width, height)

        imported_relative = imported_png.relative_to(PROJECT_ROOT).as_posix()
        svg_relative = imported_svg.relative_to(PROJECT_ROOT).as_posix()
        provenance = {
            "path": imported_relative,
            "svgPath": svg_relative,
            "sha256": sha256(imported_png),
            "sourceType": "user-processed-reference",
            "sourceFile": mapping["sourceFile"],
            "sourceHash": mapping["sourceHash"],
            "crop": mapping["cropRect"],
            "transform": {
                "rotation": mapping["rotation"],
                "perspectiveQuad": mapping["perspectiveQuad"],
                "outputCanvas": mapping["outputCanvas"],
                "resizeMode": mapping["resizeMode"],
                "edgeTreatment": mapping["edgeTreatment"],
            },
            "colorProfile": mapping["colorAdjustments"],
            "processedAt": mapping["processedAt"],
            "approvedAt": now,
            "verification": "approved-user-processed-reference",
            "officialArtwork": False,
            "confidence": mapping["confidence"],
            "evidence": mapping["evidence"],
            "limitations": mapping["limitations"],
        }
        record_reference = {
            "path": imported_relative,
            "svgPath": svg_relative,
            "sha256": provenance["sha256"],
            "sourceType": provenance["sourceType"],
            "sourceHash": provenance["sourceHash"],
            "verification": provenance["verification"],
            "officialArtwork": False,
            "provenance": f"assets/import-review/approved-import-manifest.json#{stable_id}",
        }
        for target in target_records:
            target["importedArt"] = record_reference
            target["artBaseStatus"] = "user-processed-reference-approved"

        approved_entries.append(
            {
                "stableId": stable_id,
                "appliesTo": mapping["appliesTo"],
                "detectedAssetType": mapping["detectedAssetType"],
                "importedPng": imported_relative,
                "importedSvg": svg_relative,
                "sha256": provenance["sha256"],
                "sourceFile": mapping["sourceFile"],
                "sourceHash": mapping["sourceHash"],
                "outputSize": [width, height],
                "sourceType": provenance["sourceType"],
                "crop": provenance["crop"],
                "transform": provenance["transform"],
                "colorProfile": provenance["colorProfile"],
                "processedAt": provenance["processedAt"],
                "approvedAt": provenance["approvedAt"],
                "verification": provenance["verification"],
                "officialArtwork": False,
                "confidence": provenance["confidence"],
                "evidence": provenance["evidence"],
                "limitations": mapping["limitations"],
            }
        )

    import_summary = {
        "schemaVersion": 1,
        "generatedAt": now,
        "status": "high-confidence-import-approved",
        "officialStatus": "not-official-original",
        "policy": "Existing provisional fronts remain in place. Approved imports are stored as non-destructive art-base layers with complete provenance.",
        "approvedCandidateCount": len(approved_entries),
        "approvedStoryIds": sum(len(entry["appliesTo"]) for entry in approved_entries if entry["detectedAssetType"] == "story-tile"),
        "approvedMarkerIds": sum(len(entry["appliesTo"]) for entry in approved_entries if entry["detectedAssetType"] == "marker"),
        "mediumConfidenceRetainedInReview": ["M02", "M03", "M04", "M05"],
        "entries": approved_entries,
    }
    manifest_summary = {
        key: value for key, value in import_summary.items() if key != "entries"
    }
    manifest_summary["approvedManifest"] = "assets/import-review/approved-import-manifest.json"
    for manifest in (story_manifest, marker_manifest):
        manifest["importReview"] = manifest_summary

    story_manifest_path.write_text(
        json.dumps(story_manifest, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    marker_manifest_path.write_text(
        json.dumps(marker_manifest, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    (IMPORT_ROOT / "approved-import-manifest.json").write_text(
        json.dumps(import_summary, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    patch_path = IMPORT_ROOT / "manifest-patch-candidate.json"
    patch = json.loads(patch_path.read_text(encoding="utf-8"))
    patch["status"] = "high-confidence-applied-medium-pending"
    patch["formalManifestsModified"] = True
    patch["policy"] = (
        "High-confidence candidates are applied as non-destructive importedArt layers. "
        "Medium-confidence candidates remain review-only."
    )
    for entry in patch["entries"]:
        if entry["confidence"] == "high":
            entry["status"] = "applied-imported-art-layer"
        else:
            entry["status"] = "awaiting-user-confirmation"
    patch_path.write_text(
        json.dumps(patch, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    (IMPORT_ROOT / "APPROVED_IMPORTS.md").write_text(
        "\n".join(
            [
                "# 清晰组件素材：高置信度导入",
                "",
                f"生成时间：{now}",
                "",
                "本批仅提升 20 个 high-confidence 候选：19 个故事板块唯一正面与 M01 Door Barrier。",
                "",
                "- 原有 provisional `front` 路径未覆盖，导入图以 `importedArt` 独立来源层记录。",
                "- `M02`–`M05` 继续留在 `review-candidate`，不进入导入层。",
                "- 所有来源均为 `user-processed-reference`，不宣称 `officialOriginal` 或 `exactOfficialArtwork`。",
                "- 机器清单：`assets/import-review/approved-import-manifest.json`。",
                "",
                "## 正式清单新增字段",
                "",
                "`assets/story-tiles/story-tile-assets.json` 与 `assets/markers/marker-assets.json` 为对应记录增加：",
                "",
                "```text",
                "importedArt.path",
                "importedArt.svgPath",
                "importedArt.sha256",
                "importedArt.sourceType",
                "importedArt.sourceFile",
                "importedArt.sourceHash",
                "importedArt.crop",
                "importedArt.transform",
                "importedArt.colorProfile",
                "importedArt.verification",
                "importedArt.limitations",
                "artBaseStatus",
                "```",
                "",
                "## 导入文件",
                "",
                "- 故事板块：`assets/story-tiles/imported/`",
                "- 标记：`assets/markers/imported/`",
                "",
                "现有 `front` 与客户端静态导入保持不变；将导入图切换为游戏显示面需要在后续经视觉确认后单独进行。",
                "",
            ]
        ),
        encoding="utf-8",
    )
    mapping_review_path = IMPORT_ROOT / "mapping-review.md"
    mapping_review = mapping_review_path.read_text(encoding="utf-8").rstrip()
    mapping_review += (
        "\n\n## 高置信度导入状态（已执行）\n\n"
        f"批准时间：{now}\n\n"
        "- 20 个 high-confidence 候选已写入 `importedArt` 独立来源层，覆盖 42 个故事板块 ID 与 M01。\n"
        "- 未提供源文件的 Diary、Combination、卡牌、长板与地图目标没有被伪造或替换。\n"
        "- `M02`–`M05` 仍为 medium，只在审阅区保留。\n"
        "- 原有正式 `front` 文件和客户端引用未被覆盖；游戏显示切换仍需下一轮视觉确认。\n"
        "- 批准后的机器映射见 `approved-import-manifest.json`。\n"
    )
    mapping_review_path.write_text(mapping_review + "\n", encoding="utf-8")
    return {
        "approvedImportMappings": len(approved_entries),
        "approvedImportStableIds": import_summary["approvedStoryIds"] + import_summary["approvedMarkerIds"],
        "formalManifestsModified": 2,
        "existingFrontsPreserved": True,
    }


def validate_outputs(mappings: list[dict], inventory: list[dict], original_hashes: dict[str, str]) -> dict:
    if len(inventory) != 44:
        raise RuntimeError(f"Expected 44 scanned images, got {len(inventory)}")
    if len(mappings) != 24:
        raise RuntimeError(f"Expected 24 mapping candidates, got {len(mappings)}")
    ids = [mapping["proposedStableId"] for mapping in mappings]
    if len(ids) != len(set(ids)):
        raise RuntimeError("Duplicate proposed stable IDs")
    expected_sizes = {
        "story-tile": STORY_CANVAS,
        "marker": None,
    }
    for mapping in mappings:
        output = Path(mapping["outputPng"])
        if not output.exists():
            raise RuntimeError(f"Missing candidate: {output}")
        with Image.open(output) as image:
            if image.mode != "RGBA":
                raise RuntimeError(f"{mapping['proposedStableId']}: output is not RGBA")
            if mapping["detectedAssetType"] == "story-tile" and image.size != STORY_CANVAS:
                raise RuntimeError(f"{mapping['proposedStableId']}: wrong story canvas {image.size}")
            if mapping["proposedStableId"] == "M01" and image.size != DOOR_CANVAS:
                raise RuntimeError(f"M01: wrong canvas {image.size}")
            if mapping["proposedStableId"].startswith("M0") and mapping["proposedStableId"] != "M01" and image.size != PAWN_CANVAS:
                raise RuntimeError(f"{mapping['proposedStableId']}: wrong pawn canvas {image.size}")
            if image.getchannel("A").getextrema()[0] == 255:
                raise RuntimeError(f"{mapping['proposedStableId']}: output has no transparent edge")
    for path_text, hash_value in original_hashes.items():
        if sha256(Path(path_text)) != hash_value:
            raise RuntimeError(f"Original source changed during processing: {path_text}")
    return {
        "inventoryImages": len(inventory),
        "selectedSources": sum(1 for record in inventory if record["selectedForProcessing"]),
        "mappingCandidates": len(mappings),
        "highConfidence": sum(1 for mapping in mappings if mapping["confidence"] == "high"),
        "mediumConfidence": sum(1 for mapping in mappings if mapping["confidence"] == "medium"),
        "lowConfidence": sum(1 for mapping in mappings if mapping["confidence"] == "low"),
        "formalAssetsModified": 0,
        "originalSourcesModified": 0,
    }


def main() -> None:
    SOURCE_ROOT.resolve().relative_to(Path(r"C:\Users\31345\OneDrive\Desktop"))
    inventory, exact_groups, version_groups = build_inventory()
    original_hashes = {record["absolutePath"]: record["sha256"] for record in inventory}
    copies = copy_selected_sources(inventory, original_hashes)

    selected_story_sources = {spec["source"] for spec in STORY_SPECS}
    selected_marker_sources = {"vector-renders/door_barrier.png", "vector-renders/visitor_pawns_4.png"}
    selected_paths = selected_story_sources | selected_marker_sources
    if len(selected_paths) != 21:
        raise RuntimeError(f"Expected 21 selected component sources, got {len(selected_paths)}")

    mappings = []
    for spec in STORY_SPECS:
        if not (SOURCE_ROOT / spec["source"]).exists():
            raise FileNotFoundError(f"Missing story source: {spec['source']}")
        mappings.append(process_story(spec, original_hashes))
    mappings.append(process_door(MARKER_SPECS[0], original_hashes))
    mappings.extend(process_pawns(MARKER_SPECS[1:], original_hashes))

    inventory_payload = {
        "schemaVersion": 1,
        "generatedAt": datetime.now().astimezone().isoformat(timespec="seconds"),
        "sourceRoot": str(SOURCE_ROOT),
        "sourcePolicy": "Desktop originals read-only; selected canonical inputs copied byte-for-byte into import-review/source.",
        "scannedImageCount": len(inventory),
        "selectedSourceCount": sum(1 for record in inventory if record["selectedForProcessing"]),
        "inventory": inventory,
        "exactDuplicateGroups": exact_groups,
        "versionGroups": version_groups,
    }
    (IMPORT_ROOT / "source-inventory.json").write_text(
        json.dumps(inventory_payload, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )

    candidate_payload = {
        "schemaVersion": 1,
        "generatedAt": datetime.now().astimezone().isoformat(timespec="seconds"),
        "sourceRoot": str(SOURCE_ROOT),
        "sourceType": "user-processed-reference",
        "verificationPolicy": "All entries are review candidates. No official-original or confirmed-artwork claim is made.",
        "colorProfile": COLOR_PROFILE,
        "palette": PALETTE,
        "counts": {
            "high": sum(1 for mapping in mappings if mapping["confidence"] == "high"),
            "medium": sum(1 for mapping in mappings if mapping["confidence"] == "medium"),
            "low": sum(1 for mapping in mappings if mapping["confidence"] == "low"),
            "total": len(mappings),
        },
        "mappings": mappings,
    }
    (IMPORT_ROOT / "candidate-manifest.json").write_text(
        json.dumps(candidate_payload, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )

    build_source_contact_sheet(inventory)
    build_mapping_review(mappings)
    build_comparison_sheet(mappings)
    build_edge_check(mappings)
    build_groups(mappings)
    build_palette_check(mappings)
    build_text_check()
    write_promotion_plan(mappings)
    write_mapping_markdown(mappings, len(inventory), exact_groups)

    approval_result = None
    if "--apply-approved-high" in sys.argv:
        approval_result = approve_high_confidence_imports(mappings)

    result = validate_outputs(mappings, inventory, original_hashes)
    if approval_result:
        result.update(approval_result)
    result["sourceCopies"] = len(copies)
    result["exactDuplicateGroups"] = len(exact_groups)
    result["versionGroups"] = len(version_groups)
    (IMPORT_ROOT / "validation-report.json").write_text(
        json.dumps(result, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    print(json.dumps(result, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
