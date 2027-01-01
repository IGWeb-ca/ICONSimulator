// House (re-creation): the ICON's rooms-and-doors desktop
//
// House was the ICON's graphical file manager (/util/house starting /sys/ui,
// system software 4.10.05, October 1991). A room is a directory, a door a room
// inside it, a notebook a file. This re-creation follows the behaviour recorded
// in icon-emu with the archived ICON hard disk (December 2026); HOUSE.md says
// which parts are confirmed, which are inferred and which are invented.
//
// Drawing is in the ICON's own 640 x 240 pixels (House runs in the hi-res
// mode); on the simulator's 640 x 480 canvas every line is drawn twice.
//
// The pictures come from the ICON's own icon file, /icons/ui_icons, which is
// period material and not in the repository: it loads at run time from
// icons/ui_icons.bin. Without it House draws labelled boxes instead.
//
// Rooms and notebooks are the QNX command line's file tree (programs/qnx-shell.js,
// QNX.md), shared while the page is open. House's own changes are also kept
// in the visitor's browser (localStorage) by HouseFileStore, below.
//
// Notebooks open in the notebook editor, programs/house-editor.js.

const HOUSE_BG = '#0000BB';   // the ROM default palette, as in qnx-shell.js
const HOUSE_FG = '#FFFFFF';
const HOUSE_ICON_FILE = 'icons/ui_icons.bin';
const HOUSE_BOLD_FONT_FILE = 'fonts/icon-bold.bin';   // /fonts/bold from the disk

// Layout, in ICON pixels (640 x 240), measured on the reference screenshots.
const HOUSE_GRID_TOP = 29;        // text cell of the first item row
const HOUSE_ROW = 10;             // one text line
const HOUSE_COL = 168;            // column pitch: 21 characters
const HOUSE_BOTTOM_LINE = 219;
const HOUSE_VISIBLE_ROWS = 19;    // rows between the header and the bottom bar
const HOUSE_NAME_MAX = 16;
const HOUSE_PATH_MAX = 100;

// Records in /icons/ui_icons, in file order.
const HOUSE_ICON = {
	briefcase: 1, camera: 2, openDoor: 3, door: 4, garbage: 5, glasses: 6, house: 7,
	key: 8, paste: 10, printer: 11, qnx: 12, scissors: 13, arrows: 14
};
// Labels for the stand-in boxes drawn when the icon file is missing.
const HOUSE_ICON_LABELS = {
	briefcase: 'BRF', camera: 'CPY', openDoor: 'UP', door: 'OUT', garbage: 'DEL', glasses: 'FND',
	house: 'HOM', key: 'KEY', paste: 'PST', printer: 'PRT', qnx: 'QNX', scissors: 'CUT', arrows: '^v'
};

// The small door and notebook pictures beside each name (12 x 9), copied
// pixel by pixel from the reference screenshots. They are in no icon file.
const HOUSE_SMALL_DOOR = [
	'.###########', '##.........#', '##.........#', '.#.........#', '.#.......#.#',
	'##.........#', '##.........#', '.#.........#', '.###########'
];
const HOUSE_SMALL_NOTEBOOK = [
	'.###########', '###........#', '.#..#......#', '###........#', '.#..#......#',
	'###........#', '.#..#......#', '###........#', '.###########'
];
// The pointer: an arrow with its hot spot at the top left (from the screenshots).
const HOUSE_POINTER = [
	'########......', '####..........', '##..##........', '##....##......',
	'........##....', '..........##..', '............##'
];

// House's messages, as in /sys/ui.
const HOUSE_MSG = {
	roomNotMade: 'The new room was not made',
	notebookNotMade: 'The new notebook was not made',
	duplicate: 'There is already a notebook or room by that name',
	nothingSelected: 'There is nothing selected',
	noMatch: 'There is no notebook name matching that pattern',
	notPrinted: 'No notebooks were printed',
	someNotCopied: 'Some notebooks were not copied',
	noneCopied: 'No notebooks were copied',
	someNotMoved: 'Some notebooks were not moved',
	noneMoved: 'No notebooks were moved',
	notRenamed: 'The name of that item was not changed',
	notStored: 'That item cannot be stored',
	notEntered: 'That room could not be entered',
	notShown: 'That item cannot be displayed',
	useBriefcaseIcon: 'Please use the briefcase icon to get into the briefcase',
	alreadyThere: 'You are already in that room',
	needBriefcase: 'You must have a briefcase in your home room',
	noRoomInBriefcase: 'No room creation allowed in the briefcase',
	pathTooLong: 'Current pathname is too long; maximum size is 100'
};

const houseValidName = (name) => /^[A-Za-z0-9_.$]{1,16}$/.test(name);
const houseByName = (a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0);

// ---------------------------------------------------------------------------
// Keeping House's changes in the visitor's browser
// ---------------------------------------------------------------------------
//
// The file tree itself comes from the QNX command line (QnxShell.loadFileSystem):
// the archived disk's tree, or a small built-in one. On top of it this keeps
// what House has changed: the paths it removed, and every item it made, copied
// or moved (with its text). They are put back on the tree once per page.
// Nothing is sent to the server. Reset (control panel) clears them.
//
// Nodes House made or moved carry houseNew = true. Removing one of the tree's
// own nodes records its path in fs.houseRemoved.

class HouseFileStore {
	static get key() {
		return 'icon-house-files-v1';
	}

	static read() {
		try {
			const saved = JSON.parse(localStorage.getItem(HouseFileStore.key) || 'null');
			if (saved && Array.isArray(saved.nodes) && Array.isArray(saved.removed)) return saved;
		} catch (error) {
			console.log('House: saved files could not be read', error);
		}
		return { removed: [], nodes: [] };
	}

	// The shared tree, with the saved changes applied (once per page).
	static async fileSystem() {
		let fs;
		if (typeof QnxShell !== 'undefined' && QnxShell.loadFileSystem) {
			fs = await QnxShell.loadFileSystem();
		} else {
			fs = new QnxFileSystem();
		}
		if (!fs.houseApplied) {
			fs.houseApplied = true;
			HouseFileStore.apply(fs, HouseFileStore.read());
		}
		return fs;
	}

