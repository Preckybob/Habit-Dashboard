# Habit Dashboard: Build Specification

For the developer or AI coding the site · Owner: Ariel (Ari) Preciado · December 30, 2026

## 1. Purpose

Ari records daily habits in an app called Just Habits. This website reads the files that app exports and shows Ari how he is doing: where he needs to grow, which habits are ready to become harder, and which habits have stopped. The goal is steady growth, not perfection. The site is built around the Jewish calendar and also offers the Gregorian calendar. Ari never records or edits anything on the site itself.

## 2. Words used in this document

- **Code:** one capital letter and three digits, such as A002. It identifies a habit and its level.
- **Level:** the letter. A is the first version of a habit and B is a harder version of the same habit.
- **Habit number:** the three digits. A010 and B010 are two levels of habit 010.
- **Counting level:** the lowest level active on a date. It is the one included in scores.
- **Trial level:** a higher level active at the same time as a lower one.
- **Category:** an optional group of related habits. Most habits have none.
- **Required day:** a day on which Ari is expected to do a habit.
- **Score:** required days on which the habit was done, divided by all required days, as a percentage. There is no point system.

## 3. How to build it

Build a static website with HTML, CSS and JavaScript, with no framework, server or database. Draw graphs with Chart.js. Calculate Jewish dates with `@hebcal/core`. Fix the version number of each library.

Ari will code in VS Code, store the project on GitHub and publish it with GitHub Pages. There is no sign-in, so the data is public.

A web page cannot see which files are in a folder. Set up a GitHub Action (an automatic task that runs when files are uploaded) that writes `data/index.json` and then publishes the site. In GitHub Pages settings, choose “GitHub Actions” as the source. `index.json` is a list of the export file names, such as `["momentum-habits-2026-12-29.csv"]`.

The site must work well on phones, tablets and computers.

## 4. The four data files

All are comma-separated (CSV) files saved as UTF-8, so Hebrew displays correctly. The site only reads them.

```text
data/
  habit_parameters.csv     the rules for each habit (Ari edits)
  categories.csv           category names (Ari edits)
  holidays.csv             holidays and excused days (Ari edits)
  exports/                 files exported from Just Habits (Ari adds)
    momentum-habits-2026-12-29.csv
```

### File 1: the Just Habits exports

Each file name ends with the export date. These are real lines:

```csv
Habit Name,Emoji,Date,Completed,Count
קום כאריA001  VAMOS!!,custom:habit_outdoors,2026-12-12,false,0
קום כאריA001  VAMOS!!,custom:habit_outdoors,2026-12-14,true,1
A002 תפילין,custom:habit_gratitude,2026-11-30,true,1
```

- **Habit Name:** take only the code from it and ignore all other text. The text of a name sometimes changes. The code does not.
- **Emoji:** ignore.
- **Date:** year-month-day.
- **Completed:** true or false, in any capitalization.
- **Count:** used only for sleep, where it is the number of hours.

The code may appear anywhere in the name:

```javascript
function parseCode(habitName) {
  const match = habitName.match(/[A-Z]\d{3}(?!\d)/);
  return match ? match[0] : null; // "A002 תפילין" gives "A002"
}
```

Read every export. If two files have the same code on the same date, use the file with the later export date. Show a warning listing names with no code, and codes that are not in the parameters file.

### File 2: habit_parameters.csv

One row for each level of each habit. These are real lines:

```csv
code,name,category,type,days,yom_tov,chol_hamoed,log_offset,start_date,end_date,ready_score
A002,תפילין,1,check,123456,no,no,0,2026-11-11,,90
A006,קריאת שמע על המטה,1,check,1234567,yes,yes,-1,2026-11-20,,90
A007,5 דקות לשחרית,,check,1234567,yes,yes,0,2026-12-03,2026-12-09,90
A012,Sleep,,hours,1234567,yes,yes,-1,2026-12-15,,
```

