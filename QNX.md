# QNX command line (hidden)

A simulation of the ICON's QNX 2 shell: the `$` or `%` prompt you got when you
logged in to an ICON workstation without the menu. It is a work in progress and
**hidden**: there is no menu entry.

## Opening it

- Add `?qnx` to the page address (`icon-simulator.html?qnx`), power on and log
  in. Instead of the menu you get the shell. Two users work, as on the archived
  disk: `root` / `superuser` (prompt `$`, home `/`, may change files) and
  `icon` with no password (prompt `%`, home `/user/icon`, read only).
- Or, from the browser console at any point after power-on:
  `iconSimulator.openQnxShell()` (or `openQnxShell('icon')`).
- `logoff` returns to the login screen.

## Where the behaviour comes from

The ICON fileserver disk uploaded to archive.org in December 2026
([UNiSYS ICON ICON2 Hard Disks](https://archive.org/details/icon-icon2-hard-disks),
`ICON4_ST251_network_full.bin`, system software 4.10.05, October 1991) was
booted in [icon-emu](https://github.com/danifunker/icon-emu)'s headless mode
with a workstation on node 16, and each command was run there to record its
real output, error messages and layout. The help pages are the disk's own
`/help/qnx` files. Message strings not seen on screen come from the command
binaries on the disk.

**Confirmed on the real system** (icon-emu, December 2026): the login line
`Cluster set to 1` and `.login` running; `ls` (four columns of 18, sorted
column by column, `+` for directories, its usage message), `cd` (`^`, no
argument for home, `cd failed`), `pwd` (`[1]1:/path`), `cat`, `copy`, `echo`,
`type`, `stype`, `apb` (`** APB (11:37): message **` at the next prompt, "Message is too long." past 63 characters), `p` (unprintable bytes as `\hh`), `locate` (the line editor's patterns, `name     3: line`, `c=`, `-v`, `+d`), `diff` (its line numbering, `+h`, the same-name and missing-file messages), `set_colour` (report, usage, errors, and the screen changing colour at once), `date` (display, and its digit error), `files` (plain, `+c`,
`+d`, `+v`, `p=`, unknown option message), `size`, `wc`, `sort` (ignores
leading blanks), `dump`, `mkdir`, `zap` (removes a directory too, even a full
one), `drel`, `frel`, `query`, `chattr` (usage), `who` (prints nothing with
no argument), `who am I`, `task`, `path ?`, redirection with `>` and `>>`,
`Cmd not found`, the `help` pager (title bar, 20 lines a page, `f` `b` `t`
`q`, "Enter topic name:", underlined option names; its own layout of 9-row
lines, bold bars and option names, 80 columns even after `lo_res`, where each
pair of pixels shows as white, red, green or black; an unknown topic showing
the first page of the general help with the message under it; the topic
prompt takes 59 letters, ignores Control-C and, after `lo_res`, scrolls the
screen up a line past the right edge), `logoff` and its message,
the `$` and `%` prompts, white text on dark blue with a block cursor.

**Inferred** (from help pages or the binaries' messages, not seen running):
`date` setting the clock (root only); `search` with no argument; Control c
abandoning a line; Control d ending keyboard input and leaving a nested `sh`;
`chattr` options; `path` with no argument restoring the default path (its help
says so; on the real system it seemed to empty the path instead);
`who net` listing only this workstation. `size` of several files: icon-emu
showed a blank line before `Total:` when run from `eo`, which is not
simulated.

**Added in December 2026 and recorded the same way:** `split`, `xlat`,
`msort` (`BLOCK SORT PHASE.`, `+v` refused, `cannot rewind device` with no
input), `eo` (`+v` prints a blank line and `EO: command` first), `slice`
(1 tick of 50 ms after booting; only root may change it, "Are you a super
user" without a question mark), `nacc` (silent, even with no argument),
`def_server`, `say`, `silence`, `clearscreen`, `wait_for_char` (the key is
echoed; a wrong one repeats the prompt; more than one argument prints a
blank line and returns) and `net` (the fileserver and this workstation,
QNX 2.05b; the graph options answer "Can't find terminal"). Also seen
there: `type` and `stype` print `>` and `<` as text instead of redirecting,
and a `>`, `>>` or `<` on its own takes the next word as its file
(`echo a > b`).
Inferred for these: `msort`'s dot per chunk beyond the first; `eo` going on
after a failing command; `wait_for_char` with exactly two arguments, and its
Control Rubout ("Aborted", from the binary); `net` for a node that isn't
there (the heading only); `say` making no sound.

**`edit`** (recorded December 2026) opens House's notebook editor
(`programs/house-editor.js`) on its own. As seen on the real system: the
name shown is the path as typed, or empty with no file ("notebook has no
name" on saving); a file that doesn't exist yet opens empty, with size 0,
and is made when saved; a directory opens as an empty notebook and a
program as its bytes, and neither can be saved; user `icon` can't save
("unable to save your notebook"); a missing `c=` file gives
`nofile : Unable to match edit configuration file` and no editor; the
screen is cleared on the way back. The pencil's `qnx` shows the return bar
centred and inverse, and `edit` there answers "A window manager is already
running". Not followed: on the real editor Control c types a control
character, where House's editor takes it as `exit editor`.

**The rest of /cmds and /util** (recorded December 2026, on a workstation
with no printer, modem, floppy or DOS disk): `arch`, `old_arch`, `backup`,
`bbt`, `chkfsys`, `dcheck`, `dcopy`, `dinit`, `fdformat`, `mount`, `park`,
`stty`, `tcap`, `hi_res`, `nv_config`, `scsi_config`, `set_boot_type`,
`set_display`, `setup`, `dfs`, `kill_dos`, `make_dos_disk`, `qdos`,
`qdos_poll`, `qdos_spool`, `assign_printer`, `attach_printer`,
`detach_printer`, `list`, `slist`, `sprint`, `print`, `print.f`,
`print.f.lg`, `lprrm`, the four `kill_` print commands, `login`, `new_user`,
`delete_user`, `new_password`, `update_pass`, `convert_pass`, `attach_net`,
`detach_net`, `verify_net`, `convert_net`, `kill_vcs`, `hdcp`,
`convert_phrase`, `decode_phrase`, `encode_phrase`, `cancel_macro`, `gks`,
and the start and stop commands for speech, sound, gtask, ICON emulation,
GKS, NAPLPS, the QNX tty, the memory, data, window and database managers.
Their text is what the real system printed. Inferred or simplified:
- Where only the bare command (or a bad option) was recorded, the other
  forms answer `Not available`: `arch`, `old_arch`, `backup`, `bbt`, `dinit`
  with a drive, `fdformat`, `tcap`, `dfs`, `make_dos_disk`, `hdcp`, `lprrm`,
  `set_boot_type`, `set_display` with other arguments, `login` with a name.
- `chkfsys 1` lists the tree as it is now and counts it as the real one did
  (directories as files too, the root as both). The disk tree has no
  extents, so their count is the recorded 75 more than one a file.
- `dcheck`'s block count in K is assumed to be blocks / 2.
- `park`: only Control c was tried. After Enter the program's own messages
  are shown and the screen stops answering until the page is reloaded.
- `attach_printer`, `detach_printer`, `new_user`, `delete_user` and
  `new_password` ask their first question; an answer just returns to the
  prompt. `detach_net` answers only `n`; `y` (which would take the
  workstation off the network) was not tried.
- `qdos_spool` really hangs the workstation; here Control c ends it.
- `qdos` with a bad option: only "QDOS: Unknown option" and the Enter line.
- The task list loses `/sys/speech`, `/sys/gtask` and `/sys/sysint` when
  their services are stopped; the tasks that `gks_start` and `naplps_on`
  add are not listed. `naplps_on` always prints task id 010f.
- `qnx_tty_start` really leaves the prompt slightly lower and to the
  right; here it only clears the screen. `gtask_start` after `gtask_stop`,
  `hi_res` and leaving `qdos` turn the background black, as recorded.

### `edite`, `lo_res`, `led`, `ws`, `alive` and `font_ed`

All six were recorded in icon-emu (4.10.05) as well as read from their help
pages and programs.

- **`edite`** is `edit` in French: House's notebook editor with the menus,
  boxes, line counter (`ligne  22  col   53  taille    0`) and messages
  from `/util/edite`. Its menus are 224 pixels wide and placed by the
  pointer, and HELP only says `il est impossible de fournir la documentation
  demandée`, as recorded. Its menu items and messages are matched to the
  English ones by their order in the two programs. Where the counter sits
  is inferred.
- **Accents**: text is kept as the ICON keeps it, as recorded: an accented
  letter is 0x19, the accent's letter and the base letter (`é` is
  `19 42 65`); `ß`, `»` and `«` are 0x19 and one byte (`19 7B`, `19 3B`,
  `19 2B`). Capitals with accents that the ICON's font draws but recode does
  not list (À Â Ê Î Ô Û È Ù Ë Ï Ü) are taken to compose the same way
  (inferred). Text written with `>` is stored the same way.
- **`lo_res`** clears the screen to black in 40 columns of the disk's
  `standard.dbl` letters. Programs still lay out their lines for 80 columns,
  so they wrap at 40, as recorded. `hi_res` goes back to 80 and clears the
  screen if it was in 40. `gtask_start` is taken to go back to 80 too.
- **`led`** follows its help page, with the prompts from `/cmds/led.init`
  (`*`, and `.` for lines typed in), `led` and the line count at the start,
  the count after `w`, `?5 invalid line number or line range` and a blank
  line for an error (the number alone after `ovr`), patterns that ignore
  case, Control c (a new prompt) and Control d (leaves at once), all as
  recorded. Error number 6 was not seen; the others follow the order of the
  messages in `/cmds/led`. Autosave (`os`) is accepted and does nothing.
- **`ws`** shows each command as a blank line and `WS: ` and the command,
  asks `Execute? ` with one key for `+query`, `Enter string for 1st @? `
  for `@?`, and `Returned error status. Continue? ` for `+error`, as
  recorded. Control c at `Execute? ` goes on to the next command, and at
  the other one-key questions goes back to the prompt, as recorded. A
  command has an error status here only when it is not found;
  `+locked` matches nothing, `+modified` matches what was changed in this
  browser.
- **`alive`** prints `Node  Status` and a line for each node 1 to 255.
  Each node keeps its own list (`n=` shows another's; a node not on the
  network shows only the heading). The lists start with this network's two
  nodes, 1 and 16, up and the others down, as a poller would find them
  (inferred: the emulator starts with all 255 up).
- **`font_ed`** (`programs/font-ed.js`) matches the recorded screens pixel
  for pixel: the table, the two views, the grid, the three menus and the
  scratch pad. A press fills or clears a square (the views choose which).
  Also as recorded: the table runs down each column (`@ABC…` in column 4),
  a press on it does nothing, a menu opens with its top on a text line
  near the pointer, the moves bring in a blank row or column, the last
  message (or a question with its answer) stays on the line, and a
  character number with no hex digits shows character 0. The rest of what
  the FILE items do is inferred from the program's text. Fonts are read
  from the server's copies of the disk's fonts, or from a file it wrote.

### `ied` and `install_dos_pgm`

Both were recorded in icon-emu (4.10.05) as well as read from their
programs, help pages and data files.

- **`ied`** (`programs/ied.js`), the icon editor, matches the recorded
  screens pixel for pixel: the three views of the icon, the 40 by 20 grid
  with its active point, the ERASE and FILL boxes and the GEN, FILE and
  ALTER menus. It reads and writes 148-byte icon files (a 48-byte header
  with the active point, then 20 rows of 5 bytes, the bottom row first).
  It takes no arguments and ignores any, as recorded. Control c at a file
  name leaves at once; the real program leaves the picture on the screen,
  here the screen is cleared. Any file can be read as an icon, as on the
  real system: a directory gives its own bytes on the disk (kept in the
  disk image's data for the disk's directories; one made here reads as
  blank), and an active point far off the grid has its lines drawn where
  the real program's 16-bit screen addresses put them, with the old lines'
  parts outside the grid left on the screen after the next read.
- **`install_dos_pgm`** (`programs/install-dos.js`) matches the recorded
  screens apart from a few pixels of the pointer's black edge: the
  work-disk questions, the main screen with its application and fileserver
  lists, the node and drive boxes and their messages, the help windows
  (the disk's `/help/install_dos_pgm` files, with their bold, underlined
  and paged text), Reset, Quit and the pages Perform goes through: the
  workstation types an application supports, the printer, the CD-ROM nodes
  and the licence where its `/dos/install` file asks for them, and the
  summary. Choosing `Other` only selects it; Perform then warns about
  CD-ROMs, shows its form, and goes on to the workstation types, as
  recorded. The pointer stays inside the box of the page it is on. Bold text is the standard font drawn
  twice a pixel apart, as on the screen. A new work-disk size changes the
  size of `/dos/work.ph`. With an argument it prints its name and syntax,
  as recorded.
- Both programs draw in the shell's colours (those `set_colour` sets, white
  on dark blue at first), as the real ones do.
- Perform on the summary page does what was recorded on this disk: the
  screen clears to `Installing ...`, the pointer becomes a watch, and after
  about 40 seconds `Unable to start Qdos.` and `Unable to install <name>`
  are shown; the background then stays black until the program ends, and
  the main screen comes back with the choices kept. (Recorded with a listed
  application; with `Other` the same is assumed.) The program's text also
  has a DFS warning and requests for the diskettes or the CD-ROM, for a
  network where Qdos starts; that path is inferred and not simulated.
  Only node 1 exists here: it is the fileserver, with
  hard disk 1 and diskette drive 2; another node number gives the recorded
  message for a node without that equipment. The titles of the CD-ROM and
  licence entry boxes are inferred. The help window's three pictures are
  inside the program; a copy of them is served with House's icons
  (`icons/install_dos_pgm.icons`), and the disk's own arrows and door are
  used without it.

**Simplified or not simulated:**
- Programs on the disk that are not simulated answer `Not available` (a real
  shell message, used here for a different reason): `talk`, and the
  full-screen programs `configure`, `install_software`, `wedit`, `pascal`
  and `pascal_m`.
- The text console is the simulator's 24 lines of 80 (or 40) columns in the
  ICON's `standard` font. The real console draws the ROM's 8×10 font on 26 rows.
- The colours start as the ROM default palette (F4F4) on both machines;
  `set_colour` changes them until the page is reloaded. Whether an ICON 2
  started with the same colours is not checked.
- `diff +e` (line-editor scripts), `+m` and `s=` are accepted but give normal
  output; `locate`'s `w=` and `x=` follow the help page, not a recording.
- Files and directories made, changed, renamed or removed are kept in the
  visitor's browser (localStorage), together with House's changes, and come
  back on the next visit, whether made at the prompt, in `edit` or in House.
  Permissions and attributes set with `chattr` are not kept.
  A file of which only the start is known keeps its whole size.
- Binary files: only their first 1,024 bytes are kept, so `cat` and `dump` of
  a program show its start only.
- Only node 1, drive 1 exists: `[1]1:/path` and `1:/path` work, other nodes and
  drives do not.

## Files

| Path | In git? | What |
|------|---------|------|
| `programs/qnx-shell.js` | yes | the shell |
| `qnx/icon-disk.json` | **no** | the disk's file tree, dates, owners, permissions, the text of its text files and the first 1 KB of the others. Period material, like `fonts/icon-*.bin`: deploy it to the server only |

Without `qnx/icon-disk.json` the shell still runs on a small built-in tree (the
system directories and the simulated commands, no help pages).

## Rebuilding `qnx/icon-disk.json`

`tools/qnx-disk/` has the two steps. They need Rust (for the `qnx2fs` crate,
which reads QNX 2 file systems) and Python 3.

```
cd tools/qnx-disk/dumpfs
cargo run --release -- ICON4_ST251_network_full.bin 30208 OUT     # 30208 = 59 * 512, the QNX partition
python3 ../make-icon-disk-json.py OUT OUT.list ../../../qnx/icon-disk.json
```
