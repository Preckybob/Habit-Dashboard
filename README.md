# Habit Dashboard

This repository is a static GitHub Pages dashboard. It reads [habits.csv](./habits.csv) and automatically loads [momentum-habits-2026-12-14-parameters.json](./momentum-habits-2026-12-14-parameters.json) when present. You can also upload [habit-parameters.example.json](./habit-parameters.example.json) manually.

## Publish on GitHub Pages

1. Push this repository to GitHub.
2. Open **Settings > Pages**.
3. Under **Build and deployment**, select **Deploy from a branch**.
4. Choose the main branch and `/ (root)`.
5. Open the Pages URL printed by GitHub.

GitHub Pages is public. Do not upload sensitive habit data to a public repository.

## Update habit data

Replace `habits.csv` in the repository with a full Momentum CSV export. The dashboard automatically uses habits from the CSV and the latest CSV date for period calculations.

## Habit schedules and categories

Parameters JSON uses weekday schedules to define when each habit counts. A missed day on an unplanned weekday is excluded from totals. Example:

```json
{
  "habitSchedules": [
    {"habit": "תפילין", "days": ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Sunday"]},
    {"habit": "1. שחרית", "days": ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]}
  ],
  "excludedHabits": [],
  "categories": [
    {"name": "Morning", "habits": ["1. שחרית"]}
  ]
}
```

Only dates matching a habit's planned weekday count toward completion, streaks, period comparisons, and charts. Habits in `excludedHabits` are removed from the dashboard. Habit names beginning with `!` automatically create a separate `!` category while remaining in All habits.

## Archives

Add dated CSV snapshots under `archives/` and list them in `archives/manifest.json`:

```json
{
  "files": ["2026-11.csv", "2026-12.csv"]
}
```

## Reflections

Use the Monthly reflections form or import a JSON/Markdown backup. Downloaded reflections stay outside the repository unless you choose to commit or publish them.
