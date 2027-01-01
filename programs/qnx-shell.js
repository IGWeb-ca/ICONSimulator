// QNX 2 command line (hidden, for development)
//
// A simulation of the ICON's QNX shell as a workstation (node 16) on an ICON
// fileserver running system software 4.10.05. Its behaviour and messages were
// taken from the real system: the archived ICON hard disk
// (archive.org "icon-icon2-hard-disks", ICON4_ST251_network_full.bin) booted
// in icon-emu, with each command's output recorded there (December 2026).
// Where the real behaviour was not recorded, the comment says "inferred".
//
// The disk's file tree and its text files (help pages and so on) are period
// material, so they are not in the repository: they load at run time from
// qnx/icon-disk.json (see QNX.md). Without that file the shell still works,
// on a small built-in tree.
//
// Not on the menu. To open it, see QNX.md: add ?qnx to the page address and
// log in, or call iconSimulator.openQnxShell() from the browser console.

const QNX_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const QNX_LONG_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July',
	'August', 'September', 'October', 'November', 'December'];

const QNX_COLS = 80;
const QNX_ROWS = 24;
// set_colour's 16 colours, choices 1 to 16, as icon-emu draws them
// (docs/input_video.md). The ROM default palette, F4F4, is white (16) on
// dark blue (5).
const QNX_COLOURS = [null,
	['black', '#000000'], ['dark red', '#AA0000'], ['dark green', '#009900'], ['dark yellow', '#AABB00'],
	['dark blue', '#0000BB'], ['dark violet', '#990099'], ['dark turquoise', '#009999'], ['grey', '#999999'],
	['dark grey', '#333333'], ['red', '#FF0000'], ['green', '#00FF00'], ['yellow', '#FFFF00'],
	['blue', '#0000FF'], ['violet', '#FF00FF'], ['turquoise', '#00FFFF'], ['white', '#FFFFFF']];

// The default search path, as sh holds it: the empty entry is the current directory.
const QNX_DEFAULT_PATH = '!/cmds/!/util/!/user_cmds/!/dos_cmds/!!';

// Users on the archived disk's user database: name, home directory, password.
// Only root's password and icon's empty one are known; teacher's and
// supervisor's are not, so they cannot log in here.
const QNX_USERS = {
	root: { home: '/', password: 'superuser', group: 255, member: 255 },
	icon: { home: '/user/icon', password: '', group: 1, member: 1 }
};

// 0x19 and one more byte: ß, » and « (seen on 4.10.05, typed in edite).
const QNX_SIGNS = { '{': 'ß', ';': '»', '+': '«' };

const two = (n) => String(n).padStart(2, '0');
const pad = (value, width) => String(value).padStart(width);

// ---------------------------------------------------------------------------
// File system
// ---------------------------------------------------------------------------

class QnxNode {
	constructor(name, isDir, parent = null) {
		this.name = name;
		this.isDir = isDir;
		this.parent = parent;
		this.children = isDir ? [] : null;   // directory order, as on disk
		this.size = 0;
		this.blocks = isDir ? 1 : 0;
		this.first = 0;
		this.group = 255;
		this.member = 255;
		this.attr = isDir ? 0x15 : 0x1F;     // owner: rcbm / rwaem
		this.groupPerms = isDir ? 0x01 : 0x09;
		this.otherPerms = isDir ? 0x01 : 0x09;
		this.date = null;                    // { y, mo, d, h, mi, s }; y 1980 Jan 1 = never set
		this.data = null;                    // file bytes as a latin-1 string, if known
		this.partial = false;                // only the start of the file is known
	}

	get path() {
		if (!this.parent) return '/';
		const up = this.parent.path;
		return (up === '/' ? '' : up) + '/' + this.name;
	}

	child(name) {
		return this.children ? this.children.find((c) => c.name === name) : undefined;
	}

	add(node) {
		node.parent = this;
		this.children.push(node);
		return node;
	}

	remove(node) {
		this.children = this.children.filter((c) => c !== node);
	}
}

class QnxFileSystem {
	constructor() {
		this.root = new QnxNode('', true);
		this.totalBlocks = 65536;
		this.baseFree = null;
		this.nextFirst = 0x2C00;
	}

	static fromImage(json) {
		const fs = new QnxFileSystem();
		fs.totalBlocks = json.total || 65536;
		const text = json.text || {};
		const head = json.head || {};
		for (const [path, type, size, blocks, first, group, member, attr, gp, op, date] of json.nodes) {
			const parts = path.split('/').filter(Boolean);
			const name = parts.pop();
			const parent = fs.lookupParts(parts);
			if (!parent || !parent.isDir) continue;
			const node = parent.add(new QnxNode(name, type === 'd', parent));
			node.size = size;
			node.blocks = blocks;
			node.first = first;
			node.group = group;
			node.member = member;
			node.attr = attr;
			node.groupPerms = gp;
			node.otherPerms = op;
			node.date = QnxFileSystem.parseDate(date);
			if (type === 'd') {
				// A directory's own bytes on the disk, for programs that read
				// one as a file (ied).
				if (path in head) node.raw = atob(head[path]);
			} else if (path in text) {
				node.data = text[path];
			} else if (path in head) {
				node.data = atob(head[path]);
				node.partial = node.data.length < size;
			}
		}
		if ('/' in head) fs.root.raw = atob(head['/']);   // the root's own bytes, likewise
		fs.baseFree = json.free ?? null;
		return fs;
	}

	// A tree with only what the simulator itself provides: the directories of
	// an ICON system disk, the shell's own commands, and empty user folders.
	static builtIn(commandNames) {
		const fs = new QnxFileSystem();
		const stamp = { y: 1980, mo: 1, d: 1, h: 0, mi: 0, s: 0 };
		for (const dir of ['boot', 'cmds', 'config', 'drivers', 'fonts', 'help', 'icons', 'spool', 'sys', 'tmp', 'user', 'util']) {
			fs.root.add(new QnxNode(dir, true)).date = stamp;
		}
		const cmds = fs.root.child('cmds');
		for (const name of commandNames) {
			const node = cmds.add(new QnxNode(name, false));
			node.date = stamp;
			node.size = 1024;
			node.blocks = 3;
		}
		const user = fs.root.child('user');
		for (const name of ['icon', 'teacher']) user.add(new QnxNode(name, true)).date = stamp;
		return fs;
	}

	static parseDate(text) {
		const m = /^(\d+)-(\d+)-(\d+) (\d+):(\d+):(\d+)/.exec(text || '');
		if (!m) return null;
		const [y, mo, d, h, mi, s] = m.slice(1).map(Number);
		return { y, mo, d, h, mi, s };
	}

	static now(clockOffset = 0) {
		const t = new Date(Date.now() + clockOffset);
		return { y: t.getFullYear(), mo: t.getMonth() + 1, d: t.getDate(), h: t.getHours(), mi: t.getMinutes(), s: t.getSeconds() };
	}

	lookupParts(parts) {
		let node = this.root;
		for (const part of parts) {
			if (!node.isDir) return null;
			if (part === '^') node = node.parent || node;
			else if (part === '.') continue;
			else node = node.child(part);
			if (!node) return null;
		}
		return node;
	}

	// Split a QNX path into its directory parts, relative to cwd (a node).
	// Accepts [node]drive: prefixes for this node and drive only ([1]1:).
	resolveParts(path, cwd) {
		let rest = path;
		const prefix = /^(\[(\d+)\])?(\d+):/.exec(rest);
		if (prefix) {
			if ((prefix[2] && prefix[2] !== '1') || prefix[3] !== '1') return null;
			rest = rest.slice(prefix[0].length);
			if (!rest.startsWith('/')) rest = '/' + rest;
		}
		const base = rest.startsWith('/') ? [] : this.partsOf(cwd);
		return base.concat(rest.split('/').filter(Boolean));
	}

	partsOf(node) {
		const parts = [];
		for (let n = node; n && n.parent; n = n.parent) parts.unshift(n.name);
		return parts;
	}

	lookup(path, cwd) {
		const parts = this.resolveParts(path, cwd);
		return parts ? this.lookupParts(parts) : null;
	}

	// The directory a new entry would go in, and its name.
	parentFor(path, cwd) {
		const parts = this.resolveParts(path, cwd);
		if (!parts || parts.length === 0) return null;
		const name = parts.pop();
		const dir = this.lookupParts(parts);
		if (!dir || !dir.isDir || name === '^' || name === '.') return null;
		return { dir, name };
	}

	usedBlocks() {
		let used = 0;
		const walk = (node) => {
			used += node.blocks;
			if (node.isDir) node.children.forEach(walk);
		};
		walk(this.root);
		return used;
	}

	freeBlocks() {
		if (this.baseFree === null) return this.totalBlocks - this.usedBlocks();
		if (this.imageUsed === undefined) this.imageUsed = this.usedBlocks();
		return this.baseFree - (this.usedBlocks() - this.imageUsed);
	}

	newFile(dir, name, date) {
		const node = dir.add(new QnxNode(name, false));
		node.first = this.nextFirst++;
		node.date = date;
		node.data = '';
		node.blocks = 1;
		this.changed(node);
		return node;
	}

	setData(node, data, date) {
		node.data = data;
		node.partial = false;
		node.size = data.length;
		node.blocks = Math.max(1, Math.ceil(data.length / 512));
		node.date = date;
		this.changed(node);
	}

	// ----- Changes kept in the browser -----------------------------------
	//
	// Files and directories made or changed, by the shell or by House, are
	// kept in localStorage by HouseFileStore (programs/house.js): each is
	// marked houseNew, and the disk's own entries that are removed or
	// renamed are listed in houseRemoved by their old paths.

	changed(node) {
		node.houseNew = true;
		this.dirty = true;
	}

	// Take an entry out of its directory, remembering it if it is the disk's.
	removeNode(node) {
		if (!this.houseRemoved) this.houseRemoved = new Set();
		if (!node.houseNew) this.houseRemoved.add(node.path);
		node.parent.remove(node);
		node.parent = null;
		this.dirty = true;
	}

	// A rename: the old path is gone and the entry, with all it holds, is
	// kept under its new one.
	rename(node, name) {
		if (!this.houseRemoved) this.houseRemoved = new Set();
		const mark = (n) => {
			if (!n.houseNew) this.houseRemoved.add(n.path);
			n.houseNew = true;
			if (n.isDir) n.children.forEach(mark);
		};
		mark(node);
		node.name = name;
		this.dirty = true;
	}

	// Write the changes now, if there are any.
	keep() {
		if (!this.dirty) return;
		this.dirty = false;
		if (typeof HouseFileStore !== 'undefined') HouseFileStore.save(this);
	}
}

// ---------------------------------------------------------------------------
// The shell
// ---------------------------------------------------------------------------

// Letters with tails have shapes of their own in help, on its 9-row lines
// (measured on 4.10.05).
const QNX_HELP_GLYPHS = {
	p: ['........', '........', '..#.##..', '..##..#.', '..##..#.', '..#.##..', '..#.....', '..#.....', '........'],
	q: ['........', '........', '...##.#.', '..#..##.', '..#..##.', '...##.#.', '......#.', '......#.', '........'],
	g: ['........', '........', '...##.#.', '..#..##.', '..#..##.', '...##.#.', '......#.', '..####..', '........'],
	y: ['........', '........', '..#...#.', '..#...#.', '..#...#.', '...####.', '......#.', '..####..', '........'],
	j: ['......#.', '........', '......#.', '......#.', '......#.', '......#.', '..#...#.', '...###..', '........'],
	',': ['........', '........', '........', '........', '........', '...##...', '...##...', '..##....', '........'],
	';': ['........', '........', '...##...', '...##...', '........', '...##...', '...##...', '..##....', '........'],
	_: ['........', '........', '........', '........', '........', '........', '........', '........', '########'],
	'"': ['..#..#..', '..#..#..', '..#..#..', '........', '........', '........', '........', '........', '........'],
	'!': ['....#...', '...###..', '...###..', '....#...', '....#...', '........', '....#...', '........', '........'],
	'`': ['.....##.', '.....##.', '.....#..', '......#.', '........', '........', '........', '........', '........']
};

class QnxShell extends Program {
	static get menuTitle() {
		return 'QNX';
	}

	// The file system persists while the page is open, like the disk would.
	static async loadFileSystem() {
		if (QnxShell.fileSystem) return QnxShell.fileSystem;
		const url = (window.ICON_CONFIG && window.ICON_CONFIG.qnxDisk) || 'qnx/icon-disk.json';
		try {
			const response = await fetch(url);
			if (!response.ok) throw new Error(response.status);
			QnxShell.fileSystem = QnxFileSystem.fromImage(await response.json());
			QnxShell.fromImage = true;
		} catch (error) {
			console.log('QNX: no disk image (' + url + '), using the built-in tree');
			QnxShell.fileSystem = QnxFileSystem.builtIn(Object.keys(QnxShell.prototype.commandTable()).filter((n) => !QnxShell.BUILTINS.has(n)));
			QnxShell.fromImage = false;
		}
		// The changes kept from earlier visits, by House or by the shell.
		const fs = QnxShell.fileSystem;
		if (typeof HouseFileStore !== 'undefined' && !fs.houseApplied) {
			fs.houseApplied = true;
			HouseFileStore.apply(fs, HouseFileStore.read());
		}
		fs.dirty = false;
		return fs;
	}

	// options (for House's QNX icon): cwd, the directory to start in; banner,
	// print House's return banner; onExit, called when Control d is typed at
	// the top-level prompt (instead of nothing happening).
	constructor(simulator, user = 'root', options = {}) {
		super(simulator);
		this.options = options || {};
		this.user = QNX_USERS[user] ? user : 'root';
		this.grid = [];
		this.row = 0;
		this.col = 0;
		this.mode = 'busy';          // busy, prompt, stdin, help, logoff, waitkey
		this.line = '';
		this.path = QNX_DEFAULT_PATH;
		this.depth = 0;               // nested shells (sh)
		this.clockOffset = QnxShell.clockOffset || 0;
		this.loginTime = QnxFileSystem.now(this.clockOffset);
		this.timers = [];
		this.alive = true;
		this.clearGrid();
	}

	get isRoot() {
		return this.user === 'root';
	}

	// The screen colours, set by set_colour; they last until the page is reloaded.
	get background() {
		return QNX_COLOURS[(QnxShell.colours || [5, 16])[0]][1];
	}

	get foreground() {
		return QNX_COLOURS[(QnxShell.colours || [5, 16])[1]][1];
	}

	get prompt() {
		return this.isRoot ? '$ ' : '% ';
	}

	async start() {
		this.render();
		this.fs = await QnxShell.loadFileSystem();
		if (!this.alive) return;
		this.home = this.fs.lookup(QNX_USERS[this.user].home, this.fs.root) || this.fs.root;
		this.cwd = this.home;
		if (this.options.onExit) {
			// Opened from House: no login, start where House says.
			const start = this.options.cwd && this.fs.lookup(this.options.cwd, this.fs.root);
			if (start && start.isDir) this.cwd = start;
			if (this.options.editor) {
				// From the editor's pencil: the bar centred and inverse, then a
				// blank line (seen on 4.10.05).
				const bar = this.options.french ? '=====  Pour quitter QNX, appuyer sur <CTRL> d  ====='
					: '=====  To return from QNX enter <CTRL> d  =====';
				this.write(' '.repeat(Math.floor((80 - bar.length) / 2)));
				this.write(bar, { inverse: true });
				this.write('\n\n');
			} else if (this.options.banner) {
				this.write('=====  To return from QNX enter <CTRL> d  =====\n');
			}
		} else {
			this.write('Cluster set to 1\n');
			// Run the user's .login, as login does.
			const login = this.home.child('.login');
			if (login && login.data !== null) {
				for (const command of this.textLines(login.data)) this.execute(command);
			}
		}
		this.showPrompt();
	}

	stop() {
		this.alive = false;
		this.timers.forEach(clearTimeout);
		this.timers = [];
	}

	later(fn, ms) {
		this.timers.push(setTimeout(() => { if (this.alive) fn(); }, ms));
	}

	// ----- Screen -------------------------------------------------------

	// 80 columns, or 40 after lo_res (until hi_res). The tty does not know:
	// programs still lay their lines out for 80, and they wrap at 40.
	get cols() {
		return QnxShell.columns || QNX_COLS;
	}

	blankRow() {
		return Array.from({ length: QNX_COLS }, () => ({ ch: ' ', inverse: false, underline: false }));
	}

	clearGrid() {
		this.grid = Array.from({ length: QNX_ROWS }, () => this.blankRow());
		this.row = 0;
		this.col = 0;
	}

	newline() {
		this.col = 0;
		if (++this.row >= QNX_ROWS) {
			this.grid.shift();
			this.grid.push(this.blankRow());
			this.row = QNX_ROWS - 1;
		}
	}

	// Write text at the cursor. "\n" starts a new line; long lines wrap.
	write(text, style = {}) {
		for (const ch of text) {
			if (ch === '\n') {
				this.newline();
				continue;
			}
			if (this.col >= this.cols) this.newline();
			this.grid[this.row][this.col++] = { ch, inverse: !!style.inverse, underline: !!style.underline };
		}
	}

	writeLines(lines) {
		for (const line of lines) this.write(line + '\n');
	}

	render() {
		if (!this.alive) return;
		if (this.helpPages && (this.mode === 'help' || this.mode === 'helpTopic')) return this.renderHelp();
		const ctx = this.ctx;
		const h = TEXT_CELL_HEIGHT;
		ctx.fillStyle = this.background;
		ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
		const cols = this.cols;
		const w = 640 / cols;
		for (let r = 0; r < QNX_ROWS; r++) {
			const cells = this.grid[r];
			for (let c = 0; c < cols; c++) {
				const cell = cells[c];
				const x = c * w;
				const y = r * h;
				let color = this.foreground;
				if (cell.inverse) {
					ctx.fillStyle = this.foreground;
					ctx.fillRect(x, y, w, h);
					color = this.background;
				}
				if (cell.ch !== ' ') {
					// The console's letters sit 1 pixel left of their cells in
					// 80 columns and 2 in 40, and its _ two ICON rows higher
					// than the font's (measured on 4.10.05).
					const up = cell.ch === '_' ? 4 : 0;
					if (cols === 40) this.font.drawText40(cell.ch, x - 2, y - up, color);
					else this.font.drawText80(cell.ch, x - 1, y - up, color);
				}
				if (cell.underline) {
					ctx.fillStyle = color;
					ctx.fillRect(x, y + h - 2, w, 2);
				}
			}
		}
		// The cursor: a solid block, as on the real console.
		if (['prompt', 'stdin', 'helpTopic', 'waitkey', 'key'].includes(this.mode)) {
			const col = Math.min(this.col, cols - 1);
			ctx.fillStyle = this.foreground;
			ctx.fillRect(col * w, this.row * h, w, h);
		}
	}

	setScreenOpacity() {
		this.render();
	}

	showPrompt() {
		if (QnxShell.pendingApb) {
			this.write(QnxShell.pendingApb + '\n');
			QnxShell.pendingApb = null;
		}
		this.mode = 'prompt';
		this.line = '';
		if (this.fs) this.fs.keep();    // what a program changed while it ran
		this.write(this.prompt);
		this.render();
	}

	// ----- Keyboard -----------------------------------------------------

