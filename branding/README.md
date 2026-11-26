# Svara brand assets

The Svara mark is an **S made of two voice crescents** — one speaks, one listens — in a cyan → blue → violet → pink
gradient. `tools/brand/svara_mark.py` writes it (`svara-crescents.svg`, transparent) and the single-colour status-bar
icon from the same geometry. Every other icon is generated from the rendered mark:

```
python3 tools/brand/svara_mark.py
rsvg-convert -w 2048 -h 2048 branding/svara-crescents.svg -o branding/svara-crescents.png
pip install pillow
python3 scripts/generate-brand-assets.py
```

Outputs (committed; building the app needs no imaging libraries):

- `android/res/` — adaptive icon (white background, mark inside the 66 dp safe zone, monochrome layer for Android 13
  themed icons), legacy square/round icons, Android 12+ splash icon (mark on the app's navy), `splash.xml`.
  `npm run android:prepare` installs them.
- `store/svara-play-icon-512.png` — Play Console icon (also the Windows app icon).
- `../src/assets/brand/` — in-app mark (webp), PWA icons, favicon.
