# House (re-creation)

House was the ICON's graphical file manager: rooms (directories) with doors
(rooms inside them) and notebooks (files), worked with the trackball and the
ACTION keys. On the disk it is `/util/house`, which starts `/sys/ui`; the version
re-created here is the one in ICON system software 4.10.05 (October 1991).

It is menu entry 11, marked Re-Creation (`programs/house.js`). The QNX command
line's `house` command starts it too (`window.HouseProgram`, see below).

**This round covers the rooms-and-doors view only.** The notebook editor is not
re-created yet: choosing `edit NAME` shows the notebook's text read only, on a
screen that says so. Nothing of the editor's own behaviour is imitated there.

## Where the behaviour comes from

The archived ICON fileserver disk (archive.org "UNiSYS ICON ICON2 Hard Disks",
`ICON4_ST251_network_full.bin`) was booted in
[icon-emu](https://github.com/danifunker/icon-emu) with a workstation, House was
run there as `root`, and 45 screenshots were taken (December 2026). Strings in
`/sys/ui` give the message texts. A behaviour spec with every statement tagged
Confirmed / Inferred / Unknown, the screenshots and the measurements are kept
locally (the "House groundwork" folder: `SPEC.md`, `screens/`); they
contain period material and are not in this repository. Screenshot numbers
below (S01...) refer to that set.

The simulator was checked against those screenshots pixel by pixel: the same
actions, captured from the simulator's screen and compared with the original's
(640 × 240 pixels, each line drawn twice). For screenshots 01-14 and 29-45 the
only differences left are the pointer's position and one stray pixel block that
icon-emu draws in the top right corner.

## Confirmed (seen in icon-emu or read from the disk)

Layout and look
- White on blue (the ROM default palette), House's text in the disk's `bold`
  font (matches the screenshots pixel for pixel), 640 × 240 hi-res pixels.
- Header: an empty box at the left, the room's path `[1]1:/path` centred, then
  open door (not at `/`), house, key, QNX and briefcase icons; a line under it.
  The icons keep their places when the open door is hidden. (S01, S04)
- Rooms first, three to a row, starting with the blank door; an empty row; then
  notebooks starting with the blank notebook. Sorted by name in byte order
  (capitals first). Names starting with `.` are shown. (S01, S05)
- Bottom bar: scissors, paste pot, camera, glasses, printer. In the briefcase:
  door, key and QNX at the top, glasses, printer and garbage can at the bottom,
  and no house or briefcase icons. (S01, S37)
- Bar icons show in inverse video under the pointer. (S42)
- The icons come from `/icons/ui_icons`, which House reads at run time. Finding
  while re-creating: their rows are stored bottom row first (like the ICON's
  font files), and the record described as a "monitor" is the briefcase,
  upside down as stored. So the briefcase is in the icon file after all.
- The small door and notebook pictures beside each name (12 × 9 pixels) and
  the pointer (an arrow with its point at the top left) are in no icon file;
  they are copied from the screenshots.

ACTION and the pointer
- Holding ACTION on an item's picture opens a two-line pop-up, `do nothing` /
  `enter NAME` for a door, `do nothing` / `edit NAME` for a notebook, its first
  line highlighted; rolling down one line highlights the second; letting go on
  the second line acts, anywhere else nothing happens. (S02, S03, S13, S14)
- The pop-up is centred on the item's picture and kept on the screen (the
  `user` and `cmds` cases measure exactly).
- Holding ACTION on a name and rolling sideways selects it: a 16-character
  inverse bar. (S29) Pressing on the floor does nothing.
- Bar icons act when ACTION is let go over them. (key: S42-S43)
- The name box and the search box hold the pointer inside them. (S06)

Making rooms and notebooks
- Typing with the pointer beside the blank door opens a `new room name` box;
  beside the blank notebook, `new notebook name`. Enter makes it. Backspace
  deletes; Esc is taken as a character. The box widens past 16 characters and
  the name is refused only on Enter. (S06-S12)
- Names: 1 to 16 of `A-Z a-z 0-9 _ . $`. Otherwise `The new room was not made` /
  `The new notebook was not made`; a name in use gives `There is already a
  notebook or room by that name`. (S07, S10, S11)

Icons
- Open door: up a room. House: the home room. (S32, S45)
- Key: leaves House. From the menu it returns to the menu; from the QNX command
  line, to its prompt. (S43)
- QNX: the command line in the current room, with the banner
  `=====  To return from QNX enter <CTRL> d  =====`; Ctrl-D comes back to the
  same room. (S39, S40; uses `programs/qnx-shell.js`)
- Scissors: takes the selected items out of the room; the paste pot puts them
  in the current room. Camera: copies them for pasting. Pasted items are shown
  selected; scissors and camera clear the selection. (S31-S33)
- Glasses: a `search for:` box with a `col` counter over the bottom bar; Enter
  selects the matching notebooks, or `There is no notebook name matching that
  pattern`. `s*` matches `story`. (S34-S36)
- Printer: `No notebooks were printed` (there is no printer). (S41)
- Briefcase: copies the selected items into the briefcase (a room called
  `briefcase` in the home room) and goes in; the originals stay. Garbage can:
  deletes the selected items from the briefcase. Door: leaves it. (S37, S38)