	static apply(fs, saved) {
		fs.houseRemoved = new Set(saved.removed);
		for (const path of saved.removed) {
			const node = fs.lookup(path, fs.root);
			if (node && node.parent) node.parent.remove(node);
		}
		for (const item of saved.nodes) {
			const place = fs.parentFor(item.p, fs.root);
			if (!place) continue;
			const old = place.dir.child(place.name);
			if (old) place.dir.remove(old);
			const node = HouseFileStore.makeNode(fs, place.dir, place.name, !!item.d, item.m);
			if (!item.d && typeof item.t === 'string') {
				fs.setData(node, item.t, node.date);
				node.partial = !!item.x;
				if (node.partial && item.s) node.size = item.s;
				// Saves made before the count was kept: a header block and the data.
				if (node.partial && item.s) node.blocks = item.b || Math.ceil(item.s / 512) + 1;
			}
		}
	}

	static makeNode(fs, dir, name, isDir, date) {
		const stamp = date || QnxFileSystem.now(typeof QnxShell !== 'undefined' ? QnxShell.clockOffset || 0 : 0);
		let node;
		if (isDir) {
			node = dir.add(new QnxNode(name, true));
			node.date = stamp;
		} else {
			node = fs.newFile(dir, name, stamp);
		}
		node.houseNew = true;
		return node;
	}

	// Write the changes. Returns false if the browser refused (storage full).
	static save(fs) {
		const nodes = [];
		const walk = (node) => {
			for (const child of node.children) {
				if (child.houseNew) {
					nodes.push({
						p: child.path, d: child.isDir ? 1 : 0, m: child.date,
						t: child.isDir ? null : (child.data === null ? '' : child.data),
						x: child.partial ? 1 : 0,
						// A partly known file keeps its whole size.
						s: child.partial ? child.size : undefined,
						b: child.partial ? child.blocks : undefined
					});
				}
				if (child.isDir) walk(child);
			}
		};
		walk(fs.root);
		try {
			localStorage.setItem(HouseFileStore.key, JSON.stringify({
				version: 1, removed: [...(fs.houseRemoved || [])], nodes
			}));
			return true;
		} catch (error) {
			console.log('House: could not save', error);
			return false;
		}
	}

	// Forget every change House has made, and reload the tree when next needed.
	static reset() {
		try { localStorage.removeItem(HouseFileStore.key); } catch (error) { /* ignore */ }
		if (typeof QnxShell !== 'undefined') QnxShell.fileSystem = null;
	}

	// Remove a node from its room, remembering it if it was one of the tree's own.
	static detach(fs, node) {
		if (!fs.houseRemoved) fs.houseRemoved = new Set();
		if (!node.houseNew) fs.houseRemoved.add(node.path);
		node.parent.remove(node);
		node.parent = null;
	}

	// Mark a node and everything in it as House's (after moving it).
	static adopt(node) {
		node.houseNew = true;
		if (node.isDir) node.children.forEach(HouseFileStore.adopt);
	}

	static copyInto(fs, node, dir, name = node.name) {
		const copy = HouseFileStore.makeNode(fs, dir, name, node.isDir);
		if (node.isDir) {
			node.children.forEach((child) => HouseFileStore.copyInto(fs, child, copy));
		} else {
			fs.setData(copy, node.data === null ? '' : node.data, copy.date);
			copy.partial = node.partial;
		}
		return copy;
	}
}

// ---------------------------------------------------------------------------
// House
// ---------------------------------------------------------------------------

class HouseProgram extends Program {
	static get menuTitle() {
		return 'House';
	}

	static get menuKind() {
		return 'Re-Creation';
	}

	// options (all optional), for starting House from the QNX command line:
	//   user:   'root' or 'icon' (default root, as the menu's login)
	//   cwd:    the room to start in (a path); House starts in the shell's
	//           current directory (confirmed), the home room from the menu
	//   onExit: called instead of returning to the menu when House ends
	//   edit:   a notebook to open in the editor at once, for the QNX
	//           command edit; House ends when the editor does
	constructor(simulator, options = {}) {
		super(simulator);
		this.options = options;
		this.user = options.user === 'icon' ? 'icon' : 'root';
		this.alive = true;
		this.mode = 'loading';   // room, popup, namebox, search, error, editor, qnx
		this.selection = new Set();
		this.holding = null;     // { nodes, cut } : what scissors or camera took
		this.scroll = 0;
		this.held = new Set();   // ACTION keys down
		this.drag = null;        // press on a name: { node, x, done }
		this.pressedIcon = null; // press on a bar icon
		this.swallowRelease = false;
		this.pointer = { x: -1, y: -1 };
		this.dirty = true;

		this.scene = document.createElement('canvas');
		this.scene.width = this.canvas.width;
		this.scene.height = this.canvas.height;
		this.sceneCtx = this.scene.getContext('2d');
		this.sceneFont = new BitmapFont(this.sceneCtx, this.font);
	}

	// Mouse clicks on the ICON screen are ACTION presses (see icon-simulator.js).
	get screenClicksAreAction() {
		return true;
	}

	async start() {
		this.fillScene();
		this.blit();
		const [icons, fs] = await Promise.all([
			HouseProgram.loadIcons(), HouseFileStore.fileSystem(), HouseProgram.loadBoldFont(), HouseEditor.load()
		]);
		if (!this.alive) return;
		this.icons = icons;
		this.fs = fs;
		const homePath = this.user === 'icon' ? '/user/icon' : '/';
		this.home = fs.lookup(homePath, fs.root) || fs.root;
		// The briefcase lives in the home room; make it if this tree lacks one.
		if (!this.home.child('briefcase')) {
			const briefcase = this.home.add(new QnxNode('briefcase', true));
			briefcase.date = QnxFileSystem.now();
		}
		this.cwd = (this.options.cwd && fs.lookup(this.options.cwd, fs.root)) || this.home;
		if (!this.cwd.isDir) this.cwd = this.home;
		this.mode = 'room';
		this.dirty = true;
		if (this.options.edit !== undefined) this.editFromShell(this.options.edit);
		this.loop();
	}

	stop() {
		this.alive = false;
		if (this.editor) this.editor.close();
		if (this.frame) cancelAnimationFrame(this.frame);
		this.frame = null;
	}

