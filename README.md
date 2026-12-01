# Gym Logbook

A training log for the iPhone: log sets, weights and reps, manage your split, and track your progress.
It's a web app (PWA) that installs to the home screen, works offline and keeps all data on the device.
The interface is in German.

## Features

- **Heute:** the next day of your split (rotation, as often as you want), other days, free workout, weekly stats
- **Training:** each set is prefilled with last time's numbers, so one tap logs it. Warm-up and drop sets,
  instant record detection (weight, e1RM, reps), add/swap/reorder exercises, notes. Survives closing the app.
- **Fortschritt:** chart per exercise (weight, e1RM, volume, reps), records, history,
  workouts per week, sets per muscle group, latest records
- **Verlauf:** all workouts by month, edit or delete
- **Splits:** 10 templates (full body, Upper/Lower, PPL, PPL+UL, Torso/Limbs, Arnold, Bro, Push/Pull, custom),
  freely editable with any number of days. Switching splits keeps your whole history.
- **Daten:** JSON backup (export/import, e.g. to iCloud Drive) and CSV export for analysis

## Install on the iPhone

1. Turn on GitHub Pages for this repo (Settings → Pages → Branch `main`, folder `/ (root)`).
2. Open `https://lukasull67.github.io/Gym_lockbook/` in **Safari**.
3. Tap **Teilen** → **Zum Home-Bildschirm**.

## Data model

All data is stored in the browser's IndexedDB on the device (`js/db.js`, `js/store.js`).

| Store | Contents |
|---|---|
| `exercises` | `id, name, muscles[], equipment, perSide, archived` |
| `splits` | `id, name, days[] → { id, name, items[] → { exerciseId, targetSets } }` |
| `workouts` | `id, date, splitId, dayId, dayName, durationMin, note` |
| `sets` | `id, workoutId, exerciseId, order, weight, reps, type (normal / warmup / drop)` |
| `bodyweight` | `id, date, kg` |
| `meta` | active split, running workout, last backup, … |

- Sets point to **exercises**, not to split days, so you can switch splits without losing progress.
- Derived values (e1RM by Epley, volume, records, sets per muscle) are **never stored**. They're computed
  from the raw sets in `js/analytics.js`.
- Dumbbell weights (`perSide`) are stored per dumbbell. For bodyweight exercises, `weight` is the added weight.

## Development

No build step, plain ES modules:

```bash
python3 -m http.server 8000
```

Then open `http://localhost:8000`. After changing app files, bump `CACHE` in `sw.js` so installed apps fetch the new version.
