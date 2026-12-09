#!/usr/bin/env python3
"""Turn a photo into the responsive AVIF + WebP set the site uses.

    python3 scripts/optimize-photos.py shoot/interior.jpg --name era-interior
    python3 scripts/optimize-photos.py shoot/interior.jpg --name era-interior-tall --crop 0.35,0,0.75,1

Writes images/space/<name>-<width>.avif and .webp for every width up to the
source size, then prints a <picture> snippet to paste into a page. The crop is
left,top,right,bottom as fractions of the source, for art-directed versions
(a portrait card cut from a landscape photo, say).

Needs Pillow 11.3 or newer, which is the first release with AVIF built in.
"""

import argparse
from pathlib import Path

from PIL import Image, ImageCms, ImageOps

ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "images" / "space"
WIDTHS = [480, 800, 1200, 1600, 2000]
AVIF_QUALITY = 60
WEBP_QUALITY = 78


def load(path: Path) -> Image.Image:
    image = ImageOps.exif_transpose(Image.open(path))
    profile = image.info.get("icc_profile")
    if profile:
        # Browsers assume sRGB once the profile is stripped, so convert first.
        import io

        source = ImageCms.ImageCmsProfile(io.BytesIO(profile))
        if "srgb" not in ImageCms.getProfileDescription(source).lower():
            image = ImageCms.profileToProfile(image, source, ImageCms.createProfile("sRGB"), outputMode="RGB")
    return image.convert("RGB")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("source", type=Path)
    parser.add_argument("--name", required=True, help="output name without width or extension, e.g. era-interior")
    parser.add_argument("--crop", help="left,top,right,bottom as fractions of the source (0-1)")
    parser.add_argument("--widths", default=",".join(map(str, WIDTHS)), help="comma-separated output widths")
    args = parser.parse_args()

    image = load(args.source)
    if args.crop:
        left, top, right, bottom = (float(part) for part in args.crop.split(","))
        image = image.crop((round(left * image.width), round(top * image.height), round(right * image.width), round(bottom * image.height)))

    requested = sorted(int(width) for width in args.widths.split(","))
    widths = [width for width in requested if width < image.width]
    # Never upscale: the largest file is the source itself when it is smaller
    # than the biggest requested width.
    widths.append(min(image.width, requested[-1]))

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    total = 0
    for width in widths:
        height = round(image.height * width / image.width)
        resized = image if width == image.width else image.resize((width, height), Image.LANCZOS)
        for extension, options in (
            ("avif", {"format": "AVIF", "quality": AVIF_QUALITY, "speed": 3}),
            ("webp", {"format": "WEBP", "quality": WEBP_QUALITY, "method": 6}),
        ):
            target = OUT_DIR / f"{args.name}-{width}.{extension}"
            resized.save(target, **options)
            total += target.stat().st_size

    def srcset(extension: str) -> str:
        return ", ".join(f"images/space/{args.name}-{width}.{extension} {width}w" for width in widths)

    fallback = min(widths, key=lambda width: abs(width - 1200))
    full_height = round(image.height * widths[-1] / image.width)
    print(f"{args.name}: {len(widths) * 2} files, {total / 1024:.0f} KB, largest {widths[-1]}x{full_height}")
    print("<picture>")
    print(f'  <source type="image/avif" srcset="{srcset("avif")}" sizes="100vw">')
    print(
        f'  <img src="images/space/{args.name}-{fallback}.webp" srcset="{srcset("webp")}" sizes="100vw" '
        f'width="{widths[-1]}" height="{full_height}" loading="lazy" decoding="async" alt="">'
    )
    print("</picture>")


if __name__ == "__main__":
    main()