- **code:** connects the row to the exports.
- **name:** the name the site displays. Never take the displayed name from an export.
- **category:** a number from categories.csv. It is usually blank, which means the habit has no category.
- **type:** `check` for done or not done, `hours` for sleep.
- **days:** required weekdays. 1 is Sunday and 7 is Shabbat, so 123456 means every day except Shabbat.
- **yom_tov:** yes if required on Yom Tov, otherwise no.
- **chol_hamoed:** yes if required on Chol HaMoed, otherwise no.
- **log_offset:** 0 if a record belongs to its own date, -1 if it belongs to the day before.
- **start_date and end_date:** first and last day the row applies, year-month-day. A blank end_date means it still applies.
- **ready_score:** score needed before the next level is suggested. Blank means 90. Sleep leaves it blank.

When a rule changes, Ari does not edit the old row. He gives it an end date and adds a new row with the same code starting the next day, so earlier scores do not change.

### File 3: categories.csv

Two columns, a category number and its name. The current file is:

```csv
category,name
1,Tefilah
```

### File 4: holidays.csv

These are real lines:

```csv
Subject,Start Date,Type
Pesach I,4/22/2027,1
Pesach III (CH’’M),4/24/2027,0
```

Dates are month/day/year. Ignore any other columns. Type is read as text:

- **0:** Chol HaMoed. Each habit’s chol_hamoed rule applies.
- **1:** Yom Tov. Each habit’s yom_tov rule applies.
- **2:** excused (sickness or travel). No habit is required.
- **Blank:** an ordinary day. Blank is not the same as 0.

If one date has several lines, 2 wins over 1, and 1 wins over 0. Do not add holidays that are not in this file. Shabbat does not need to be listed. If the file has nothing for a Jewish year being shown, display a warning.

### Reading the files safely

- Use a real CSV reader, since a name may contain a comma. Ignore a byte-order mark and blank lines.
- A spreadsheet program may rewrite dates. If a date, code or yes/no value is not in the format above, show an error naming the file and line.
- Warn if one export uses the same code for two names, or if two parameter rows with the same code cover the same date.
- If a code has several rows, show the name from the row with the latest start date.
- “Today” is the date on the viewer’s device. Do date arithmetic in UTC so that clock changes cannot shift a day.

### When something is wrong

One bad line or file must never stop the site. Skip it, keep going, and list it in a warning panel with the file, line and reason.

| Problem                                                   | What the site does                                                 |
| --------------------------------------------------------- | ------------------------------------------------------------------ |
| Habit name with no code, or a lowercase one such as a002  | Leaves it out of all scores and lists the name                     |
| Two codes in one name                                     | Uses the first and warns                                           |
| Code in an export but not in the parameters file          | Leaves it out and warns                                            |
| Code in the parameters file with no export records at all | Shows “No data”, never missed or Dead, and leaves it out of scores |
| Blank or invalid code, days, start_date or yes/no value   | Skips that parameter row and warns                                 |
| Export record with a missing Completed value              | Treats it as not done                                              |
| Sleep Count that is not a number                          | Treats the night as not recorded                                   |
| Export file name without a date                           | Skips the file and warns                                           |
| No usable exports, or no parameters file                  | Shows “No data yet” with what is missing, and calculates nothing   |
| Missing categories file                                   | Shows all habits without categories                                |
| Missing holidays file                                     | Calculates with ordinary days and shows a clear warning            |
| Selected period has no data                               | Shows “Not enough data yet”                                        |

## 5. How scores are calculated

- **Which day a record belongs to:** add log_offset to its date. Do not adjust for sunset.
- **Data through:** the day before the latest export date. Score nothing after it. Show “Data through” and this date on every page.
- **Required day:** the date is inside the row’s dates, the weekday is listed in days, the date is not type 2, and on Yom Tov or Chol HaMoed the matching rule is yes.
- **Score:** done required days divided by all required days. A required day with no record is missed. With no required days, show a dash. A check on a day that was not required shows as a dot and does not change the score.
- **Category and overall scores:** add all done required days, then divide by all required days. Leave out sleep and trial levels. Do not count “perfect days”.

## 6. Level B: how a harder habit begins

### The idea

When Ari is strong at level A, he tries level B for 30 days. During the trial he does and checks both. A still counts in his scores, and B is measured separately. If B works, he stops counting A and B becomes the new starting point.

The site never starts, passes or stops a trial. Ari does, by editing files. The site notices what the files say.

### What Ari changes in each file

