# Design System — WASTE × جذور (Juthoor)

Owner: **FE**. BE only needs §5 (language and number rules for generated text).

Logo: `docs/assets/juthoor-logo.png` (cream mark on deep green). Ask the restaurant for an SVG; until then use the PNG inside a rounded green tile.

## 1. Color

Sampled from the logo: green `#164432`, cream `#D8C69C`.

### Brand
| Token | Hex | Use |
|---|---|---|
| `green-950` | `#0B241A` | Text on cream, darkest surfaces |
| `green-900` | `#0F3326` | Sidebar background, hover on primary |
| `green-800` | `#164432` | **Primary**: brand, primary buttons, active nav, header |
| `green-700` | `#1F5A43` | Primary hover on light backgrounds |
| `green-600` | `#2A7357` | Links, focus ring |
| `green-100` | `#DDEAE2` | Selected rows, subtle fills |
| `green-50`  | `#EFF5F1` | Section backgrounds |
| `cream-600` | `#B89B5E` | Accent text/icons on light backgrounds (passes contrast at 18px+ bold only) |
| `cream-500` | `#D8C69C` | **Accent**: logo color, highlights, chips on green, active tab indicator |
| `cream-300` | `#E8DCBF` | Borders on cream surfaces |
| `cream-100` | `#F5EFE1` | Cards on the page background, kitchen screen background |
| `cream-50`  | `#FAF7F0` | **App background** |

### Neutral
| Token | Hex | Use |
|---|---|---|
| `ink` | `#1C2420` | Body text |
| `muted` | `#5B6660` | Secondary text, axis labels |
| `border` | `#E2DDD0` | Card and input borders |
| `surface` | `#FFFFFF` | Cards, inputs |

### Semantic
| Token | Hex | Use |
|---|---|---|
| `success` | `#2E7D4F` | Good delta, status ok |
| `warning` | `#C98A1B` | Watch, expiring, medium severity |
| `danger`  | `#B3261E` | Alert, expired, high severity, loss |
| `info`    | `#2D6A8E` | Neutral notices, forecast lines |

Cream text on green (`#D8C69C` on `#164432`) has strong contrast and is the signature combination: use it for the header, the sidebar, and hero KPI cards. Never put cream text on white.

### Chart palette (categorical, in this order)
`#164432` green · `#C0603B` terracotta · `#B89B5E` wheat · `#4F7CA8` slate blue · `#7A8B3A` olive · `#7D4E6E` plum · `#8C8C8C` gray ("other").
- Expected vs actual: expected = `muted` dashed line, actual = `green-800` solid, waste = `danger` bars.
- Predicted vs actual: predicted = `info` with a light band for the range, actual = `green-800`.
- Never encode meaning by color alone: add labels or icons.

### Delta polarity
A KPI delta is colored by whether it is **good**, not by its sign: waste cost −12% is `success`; sales −12% is `danger`. Each KPI declares `polarity: "lower_is_better" | "higher_is_better"`.

## 2. Typography

| Role | Font | Notes |
|---|---|---|
| UI + body (AR and EN) | **IBM Plex Sans Arabic** (400/500/600/700) | Covers Arabic and Latin; one family for both languages |
| Brand display (EN only) | **Cormorant Garamond** 600 | Echoes the logo's "CAFÉ & PIZZERIA"; login/hero/titles only, never body text |
| Numbers | Plex with `font-variant-numeric: tabular-nums` | Aligned columns in tables and KPIs |

Scale (rem): 0.75 caption · 0.875 small · 1 body · 1.125 lead · 1.25 h4 · 1.5 h3 · 1.875 h2 · 2.25 h1 · 3 KPI hero. Arabic line-height 1.7, English 1.5.

Load from Google Fonts with `display=swap`; preconnect.

## 3. Layout and components

