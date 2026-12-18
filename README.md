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
- **Plan mode (optional):** plan a workout for today or a later day, starting from a split day, a past workout
  or an empty plan. Choose exercises, sets and target weight/reps, then start it with one tap from the home screen.
- **Set recommendations:** targets for every set, adjusted live after each finished set (see below)
- **Verlauf:** all workouts by month, edit or delete. **Nachtragen** logs a past workout with date, time and duration.
  Editing lets you change date and duration. If you forget to tap Fertig, the app asks for the real duration.
- **Splits:** 10 templates (full body, Upper/Lower, PPL, PPL+UL, Torso/Limbs, Arnold, Bro, Push/Pull, custom),
  freely editable with any number of days. Switching splits keeps your whole history.
- **Daten:** JSON backup (export/import, e.g. to iCloud Drive) and CSV export for analysis

## Install on the iPhone

1. Turn on GitHub Pages for this repo (Settings → Pages → Branch `main`, folder `/ (root)`).
2. Open `https://lukasull67.github.io/Gym_lockbook/` in **Safari**.
3. Tap **Teilen** → **Zum Home-Bildschirm**.

## Recommendations

`js/recommend.js` uses a small strength model instead of a fixed "+1 rep" rule.

- **Strength level:** each set becomes an estimated 1RM (Epley) that counts the reps left in reserve. Sets without a
  reserve value are treated as 1 rep short of failure. The level is the best of your last session and a weighted
  average of the last three, so one bad day doesn't pull your targets down.
- **Progression:** your own trend per session, from a regression over recent sessions, clamped to 0.5–3 %. With fewer
  than 4 sessions it assumes 1.5 %. No progression after a 10+ day break or on a plateau.
- **Breaks:** 10–21 days off holds your level. After 3 weeks the targets drop gradually, by up to 8 %.
- **Targets:** the reps you can do with 1 rep in reserve. If that's above your rep range, the weight goes up by one
  step and the reps are predicted for the new weight (e.g. 75×10 → 77.5×9). If it's below the range, the weight goes
  down. Later sets follow your personal fatigue curve, learned from how much you usually drop from set to set.
- **Rep range:** set per exercise, along with the weight step. Otherwise it's inferred from your history if you clearly
  train outside 6–10 (e.g. ~14 reps → 12–16), and it's 6–10 if not.
- **Plateau:** no new best in 4 sessions brings a hint to deload or change the rep range.
- **After each set:** the set is compared with its target, and the remaining sets are rescaled. The optional reserve
  tap (0 / 1 / 2 / 3+) makes this much more precise: 90×10 with 3+ left means you're strong today.
- **Insights:** each exercise's progress page shows next time's targets, strength level, trend, rep range and
  data basis.
- **Default weight steps:** Kurzhantel 2 kg, everything else 2.5 kg. Bodyweight exercises add reps until the top of
  the range, then extra weight. Warm-up sets are ignored.
- **Science basis:** training close to failure (≈0–3 reps in reserve) is effective for hypertrophy, and RIR-based
  autoregulation (Helms et al. 2016) adapts load to daily form. Epley is less accurate above ~12 reps, which is why
  the targets are shown as ranges and stay conservative while there's little data.

## Data model

All data is stored in the browser's IndexedDB on the device (`js/db.js`, `js/store.js`).

| Store | Contents |
|---|---|
| `exercises` | `id, name, muscles[], equipment, perSide, increment, repMin, repMax, archived` |
| `splits` | `id, name, days[] → { id, name, items[] → { exerciseId, targetSets } }` |
| `workouts` | `id, date, splitId, dayId, dayName, durationMin, note` |
| `sets` | `id, workoutId, exerciseId, order, weight, reps, type (normal / warmup / drop), rir (optional)` |
| `plans` | `id, date, name, splitId, dayId, exercises[] → { exerciseId, sets[] → { type, weight, reps } }` |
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