	static async loadIcons() {
		if (HouseProgram.iconCache !== undefined) return HouseProgram.iconCache;
		try {
			const response = await fetch(HOUSE_ICON_FILE);
			if (!response.ok) throw new Error(response.status);
			const bytes = new Uint8Array(await response.arrayBuffer());
			if (bytes.length % 148 !== 0) throw new Error('not an icon file');
			// 148-byte records: a 48-byte header, then 40 x 20 pixels, 5 bytes a
			// row, leftmost pixel in the lowest bit.
			const icons = [];
			for (let i = 0; i < bytes.length / 148; i++) {
				const rows = [];
				for (let y = 0; y < 20; y++) {
					const row = [];
					for (let x = 0; x < 40; x++) {
						row.push(bytes[i * 148 + 48 + y * 5 + (x >> 3)] >> (x & 7) & 1);
					}
					rows.push(row);
				}
				// The rows are stored bottom row first, as in the ICON's font
				// files (compare the screenshots).
				icons.push(rows.reverse());
			}
			HouseProgram.iconCache = icons;
		} catch (error) {
			console.log('House: no icon file (' + HOUSE_ICON_FILE + '), drawing boxes instead');
			HouseProgram.iconCache = null;
		}
		return HouseProgram.iconCache;
	}

	// ----- The frame loop -------------------------------------------------

	loop() {
		if (!this.alive) return;
		this.tick();
		this.frame = requestAnimationFrame(() => this.loop());
	}

	tick() {
		if (this.mode === 'suspended') return;
		if (this.mode === 'editor') {
			this.editor.track();
			this.draw();
			return;
		}
		const sim = this.simulator;
		let x = Math.max(0, Math.min(639, Math.round(sim.cursorX)));
		let y = Math.max(0, Math.min(239, Math.floor(sim.cursorY / 2)));
		// A box that takes typing holds the pointer inside it (confirmed).
		const box = this.confinement();
		if (box) {
			const cx = Math.max(box.x, Math.min(box.x + box.w - 1, x));
			const cy = Math.max(box.y, Math.min(box.y + box.h - 1, y));
			if (cx !== x || cy !== y) {
				x = cx;
				y = cy;
				sim.cursorX = x;
				sim.cursorY = y * 2 + 1;
			}
		}
		if (x !== this.pointer.x || y !== this.pointer.y) {
			this.pointer = { x, y };
			this.pointerMoved();
			this.pointerDirty = true;
		}
		this.draw();
	}

	draw() {
		if (this.dirty) {
			this.render();
			this.dirty = false;
			this.pointerDirty = true;
		}
		if (this.pointerDirty) {
			this.blit();
			this.pointerDirty = false;
		}
	}

	confinement() {
		if (this.mode === 'namebox' || this.mode === 'search') return this.boxRect();
		return null;
	}

	pointerMoved() {
		const { x, y } = this.pointer;
		if (this.mode === 'popup') {
			const line = this.popupLineAt(x, y);
			if (line !== this.popup.line) {
				this.popup.line = line;
				this.dirty = true;
			}
			return;
		}
		if (this.mode !== 'room') return;
		// Rolling sideways while ACTION is held on a name selects it (confirmed);
		// on a selected name it clears it again (inferred).
		if (this.drag && !this.drag.done && Math.abs(x - this.drag.x) >= 3) {
			this.drag.done = true;
			if (this.selection.has(this.drag.node)) this.selection.delete(this.drag.node);
			else this.selection.add(this.drag.node);
			this.dirty = true;
		}
		const hover = this.held.size ? this.pressedIcon : this.iconAt(x, y);
		const key = hover ? hover.name : null;
		if (key !== this.hoverKey) {
			this.hoverKey = key;
			this.dirty = true;
		}
	}

	// ----- Drawing ---------------------------------------------------------

	rect(x, y, w, h, color) {
		this.sceneCtx.fillStyle = color;
		this.sceneCtx.fillRect(x, y * 2, w, h * 2);
	}

	// Text in the ICON's 8 x 10 cell, its cell's top at ICON line y. House
	// writes in the disk's 'bold' font (it matches the screenshots pixel for
	// pixel); without that file, in the simulator's font. For the notebook
	// editor: `raw` shows control characters as the font's own pictures, `font`
	// is another ICON font.
	text(string, x, y, color = HOUSE_FG, { raw = false, font = null } = {}) {
		const bold = this.font.activeFont === 'icon' && (font || HouseProgram.boldFont);
		if (!raw || !bold) string = string.replace(/[\x00-\x1F]/g, ' ');
		if (!bold) {
			this.sceneFont.activeFont = this.font.activeFont;
			this.sceneFont.drawText80(string, x, y * 2, color);
			return;
		}
		this.sceneCtx.fillStyle = color;
		for (const char of string) {
			const rows = bold.get(char);
			if (rows) {
				rows.forEach((bits, row) => {
					for (let col = 0; col < 8; col++) {
						if (bits >> (7 - col) & 1) this.sceneCtx.fillRect(x + col, (y + row) * 2, 1, 2);
					}
				});
			}
			x += 8;
		}
	}

	static async loadBoldFont() {
		if (HouseProgram.boldFont !== undefined) return;
		try {
			HouseProgram.boldFont = await HouseProgram.readFont(HOUSE_BOLD_FONT_FILE);
		} catch (error) {
			console.log('House: no bold font (' + HOUSE_BOLD_FONT_FILE + '), using the display font');
			HouseProgram.boldFont = null;
		}
	}

	// One of the disk's font files, with the pictures it has for control codes.
	static async readFont(file) {
		const response = await fetch(file);
		if (!response.ok) throw new Error(response.status);
		const codes = [];
		for (let code = 1; code < 0x7F; code++) codes.push([String.fromCharCode(code), code]);
		[...ICON_STANDARD_A1].forEach((char, i) => {
			if (char !== '?' && char.charCodeAt(0) >= 0x80) codes.push([char, 0xA1 + i]);
		});
		return BitmapFont.parseIconFont(await response.arrayBuffer(), 1, codes);
	}

	inverseText(string, x, y, width = string.length * 8) {
		this.rect(x, y, width, HOUSE_ROW, HOUSE_FG);
		this.text(string, x, y, HOUSE_BG);
	}