| File                    | To start                   | To pass                            | To stop                            |
| ----------------------- | -------------------------- | ---------------------------------- | ---------------------------------- |
| habit_parameters.csv    | Add a B row                | Give the A row an end date         | Give the B row an end date         |
| Just Habits and exports | Add the B habit in the app | Export, then remove A from the app | Export, then remove B from the app |
| categories.csv          | No change                  | No change                          | No change                          |
| holidays.csv            | No change                  | No change                          | No change                          |

### Example: starting

Habit 010 is Oud. Ari wants B to be 20 minutes, starting January 10, 2027. He adds the second line below and leaves the first one unchanged:

```csv
A010,Oud,,check,123456,no,yes,0,2026-11-22,,90
B010,Oud 20 minutes,,check,123456,no,yes,0,2027-01-10,,90
```

In Just Habits he adds a habit whose name contains B010. The B row may have its own name, days, holiday rules and ready_score.

### During the trial

Two rows with habit number 010 are now active, so the site treats B010 as a trial. January 10 is day 1 and February 8 is day 30. Show “Day 11 of 30” (using Data through), both scores, and the word “Trial”. Only A010 counts in category and overall scores.

### After day 30

Show “Ready for your decision” and these numbers. The site does not decide pass or fail.

- A’s score during the 30 trial days, beside its score during the 30 days before the trial.
- B’s score for days 1 to 15, beside its score for days 16 to 30. B does not need to reach 90.

Until Ari gives one row an end date, keep treating B as a trial. He may also end a trial before day 30.

### Passing

Ari sets the A row’s end date, for example February 8:

```csv
A010,Oud,,check,123456,no,yes,0,2026-11-22,2027-02-08,90
```

From February 9, B010 counts. Earlier dates still count A010. B’s trial results stay in its history. Before level C can be suggested, B must reach its own ready_score over 30 days that all come after A ended.

### Stopping and trying again

Ari sets the B row’s end date and continues with A. To try again, he adds a new B010 row with a new start date and adds the habit in the app again:

```csv
B010,Oud 20 minutes,,check,123456,no,yes,0,2027-01-10,2027-02-08,90
B010,Oud 20 minutes,,check,123456,no,yes,0,2027-04-04,,90
```

The habit’s ladder shows the first attempt as a faded step, “B, try 1: January 10 to February 8, stopped”, and the new one as a dotted step, “B, try 2”. Tapping either shows its score. The graph marks the dates of each try.

## 7. Bells and status

Each habit number has one status. Check them in this order.

1. **Retired:** every row has ended. Show it in the Dead section, labeled “Retired”.
2. **Dead:** the last 10 required days of the counting level were all missed. Show it in the Dead section. It returns when checked again, and its misses count in scores until retired.
3. **Green bell, “Ready”:** no trial is running, the counting level began at least 30 days ago, and its score over the last 30 days reaches ready_score.
4. **Amber bell, “Attention”:** the score over the last 30 days is below 70, or at least 10 percentage points below the 30 days before. Each 30 days used needs at least 5 required days. If both apply, show “Below 70%”. Beside it show the fixed label “Below 70%” or “Down 12 points”, with the real number.
5. **Blue bell, “Steady”:** everything else. A habit with a trial also shows “Trial”.

A habit whose first row starts after Data through shows “New”. “Last 30 days” always ends on Data through.

## 8. Time periods

Graphs on the habit, category and Sleep pages have one period picker and a Jewish/Gregorian switch. The choice stays when moving between pages. Arrows move back one period at a time. Home and Patterns have their own fixed ranges, described below.

Periods count backward from today (the day the site is opened) and include today. Days after Data through stay blank.

- **Week:** the last 7 days.
- **14 days:** the last 14 days.
- **Month:** the past one month.
- **Quarter:** the past three months.
- **Semester:** the past six months.
- **Year:** the past year.
- **Year to date (YTD):** from 1 Tishrei, or January 1 in Gregorian mode, through today.

Months and years follow the chosen calendar. A period starts the day after the same date one month (or three months, six months or one year) earlier. If that date does not exist, use the last day of that month. In a Jewish leap year, Adar I and Adar II each count as a month. The single Adar of a regular year matches Adar II.

## 9. Graph views

