# Gym Logbook

A training log for the iPhone: log sets, weights and reps, manage your split, and track your progress.
It's a web app (PWA) that installs to the home screen, works offline and keeps all data on the device.
The interface is in German.

## Features

- **Heute:** the next day of your split (rotation, as often as you want), other days, free workout, weekly stats
- **Training:** each set is prefilled with last time's numbers, so one tap logs it. Warm-up and drop sets,
  instant record detection (weight, e1RM, reps), add/swap/reorder exercises, notes. Survives closing the app.
- **Fortschritt:** chart per exercise (weight, e1RM, volume, reps), records, history,
  workouts per week, latest records
- **Muskeln (3D):** a figure you can turn. Muscles light up by sets in the last 7 days (full at 10+).
  Tap a muscle to see its sets, last training and exercises
- **Ausführung (3D):** a figure performs the exercise with its equipment, the trained muscles light up, plus one
  technique hint. For all 49 built-in exercises; own exercises are matched by name (e.g. "Bulgarian Split Squat")
- **Scheiben (3D):** barbell exercises show which plates go on each side for the next set. Bar weight per exercise
- **Records:** a golden dumbbell appears for a moment when you set a new record
- **Aufwärmsätze:** one tap adds warm-up sets calculated from today's working weight (50 % × 8, 75 % × 4; barbell from
  100 kg: 40 / 60 / 80 %). Offered on the first exercise per muscle, in the menu for all others
- **Supersätze:** join neighbouring exercises in the workout, plan or split. The app shows whose turn it is after each set
- **Leichte Woche:** 7 days with about 10 % less weight and half the sets. Suggested when two or more exercises stall.
  These workouts don't lower your strength level
- **Rückblick:** after each workout a figure with the trained muscles, records and a comparison with last time,
  plus a picture to share
- **Körpergewicht:** curve, 7-day average, and strength relative to bodyweight (also as a chart per exercise)
- **Plan mode (optional):** plan a workout for today or a later day, starting from a split day, a past workout
  or an empty plan. Choose exercises, sets and target weight/reps, then start it with one tap from the home screen.
- **Set recommendations:** targets for every set, adjusted live after each finished set (see below)
- **Verlauf:** all workouts by month, edit or delete. **Nachtragen** logs a past workout with date, time and duration.
  Editing lets you change date and duration. If you forget to tap Fertig, the app asks for the real duration.
- **Splits:** 10 templates (full body, Upper/Lower, PPL, PPL+UL, Torso/Limbs, Arnold, Bro, Push/Pull, custom),
  freely editable with any number of days. Switching splits keeps your whole history.
- **Automatische Sicherung:** after every change the app commits the whole logbook to a private GitHub repo of yours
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
- **Light week:** weight about −10 %, same reps (bodyweight: 70 % of the reps), half the sets, no adjustment after sets.
  Afterwards the plateau count starts again.
- **After each set:** the set is compared with its target, and the remaining sets are rescaled. The optional reserve
  tap (0 / 1 / 2 / 3+) makes this much more precise: 90×10 with 3+ left means you're strong today.
- **Insights:** each exercise's progress page shows next time's targets, strength level, trend, rep range and
  data basis.
- **Default weight steps:** Kurzhantel 2 kg, everything else 2.5 kg. Bodyweight exercises add reps until the top of
  the range, then extra weight. Warm-up sets are ignored.
- **Science basis:** training close to failure (≈0–3 reps in reserve) is effective for hypertrophy, and RIR-based
  autoregulation (Helms et al. 2016) adapts load to daily form. Epley is less accurate above ~12 reps, which is why
  the targets are shown as ranges and stay conservative while there's little data.

## Automatic backup

iOS deletes all app data when the home screen icon is removed, so set this up once under
**Mehr → Automatische Sicherung**: create a private repo, create a fine-grained token with
*Contents: Read and write* for that repo only, and paste both into the app.

- Runs about a second after each change. Offline changes are uploaded at the next start or when you're back online.
- Every backup is a commit of `gym-logbook.json`, so older versions stay in the repo history.
- After a reinstall, connect again and choose **Sicherung laden**. A fresh install never overwrites an existing backup on its own.
- The token stays in the device's IndexedDB and is never part of a backup. Public repos are refused.
- A running workout is saved to the backup once you tap **Fertig**.

Code: `js/cloud.js`.

## 3D figure

- `js/3d/stage.js`: small WebGL2 renderer without a library. It only draws while something moves, to save battery.
- `js/3d/skeleton.js`: 13 bones per body half, skin weights, and the maths that turns a pose into bone moves.
- `js/3d/moves.js`: start and end pose, equipment, viewing angle and hint per exercise. Add new exercises here.
- `js/3d/gear.js`: bars, plates, dumbbells, benches, cables.
- `js/body3d.js` (muscle figure), `js/figure.js` (exercise figure), `js/iron.js` (barbell, record animation).
- `js/plates.js`: plate calculation. `js/training.js`: warm-ups and supersets. `js/deload.js`: light week. `js/views/demo.js`: the sheets for exercise and plates.
- `js/views/muscles.js`: the tab with figure, details and list. The list works without WebGL2 as well.
- `models/body.bin` (~430 KB): half a body, mirrored by the app. Cached with the app, so it works offline.
- `tools/build-body.mjs`: rebuilds the model from the original files and documents the file format.

The model is based on [Z-Anatomy](https://www.z-anatomy.com) and BodyParts3D and is licensed under
**CC BY-SA 4.0**, see [models/LICENSE.md](models/LICENSE.md). Keep the credit in the app when you share it.

## Data model

All data is stored in the browser's IndexedDB on the device (`js/db.js`, `js/store.js`).

| Store | Contents |
|---|---|
| `exercises` | `id, name, muscles[], equipment, perSide, increment, repMin, repMax, archived` |
| `splits` | `id, name, days[] → { id, name, items[] → { exerciseId, targetSets, ss (optional) } }` |
| `workouts` | `id, date, splitId, dayId, dayName, durationMin, note, deload (optional)` |
| `sets` | `id, workoutId, exerciseId, order, weight, reps, type (normal / warmup / drop), rir, ss (both optional)` |
| `plans` | `id, date, name, splitId, dayId, light, exercises[] → { exerciseId, ss, sets[] → { type, weight, reps } }` |
| `bodyweight` | `id, date, kg` |
| `meta` | active split, running workout, backup connection (`cloud`, never exported), … |

- Neighbouring exercises with the same `ss` id form a superset.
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