- Radius: `8px` inputs/buttons, `14px` cards, `20px` hero cards. Shadows: soft only (`0 1px 2px rgb(0 0 0 / 0.06)`).
- Spacing on a 4px grid. Page padding 16px mobile, 24–32px desktop. Max content width 1280px.
- **Manager layout (desktop)**: green sidebar on the inline-start side (right in Arabic) with cream icons and labels; top bar with period picker, language toggle (ع / EN), role switch.
- **Manager layout (mobile)**: top bar + hamburger drawer.
- **Kitchen layout (phone/tablet)**: cream background, bottom tab bar (Log waste · Scale · Expiring), buttons ≥ 56px tall, one-handed, no tables.
- Core shared components: `KpiCard`, `Money`, `Qty`, `DeltaBadge`, `StatusBadge`, `SeverityBadge`, `PeriodPicker`, `LangToggle`, `RoleSwitch`, `EmptyState`, `ErrorState`, `Skeleton`, `SourceChip` (advisor sources), `ChartCard`.
- Every data view has loading (skeleton), empty, and error states.
- Icons: `lucide-react`. Direction-implying icons (arrows, chevrons, "back") flip in RTL with `rtl:-scale-x-100`.

## 4. RTL and bilingual rules

- Arabic is the default. `<html lang="ar" dir="rtl">`; switching to English sets `lang="en" dir="ltr"`. Persist in `localStorage`.
- Use **logical** Tailwind utilities only: `ms-*`, `me-*`, `ps-*`, `pe-*`, `start-*`, `end-*`, `text-start`, `text-end`, `border-s`, `rounded-s`. Never `ml-*`, `mr-*`, `left-*`, `right-*`, `text-left`, `text-right` for layout.
- Charts in RTL: mirror the x-axis (`reversed`) and put the y-axis on the right (`orientation="right"`) so time reads right-to-left with the rest of the page.
- Every string comes from `i18n/ar.json` and `i18n/en.json`. No hard-coded user-facing text. API `LocalizedText` is rendered by picking `[lang]`.
- Mixed text (Arabic sentence with an English term or number) is fine; wrap isolated LTR fragments like `ESP32` or `12:00–15:00` in `<bdi>` when they sit next to punctuation.

## 5. Numbers, money, dates (both lanes)

- **Digits are Western (0–9) in both languages**, including Arabic text generated by BE. In JS use `Intl.NumberFormat(locale, { numberingSystem: "latn" })`.
- Money: `₪ 1,234.50` in English and `1,234.50 ₪` in Arabic (let `Intl` with `currency: "ILS"` handle placement). Hide decimals for values ≥ 1,000 in KPI cards.
- Percent: API sends `0.28`; display `28%`. One decimal only below 10%.
- Quantities: value + unit label from i18n (`kg` → "كغ" / "kg", `l` → "لتر" / "L", `pcs` → "قطعة" / "pcs").
- Dates: `7 Dec` / `7 ديسمبر`; weekdays in full in charts by weekday. Week starts on **Sunday**; weekend is **Friday–Saturday**.

## 6. Voice and copy

- Plain, short, money-first: "خسرت 420 ₪ على الموزاريلا هالأسبوع" beats "Mozzarella waste metrics increased".
- Say "likely" / "مرجّح" for causes. Never blame staff by name.
- Buttons are verbs: "سجّل هدر", "Log waste", "جرّب السيناريو", "Run scenario".

## 7. PWA and iPhone

- Manifest: `name` "WASTE · جذور", `short_name` "WASTE", `display: "standalone"`, `theme_color: "#164432"`, `background_color: "#164432"`, `start_url: "/"`, `dir: "rtl"`, `lang: "ar"`.
- Icons: 192, 512, maskable 512, and `apple-touch-icon` 180×180 (logo on green, no transparency).
- `<meta name="apple-mobile-web-app-capable" content="yes">`, `apple-mobile-web-app-status-bar-style` = `black-translucent`, `apple-mobile-web-app-title` = "WASTE".
- Respect safe areas: `padding-bottom: env(safe-area-inset-bottom)` on the bottom tab bar; `viewport-fit=cover`.
- In iOS Safari when not installed, show a dismissible hint: "اضغط مشاركة ثم «إضافة إلى الشاشة الرئيسية»".
