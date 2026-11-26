# v7.8 UI overhaul (audit Phase 2)

Build
- Fixed 5 malformed wake-prefix regexes in `voice.service.ts` that stopped `ng build` from compiling.
- Fonts bundled locally (Inter, Noto Sans Telugu, Noto Sans Devanagari via @fontsource); Google Fonts import removed (works offline, no third-party call).
- Removed unused `@ionic/angular` and `ionicons`.

Navigation
- 5-tab bottom bar on phones (Assistant · Messages · Reminders · Recordings · Settings); grouped sidebar on wide screens.
- All 24 legacy routes still resolve: duplicates and unbuilt previews redirect to the screen that owns the feature.
- One-time onboarding (welcome → language → privacy → microphone → ready); Welcome and Sign-in removed from the menu.
- Localised page titles (`Reminders · Svara`).

Screens (each now its own lazy component; `screen.component.ts` removed)
- Assistant: real-logo orb, live mic level on desktop browsers, chat transcript, scrollable suggestion chips, Directions card. "Web preview" badge only on web.
- Messages & Calls: permission status per capability, re-checked on return from Android Settings; "Read SMS" removed; default-dialer status and button.
- Reminders: grouped Today/Tomorrow/Later/Past, bottom sheet with quick times, swipe-left to cancel, notification banner.
- Recordings: recorder + library in one screen, timer, duration, rename, share (download fallback), one shared player; dead `<audio>` element removed; delete errors handled.
- Settings: theme, app + voice language, speak replies, offline packs, opt-in command history toggle, Coming soon list, help/legal links, version.
- Activity: grouped by day with search; explains when history is off.
- Help: commands to try, troubleshooting, support.

System
- Whole UI translated: English, తెలుగు, हिन्दी (`core/ui-text.ts`).
- One design-token set for dark/light, one inline SVG icon set, safe-area padding, 12 px minimum text, in-app confirm dialog instead of `window.confirm`, light haptics.
- Single version constant (`core/version.ts`) shown everywhere.
- `SvaraAndroid` Capacitor plugin registered once (`core/android-bridge.ts`).
- Offline intents: "What time is it?", curly-apostrophe "today’s date" and Hindi "तारीख" now resolve.

Regression protection
- `scripts/test-ui-v80.mjs` (runs in `npm run verify:all`): full type-check, local fonts, single version, 5-tab IA + redirects, banned jargon/glyphs/confirm()/<audio>, EN/TE/HI key parity, single plugin registration, safe areas, 12 px minimum, recordings features, opt-in history, and chip → intent checks in all 3 languages.
- 5 older checks retargeted from the deleted monolith to the new components with the same assertions.

Not in this phase: new logo/adaptive icon/splash (Phase 1), legal text (Phase 3), encryption of recordings/history and Play Asset Delivery (Phase 4). Assistant replies from the voice engine are still English.
