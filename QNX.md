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
`q`, "Enter topic name:", underlined option names), `logoff` and its message,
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
there: `type` and `stype` print `>` and `<` as text instead of redirecting.
Inferred for these: `msort`'s dot per chunk beyond the first; `eo` going on
after a failing command; `wait_for_char` with exactly two arguments, and its
Control Rubout ("Aborted", from the binary); `net` for a node that isn't
there (the heading only); `say` making no sound.

`alive` is not simulated: in icon-emu it lists all 255 nodes as up, which is
the emulator answering, not what a real network shows.

**Simplified or not simulated:**
- Programs on the disk that are not simulated answer `Not available` (a real
  shell message, used here for a different reason). That includes the editor,
  House, Logo, BASIC, Pascal, `talk`, `ws`, `led` and the other
  administration tools.
- The text console is the simulator's 24 lines of 80 columns in the ICON's
  `standard` font. The real console draws the ROM's 8×10 font on 26 rows.
- The colours start as the ROM default palette (F4F4) on both machines;
  `set_colour` changes them until the page is reloaded. Whether an ICON 2
  started with the same colours is not checked.
- `diff +e` (line-editor scripts), `+m` and `s=` are accepted but give normal
  output; `locate`'s `w=` and `x=` follow the help page, not a recording.
- Changes to files last until the page is reloaded, not across visits.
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
