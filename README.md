# To-do 2026

A to-do app for iPhone, organised the way Things organises work. It runs in Safari,
installs on the Home Screen, works with no connection, and keeps everything on the
phone. There is no account, no server, and nothing is uploaded.

## Install on your iPhone

1. Open the app's web address in **Safari**.
2. Tap the **Share** button, then **Add to Home Screen**.
3. Open it from the Home Screen. It runs full screen and works offline.

Use it from the Home Screen icon rather than a Safari tab. iOS can clear data for
websites you haven't visited in a while, but not for apps added to the Home Screen.

## Works without internet

Once opened once with internet, the app opens straight from the copy saved on the phone, at
once, with no internet or a slow satellite link. Everything you enter stays on the phone. When
there is internet, a newer version is saved in the background and the app switches to it.
The Android APK carries the app inside it, so it never needs internet at all.

## Install on Android

1. Open the app's web address in **Chrome**.
2. Tap **Install app** on the banner, or the **⋮** menu, then **Install app** (or **Add to
   Home screen**).
3. Open it from the app icon. It runs full screen and works offline. The Back button closes
   an open sheet before it leaves the page.

For the Statement of Facts, use Google Lens on the sheet (Text → Select all → Copy) and paste
it in.

## Android app (APK)

GitHub builds an Android app with the whole app inside it, so it installs and runs with no
internet: https://github.com/vaibhavma84-stack/To-do-2026/releases/download/android/todo-2026.apk

Open it on the phone and allow installing from this source when asked. It has its own data,
separate from Chrome: restore a backup into it. Dictation uses Android's own speech
recognition (works offline once offline speech is downloaded); **Save on this phone** puts
backups in Downloads. A newer APK from the same link installs over the old one and keeps the
data. The `android/` folder holds the app; its signing key is kept there so each build can
update the last one.

## Moving from iPhone to Android

On the iPhone: Settings → **Export a backup file**, and send the file to yourself (email,
WhatsApp, Google Drive). On Android: install the app, then Settings → **Restore from a backup
file** and pick it. To-dos, port calls, SOFs, documents and photos, crew and work hours all
come across. Each phone keeps its own copy after that; they don't sync.

## How it's organised

| List | Shows |
|---|---|
| **Inbox** | New to-dos that have no date and no list yet |
| **Today** | To-dos scheduled for today or earlier, and anything due today, with a **This Evening** section |
| **Upcoming** | The next seven days one by one, then the rest by month. Deadlines show on their day too |
| **Anytime** | Everything you could start now, grouped by area and project |
| **Someday** | Ideas you aren't committing to yet |
| **Logbook** | Completed and canceled to-dos and projects, by day |
| **Trash** | Deleted items, to restore or delete for good |

- **Areas** are ongoing parts of life (Work, Home, Health). **Projects** have an end, can
  sit in an area, and can be split into **headings**. A project's ring fills as its
  to-dos are completed.
- Each to-do has notes, a **checklist**, **tags**, a **When** date (when it should show up),
  a separate **Deadline**, and an optional **Repeat**.
- A checked-off to-do stays in place until you leave the list, then moves to the Logbook.
- Completing a repeating to-do schedules the next one.
- A repeat can keep to its schedule, or count from the day you complete it.
- Tap a tag at the top of a list to show only to-dos with that tag.
- **Quick Find** (top of the main screen) searches titles, notes, checklists, tags,
  projects and areas.

### Morning Briefing

The first list on the main screen. It shows your port call (in port now, or the next one)
with its checklists, then what's overdue, due today, reminders, today's to-dos, ShipPalm
jobs overdue or due this week, and deadlines coming up this week. **Share** sends it as
text for the morning meeting. The first time you open the app each day before noon, it
starts on the briefing (turn this off in Settings).

### Photos

Add photos to a to-do (**Add Photo** in the to-do) or a port call (**Photos** in the form).
Tap a photo to see it full screen, share it or delete it. Photos are shrunk to save space,
kept on the phone, and included in backup files.

### Gestures

| Do this | To |
|---|---|
| Hold a to-do, then drag | Reorder it. Drag it under another heading, into This Evening, or onto another day in Upcoming to move it there |
| Hold a project on the main screen, then drag | Reorder it, or move it into another area |
| Swipe a to-do right | Complete it |
| Swipe a to-do left | Choose its When date |
| Swipe a to-do far left | Delete it (Undo appears) |
| **Select** (top right of a list) | Pick several to-dos, then schedule, move, tag, complete or delete them together |

### Reminders

Give a to-do a **Reminder** time in its details. It goes off on the to-do's When date.

