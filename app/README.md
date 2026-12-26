# Miu 手帳 (desktop web)

A plain-JavaScript web app — no install, no build tools needed. Data is saved on the device (IndexedDB) and,
once connected, synced to the user's own Google Drive (`GOOGLE_DRIVE.md` for setup, `DATA.md` for the format).

## Open it

- **Double-click** `dist/Miu手帳.html` (single file, everything inlined). Rebuild it after code changes:
  `python3 app/build.py`
- **While developing**, serve the folder so the ES modules load: `python3 app/serve.py` → http://localhost:8420
  (listens on this computer only and tells the browser not to keep old copies, so a change shows on the next reload).

## Mini companion

Use 小窗 in the header or open http://localhost:8420/#mini-inn. A fresh visit at 700px wide or below opens the companion automatically. The other themes are #mini-shop and #mini-paper. Expand using the four corners. The URL remembers the explicit view. The main journal and companion share one timer and the same records. Manual entries from the companion are always for today.

In desktop Chrome, the overlapping windows button moves this view to a floating Document Picture-in-Picture window. Keep the original tab open. Closing the floating window returns the companion to the original tab. Other browsers can still use the in-page view. This feature requires no macOS widget installation.

Open http://localhost:8420/preview.html for the three design studies. Its examples are in memory only. The links under them open the live journal.

## Keep the data in a folder on this computer

Press the folder beside the cloud and choose a folder (Documents, say): the app makes a `Miu 手帳` folder there and writes
the same files it keeps in Google Drive — `library.json`, `days/YYYY-MM.json`, `events/YYYY-MM.jsonl`, `manifest.json` —
a few seconds after every change. Allow Chrome to edit files there (choose "每次访问时都允许" if it offers it; otherwise
the folder pulses after a restart and one press lets it write again). If Chrome's data is ever cleared, press the folder
and choose the same folder again: everything in it comes back. Don't choose the Google Drive desktop folder — the cloud
already writes there.

## Use it as a Mac app

1. With `python3 app/serve.py` running, open http://localhost:8420 in Chrome.
2. Install it: the install icon at the right of the address bar, or ⋮ → 投放、保存和分享 → 安装 Miu 手帳…
   Chrome puts **Miu 手帳** in `~/Applications/Chrome Apps`, with Miu's icon in the Dock, Launchpad and Spotlight,
   in a window of its own.
3. From then on the server isn't needed: the app keeps a copy of its files (`sw.js`) and opens without it. Start the
   server again only to pick up a new version of the code — the app fetches fresh files whenever the server answers.

The installed app is the same page at the same address, so Google sign-in and the AI work as they do in Chrome, and it
shares Chrome's data for http://localhost:8420. (Data from another browser doesn't come along by itself: press the cloud
and the library comes over from Google Drive.) The icons are drawn by `icons/make_icons.py` from Miu's pixel pattern.

Note: each way of opening (file vs. localhost) is a different browser origin, so they keep separate local data.
Google sign-in only works from a web address (localhost or a hosted URL), not from the double-clicked file.

## Files