- **Raw (default for a single habit):** a running count starting at 0 at the left edge. It goes up 1 when done, down 1 when missed and stays level on days not required. For a group of habits, it is each day’s score joined by straight lines.
- **Daily (default for a category or all habits):** each day’s score joined by a smooth line without dots, never below 0 or above 100. Use Chart.js monotone smoothing. A single habit is either 0 or 100 each day. Skip days with nothing required.
- **Trend:** for each day, the score of the 7 days ending that day. Leave a gap if none were required.

Shabbat, Yom Tov, Chol HaMoed and excused days have pale background colors, and tapping one says what it is. Yom Tov color wins over Shabbat. Shabbat color wins over Chol HaMoed.

## 10. Pages

The pages are Home, Habits, Compare, Patterns and Sleep. The menu is at the bottom on phones and at the top on computers.

### Home

Shows the last 28 days of the most recently finished month in the selected calendar:

- Overall score and graph.
- A card for each category. Habits without a category get no category card.
- Lists of habits that are Ready, habits needing Attention (with the label) and trials in progress.

### Habits

Categories come first, each with its habits. Habits without a category follow under “Other habits”. Sleep is not listed. Each card shows the name, level letter, score for the selected period (this page has the period picker) and bell with its word. A closed Dead section at the bottom opens when tapped.

Tapping a habit opens its page: its graph, and a ladder of its levels. Passed levels are solid, the counting level is highlighted and a trial is dotted.

Tapping a category opens its page: the category graph on top, and under it a grid with one row per habit and one column per day. A filled square means done, an empty square missed, and a shaded square not required. Label the row with the lowest score “Weakest”. Tapping a day lists the habits missed. For a quarter or longer, each column is a week (Sunday to Shabbat), shaded by that week’s score.

### Compare

Compare puts two stretches of time side by side. The user makes these choices:

1. **What to compare:** all habits (default), one category or one habit.
2. **Period length:** Week, 14 days, Month, Quarter, Semester, Year or YTD. Both periods use the same length.
3. **Later period:** starts as the one ending today. Arrows move it.
4. **Earlier period:** starts as the one ending the day before the later period begins. Arrows move it. For YTD, it starts as the same dates one year earlier.

Example: with Month chosen on December 30, 2026 in Gregorian mode, the later period is December 1 to 30 and the earlier one is October 31 to November 30.

Three shortcut buttons fill in the choices:

- **Previous period:** earlier period is the one just before the later period.
- **Same time last year:** earlier period ends on the same calendar date as the later one, one year before.
- **Before and after level B:** the user picks a habit that has a B level, and which try. “Before” is the 30 days ending the day before B started. “After” is the 30 days starting that day, or the days so far. Show A’s score in both, and B’s score in After.

The page shows:

- Both overall scores and the change in percentage points (later minus earlier).
- One graph with a line for each period, lined up day 1 to day 1, with holidays marked on each line.
- A bar for each habit showing its change.
- The biggest gain and the biggest drop, as habit name and points. Show “None” if nothing changed by 5 or more.
- A table of scores by weekday, and the second-day rate for each period.

The site writes no sentences or commentary.

**“Ordinary days only” switch.** When on, remove every day of type 0 or 1 from both periods before calculating. This helps because a month full of holidays has a different routine. Shabbat stays unless it is also a holiday.

A change smaller than 5 points is labeled “About the same”. If a habit’s counting level differs between the periods, show both scores with their letters, label it “New level”, show no rise or fall and leave it out of biggest gain and drop.

**When a comparison is not possible.** A habit needs at least 5 required days in each period. Otherwise, do not just hide it. List it with the reason, using one of these messages with real values:

- “Oud has 3 required days in the earlier period. At least 5 are needed.”
- “Oud had not started in the earlier period.”
- “Oud was retired before the later period.”

### Patterns

Patterns use all data, not the period picker. They need 8 weeks of data. Until then show, for example, “Not enough data yet. Patterns need 8 weeks and you have 3.” At the top of the page always show this exact text:

> These habits tend to move together. This does not prove that one causes the other.

**Second-day rate.** For each habit, look at every missed required day and check the next required day. The rate is how often that one was missed too. Example: 10 misses, 4 followed by another miss, gives 40%. Show it after at least 5 misses.