	frame2(x, y, w, h) {
		// A box outline: lines one ICON pixel high, two wide (they look even on
		// the monitor, whose pixels are twice as tall as wide).
		this.rect(x, y, w, 1, HOUSE_FG);
		this.rect(x, y + h - 1, w, 1, HOUSE_FG);
		this.rect(x, y, 2, h, HOUSE_FG);
		this.rect(x + w - 2, y, 2, h, HOUSE_FG);
	}

	bitmap(rows, x, y, color = HOUSE_FG) {
		rows.forEach((row, dy) => {
			for (let dx = 0; dx < row.length; dx++) {
				if (row[dx] === '#' || row[dx] === 1) this.rect(x + dx, y + dy, 1, 1, color);
			}
		});
	}

	// A 40 x 20 icon, drawn opaque; inverse when highlighted.
	icon(name, x, y, inverse = false) {
		const fg = inverse ? HOUSE_BG : HOUSE_FG;
		this.rect(x, y, 40, 20, inverse ? HOUSE_FG : HOUSE_BG);
		if (this.icons) {
			this.bitmap(this.icons[HOUSE_ICON[name]], x, y, fg);
		} else {
			this.rect(x + 2, y + 1, 36, 1, fg);
			this.rect(x + 2, y + 18, 36, 1, fg);
			this.rect(x + 2, y + 1, 2, 18, fg);
			this.rect(x + 36, y + 1, 2, 18, fg);
			const label = HOUSE_ICON_LABELS[name];
			this.text(label, x + 20 - label.length * 4, y + 5, fg);
		}
	}

	fillScene() {
		this.sceneCtx.fillStyle = HOUSE_BG;
		this.sceneCtx.fillRect(0, 0, this.scene.width, this.scene.height);
	}

	render() {
		this.fillScene();
		if (this.mode === 'loading') return;
		if (this.mode === 'editor') {
			this.editor.render();
		} else if (this.mode === 'qnx') {
			this.renderQnxPlaceholder();
		} else {
			this.renderRoom();
			if (this.mode === 'popup') this.renderPopup();
			if (this.mode === 'namebox') this.renderNameBox();
			if (this.mode === 'search') this.renderSearch();
			if (this.mode === 'error') this.renderError();
		}
		this.sceneData = this.sceneCtx.getImageData(0, 0, this.scene.width, this.scene.height).data;
	}

	// The scene, then the pointer drawn in inverse over whatever is under it
	// (it shows dark on a highlighted name in screenshot 29).
	blit() {
		this.ctx.drawImage(this.scene, 0, 0);
		if (this.mode === 'loading' || this.mode === 'qnx' || !this.sceneData) return;
		if (this.mode === 'editor') {
			if (!this.editor.pointerHidden) this.editor.drawPointer(this.ctx);
			return;
		}
		const { x, y } = this.pointer;
		const width = this.scene.width;
		HOUSE_POINTER.forEach((row, dy) => {
			const py = y + dy;
			if (py > 239) return;
			for (let dx = 0; dx < row.length; dx++) {
				const px = x + dx;
				if (row[dx] !== '#' || px > 639) continue;
				const light = this.sceneData[(py * 2 * width + px) * 4] > 128;
				this.ctx.fillStyle = light ? HOUSE_BG : HOUSE_FG;
				this.ctx.fillRect(px, py * 2, 1, 2);
			}
		});
	}

	get inBriefcase() {
		const briefcase = this.home && this.home.child('briefcase');
		for (let n = this.cwd; n; n = n.parent) if (n === briefcase) return true;
		return false;
	}

	headerPath() {
		return '[1]1:' + this.cwd.path;
	}

	// The icons along the top and bottom bars, for the current room.
	bars() {
		const icons = [];
		const top = (name, x) => icons.push({ name, x, y: 0 });
		const bottom = (name, x) => icons.push({ name, x, y: 220 });
		if (this.inBriefcase) {
			top('door', 402);
			top('key', 482);
			top('qnx', 522);
			bottom('glasses', 120);
			bottom('printer', 159);
			bottom('garbage', 199);
		} else {
			if (this.cwd !== this.fs.root) top('openDoor', 402);
			top('house', 442);
			top('key', 482);
			top('qnx', 522);
			top('briefcase', 562);
			bottom('scissors', 0);
			bottom('paste', 40);
			bottom('camera', 80);
			bottom('glasses', 120);
			bottom('printer', 159);
		}
		// Invented: scroll arrows when a room holds more than fits on the screen
		// (House has an up/down arrows icon; where it appeared is not known).
		if (this.layout().rows > HOUSE_VISIBLE_ROWS) bottom('arrows', 600);
		return icons;
	}

	iconAt(x, y) {
		return this.bars().find((icon) => x >= icon.x && x < icon.x + 40 && y >= icon.y && y < icon.y + 20) || null;
	}

	// Rooms first (the blank door, then every door), an empty row, then the
	// notebooks (the blank notebook, then every notebook), three to a row.
	layout() {
		if (this.layoutCache && this.layoutCache.room === this.cwd && this.layoutCache.count === this.changeCount) {
			return this.layoutCache;
		}
		const children = this.cwd.children || [];
		const rooms = children.filter((c) => c.isDir).sort(houseByName);
		const notebooks = children.filter((c) => !c.isDir).sort(houseByName);
		const cells = [];
		const place = (kind, list, firstRow) => {
			[null, ...list].forEach((node, i) => {
				cells.push({ kind, node, row: firstRow + Math.floor(i / 3), col: i % 3 });
			});
			return firstRow + Math.ceil((list.length + 1) / 3);
		};
		const roomRows = place('room', rooms, 0);
		const rows = place('notebook', notebooks, roomRows + 1);
		this.layoutCache = { room: this.cwd, count: this.changeCount, cells, rows, notebookRow: roomRows + 1 };
		return this.layoutCache;
	}

	changed() {
		this.changeCount = (this.changeCount || 0) + 1;
		const rows = this.layout().rows;
		this.scroll = Math.max(0, Math.min(this.scroll, rows - HOUSE_VISIBLE_ROWS));
		this.dirty = true;
	}

	rowTop(row) {
		return HOUSE_GRID_TOP + (row - this.scroll) * HOUSE_ROW;
	}