- **While the app is open** you get a notification. Allow notifications in Settings, which
  also puts today's count on the app icon. This needs iOS 16.4 or later and the app added
  to the Home Screen.
- **When the app is closed**, iPhone doesn't let a web app alert you. Send reminders to
  Apple Calendar instead: **Add to Calendar** in a to-do's ••• menu, or Settings →
  **Send reminders & deadlines to Apple Calendar**. Reminders become events with an alert.
  Deadlines become all-day events with alerts at 9 am the day before and on the day.
  Repeating to-dos repeat in Calendar too.

### Checklists

**Checklists** on the main screen holds ready-made lists: Arrival, Arrival Immingham,
Departure, Bunkering, Cargo Operations, Joining Ship, Signing Off and Travel Packing.
They are general starting points, so edit them to match your ship and company.

- Tap one to add it as a to-do (Today, Tomorrow, a date, or Inbox) with every item to tick off.
- Type its name in a new to-do (`arrival immingham tomorrow`) and its items come with it.
- In a to-do, **Add a Checklist** adds a checklist's items; ••• → **Save as Checklist**
  keeps a to-do's items as a new checklist.

### Port Log

**Port Log** on the main screen lists your port calls: in port now, next ports, and
earlier ones by year. Tap a port call to see all its details; tap **Edit** to change them.
Each port call has:

- **Port:** port, terminal/berth, arrival and departure (date and optional time, with the
  time alongside worked out), loading or discharging, cargo
- **Manifold:** connection details, side alongside, manifolds in use (L1, L1A, L2, L2A,
  L3, V1, V2, or any you add)
- **Rate & pumps:** average load/discharge rate (m³/h or t/h), pumps used, booster pumps
  required, cargo heater required, cryogenic or heated cargo
- **Water density:** pre-arrival and observed, with the difference worked out
- **Notes**

For any new port call, **Copy cargo from last port call** fills in the operation, cargo,
manifolds in use, rate, pumps, booster, heater and cargo temperature from the port call before
(the terminal, side, connection and densities are left for this port).
For a port you've logged before, **Copy from last visit** fills in the set-up, and last
time's observed density becomes this visit's pre-arrival figure.

Port calls add no checklist to-dos unless you turn it on: Checklists → **Add to port calls by
themselves**. When it's on: with an arrival date, the **Arrival** checklist is added to your to-dos for that day as
one to-do, such as "Arrival Immingham" (it uses a checklist named for the port, like
"Arrival Immingham", if you have one). The same goes for the **Departure** checklist on the
departure date. Changing a date moves the to-do; clearing it or deleting the port call
removes the to-do unless you've ticked something in it. A port call entered with a past
date adds no checklists for days already gone: each one appears only on its own day.

Any checklist can be added to every port call: edit it in Checklists and set **Add to port
calls** (2 days before arrival, day before arrival, arrival day, day before departure or
departure day). Two built-in checklists from the cargo readiness form come set up:
**Cargo Readiness – Before Arrival** (day before arrival) and **Cargo Readiness – On
Arrival** (arrival day). **Export** saves the log
as a spreadsheet file (CSV). Quick Find searches it too.

### Statement of Facts, documents and Letters of Protest

On a port call, tap **Add Statement of Facts**, tap the box, then **Scan Text** and point the
camera at the paper SOF (or type one line per event, like `0642 Pilot on board`). The app
splits it into timed entries; a date on its own line applies to the lines after it. You can
also note the **quantity loaded or discharged** (MT or m³) and the **arrival and departure
drafts** (fore and aft; mean and trim are worked out).

**Scan a document** adds photos of a cargo document: Statement of Facts, NOR, Letter of
Protest, B/L, manifest, ullage report, draft survey or other. Give a Letter of Protest its
subject (such as "Slow discharge rate"). **Letters of Protest** at the top of the Port Log
shows how many were issued, by subject and by port, for this year or any year, and can
export the list.

### Searching SOFs and documents

**Quick Find** also searches every Statement of Facts entry and every document (type, subject
and notes) across all port calls, newest first, with the count: "pilot" lists each pilot
entry with its port, date and time. Several words find entries with all of them, so "pilot
delay" finds "Pilot boarding delayed". Tap one to open its port call.

### Crew and Work & Rest Hours

**Crew** lists the people whose hours are kept: Chief Officer, Cadet, Bosun, 3 ABs and 2 OS.
Tap a person to enter their name and their usual working hours **at sea** and **in port**,
by tapping 30-minute boxes. All deck crew (Cadet, Bosun, ABs, OS) are marked for **mooring
stations**, and Bosun, OS 1 and OS 2 for **pilot and anchor stations** (change these per
person).