**Chag ripple.** Take each block of Shabbat and Yom Tov days. Compare the overall score on the day before the block, the day after it, and all other ordinary days. Do not include the block itself. Ordinary days here are all other days that are not type 0 or 2. A day between two blocks counts as both before and after. Show three numbers. Each needs at least 5 days.

**Chains.** A chain answers: “When I do habit X, do I do habit Y more often?” Check two timings: Y on the same day as X, and Y on the next day.

Example with X = night routine and Y = Shacharit the next day:

| Night routine | Times | Shacharit done next day | Score |
| ------------- | ----- | ----------------------- | ----- |
| Done          | 30    | 24                      | 80%   |
| Missed        | 20    | 9                       | 45%   |

The difference is 35 points, so show: “Shacharit the next day: 80% after Night routine was done, 45% after it was missed.”

Steps: for every pair of different habit numbers, use only dates where X was required and Y was required on the paired day. Split them by whether X was done, then work out Y’s score in each group. Keep a result only if the difference is at least 20 points and each group has at least 10 days. For same-day pairs keep only the stronger direction. Show the 5 largest differences. Leave out sleep.

### Sleep

**Where the data comes from.** The row with type `hours`. Count is the number of hours. Ignore Completed. A blank or zero Count means the night was not recorded, not zero hours.

**Which night it is.** With log_offset -1, a record dated December 16 is the night of December 15: going to bed on the 15th and waking on the 16th. That night is compared with the habits of December 16.

**For the selected period, show:**

- Average hours, nights recorded and nights of 7 hours or more.
- Variation: the average distance of each night from the average, such as “usually within 0.8 hours of average”.
- Two graphs, one above the other with the same dates. Top: hours slept, with a line at the 7-hour target and gaps for unrecorded nights. Bottom: overall habit score of the day Ari woke up.

**Using all data, show two comparisons** under the same “move together” text as Patterns:

- **Sleep and the next day:** overall habit score after nights of 7 hours or more, beside the score after shorter nights.
- **A habit and that night:** Ari picks a habit, such as the night routine. Show average hours on nights when it was done beside nights when it was missed.

Each side of a comparison needs at least 10 nights. Otherwise show how many there are and how many are needed.

Sleep has no bell and is not part of any habit score.

## 11. Look and feel

Light, calm and polished, inspired by Jerusalem.

- Backgrounds: white `#FFFFFF` and stone cream `#F7F3EA`.
- Headings and main lines: deep blue `#1F3A5F`. Second color: sky blue `#3B6EA8`.
- Accent: gold `#C9A227`.
- Bells: green `#2E7D4F`, amber `#D9731A`, blue `#3B6EA8`.
- Fonts: Frank Ruhl Libre for headings, Heebo for text.
- The site is in English, and Hebrew names read right to left.
- Generous space, rounded cards and readable contrast. Never rely on color alone.

Put every number in this document that is a threshold (30, 70, 10, 5, 8 weeks, 20, 7 hours) and every color in one settings file, so Ari can change them.

## 12. The main rules as code

The names may change, but the behavior must not. Convert holiday dates to year-month-day first. `rows` holds the parameter rows. `records.get(code, date)` is your lookup of the export record for a code and date. `addDays`, `daysSince`, `daysEnding(date, n)` (the n dates ending on date) are ordinary date helpers.