	renderRoom() {
		// Header: an empty box at the left, the path centred, the icons at the right.
		this.rect(39, 0, 2, 20, HOUSE_FG);
		this.rect(401, 0, 2, 20, HOUSE_FG);
		this.rect(0, 21, 640, 1, HOUSE_FG);
		const path = this.headerPath();
		this.text(path, 41 + Math.floor((360 - path.length * 8) / 2), 6);
		this.rect(0, HOUSE_BOTTOM_LINE, 640, 1, HOUSE_FG);
		for (const icon of this.bars()) {
			this.icon(icon.name, icon.x, icon.y, this.hoverKey === icon.name && this.mode === 'room');
		}
		for (const cell of this.layout().cells) {
			const visible = cell.row - this.scroll;
			if (visible < 0 || visible >= HOUSE_VISIBLE_ROWS) continue;
			const y = this.rowTop(cell.row);
			const x = cell.col * HOUSE_COL;
			this.bitmap(cell.kind === 'room' ? HOUSE_SMALL_DOOR : HOUSE_SMALL_NOTEBOOK, x + 18, y + 1);
			if (!cell.node) continue;
			if (this.selection.has(cell.node)) {
				this.inverseText(cell.node.name, x + 40, y, HOUSE_NAME_MAX * 8);
			} else {
				this.text(cell.node.name, x + 40, y);
			}
		}
	}

	cellAt(x, y) {
		if (y < HOUSE_GRID_TOP || y >= HOUSE_BOTTOM_LINE || x >= 3 * HOUSE_COL) return null;
		const row = Math.floor((y - HOUSE_GRID_TOP) / HOUSE_ROW) + this.scroll;
		const col = Math.floor(x / HOUSE_COL);
		const cell = this.layout().cells.find((c) => c.row === row && c.col === col);
		if (!cell) return null;
		const dx = x - col * HOUSE_COL;
		const part = dx >= 14 && dx < 34 ? 'icon' : dx >= 40 ? 'name' : null;
		return part ? { ...cell, part } : null;
	}

	// ----- ACTION ------------------------------------------------------------

	isAction(event) {
		const id = event.physicalKey || this.simulator.dataKeyForCode(event.code);
		return id === 'ActionL' || id === 'ActionR' || event.key === 'ActionL' || event.key === 'ActionR';
	}

	handleInput(event) {
		if (this.mode === 'editor' && !this.isAction(event)) {
			this.tick();   // act where the pointer is now, not at the last frame
			this.editor.key(event);
			return;
		}
		if (this.exitRequested(event)) {
			event.preventDefault?.();
			this.leave();
			return;
		}
		if (this.mode === 'loading' || this.mode === 'suspended') return;
		if (this.isAction(event)) {
			event.preventDefault?.();
			const id = event.physicalKey || this.simulator.dataKeyForCode(event.code) || event.key;
			if (event.repeat || this.held.has(id)) return;
			const first = this.held.size === 0;
			this.held.add(id);
			// A click on a drawn ACTION key: neither a real key (trusted) nor a
			// mouse button on the screen. See the pop-up note in actionRelease().
			this.pressFromDrawnKey = !event.isTrusted && !this.simulator.screenActionPress;
			if (first) this.actionPress();
			return;
		}
		this.keyPress(event);
	}

	handleRelease(event) {
		if (!this.isAction(event)) {
			if (this.mode === 'editor') this.editor.keyUp(event);
			return;
		}
		const id = event.physicalKey || this.simulator.dataKeyForCode(event.code) || event.key;
		if (!this.held.delete(id) || this.held.size) return;
		this.actionRelease();
	}

	actionPress() {
		this.tick();   // a mouse press moves the pointer just before it
		const { x, y } = this.pointer;
		this.swallowRelease = false;
		switch (this.mode) {
		case 'error':
			// Tapping ACTION removes the message; the tap is used up (confirmed).
			this.mode = 'room';
			this.swallowRelease = true;
			this.dirty = true;
			return;
		case 'editor':
			this.editor.press();
			return;
		case 'qnx':
			this.swallowRelease = true;
			return;
		case 'namebox':
		case 'search':
			// Inferred: ACTION closes a typing box without acting (Esc is a
			// character there, and Enter acts).
			this.mode = 'room';
			this.swallowRelease = true;
			this.dirty = true;
			return;
		case 'room':
			break;
		default:
			return;
		}
		const icon = this.iconAt(x, y);
		if (icon) {
			this.pressedIcon = icon;
			this.hoverKey = icon.name;
			this.dirty = true;
			return;
		}
		const cell = this.cellAt(x, y);
		if (!cell || !cell.node) return;      // the blank items do nothing
		if (cell.part === 'icon') {
			this.openPopup(cell);
		} else {
			this.drag = { node: cell.node, x, done: false };
		}
	}

	actionRelease() {
		this.tick();
		if (this.mode === 'editor') {
			this.editor.release();
			return;
		}
		const { x, y } = this.pointer;
		this.drag = null;
		if (this.swallowRelease) {
			this.swallowRelease = false;
			return;
		}
		if (this.mode === 'popup') {
			const { cell, line } = this.popup;
			// Invented: the mouse cannot hold a drawn ACTION key and move the
			// pointer at once, so a pop-up opened by clicking a drawn key stays
			// open if the pointer has not moved; the next ACTION (key or a click
			// on the screen) is let go on the line wanted.
			const p = this.popup;
			if (p.fromDrawnKey && !p.sticky && x === p.pressX && y === p.pressY) {
				p.sticky = true;
				return;
			}
			this.mode = 'room';
			this.popup = null;
			this.dirty = true;
			if (line === 1) this.openItem(cell);
			return;
		}
		if (this.mode === 'room' && this.pressedIcon) {
			const pressed = this.pressedIcon;
			this.pressedIcon = null;
			const over = this.iconAt(x, y);
			this.hoverKey = over ? over.name : null;
			this.dirty = true;
			// Bar icons act when ACTION is let go over them (confirmed for the key).
			if (over && over.name === pressed.name) this.useIcon(pressed);
		}
	}

	// ----- Pop-up menus --------------------------------------------------------

