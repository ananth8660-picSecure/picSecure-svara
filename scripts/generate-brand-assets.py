#!/usr/bin/env python3
"""Generate every Svara brand asset from the mark.

  branding/svara-crescents.svg  the Svara mark (written by tools/brand/svara_mark.py, which also writes the status-bar icon):
                           an S made of two voice crescents (one speaks, one listens), cyan → blue →
                           violet → pink, on a transparent background. Rendered to svara-crescents.png with
                             rsvg-convert -w 2048 -h 2048 branding/svara-crescents.svg -o branding/svara-crescents.png

Outputs (committed, so building the app needs no imaging libraries):
  branding/android/res/   adaptive launcher icon (white background, mark inside the 66 dp safe zone, monochrome
                          layer for Android 13 themed icons), legacy square/round icons, Android 12+ splash icon
                          (mark on the app's navy), splash layer-list
  branding/store/         Play Store 512 px icon (white)
  src/assets/brand/       in-app mark (webp, transparent), PWA icons (any + maskable), favicon
Requires: Pillow (developer machine only).
"""
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
MARK = ROOT / 'branding' / 'svara-crescents.png'
RES = ROOT / 'branding' / 'android' / 'res'
STORE = ROOT / 'branding' / 'store'
WEB = ROOT / 'src' / 'assets' / 'brand'
WHITE = (255, 255, 255, 255)
DENS = {'mdpi': 1, 'hdpi': 1.5, 'xhdpi': 2, 'xxhdpi': 3, 'xxxhdpi': 4}

_mark = Image.open(MARK).convert('RGBA')
_box = _mark.getbbox()
# The mark cropped to its own square (height is the long side), so "fraction" below means "mark height / canvas".
_side = max(_box[2] - _box[0], _box[3] - _box[1])
_cx, _cy = (_box[0] + _box[2]) / 2, (_box[1] + _box[3]) / 2
MARK_SQ = _mark.crop((round(_cx - _side / 2), round(_cy - _side / 2), round(_cx + _side / 2), round(_cy + _side / 2)))


def mark(size: int) -> Image.Image:
    return MARK_SQ.resize((size, size), Image.LANCZOS)


def mono(size: int) -> Image.Image:
    out = Image.new('RGBA', (size, size), (255, 255, 255, 0))
    out.putalpha(mark(size).getchannel('A'))
    return out


def tile(size: int, shape: str, colour=WHITE) -> Image.Image:
    img = Image.new('RGBA', (size, size), colour)
    if shape == 'square':
        return img
    m = Image.new('L', (size * 4, size * 4), 0)
    d = ImageDraw.Draw(m)
    if shape == 'circle':
        d.ellipse((0, 0, size * 4 - 1, size * 4 - 1), fill=255)
    else:
        d.rounded_rectangle((0, 0, size * 4 - 1, size * 4 - 1), radius=int(size * 4 * 0.225), fill=255)
    img.putalpha(m.resize((size, size), Image.LANCZOS))
    return img


def centred(canvas: int, art: Image.Image, fraction: float, base: Image.Image | None = None) -> Image.Image:
    out = base.copy() if base else Image.new('RGBA', (canvas, canvas), (0, 0, 0, 0))
    s = round(canvas * fraction)
    a = art.resize((s, s), Image.LANCZOS)
    out.alpha_composite(a, ((canvas - s) // 2, (canvas - s) // 2))
    return out


def save(img: Image.Image, path: Path, **kw):
    path.parent.mkdir(parents=True, exist_ok=True)
    img.save(path, optimize=True, **kw)


def main():
    m, mo = mark(1024), mono(1024)
    for dpi, k in DENS.items():
        legacy = round(48 * k)
        save(centred(legacy, m, 0.62, tile(legacy, 'rounded')), RES / f'mipmap-{dpi}' / 'ic_launcher.png')
        save(centred(legacy, m, 0.58, tile(legacy, 'circle')), RES / f'mipmap-{dpi}' / 'ic_launcher_round.png')
        layer = round(108 * k)
        # Adaptive icon: mark 56 dp tall (its corners stay inside the 66 dp safe circle) on the white layer.
        save(centred(layer, m, 56 / 108), RES / f'mipmap-{dpi}' / 'ic_launcher_foreground.png')
        save(centred(layer, mo, 52 / 108), RES / f'mipmap-{dpi}' / 'ic_launcher_monochrome.png')
        splash = round(288 * k)
        # Android 12+ splash icon (no icon background): inside the 192 dp circle of the 288 dp canvas.
        save(centred(splash, m, 0.5), RES / f'drawable-{dpi}' / 'svara_splash_icon.png')

    adaptive = '''<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@color/ic_launcher_background"/>
    <foreground android:drawable="@mipmap/ic_launcher_foreground"/>
    <monochrome android:drawable="@mipmap/ic_launcher_monochrome"/>
</adaptive-icon>
'''
    (RES / 'mipmap-anydpi-v26').mkdir(parents=True, exist_ok=True)
    for name in ('ic_launcher.xml', 'ic_launcher_round.xml'):
        (RES / 'mipmap-anydpi-v26' / name).write_text(adaptive)
    (RES / 'values').mkdir(parents=True, exist_ok=True)
    (RES / 'values' / 'ic_launcher_background.xml').write_text('''<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="ic_launcher_background">#FFFFFF</color>
</resources>
''')
    (RES / 'values' / 'svara_brand.xml').write_text('''<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="svara_splash_background">#060D1C</color>
</resources>
''')
    (RES / 'drawable').mkdir(parents=True, exist_ok=True)
    (RES / 'drawable' / 'splash.xml').write_text('''<?xml version="1.0" encoding="utf-8"?>
<!-- Window background behind the WebView while it loads: same colour and mark as the system splash. -->
<layer-list xmlns:android="http://schemas.android.com/apk/res/android">
    <item android:drawable="@color/svara_splash_background"/>
    <item android:gravity="center" android:width="192dp" android:height="192dp" android:drawable="@drawable/svara_splash_icon"/>
</layer-list>
''')

    save(centred(512, m, 0.6, tile(512, 'square')), STORE / 'svara-play-icon-512.png')
    save(m.resize((256, 256), Image.LANCZOS), WEB / 'svara-emblem-256.webp', quality=92, method=6)
    save(m.resize((96, 96), Image.LANCZOS), WEB / 'svara-emblem-96.webp', quality=92, method=6)
    for s in (192, 512):
        save(centred(s, m, 0.62, tile(s, 'rounded')), WEB / f'svara-icon-{s}.png')
        save(centred(s, m, 0.5, tile(s, 'square')), WEB / f'svara-icon-maskable-{s}.png')
    save(centred(64, m, 0.92), WEB / 'favicon-64.png')
    print('Brand assets generated from', MARK.relative_to(ROOT))


if __name__ == '__main__':
    main()