```javascript
function rowFor(code, date) {
  return rows.find(r => r.code === code && r.start_date <= date
    && (!r.end_date || date <= r.end_date));
}

// The lowest active level of a habit number, such as "010"
function countingCode(number, date) {
  const active = rows.map(r => r.code)
    .filter(code => code.slice(1) === number && rowFor(code, date))
    .sort();
  return active[0] || null;
}

function dayType(date) {
  const types = holidays.filter(h => h.date === date).map(h => h.type);
  if (types.includes("2")) return "excused";
  if (types.includes("1")) return "yomTov";
  if (types.includes("0")) return "cholHamoed";
  return "ordinary";
}

function isRequired(code, date) {
  const row = rowFor(code, date);
  if (!row || date > dataThrough) return false;
  const weekday = new Date(date + "T00:00:00Z").getUTCDay() + 1; // 1 = Sunday
  if (!row.days.includes(String(weekday))) return false;
  const type = dayType(date);
  if (type === "excused") return false;
  if (type === "yomTov") return row.yom_tov === "yes";
  if (type === "cholHamoed") return row.chol_hamoed === "yes";
  return true;
}

function isDone(code, date) {
  const row = rowFor(code, date);
  const loggedDate = addDays(date, -Number(row.log_offset));
  return records.get(code, loggedDate)?.completed.toUpperCase() === "TRUE";
}

// The counting level on each date of a habit number
function habitDays(number, dates) {
  return dates.map(date => ({ code: countingCode(number, date), date }))
    .filter(p => p.code);
}

// pairs: list of { code, date }. Join several habits' lists for a group score.
function score(pairs) {
  const required = pairs.filter(p => isRequired(p.code, p.date));
  if (required.length === 0) return null; // show a dash
  const done = required.filter(p => isDone(p.code, p.date));
  return 100 * done.length / required.length;
}

// Walk back from end and collect up to n required days
function lastRequiredDays(number, n, end) {
  const first = rows.filter(r => r.code.slice(1) === number)
    .map(r => r.start_date).sort()[0];
  const found = [];
  for (let d = end; d >= first && found.length < n; d = addDays(d, -1)) {
    const code = countingCode(number, d);
    if (code && isRequired(code, d)) found.push({ code, date: d });
  }
  return found;
}

// The day this code started to count
function countingSince(code) {
  const firstStart = rows.filter(r => r.code === code)
    .map(r => r.start_date).sort()[0];
  const lowerEnds = rows.filter(r => r.code.slice(1) === code.slice(1)
    && r.code[0] < code[0] && r.end_date).map(r => r.end_date).sort();
  if (!lowerEnds.length) return firstStart;
  const afterLower = addDays(lowerEnds.at(-1), 1);
  return afterLower > firstStart ? afterLower : firstStart;
}

function status(number) {
  const habitRows = rows.filter(r => r.code.slice(1) === number);
  if (habitRows.every(r => r.start_date > dataThrough)) return "new";
  const code = countingCode(number, dataThrough);
  if (!code) return "retired";

  // last n required days of the habit number, newest first
  const last10 = lastRequiredDays(number, 10, dataThrough);
  if (last10.length === 10 && last10.every(p => !isDone(p.code, p.date))) return "dead";

  const recent = habitDays(number, daysEnding(dataThrough, 30));
  const earlier = habitDays(number, daysEnding(addDays(dataThrough, -30), 30));
  const enough = days => days.filter(p => isRequired(p.code, p.date)).length >= 5;
  const now = score(recent);
  const before = enough(earlier) ? score(earlier) : null;
  const age = daysSince(countingSince(code), dataThrough) + 1;
  const readyScore = Number(rowFor(code, dataThrough).ready_score) || 90;
  const hasTrial = habitRows.some(r => r.code !== code && rowFor(r.code, dataThrough));

  if (!hasTrial && age >= 30 && now !== null && now >= readyScore) return "ready";
  if (enough(recent) && (now < 70 || (before !== null && before - now >= 10))) return "attention";
  return "steady";
}
```

## 13. Tests the finished site must pass

- The name “A002 תפילין” gives code A002, and the displayed name comes from the parameters file.
- A record for A006 dated December 15 counts on December 14.
- With the sample rows, A002 is not required on Shabbat, Yom Tov or Chol HaMoed.
- A habit with days 123456, yom_tov no and chol_hamoed yes, over April 18–24, 2027: with April 22 as type 1 and April 23 as type 0, it has 5 required days. With both as type 1, it has 4.
- With the B example and Data through January 20, 2027, A010 counts and B010 shows day 11 of 30.
- After A010 ends on February 8, B010 counts from February 9.
- On December 30, 2026 in Jewish mode, Home covers November 13 to December 10, the last 28 days of Kislev 5787.
- On the same day, the Month period covers December 1 to 30 in both calendars.
- Adding a new row to change a habit’s days leaves earlier scores unchanged.
- A habit with no category appears under “Other habits” and creates no category card.
- Every page works on a screen 360 pixels wide.
- A habit with only 2 required days in the last 30 is not marked Attention.

Sample rows are examples. Ari will provide the finished parameters, categories and holidays files.