	openPopup(cell) {
		const lines = ['do nothing', (cell.kind === 'room' ? 'enter ' : 'edit ') + cell.node.name];
		const longest = Math.max(...lines.map((l) => l.length));
		const w = longest * 8 + 24;
		// Centred on the item's picture, kept on the screen (measured in two cases).
		const centre = cell.col * HOUSE_COL + 24;
		const x = Math.max(4, Math.min(636 - w, Math.round(centre - w / 2)));
		const y = this.rowTop(cell.row) - 1;
		this.popup = { cell, lines, x, y, w, h: 24, line: 0,
			pressX: this.pointer.x, pressY: this.pointer.y, fromDrawnKey: !!this.pressFromDrawnKey, sticky: false };
		this.popup.line = this.popupLineAt(this.pointer.x, this.pointer.y);
		this.mode = 'popup';
		this.dirty = true;
	}

	popupLineAt(x, y) {
		const p = this.popup;
		if (x < p.x || x >= p.x + p.w) return -1;
		if (y >= p.y && y < p.y + 12) return 0;
		if (y >= p.y + 12 && y < p.y + p.h) return 1;
		return -1;
	}

	renderPopup() {
		const p = this.popup;
		this.rect(p.x, p.y, p.w, p.h, HOUSE_BG);
		this.frame2(p.x, p.y, p.w, p.h);
		const barW = p.w - 8;
		p.lines.forEach((line, i) => {
			const top = p.y + 2 + i * HOUSE_ROW;
			const tx = p.x + 4 + Math.floor((barW - line.length * 8) / 2);
			if (i === p.line) {
				this.rect(p.x + 4, top, barW, HOUSE_ROW, HOUSE_FG);
				this.text(line, tx, top, HOUSE_BG);
			} else {
				this.text(line, tx, top);
			}
		});
	}

	openItem(cell) {
		const node = cell.node;
		if (cell.kind === 'room') {
			const briefcase = this.home.child('briefcase');
			if (node === briefcase) {
				this.error(HOUSE_MSG.useBriefcaseIcon, this.errorNear(cell));
				return;
			}
			this.enterRoom(node, this.errorNear(cell));
		} else {
			this.openNotebook(node, this.errorNear(cell));
		}
	}

	enterRoom(node, where) {
		if (!node || !node.isDir) {
			this.error(HOUSE_MSG.notEntered, where);
			return false;
		}
		if (('[1]1:' + node.path).length > HOUSE_PATH_MAX) {
			this.error(HOUSE_MSG.pathTooLong, where);
			return false;
		}
		this.cwd = node;
		this.selection.clear();
		this.scroll = 0;
		this.changed();
		return true;
	}

	// ----- The bar icons -------------------------------------------------------

	useIcon(icon) {
		const bottom = { x: 2, y: 207 };
		const top = { x: null, y: 22 };
		switch (icon.name) {
		case 'openDoor':
			if (this.cwd.parent) this.enterRoom(this.cwd.parent, top);
			break;
		case 'door': {
			// Out of the briefcase: back to the room House came from (inferred),
			// or up one room from a room inside the briefcase.
			const briefcase = this.home.child('briefcase');
			if (this.cwd !== briefcase && this.cwd.parent) {
				this.enterRoom(this.cwd.parent, top);
			} else {
				const back = this.briefcaseReturn && this.isAttached(this.briefcaseReturn) ? this.briefcaseReturn : this.home;
				this.enterRoom(back, top);
			}
			break;
		}
		case 'house':
			if (this.cwd === this.home) this.error(HOUSE_MSG.alreadyThere, top);
			else this.enterRoom(this.home, top);
			break;
		case 'key':
			this.leave();
			break;
		case 'qnx':
			this.openQnx();
			break;
		case 'briefcase':
			this.toBriefcase(top);
			break;
		case 'scissors':
			if (this.needSelection(bottom)) this.cut();
			break;
		case 'camera':
			if (this.needSelection(bottom)) {
				this.holding = { nodes: [...this.selection], cut: false };
				this.selection.clear();
				this.dirty = true;
			}
			break;
		case 'paste':
			this.paste(bottom);
			break;
		case 'glasses':
			this.search = { text: '' };
			this.mode = 'search';
			this.dirty = true;
			break;
		case 'printer':
			// No printer is attached to the simulated ICON (as in screenshot 41).
			if (this.needSelection(bottom)) this.error(HOUSE_MSG.notPrinted, bottom);
			break;
		case 'garbage':
			if (this.needSelection(bottom)) {
				for (const node of this.selection) HouseFileStore.detach(this.fs, node);
				this.selection.clear();
				this.store(bottom);
				this.changed();
			}
			break;
		case 'arrows': {
			const half = this.pointer.y < 230 ? -1 : 1;
			const max = Math.max(0, this.layout().rows - HOUSE_VISIBLE_ROWS);
			this.scroll = Math.max(0, Math.min(max, this.scroll + half * (HOUSE_VISIBLE_ROWS - 1)));
			this.dirty = true;
			break;
		}
		}
	}

	isAttached(node) {
		for (let n = node; n; n = n.parent) if (n === this.fs.root) return true;
		return false;
	}

	needSelection(where) {
		for (const node of [...this.selection]) {
			if (node.parent !== this.cwd) this.selection.delete(node);
		}
		if (this.selection.size) return true;
		this.error(HOUSE_MSG.nothingSelected, where);
		return false;
	}

	store(where) {
		if (!HouseFileStore.save(this.fs)) this.error(HOUSE_MSG.notStored, where);
	}

	cut() {
		const nodes = [...this.selection];
		for (const node of nodes) HouseFileStore.detach(this.fs, node);
		this.holding = { nodes, cut: true };
		this.selection.clear();
		this.store({ x: 2, y: 207 });
		this.changed();
	}