	handleInput(event) {
		if (!this.alive) return;
		let key = event.key || '';
		const ctrl = event.ctrlKey && !event.altKey;
		if (event.preventDefault && (key.length === 1 || key === 'Enter' || key === 'Backspace' || key === 'Tab')) {
			event.preventDefault();
		}
		if (this.mode === 'help') return this.helpKey(key);
		if (this.mode === 'waitkey') return this.waitKey(key, ctrl);
		if (this.mode === 'hung') return;
		if (this.mode === 'key') {
			// onKey answers true (done: the prompt follows), 'handled' (it
			// has gone on itself) or false (not a key it takes). Enter is
			// passed only to those marked enter.
			// A Control c is passed only to those with a ctrlC of their own.
			const onKey = this.onKey;
			const ctrlC = ctrl && /^c$/i.test(key) && onKey.ctrlC;
			if (!ctrlC && (ctrl || !(key.length === 1 || (key === 'Enter' && onKey.enter)))) return;
			const answer = ctrlC ? onKey.ctrlC() : onKey(key);
			if (!answer) return;
			if (this.onKey === onKey) this.onKey = null;
			if (answer === true || this.mode === 'key' && !this.onKey) {
				if (this.mode === 'key') this.mode = 'busy';
			}
			if (answer === true || this.mode === 'busy') this.showPrompt();
			return;
		}
		if (this.mode === 'logoff') {
			if (ctrl && /^z$/i.test(key)) this.finishLogoff();
			return;
		}
		if (this.mode !== 'prompt' && this.mode !== 'stdin' && this.mode !== 'helpTopic') return;

		if (ctrl) {
			const letter = key.toLowerCase();
			if (letter === 'd' && this.mode === 'stdin') {
				// Control d ends the input; what was typed on the line counts.
				this.stdinEof = true;
				if (this.line) {
					this.stdinLines.push(this.line);
					this.line = '';
					this.write('\n');
				}
				this.endStdin();
			} else if (letter === 'd' && this.mode === 'prompt' && this.line === '' && this.depth > 0) {
				// Control d leaves a nested shell (inferred from login's help).
				this.depth--;
				this.write('\n');
				this.showPrompt();
			} else if (letter === 'd' && this.mode === 'prompt' && this.line === '' && this.options.onExit) {
				const onExit = this.options.onExit;
				this.stop();
				onExit();
			} else if (letter === 'c' && this.mode === 'stdin' && this.stdinCtrlC) {
				// A program's question: the prompt follows it on the same
				// line, or Control c is ignored (as recorded for each).
				const how = this.stdinCtrlC;
				if (how === 'ignore') return;
				if (typeof how === 'function') {
					// The program decides (led: a new line and its prompt).
					this.line = '';
					this.stdinOneLine = false;
					this.stdinCtrlC = null;
					this.stdinLines = null;
					this.stdinThen = null;
					this.mode = 'busy';
					how();
					if (this.mode === 'busy') this.showPrompt();
					return;
				}
				this.stdinOneLine = false;
				this.stdinCtrlC = null;
				this.stdinLines = null;
				this.stdinThen = null;
				if (how === 'newline') this.write('\n');
				this.showPrompt();
			} else if (letter === 'c') {
				// Break: abandon the line (inferred). Help's topic prompt
				// ignores it and keeps what is typed (as recorded).
				if (this.mode !== 'helpTopic') {
					this.write('\n');
					this.showPrompt();
				}
			}
			return;
		}
		if (key === 'Enter') {
			const line = this.line;
			this.line = '';
			if (this.mode !== 'helpTopic') this.write('\n');
			if (this.mode === 'prompt') {
				this.mode = 'busy';
				if (line.trim()) this.execute(line);
				if (this.mode === 'busy') this.showPrompt();
			} else if (this.mode === 'stdin') {
				this.stdinLines.push(line);
				if (this.stdinOneLine) this.endStdin();
				else this.render();
			} else {
				this.helpTopicEntered(line);
			}
			return;
		}
		if (key === 'Backspace' || key === 'Rubout') {
			if (this.line.length > 0) {
				this.line = this.line.slice(0, -1);
				if (this.mode !== 'helpTopic') this.backspace();
				this.render();
			}
			return;
		}
		if (key === 'Tab') key = ' ';
		if (key.length === 1 && !event.metaKey && !event.altKey) {
			if (this.line.length >= (this.mode === 'helpTopic' ? 59 : 200)) return;   // help takes 59 (as recorded)
			this.line += key;
			if (this.mode !== 'helpTopic') this.write(key);
			this.render();
		}
	}

	backspace() {
		if (this.col === 0 && this.row > 0) {
			this.row--;
			this.col = this.cols;
		}
		this.col--;
		this.grid[this.row][this.col] = { ch: ' ', inverse: false, underline: false };
	}

	// ----- Command lines --------------------------------------------------

	// Split a command line into words. Double quotes keep spaces in a word.
	tokenize(line) {
		const words = [];
		let word = null;
		let quoted = false;
		for (const ch of line) {
			if (ch === '"') {
				quoted = !quoted;
				if (word === null) word = '';
				continue;
			}
			if (!quoted && (ch === ' ' || ch === '\t')) {
				if (word !== null) words.push(word);
				word = null;
				continue;
			}
			word = (word || '') + ch;
		}
		if (word !== null) words.push(word);
		return words;
	}

	// Run one command line: words, redirection (> >> <), pipes (|) and a
	// trailing & (run "in the background", which here just runs it).
	execute(line, stdin = null) {
		const stages = line.split('|');
		let input = stdin;
		for (let i = 0; i < stages.length; i++) {
			const last = i === stages.length - 1;
			const result = this.runStage(stages[i], input, !last);
			if (result === undefined) return;           // waiting for keyboard input
			input = result;
		}
	}

	runStage(text, stdin, captureOutput) {
		let words = this.tokenize(text.replace(/&\s*$/, ''));
		let outFile = null;
		let append = false;
		let inFile = null;
		const rest = [];
		// type and stype are sh's own and take > and < as text: "type b >t"
		// prints "b >t" (seen on 4.10.05).
		const literal = ['type', 'stype'].includes(words[0]);
		// A bare > >> or < takes the next word as its file: "echo a > b"
		// works on the real system (seen on 4.10.05).
		const list = literal ? [] : words;
		for (let i = 0; i < list.length; i++) {
			const word = list[i];
			const target = (n) => word.length > n ? word.slice(n) : (i + 1 < list.length ? list[++i] : '');
			if (word.startsWith('>>')) { outFile = target(2); append = true; }
			else if (word.startsWith('>')) { outFile = target(1); append = false; }
			else if (word.startsWith('<')) inFile = target(1);
			else rest.push(word);
		}
		if (!literal) words = rest;
		if (words.length === 0) return '';
		const name = words[0];
		const args = words.slice(1);

		if (inFile !== null) {
			const node = this.fs.lookup(inFile, this.cwd);
			if (!node || node.isDir) {
				this.write(inFile + ' : unable to match file\n');
				return '';
			}
			stdin = this.textOf(node);
		}

		// "+zz - unknown shell option" (seen on 4.10.05, run by ws).
		if (name.startsWith('+')) {
			this.write(name + ' - unknown shell option\n');
			this.status = 1;
			return '';
		}
		const command = this.findCommand(name);
		this.commandName = name.slice(name.lastIndexOf('/') + 1);
		if (!command) {
			this.write(command === null ? 'Not available\n' : 'Cmd not found\n');
			this.status = 1;
			return '';
		}

		// Output goes to the screen, a file or the next command in a pipe.
		const buffer = [];
		const redirect = outFile !== null || captureOutput;
		const out = redirect ? (s) => buffer.push(s) : (s) => this.write(s);
		const io = { out, stdin, err: (s) => this.write(s) };

		const commandNeedsKeyboard = command.readsStdin && stdin === null && command.readsStdin(args);
		if (commandNeedsKeyboard) {
			// Collect lines until Control d, then run the command on them.
			this.mode = 'stdin';
			this.stdinLines = [];
			this.stdinThen = (lines) => {
				const input = lines.map((l) => l + '\x1e').join('');
				this.mode = 'busy';
				io.stdin = input;
				command.run.call(this, args, io);
				if (outFile !== null) this.writeRedirect(outFile, buffer.join(''), append);
				this.fs.keep();
			};
			this.render();
			return undefined;
		}

		command.run.call(this, args, io);
		if (outFile !== null) {
			this.writeRedirect(outFile, buffer.join(''), append);
			this.fs.keep();
			return '';
		}
		this.fs.keep();
		return buffer.join('');
	}

	endStdin() {
		const lines = this.stdinLines;
		const then = this.stdinThen;
		this.stdinLines = null;
		this.stdinThen = null;
		then(lines);
		if (this.mode === 'busy') this.showPrompt();
	}

	writeRedirect(path, text, append) {
		const data = QnxShell.encodeText(text).replace(/\n/g, '\x1e');
		const target = this.fs.lookup(path, this.cwd);
		const date = QnxFileSystem.now(this.clockOffset);
		if (!this.isRoot || (target && target.isDir)) {
			this.write(path + ' : permission denied\n');
			return;
		}
		if (target) {
			this.fs.setData(target, (append ? this.textOf(target) : '') + data, date);
			return;
		}
		const place = this.fs.parentFor(path, this.cwd);
		if (!place) {
			this.write(path + ' : permission denied\n');
			return;
		}
		this.fs.setData(this.fs.newFile(place.dir, place.name, date), data, date);
	}

	// Find a command: built into the shell, or a file on the search path.
	// Returns the command, undefined if there is no such file, or null if the
	// file exists but the simulator doesn't run it.
	findCommand(name) {
		const table = this.commandTable();
		if (QnxShell.BUILTINS.has(name)) return table[name];
		let node = null;
		if (name.includes('/') || name.includes(':')) {
			node = this.fs.lookup(name, this.cwd);
		} else {
			for (const dir of this.path.split('!').slice(1, -1)) {
				node = this.fs.lookup(dir + name, this.cwd);
				if (node && !node.isDir) break;
				node = null;
			}
		}
		if (!node || node.isDir) return undefined;
		const base = node.name;
		const known = table[base];
		// Only the real commands' files run the simulated commands.
		const inPlace = node.parent && ['/cmds', '/util'].includes(node.parent.path);
		if (known && inPlace) this.commandPath = node.path;
		return known && inPlace ? known : null;
	}

	// Text of a file as it would print: RS ends a line.
	// Text as typed -> ICON bytes: an accented letter is 0x19, the accent's
	// letter and the base letter; other characters are code page 437.
	static encodeText(text) {
		const accents = { '\u0300': 'A', '\u0301': 'B', '\u0302': 'C', '\u0303': 'D', '\u0308': 'H', '\u0327': 'K' };
		let out = '';
		for (const ch of text) {
			if (ch.charCodeAt(0) < 0x80) {
				out += ch;
				continue;
			}
			const sign = Object.keys(QNX_SIGNS).find((k) => QNX_SIGNS[k] === ch);
			if (sign) {
				out += '\x19' + sign;
				continue;
			}
			const parts = ch.normalize('NFD');
			if (parts.length === 2 && accents[parts[1]] && /[A-Za-z]/.test(parts[0])) {
				out += '\x19' + accents[parts[1]] + parts[0];
				continue;
			}
			const code = typeof CP437_TO_UNICODE !== 'undefined' ? CP437_TO_UNICODE.indexOf(ch.charCodeAt(0)) : -1;
			out += code >= 0x80 ? String.fromCharCode(code) : '?';
		}
		return out;
	}

	textOf(node) {
		return node.data || '';
	}

	textLines(data) {
		const lines = this.decodeText(data).split('\n');
		if (lines[lines.length - 1] === '') lines.pop();
		return lines;
	}

	// ICON text: RS (0x1E) ends a line; 0x19 + accent + letter is an accented
	// letter (icon-emu's host text conversion); other bytes are code page 437.
	decodeText(data) {
		const accents = { 0x41: '̀', 0x42: '́', 0x43: '̂', 0x44: '̃', 0x48: '̈', 0x4B: '̧' };
		let out = '';
		for (let i = 0; i < data.length; i++) {
			const c = data.charCodeAt(i);
			if (c === 0x1E || c === 0x0A) out += '\n';
			else if (c === 0x0D) continue;
			else if (c === 0x19 && i + 1 < data.length && QNX_SIGNS[data[i + 1]]) {
				out += QNX_SIGNS[data[++i]];
			} else if (c === 0x19 && i + 2 < data.length && accents[data.charCodeAt(i + 1)]) {
				out += (data[i + 2] + accents[data.charCodeAt(i + 1)]).normalize('NFC');
				i += 2;
			} else if (c >= 0x80 && typeof CP437_TO_UNICODE !== 'undefined') out += String.fromCharCode(CP437_TO_UNICODE[c]);
			else if (c < 0x20 || c === 0x7F) out += ' ';
			else out += data[i];
		}
		return out;
	}

	// Files matching a name that may hold * and ? in its last part.
	match(pattern) {
		const slash = pattern.lastIndexOf('/');
		const last = pattern.slice(slash + 1);
		if (!/[*?]/.test(last)) {
			const node = this.fs.lookup(pattern, this.cwd);
			return node ? [{ node, name: pattern }] : [];
		}
		const dirPath = slash >= 0 ? pattern.slice(0, slash + 1) : '';
		const dir = dirPath ? this.fs.lookup(dirPath, this.cwd) : this.cwd;
		if (!dir || !dir.isDir) return [];
		const re = this.globToRegExp(last);
		return dir.children.filter((c) => !c.isDir && re.test(c.name))
			.sort((a, b) => this.compare(a.name, b.name))
			.map((node) => ({ node, name: dirPath + node.name }));
	}

	globToRegExp(glob) {
		const body = glob.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.');
		return new RegExp('^' + body + '$');
	}

	compare(a, b) {
		return a < b ? -1 : a > b ? 1 : 0;
	}

	formatDate(date) {
		if (!date || (date.y === 1980 && date.mo === 1 && date.d === 1)) return ' 0-----80';
		return `${pad(date.d, 2)}-${QNX_MONTHS[date.mo - 1]}-${two(date.y % 100)}`;
	}

	formatTime12(date) {
		const h = date ? date.h : 0;
		const mi = date ? date.mi : 0;
		return `${pad(h % 12 || 12, 2)}:${two(mi)}${h >= 12 ? 'pm' : 'am'}`;
	}

	longDate(date) {
		return `${QNX_LONG_MONTHS[date.mo - 1]} ${pad(date.d, 2)} ${pad(date.y, 4)}    ` +
			`${pad(date.h % 12 || 12, 2)}:${two(date.mi)}:${two(date.s)} ${date.h >= 12 ? 'pm' : 'am'}`;
	}

	letters(bits, dir) {
		// files +v shows the five permission letters highest bit first.
		const table = dir ? [[0x10, 'm'], [0x08, 'b'], [0x04, 'c'], [0x02, '-'], [0x01, 'r']]
			: [[0x10, 'm'], [0x08, 'e'], [0x04, 'a'], [0x02, 'w'], [0x01, 'r']];
		return table.map(([bit, c]) => (bits & bit ? c : '-')).join('');
	}

	// ----- Commands -----------------------------------------------------

	commandTable() {
		if (QnxShell.commands) return QnxShell.commands;
		const usage = (version, text) => function (args, io) {
			if (version) io.out(version + '\n');
			io.out(text + '\n');
		};
		QnxShell.commands = {
			// Built into the shell
			cd: { run: QnxShell.prototype.cmdCd },
			type: { run(args, io) { io.out(args.join(' ') + '\n'); } },
			stype: { run(args, io) { io.out(args.join(' ') + ' '); } },
			path: { run: QnxShell.prototype.cmdPath },
			pri: { run() {} },
			exit: { run: QnxShell.prototype.cmdExit },
			// In /cmds
			apb: { run: QnxShell.prototype.cmdApb },
			cat: { run: QnxShell.prototype.cmdCat, readsStdin: (args) => args.length === 0 },
			chattr: { run: QnxShell.prototype.cmdChattr },
			copy: { run: QnxShell.prototype.cmdCopy, readsStdin: (args) => args.length === 0 },
			date: { run: QnxShell.prototype.cmdDate },
			def_server: { run: QnxShell.prototype.cmdDefServer },
			diff: { run: QnxShell.prototype.cmdDiff },
			drel: { run: QnxShell.prototype.cmdDrel },
			dump: { run: QnxShell.prototype.cmdDump },
			echo: { run(args, io) { io.out(args.join(' ') + '\n'); } },
			eo: { run: QnxShell.prototype.cmdEo, readsStdin: (args) => QnxShell.eoNames(args).length === 1 },
			files: { run: QnxShell.prototype.cmdFiles },
			frel: { run: QnxShell.prototype.cmdFrel },
			logoff: { run: QnxShell.prototype.cmdLogoff },
			locate: { run: QnxShell.prototype.cmdLocate },
			ls: { run: QnxShell.prototype.cmdLs },
			mkdir: { run: QnxShell.prototype.cmdMkdir },
			net: { run: QnxShell.prototype.cmdNet },
			msort: { run: QnxShell.prototype.cmdMsort },
			nacc: { run: QnxShell.prototype.cmdNacc },
			p: { run: QnxShell.prototype.cmdP, readsStdin: (args) => !args.some((a) => !a.startsWith('+')) },
			pwd: { run(args, io) { io.out('[1]1:' + this.cwd.path + '\n'); } },
			query: { run: QnxShell.prototype.cmdQuery },
			search: { run: QnxShell.prototype.cmdSearch },
			sh: { run() { this.depth++; } },
			size: { run: QnxShell.prototype.cmdSize },
			slice: { run: QnxShell.prototype.cmdSlice },
			split: { run: QnxShell.prototype.cmdSplit, readsStdin: (args) => args.some((a) => !a.startsWith('s=')) },
			sort: { run: QnxShell.prototype.cmdSort, readsStdin: (args) => !args.some((a) => !/^[+\-]|=/.test(a)) },
			task: { run: QnxShell.prototype.cmdTask },
			wc: { run: QnxShell.prototype.cmdWc, readsStdin: (args) => !args.some((a) => !a.startsWith('-')) },
			who: { run: QnxShell.prototype.cmdWho },
			xlat: { run: QnxShell.prototype.cmdXlat, readsStdin: (args) => args.some((a) => !a.startsWith('+')) },
			zap: { run: QnxShell.prototype.cmdZap },
			// In /util
			clearscreen: { run() { this.clearGrid(); } },
			edit: { run: QnxShell.prototype.cmdEdit },
			edite: { run: QnxShell.prototype.cmdEdit },
			help: { run: QnxShell.prototype.cmdHelp },
			house: { run: QnxShell.prototype.cmdHouse },
			say: { run: QnxShell.prototype.cmdSay },
			set_colour: { run: QnxShell.prototype.cmdSetColour },
			silence: { run(args, io) { if (args.length) io.out('use: silence\n'); } },
			wait_for_char: { run: QnxShell.prototype.cmdWaitForChar },
			// The rest of /cmds and /util (see "The rest of /cmds and /util")
			arch: { run: QnxShell.prototype.cmdRecorded },
			assign_printer: { run: QnxShell.prototype.cmdRecorded },
			attach_net: { run: QnxShell.prototype.cmdRecorded },
			attach_printer: { run: QnxShell.prototype.cmdAttachPrinter },
			backup: { run: QnxShell.prototype.cmdRecorded },
			bbt: { run: QnxShell.prototype.cmdRecorded },
			cancel_macro: { run: QnxShell.prototype.cmdRecorded },
			chkfsys: { run: QnxShell.prototype.cmdChkfsys },
			convert_net: { run: QnxShell.prototype.cmdRecorded },
			convert_pass: { run: QnxShell.prototype.cmdConvertPass },
			convert_phrase: { run: QnxShell.prototype.waitForInput },
			dcheck: { run: QnxShell.prototype.cmdDcheck },
			dcopy: { run: QnxShell.prototype.cmdRecorded },
			decode_phrase: { run: QnxShell.prototype.waitForInput },
			delete_user: { run: QnxShell.prototype.cmdDeleteUser },
			detach_net: { run: QnxShell.prototype.cmdDetachNet },
			detach_printer: { run: QnxShell.prototype.cmdDetachPrinter },
			dfs: { run: QnxShell.prototype.cmdRecorded },
			dinit: { run: QnxShell.prototype.cmdDinit },
			encode_phrase: { run: QnxShell.prototype.waitForInput },
			fdformat: { run: QnxShell.prototype.cmdRecorded },
			gks: { run(args, io) { io.out('use gks_start'); } },
			gks_start: { run: QnxShell.prototype.cmdGksStart },
			gks_stop: { run: QnxShell.prototype.cmdGksStop },
			gtask_start: { run: QnxShell.prototype.cmdGtaskStart },
			gtask_stop: { run: QnxShell.prototype.cmdGtaskStop },
			hdcp: { run: QnxShell.prototype.cmdRecorded },
			hi_res: { run: QnxShell.prototype.cmdHiRes },
			lo_res: { run: QnxShell.prototype.cmdLoRes },
			icon_emul_start: { run: QnxShell.prototype.cmdRecorded },
			icon_emul_stop: { run: QnxShell.prototype.cmdRecorded },
			kill_dos: { run: QnxShell.prototype.cmdRecorded },
			kill_list: { run: QnxShell.prototype.cmdRecorded },
			kill_print: { run: QnxShell.prototype.cmdRecorded },
			kill_slist: { run: QnxShell.prototype.cmdRecorded },
			kill_sprint: { run: QnxShell.prototype.cmdRecorded },
			kill_vcs: { run: QnxShell.prototype.cmdKillVcs },
			led: { run: QnxShell.prototype.cmdLed },
			font_ed: { run: QnxShell.prototype.cmdFontEd },
			ied: { run: QnxShell.prototype.cmdIed },
			install_dos_pgm: { run: QnxShell.prototype.cmdInstallDos },
			alive: { run: QnxShell.prototype.cmdAlive },
			ws: { run: QnxShell.prototype.cmdWs },
			list: { run: QnxShell.prototype.cmdRecorded },
			login: { run: QnxShell.prototype.cmdLogin },
			lprrm: { run: QnxShell.prototype.cmdRecorded },
			make_dos_disk: { run: QnxShell.prototype.cmdRecorded },
			mount: { run: QnxShell.prototype.cmdMount },
			naplps_off: { run: QnxShell.prototype.cmdRecorded },
			naplps_on: { run: QnxShell.prototype.cmdNaplpsOn },
			naplps_start: { run: QnxShell.prototype.cmdNaplpsStart },
			naplps_stop: { run: QnxShell.prototype.cmdRecorded },
			new_password: { run: QnxShell.prototype.cmdNewPassword },
			new_user: { run: QnxShell.prototype.cmdNewUser },
			nv_config: { run: QnxShell.prototype.cmdNvConfig },
			old_arch: { run: QnxShell.prototype.cmdRecorded },
			park: { run: QnxShell.prototype.cmdPark },
			print: { run: QnxShell.prototype.cmdRecorded },
			'print.f': { run: QnxShell.prototype.cmdRecorded },
			'print.f.lg': { run: QnxShell.prototype.cmdRecorded },
			qdos: { run: QnxShell.prototype.cmdQdos },
			qdos_poll: { run: QnxShell.prototype.waitForInput },
			qdos_spool: { run: QnxShell.prototype.waitForInput },
			qnx_tty_start: { run() { this.clearGrid(); } },
			qnx_tty_stop: { run() { this.clearGrid(); } },
			scsi_config: { run: QnxShell.prototype.cmdRecorded },
			set_boot_type: { run: QnxShell.prototype.cmdRecorded },
			set_display: { run: QnxShell.prototype.cmdSetDisplay },
			setup: { run: QnxShell.prototype.cmdRecorded },
			slist: { run: QnxShell.prototype.cmdRecorded },
			sound_start: { run: QnxShell.prototype.cmdRecorded },
			sound_stop: { run: QnxShell.prototype.cmdRecorded },
			speech_start: { run: QnxShell.prototype.cmdSpeechStart },
			speech_stop: { run: QnxShell.prototype.cmdSpeechStop },
			sprint: { run: QnxShell.prototype.cmdRecorded },
			stop_data_mgr: { run: QnxShell.prototype.cmdRecorded },
			stop_dbase: { run: QnxShell.prototype.cmdRecorded },
			stop_mmgr: { run: QnxShell.prototype.cmdStopMmgr },
			stop_win_mgr: { run: QnxShell.prototype.cmdRecorded },
			stty: { run: QnxShell.prototype.cmdStty },
			tcap: { run: QnxShell.prototype.cmdRecorded },
			update_pass: { run: QnxShell.prototype.cmdRecorded },
			verify_net: { run: QnxShell.prototype.cmdRecorded }
		};
		return QnxShell.commands;
	}

