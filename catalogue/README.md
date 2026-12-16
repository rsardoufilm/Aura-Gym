# The exercise catalogue

Every exercise WakeUp Muscle knows lives here, one file each, in plain JSON. The app is built from these files, so a fix merged here is in the next release for everyone.

Browse the list: `browse/`, one page per body part, each exercise with a link to its picture.

## What's where

| Path | What it holds |
| :--- | :--- |
| `exercises/<id>.json` | One exercise in English: name, body part, equipment, muscles, description, steps |
| `i18n/<lang>.json` | Translations: `{ "<id>": { "name", "description", "instructions" } }` |
| `media/still/<id>.webp`, `media/clip/<id>.mp4` | Local picture and animation assets (180 px). See `media/NOTICE.md` |
| `browse/` | Generated overview pages. Don't edit, they are rebuilt |

The `id` is the exercise's permanent number. Workouts, routines and records store it, so an `id` is never changed, reused or deleted. A duplicate is fixed by improving one entry, not by removing the other.

## Fixing an exercise

Open `exercises/<id>.json` (the browse pages link straight to it) and press the pencil on GitHub.

```json
{
  "id": "0025",
  "name": "barbell bench press",
  "bodyPart": "chest",
  "equipment": "barbell",
  "target": "pectorals",
  "secondaryMuscles": ["triceps", "shoulders"],
  "category": "strength",
  "description": "The classic flat-bench press. Builds the chest, front shoulders and triceps.",
  "instructions": [
    "Lie on a flat bench with your eyes under the bar and your feet flat on the floor.",
    "..."
  ]
}
