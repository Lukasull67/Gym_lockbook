# Gym Logbook design system: "Glass"

Dark, Apple-style, iPhone first. Chosen by the user from `lookbook/apple.html` (option 3).
Tokens live in `css/app.css` (`:root`); `tokens.css` and `tokens.json` here are copies.

## Idea
A calm night-blue to petrol gradient, translucent cards on top, one floating glass bar
at the bottom. During a workout the same bar becomes the control: time, progress,
add exercise, "Fertig".

## Color
| Role | Token | Value |
|---|---|---|
| Backdrop | `--bg-image` | #15233a → #0c1420 → #0d1a1f → #163236 |
| Card / inner panel / selected | `--surface`, `--surface-2`, `--surface-3` | white at 8.5 %, 11 %, 20 % |
| Floating bar / sheet | `--bar-bg`, `--sheet-bg` | blurred, mostly opaque |
| Primary button | `--accent` on `--accent-ink` | #dcebfa on #0c1a2a |
| Links, icons, chart line | `--accent-text` | #9fd0ff |
| Completed set | `--success` | #8fe3cf |
| Record | `--gold` | #ffe08a |
| Destructive text | `--danger` | #ffb3ad |

One cool family (ice blue, mint). Gold is only for records, red only for destructive actions.
Never signal state by color alone: completed sets also lose their field background and records carry a trophy.

## Type
System font (SF Pro on iPhone). Sizes 12, 14, 17, 18, 20, 28, 34. Tabular figures for
weights, reps and time. Sentence case, no uppercase labels.

## Shape and spacing
Cards 28/26 px, tiles and inner panels 22/14 px, buttons, set fields and the bar are pills.
Spacing in 4 px steps (`--sp-*`). Screen margin 16 px, 12 px between cards.

## Rules
- Blur only on the floating bar, sheets, toasts and the status-bar strip. Cards are translucent without blur (performance).
- The backdrop is a fixed pseudo-element; `background-attachment: fixed` fails in iOS Safari.
- One primary button per screen.
- Tap targets at least 44 px, small visuals get an enlarged hit area.
- Text contrast at least 4.5:1, measured against the lightest part of the gradient.
- `prefers-reduced-transparency`: bar, sheets and toasts become solid (`--solid`).
- `prefers-contrast: more`: brighter secondary text and lines. `prefers-reduced-motion`: no movement.
- The workout bar replaces the tabs through `barFor()` in `js/core.js`; the house button in the header leads back to the tabs.