	paste(where) {
		if (!this.holding || !this.holding.nodes.length) return;   // invented: nothing to paste, nothing happens
		const { nodes, cut } = this.holding;
		const done = [];
		const left = [];
		for (const node of nodes) {
			const clash = this.cwd.child(node.name);
			let inside = false;
			for (let n = this.cwd; n; n = n.parent) if (n === node) inside = true;
			if (clash || inside || (!cut && !this.isAttached(node))) {
				left.push(node);
				continue;
			}
			if (cut) {
				this.cwd.add(node);
				HouseFileStore.adopt(node);
				done.push(node);
			} else {
				done.push(HouseFileStore.copyInto(this.fs, node, this.cwd));
			}
		}
		// Moved items leave the holding place; a copy can be pasted again (invented).
		if (cut) this.holding = left.length ? { nodes: left, cut } : null;
		this.selection = new Set(done);
		this.store(where);
		this.changed();
		if (left.length) {
			const all = done.length === 0;
			this.error(cut ? (all ? HOUSE_MSG.noneMoved : HOUSE_MSG.someNotMoved)
				: (all ? HOUSE_MSG.noneCopied : HOUSE_MSG.someNotCopied), where);
		}
	}

	toBriefcase(where) {
		const briefcase = this.home.child('briefcase');
		if (!briefcase || !briefcase.isDir) {
			this.error(HOUSE_MSG.needBriefcase, where);
			return;
		}
		// With nothing selected the briefcase icon just enters it (inferred).
		const chosen = [...this.selection].filter((node) => node.parent === this.cwd);
		const copies = [];
		let failed = 0;
		for (const node of chosen) {
			if (briefcase.child(node.name)) failed++;
			else copies.push(HouseFileStore.copyInto(this.fs, node, briefcase));
		}
		this.briefcaseReturn = this.cwd;
		if (copies.length) this.store(where);
		this.enterRoom(briefcase, where);
		this.selection = new Set(copies);
		if (failed) this.error(copies.length ? HOUSE_MSG.someNotCopied : HOUSE_MSG.noneCopied, where);
	}

	leave() {
		this.stop();
		if (this.options.onExit) this.options.onExit();
		else this.simulator.programManager.stop();
	}

	// ----- The QNX icon --------------------------------------------------------

	openQnx() {
		const manager = this.simulator.programManager;
		if (typeof QnxShell !== 'undefined' && QnxShell.supportsHouse) {
			this.mode = 'suspended';
			const shell = new QnxShell(this.simulator, this.user, {
				cwd: this.cwd.path,
				banner: true,
				editor: !!this.editor,
				french: !!(this.editor && this.editor.french),
				onExit: () => {
					manager.currentProgram = this;
					// The shell may have changed this room or removed it.
					if (!this.isAttached(this.cwd)) this.cwd = this.home;
					this.mode = this.editor ? 'editor' : 'room';
					this.changed();
					this.pointerDirty = true;
				}
			});
			manager.currentProgram = shell;
			shell.start();
			return;
		}
		this.mode = 'qnx';
		this.dirty = true;
	}

	renderQnxPlaceholder() {
		this.inverseText('=====  To return from QNX enter <CTRL> d  =====', 0, 0, 640);
		this.text('The QNX command line is not available from House yet.', 0, 20);
		this.text('$', 0, 30);
	}

	// ----- Notebooks (programs/house-editor.js) --------------------------------

	openNotebook(node, where) {
		if (!HouseEditor.canEdit(node)) {
			this.error(HOUSE_MSG.notShown, where);
			return;
		}
		this.mode = 'editor';
		this.dirty = true;
		this.editor = new HouseEditor(this, node, () => {
			this.editor = null;
			if (!this.isAttached(this.cwd)) this.cwd = this.home;
			this.hoverKey = null;
			this.mode = 'room';
			this.changed();
		});
	}

	// The QNX command edit: the editor alone, on a notebook that may not
	// exist yet (it is made when saved).
	// Seen on 4.10.05: the name shown is the path as typed (empty with no
	// file); a directory opens as an empty notebook and a program as its
	// bytes, and neither can be saved; nor can anything by user icon.
	editFromShell(path) {
		const node = path ? this.fs.lookup(path, this.cwd) : null;
		const shown = node && !node.isDir ? node : { name: '', data: '' };
		this.mode = 'editor';
		this.editor = new HouseEditor(this, shown, () => {
			this.editor = null;
			this.leave();
		});
		this.editor.note.name = path || '';
		this.editor.readOnly = this.user !== 'root' || !!(node && (node.isDir || node.partial));
		this.editor.fromShell = true;
	}

	// ----- Typing --------------------------------------------------------------

	keyPress(event) {
		this.tick();   // act where the pointer is now, not at the last frame
		const key = event.key;
		const printable = key.length === 1 && !event.ctrlKey && !event.altKey && !event.metaKey;
		if (this.mode === 'qnx') {
			if (event.ctrlKey && (key === 'd' || key === 'D')) {
				event.preventDefault?.();
				this.mode = 'room';
				this.dirty = true;
			}
			return;
		}
		if (this.mode === 'namebox' || this.mode === 'search') {
			const box = this.mode === 'namebox' ? this.nameBox : this.search;
			if (key === 'Enter') {
				event.preventDefault?.();
				if (this.mode === 'namebox') this.finishName();
				else this.finishSearch();
			} else if (key === 'Backspace' || key === 'Delete' || key === 'Rubout') {
				event.preventDefault?.();
				box.text = box.text.slice(0, -1);
				this.dirty = true;
			} else if (key === 'Escape') {
				// Esc is taken as a character (confirmed, screenshots 06-07).
				event.preventDefault?.();
				box.text += '\x1B';
				this.dirty = true;
			} else if (printable && box.text.length < 66) {
				event.preventDefault?.();
				box.text += key;
				this.dirty = true;
			}
			return;
		}
		// Invented: the arrow keys move the pointer a character at a time. They
		// work while ACTION is held too (F13/F14 on a real keyboard), so a pop-up
		// line can be chosen or a name rolled over without a mouse.
		const move = { ArrowLeft: [-8, 0], ArrowRight: [8, 0], ArrowUp: [0, -10], ArrowDown: [0, 10] }[key];
		if (move && (this.mode === 'room' || this.mode === 'popup')) {
			event.preventDefault?.();
			this.simulator.cursorX = Math.max(0, Math.min(639, this.pointer.x + move[0]));
			this.simulator.cursorY = Math.max(0, Math.min(479, (this.pointer.y + move[1]) * 2 + 1));
			this.tick();
			return;
		}
		if (this.mode !== 'room' || this.held.size) return;
		if (!printable) return;
		// Typing beside the blank door or blank notebook names a new one (confirmed);
		// typing over an item's name renames it (invented).
		const cell = this.cellAt(this.pointer.x, this.pointer.y);
		if (!cell) return;
		if (!cell.node && cell.kind === 'room' && this.inBriefcase) {
			event.preventDefault?.();
			this.error(HOUSE_MSG.noRoomInBriefcase, { x: 2, y: this.rowTop(cell.row) - 2 });
			return;
		}
		if (cell.node && cell.part !== 'name') return;
		event.preventDefault?.();
		this.nameBox = { cell, text: key === ' ' && !cell.node ? ' ' : key };
		this.mode = 'namebox';
		this.dirty = true;
	}

