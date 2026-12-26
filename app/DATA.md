# Miu 手帳 data format (schema 3)

The app keeps a full copy on the device (IndexedDB), syncs it to Google Drive (see `GOOGLE_DRIVE.md`), and — once a folder
is chosen with the folder button — writes the very same files into that folder on this computer (`js/local.js`).
Both places hold one folder laid out like this:

```
Miu 手帳/
  manifest.json        schema version, devices that write here, file list
  library.json         activities (tapes), rack order, sticky notes, settings, running timer
  days/YYYY-MM.json    that month's recorded sessions and breaks (plus plan blocks from schema 2)
  events/YYYY-MM.jsonl one line per action, append only
```

Schema 3 (2026-11): there is no plan any more. A session is recorded time and nothing else; plan blocks written by
schema 2 stay in the files untouched (old sessions still point at them) but the app no longer shows or writes them.

Principles: record facts, not conclusions (totals, streaks etc. are computed from these);
nothing is deleted — removed things keep a mark (`removedAt`, `archivedAt`, `status`);
every record has `id`, `createdAt`, `updatedAt` (ms since 1970) and devices merge record by record, newest wins;
fields this version doesn't know are kept untouched, so newer versions can add fields freely.

## library.json

- `activities[]` — one per tape: `id, name, color, alt?, defaultMin, tags[], goal, archivedAt?`. `tags` are free words the
  user writes (运动, 爱好…); there is no separate list of them, a tag exists while some activity wears it.
  `color` is one of twenty keys (`koke wakatake yu sora fuji ume sango kaki kariyasu nezu momo tamago kinari asagi yanagi
  hanada kikyo ayame hanami ginnezu`), one per task; `alt` marks a
  colour worn for the second time. `defaultMin` is the length last counted down from. Sessions point to their activity
  by `activityId`, so renaming a tape renames its history too. (The schema 2 cushion is archived on upgrade.)
- `rack` — `{order: [activity ids], updatedAt}`: the order of tapes on the rack.
- `notes[]` — sticky notes: `id, title, minutes, status` (`open` · `done` → `day, sessionId` · `deleted`; schema 2 also wrote `scheduled`, `toRack`), `closedAt`.
- `settings` — `breakMin`, summary page choices (`sumPicked` = tape ids, `sumPeriod`, `sumTable`).
- `timer` — `{value, updatedAt}`; `value` is the running session or null: `kind (count|free), activityId | noteId, title, day, dev,
  phase (focus|break), phaseStart, focusMin (count only)`.

## days/YYYY-MM.json

- `days[]` — `date, tz (UTC offset), flowStartMin (when the day's flow starts), order [block ids], top, topDoneAt, mood, energy, note`.
  `top`: the day's one most important thing (text or null); `topDoneAt`: when it was stamped done (ms, or null).
  mood / energy / note: reserved, no UI yet.
- `blocks[]` — plan blocks, including removed ones:
  `id, date, title, activityId, noteId, kind (routine|popup|cushion), color, minutes (planned now), firstMinutes (planned at creation),
  plannedStartMin (where it was dropped), pinned, pinnedStartMin, source (tape|note|carried), fromDate, fromBlockId,
  done, doneAt, doneBy (auto|manual), autoStampOff, actualMin, pomodoros, squeezed, removedAt, removedTo (note|rack|trash|tomorrow)`.
- `sessions[]` — recorded time: `id, date, activityId | noteId, title, start, end (local ISO with offset), minutes,
  source (countdown|free|manual; schema 2: pomodoro|unknown), plannedMin (what a countdown started from), complete (it ran to the end),
  edited (times changed by hand afterwards), note (one line the user wrote about it), removedAt (taken off the page), blockId (schema 2 only)`.
- `breaks[]` — `id, date, activityId, start, end, plannedMin, full (false = cut short)`.

## events/YYYY-MM.jsonl

Each line: `{"id", "at" (local ISO), "dev" (device id), "type", ...details}`. Types:

| type | details |
|---|---|
| `app.open` | |
| `session.start` | `day, title, kind (count\|free), min` |
| `session.complete` | `day, session, title, min` — a countdown ran out |
| `session.stop` | `day, session, title, min` — ended by hand |
| `session.manual` | `day, session, title, start, end` — written down afterwards |
| `session.edit` | `day, session, from [start, end], to [start, end]` |
| `session.remove` | `day, session, title` |
| `session.note` | `day, session, note` (empty = taken off) |
| `day.top` | `day, text` (empty = cleared) |
| `day.top.done` | `day, done` |
| `break.end` / `break.skip` | `day, min` |
| `note.add` / `note.remove` | `note, title` |
| `tape.add` | `tape, title` |
| `tape.edit` | `tape, from, to` (names) |
| `tape.color` | `tape, title, color, swappedWith (the tape that took the old colour, or null)` |
| `tape.tags` | `tape, title, tags` (the whole new list) |
| `tape.archive` | `tape, title` |

Schema 2 journals also hold `block.*`, `day.start`, `tray.squeeze` and `pomodoro.*` lines from the planning days.
