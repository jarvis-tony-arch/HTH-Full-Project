"""Draws the legacy PNG launcher icons (Android < 8 and some launchers).

Android 8+ uses the adaptive icon in res/mipmap-anydpi-v26 (vector drawables
with the same shapes as below). Run from mobile/:  py -3.11 tool/make_launcher_icon.py
Needs Pillow.
"""
from pathlib import Path

from PIL import Image, ImageDraw

NAVY, CREAM, CORAL = (20, 33, 61), (251, 245, 234), (232, 99, 74)
RES = Path(__file__).resolve().parent.parent / "android" / "app" / "src" / "main" / "res"
SIZES = {"mdpi": 48, "hdpi": 72, "xhdpi": 96, "xxhdpi": 144, "xxxhdpi": 192}
BIG = 1024  # draw large, then downscale for smooth edges


def draw() -> Image.Image:
    # The visible legacy icon shows the middle 72 units of the 108-unit adaptive canvas.
    k = BIG / 72.0
    p = lambda x, y: ((x - 18) * k, (y - 18) * k)  # noqa: E731
    img = Image.new("RGBA", (BIG, BIG), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.rounded_rectangle((0, 0, BIG - 1, BIG - 1), radius=int(BIG * 0.22), fill=NAVY)
    d.rounded_rectangle((*p(30, 29), *p(78, 67)), radius=int(11 * k), fill=CREAM)
    d.polygon([p(38, 62), p(35, 79), p(54, 66)], fill=CREAM)
    w = int(6.5 * k)
    pts = [p(41, 48), p(50, 57), p(67, 40)]
    d.line(pts, fill=CORAL, width=w, joint="curve")
    for x, y in (pts[0], pts[2]):  # round caps
        d.ellipse((x - w / 2, y - w / 2, x + w / 2, y + w / 2), fill=CORAL)
    return img


def main():
    big = draw()
    for density, size in SIZES.items():
        out = RES / f"mipmap-{density}" / "ic_launcher.png"
        big.resize((size, size), Image.LANCZOS).save(out)
        print(out.relative_to(RES), size)


if __name__ == "__main__":
    main()