	nameBoxRect() {
		const nb = this.nameBox;
		const title = nb.cell.kind === 'room' ? ' new room name' : ' new notebook name';
		// Measured: 16 characters wide, or the title and a space, or the text.
		const chars = Math.max(HOUSE_NAME_MAX, title.length + 1, nb.text.length);
		const x = nb.cell.col * HOUSE_COL + 4;
		const y = Math.max(0, this.rowTop(nb.cell.row) - 11);
		return { x, y, w: chars * 8 + 8, h: 24 };
	}

	searchRect() {
		return { x: 4, y: 208, w: 568, h: 24 };
	}

	boxRect() {
		return this.mode === 'namebox' ? this.nameBoxRect() : this.searchRect();
	}

	renderNameBox() {
		const r = this.nameBoxRect();
		this.rect(r.x, r.y, r.w, r.h, HOUSE_BG);
		this.frame2(r.x, r.y, r.w, r.h);
		const title = this.nameBox.cell.kind === 'room' ? ' new room name' : ' new notebook name';
		this.inverseText(title, r.x + 4, r.y + 2, r.w - 8);
		this.text(this.nameBox.text, r.x + 4, r.y + 12);
	}

	renderSearch() {
		const r = this.searchRect();
		this.rect(r.x, r.y, r.w, r.h, HOUSE_BG);
		this.frame2(r.x, r.y, r.w, r.h);
		this.inverseText('search for:', 240, r.y + 2);
		this.text('col', 496, r.y + 2);
		this.text(String(this.search.text.length + 1).padStart(3), 528, r.y + 2);
		this.text(this.search.text, 8, r.y + 12);
	}

	finishName() {
		const { cell, text } = this.nameBox;
		const where = { x: 2, y: this.nameBoxRect().y + 9 };
		this.mode = 'room';
		this.dirty = true;
		if (cell.node) {
			this.rename(cell.node, text, where);
			return;
		}
		const room = cell.kind === 'room';
		const notMade = room ? HOUSE_MSG.roomNotMade : HOUSE_MSG.notebookNotMade;
		if (!houseValidName(text)) {
			this.error(notMade, where);
			return;
		}
		if (this.cwd.child(text)) {
			this.error(HOUSE_MSG.duplicate, where);
			return;
		}
		HouseFileStore.makeNode(this.fs, this.cwd, text, room);
		this.store(where);
		this.changed();
	}

	rename(node, name, where) {
		if (!houseValidName(name) || this.cwd.child(name) || node.parent !== this.cwd) {
			this.error(this.cwd.child(name) && name !== node.name ? HOUSE_MSG.duplicate : HOUSE_MSG.notRenamed, where);
			return;
		}
		HouseFileStore.detach(this.fs, node);
		node.name = name;
		this.cwd.add(node);
		HouseFileStore.adopt(node);
		this.store(where);
		this.changed();
	}

	finishSearch() {
		const pattern = this.search.text;
		const where = { x: 2, y: 207 };
		this.mode = 'room';
		this.dirty = true;
		// Inferred: * any characters, ? one character; notebooks only.
		const source = '^' + pattern.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$';
		const re = new RegExp(source);
		const found = pattern ? (this.cwd.children || []).filter((c) => !c.isDir && re.test(c.name)) : [];
		if (!found.length) {
			this.error(HOUSE_MSG.noMatch, where);
			return;
		}
		this.selection = new Set(found);
	}

	// ----- Errors --------------------------------------------------------------

	error(message, where = { x: 2, y: 207 }) {
		// Measured: the box is at least as wide as the first line; a longer
		// message widens it (screenshots 07 and 10).
		const lines = [' Error - Tap an ACTION key to continue', ' ' + message];
		const inner = Math.max(316, (lines[1].length + 1) * 8 + 4);
		const w = inner + 8;
		// Measured: centred on the pointer across, kept on the screen (screenshots
		// 07, 30, 35, 41); up and down, beside the item or bar involved.
		const x = Math.max(2, Math.min(638 - w, Math.round(this.pointer.x - w / 2)));
		const y = Math.max(0, Math.min(240 - 26, where.y));
		this.errorBox = { lines, x, y, w, inner };
		this.mode = 'error';
		this.popup = null;
		this.dirty = true;
	}

	errorNear(cell) {
		return { x: Math.round(this.pointer.x - 160), y: this.rowTop(cell.row) - 2 };
	}

	renderError() {
		const e = this.errorBox;
		this.rect(e.x, e.y, e.w, 26, HOUSE_BG);
		this.frame2(e.x, e.y, e.w, 26);
		const ix = e.x + 4;
		this.frame2(ix, e.y + 2, e.inner, 22);
		this.rect(ix, e.y + 2, 314, 11, HOUSE_FG);
		this.text(e.lines[0], ix + 2, e.y + 3, HOUSE_BG);
		this.text(e.lines[1], ix + 2, e.y + 13);
	}
}

window.HouseProgram = HouseProgram;
window.HouseFileStore = HouseFileStore;
window.ICON_PROGRAMS = window.ICON_PROGRAMS || {};
window.ICON_PROGRAMS[11] = HouseProgram;

// The control panel's "Reset House Files" button.
document.addEventListener('DOMContentLoaded', () => {
	const button = document.getElementById('house-reset-button');
	if (!button) return;
	button.addEventListener('click', () => {
		const running = window.programManager && window.programManager.currentProgram;
		if (running instanceof HouseProgram) {
			alert('Leave House first (the key icon), then reset its files.');
			return;
		}
		if (!confirm('Remove every room and notebook made, moved or deleted in House on this computer?')) return;
		HouseFileStore.reset();
		button.blur();
	});
});