**Work & Rest Hours** keeps a daily record for everyone. Each day is filled in by itself:
- the usual in-port hours on any day from a port call's arrival to its departure, and the
  usual at-sea hours on other days;
- the times from each Statement of Facts, rounded out to whole half hours: for mooring
  stations, **tug made fast to all fast** (on sailing, to all lines let go); for pilot and
  anchor stations, **pilot on board to pilot away** and **anchoring** (let go anchor to
  brought up, heaving to anchor aweigh);
- for the Chief Officer, **Start work / Stop work** too.

Tap a day to change its boxes; **Reset** goes back to the usual hours. Each day is checked
against the rules: at least 10 hours' rest in any day, 77 hours in any 7 days, rest in no
more than 2 periods, one of them at least 6 hours. **Export** saves everyone's last month as
a CSV file.

### ShipPalm jobs

Export the **Work Order List** from ShipPalm (Excel .xlsx or CSV), then in Settings choose
**Import jobs (Excel or CSV)**. Each job keeps only its title, description, interval, last
done date and due date (shown as the to-do's deadline). Finished work orders are left out.
Before importing you can check the columns, limit it to jobs due within a month, 3 months or
a year, and pick where they go (a "ShipPalm Jobs" project by default).

A job with an interval repeats, counted from the day you close it: a monthly job due
12 Dec that you close on 10 Dec is next due 10 Jan. Intervals like 1M, 3M, 12M, 60M, 1W, 1Y,
Monthly or Quarterly are understood. Jobs by running hours (2,000 H) are imported but don't
repeat by date.

Importing a newer list updates the jobs already here instead of adding them twice. A job you
have already closed here isn't brought back by an older list.

### Night mode

The moon button on the main screen turns the whole app dim red on black, for the bridge at
night; tap it again to go back. It's also under Settings → Appearance → Night.

### Always-capitalised words

BWRB (Ballast Water Record Book), GRB (Garbage Record Book) and DLB (Deck Log Book) are
written in capitals however you type them. Add more words, with their meanings, in Settings.
Quick Find matches a short form and its meaning, so searching "garbage" finds GRB.

### Dictating a to-do

In **New To-Do**, tap the **microphone** and say it: "tomorrow check BWRB and GRB" adds two
to-dos for tomorrow, the same as typing it. Tap in **Notes** first to dictate the notes
instead. Dictation needs the internet on most phones. Without it, use the microphone on the
keyboard (Gboard works offline once its offline speech is downloaded).

### Typing dates in a new to-do

The title of a new to-do understands a few phrases, shown before you add it:

| Type | Gives |
|---|---|
| `today`, `tonight`, `tomorrow` | When: today, this evening, tomorrow |
| `friday`, `next week`, `in 3 days`, `15 jan` | When: that date |
| `someday` | Someday |
| `by friday`, `due 20 jan` | Deadline |
| `#home` | Tag |

Several jobs in one line become separate to-dos: `tommorow complete cargo plan and bwrb`
adds **Complete cargo plan** and **Complete BWRB** for tomorrow. Tap **Keep as one** if
it's really one job.

## Backups

Settings → **Export a backup file** saves one JSON file (save it to Files, iCloud Drive or
Google Drive). Choose what goes in it: **To-dos and lists**, **Checklists**, **Port Log**
(with SOFs, documents, LOPs and photos) and **Crew and work & rest hours**. All ticked makes a
full backup; **Restore from a backup file** then replaces everything on the phone.

On Android, the Export sheet offers **Save on this phone** (the file goes straight to the
Downloads folder; on a Samsung, My Files → Downloads) or **Send** (Drive, email, WhatsApp).

Once a week the main screen reminds you to back up: when the last full backup is more than 7
days old, a banner offers **Back up now** (or **Later**, to hide it until tomorrow). Settings
shows the date of the last full backup.

A file with only some parts is for passing those on, say to the ship's phone without your own
to-dos. Restoring it replaces just those parts and leaves the rest of that phone as it is.
Port calls brought in this way put their coming checklists on that phone's to-do list.

## Development

Plain HTML, CSS and JavaScript modules. There is no build step and nothing to install.

```sh
python3 -m http.server 8080   # then open http://localhost:8080
npm test                      # unit tests (Node 20+)
```

| File | Holds |
|---|---|
| `js/app.js` | Screens, sheets and pickers |
| `js/views.js` | What each list shows (pure functions) |
| `js/store.js` | The data and every change to it, saved to `localStorage` |
| `js/dates.js` | Date arithmetic, labels, and quick-entry parsing |
| `js/gestures.js` | Hold-and-drag reordering and swipe actions |
| `js/ics.js` | Calendar files for reminders and deadlines |
| `js/text.js` | Always-capitalised words and splitting one line into several jobs |
| `js/portlog.js` | Port log labels, search and CSV export |
| `js/importer.js` | Reading ShipPalm job lists: columns, dates, intervals |
| `js/xlsx.js` | Reading Excel .xlsx files on the phone |
| `js/templates.js` | Built-in checklists and matching a title to one |
| `sw.js` | Offline copy of the app. Bump `VERSION` when files change |
| `tools/make_icons.py` | Draws the app icons |

## Permits

Main screen → **Permits** → **+**. Three ways to fill it in:

- **Say it**: e.g. “Hot work, welding rail bracket on main deck, signed at 0930”. You can add “closed at 1600”, or open the permit later and tap **Now** under Closed.
- **Scan the permit** (Android app): take a photo of the permit and the app reads the type, the work and the times, on the phone, with no internet. In the web app, use Google Lens → Text → Copy and paste.
- Type it.

Check what was filled in, then **Save**.

- **Permit numbers are set by the app.** Each type counts 1, 2, 3… in the order signed, from 1 each year. If you missed one and put it in later with its real time, it takes its place and the later numbers move up by one. Tap **Numbers** to start a type from another number.
- **Short names:** HW hot work, ESE enclosed space entry, WAH working at height, CW cold work, PT pressure testing.
- **Work & Rest:** the signed and closed times each count as half an hour of work for the Chief Officer and show as **P**. The app tells you (in red) if you were resting at that time.
- **Export** gives the log as a spreadsheet: number, type, work, signed and closed date and time.

In the Android app, the Statement of Facts can be read from photos too: **Take photos** (one page after another, **Next page**) or **Choose photos** (all the pages at once from the gallery).

## Cargo documents (full set)

Port call → Documents → **Scan cargo documents (full set)**. Add photos of every page, in order. The Android app reads the heading of each page and makes the list: Bill of Lading, Mate's Receipt, Cargo Manifest, Certificates of Quality / Quantity / Origin, Ullage Report, Time Sheet, NOR, Tank Inspection Certificate, Sample Receipt, MSDS and so on. Pages without a heading go with the document before them. Check the type shown for each page, then **Save**: each document is kept in the port call with its pages. **Share the list of documents** sends the list (e.g. on WhatsApp or by email).

## Drills

Work & Rest → **Drill or job for several people**. Choose the drill, the date and times, and tick the people. Drill half-hours show **D** in each person's day. The D stays even if you change that day's boxes by hand. To change or delete a drill, open it under **Work periods added**.

## Two phones (sync)

Settings → **Sync with the other phone**. Give each phone a name (e.g. *My phone*, *Ship's phone*).

1. On one phone tap **Send to the other phone** and choose **Quick Share** (or WhatsApp, email).
2. On the other phone tap **Receive from the other phone** and choose the file (it is in Downloads).
3. Then do the same the other way, so both phones are the same.

Both phones keep everything: what is new on either phone goes onto the other; where the same thing was changed on both, the newer change is kept. This goes down to each part of a to-do or a port call: an SOF added on one phone and a document added on the other to the same port call are both kept, and so are photos added to a job on one phone while it is ticked done on the other; what was deleted on one phone is deleted on the other. Photos go too (untick *Send photos too* for a smaller file). Theme and backup reminders stay each phone's own. A full backup file can be received the same way: it adds what is missing without deleting anything.

## Work Done Report

Lists → Work Done Report. Once on each phone, tap **Report format** and choose last week's
Word report: the app keeps its header and logo and fills in the new week. The lines written
every day (watches, housekeeping, pilot ladder, mooring, hoses, drills) come from the port log
and drills; tap one to leave it out. Add the jobs done with their photos (4 per job, 2 by 2),
then tap **Make the Word report** and send or save it. Your report stays on the phone only.

## Certificates

Lists → Certificates → **Import the certificate list (Excel)** and choose the company's
certificate status workbook (AD-04: both files are read). Certificates only for other ship
types are left out. Tap a certificate to fill in its number, issue, expiry and survey /
endorsement dates; from the issue date and term the app offers the expiry. Each date puts a
“Renew …” to-do on your list 30 days before (change it at the bottom), and the Android app
gives a notification then and on the day itself, even with the app closed. Importing a newer
list takes off the certificates no longer in it. **Share list** sends
the certificates due within 90 days. Updating from a newer Excel never wipes dates filled in
on the phone.