- `js/store.js` — state (tapes, sticky notes, per-day time records, running timer), saving, change stamps, the action journal
- `js/records.js` — the Drive file format and merging another device's files
- `js/drive.js`, `js/sync.js`, `js/config.js` — Google sign-in, Drive calls, the sync rounds; the Google client ID and the DeepSeek model
- `js/local.js` — the same files kept in a folder on this computer (the folder button beside the cloud)
- `js/app.js` — rendering and all interactions (day and week views, the new-task slip, timing, dragging, Miu's window)
- `js/summary.js` — the summary page (7 / 30 days) and the records handed to the AI
- `js/ai.js` — Miu's AI notes via DeepSeek: the only place a request leaves for an AI, and what goes into it
- `js/secret.js` — the DeepSeek API key; private to this computer (in `.gitignore`, left out of `dist`)
- `js/miu-pixel.js` — animated pixel Miu, generated from `design/comnyang/`: the sitting cat by `make_miu_sprite.py`, her
  frame-by-frame actions (soaking, stretching, washing…) by `make_miu_poses.py`, which also writes the preview GIFs there
- `css/app.css` — the 山の湯 look (design mock: `design/onsen.html`)
- `serve.py` — the local server · `sw.js` — the kept copy that lets the installed app open offline ·
  `manifest.webmanifest`, `icons/` — what Chrome needs to install it as an app

## How recording works

What is on the page is what happened: every block is recorded time, and nothing is planned ahead.

Click a tape (or a sticky note) and a slip opens with two rows:

- **pen, start – end, ✓** — write down something already done.
- **stopwatch, minutes, ▶** — start now. A number counts down from that many minutes (then a 5-minute break);
  ∞ counts up from zero until you press the end button. Ending early records what was done; under a minute records nothing.

The head of the slip is the task itself: change the name in place, pick another of the twenty cloths (if another task is
wearing it, the two trade), or press the bin twice to remove the tape or note (a tape's old records keep their name and colour).

A tape's slip also holds its tags: every tag in use is a chip (pressed = this task wears it), and the dashed `+` writes a
new one. Tags are yours to name; a tag no tape wears any more simply disappears.

At the head of each day is a line for the day's one most important thing. Press ◎ when it's done and it becomes Miu's paw
stamp; in the week view a small ◎ under the date marks a day that has one (in 朱 once done, the words on hover).

Every record can carry a one-line note: select it (a session you just ended is selected for you) and write on the line
that opens under it. The note shows on the tape after its time, and in the week view's hover.

Other ways in: drag a tape or note onto the day to write it down at that time; the dashed `+` strip makes a new task
(naming it makes its tape). On the day view a record can be selected, dragged, stretched by its top or bottom edge,
or removed with ×. Drag a tape or note to the bin to take it off the page. Nothing can be recorded in the future.

Every task has its own tape cloth — a colour with a pattern. There are twenty: ten woven patterns (市松, 鱗, 青海波, 七宝, 格子,
豆絞り, 山道, 菱, 縞, 斜縞), five with animals (cat paws, a cat's face, dog paws, plovers, bird tracks) and five more motifs
(矢絣, 亀甲, 梅鉢, 桜, 富士). A twenty-first task reuses a cloth with a darker thread along its edge. The 日 / 周 / 总 tags on the page edge switch between the day, the Monday–Sunday week, and the summary.

## Miu's window

- The frame is the timer ring. Miu works at the low desk while a session runs and runs through the last minute of a countdown.
  When it runs out she catches a fish, then rests through the break — soaking in the window's bath or, in front of your own
  photo, taking turns between her wooden tub and a cup of tea — and has a stretch when the break is over.
- Left alone, she washes now and then; after twenty minutes with nothing running she pushes a cup off the table (once an hour
  at most). Take a record off the page, or give up a countdown before half-way, and she gives you a sideways look.
- Double-click the scenery (or drop a picture on the window) to put your own photo behind Miu. It opens ready to be placed:
  drag it, zoom with the wheel, a pinch or the + / − corners, then ✓ (Enter, or a click elsewhere; Escape puts it back as it was).
  Double-click the photo to place it again; the picture corner chooses another one. Hover the window for the small ↶ button
  that brings the bath back. The photo and its placement stay on this device and are not synced.

## Miu's AI notes

Off until `js/secret.js` holds a key (`export const DEEPSEEK_API_KEY = 'sk-…';`). On the summary page, type a question on the line and press ✦
(an empty line asks for a short summary). The request carries only the fixed rules in `js/ai.js`, the sessions recorded
in the chosen period, and your question — nothing else from the device. The key file is ignored by git and is not built
into `dist`, so the AI works at http://localhost:8420 on this computer only; the double-clicked file and a fresh clone
stay locked. When DeepSeek turns a question down, Miu says why (no balance, wrong key, too many questions).
