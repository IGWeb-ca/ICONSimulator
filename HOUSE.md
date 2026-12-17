# House (re-creation)

House was the ICON's graphical file manager: rooms (directories) with doors
(rooms inside them) and notebooks (files), worked with the trackball and the
ACTION keys. On the disk it is `/util/house`, which starts `/sys/ui`; the version
re-created here is the one in ICON system software 4.10.05 (October 1991).

It is menu entry 11, marked Re-Creation (`programs/house.js`). The QNX command
line's `house` command starts it too (`window.HouseProgram`, see below).

Notebooks open in a re-creation of the ICON's editor (`programs/house-editor.js`),
which has its own section below. The other sections are about the rooms.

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
9. (Was the read-only notebook screen, now replaced by the editor.)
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

## The notebook editor

`edit NAME` opens the notebook in a re-creation of the ICON's editor,
`/util/edit` (`programs/house-editor.js`). The real one was run in icon-emu from
the same disk (December 2026), its keys, icons, menus, messages and help windows
were tried one by one, and more than 300 screenshots were taken. The same steps were
then replayed in the simulator and the two screens compared pixel by pixel
(scripts and screenshots are in the House groundwork folder, not here).

### Confirmed (seen in icon-emu)

Screen and pointer
- Header: notebook icon (save), the name, pencil, door, clipboard, fast and slow
  scroll. Bottom row: scissors, paste, camera, glasses, replace, search and
  replace, pencil jar, and `line`, `col`, `size`. Icons light up under the
  pointer. 19 lines of text, 80 columns.
- There is no text cursor: **the pointer is the cursor**. Typing goes in before
  the character under it and the pointer moves along. Typing past the end of a
  line or of the notebook fills in spaces and blank lines.
- Backspace deletes before the pointer, and does not join lines. Rubout deletes
  under it, and at the end of a line joins the next one. Enter splits the line.
  Tab goes to the next tab. Esc is a character (a small box). The arrow keys
  move the pointer. A line holds 256 characters.
- The letters are the disk's `bold` font but for `@`, `I`, `l` and three control codes,
  which were measured from the screen.

Marking, cutting and finding
- A tap of ACTION marks a place; hold and roll highlights text. Highlighting past
  the bottom scrolls. The highlight stays while typing.
- Scissors and camera put the text at the bottom of the clipboard, with a square
  dot after it, highlighted. Paste puts the clipboard's highlighted text before
  the marked place; typing a number over the paste icon first pastes it that
  many times.
- Typing over the glasses, replace or search and replace icon opens a box for the
  text. Glasses find the next match, go round at the end, and mind capitals.
  Search and replace works on the highlighted text only. Replaced text goes to
  the clipboard.
- The clipboard is a notebook of its own: it can be typed in, named, saved, and
  its garbage can deletes highlighted text.

Menus, boxes and saving
- Pencil: full editor, browse (no bottom row, 21 lines), read notebook, new font,
  edit new notebook, qnx, exit editor. Pencil jar: centre, underline, remove
  underline, justify, left justify, right justify, justify off, margins and tabs.
- Typing over the name renames the notebook; over the line counter goes to a line.
  A box is closed with ACTION (for a name also with Enter or Esc).
- Notebook icon: saves. Door: saves and leaves. Leaving or opening another
  notebook with unsaved changes is refused the first time, with `you have not
  saved your notebook`, and allowed the second.
- Messages take the place of the bottom row; a tap removes one and does nothing
  else. HELP shows the editor's own help about the icon, area, menu line or
  message.
- Justified text is marked with a dotted line and laid out again as it is typed
  in, from the line changed on. One area at a time. The spaces that are left over go to the last gaps on
  one line and the first gaps on the next.
- Underlining is kept in the file as bytes 0x99 and 0x9A round the text.

### Inferred

- Which lines of justified text get their spare spaces first or last, when there
  is more than one paragraph.
- The blank keys beside the trackball scroll while held: confirmed for the ICON's
  keys; that they are F11 and F12 of the drawn keyboards is from their places.
- Messages not seen on the screen are used where their help text says they appear.

### Invented or different

1. After typing has moved the pointer, small mouse movements (under 12 pixels) are
   ignored, so that a nudged mouse does not move the typing place. The ICON had
   a trackball, which stays where typing left it.
2. Menus with the mouse: the first line stays highlighted until the mouse has
   moved a little, then the line under the pointer is. A menu opened with a
   drawn ACTION key stays open, as in House (12 below).
3. In a box the pointer stops at the end of what is typed. On the ICON it can be
   rolled on, which puts spaces in. In a help window it stays on the icons; on the
   ICON it can be rolled just past them.
4. Typing in full-justified text: the real editor was seen to make the line being
   typed in one column too wide, and to leave the wide gaps in a line that Enter
   had just ended. Neither is copied.
5. F1 on a real keyboard is HELP. Ctrl+C is `exit editor`, with its warning.
6. Files that are not text, and those of which the disk tree holds only the first
   part, are not opened (`That item cannot be displayed`), so that saving cannot
   damage them.
7. New font finds the disk's `standard`, `bold`, `italic`, `venice` and `dos_french`
   fonts in `/fonts`, if the server has them.
8. Replace and search and replace do nothing until a text has been typed for them.
9. Notebooks are saved in the visitor's browser (see below).

## Files kept in the browser

House works on the QNX command line's file tree (`QnxShell.loadFileSystem()`:
the archived disk's tree from `qnx/icon-disk.json`, or a small built-in tree
without it), shared while the page is open. What House changes is also kept in
the visitor's browser (`localStorage`, key `icon-house-files-v1`): the paths it
removed and every room or notebook it made, copied, moved, renamed or edited, with
its text. They are put back on the tree once per page. Nothing goes to the server.
The control panel's **Reset House Files** button forgets them. Changes made in
the QNX command line itself are not kept (QNX.md).

The code that keeps them, `HouseFileStore`, is separate from House's screen so
the command line could use it later.

## Files House loads (not in the repository)

| Path | From the disk | Without it |
|------|---------------|------------|
| `icons/ui_icons.bin` | `/icons/ui_icons` (2220 bytes) | labelled boxes instead of icons |
| `fonts/icon-bold.bin` | `/fonts/bold` (2592 bytes) | the display font |
| `icons/editor_icons.bin` | pictures in `/sys/ed_wmgr`, six measured from the screen (1900 bytes) | labelled boxes |
| `fonts/icon-italic.bin`, `fonts/icon-venice.bin` | `/fonts/italic`, `/fonts/venice` (2592 bytes each) | `incorrect font file` in New font |
| `qnx/icon-disk.json` | the disk's file tree (QNX.md), with the editor's help | a small built-in tree, no help |

## Starting House from other code

```javascript
new HouseProgram(simulator, { user: 'root', cwd: '/user/icon', onExit: () => { ... } })
```

`cwd` is the room to start in (House starts in the shell's current directory);
`onExit` is called instead of returning to the menu. The caller sets
`programManager.currentProgram` and calls `start()`.