- Errors: a box with `Error - Tap an ACTION key to continue` and the message;
  a tap removes it and is used up. Seen: not made (room, notebook), name in
  use, nothing selected, no match, not printed. (S07, S10, S11, S30, S35, S41)
  Its size and place were measured: at least as wide as the first line, wider
  for a long message, centred across on the pointer, beside the item or bar.
- The messages House can show are all quoted from `/sys/ui`.

## Inferred (follows from what was seen, not seen itself)

- Briefcase icon with nothing selected: just goes into the briefcase.
- Leaving the briefcase by its door goes back to the room you came from; from
  a room inside the briefcase it goes up one room.
- Entering the `briefcase` door from its pop-up: `Please use the briefcase icon
  to get into the briefcase` (a `/sys/ui` message whose meaning is plain).
- Typing beside the blank door in the briefcase: `No room creation allowed in
  the briefcase` (same).
- House icon in the home room: `You are already in that room`.
- No briefcase in the home room: `You must have a briefcase in your home room`.
  (The simulator makes one if the disk tree lacks it.)
- Paths longer than 100 characters: `Current pathname is too long; maximum
  size is 100`.
- Pasting what scissors took moves it; pasting what the camera took copies it.
  Clashing names: `Some notebooks were not moved` / `No notebooks were moved`
  (or `copied`), as the messages suggest.
- Glasses: `*` matches any characters and `?` one; only notebooks are searched
  (the message speaks of notebook names). An empty pattern matches nothing.
- Printer and scissors, camera, garbage can with nothing selected: `There is
  nothing selected` (seen for scissors).
- A selection belongs to its room: changing rooms clears it.
- When storage in the browser is full: `That item cannot be stored`.

## Invented (no evidence: best guesses)

These were reviewed and accepted as reasonable (December 2026). They stay marked
as invented because nothing from the original machine confirms them.

1. **Selecting several items** (open question 1): rolling sideways on another
   name adds it to the selection; on a selected name it clears it. A roll of 3
   pixels counts as sideways.
2. **Cancelling a name or search box** (open question 2): tapping ACTION closes
   it without making anything and without an error.
3. **Renaming** (open question 3; `/sys/ui` has `The name of that item was not
   changed`): typing with the pointer on an item's name opens the same name box;
   Enter renames the item; a bad or used name gives that message (or the "name
   in use" one).
4. **Full rooms** (open question 4): when a room has more rows than fit (19), an
   up/down arrows icon (House's own `ui_icons` record 14, which suggests House
   could scroll) appears at the right of the bottom bar; its top half scrolls
   up, its bottom half down, 18 rows at a time. Where the real one appeared is
   not known.
5. Paste with nothing taken does nothing. A copy stays in the holding place so it
   can be pasted again; what scissors took is gone from it once pasted. Items
   taken by scissors and never pasted are lost when the page closes.
6. The arrow keys move the pointer one character at a time (House's own use of
   the arrow keys is unknown), also while ACTION is held, so F13/F14 and the
   arrows can choose a pop-up line or roll over a name.
7. HELP does nothing in House (House has no help files of its own).
8. Ctrl+C leaves House, as in every program on the simulator.
9. The read-only notebook screen (header line, text, notice at the bottom) is
   the simulator's own, not the editor's.
10. Timing: everything is instant (the real machine's delays are not known).
11. ICON 2 shows House in the same colours as the CEMCORP machine.
12. A pop-up opened by clicking a drawn ACTION key stays open when the key is
    let go without the pointer moving (a mouse cannot hold the key and move the
    pointer at once). The next ACTION, a key or a click on the screen, acts on
    the line it is let go on. A real ACTION key (F13/F14) or a mouse button on
    the screen works as on the ICON: hold, roll, let go.

Not done: the warnings `The contents of the current room have been changed`
and `Message received` (when they appear is not known), and the `house
[gear_ratio]` pointer speed setting.

## Files kept in the browser

House works on the QNX command line's file tree (`QnxShell.loadFileSystem()`:
the archived disk's tree from `qnx/icon-disk.json`, or a small built-in tree
without it), shared while the page is open. What House changes is also kept in
the visitor's browser (`localStorage`, key `icon-house-files-v1`): the paths it
removed and every room or notebook it made, copied, moved or renamed, with its
text. They are put back on the tree once per page. Nothing goes to the server.
The control panel's **Reset House Files** button forgets them. Changes made in
the QNX command line itself are not kept (QNX.md).

The code that keeps them, `HouseFileStore`, is separate from House's screen so
the command line could use it later.

## Files House loads (not in the repository)

| Path | From the disk | Without it |
|------|---------------|------------|
| `icons/ui_icons.bin` | `/icons/ui_icons` (2220 bytes) | labelled boxes instead of icons |
| `fonts/icon-bold.bin` | `/fonts/bold` (2592 bytes) | the display font |
| `qnx/icon-disk.json` | the disk's file tree (QNX.md) | a small built-in tree |

## Starting House from other code

```javascript
new HouseProgram(simulator, { user: 'root', cwd: '/user/icon', onExit: () => { ... } })
```

`cwd` is the room to start in (House starts in the shell's current directory);
`onExit` is called instead of returning to the menu. The caller sets
`programManager.currentProgram` and calls `start()`.
