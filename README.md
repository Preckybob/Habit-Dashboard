# Habit Dashboard

This repository is a static GitHub Pages dashboard. It reads [habits.csv](./habits.csv) and optional [habit-parameters.example.json](./habit-parameters.example.json).

## Publish on GitHub Pages

1. Push this repository to GitHub.
2. Open **Settings > Pages**.
3. Under **Build and deployment**, select **Deploy from a branch**.
4. Choose the main branch and `/ (root)`.
5. Open the Pages URL printed by GitHub.

GitHub Pages is public. Do not upload sensitive habit data to a public repository.

## Update habit data

Replace `habits.csv` in the repository with a full Momentum CSV export. The dashboard automatically uses habits from the CSV and the latest CSV date for period calculations.

## Planned exceptions

Upload the Parameters JSON button in the browser. Example:

```json
{
  "plannedExceptions": [
    {"habit": "תפילין", "date": "2026-12-19", "reason": "Not planned"}
  ],
  "categories": [
    {"name": "Morning", "habits": ["1. שחרית", "5 דקות לשחרית"]}
  ]
}
```

Only matching false rows are excluded. Habit names beginning with `!` automatically create a separate `!` category while remaining in All habits.

## Archives

Add dated CSV snapshots under `archives/` and list them in `archives/manifest.json`:

```json
{
  "files": ["2026-11.csv", "2026-12.csv"]
}
```

## Reflections

Use the Monthly reflections form or import a JSON/Markdown backup. Downloaded reflections stay outside the repository unless you choose to commit or publish them.