	// apb: an all-points bulletin to every monitor on the network, shown the
	// next time each user's shell gives its prompt. Here the network is this
	// workstation, so it appears at the next prompt (seen on 4.10.05:
	// "** APB (11:37): test one **" right after sending). A later apb
	// replaces one not yet shown. The hour is assumed to be 24-hour.
	cmdApb(args, io) {
		const text = args.join(' ');
		if (text.length > 63) return io.out('APB: Message is too long.\n');
		const t = QnxFileSystem.now(this.clockOffset);
		QnxShell.pendingApb = `** APB (${t.h}:${two(t.mi)}): ${text ? text + ' ' : ''}**`;
	}

	cmdCd(args) {
		if (args.length === 0) {
			this.cwd = this.home;
			return;
		}
		const node = this.fs.lookup(args[0], this.cwd);
		if (!node || !node.isDir) this.write('cd failed\n');
		else this.cwd = node;
	}

	cmdPath(args, io) {
		if (args[0] === '?') io.out('path ' + this.path + '\n');
		else this.path = args.length ? args[0] : QNX_DEFAULT_PATH;
	}

	cmdExit() {
		if (this.depth > 0) this.depth--;
	}

	cmdLs(args, io) {
		const use = () => io.out('use: ls [directory] [+modified] [-sort] [p=pattern]\n');
		let dirName = null;
		let sort = true;
		let pattern = null;
		for (let i = 0; i < args.length; i++) {
			const a = args[i];
			if (/^\+m/.test(a)) continue;
			if (/^-s/.test(a)) sort = false;
			else if (a.startsWith('p=')) {
				if (pattern !== null) return io.out('LS: multiple patterns specified.\n');
				pattern = this.globToRegExp(a.slice(2));
			} else if (i === 0 && !/^[+\-]/.test(a)) dirName = a;
			else return use();
		}
		const dir = dirName === null ? this.cwd : this.fs.lookup(dirName, this.cwd);
		if (!dir) return io.out(dirName + ': Unable to open\n');
		if (!dir.isDir) return io.out('[1]1:' + dir.path + ' : permission denied\n');
		let entries = dir.children.filter((c) => !pattern || pattern.test(c.name));
		if (sort) entries = [...entries].sort((a, b) => this.compare(a.name, b.name));
		const cells = entries.map((c) => ((c.isDir ? '+' : ' ') + c.name).padEnd(17) + ' ');
		const rows = Math.ceil(cells.length / 4);
		for (let r = 0; r < rows; r++) {
			let line = '';
			for (let c = 0; c < 4; c++) {
				const cell = cells[c * rows + r];
				if (cell) line += cell;
			}
			io.out(line.trimEnd() + '\n');
		}
	}

	cmdCat(args, io) {
		if (args.length === 0) {
			io.out(this.decodeText(io.stdin || ''));
			return;
		}
		for (const arg of args) {
			if (arg.startsWith('-') || arg.startsWith('+')) {
				io.err(arg + ' : bad pathname\n');
				continue;
			}
			const found = this.match(arg);
			if (found.length === 0 || found.some((f) => f.node.isDir && !/[*?]/.test(arg))) {
				io.err(arg + ' : unable to match file\n');
				continue;
			}
			for (const { node } of found) io.out(this.decodeText(this.textOf(node)));
		}
	}

	cmdCopy(args, io) {
		const options = args.filter((a) => /^[+\-]/.test(a));
		for (const option of options) {
			if (!/^(-d|\+p)/.test(option)) return io.out(option + ' - Invalid option\n');
		}
		const names = args.filter((a) => !/^[+\-]/.test(a));
		if (names.length === 0) return io.out(this.decodeText(io.stdin || ''));
		const from = this.fs.lookup(names[0], this.cwd);
		if (!from || from.isDir) return io.err(names[0] + ' : unable to match file\n');
		if (names.length === 1) return io.out(this.decodeText(this.textOf(from)));
		const to = this.fs.lookup(names[1], this.cwd);
		const date = options.some((o) => o.startsWith('-d')) ? QnxFileSystem.now(this.clockOffset) : from.date;
		if (!this.isRoot || (to && to.isDir)) {
			return io.err('[1]1:' + (to ? to.path : names[1]) + ' : permission denied\n');
		}
		if (to) return this.fs.setData(to, this.textOf(from), date);
		const place = this.fs.parentFor(names[1], this.cwd);
		if (!place) return io.err(names[1] + ' : permission denied\n');
		const node = this.fs.newFile(place.dir, place.name, date);
		this.fs.setData(node, this.textOf(from), date);
		node.size = from.size;
		node.blocks = from.blocks;
		node.partial = from.partial;
	}

	cmdZap(args, io) {
		if (args.length === 0) return io.out('[1.2]\nuse: zap file\n');
		for (const arg of args) {
			const node = this.fs.lookup(arg, this.cwd);
			if (!node || !node.parent) {
				io.out(arg + ' : unable to match file\n');
			} else if (!this.isRoot) {
				io.out('ZAP: unable to zap\n');
			} else {
				// zap removes a directory too, with everything in it (seen on 4.10.05).
				const parent = node.parent;
				if (this.cwd === node || this.fs.partsOf(this.cwd).join('/').startsWith(this.fs.partsOf(node).join('/') + '/')) {
					this.cwd = parent;
				}
				this.fs.removeNode(node);
				io.out(arg + ': file zapped\n');
			}
		}
	}

	cmdFrel(args, io) {
		if (args.length === 0) return io.out('[1.2]\nuse: frel file [file]*\n');
		// frel frees unused blocks at the end of a file: nothing to show.
		for (const arg of args) {
			if (!this.fs.lookup(arg, this.cwd)) io.out(arg + ' : unable to match file\n');
		}
	}

	cmdDrel(args, io) {
		if (args.length !== 1) return io.out('use: drel directory\n');
		const node = this.fs.lookup(args[0], this.cwd);
		if (!node || !node.isDir) return io.out(args[0] + ' : unable to match file\n');
		if (node === this.cwd) return io.out('You may not specify your current directory\n');
		if (node.children.length > 0) return io.out('Directory is NOT empty. Release all substructure first\n');
		if (!this.isRoot || !node.parent) return io.out(args[0] + ' : permission denied\n');
		this.fs.removeNode(node);
	}

	cmdMkdir(args, io) {
		if (args.length === 0 || args.length > 2) return io.out('[1.2]\nuse: mkdir directory [size]\n');
		const place = this.fs.parentFor(args[0], this.cwd);
		if (!this.isRoot || !place || place.dir.child(place.name)) {
			return io.out(args[0] + ' : permission denied\n');
		}
		const dir = place.dir.add(new QnxNode(place.name, true));
		this.fs.changed(dir);
		dir.date = QnxFileSystem.now(this.clockOffset);
		dir.first = this.fs.nextFirst++;
		dir.attr = 0x3F;
		dir.groupPerms = 0x01;
		dir.otherPerms = 0x01;
	}

	cmdSize(args, io) {
		if (args.length === 0) return io.out('use: size [file | x=file]*\n');
		let total = 0;
		let count = 0;
		for (const arg of args) {
			const found = arg.startsWith('x=') ? [] : this.match(arg);
			if (found.length === 0) {
				io.out(arg + ' : unable to match file\n');
				continue;
			}
			for (const { node, name } of found) {
				io.out(`${pad(node.size, 8)} chars in file: ${name}\n`);
				total += node.size;
				count++;
			}
		}
		if (count > 1) io.out(`Total: ${pad(total, 8)} chars\n`);
	}

	cmdWc(args, io) {
		const names = args.filter((a) => !a.startsWith('-'));
		const show = {
			chars: !args.some((a) => a.startsWith('-c')),
			words: !args.some((a) => a.startsWith('-w')),
			lines: !args.some((a) => a.startsWith('-l'))
		};
		const totals = [0, 0, 0];
		const report = (data, label) => {
			const counts = [data.length, (this.decodeText(data).match(/\S+/g) || []).length,
				(data.match(/[\x1e\n]/g) || []).length];
			counts.forEach((n, i) => { totals[i] += n; });
			io.out(this.wcLine(counts, show) + ' in file: ' + label + '\n');
		};
		if (names.length === 0) {
			report(io.stdin || '', 'stdin');
			return;
		}
		let count = 0;
		for (const name of names) {
			const found = this.match(name);
			if (found.length === 0) {
				io.out(name + ' : unable to match file\n');
				continue;
			}
			for (const { node, name: label } of found) {
				report(this.textOf(node), label);
				count++;
			}
		}
		if (count > 0) io.out('Total: ' + this.wcLine(totals, show) + '\n');
	}

	wcLine([chars, words, lines], show) {
		const parts = [];
		if (show.chars) parts.push(pad(chars, 7) + ' characters');
		if (show.words) parts.push(pad(words, 7) + ' words');
		if (show.lines) parts.push(pad(lines, 7) + ' lines');
		return parts.join(' ');
	}

	cmdSort(args, io) {
		const names = args.filter((a) => !/^[+\-]/.test(a) && !a.includes('='));
		let data = io.stdin || '';
		if (names.length > 1) return io.out(`SORT: ${names[1]} : you may only specify one sort file.\n`);
		if (names.length === 1) {
			const node = this.fs.lookup(names[0], this.cwd);
			if (!node || node.isDir) return io.out(names[0] + ' : unable to match file\n');
			data = this.textOf(node);
		}
		const reverse = args.includes('+r') || args.includes('+reverse');
		const fold = args.some((a) => /^\+f/.test(a));
		// Leading blanks are ignored (seen on 4.10.05).
		const key = (line) => {
			const k = line.replace(/^\s+/, '');
			return fold ? k.toLowerCase() : k;
		};
		const lines = this.textLines(data).sort((a, b) => this.compare(key(a), key(b)));
		if (reverse) lines.reverse();
		io.out(lines.map((l) => l + '\n').join(''));
	}

	cmdDump(args, io) {
		if (args.length === 0) return io.out('use: dump file [start [end]]\n                 dec   dec\n');
		const node = this.fs.lookup(args[0], this.cwd);
		if (!node || node.isDir) return io.out(args[0] + ' : unable to match file\n');
		const data = this.textOf(node);
		const start = args[1] !== undefined ? Number(args[1]) : 0;
		const end = args[2] !== undefined ? Number(args[2]) : data.length - 1;
		if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end < start) {
			return io.out('DUMP: Invalid offset specified.\n');
		}
		for (let offset = start - (start % 16); offset <= end && offset < data.length; offset += 16) {
			let hex = '';
			let text = '';
			for (let i = offset; i < offset + 16; i++) {
				if (i < start || i > end || i >= data.length) {
					hex += '   ';
					continue;
				}
				const c = data.charCodeAt(i);
				hex += ' ' + c.toString(16).toUpperCase().padStart(2, '0');
				text += c >= 0x20 && c < 0x7F ? data[i] : '.';
			}
			io.out(`${String(offset).padStart(4, '0')}: ${hex} ${text}`.trimEnd() + '\n');
		}
	}

	cmdDate(args, io) {
		if (args.length > 0) {
			if (args.some((a) => !/^[0-9]+$/.test(a) && !/^(am|pm)$/i.test(a) && !QnxShell.monthIndex(a))) {
				return io.out('DATE: Numbers may only contain the digits 0-9.\n      Separate each (hour, min ...) by a space\n');
			}
			if (!this.isRoot) return io.out('DATE: permission denied\n');   // inferred: "Only Site Administrators can change the date"
			const now = new Date(Date.now() + this.clockOffset);
			const ampm = args.find((a) => /^(am|pm)$/i.test(a));
			const n = args.filter((a) => a !== ampm);
			const day = Number(n[0]);
			const month = n[1] === undefined ? now.getMonth() + 1 : (QnxShell.monthIndex(n[1]) || Number(n[1]));
			let year = n[2] === undefined ? now.getFullYear() : Number(n[2]);
			if (year < 100) year += 1900;
			let hour = n[3] === undefined ? now.getHours() : Number(n[3]);
			const min = n[4] === undefined ? now.getMinutes() : Number(n[4]);
			const sec = n[5] === undefined ? now.getSeconds() : Number(n[5]);
			if (day < 1 || day > 31) return io.out('DATE: Invalid day\n');
			if (month < 1 || month > 12) return io.out('DATE: Invalid month\n');
			if (year < 1980 || year > 1995) return io.out('DATE: Invalid year\n');
			if (hour > 23) return io.out('DATE: Invalid hour\n');
			if (min > 59) return io.out('DATE: Invalid minute\n');
			if (sec > 59) return io.out('DATE: Invalid second\n');
			if (ampm && /pm/i.test(ampm) && hour < 12) hour += 12;
			if (ampm && /am/i.test(ampm) && hour === 12) hour = 0;
			this.clockOffset = new Date(year, month - 1, day, hour, min, sec).getTime() - Date.now();
			QnxShell.clockOffset = this.clockOffset;
			return;
		}
		const t = QnxFileSystem.now(this.clockOffset);
		io.out(`${pad(t.d, 2)}-${QNX_MONTHS[t.mo - 1]}-${two(t.y % 100)} ${pad(t.h % 12 || 12, 2)}:${two(t.mi)}:${two(t.s)} ${t.h >= 12 ? 'pm' : 'am'}\n`);
	}

	static monthIndex(word) {
		const i = QNX_MONTHS.findIndex((m) => word.toLowerCase().startsWith(m.toLowerCase()));
		return i >= 0 && word.length >= 3 ? i + 1 : 0;
	}

	cmdFiles(args, io) {
		let dirName = null;
		const opts = { current: false, dirs: false, sort: true, verbose: false, terse: false, pattern: null };
		for (const a of args) {
			if (/^\+c/.test(a)) opts.current = true;
			else if (/^\+d/.test(a)) opts.dirs = true;
			else if (/^\+m/.test(a)) continue;
			else if (/^-s/.test(a)) opts.sort = false;
			else if (/^-u/.test(a)) continue;
			else if (/^\+v/.test(a)) opts.verbose = true;
			else if (/^-v/.test(a)) opts.terse = true;
			else if (a.startsWith('p=')) opts.pattern = this.globToRegExp(a.slice(2));
			else if (!/^[+\-]/.test(a) && dirName === null) dirName = a;
			else return io.out(`FILES ${a} : unknown option\n`);
		}
		const dir = dirName === null ? this.cwd : this.fs.lookup(dirName, this.cwd);
		if (!dir || !dir.isDir) return io.out((dirName || '') + ': Unable to open\n');
		const prefix = dirName === null ? '' : (dirName.endsWith('/') ? dirName : dirName + '/');
		let blocks = 0;
		let count = 0;
		if (!opts.terse) {
			io.out(opts.verbose
				? ' Blks  X Loc   Grp Mem Attr   G-Perm-O    Date      Time Name\n'
				: ' Blks  Date      Time   Name\n');
		}
		const show = (node, name) => {
			blocks += node.blocks;
			count++;
			if (opts.terse) return io.out(name + '\n');
			if (opts.verbose) {
				const d = node.date;
				io.out(`${pad(node.blocks, 5)} ${pad(1, 2)} ${node.first.toString(16).toUpperCase().padStart(5, '0')} ` +
					`${pad(node.group, 3)} ${pad(node.member, 3)} ${this.letters(node.attr, node.isDir)} ` +
					`${this.letters(node.groupPerms, node.isDir)} ${this.letters(node.otherPerms, node.isDir)} ` +
					`${this.formatDate(d)} ${pad(d ? d.h : 0, 2)}:${two(d ? d.mi : 0)} ${name}\n`);
			} else {
				io.out(`${pad(node.blocks, 5)} ${this.formatDate(node.date)} ${this.formatTime12(node.date)} ${name}\n`);
			}
		};
		const walk = (node, rel) => {
			let children = node.children;
			if (opts.sort) children = [...children].sort((a, b) => this.compare(a.name, b.name));
			for (const c of children) {
				if (c.isDir !== opts.dirs) continue;
				if (opts.pattern && !opts.pattern.test(c.name)) continue;
				show(c, prefix + rel + c.name);
			}
			if (opts.current) return;
			for (const c of children) if (c.isDir) walk(c, rel + c.name + '/');
		};
		walk(dir, '');
		if (!opts.terse) io.out(`Total blocks: ${blocks}   Total files: ${count}\n`);
	}

	cmdChattr(args, io) {
		const options = args.filter((a) => /^[+\-]|=/.test(a));
		const names = args.filter((a) => !/^[+\-]|=/.test(a));
		if (options.length === 0 || names.length === 0) {
			io.out('[1.2]\n' +
				'use: chattr filename* [+date]  [g=group] [m=member] [n=name]\n' +
				'                      [s=stat] [a=attr]  [p=attr]   [pg=attr] [po=attr]\n' +
				'     where: stat = [+|-][bmu]\n' +
				'     where: attr = [+|-][rwaem]  - file\n' +
				'                   [+|-][rcbm]   - directory\n');
			return;
		}
		for (const name of names) {
			const node = this.fs.lookup(name, this.cwd);
			if (!node) {
				io.out(name + ' : unable to match file\n');
				continue;
			}
			if (!this.isRoot) {
				io.out('CHATTR: unable to change (w)\n');
				continue;
			}
			for (const option of options) {
				const m = /^(a|p|pg|po)=([+\-]?)([a-z]+)$/.exec(option);
				if (option === '+date' || option === '+d') {
					node.date = QnxFileSystem.now(this.clockOffset);
					continue;
				}
				if (!m) {
					if (/^n=/.test(option)) {
						const newName = option.slice(2);
						if (node.parent.child(newName)) io.out('CHATTR: filename already exists\n');
						else this.fs.rename(node, newName);
						continue;
					}
					if (/^[gms]=/.test(option)) continue;
					return io.out('CHATTR: unknown attribute\n');
				}
				const bitsFor = node.isDir ? { r: 0x01, c: 0x04, b: 0x08, m: 0x10 } : { r: 0x01, w: 0x02, a: 0x04, e: 0x08, m: 0x10 };
				let bits = 0;
				for (const ch of m[3]) {
					if (!bitsFor[ch]) return io.out('CHATTR: unknown attribute\n');
					bits |= bitsFor[ch];
				}
				const fields = { a: ['attr'], p: ['groupPerms', 'otherPerms'], pg: ['groupPerms'], po: ['otherPerms'] }[m[1]];
				for (const field of fields) {
					const keep = field === 'attr' ? node.attr & 0x20 : 0;
					if (m[2] === '+') node[field] |= bits;
					else if (m[2] === '-') node[field] = (node[field] & ~bits) | keep;
					else node[field] = bits | keep;
				}
			}
		}
	}

	cmdQuery(args, io) {
		if (args.length === 0 || !/^\d+$/.test(args[0].replace(/^\[\d+\]/, ''))) {
			return io.out('[1.2]\nuse: query drive_number [-address] [+display] [+hex]\n');
		}
		const total = this.fs.totalBlocks;
		const free = this.fs.freeBlocks();
		const used = total - free;
		io.out(`${free} free, ${used} used of ${total} total blocks. (${Math.round(used * 100 / total)}% full)\n`);
	}

	cmdSearch(args, io) {
		// Sets or shows the order disks are searched (not a text search).
		if (args.length === 0) io.out('Disk search order is: [1] \n');   // inferred from search's messages
	}

	cmdWho(args, io) {
		if (args.length === 0) return;   // prints nothing on a workstation (seen on 4.10.05)
		const words = args.map((a) => a.toLowerCase());
		if (!(words[0] === 'net' || (words[0] === 'am' && words[1] === 'i') || words[0] === '16')) {
			if (!/^\d+$/.test(words[0])) {
				return io.out('use: who  [-header] [+system]\n     who NET  [-h] [+s]\n     who AM I  [-h] [+s]\n     who node [node [..]]  [-h] [+s]\n');
			}
			return;
		}
		const t = this.loginTime;
		if (!args.some((a) => /^-h/.test(a))) {
			io.out('Node              User TTY Idle-Time  Sign-On-Time    Flags  Command\n');
		}
		io.out(`${pad(16, 4)} ${this.user.padStart(17)}  ${pad(0, 2)}  --:--:--  ${QNX_MONTHS[t.mo - 1]}-${two(t.d)} ` +
			`${pad(t.h % 12 || 12, 2)}:${two(t.mi)} ${t.h >= 12 ? 'pm' : 'am'}  ----  who\n`);
	}

	cmdTask(args, io) {
		// As listed on a 4.10.05 workstation just after login; speech_stop
		// and gtask_stop take their tasks off it (gtask_stop /sys/sysint
		// too). Tasks that gks_start and naplps_on add are not listed.
		const s = QnxShell.services();
		const gone = (line) => (!s.speech && line.startsWith('/sys/speech')) ||
			(!s.gtask && (line.startsWith('/sys/gtask') || line.startsWith('/sys/sysint')));
		io.out([
			'name            tid  state   pri  flags   grp usr tty blked father son  brother',
			'task admin      0001 READY    1  PLA----- 255 255  0  ----   ----  ----  ----',
			'fsys admin      0002 RECEIVE  4  PLA----- 255 255  0  0000   ----  ----  ----',
			'dev admin       0003 RECEIVE  2  PLA----- 255 255  0  0000   ----  ----  ----',
			'idle            0004 READY   15  PLA----- 255 255  0  ----   ----  030c  ----',
			'net admin       0005 RECEIVE  3  PLA----- 255 255  0  0000   ----  ----  ----',
			'/cmds/sh        0206 REPLY    8  P----E-- 255 255  0  0001   0004  220d  ----',
			'/sys/timer      0507 RECEIVE  4  PLAC---- 255 255  0  0000   ----  ----  ----',
			'/sys/speech     0e08 RECEIVE  4  ---C---- 255 255  0  0000   ----  ----  ----',
			'/sys/env_mgr    0109 RECEIVE  4  P-AC---- 255 255  0  0000   ----  ----  ----',
			'/sys/gtask      060a RECEIVE  4  ---C---- 255 255  0  0000   ----  ----  ----',
			'/sys/sysint     010b RECEIVE  4  ---C---- 255 255  0  0000   ----  ----  ----',
			'/sys/snap_admin 030c RECEIVE  8  ---C---- 255 255  0  1200   0004  ----  0206',
			'/cmds/task      220d REPLY    8  -------- 255 255  0  0001   0206  ----  ----'
		].filter((line) => !gone(line)).join('\n') + '\n');
	}

	// ----- p, locate, diff, set_colour (recorded on 4.10.05 in icon-emu) -----

	// p: a file on the screen. Bytes that don't print show as \hh; RS ends
	// a line. +raw sends them as they are.
	cmdP(args, io) {
		const raw = args.some((a) => /^\+r/.test(a));
		const names = args.filter((a) => !a.startsWith('+'));
		if (names.length > 1 || args.some((a) => a.startsWith('+') && !/^\+r/.test(a))) {
			return io.out('[1.2]\nuse: p [file] [+raw]\n');
		}
		let data = io.stdin || '';
		if (names.length === 1) {
			const node = this.fs.lookup(names[0], this.cwd);
			if (!node) return io.out(names[0] + ' : unable to match file\n');
			data = node.isDir ? '\0'.repeat(Math.min(node.children.length * 48 + 4, 200)) : this.textOf(node);
		}
		if (raw) return io.out(this.decodeText(data));
		let out = '';
		for (let i = 0; i < data.length; i++) {
			const c = data.charCodeAt(i);
			if (c === 0x1E) out += '\n';
			else if (c >= 0x20 && c < 0x7F) out += data[i];
			else out += '\\' + c.toString(16).toUpperCase().padStart(2, '0');
		}
		io.out(out);
	}

	// The line editor's patterns (locate's help): ^ $ . [abc] [a-z] [^abc],
	// * after any of them, \ for a literal character, @(nn) for column nn.
	ledPattern(pattern, dualCase) {
		let re = '';
		for (let i = 0; i < pattern.length; i++) {
			const ch = pattern[i];
			if (ch === '\\' && i + 1 < pattern.length) {
				re += pattern[++i].replace(/[.*+?^${}()|[\]\\\/]/g, '\\$&');
			} else if (ch === '[') {
				const end = pattern.indexOf(']', i + 2);
				if (end < 0) return null;
				re += '[' + pattern.slice(i + 1, end) + ']';
				i = end;
			} else if (ch === '@' && pattern[i + 1] === '(') {
				const end = pattern.indexOf(')', i);
				const column = Number(pattern.slice(i + 2, end));
				if (end < 0 || !Number.isInteger(column)) return null;
				re += `(?<=^.{${Math.max(0, column - 1)}})`;
				i = end;
			} else if (ch === '^' && i === 0) re += '^';
			else if (ch === '$' && i === pattern.length - 1) re += '$';
			else if (ch === '.' || ch === '*') re += ch;
			else re += ch.replace(/[+?^${}()|[\]\\\/]/g, '\\$&');
		}
		try {
			return new RegExp(re, dualCase ? '' : 'i');
		} catch (e) {
			return null;
		}
	}

	cmdLocate(args, io) {
		const usage = () => io.out('[1.2]\nuse: locate "pattern" [file | x=file]* [+d] [w=while_pattern] [-v]\n' +
			'                                       [c=context_lines]\n');
		const dualCase = args.some((a) => /^\+d/.test(a));
		const terse = args.some((a) => /^-v/.test(a));
		const context = args.find((a) => a.startsWith('c='));
		const whileArg = args.find((a) => a.startsWith('w='));
		if (context && whileArg) return io.out("Can't use c= and w=\n");
		const rest = args.filter((a) => !/^[+\-]/.test(a) && !/^[cw]=/.test(a));
		if (rest.length < 2) return usage();
		const pattern = this.ledPattern(rest[0], dualCase);
		if (!pattern) return io.out('Bad pattern specified\n');
		const whilePattern = whileArg ? this.ledPattern(whileArg.slice(2), dualCase) : null;
		if (whileArg && !whilePattern) return io.out('Bad end pattern specified\n');
		const lines = Math.max(1, context ? Number(context.slice(2)) || 1 : 1);
		// Files named, and those listed in x= index files (files -v output: the
		// name is the last word on each line).
		const names = [];
		for (const arg of rest.slice(1)) {
			if (!arg.startsWith('x=')) {
				names.push(arg);
				continue;
			}
			const index = this.fs.lookup(arg.slice(2), this.cwd);
			if (!index || index.isDir) {
				io.out(arg.slice(2) + ' : unable to match file\n');
				continue;
			}
			for (const line of this.textLines(this.textOf(index))) {
				const words = line.trim().split(/\s+/);
				const name = words[words.length - 1];
				if (name && name.includes('/') && !/^(Name|blocks:)/.test(name)) names.push(name);
			}
		}
		for (const name of names) {
			const found = this.match(name).filter((f) => !f.node.isDir);
			if (found.length === 0) {
				io.out(name + ' : unable to match file\n');
				continue;
			}
			for (const { node, name: label } of found) {
				const text = this.textLines(this.textOf(node));
				let shownTo = -1;
				const show = (n) => {
					if (n <= shownTo) return;
					shownTo = n;
					io.out((terse ? '' : `${label} ${pad(n + 1, 5)}: `) + text[n] + '\n');
				};
				for (let n = 0; n < text.length; n++) {
					if (!pattern.test(text[n])) continue;
					show(n);
					if (whilePattern) {
						while (n + 1 < text.length && whilePattern.test(text[n + 1])) show(++n);
					} else {
						for (let k = 1; k < lines && n + k < text.length; k++) show(n + k);
					}
				}
			}
		}
	}

	cmdDiff(args, io) {
		const options = args.filter((a) => /^[+\-]/.test(a) || /^[rst]=/.test(a));
		const names = args.filter((a) => !options.includes(a));
		const has = (re) => options.some((o) => re.test(o));
		if (names.length > 2) return io.out('DIFF: More than two files specified\n');
		if (names.length < 2) return io.out('DIFF: Must specify 2 input files\n');
		const resync = options.find((o) => o.startsWith('r='));
		if (resync && !(Number(resync.slice(2)) > 0 && Number(resync.slice(2)) < 100)) {
			return io.out('DIFF: Resynchronize= value must be >0 and <100\n      the default value is 2 \n');
		}
		// "diff a a" says this, with no name in front (seen on 4.10.05).
		if (names[0] === names[1]) return io.out(': Same file name given for both files\n');
		const nodes = names.map((n) => this.fs.lookup(n, this.cwd));
		for (let i = 0; i < 2; i++) {
			if (!nodes[i] || nodes[i].isDir) return io.out(names[i] + ' : unable to match file\n');
		}
		if (has(/^\+h/)) io.out(`Comparison of '${names[0]}' versus '${names[1]}'\n`);
		const verbose = !has(/^-v/);
		if (has(/^\+r/)) {
			const [a, b] = nodes.map((n) => this.textOf(n));
			if (a === b) return io.out('The files are identical\n');
			io.out('The two files differ\nLoc     Char1  Char2\n');
			const hex = (s, i) => s.charCodeAt(i).toString(16).toUpperCase().padStart(2, '0');
			for (let i = 0; i < Math.min(a.length, b.length); i++) {
				if (a[i] !== b[i]) io.out(`${String(i).padEnd(7)}  ${hex(a, i)}     ${hex(b, i)}\n`);
			}
			if (a.length !== b.length) io.out(`End of file on file ${a.length < b.length ? 1 : 2}\n`);
			return;
		}
		const [a, b] = nodes.map((n) => this.textLines(this.textOf(n)));
		const norm = (line) => {
			let l = line;
			if (has(/^-b/)) l = l.replace(/(\S)\s+/g, '$1 ');
			if (has(/^-c/)) l = l.toLowerCase();
			return l;
		};
		const hunks = this.diffLines(a.map(norm), b.map(norm));
		if (hunks.length === 0) {
			if (verbose) io.out('The given files compared equal\n');
			return;
		}
		const range = (from, to) => (to - from > 1 ? `${from + 1},${to}` : `${to}`);
		for (const h of hunks) {
			const kind = h.a1 === h.a0 ? 'a' : h.b1 === h.b0 ? 'd' : 'c';
			// An insertion or deletion names the line after it in the other file,
			// or its last line at the end ("2a2", "6a7", "1,5d1" on 4.10.05).
			const left = kind === 'a' ? String(Math.min(h.a0 + 1, a.length)) : range(h.a0, h.a1);
			const right = kind === 'd' ? String(Math.min(h.b0 + 1, b.length)) : range(h.b0, h.b1);
			io.out(`${left}${kind}${right}\n`);
			for (let i = h.a0; i < h.a1; i++) io.out('< ' + a[i] + '\n');
			for (let i = h.b0; i < h.b1; i++) io.out('> ' + b[i] + '\n');
		}
	}

	// Changed regions between two lists of lines, from their longest common
	// subsequence: each hunk replaces a[a0..a1) with b[b0..b1).
	diffLines(a, b) {
		const n = a.length;
		const m = b.length;
		const lcs = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
		for (let i = n - 1; i >= 0; i--) {
			for (let j = m - 1; j >= 0; j--) {
				lcs[i][j] = a[i] === b[j] ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1]);
			}
		}
		const hunks = [];
		let i = 0;
		let j = 0;
		let open = null;
		const close = () => {
			if (open) hunks.push({ ...open, a1: i, b1: j });
			open = null;
		};
		while (i < n || j < m) {
			if (i < n && j < m && a[i] === b[j]) {
				close();
				i++;
				j++;
			} else {
				if (!open) open = { a0: i, b0: j };
				if (j < m && (i >= n || lcs[i][j + 1] >= lcs[i + 1][j])) j++;
				else i++;
			}
		}
		close();
		return hunks;
	}

	// set_colour: the screen's background and foreground (an ICON in 1 bit
	// per pixel mode takes two colours).
	cmdSetColour(args, io) {
		const me = this.commandPath || '/util/set_colour';
		const usage = () => {
			const names = QNX_COLOURS.slice(1).map((c, i) => `${pad(i + 1, 2)}: ${c[0].padEnd(14)}`);
			const rows = [];
			for (let i = 0; i < 16; i += 3) rows.push('        ' + names.slice(i, i + 3).join('   ').trimEnd());
			io.out('Usage:    set_colour [clr0 clr1 [clr2 clr3]]\n\n' +
				'    clr0 - background colour(available in 1bpp and 2bpp)\n' +
				'    clr1 - foreground colour(available in 1bpp and 2bpp)\n' +
				'    clr2 - second background colour (available in 2bpp)\n' +
				'    clr3 - second foreground colour (available in 2bpp)\n\n' +
				'    Available Colour Choices:\n' +
				'         0: retain current colour\n' + rows.join('\n') + '\n');
		};
		const current = QnxShell.colours || [5, 16];
		if (args.length === 0) {
			io.out('Current Colour Settings:\n');
			current.forEach((c, i) => io.out(`    Colour ${i} is ${QNX_COLOURS[c][0]}.\n`));
			return;
		}
		if (args.some((a) => !/^\d+$/.test(a))) return usage();
		const values = args.map(Number);
		if (values.some((v) => v > 16)) {
			io.out(`${me}: colour choice not between 0 and 16\n\n`);
			return usage();
		}
		if (values.length !== 2) return io.out(`${me} :incorrect number arguments given for 1 bpp screen\n`);
		QnxShell.colours = values.map((v, i) => v || current[i]);
		this.render();
	}

	// ----- split, xlat, msort, eo, slice, net and others -----------------
	//
	// Recorded on 4.10.05 in icon-emu (December 2026), with the messages
	// not seen there taken from the binaries on the archived disk.
	// QNX.md lists what is inferred.

	// Input as ICON text: piped output and keyboard lines become records
	// ending in RS.
	rawInput(stdin) {
		return (stdin || '').replace(/\n/g, '\x1e');
	}

	records(data) {
		const lines = data.split('\x1e');
		if (lines[lines.length - 1] === '') lines.pop();
		return lines;
	}

	// Write a whole file, as copy does: only root may change files.
	writeFile(path, data, io) {
		const date = QnxFileSystem.now(this.clockOffset);
		const target = this.fs.lookup(path, this.cwd);
		if (!this.isRoot || (target && target.isDir)) {
			io.err(path + ' : permission denied\n');   // "a : permission denied" (seen on 4.10.05)
			return false;
		}
		if (target) {
			this.fs.setData(target, data, date);
			return true;
		}
		const place = this.fs.parentFor(path, this.cwd);
		if (!place) {
			io.err(path + ' : permission denied\n');
			return false;
		}
		this.fs.setData(this.fs.newFile(place.dir, place.name, date), data, date);
		return true;
	}

	// split: lines of the input into several files; s= sizes repeat, the
	// rest goes in the last file unless the sizes end with ".", when
	// "excess input discarded" is printed.
	cmdSplit(args, io) {
		const use = () => io.out('[1.2]\n' +
			'use: split [output_file]* [s=size[,size]*[.]] [<input_file]\n' +
			'where: size is repeated as necessary and excess input is placed\n' +
			'       in last file unless a trailing \'.\' is present.\n');
		const names = [];
		let sizes = [200];
		let discard = false;
		for (const a of args) {
			if (a.startsWith('s=')) {
				let spec = a.slice(2);
				discard = spec.endsWith('.');
				if (discard) spec = spec.slice(0, -1);
				sizes = spec.split(',').map(Number);
				if (sizes.some((n) => !Number.isInteger(n) || n < 1)) return use();
			} else if (/^[+\-]/.test(a)) {
				return use();
			} else {
				names.push(a);
			}
		}
		if (names.length === 0) return use();
		const lines = this.records(this.rawInput(io.stdin));
		let at = 0;
		for (let i = 0; i < names.length; i++) {
			const last = i === names.length - 1;
			const size = sizes[Math.min(i, sizes.length - 1)];
			const take = last && !discard ? lines.length - at : size;
			const part = lines.slice(at, at + take);
			at += part.length;
			if (!this.writeFile(names[i], part.map((l) => l + '\x1e').join(''), io)) return;
		}
		if (discard && at < lines.length) io.out('excess input discarded\n');
	}

	// xlat: translate characters or sequences by a table file. Each line of
	// the table is input_seq output_seq [alt_output_seq]; a sequence is
	// characters separated by commas, each a character, two hex digits or ^
	// and a letter. Lines with fewer than two sequences are taken as
	// comments (a one-word line was ignored on 4.10.05).
	cmdXlat(args, io) {
		const names = args.filter((a) => !a.startsWith('+'));
		if (names.length !== 1 || args.some((a) => a.startsWith('+') && !/^\+r/.test(a))) {
			return io.out('[1.2]\nuse: xlat xfile [+raw] [ <input_file ]  [ >output_file ]\n');
		}
		const node = this.fs.lookup(names[0], this.cwd);
		if (!node || node.isDir) return io.out(names[0] + ' : unable to match file\n');
		const table = this.xlatTable(this.textOf(node));
		if (!table) return io.out('XLAT: Bad translation table file\n');
		const data = this.rawInput(io.stdin);
		const toggles = new Map();
		let out = '';
		for (let i = 0; i < data.length;) {
			const entry = table.find((e) => data.startsWith(e.from, i));
			if (!entry) {
				out += data[i++];
				continue;
			}
			i += entry.from.length;
			if (entry.alt === null) {
				out += entry.to;
			} else {
				const flip = !toggles.get(entry);
				toggles.set(entry, flip);
				out += flip ? entry.to : entry.alt;
			}
		}
		io.out(this.decodeText(out));
	}

	xlatTable(text) {
		const seq = (word) => {
			let out = '';
			for (const part of word.split(',')) {
				if (/^[0-9a-fA-F]{2}$/.test(part)) out += String.fromCharCode(parseInt(part, 16));
				else if (/^\^.$/.test(part)) out += /[a-z]/i.test(part[1]) ? String.fromCharCode(part[1].toUpperCase().charCodeAt(0) & 0x1F) : part[1];
				else if (part.length === 1) out += part;
				else return null;
			}
			return out;
		};
		const table = [];
		for (const line of this.records(text.replace(/\n/g, '\x1e'))) {
			const words = line.trim().split(/\s+/).filter(Boolean);
			if (words.length < 2) continue;
			const [from, to, alt] = words.slice(0, 3).map(seq);
			if (from === null || to === null || alt === null || from === '') return null;
			table.push({ from, to, alt: words.length > 2 ? alt : null });
		}
		// The longest input sequence wins where two could match.
		return table.sort((a, b) => b.from.length - a.from.length);
	}

	// msort: sort fixed-length records by fields (offset from 0, width from
	// 1; a leading - sorts that field descending). The output goes to the
	// screen unless r= or +replace names a file. Unless -verbose,
	// "BLOCK SORT PHASE." comes first, a dot for each chunk of up to l=
	// records (one chunk was all that was seen). +v is an unknown option,
	// whatever the help page says. With no file and no input it reads one
	// line from the keyboard and fails (seen on 4.10.05).
	cmdMsort(args, io) {
		const use = () => io.out('[1.21]\n' +
			'use : msort [file] [f=field_spec[,field_spec]*] [l=nn]\n' +
			'           [+descend] [+replace | r=outfile] [-verbose] [p=path_for tmp_files]\n' +
			'where field_spec is: [-]offset[.width]\n');
		let fileName = null;
		let fields = null;
		let descend = false;
		let replace = false;
		let outName = null;
		let quiet = false;
		let chunk = 1000;
		for (const a of args) {
			if (/^\+d/.test(a)) descend = true;
			else if (/^\+r/.test(a)) replace = true;
			else if (/^-v/.test(a)) quiet = true;
			else if (a.startsWith('r=')) outName = a.slice(2);
			else if (a.startsWith('p=')) continue;
			else if (a.startsWith('l=')) chunk = Math.max(1, Number(a.slice(2)) || 1000);
			else if (a.startsWith('f=')) {
				fields = a.slice(2).split(',').map((spec) => {
					const m = /^(-?)(\d+)(?:\.(\d+))?$/.exec(spec);
					return m && { down: m[1] === '-', offset: Number(m[2]), width: m[3] === undefined ? Infinity : Number(m[3]) };
				});
				if (fields.some((f) => !f)) return use();
			} else if (/^[+\-]|=/.test(a)) {
				return io.out(`MSORT: ${a} : unknown option\n`);
			} else if (fileName !== null) {
				return io.out(`MSORT: ${a} : you may only specify one sort file.\n`);
			} else {
				fileName = a;
			}
		}
		if (fileName === null && io.stdin === null) {
			this.mode = 'stdin';
			this.stdinLines = [];
			this.stdinOneLine = true;
			this.stdinThen = () => {
				this.stdinOneLine = false;
				this.mode = 'busy';
				this.write('cannot rewind device');
			};
			this.render();
			return;
		}
		let data = this.rawInput(io.stdin);
		if (fileName !== null) {
			const node = this.fs.lookup(fileName, this.cwd);
			if (!node || node.isDir) return io.out(fileName + ' : unable to match file\n');
			data = this.textOf(node);
		}
		const lines = this.records(data);
		if (lines.length && (lines[0].length < 1 || lines[0].length > 1000)) {
			return io.out('MSORT: Input record size  < 1  or  > 1000\n');
		}
		const keys = fields || [{ down: false, offset: 0, width: Infinity }];
		const compare = (a, b) => {
			for (const f of keys) {
				const x = a.substr(f.offset, f.width);
				const y = b.substr(f.offset, f.width);
				if (x !== y) return (x < y ? -1 : 1) * (f.down ? -1 : 1);
			}
			return 0;
		};
		const sorted = [...lines].sort(compare);
		if (descend) sorted.reverse();
		if (!quiet) io.err('BLOCK SORT PHASE' + '.'.repeat(Math.max(1, Math.ceil(lines.length / chunk))) + '\n');
		const target = replace ? fileName : outName;
		const text = sorted.map((l) => l + '\x1e').join('');
		if (target === null) return io.out(this.decodeText(text));
		this.writeFile(target, text, io);
	}

	// eo's file of names and its command are the arguments that are not
	// options; a single one is the command, with the names from the input.
	static eoNames(args) {
		return args.filter((a) => !/^[+\-]/.test(a) && !/^(dc|pc)=/.test(a));
	}

	// eo: run a command once for each line of a file (or of the input),
	// the line put where pc= (@) is, or added on the end. dc= (`) deletes
	// the character before it. +concat runs it once with all the lines.
	cmdEo(args, io) {
		const names = QnxShell.eoNames(args);
		if (names.length === 0 || names.length > 2) {
			return io.out('[1.2]\n' +
				'use: eo [file] "command" [+concat] [-error] [+repeat] [+verbose]\n' +
				'\t\t\t\t\t\t [dc=del_char] [pc=path_char]\n');
		}
		let del = '`';
		let pathChar = '@';
		let concat = false;
		let verbose = false;
		for (const a of args) {
			if (a.startsWith('dc=')) del = a.slice(3, 4) || del;
			else if (a.startsWith('pc=')) pathChar = a.slice(3, 4) || pathChar;
			else if (/^\+c/.test(a)) concat = true;
			else if (/^\+v/.test(a)) verbose = true;
		}
		let data = this.rawInput(io.stdin);
		if (names.length === 2) {
			const node = this.fs.lookup(names[0], this.cwd);
			if (!node || node.isDir) return io.out(names[0] + ' : unable to match file\n');
			data = this.textOf(node);
		}
		const command = names[names.length - 1];
		const items = this.records(data).map((l) => l.trim()).filter(Boolean);
		const build = (item) => {
			let line = command.includes(pathChar) ? command.split(pathChar).join(item) : command + ' ' + item;
			let out = '';
			for (const ch of line) {
				if (ch === del) out = out.slice(0, -1);
				else out += ch;
			}
			return out;
		};
		const lines = concat ? (items.length ? [build(items.join(' '))] : []) : items.map(build);
		for (const line of lines) {
			if (line.length > 220) return io.out(`EO: \n${line.slice(0, 40)} Line limited to 220 chars.\n`);
			if (verbose) this.write('\nEO: ' + line + '\n');
			this.execute(line);
		}
	}

	// slice: the timeslice, in ticks of a tick size. With no argument it
	// reports the current setting; 1 tick of 50 ms after booting (seen on
	// 4.10.05).
	cmdSlice(args, io) {
		const use = () => io.out('use: slice [num-ticks [tick-size]]\n' +
			'               1           50\n' +
			'where:  num-ticks = { 1 ... 255 }\n' +
			'        tick-size = { 1, 2, 5, 10, 25, 50 }\n' +
			'Note: If task +i reports your cpu speed to be less than 1500\n' +
			'      avoid tick sizes of less than 10\n');
		const current = QnxShell.slice || [1, 50];
		if (args.length === 0) return io.out(`Current scale  ${current[0]} tick(s)  ${current[1]} msec\n`);
		if (args.length > 2 || args.some((a) => !/^\d+$/.test(a))) return use();
		const ticks = Number(args[0]);
		const size = args.length > 1 ? Number(args[1]) : current[1];
		if (ticks < 1 || ticks > 255) return io.out('SCALE: Invalid number of ticks.\n');
		if (![1, 2, 5, 10, 25, 50].includes(size)) return io.out('SCALE: Invalid tick size.\n');
		if (!this.isRoot) {
			return io.out(args.length > 1 ? 'Unable to change tick size. Are you a super user\n'
				: 'Unable to change number of ticks. Are you a super user\n');
		}
		QnxShell.slice = [ticks, size];
	}

	// nacc: network access to this machine's disks, devices and CPU.
	// Nothing on the network here can use it, so a good command does nothing.
	// With no argument it prints nothing (seen on 4.10.05).
	cmdNacc(args, io) {
		for (const a of args) {
			if (/^[+\-]/.test(a) && !/^[+\-][rw]/.test(a)) return io.out(`NACC: ${a} - unknown option\n`);
		}
	}

	// def_server: where the nameserver task is. Accepted, nothing to show.
	cmdDefServer(args, io) {
		const numbers = args.filter((a) => !/^\+l/.test(a));
		if (numbers.length !== 2) return io.out('use: def_server node_id task_id [+local]\n');
	}

	// say: speech files to the Speech Administrator (/sys/speech, which the
	// task list shows running). No sound is made here.
	cmdSay(args, io) {
		if (args.length === 0) return io.out('use: say speechf1 [speechf2]*\n');
		for (const arg of args) {
			const node = this.fs.lookup(arg, this.cwd);
			if (!node || node.isDir) io.out(arg + ' : unable to match file\n');
		}
	}

	// wait_for_char: wait for any key, or for the first letter of its
	// argument; the key pressed is echoed. A wrong key is echoed and the
	// prompt printed again. With more than one argument it prints a blank
	// line and returns (seen on 4.10.05 with three; two is inferred).
	// Control Rubout prints "Aborted" (from the binary, not seen).
	cmdWaitForChar(args) {
		if (args.length > 1) return this.write('\n');
		this.waitChar = args.length ? args[0][0] : null;
		this.waitPrompt = this.waitChar === null ? 'Press any one key to continue, <CTRL RUBOUT> to abort ...'
			: `\ntype ${this.waitChar}, to continue, or <CTRL RUBOUT> to abort..`;
		this.write(this.waitPrompt);
		this.mode = 'waitkey';
		this.render();
	}

	waitKey(key, ctrl) {
		const rubout = key === 'Backspace' || key === 'Delete' || key === 'Rubout';
		if (ctrl && rubout) {
			this.write('\nAborted\n');
		} else if (key.length !== 1 || ctrl) {
			return;
		} else if (this.waitChar !== null && key !== this.waitChar) {
			this.write(key + this.waitPrompt);
			this.render();
			return;
		} else {
			this.write(key + '\n');
		}
		this.waitChar = null;
		this.showPrompt();
	}

	// net: the nodes on the network and their resources, as listed on
	// 4.10.05 in icon-emu: the fileserver (node 1) and this workstation
	// (16, marked *). Only the line-by-line form works on an ICON; the
	// graph forms need a terminal.
	cmdNet(args, io) {
		const rows = {
			1: '  1   2.05b      163/490    28/40   199/200   1982     4   48    126   ------P-',
			16: ' 16*  2.05b      258/490    27/40    64/64    1982     4   48     32   ------P-'
		};
		let first = 1;
		let last = 255;
		for (const a of args) {
			if (/^\d+$/.test(a)) first = last = Number(a);
			else if (a.startsWith('s=')) first = Number(a.slice(2));
			else if (a.startsWith('e=')) last = Number(a.slice(2));
			else if (/^\+[bhv]/.test(a)) return io.out("Can't find terminal\n");
			else if (!/^(\+r|-c|-f|p=)/.test(a)) {
				return io.out('[2.0]\n' +
					'use: net [node id] [+box] [+horizontal] [+vertical]\n' +
					'         [-clear] [-full_screen] [+repeat]\n' +
					'         [s=start_node] [e=end_node] [p=priority]\n');
			}
		}
		io.out("node  version      mem(k)   tasks     vc's   speed   ttys ports files   flags\n");
		for (const node of [1, 16]) if (node >= first && node <= last) io.out(rows[node] + '\n');
	}

	// ----- The rest of /cmds and /util (recorded on 4.10.05 in icon-emu) --
	//
	// Each was run on the archived disk in icon-emu (December 2026), on a
	// workstation with no printer, modem, floppy or DOS disk. Where only the
	// bare command (or a bad option) was recorded, other forms answer
	// "Not available"; QNX.md lists them and what else is inferred.

	// Fixed text, as recorded: the bare command, and a bad option where
	// that was tried.
	static recorded() {
		const archUse = 'use: arch [drive] CReate  nfiles\n' +
			'or:  arch [drive] DIrectory [p=pattern]\n' +
			'or:  arch [drive] SAve    [file]* [x=xfile]\n' +
			'or:  arch [drive] REstore [index | file | p=pattern]* [>file]\n';
		const noPrinter = 'PRINT (8511): Node 16 has no default printer.\n';
		const printF = (name) => `${name} [1.01] -- Portion of "print" which formats files\n\n` +
			'Syntax: This program should not be run from the command-line.\n';
		const killJob = 'Killing current print job on default printer.\n';
		return {
			arch: archUse,
			old_arch: archUse,
			backup: 'use: backup src_directory dest_directory [options]*\n' +
				'options : d=date t=time l=nlevels p=[^]pattern pd=[^]pattern r=record_file\n' +
				'          +a -c +d +o -v -p\n',
			bbt: 'use: [node_id] bbt physical_drive [p=partition_no] [+save] [+update] [+verbose]\n',
			dcopy: 'Drive 1 is not a floppy or ramdisk\n',
			dfs: '[DFS 1.11C]: DOS File System\n' +
				'dfs start [node] drive_spec* [options] [mode_spec] [ext_spec*]\n\n' +
				'dfs add [node] [drive_spec*] [mode_spec] [ext_spec*]\n\n' +
				'dfs rem [node] [dos_drive*] [ext_spec]\n\n' +
				'dfs mode [node] mode_spec\n\n' +
				'dfs query [node] [+f]\n\n' +
				'dfs stop [node]\n\n' +
				'    Drive_spec: dos_drive=qnx_drive[(rwm)][,cluster_size,no_fat,no_dir\n' +
				'                                            ,fat_size,fat_offset]\n' +
				'    Drive_spec: dos_drive=pseudo_disk_file_name[(rwm)]\n' +
				'    Options: [F=number_files] [N=number_buffers]\n\n\n' +
				'    Mode_spec: [+t | +b | +d] [D=b|t]\n\n' +
				'    Ext_spec: [E=fname] [B=ext[,ext*]] [T=ext[,ext*]]\n',
			fdformat: 'FDFORMAT [02.01]\n' +
				'Formats a diskette on the fileserver or workstation diskette drive\n' +
				'Syntax: fdformat drive [h=heads t=tracks n=sectors/track] [-pause]\n' +
				'                       [+Patch] [-stagger]\n',
			hdcp: 'Usage: /util/hdcp s=src_nid, d=dst_nid, f=dest_hdwr [e=err_fname] [+e] [+p]\n',
			lprrm: 'Usage: lprrm daemon_port\n',
			make_dos_disk: '[1.2]\n' +
				'use: make_dos_disk  file    [s=size[K]] [+floppy]\n' +
				'     make_dos_disk  d=drive [s=size[K]] [+floppy]\n',
			set_boot_type: 'Usage: set_boot_type +fsys\n       set_boot_type -fsys\n',
			tcap: 'use: tcap CREATE number_nodes\n' +
				'     tcap APPEND tcap_file_name [terminal_name]  (default is all)\n' +
				'     tcap DEFINE terminal_name\n' +
				'     tcap DELETE terminal_name [occurrence]\n' +
				'     tcap SET    terminal_name [ >$dev ]\n' +
				'     tcap COPY   terminal_name new_terminal_name\n' +
				'     tcap KEYS  [ <$dev ]\n' +
				'     tcap QUERY [ <$dev ]\n' +
				'     tcap LIST\n\n' +
				'You may use an f=tcap_filename to override the default of /config/tcap.dbase\n',
			// The same whatever the arguments
			assign_printer: { any: 'Node 16 has no default printer.\n' },
			attach_net: { any: 'ATTACH_NET (30504): This workstation is not detached.\n' },
			cancel_macro: { any: 'cannot dregister naplps task\n' },
			convert_net: { any: '' },
			icon_emul_start: { any: 'ICON Emulator task not designed to run on this machine type\n' },
			icon_emul_stop: { any: 'ICON_EMUL_STOP: ICON emulator not running\n' },
			kill_dos: { any: '' },
			kill_list: { any: killJob },
			kill_print: { any: killJob },
			kill_slist: { any: killJob },
			kill_sprint: { any: killJob },
			list: { any: noPrinter },
			naplps_off: { any: '' },
			naplps_stop: { any: 'naplps drivers not mounted\n' },
			print: { any: noPrinter },
			'print.f': { any: printF('PRINT.F') },
			'print.f.lg': { any: printF('PRINT.F') },
			scsi_config: { any: 'SCSI_ADMIN: Error - Not implemented on this machine.\n' +
				'SCSI_CONFIG: Error - Unable to start SCSI administrator.\n' },
			setup: { any: 'SETUP: This program is not implemented on this machine.\n' },
			slist: { any: noPrinter },
			sound_start: { any: 'Sound administrator may only be run on the ICON2.\n' },
			sound_stop: { any: 'Sound admin is not running.\n' },
			sprint: { any: noPrinter },
			stop_data_mgr: { any: '\nNo data manager task is running\n' },
			stop_dbase: { any: 'STOP_DBASE (121999): Unable to find the administrator on node 16\n' },
			stop_win_mgr: { any: '\nNo window manager task is running\n' },
			update_pass: { any: 'Locking network user database.\n' },
			verify_net: { any: 'Checking the network configuration file ...\nNode 255\nDone.\n' }
		};
	}

	// A command from the table above.
	cmdRecorded(args, io) {
		const entry = QnxShell.recorded()[this.commandName];
		if (typeof entry === 'object') return io.out(entry.any);
		if (args.length === 0) return io.out(entry);
		this.write('Not available\n');
	}

	// A question on the line; the answer goes to then(line). Control c
	// leaves at once, with the prompt straight after the question (seen
	// for attach_printer, new_user and others).
	ask(then, options = {}) {
		this.mode = 'stdin';
		this.stdinEof = false;
		this.stdinLines = [];
		this.stdinOneLine = true;
		this.stdinCtrlC = options.ctrlC || 'same line';
		this.stdinThen = (lines) => {
			this.stdinOneLine = false;
			this.stdinCtrlC = null;
			this.mode = 'busy';
			then(lines[0] || '', this.stdinEof);
		};
		this.render();
	}

	// ----- led, the line editor ----------------------------------------
	//
	// Built from its help page (/help/qnx/led) and the messages in
	// /cmds/led. It starts by running /cmds/led.init ("oc1*" and "oc2.": the
	// prompts), then the commands given after the file name, then reads
	// commands from the keyboard.

	cmdLed(args, io) {
		if (args.length && /^[+\-]/.test(args[0])) return io.out('use: led [file] [commands]*\n');
		const led = {
			lines: [], cur: 0, file: null, modified: false, last: null, lastNew: '',
			prompt: '', inPrompt: '', nullChar: '', page: 23, dual: false, verbose: true, expand: false,
			io, quit: false
		};
		this.led = led;
		const init = this.fs.lookup('/cmds/led.init', this.fs.root);
		if (init && !init.isDir) for (const line of this.textLines(init.data || '')) this.ledCommand(line);
		// Seen on 4.10.05: "led", then the file's line count; a missing file
		// is reported before and after.
		if (args[0]) {
			led.file = args[0];
			const node = this.fs.lookup(args[0], this.cwd);
			if (!node || node.isDir) {
				this.write(args[0] + ': Unable to open\nled\n');
				this.ledError(8);
			} else {
				this.write('led\n');
				this.ledRead(args[0], 0, true);
				this.write(led.lines.length + '\n');
			}
		} else {
			this.write('led\n');
		}
		// The commands after the file name run first, with no prompt.
		const queue = args.slice(1);
		let typed = false;
		const next = () => {
			while (queue.length && !led.quit) {
				const command = queue.shift();
				if (this.ledCommand(command, next) === 'input') return;
			}
			if (led.quit) {
				if (typed) this.write('\n');
				return this.ledDone();
			}
			this.write(led.prompt);
			this.ask((line, eof) => {
				if (eof && line === '') {
					// Control d leaves at once, unsaved or not.
					this.write('\n');
					return this.ledDone();
				}
				typed = true;
				queue.push(line);
				next();
			}, { ctrlC: () => { this.write('\n'); next(); } });
		};
		led.next = next;
		next();
	}

	ledDone() {
		this.led = null;
		this.mode = 'busy';
	}

	// "?5 invalid line number or line range" and a blank line; after ovr
	// the number alone (seen on 4.10.05). Numbers 2, 4, 5, 7, 8 and 13 were
	// seen; the others follow the order of the messages in /cmds/led, with
	// one number (6) not known.
	ledError(n) {
		const messages = { 1: 'out of memory', 2: 'unknown command', 3: 'invalid pattern specification',
			4: 'buffer has been modified, use qq to quit without saving', 5: 'invalid line number or line range',
			7: 'current file not defined', 8: 'unable to access file', 9: 'syntax error', 10: 'file name too long',
			11: 'unknown option', 12: 'line greater than 256 chars', 13: 'pattern not found' };
		this.write(this.led.verbose ? `?${n} ${messages[n]}\n\n` : `?${n}\n`);
		return 'error';
	}

	ledRead(path, after, first) {
		const led = this.led;
		const node = this.fs.lookup(path, this.cwd);
		if (!node || node.isDir) return first ? 'ok' : this.ledError(9);
		const lines = this.textLines(node.data || '');
		led.lines.splice(after, 0, ...lines);
		led.cur = after + lines.length;
		if (!first) led.modified = true;
		return 'ok';
	}

	// A pattern as a JavaScript regular expression (see the help page).
	ledPattern(text) {
		const led = this.led;
		if (text === '') {
			if (!led.last) return null;
			return led.last;
		}
		let out = '';
		for (let i = 0; i < text.length; i++) {
			const ch = text[i];
			if (ch === '\\' && i + 1 < text.length) {
				out += text[++i].replace(/[.*+?^${}()|[\]\\\/]/g, '\\$&');
			} else if (ch === '[') {
				const end = text.indexOf(']', i + 2);
				if (end < 0) return undefined;
				out += '[' + text.slice(i + 1, end).replace(/\\/g, '\\\\') + ']';
				i = end;
			} else if (ch === '@' && text[i + 1] === '(') {
				const end = text.indexOf(')', i);
				const n = Number(text.slice(i + 2, end));
				if (end < 0 || !Number.isInteger(n)) return undefined;
				out += `(?<=^.{${Math.max(0, n - 1)}})`;
				i = end;
			} else if (ch === '^' && i === 0) out += '^';
			else if (ch === '$' && i === text.length - 1) out += '$';
			else if (ch === '.') out += '.';
			else if (ch === '*' && i > 0) out += '*';
			else out += ch.replace(/[.*+?^${}()|[\]\\\/]/g, '\\$&');
		}
		try {
			led.last = new RegExp(out, led.dual ? 'g' : 'gi');
		} catch (e) {
			return undefined;
		}
		return led.last;
	}

	// One line address at s[at]: returns { n, at } or null; n may be out of range.
	ledAddress(s, at) {
		const led = this.led;
		let n = null;
		const ch = s[at];
		if (/[0-9]/.test(ch || '')) {
			const m = /^[0-9]+/.exec(s.slice(at));
			n = Number(m[0]);
			at += m[0].length;
		} else if (ch === '.') {
			n = led.cur;
			at++;
		} else if (ch === '$') {
			n = led.lines.length;
			at++;
		} else if (ch === '&') {
			n = led.cur + led.page;
			at++;
		} else if (ch === '/' || ch === '?') {
			const end = s.indexOf(ch, at + 1);
			const body = end < 0 ? s.slice(at + 1) : s.slice(at + 1, end);
			const re = this.ledPattern(body);
			if (!re) return { error: re === null ? 13 : 3 };
			at = end < 0 ? s.length : end + 1;
			const count = led.lines.length;
			n = 0;
			for (let k = 1; k <= count; k++) {
				const i = ch === '/' ? (led.cur + k - 1) % count : (led.cur - k - 1 + count * 2) % count;
				re.lastIndex = 0;
				if (re.test(led.lines[i])) {
					n = i + 1;
					break;
				}
			}
			if (!n) return { error: 13 };
		} else if (ch !== '+' && ch !== '-') {
			return null;
		}
		if (n === null) n = led.cur;
		while (s[at] === '+' || s[at] === '-') {
			const m = /^[0-9]*/.exec(s.slice(at + 1));
			const by = m[0] ? Number(m[0]) : 1;
			n += s[at] === '+' ? by : -by;
			at += 1 + m[0].length;
		}
		return { n, at };
	}

	// Run one command line. Returns 'input' when it waits for typed lines
	// (then calls done when finished), else 'ok', 'error' or 'quit'.
	ledCommand(s, done = () => {}) {
		const led = this.led;
		let at = 0;
		let from = null;
		let to = null;
		if (s[0] === '*') {
			from = 1;
			to = led.lines.length;
			at = 1;
		} else if (s === '&') {
			at = 0;          // alone, & is the page command
		} else {
			const a = this.ledAddress(s, 0);
			if (a && a.error) return this.ledError(a.error);
			if (a) {
				from = to = a.n;
				at = a.at;
				if (s[at] === ',') {
					const b = this.ledAddress(s, at + 1);
					if (!b || b.error) return this.ledError(b ? b.error : 5);
					to = b.n;
					at = b.at;
				}
			}
		}
		const given = from !== null;
		const command = s[at] || '';
		const rest = s.slice(at + 1);
		const count = led.lines.length;
		const range = (dflFrom, dflTo = dflFrom) => {
			const f = given ? from : dflFrom;
			const t = given ? to : dflTo;
			if (f < 1 || t > count || f > t) return null;
			return [f, t];
		};
		const show = (i) => {
			let text = led.lines[i - 1];
			if (led.expand) text = text.replace(/[\x00-\x1f\x7f]/g, (c) => '\\' + c.charCodeAt(0).toString(16).padStart(2, '0'));
			this.write((text === '' ? led.nullChar : text) + '\n');
		};
		const input = (at0, replace) => {
			// Lines up to one holding a single period, each after the input prompt.
			const added = [];
			const more = () => {
				this.write(led.inPrompt);
				const finish = () => {
					led.lines.splice(at0, replace, ...added);
					led.cur = added.length ? at0 + added.length : Math.min(at0, led.lines.length);
					if (added.length || replace) led.modified = true;
					this.mode = 'busy';
				};
				this.ask((line, eof) => {
					if (eof && line === '') {
						// Control d ends the input, and led too (seen on 4.10.05:
						// the prompt shows, then the shell's).
						finish();
						this.write(led.prompt + '\n');
						return this.ledDone();
					}
					if (line === '.') {
						finish();
						done();
						return;
					}
					added.push(line);
					more();
				}, { ctrlC: () => {
					// Control c drops the line being typed and ends the input.
					this.write('\n');
					finish();
					done();
				} });
			};
			more();
			return 'input';
		};
		switch (command) {
		case '': {
			// A line number alone prints that line; Enter alone, the next.
			const n = given ? to : led.cur + 1;
			if (n < 1 || n > count) return this.ledError(5);
			led.cur = n;
			show(n);
			return 'ok';
		}
		case 'p': {
			const r = range(led.cur);
			if (!r) return this.ledError(5);
			for (let i = r[0]; i <= r[1]; i++) show(i);
			led.cur = r[1];
			return 'ok';
		}
		case '&': {
			if (given || count === 0) return this.ledError(given ? 8 : 5);
			// A page from the current line (seen on 4.10.05: at the last line, it).
			const first = Math.max(1, led.cur);
			const last = Math.min(count, first + led.page - 1);
			for (let i = first; i <= last; i++) show(i);
			led.cur = last;
			return 'ok';
		}
		case '=':
			this.write((given ? to : led.cur) + '\n');
			return 'ok';
		case 'a':
		case 'i': {
			const n = given ? to : led.cur;
			if (n < 0 || n > count || (command === 'i' && count && n < 1)) return this.ledError(5);
			return input(command === 'a' ? n : Math.max(0, n - 1), 0);
		}
		case 'c': {
			const r = range(led.cur);
			if (!r) return this.ledError(5);
			return input(r[0] - 1, r[1] - r[0] + 1);
		}
		case 'd': {
			const r = range(led.cur);
			if (!r) return this.ledError(5);
			led.lines.splice(r[0] - 1, r[1] - r[0] + 1);
			led.cur = Math.min(r[0], led.lines.length);
			led.modified = true;
			return 'ok';
		}
		case 'j': {
			const r = range(led.cur, led.cur + 1);
			if (!r || r[0] === r[1] && !given) return this.ledError(5);
			const [f, t] = r[0] === r[1] ? [r[0], r[0] + 1] : r;
			if (t > count) return this.ledError(5);
			led.lines.splice(f - 1, t - f + 1, led.lines.slice(f - 1, t).join(''));
			led.cur = f;
			led.modified = true;
			return 'ok';
		}
		case 'k':
		case 'm': {
			const r = range(led.cur);
			const dest = this.ledAddress(rest, 0);
			if (!r || !dest || dest.error || dest.n < 0 || dest.n > count) return this.ledError(5);
			const lines = led.lines.slice(r[0] - 1, r[1]);
			let after = dest.n;
			if (command === 'm') {
				if (after >= r[0] && after < r[1]) return this.ledError(5);
				led.lines.splice(r[0] - 1, lines.length);
				if (after >= r[1]) after -= lines.length;
			}
			led.lines.splice(after, 0, ...lines);
			led.cur = after + lines.length;
			led.modified = true;
			return 'ok';
		}
		case 's': {
			const r = range(led.cur);
			if (!r) return this.ledError(5);
			const m = /^([0-9]*)(.)/.exec(rest);
			if (!m) return this.ledError(9);
			const nth = m[1] ? Number(m[1]) : 0;
			const delim = m[2];
			const parts = rest.slice(m[0].length).split(delim);
			if (parts.length < 2) return this.ledError(9);
			const re = this.ledPattern(parts[0]);
			if (!re) return this.ledError(re === null ? 13 : 3);
			const repl = parts[1];
			let hit = false;
			for (let i = r[0]; i <= r[1]; i++) {
				let seen = 0;
				re.lastIndex = 0;
				const line = led.lines[i - 1];
				const out = line.replace(re, (match) => {
					seen++;
					if (nth && seen !== nth) return match;
					hit = true;
					return repl.replace(/\\&|&/g, (x) => (x === '&' ? match : '&'));
				});
				if (out !== line) {
					led.lines[i - 1] = out;
					led.modified = true;
					led.cur = i;
				} else if (hit) led.cur = i;
			}
			if (!hit && !led.inGlobal) return this.ledError(13);
			return 'ok';
		}
		case 'g':
		case 'v': {
			const r = range(1, count);
			if (!r) return this.ledError(5);
			const delim = rest[0];
			const end = rest.indexOf(delim, 1);
			if (!delim || end < 0) return this.ledError(9);
			const re = this.ledPattern(rest.slice(1, end));
			if (!re) return this.ledError(re === null ? 13 : 3);
			const commands = rest.slice(end + 1) || 'p';
			// Mark the lines first, as they move while the commands run.
			const marked = new Map();
			for (let i = r[0]; i <= r[1]; i++) {
				re.lastIndex = 0;
				const line = led.lines[i - 1];
				if (re.test(line) === (command === 'g')) marked.set(line, (marked.get(line) || 0) + 1);
			}
			const keep = led.last;
			led.inGlobal = true;
			for (let i = 1; i <= led.lines.length; i++) {
				const line = led.lines[i - 1];
				if (!marked.get(line)) continue;
				marked.set(line, marked.get(line) - 1);
				led.cur = i;
				led.last = keep;
				const before = led.lines.length;
				if (this.ledCommand(commands) === 'error') break;
				i += led.lines.length - before;
			}
			led.inGlobal = false;
			return 'ok';
		}
		case 'w': {
			const r = range(1, count);
			if (count && !r) return this.ledError(5);
			const name = rest.trim() || led.file;
			if (!name) return this.ledError(7);
			if (name.length > 64) return this.ledError(10);
			const lines = count ? led.lines.slice(r[0] - 1, r[1]) : [];
			const data = lines.map((line) => QnxShell.encodeText(line) + '\x1e').join('');
			const full = this.fs.lookup(name, this.cwd);
			const shown = '[1]1:' + (full ? full.path : name.startsWith('/') ? name : (this.cwd.path === '/' ? '' : this.cwd.path) + '/' + name);
			const ok = this.writeFile(name, data, { err: () => this.write(shown + ' : permission denied\n'), out: () => {} });
			if (!ok) return this.ledError(8);
			this.write(lines.length + '\n');
			if (!led.file) led.file = name;
			if (name === led.file && lines.length === count) led.modified = false;
			return 'ok';
		}
		case 'r': {
			const name = rest.trim() || led.file;
			if (!name) return this.ledError(7);
			return this.ledRead(name, given ? to : led.lines.length, false);
		}
		case 'e': {
			const name = rest.trim();
			if (!name) return this.ledError(7);
			led.lines = [];
			led.cur = 0;
			led.file = name;
			led.modified = false;
			return this.ledRead(name, 0, true);
		}
		case 'f':
			if (rest.trim()) led.file = rest.trim();
			else if (led.file) this.write(led.file + '\n');
			else return this.ledError(7);
			return 'ok';
		case 'q':
			if (rest === 'q' || !led.modified) {
				led.quit = true;
				return 'quit';
			}
			if (rest) return this.ledError(2);
			return this.ledError(4);
		case 'o': {
			const o = rest;
			if (/^c1./.test(o)) led.prompt = o.slice(2);
			else if (/^c2./.test(o)) led.inPrompt = o.slice(2);
			else if (/^c3./.test(o)) led.nullChar = o.slice(2);
			else if (o === 'd') led.dual = true;
			else if (o === 'dr') led.dual = false;
			else if (o === 'f') led.expand = true;
			else if (o === 'fr') led.expand = false;
			else if (/^p[0-9]+$/.test(o)) led.page = Number(o.slice(1));
			else if (/^s[0-9]+$/.test(o)) led.autosave = Number(o.slice(1));
			else if (o === 'v') led.verbose = true;
			else if (o === 'vr') led.verbose = false;
			else return this.ledError(11);
			return 'ok';
		}
		default:
			return this.ledError(2);
		}
	}

	// ----- alive: which nodes are up, down or busy ------------------------
	//
	// The messages and the layout ("Node  Status", "%3d    " and UP, DOWN,
	// BUSY or EXCLUDED) are from /cmds/alive and icon-emu (4.10.05). Each
	// node keeps its own list; n= shows or changes another's, and a node
	// that is not on the network shows only the heading. The lists start
	// with this network's two nodes, 1 and 16, up and the others down, as
	// the poller would find them (inferred: the emulator starts with all
	// 255 up).
	static aliveLists() {
		if (!QnxShell.alive) {
			QnxShell.alive = {};
			for (const node of [1, 16]) {
				QnxShell.alive[node] = Array.from({ length: 256 }, (_, i) => (i === 1 || i === 16 ? 'UP' : 'DOWN'));
			}
		}
		return QnxShell.alive;
	}

	cmdAlive(args, io) {
		const lists = QnxShell.aliveLists();
		const here = 16;
		let target = here;
		const changes = [];      // [nids, status]
		let poller = null;       // the local node's own status, for the poller
		let kinds = new Set();
		const parse = (text) => {
			const nids = [];
			for (const part of text.split(',')) {
				const ends = part.split(':').map((t) => (/^[0-9]+$/.test(t) ? Number(t) : 0));
				for (const n of ends) if (n < 1 || n > 255) return { error: `Invalid node number (${n})\n` };
				const [a, b = a] = ends;
				if (a > b) return { error: 'ALIVE: Bad range\n' };
				for (let n = a; n <= b; n++) nids.push(n);
			}
			return { nids };
		};
		for (const a of args) {
			let m;
			if ((m = /^n=(.*)$/.exec(a))) {
				target = /^[0-9]+$/.test(m[1]) ? Number(m[1]) : 0;
				if (target < 1 || target > 255) return io.out('ALIVE: Invalid node number\n');
				continue;
			}
			const word = /^\+([a-z_]+)$/.exec(a);
			const status = word && ['busy', 'up', 'down', 'new_boot', 'newboot'].find((w) => w.startsWith(word[1]));
			if (status) {
				kinds.add('poller');
				poller = { busy: 'BUSY', up: 'UP', down: 'DOWN', new_boot: 'UP', newboot: 'UP' }[status];
				continue;
			}
			let text = a;
			let mark = 'UP';
			if ((m = /^([bea])=(.*)$/.exec(a))) {
				text = m[2];
				mark = { b: 'BUSY', e: 'EXCLUDED', a: 'UP' }[m[1]];
				if (m[1] !== 'b') kinds.add('access');
			} else if (a.startsWith('+')) {
				text = a.slice(1);
			} else if (a.startsWith('-')) {
				text = a.slice(1);
				mark = 'DOWN';
			}
			kinds.add('list');
			const got = parse(text);
			if (got.error) return io.out(got.error);
			changes.push([got.nids, mark]);
		}
		if (kinds.has('poller') && kinds.has('list')) return io.out('ALIVE: Mixed argument types\n');
		if (kinds.has('access') && target !== here) return io.out('ALIVE: cannot exclude or allow on another node\n');
		const list = lists[target];
		if (poller) {
			// The poller tells every node (or n=, that node) about this one.
			for (const node of Object.keys(lists)) {
				if (target === here || Number(node) === target) lists[node][here] = poller;
			}
			return;
		}
		if (changes.length) {
			if (list) for (const [nids, mark] of changes) for (const n of nids) list[n] = mark;
			return;
		}
		io.out('Node  Status\n');
		if (!list) return;
		for (let n = 1; n <= 255; n++) io.out(`${pad(n, 3)}    ${list[n]}\n`);
	}

	// ----- ws: walk a directory, running a command on what it holds ------
	//
	// Built from its help page (/help/qnx/ws) and the text in /cmds/ws. Seen
	// on 4.10.05: with no command it asks "Enter command line? ", and
	// Control c leaves the prompt on the same line.

	cmdWs(args, io) {
		const use = () => io.out('use: ws [[directory] "command"] [options]*\n' +
			'options: +abort +before +dir +error -modify +modify +query +relative -verbose\n' +
			'         dc=del_char pc=path_char p=[^]pattern d=date l=levels t=time\n' +
			'         g=group m=member\n' +
			'         +locked (busy)  -locked (not busy)\n');
		const o = { levels: 1, verbose: true, query: false, dirs: false, relative: false, before: false,
			pc: '@', dc: '`', include: [], exclude: [], group: null, member: null, modified: null, date: null, time: null };
		// Seen on 4.10.05: the first word is the command unless it is an
		// option ("ws +zz" runs "+zz" on each file); with two, the first is
		// the directory ("ws p=boot* "type @"" says "p=boot* : bad pathname").
		const known = /^([+\-](a|b|d|e|l|m|q|r|v)[a-z]*|(p|l|pc|dc|g|m|d|t)=.*)$/;
		const words = [];
		let start = 0;
		if (args.length >= 2 && !known.test(args[1])) {
			words.push(args[0], args[1]);
			start = 2;
		} else if (args.length >= 1 && !known.test(args[0])) {
			words.push(args[0]);
			start = 1;
		}
		for (const a of args.slice(start)) {
			const flag = /^([+\-])([a-z]+)$/.exec(a);
			const eq = /^([a-z]+)=(.*)$/.exec(a);
			if (flag) {
				const [, sign, name] = flag;
				const is = (word) => word.startsWith(name);
				if (sign === '+' && is('abort')) o.abort = true;
				else if (sign === '+' && is('before')) o.before = true;
				else if (sign === '+' && is('directory')) o.dirs = true;
				else if (sign === '+' && is('error')) o.error = true;
				else if (is('locked')) o.locked = sign === '+';
				else if (is('modified')) o.modified = sign === '+';
				else if (sign === '+' && is('query')) o.query = true;
				else if (sign === '+' && is('relative')) o.relative = true;
				else if (sign === '-' && is('verbose')) o.verbose = false;
				else return use();
			} else if (eq) {
				const [, key, value] = eq;
				if (key === 'p') (value.startsWith('^') ? o.exclude : o.include).push(this.globToRegExp(value.replace(/^\^/, '')));
				else if (key === 'l') o.levels = Math.max(1, Number(value) || 1);
				else if (key === 'pc') o.pc = value[0] || '@';
				else if (key === 'dc') o.dc = value[0] || '`';
				else if (key === 'g' || key === 'm') {
					const n = Number(value);
					if (n > 255) return io.out(key === 'g' ? 'WS: group greater than 255.\n' : 'WS: member greater than 255.\n');
					o[key === 'g' ? 'group' : 'member'] = n;
				} else if (key === 'd') o.date = value;
				else if (key === 't') o.time = value;
				else if (key === 'n') continue;
				else return use();
			} else {
				words.push(a);
			}
		}
		if (words.length > 2) return use();
		let dir = this.cwd;
		let dirName = null;
		let command = null;
		if (words.length === 2) {
			dirName = words[0];
			command = words[1];
		} else if (words.length === 1) {
			command = words[0];
		}
		if (dirName !== null) {
			dir = this.fs.lookup(dirName, this.cwd);
			if (!dir || !dir.isDir) {
				// "/zz: Unable to open" for a directory not found, but
				// "+q : bad pathname" and "p=boot* : bad pathname" for an
				// option taken as one (seen on 4.10.05).
				this.write(known.test(dirName)
					? dirName + ' : bad pathname\nContinue? ' : dirName + ': Unable to open\nContinue? ');
				this.onKey = (key) => {
					this.write(key.length === 1 ? key + '\n' : '\n');
					return true;
				};
				// Control c: back to the prompt (seen on 4.10.05).
				this.onKey.ctrlC = () => { this.write('\n'); return true; };
				this.onKey.enter = true;
				this.mode = 'key';
				this.render();
				return;
			}
		}
		// Since when (d=dd-mm-yy, t=hh:mm:ss): null for any date.
		let since = null;
		if (o.date !== null || o.time !== null) {
			const now = QnxFileSystem.now(this.clockOffset);
			const d = (o.date || '').split('-').map(Number);
			const t = (o.time || '0:0:0').split(':').map(Number);
			const y = d[2] ? (d[2] < 100 ? 1900 + d[2] : d[2]) : o.date === '' ? now.y : 1980;
			since = [y, d[1] || (o.date === '' ? now.mo : 1), d[0] || (o.date === '' ? now.d : 1), t[0] || 0, t[1] || 0, t[2] || 0];
		}
		const stamp = (date) => (date ? [date.y, date.mo, date.d, date.h, date.mi, date.s] : [1980, 1, 1, 0, 0, 0]);
		const later = (a, b) => {
			for (let i = 0; i < 6; i++) if (a[i] !== b[i]) return a[i] > b[i];
			return true;
		};
		const selected = (node) => {
			if (node.isDir !== o.dirs) return false;
			if (o.include.length && !o.include.some((re) => re.test(node.name))) return false;
			if (o.exclude.some((re) => re.test(node.name))) return false;
			if (o.group !== null && node.group !== o.group) return false;
			if (o.member !== null && node.member !== o.member) return false;
			if (o.locked === true) return false;           // nothing is busy here
			if (o.modified !== null && !!node.houseNew !== o.modified) return false;
			if (since && later(stamp(node.date), since) === o.before) return false;
			return true;
		};
		// The walk: what is selected in each directory, then (to l= levels)
		// what is under its subdirectories, in directory order.
		const base = dirName === null ? '' : dirName.replace(/\/$/, '');
		const found = [];
		const walk = (node, prefix, level) => {
			for (const child of node.children) {
				const name = prefix === '' ? child.name : prefix + '/' + child.name;
				if (selected(child)) found.push({ node: child, name, dir: node });
				if (child.isDir && level < o.levels) walk(child, name, level + 1);
			}
		};
		walk(dir, base, 1);

		const runOn = (line, done) => {
			const items = found.slice();
			const home = this.cwd;
			const next = () => {
				this.cwd = home;
				if (!items.length) return done();
				const item = items.shift();
				const path = o.relative ? item.node.name : item.name;
				const asks = [];
				// Expand: pc is the path, pc pc the name, pc? a typed string;
				// dc takes away the character before it.
				let out = '';
				for (let i = 0; i < line.length; i++) {
					const ch = line[i];
					if (ch === o.pc && line[i + 1] === '?') {
						asks.push(out.length);
						i++;
					} else if (ch === o.pc && line[i + 1] === o.pc) {
						out += item.node.name;
						i++;
					} else if (ch === o.pc) {
						out += path;
					} else if (ch === o.dc) {
						out = out.slice(0, -1);
					} else {
						out += ch;
					}
				}
				const fill = (text, k) => {
					if (k >= asks.length) return go(text);
					const nth = k + 1;
					const suffix = nth % 10 === 1 && nth !== 11 ? 'st' : nth % 10 === 2 && nth !== 12 ? 'nd'
						: nth % 10 === 3 && nth !== 13 ? 'rd' : 'th';
					// The line as written, then what @ is (seen on 4.10.05; the
					// "under" line, from /cmds/ws, is taken to be for +relative).
					if (k === 0) {
						this.write('\nWS: ' + line + '\n');
						this.write(`${o.pc} will be replaced with file ${path}\n`);
						if (o.relative) this.write(`  under ${item.dir.path}\n`);
					}
					this.write(`Enter string for ${nth}${suffix} ${o.pc}? `);
					this.ask((typed) => {
						const shift = typed.length;
						const at = asks[k];
						for (let j = k + 1; j < asks.length; j++) asks[j] += shift;
						fill(text.slice(0, at) + typed + text.slice(at), k + 1);
					});
				};
				// Each command after a blank line and "WS: " and the command
				// (seen on 4.10.05). +query asks for one key: y runs it.
				const go = (text) => {
					if (o.verbose || o.query) this.write('\nWS: ' + (o.verbose ? text : path) + '\n');
					if (o.query) {
						this.write('Execute? ');
						this.onKey = (key) => {
							this.write(key === 'y' ? 'y\n' : key === 'Enter' ? '\n' : key + '\n');
							this.onKey = null;
							this.mode = 'busy';
							if (key === 'y') run(text, after);
							else after();
							return 'handled';
						};
						// Control c at "Execute?" skips to the next one (seen on 4.10.05).
						this.onKey.ctrlC = () => {
							this.write('\n');
							this.onKey = null;
							this.mode = 'busy';
							after();
							return 'handled';
						};
						this.onKey.enter = true;
						this.mode = 'key';
						this.render();
						return;
					}
					run(text, after);
				};
				const after = () => {
					this.mode = 'busy';
					next();
				};
				const run = (text, then) => {
					if (o.relative) this.cwd = item.dir;
					this.mode = 'busy';
					this.status = 0;
					if (text.trim()) this.execute(text);
					this.mode = 'busy';
					if (this.status && (o.error || o.abort)) {
						if (o.abort) return done();
						// +error: the command again, and a key to go on.
						this.write('\nWS: ' + text + '\nReturned error status. Continue? ');
						this.onKey = (key) => {
							this.write(key.length === 1 ? key + '\n' : '\n');
							this.onKey = null;
							this.mode = 'busy';
							if (key === 'y') then();
							else done();
							return 'handled';
						};
						// Control c: back to the prompt (seen on 4.10.05).
						this.onKey.ctrlC = () => {
							this.write('\n');
							this.onKey = null;
							this.mode = 'busy';
							done();
							return 'handled';
						};
						this.onKey.enter = true;
						this.mode = 'key';
						this.render();
						return;
					}
					then();
				};
				fill(out, 0);
			};
			next();
		};

		if (command !== null && command.trim() !== '') {
			runOn(command, () => { this.mode = 'busy'; });
			return;
		}
		// No command: one is asked for, again and again, until Control d.
		const prompt = () => {
			this.write('Enter command line? ');
			this.ask((line, eof) => {
				// Control d: the shell's prompt on the same line (seen on 4.10.05).
				if (eof && line === '') {
					this.mode = 'busy';
					return;
				}
				runOn(line, prompt);
			});
		};
		if (io.stdin !== null && io.stdin !== undefined) {
			// Lines piped or redirected in: each is run in turn.
			const lines = this.records(io.stdin);
			const step = () => {
				if (!lines.length) {
					this.mode = 'busy';
					return;
				}
				this.write('Enter command line? ' + lines[0] + '\n');
				runOn(lines.shift(), step);
			};
			step();
			return;
		}
		prompt();
	}

	// A program that waits for typed input and shows nothing; Control c
	// ends it (convert_phrase, decode_phrase, encode_phrase, qdos_poll).
	waitForInput() {
		this.mode = 'stdin';
		this.stdinLines = [];
		this.stdinThen = () => { this.mode = 'busy'; };
		this.render();
	}

	cmdChkfsys(args, io) {
		if (args.length === 0) return io.out('[1.2]\nuse: chkfsys  drive_number [b=file] [f=file] [-stats] [-pause]\n');
		if (args[0] !== '1' || args.slice(1).some((a) => !/^(-s|-p|[bf]=)/.test(a))) {
			return io.out('CHKFSYS: Unable to access drive\n');
		}
		// Every entry in directory order, each directory followed by what
		// is in it. Directories count as files too, and the root as both
		// (the recorded totals: 32, 780, 11548 blocks).
		let dirs = 1;
		let files = 1;
		let blocks = 7;
		let most = 0;
		let largest = 0;
		const walk = (dir) => {
			most = Math.max(most, dir.children.length);
			for (const node of dir.children) {
				io.out((node.isDir ? 'Directory' : '     File') + ' [16]1:' + node.path + '\n');
				files++;
				blocks += node.blocks;
				if (node.isDir) {
					dirs++;
					walk(node);
				} else {
					largest = Math.max(largest, node.blocks);
				}
			}
		};
		walk(this.fs.root);
		// Extents are not in the disk tree: the recorded 75 beyond one a file.
		const extents = files + 75;
		const per = (a, b) => Math.floor(a / Math.max(1, b));
		io.out('\n           Directories   Files        Extents    Blocks\n' +
			`Totals      ${pad(dirs, 2)}/disk  ${pad(files, 6)}/disk  ${pad(extents, 6)}/disk ${pad(blocks, 7)}/disk\n` +
			`Maximums              ${pad(most, 5)}/dir    ${pad(13, 5)}/file ${pad(largest, 6)}/file\n` +
			`Averages              ${pad(per(files, dirs), 5)}/dir    ${pad(per(extents, files), 5)}/file ${pad(per(blocks, files), 6)}/file\n\n` +
			'Checking rebuilt bitmap....\nRebuilt bitmap agrees with existing bitmap\n');
	}

	cmdDcheck(args, io) {
		if (args.length === 0) {
			return io.out('[1.3]\nuse: dcheck drive [n=num_blks] [b=bad_blocks_file] [+mark] [-pause] [-verbose]\n');
		}
		if (args[0] !== '1') return io.out('DCHECK: unable to access drive\n');
		const n = args.find((a) => a.startsWith('n='));
		const count = n ? Number(n.slice(2)) : this.fs.totalBlocks;
		if (!Number.isInteger(count) || count < 1 || count > this.fs.totalBlocks) return io.out('DCHECK: invalid number of blocks\n');
		const check = () => this.write(`Checking ${count} blocks (${Math.floor(count / 2)}K)\nDisk is OK\n`);
		if (args.includes('-pause') || args.includes('-p')) return check();
		this.write('Please press <ENTER> to continue.');
		this.ask(() => { check(); });
	}

	cmdDinit(args, io) {
		if (args.length === 0) return io.out('DINIT: no drive no.\n');
		if (args.some((a) => /^\+/.test(a))) return io.out('DINIT: invalid option\n');
		this.write('Not available\n');
	}

	cmdMount(args, io) {
		if (args.length > 0) return io.out('MOUNT: unknown form of mount command\n');
		io.out('Drive 1:    Hard, 32.8M, REMOTE on node 1\n' +
			'Drive 2:  Floppy,  640k, p=1, REMOTE on node 1\n' +
			'$tty0  = $con   ,     Serial at 0001\n' +
			'$tty1  = $slpr  ,     Serial at FAE1\n' +
			'$tty2  = $mdm   ,     Serial at FAE3\n' +
			'$tty3  = $plpr  ,   Parallel at FAC3\n' +
			'Library(6A): Software Math\n');
	}

	// park: Enter was not tried on the real system. The messages after it
	// are the program's own; the screen then hangs until the page reloads
	// (inferred, as the real one hangs the machine).
	cmdPark(args, io) {
		if (args.length > 0) return io.out('Usage: [fileserver nid] park\n');
		this.write('This command will cause this fileserver to hang.\n' +
			'Type <ENTER> to continue or <CTRL>c to abort:');
		this.ask(() => {
			this.write('The hard disk light on this fileserver should now be on.\n' +
				'Please turn this fileserver off after which you may safely move it.\n');
			this.mode = 'hung';
			this.render();
		});
	}

	cmdStty(args, io) {
		const options = ['echo', 'edit', 'etab', 'ers', 'edel', 'igate', 'oflow', 'mapcr'];
		for (const a of args) {
			const m = /^[+\-]([a-z]+)$/.exec(a);
			if (!m || !options.includes(m[1])) return io.out(`STTY: '${a}' unknown option\n`);
		}
		if (args.length > 0) return;
		io.out('$tty0 = $con, Serial at 0001\n' +
			'Options: +echo +edit +etab +ers +edel +igate +oflow +mapcr\n' +
			' break=03h     esc=1Ah     rub=7Fh     can=18h     eot=04h      up=0Bh\n' +
			'  down=0Ah    left=08h        =0Ch        =06h     ins=D2h     del=D3h\n' +
			'Baud=0, Par=none, Stop=0, Bits=0\n');
	}

	// hi_res: the background turns black, nothing else is printed.
	cmdHiRes(args, io) {
		if (args.length > 0) return io.out('use: hi_res\n');
		QnxShell.colours = [1, (QnxShell.colours || [5, 16])[1]];
		if (QnxShell.columns === 40) this.clearGrid();
		QnxShell.columns = 80;
		this.render();
	}

	// lo_res: gtask in 40-column mode, on a cleared black screen (seen on
	// 4.10.05). The double-width letters are the disk's standard.dbl font.
	cmdLoRes(args, io) {
		if (args.length > 0) return io.out('use: lo_res\n');
		QnxShell.colours = [1, (QnxShell.colours || [5, 16])[1]];
		QnxShell.columns = 40;
		this.clearGrid();
	}

	cmdNvConfig() {
		this.clearGrid();
		this.write('                    Configuration set by NV RAM contents\n\n' +
			'        Network node number     16\n\n' +
			'        Hardware Serial Number  105-870315-002\n' +
			'        Software Serial Number  105-870315-002\n\n' +
			'        Machine Type            ICON Workstation\n\n' +
			'        Hardware Options        Installed\n' +
			'        ----------------------------------------------------------\n' +
			'        Memory                  512 KB\n' +
			'        Monitor                 Roland Colour CC-141\n' +
			'        Local diskette drive    no\n' +
			'        Serial port             yes\n' +
			'        Parallel port           no\n\n' +
			'        This machine will try to load the Operating System from\n' +
			'            remote fileserver 1\n' +
			'        Boot file type is 1.\n');
	}

	// set_display: set_colour's report with the resolution and monitor;
	// with colours it sets them as set_colour does, the first two
	// arguments unused (inferred from its usage message).
	cmdSetDisplay(args, io) {
		if (args.length >= 4 && args.every((a) => /^\d+$/.test(a))) {
			return this.cmdSetColour(args.slice(2), io);
		}
		if (args.length > 0) return this.write('Not available\n');
		const current = QnxShell.colours || [5, 16];
		io.out('Current Screen Resolution:\n    1 bpp.\nCurrent Monitor Type:\n    RGBI.\nCurrent Colour Settings:\n');
		current.forEach((c, i) => io.out(`    Colour ${i} is ${QNX_COLOURS[c][0]}.\n`));
	}

	// qdos: there is no DOS disk on this system.
	cmdQdos(args) {
		this.clearGrid();
		const bad = args.some((a) => /^[+\-]/.test(a) && !/^(-f|-k|-v|-me|-ms|\+b)/.test(a));
		this.write('\n' + (bad ? 'QDOS: Unknown option' : 'QDOS: Unable to access disk: 1') + '\nPress [Enter] to resume QNX.');
		this.ask(() => {
			// Back to a black screen (seen on 4.10.05).
			QnxShell.colours = [1, (QnxShell.colours || [5, 16])[1]];
			this.clearGrid();
		}, { ctrlC: 'ignore' });
	}

	cmdAttachPrinter() {
		this.write('\nDevice  Name    Type\n' +
			'     1  $slpr   Serial\n' +
			'     2  $mdm    Serial\n' +
			'     3  $plpr   Parallel\n\n' +
			'Device to attach printer to: ');
		this.ask(() => {});
	}

	cmdDetachPrinter() {
		this.write('Enter the name of the printer to detach: ');
		this.ask(() => {});
	}

	// The user database programs: their first question; answering one is
	// not simulated (the prompt comes back).
	cmdNewUser() {
		this.write('\nEnter new login name (type <CTRL-C> to quit):  ');
		this.ask(() => {});
	}

	cmdDeleteUser() {
		this.write('\nEnter user name to be deleted (type <CTRL-C> to quit): ');
		this.ask(() => {});
	}

	cmdNewPassword() {
		this.write('Login name: ');
		this.ask(() => {});
	}

	// convert_pass: rewrites the user database and lists it. Fields, as
	// recorded: name, (password, not shown), group.member, home, initial
	// command, cluster.
	cmdConvertPass(args, io) {
		const users = [
			['icon', '0.2', '[1]1:/user/icon', '.login'],
			['root', '255.255', '[1]1:/', ''],
			['supervisor', '0.0', '[1]1:/util', ''],
			['teacher', '0.1', '[1]1:/user/teacher', '.login']
		];
		const tab = '        ';
		let text = '\n';
		for (const [name, id, home, init] of users) {
			text += `${name}\n${tab}\n${tab}${id}\n${tab}${home}\n${tab}${init}\n${tab}cluster id: 1\n`;
		}
		io.out(text + 'Conversion completed.\n');
	}

	// detach_net: one key, y or n. "y" (which would take this workstation
	// off the network) was not tried, so only "n" answers.
	cmdDetachNet() {
		this.write('DETACH workstation 16 (y/n) ? ');
		this.mode = 'key';
		this.onKey = (key) => {
			if (key.toLowerCase() !== 'n') return false;
			this.write('\nno\ndetach_net cancelled.\n');
			return true;
		};
		this.render();
	}

	cmdKillVcs(args, io) {
		if (args.length !== 1 || !/^\d+$/.test(args[0])) return io.out('[2.0]\nuse: kill_vcs node_id\n');
	}

	// The background services: speech, gtask (the graphics task), gks and
	// NAPLPS. They are on after booting except gks and NAPLPS.
	static services() {
		if (!QnxShell.serviceState) QnxShell.serviceState = { speech: true, gtask: true, gks: false, naplps: 0 };
		return QnxShell.serviceState;
	}

	cmdSpeechStart(args, io) {
		const s = QnxShell.services();
		if (s.speech) return io.out('LPC (speech) admin already running.\n');
		s.speech = true;
	}

	cmdSpeechStop() {
		QnxShell.services().speech = false;
	}

	cmdGtaskStart(args, io) {
		const s = QnxShell.services();
		if (s.gtask) return io.out('gtask is already started (i.e. the gtask port is taken).\n');
		s.gtask = true;
		// Starting it again clears the screen to black (seen on 4.10.05), in
		// 80 columns (inferred).
		QnxShell.colours = [1, (QnxShell.colours || [5, 16])[1]];
		QnxShell.columns = 80;
		this.clearGrid();
	}

	cmdGtaskStop() {
		QnxShell.services().gtask = false;
		this.clearGrid();
	}

	cmdGksStart(args, io) {
		QnxShell.services().gks = true;
		io.out('gks task version 1.2 installed\n');
	}

	cmdGksStop(args, io) {
		const s = QnxShell.services();
		if (!s.gks) return io.out('gks task is not running\n');
		s.gks = false;
	}

	// naplps_on prints the new task's id (010f and 0606 were seen).
	cmdNaplpsOn(args, io) {
		io.out('010f\n');
	}

	// naplps_start: its task's id, then its usage arrives after the prompt,
	// leaving the cursor on an empty line with no new prompt (seen on
	// 4.10.05 with no arguments).
	cmdNaplpsStart(args, io) {
		io.out('070e\n');
		this.later(() => {
			if (this.mode !== 'prompt' || this.line !== '') return;
			this.write('USE: naplps_start [-c] bits_per_pixel x_resolution [x_pos y_pos width height]\n\n' +
				'where x_pos, y_pos, width, and height are in pixel co-ordinates.\n');
			this.render();
		}, 400);
	}

	cmdStopMmgr(args, io) {
		if (args.length > 0) io.out('Usage: stop_mmgr\n');
	}

	// login: back to the login screen, as after logoff but at once.
	cmdLogin(args, io) {
		if (args.length > 0) return this.write('Not available\n');
		this.mode = 'logoff';
		this.finishLogoff();
	}

	// ----- house --------------------------------------------------------

	// House (programs/house.js) takes over the screen and comes back to
	// this prompt when it ends. Without it, "Not available".
	cmdHouse(args, io) {
		if (typeof window.HouseProgram !== 'function') return io.out('Not available\n');
		this.runHouse({});
	}

	// edit: House's notebook editor (programs/house-editor.js) on its own.
	// Seen on 4.10.05: any name opens, even a directory's or a program's
	// (which then can't be saved); a missing c= file stops it first; the
	// screen is cleared on the way back. From the editor's own QNX, the
	// editor is already running.
	//
	// edite is the same editor in French (Version 3.02, Avril 1990): its
	// menus, boxes, counter and messages are taken from the program itself
	// (/util/edite); how they are laid out on the screen is inferred from edit.
	cmdEdit(args, io) {
		if (typeof window.HouseProgram !== 'function' || typeof window.HouseEditor !== 'function') {
			return io.out('Not available\n');
		}
		const french = this.commandName === 'edite';
		if (this.options.editor) {
			return io.out(french ? 'un programme de gestion de fenêtres est déjà en train de s\'exécuter\n'
				: 'A window manager is already running\n');
		}
		const config = args.find((a) => a.startsWith('c='));
		if (config) {
			const node = this.fs.lookup(config.slice(2), this.cwd);
			if (!node || node.isDir) {
				return io.out(french ? `\n ${config.slice(2)} : fichier de configuration introuvable\n`
					: `\n ${config.slice(2)} : Unable to match edit configuration file\n`);
			}
		}
		const names = args.filter((a) => !a.startsWith('c='));
		if (french && names.length > 1) return io.out('Usage : edite [nom_du_calepin] [c=fichier_de_configuration]\n');
		this.runHouse({ edit: names[0] || '', french });
	}

	// font_ed (programs/font-ed.js). It stops the QNX console while it runs
	// and starts it again after (qnx_tty_stop and qnx_tty_start, in
	// /util/font_ed): the screen is clear on the way back (seen on 4.10.05).
	cmdFontEd(args, io) {
		if (args.length) return io.out('Usage: font_ed\n');
		this.runEditor('FontEditorProgram', io);
	}

	// ied takes no arguments and ignores any (seen on 4.10.05: "ied x"
	// starts it as "ied" does).
	cmdIed(args, io) {
		this.runEditor('IconEditorProgram', io);
	}

	// install_dos_pgm takes no arguments; with any it gives its name and
	// syntax (seen on 4.10.05).
	cmdInstallDos(args, io) {
		if (args.length) {
			return io.out('INSTALL_DOS_PGM [1.2] - Install MS-DOS application(s) on ICON Series Network.\nSyntax:  install_dos_pgm\n');
		}
		this.runEditor('InstallDosProgram', io);
	}

	// font_ed, ied and install_dos_pgm: full-screen programs of their own; the screen is
	// cleared and the prompt shown when they end.
	runEditor(className, io) {
		const Editor = window[className];
		if (typeof Editor !== 'function') return io.out('Not available\n');
		const manager = this.simulator.programManager;
		const shell = this;
		this.stop();
		this.mode = 'house';
		const editor = new Editor(this.simulator, {
			fs: this.fs, cwd: this.cwd, shell,
			onExit: (text) => {
				editor.stop();
				manager.currentProgram = shell;
				shell.alive = true;
				shell.clearGrid();
				if (text) shell.write(text);
				shell.showPrompt();
			}
		});
		manager.currentProgram = editor;
		editor.start();
	}

	runHouse(options) {
		const manager = this.simulator.programManager;
		const shell = this;
		this.stop();
		this.mode = 'house';
		const house = new window.HouseProgram(this.simulator, {
			...options,
			user: this.user,
			cwd: this.cwd.path,
			onExit: () => {
				house.stop && house.stop();
				manager.currentProgram = shell;
				shell.alive = true;
				shell.clearGrid();
				shell.showPrompt();
			}
		});
		manager.currentProgram = house;
		house.start();
	}

	// ----- logoff -------------------------------------------------------

	cmdLogoff(args, io) {
		if (args.length > 1 || (args.length === 1 && args[0] !== '-z')) {
			return io.out('LOGOFF [2.00.00] - Logs you off the computer system\nSyntax: logoff [-z]\n');
		}
		const off = QnxFileSystem.now(this.clockOffset);
		this.write(`LOGOFF  ${this.user} on tty 0 node 16\n`);
		this.write(`On  at ${this.longDate(this.loginTime)}\n`);
		this.write(`Off at ${this.longDate(off)}\n`);
		if (args[0] !== '-z') this.write('---- Hold down the Control/CTRL key and press z to login ----\n');
		this.mode = 'logoff';
		this.render();
		// The workstation shows its login screen again after a few seconds
		// (seen in icon-emu), or at once with Control z.
		this.later(() => this.finishLogoff(), 3000);
	}

	finishLogoff() {
		if (!this.alive) return;
		this.simulator.qnxLogoff();
	}

	// ----- help ---------------------------------------------------------

	cmdHelp(args) {
		this.helpTopic = args[0] || null;
		this.mode = 'help';
		this.openHelp(this.helpTopic);
	}

	helpFile(topic) {
		const dir = this.fs.lookup('/help/qnx', this.fs.root);
		if (!dir) return null;
		const node = dir.child(topic || 'intro');
		return node && !node.isDir && node.data !== null ? node.data : null;
	}

	// Each line of a help file is text, or ".op X Y": an option, drawn as X
	// underlined followed by Y.
	helpLines(data) {
		return data.split('\x1e').map((line) => {
			const m = /^\.op (\S*)( *)(.*)$/.exec(line);
			if (!m) return [{ text: line }];
			if (m[1] === '') return [{ text: m[3].trim() }];
			return [{ text: m[1], underline: true }, { text: m[3].trimEnd() }];
		});
	}

	openHelp(topic) {
		const data = this.helpFile(topic);
		if (data === null) {
			// A long name is cut to 17 letters and three dots (as recorded).
			const name = topic && topic.length > 17 ? topic.slice(0, 17) + '...' : topic;
			const message = `  ------    No help available on '${name}'. Try again.    ------`;
			// An unknown topic shows the first page of the general help, with
			// the message under it (as recorded).
			if (topic && this.helpFile(null) !== null) {
				this.openHelp(null);
				this.helpMessage = message;
				this.drawHelp();
				return;
			}
			if (!this.helpPages) {
				this.write(topic ? message + '\n' : 'No help available.\n');
				this.mode = 'busy';
				return;
			}
			this.helpMessage = message;
			this.drawHelp();
			return;
		}
		const lines = this.helpLines(data);
		// The first line is the title; the rest show 20 to a page.
		this.helpTitle = lines.shift().map((p) => p.text).join('').trim();
		while (lines.length && lines[lines.length - 1].every((p) => !p.text.trim())) lines.pop();
		this.helpPages = [];
		for (let i = 0; i < lines.length; i += 20) this.helpPages.push(lines.slice(i, i + 20));
		if (this.helpPages.length === 0) this.helpPages.push([]);
		this.helpPage = 0;
		this.helpMessage = null;
		this.mode = 'help';
		this.drawHelp();
	}

	drawHelp() {
		this.render();
	}

	// The help screen has its own layout (measured on 4.10.05): 9-row lines,
	// line r from ICON row 6 + 9r, the letters' tops on their lines' first
	// rows. Line 1 is the title bar, lines 3 to 22 the page, line 24 the
	// "Press:" bar and line 25 the topic prompt or a message. The bars'
	// text and the option names are bold. It is always 80 columns; after
	// lo_res each pair of pixels shows as one colour.
	renderHelp() {
		const ctx = this.ctx;
		const fg = this.foreground;
		const bg = this.background;
		ctx.fillStyle = bg;
		ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
		const top = (line) => 6 + 9 * line;
		// Typed text is the tty's own: the shell's letters, a pixel left
		// (as recorded).
		const text = (str, col, row, { color = fg, bold = false, underline = false, typed = false } = {}) => {
			[...str].forEach((ch, i) => {
				const x = (col + i) * 8;
				if (typed) {
					// The tty's underscore sits two rows higher (as recorded).
					if (ch !== ' ') this.font.drawText80(ch, x - 1, (ch === '_' ? row - 2 : row) * 2 - 2, color);
					return;
				}
				// Plain letters stand at their cells' left, bold ones a pixel
				// left of that and again at it (as recorded).
				const at = bold ? [x - 1, x] : [x];
				if (underline && ch === '_') return;   // nothing at all on that row (as recorded)
				const own = QNX_HELP_GLYPHS[ch];
				if (own) {
					ctx.fillStyle = color;
					for (const ax of at) own.forEach((bits, r) => [...bits].forEach((b, c) => {
						if (b === '#') ctx.fillRect(ax + c, (row + r) * 2, 1, 2);
					}));
				} else if (ch !== ' ') {
					for (const ax of at) this.font.drawText80(ch, ax, row * 2 - 2, color);
				}
				if (underline) {
					ctx.fillStyle = color;
					ctx.fillRect(x, (row + 8) * 2, 8, 2);
				}
			});
		};
		const bar = (line, str) => {
			ctx.fillStyle = fg;
			ctx.fillRect(0, top(line) * 2, 640, 18);
			text(str.padEnd(QNX_COLS).slice(0, QNX_COLS), 0, top(line), { color: bg, bold: true });
		};
		const count = ` ${this.helpPage + 1} of ${this.helpPages.length}`;
		bar(1, ('  HELP: ' + this.helpTitle).padEnd(QNX_COLS - count.length) + count);
		this.helpPages[this.helpPage].forEach((parts, i) => {
			let col = 2;
			for (const part of parts) {
				const str = part.text.slice(0, QNX_COLS - col);
				text(str, col, top(3 + i), { bold: !!part.underline, underline: !!part.underline });
				col += str.length;
			}
		});
		let press = '  Press:  ';
		if (this.helpPage > 0) press += ' b  for backward   ';
		if (this.helpPage < this.helpPages.length - 1) press += ' f  for forward   ';
		press += ' t  for topic   ';
		press += ' q  for quit       ';
		bar(24, press);
		// The prompt or message: bold, not inverse, its background over the
		// bar's last row (as recorded).
		// The prompt is bold and what is typed after it plain; in 40 columns
		// the typing is the tty's own, in its 40-column letters (as recorded).
		// The tty clears the 10 rows of each cell it writes or erases, and
		// its cursor turns over the 10 rows of its cell, whatever is there:
		// over a fresh cell it hides the bar's last row (as recorded).
		const prompt = '  Enter topic name: ';
		const lo = QnxShell.columns === 40;
		const cell = lo ? 16 : 8;
		const typing = this.mode === 'helpTopic';
		if (typing) this.helpMax = Math.max(this.helpMax || 0, this.line.length);
		if (typing) {
			ctx.fillStyle = bg;
			ctx.fillRect(0, 230 * 2, (prompt.length + (lo ? 0 : this.helpMax)) * cell, 20);
			text(prompt, 0, 231, { bold: true });
			if (!lo) {
				text(this.line, prompt.length, 231, { typed: true });
				this.turnOver((prompt.length + this.line.length) * 8, 230 * 2, 8, 20, fg, bg);
			}
		} else if (this.helpMessage) {
			text(this.helpMessage.slice(0, QNX_COLS), 0, 231, { bold: true });
		}
		if (lo) this.pairColours();
		if (lo && typing) {
			// Past the right edge the screen scrolls up a line of 10 rows and
			// the typing goes on at the left; it stays up when the letters
			// are erased again (as recorded).
			const start = prompt.length;
			const end = start + this.line.length;
			const scrolls = Math.floor((start + this.helpMax) / 40);
			if (scrolls && ctx.getImageData) {
				const dy = Math.min(scrolls * 20, this.canvas.height);
				const image = ctx.getImageData(0, dy, this.canvas.width, this.canvas.height - dy);
				ctx.fillStyle = '#000000';
				ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
				ctx.putImageData(image, 0, 0);
			}
			const place = (p) => [(p % 40) * 16, 230 - (scrolls - Math.floor(p / 40)) * 10];
			ctx.fillStyle = '#000000';
			for (let p = start; p < start + this.helpMax; p++) {
				const [x, y] = place(p);
				ctx.fillRect(x, y * 2, 16, 20);
			}
			[...this.line].forEach((ch, i) => {
				const [x, y] = place(start + i);
				// The tty's underscore sits two rows higher (as recorded).
				if (y >= 0) this.font.drawText40(ch, x - 2, (ch === '_' ? y - 2 : y) * 2, '#FFFFFF');
			});
			const [x, y] = place(end);
			this.turnOver(x, y * 2, 16, 20, '#FFFFFF', '#000000');
		}
	}

	// Turn a cell over: off pixels on, the rest off.
	turnOver(x, y, w, h, on, off) {
		const ctx = this.ctx;
		if (!ctx.getImageData) {
			ctx.fillStyle = on;
			ctx.fillRect(x, y, w, h);
			return;
		}
		// The colours are found by painting the corner pixel, put back after.
		const corner = ctx.getImageData(0, 0, 1, 1);
		ctx.fillStyle = off;
		ctx.fillRect(0, 0, 1, 1);
		const o = ctx.getImageData(0, 0, 1, 1).data;
		ctx.fillStyle = on;
		ctx.fillRect(0, 0, 1, 1);
		const n = ctx.getImageData(0, 0, 1, 1).data;
		ctx.putImageData(corner, 0, 0);
		const image = ctx.getImageData(x, y, w, h);
		const d = image.data;
		for (let i = 0; i < d.length; i += 4) {
			const c = d[i] === o[0] && d[i + 1] === o[1] && d[i + 2] === o[2] ? n : o;
			d[i] = c[0];
			d[i + 1] = c[1];
			d[i + 2] = c[2];
			d[i + 3] = 255;
		}
		ctx.putImageData(image, x, y);
	}

	// In 40 columns the screen shows pairs of pixels as one colour: both on
	// white, the left one red, the right one green, neither black (as
	// recorded with help after lo_res).
	pairColours() {
		const ctx = this.ctx;
		if (!ctx.getImageData) return;
		const w = this.canvas.width;
		const h = this.canvas.height;
		const image = ctx.getImageData(0, 0, w, h);
		const d = image.data;
		ctx.fillStyle = this.background;
		ctx.fillRect(0, 0, 1, 1);
		const b = ctx.getImageData(0, 0, 1, 1).data;
		const on = (i) => d[i] !== b[0] || d[i + 1] !== b[1] || d[i + 2] !== b[2];
		const colours = [[0, 0, 0], [0, 255, 0], [255, 0, 0], [255, 255, 255]];
		for (let y = 0; y < h; y++) {
			for (let x = 0; x + 1 < w; x += 2) {
				const i = (y * w + x) * 4;
				const c = colours[(on(i) ? 2 : 0) + (on(i + 4) ? 1 : 0)];
				for (const j of [i, i + 4]) {
					d[j] = c[0];
					d[j + 1] = c[1];
					d[j + 2] = c[2];
					d[j + 3] = 255;
				}
			}
		}
		ctx.putImageData(image, 0, 0);
	}

	helpKey(key) {
		const k = key.toLowerCase();
		if (k === 'f' && this.helpPage < this.helpPages.length - 1) {
			this.helpPage++;
		} else if (k === 'b' && this.helpPage > 0) {
			this.helpPage--;
		} else if (k === 'q') {
			return this.endHelp();
		} else if (k === 't') {
			this.mode = 'helpTopic';
			this.line = '';
			this.helpMax = 0;
			this.helpMessage = null;
			this.render();
			return;
		} else {
			return;
		}
		this.helpMessage = null;
		this.drawHelp();
	}

	helpTopicEntered(topic) {
		this.mode = 'help';
		// With nothing typed, the general help's first page (as recorded).
		if (topic.trim()) this.openHelp(topic.trim());
		else if (this.helpFile(null) !== null) this.openHelp(null);
		else this.drawHelp();
	}

	endHelp() {
		this.helpPages = null;
		this.clearGrid();
		this.showPrompt();
	}
}

// The shell is hidden: it opens on login only with ?qnx in the page address.
QnxShell.enabled = () => new URLSearchParams(window.location.search).has('qnx');

QnxShell.canLogin = (user, password) => !!QNX_USERS[user] && QNX_USERS[user].password === password;

// House can open this shell from its QNX icon (options argument above).
QnxShell.supportsHouse = true;

// Shell-resident commands (sh's own), found without searching the path.
QnxShell.BUILTINS = new Set(['cd', 'type', 'stype', 'path', 'pri', 'exit']);

window.QnxShell = QnxShell;
