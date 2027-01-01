// install_dos_pgm: installs an MS-DOS application on the network (/util/install_dos_pgm 1.2).
//
// Started from the QNX shell (programs/qnx-shell.js). Laid out as recorded in
// icon-emu (4.10.05) on the archived network disk: the work disk questions,
// the main screen with its application and fileserver lists, the node and
// drive boxes, the help windows (the disk's /help/install_dos_pgm files),
// Reset, Quit, and the pages Perform goes through up to its summary. The
// words are those in the binary and in /dos/install. The applications are
// the disk's /dos/install files, by their names.
//
// Not recorded, and so inferred from the binary's text: what Perform does
// on the summary page. The real program would start DFS on the fileserver,
// make the pseudo-disk and ask for the application's diskettes; this one
// says the DFS warning, then asks for the first diskette and finds none, as
// a workstation with no diskette in its drive would.
//
// Coordinates are the ICON's 640 x 240; each ICON row is two canvas rows.

const IDP_FG = '#FFFFFF';
const IDP_BG = '#000000';

// The pointer: an arrow (measured on 4.10.05). Its hot spot is the tip.
const IDP_ARROW = [
	'#', '###', '#####', '#######', '#########', '###########', '#############', '########',
	'###..####', '##....####', '#......####', '........####', '.........####', '..........####',
	'...........####', '............####'
];

// The workstation types, in the install files' order, and as listed.
// The watch shown while it works (as recorded); its middle is the hot spot.
const IDP_WATCH = [
	'....##########....', '....##########....', '....##########....', '....##########....',
	'..##############..', '###............###', '##.......#......##', '##.......#......##',
	'##.......#......##', '##...#####......##', '##..............##', '###............###',
	'..##############..', '....##########....', '....##########....', '....##########....',
	'....##########....'
];

const IDP_TYPES = ['512 Kbyte ICON', '1 Mbyte ICON', 'ICON2',
	'Netcard Workstation with Unisys keyboard', 'Netcard Workstation with ICON2 keyboard'];

const IDP_OVAL = [
	'.....#######.....', '..###.......###..', '.#.............#.', '#...............#', '#...............#',
	'#...............#', '.#.............#.', '..###.......###..', '.....#######.....'
];
const IDP_OVAL_ON = [
	'.....#######.....', '..###.......###..', '.#....#####....#.', '#....#.###.#....#', '#...#.#.#.#.#...#',
	'#....#.###.#....#', '.#....#####....#.', '..###.......###..', '.....#######.....'
];

class InstallDosProgram extends Program {
	// The screen is drawn in white and black, then given the shell's colours
	// (set_colour; white on dark blue to begin with), as the ICON's two-colour
	// screen shows it.
	recolour() {
		const shell = this.options && this.options.shell;
		const fg = shell && shell.foreground ? shell.foreground : '#FFFFFF';
		const bg = this.blackout ? '#000000' : shell && shell.background ? shell.background : '#000000';
		if (fg.toUpperCase() === '#FFFFFF' && bg === '#000000') return;
		const rgb = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
		const [f, b] = [rgb(fg), rgb(bg)];
		const image = this.ctx.getImageData(0, 0, 640, 480);
		const d = image.data;
		for (let i = 0; i < d.length; i += 4) {
			const c = d[i] > 127 ? f : b;
			d[i] = c[0];
			d[i + 1] = c[1];
			d[i + 2] = c[2];
		}
		this.ctx.putImageData(image, 0, 0);
	}

	// options: fs (the QNX tree), shell, onExit(text) (back to the shell,
	// with what it prints).
	constructor(simulator, options = {}) {
		super(simulator);
		this.options = options;
		this.fs = options.fs;
		this.alive = true;
		this.pointer = { x: 320, y: 120 };
		this.held = new Set();
		this.modal = null;
		this.std = null;
		this.icons = this.readIcons();
		this.apps = this.readApps();
		this.workSize = this.readWorkSize();
		this.reset();
		this.workDiskQuestion();
	}

	get screenClicksAreAction() {
		return true;
	}

	async start() {
		const read = async (file) => {
			try {
				return await HouseProgram.readFont(file);
			} catch (error) {
				return null;
			}
		};
		if (typeof HouseProgram === 'function') this.std = await read('fonts/icon-standard.bin');
		// The help window's up, down and door pictures are kept inside the
		// program itself (three 100-byte records); a copy of them is served
		// with House's icons. Without it, the disk's own arrows and door.
		try {
			const response = await fetch('icons/install_dos_pgm.icons');
			if (response.ok) {
				const bytes = new Uint8Array(await response.arrayBuffer());
				const data = String.fromCharCode(...bytes);
				const [up, down, door] = [0, 1, 2].map((i) => this.decodeIcon(data, i * 100));
				if (up && down && door) Object.assign(this.icons, { helpUp: up, helpDown: down, door });
			}
		} catch (error) {
			// keep the disk's
		}
		this.loop();
	}

	stop() {
		this.alive = false;
		if (this.timer) clearTimeout(this.timer);
		if (this.raf) cancelAnimationFrame(this.raf);
	}

	loop() {
		if (!this.alive) return;
		this.track();
		this.render();
		this.recolour();
		this.raf = requestAnimationFrame(() => this.loop());
	}

	// ----- The disk ---------------------------------------------------------

	node(path) {
		return this.fs && this.fs.lookup(path, this.fs.root);
	}

	// The icons: down and up arrows and the check mark, from /icons/INSTALL.icons;
	// the help window's from /icons/arrow_up, arrow_down and door.
	readIcons() {
		const data = (path) => {
			const n = this.node(path);
			return n && !n.isDir ? n.data : null;
		};
		const install = data('/icons/INSTALL.icons');
		const icon = (d, i = 0) => this.decodeIcon(d, i * 148 + 48);
		return {
			down: icon(install, 0), up: icon(install, 1), check: icon(install, 2),
			helpUp: icon(data('/icons/arrow_up')), helpDown: icon(data('/icons/arrow_down')),
			door: icon(data('/icons/door'))
		};
	}

	// 40 x 20, five bytes a row, the bottom row first, the lowest bit leftmost.
	decodeIcon(data, at) {
		if (!data || data.length < at + 100) return null;
		const rows = [];
		for (let y = 0; y < 20; y++) {
			const row = [];
			for (let x = 0; x < 40; x++) row.push(data.charCodeAt(at + y * 5 + (x >> 3)) >> (x & 7) & 1);
			rows.push(row);
		}
		return rows.reverse();
	}

	// Each /dos/install file: its numbered fields, the lines after each.
	readApps() {
		const dir = this.node('/dos/install');
		const apps = [];
		if (dir && dir.isDir) {
			for (const child of dir.children || []) {
				if (child.isDir || !child.data) continue;
				const fields = {};
				let at = null;
				for (const line of child.data.split('\x1E')) {
					const m = line.match(/^<(\d+)>\s*([^:]*):?\s*(.*)$/);
					if (m && !/^\s/.test(line)) {
						at = Number(m[1]);
						fields[at] = { value: m[3].trim(), lines: [] };
					} else if (at !== null) {
						fields[at].lines.push(line);
					}
				}
				if (!fields[1] || !fields[1].value) continue;
				const sub = (n) => {
					const out = [];
					for (const line of (fields[n] || { lines: [] }).lines) {
						const m = line.match(/^\s*<(\d)>[^:]*:\s*(.*)$/);
						if (m) out[Number(m[1])] = m[2].trim();
					}
					return out;
				};
				const names = sub(3);
				apps.push({
					file: child.name, name: fields[1].value,
					types: IDP_TYPES.map((_, i) => !!names[i]),
					cd: !!(fields[19] && fields[19].value),
					licence: !!(fields[21] && /^y/i.test(fields[21].value)),
					disks: ((fields[6] || { lines: [] }).lines.map((l) => (l.match(/^\s*<\d+>\s*(.*)$/) || [])[1]).filter(Boolean))
				});
			}
		}
		apps.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
		apps.push({ name: 'Other', other: true, types: IDP_TYPES.map(() => true), cd: false, licence: false, disks: [] });
		return apps;
	}

	// The default work disk's size in K: /dos/work.ph is that and 1K more
	// (100K is 103,424 bytes; 200K made 205,824; seen on 4.10.05).
	readWorkSize() {
		const n = this.node('/dos/work.ph');
		return n && n.size ? Math.round(n.size / 1024) - 1 : 100;
	}

	writeWorkSize(k) {
		const n = this.node('/dos/work.ph');
		if (n) {
			n.size = (k + 1) * 1024;
			n.blocks = n.size / 512 + 1;   // as the disk's own 100K one has (203)
			n.date = QnxFileSystem.now(typeof QnxShell !== 'undefined' ? QnxShell.clockOffset || 0 : 0);   // (as recorded)
			if (this.fs.changed) this.fs.changed(n);
			if (this.fs.keep) this.fs.keep();
		}
		this.workSize = k;
	}

	// ----- Drawing ---------------------------------------------------------

	rect(x, y, w, h, color = IDP_FG) {
		this.ctx.fillStyle = color;
		this.ctx.fillRect(x, y * 2, w, h * 2);
	}

	frame(x, y, w, h, color = IDP_FG) {
		this.rect(x, y, w, 1, color);
		this.rect(x, y + h - 1, w, 1, color);
		this.rect(x, y, 1, h, color);
		this.rect(x + w - 1, y, 1, h, color);
	}

	// Text in 8 x 10 cells, the cell's top left at x, y. Without the disk's
	// font, the simulator's own.
	// Bold is the standard font drawn twice, a pixel apart (as recorded).
	text(string, x, y, { bold = false, color = IDP_FG, underline = false } = {}) {
		const font = this.std;
		if (bold) this.text(string, x + 1, y, { color, underline });
		if (bold && underline) underline = false;   // under the bold text, a pixel right
		if (!font) {
			this.simulator.font.drawText80(string, x, y * 2, color);
		} else {
			this.ctx.fillStyle = color;
			let cx = x;
			for (const ch of string) {
				const rows = font.get(ch);
				if (rows) {
					rows.forEach((bits, r) => {
						for (let c = 0; c < 8; c++) if (bits >> (7 - c) & 1) this.ctx.fillRect(cx + c, (y + r) * 2, 1, 2);
					});
				}
				cx += 8;
			}
		}
		if (underline) this.rect(x, y + 9, string.length * 8, 1, color);
	}

	// A help line or a summary line: \b turns bold on and off, \u underlines
	// the rest of the line, \i is italic (drawn upright).
	markup(line, x, y) {
		let bold = false;
		let underline = false;
		let cx = x;
		const parts = line.split(/(\\[buiB])/);
		for (const part of parts) {
			if (part === '\\b' || part === '\\B') bold = !bold;
			else if (part === '\\u') underline = !underline;
			else if (part === '\\i') continue;   // italic: drawn upright here
			else if (part) {
				// Bold here is drawn a pixel left as well as at its place (as recorded).
				this.text(part, bold ? cx - 1 : cx, y, { bold, underline });
				cx += part.length * 8;
			}
		}
	}

	bitmap(rows, x, y, color = IDP_FG) {
		if (!rows) return;
		this.ctx.fillStyle = color;
		rows.forEach((row, dy) => [...row].forEach((on, dx) => {
			if (on === 1 || on === '#') this.ctx.fillRect(x + dx, (y + dy) * 2, 1, 2);
		}));
	}

	// The box style: two lines, a gap, one line (measured).
	box(x, y, w, h) {
		this.rect(x, y, w, h, IDP_BG);
		this.rect(x, y, w, 2);
		this.rect(x, y + h - 2, w, 2);
		this.rect(x, y, 2, h);
		this.rect(x + w - 2, y, 2, h);
		this.frame(x + 3, y + 3, w - 6, h - 6);
	}

	title(text) {
		this.text(text, Math.floor((639 - text.length * 8) / 2), 1, { bold: true });
		this.rect(0, 13, 640, 1);
	}

	// ----- Screens ----------------------------------------------------------

	reset() {
		this.screen = 'main';
		this.view = 'apps';
		this.appPage = 0;
		this.choice = {
			app: null, src: 1, srcDrive: 2, dest: null, destDrive: null,
			types: new Set(), printer: { node: 1, port: 'parallel' }, cdNodes: '', licence: '',
			other: null
		};
	}

	workDiskQuestion() {
		this.screen = 'workdisk';
		this.ask([`The default student work disk size is ${this.workSize}K.`, 'Do you wish to change it?'],
			[{ label: 'No', run: () => this.toMain() }, { label: 'Yes', run: () => this.workDiskInfo() }], 0);
	}

	workDiskInfo() {
		this.screen = 'workinfo';
		this.entry('Work disk size ?', 238, 131, (text) => {
			const n = /^\d+$/.test(text.trim()) ? Number(text) : NaN;
			if (n >= 32 && n <= 1000) {
				this.writeWorkSize(n);
				this.toMain();
				this.movePointer(320, 142);   // (as recorded)
				return;
			}
			// The page behind is cleared (as recorded).
			this.screen = 'workerr';
			this.ask(['The value must be between 32 and 1000.', 'Do you wish to create a new default user work disk ?', ''],
				[{ label: 'No', run: () => this.toMain() }, { label: 'Yes', run: () => this.workDiskInfo() }], 1);
		}, { fixed: true });
	}

	toMain() {
		this.modal = null;
		this.screen = 'main';
	}

	get titleText() {
		switch (this.screen) {
		case 'workdisk':
		case 'workinfo':
		case 'workerr':
			return "Set the Students' Work Disk Size";
		case 'main':
			return this.view === 'apps' ? 'Choose an application to install' : 'Choose a destination fileserver';
		case 'summary':
			return 'Select PERFORM to install, RESET to clear these choices, or QUIT to exit';
		case 'other':
			return 'Enter specific information about the application.';
		default:
			return `Installing "${this.choice.app.name.slice(0, 44)}" on node ${this.choice.dest}, drive ${this.choice.destDrive}`;
		}
	}

	// ----- Layout: what is on the screen, for drawing and for presses --------

	// Areas: { x, y, w, h, press, help, hover }.
	areas() {
		const list = [];
		const add = (a) => list.push(a);
		if (this.screen === 'main') {
			this.fieldAreas(add);
			add({ x: 0, y: 31, w: 640, h: 10, help: 'default' });
			if (this.view === 'apps') this.appAreas(add);
			else this.fsAreas(add);
		}
		if (this.screen === 'main' || this.screen === 'summary' || this.pageScreen) this.buttonAreas(add);
		return list;
	}

	get pageScreen() {
		return ['ws', 'printer', 'cdrom', 'licence', 'other'].includes(this.screen);
	}

	fieldAreas(add) {
		const c = this.choice;
		const fields = [
			{ label: 'Source node:', lx: 0, x: 103, value: c.src, help: 'source_change', edit: () => this.editNode('src') },
			{ label: 'Diskette drive:', lx: 149, x: 273, value: c.srcDrive, help: 'source_change', edit: () => this.editDrive('srcDrive') },
			{ label: 'Destination node:', lx: 330, x: 472, value: c.dest, help: 'dest_change', edit: () => this.editNode('dest') },
			{ label: 'Drive:', lx: 520, x: 577, value: c.destDrive, help: 'dest_change', edit: () => this.editDrive('destDrive') }
		];
		for (const f of fields) add({ x: f.x, y: 16, w: 37, h: 12, field: f, help: f.help, press: f.edit });
	}

	appAreas(add) {
		const start = this.appPage * 13;
		this.apps.slice(start, start + 13).forEach((app, i) => {
			add({ x: 0, y: 56 + i * 12, w: 640, h: 11, row: app.name, chosen: this.choice.app === app, help: 'appl_list',
				press: () => this.chooseApp(app) });
		});
		if (start + 13 < this.apps.length) add({ x: 5, y: 220, w: 40, h: 20, icon: 'down', help: 'scrolling', press: () => { this.appPage++; } });
		if (this.appPage > 0) add({ x: 45, y: 220, w: 40, h: 20, icon: 'up', help: 'scrolling', press: () => { this.appPage--; } });
	}

	fsAreas(add) {
		const chosen = this.choice.dest === 1;
		add({ x: 0, y: 56, w: 640, h: 11, row: ' ' + '       -        ' + '  ' + 'network' + '        ' + '001' + '           ' + '1',
			chosen, help: chosen ? 'default' : 'fs_list', press: () => { this.choice.dest = 1; this.choice.destDrive = 1; } });
	}

	buttonAreas(add) {
		const buttons = [];
		if (this.screen === 'main') {
			buttons.push({ label: 'Applications', x: 108, w: 102, left: 4, help: 'about_appl', press: () => { this.view = 'apps'; this.appPage = 0; } });
			buttons.push({ label: 'Fileservers', x: 218, w: 102, left: 4, help: 'about_fs', press: () => { this.view = 'fs'; } });
		}
		buttons.push({ label: 'Help', x: 364, w: 42, help: 'default', press: () => this.openHelp('default') });
		buttons.push({ label: 'Reset', x: 415, w: 50, help: 'reset', press: () => this.reset() });
		buttons.push({ label: 'Perform', x: 474, w: 66, help: 'install', press: () => this.perform() });
		buttons.push({ label: 'Quit', x: 549, w: 42, help: 'quit', press: () => this.quit() });
		for (const b of buttons) add({ left: 3, ...b, y: 222, h: 14, button: true });
	}

	// ----- Rendering --------------------------------------------------------

	render() {
		const ctx = this.ctx;
		ctx.fillStyle = IDP_BG;
		ctx.fillRect(0, 0, 640, 480);
		this.title(this.titleText);
		const hover = this.modal ? null : this.areaAt(this.pointer.x, this.pointer.y);
		// A screen drawn afresh: a button already under the pointer is inverse
		// but not bold until the pointer moves (as recorded).
		const shown = this.screen + ' ' + this.view;
		if (shown !== this.shown) {
			if (this.shown !== undefined) this.fresh = false;
			this.shown = shown;
			this.still = { ...this.pointer };
		} else if (this.still && (this.still.x !== this.pointer.x || this.still.y !== this.pointer.y)) {
			this.still = null;
		}
		if (this.screen === 'workinfo') this.renderWorkInfo();
		if (this.screen === 'main') this.renderMain(hover);
		if (this.screen === 'summary') this.renderSummary();
		if (this.screen === 'main' || this.screen === 'summary' || this.pageScreen) {
			this.rect(0, 218, 640, 1);
			for (const a of this.areas()) {
				if (a.button) {
					const on = !!hover && hover.label === a.label;
					// The bottom buttons' labels are never bold (as recorded).
					this.renderButton(a.label, a.x, a.y, a.w, a.h, on, a.left, false);
				}
				if (a.icon) this.bitmap(this.icons[a.icon], a.x, a.y);
			}
		}
		if (this.pageScreen) this.renderPage();
		if (this.modal) this.renderModal();
		this.renderPointer();
	}

	// A button; its text `left` from its left edge, else in the middle.
	renderButton(label, x, y, w, h, inverse, left = null, bold = inverse) {
		if (inverse) this.rect(x, y, w, h);
		else this.frame(x, y, w, h);
		const tx = x + (left === null ? Math.floor((w - label.length * 8) / 2) : left);
		this.text(label, tx, y + Math.floor((h - 10) / 2) + (h > 12 ? 1 : 0), { color: inverse ? IDP_BG : IDP_FG, bold });
	}

	renderWorkInfo() {
		this.text('This work disk is for all applications each student will use.', 50, 27);
		this.text("It will be copied to each student's directory.", 50, 51);
		this.text('Calculate a disk size large enough to accommodate all your applications.', 50, 75);
		this.text('For more information, read the QDOS Implementation Guide.', 50, 111);
	}

	renderMain(hover) {
		const c = this.choice;
		for (const a of this.areas()) {
			if (a.field) {
				this.text(a.field.label, a.field.lx, 17);
				const on = !!hover && hover.field && hover.field.label === a.field.label;
				if (on) this.rect(a.x, a.y, a.w, a.h);
				else this.frame(a.x, a.y, a.w, a.h);
				const color = on ? IDP_BG : IDP_FG;
				// A number is printed three wide; no number is a '?' (as recorded).
				if (a.field.value === null) this.text('?', a.x + 8, 17, { bold: true, color });
				else this.text(String(a.field.value).padStart(3), a.x, 17, { bold: true, color });
			}
		}
		this.text('Application Name: ', 0, 31);
		// ("none selected" stands two pixels left of a name; as recorded.)
		// At 145 just after it is chosen, at 143 once the screen is redrawn (as recorded).
		if (c.app) this.text(c.app.name, this.fresh ? 145 : 143, 31, { bold: true });
		else this.text('none selected', 143, 31, { bold: true });
		if (this.view === 'apps') {
			this.text('DOS Application Name', 219, 45, { bold: true, underline: true });
		} else {
			this.text('Node Name', 49, 45, { bold: true, underline: true });
			this.text('Node Type', 169, 45, { bold: true, underline: true });
			this.text('Node Number', 269, 45, { bold: true, underline: true });
			this.text('Drive', 389, 45, { bold: true, underline: true });
		}
		for (const a of this.areas()) {
			if (a.row === undefined) continue;
			if (a.chosen) this.rect(a.x, a.y, a.w, a.h);
			else if (hover && hover.row === a.row) this.frame(a.x, a.y, a.w, a.h);
			this.text(a.row, 20, a.y + 1, { color: a.chosen ? IDP_BG : IDP_FG });
		}
	}

	renderSummary() {
		const c = this.choice;
		const lines = ['\\uYou have chosen the following:', '', `Application to install: ${c.app.name}`,
			`Will be installed on drive ${c.destDrive} of node ${c.dest}`,
			`The diskette drive to copy from will be drive ${c.srcDrive} on node ${c.src}`,
			'The following types of workstation will be supported:'];
		lines.forEach((line, i) => this.markup(line, 40, 27 + i * 12));
		IDP_TYPES.forEach((name, i) => {
			if (c.types.has(i)) {
				const n = [...c.types].sort().indexOf(i);
				this.text(name, 80, 99 + n * 12);
			}
		});
		const tail = [];
		// The printer always takes two lines (as recorded).
		if (c.printer) tail.push(`The assigned printer is type ${c.printer.port} on node ${c.printer.node}`, '');
		else tail.push('There is no assigned printer.  If you want to use a printer, ', '    you will have to re-install the application.');
		if (c.app.cd) tail.push('CDROM drives are on nodes ' + c.cdNodes);
		if (c.app.licence) tail.push(`Licensed for ${c.licence} workstations`);
		tail.forEach((line, i) => this.text(line, 40, 171 + i * 12));
	}

	// The pointer: the arrow in white, with a black edge two pixels out to
	// each side and one row above and below (worked out from the recordings).
	renderPointer() {
		const { x, y } = this.pointer;
		if (this.busy) {
			IDP_WATCH.forEach((row, dy) => {
				const l = row.indexOf('#');
				const r = row.lastIndexOf('#');
				this.rect(x - 9 + l, y - 8 + dy, r - l + 1, 1, IDP_BG);
				for (let dx = 0; dx < row.length; dx++) if (row[dx] === '#') this.rect(x - 9 + dx, y - 8 + dy, 1, 1);
			});
			return;
		}
		const edge = [];
		IDP_ARROW.forEach((row, dy) => {
			for (let dx = 0; dx < row.length; dx++) {
				if (row[dx] !== '#') continue;
				edge.push([dx - 2, dy, 5], [dx - 2, dy - 1, 4], [dx - 2, dy + 1, 4]);
			}
		});
		for (const [dx, dy, w] of edge) this.rect(x + dx, y + dy, w, 1, IDP_BG);
		IDP_ARROW.forEach((row, dy) => {
			for (let dx = 0; dx < row.length; dx++) if (row[dx] === '#') this.rect(x + dx, y + dy, 1, 1);
		});
	}

	// ----- Modal boxes -------------------------------------------------------

	// A message box, centred on (320, 120), with buttons along its bottom
	// right; `focus` is the button the pointer is put on.
	ask(lines, buttons, focus = buttons.length - 1) {
		const longest = Math.max(...lines.map((l) => l.length));
		const w = longest * 8 + 32;
		const h = 48 + lines.length * 10;
		const x = 320 - Math.floor(w / 2);
		const y = 120 - Math.floor(h / 2);
		let bx = x + w - 12;
		const placed = [];
		for (let i = buttons.length - 1; i >= 0; i--) {
			const bw = buttons[i].label.length * 8 + 16;
			bx -= bw;
			placed[i] = { ...buttons[i], x: bx, y: y + h - 24, w: bw, h: 12 };
			bx -= 8;
		}
		this.modal = { kind: 'box', lines, x, y, w, h, buttons: placed };
		// The pointer goes 16 pixels into OK and 24 into the others (as recorded).
		const b = placed[focus];
		this.movePointer(b.x + (b.label === 'OK' ? 16 : 24), b.y + 9);
	}

	// One message and OK.
	tell(lines, then = () => {}) {
		this.ask(Array.isArray(lines) ? lines : [lines], [{ label: 'OK', run: then }], 0);
	}

	// A box for typing: 164 x 24, an inverse title, the text under it; it
	// opens round the pointer, which goes to its bottom left (as recorded).
	entry(title, x, y, then, { fixed = false, titleX = null, w = 164, fill = false } = {}) {
		x = Math.max(0, Math.min(640 - w, x));
		y = Math.max(0, Math.min(240 - 24, y));
		this.modal = { kind: 'entry', title, x, y, w, h: 24, typed: '', then, fixed, titleX, fill };
		this.movePointer(x + 2, y + 21);
	}

	// An entry box round the pointer: centred across it, its top `dy` above.
	entryAt(title, then, options = {}) {
		const w = options.w || 164;
		// The pointer lands 10 rows below the press (as recorded).
		const dy = options.dy !== undefined ? options.dy : 11;
		const back = { ...this.pointer };
		this.entry(title, this.pointer.x - Math.floor(w / 2) + (options.dx || 0), this.pointer.y - dy, then, options);
		this.modal.back = back;
		if (options.typed) {
			this.modal.typed = options.typed;
			this.modal.old = true;
			this.movePointer(this.pointer.x + 8 * options.typed.length, this.pointer.y);
		}
	}

	renderModal() {
		const m = this.modal;
		if (m.kind === 'box') {
			this.box(m.x, m.y, m.w, m.h);
			m.lines.forEach((line, i) => this.text(line, m.x + 12, m.y + 14 + i * 10));
			for (const b of m.buttons) {
				const on = this.inside(b, this.pointer.x, this.pointer.y);
				this.renderButton(b.label, b.x, b.y, b.w, b.h, on, on ? 7 : 8);   // (as recorded)
			}
		} else if (m.kind === 'entry') {
			this.rect(m.x, m.y, m.w, m.h, IDP_BG);
			this.frame(m.x, m.y, m.w, m.h);
			const tw = m.title.length * 8;
			const tx = m.x + (m.titleX !== null ? m.titleX : Math.floor((m.w - tw) / 2));
			// On the Other form the title's bar fills the box (as recorded).
			if (m.fill) this.rect(m.x + 2, m.y + 2, m.w - 4, 10);
			else this.rect(tx, m.y + 2, tw, 10);
			this.text(m.title, tx, m.y + 2, { color: IDP_BG });
			this.text(m.typed, m.x + 2, m.y + 12);
		} else if (m.kind === 'help') {
			this.renderHelp(m);
		}
	}

	inside(a, x, y) {
		return x >= a.x && x < a.x + a.w && y >= a.y && y < a.y + a.h;
	}

	movePointer(x, y) {
		this.simulator.cursorX = x;
		this.simulator.cursorY = y * 2;
		this.pointer = { x, y };
	}

	// The pointer stays inside an open box (seen on 4.10.05).
	track() {
		const sim = this.simulator;
		let x = Math.max(0, Math.min(639, Math.round(sim.cursorX)));
		let y = Math.max(0, Math.min(239, Math.floor(sim.cursorY / 2)));
		// On Perform's pages it stays inside the page's box (as recorded).
		const page = !this.modal && this.pageScreen ? this.pageParts().box : null;
		// On the summary it stays in the button bar (as recorded).
		const bar = !this.modal && this.screen === 'summary' ? { x: 365, y: 219, w: 275, h: 21 } : null;
		const m = this.modal || bar || (page && { x: page.x + 4, y: page.y + 4, w: page.w - 8, h: page.h - 8 });
		if (m) {
			const nx = Math.max(m.x, Math.min(m.x + m.w - 1, x));
			const ny = Math.max(m.y, Math.min(m.y + m.h - 1, y));
			if (nx !== x || ny !== y) {
				x = nx;
				y = ny;
				sim.cursorX = x;
				sim.cursorY = y * 2;
			}
		}
		this.pointer = { x, y };
	}

	areaAt(x, y) {
		return this.areas().find((a) => this.inside(a, x, y)) || null;
	}

	// ----- Help ---------------------------------------------------------------

	openHelp(name) {
		const n = this.node('/help/install_dos_pgm/' + name);
		const records = n && n.data ? n.data.split('\x1E') : ['\\bHELP', ''];
		if (records[records.length - 1] === '') records.pop();
		const back = this.modal;
		this.modal = { kind: 'help', title: records[0], lines: records.slice(1), top: 0, x: 119, y: 49, w: 402, h: 142, back };
		// The pointer goes to the down arrow, or to the door (as recorded).
		this.movePointer(this.modal.lines.length > 10 ? 460 : 500, 179);
	}

	helpIcons(m) {
		const icons = [];
		if (m.top > 0) icons.push({ name: 'helpUp', x: 400 });
		if (m.top + 10 < m.lines.length) icons.push({ name: 'helpDown', x: 440 });
		icons.push({ name: 'door', x: 480 });
		return icons;
	}

	// The help window: one line round it, a line under the title and one
	// over the footer (measured).
	renderHelp(m) {
		this.rect(m.x, m.y, m.w, m.h, IDP_BG);
		this.frame(m.x, m.y, m.w, m.h);
		this.markup(m.title, 128, 51);
		this.rect(m.x, 62, m.w, 1);
		m.lines.slice(m.top, m.top + 10).forEach((line, i) => this.markup(line, 128, 66 + i * 10));
		this.rect(m.x, 169, m.w, 1);
		const number = (n) => String(n).padStart(5);
		this.text('line' + number(m.top + 1) + '  size' + number(m.lines.length), 128, 175);
		const icons = this.helpIcons(m);
		if (icons.length > 1) this.rect(icons[0].x - 1, 170, 1, 20);   // a line left of the arrows
		for (const icon of icons) {
			const on = this.pointer.x >= icon.x && this.pointer.x < icon.x + 40 && this.pointer.y >= 170 && this.pointer.y < 190;
			if (on) this.rect(icon.x, 170, 40, 20);
			this.bitmap(this.icons[icon.name], icon.x, 170, on ? IDP_BG : IDP_FG);
		}
	}

	helpPress(m) {
		const { x, y } = this.pointer;
		if (y < 170 || y >= 190) return;
		const icon = this.helpIcons(m).find((i) => x >= i.x && x < i.x + 40);
		if (!icon) return;
		if (icon.name === 'door') this.modal = m.back || null;
		else if (icon.name === 'helpDown') m.top += 10;
		else m.top = Math.max(0, m.top - 10);
	}

	helpFor(x, y) {
		const a = this.areaAt(x, y);
		return a && a.help ? a.help : (this.screen === 'summary' ? 'copy_appl' : this.pageHelp || 'default');
	}

	// ----- Input ----------------------------------------------------------------

	isAction(event) {
		const id = event.physicalKey || this.simulator.dataKeyForCode(event.code);
		return id === 'ActionL' || id === 'ActionR' || event.key === 'ActionL' || event.key === 'ActionR';
	}

	handleInput(event) {
		if (!this.alive || this.busy) return;
		if (this.isAction(event)) {
			event.preventDefault?.();
			const id = event.physicalKey || this.simulator.dataKeyForCode(event.code) || event.key;
			if (event.repeat || this.held.has(id)) return;
			this.held.add(id);
			if (this.held.size === 1) this.press();
			return;
		}
		const id = event.physicalKey || this.simulator.dataKeyForCode(event.code);
		const key = event.key || '';
		if (key.length === 1 || key === 'Enter' || key === 'Backspace' || key === 'Escape') event.preventDefault?.();
		this.track();
		if (id === 'Help' || key === 'Help' || key === 'F1' && !event.physicalKey) {
			if (!event.repeat) this.helpKey();
			return;
		}
		if (event.ctrlKey) return;
		const m = this.modal;
		if (m && m.kind === 'entry') return this.typeInEntry(key);
		if (m && m.kind === 'box') {
			// Enter is the last button (OK, Yes) wherever the pointer is; Esc the
			// first (No, Cancel) (seen on 4.10.05).
			if (key === 'Enter') return this.closeBox(m.buttons[m.buttons.length - 1]);
			if (key === 'Escape') return this.closeBox(m.buttons[0]);
			return;
		}
		// Enter over a field opens its box (as recorded).
		if (!m && key === 'Enter') {
			const a = this.pageScreen ? null : this.areaAt(this.pointer.x, this.pointer.y);
			if (a && a.field) a.press();
			// Not on the Other form, where Enter does nothing (as recorded).
			const f = this.pageScreen && this.screen !== 'other' ? (this.pageParts().fields || []).find((g) => this.inside(g, this.pointer.x, this.pointer.y)) : null;
			if (f) f.press();
			return;
		}
		// A digit over a node or drive opens its box with that digit (seen on 4.10.05).
		if (!m && /^\d$/.test(key)) {
			const a = this.areaAt(this.pointer.x, this.pointer.y);
			if (a && a.field) {
				a.press();
				if (this.modal && this.modal.kind === 'entry') {
					this.modal.typed = key;
					this.movePointer(this.pointer.x + 8, this.pointer.y);   // as for a typed character
				}
			}
		}
	}

	handleRelease(event) {
		if (!this.isAction(event)) return;
		const id = event.physicalKey || this.simulator.dataKeyForCode(event.code) || event.key;
		this.held.delete(id);
	}

	helpKey() {
		const m = this.modal;
		if (m && m.kind === 'help') return;
		if (m && m.kind === 'box') return;
		this.openHelp(this.helpFor(this.pointer.x, this.pointer.y));
	}

	press() {
		this.track();
		const { x, y } = this.pointer;
		const m = this.modal;
		if (m) {
			if (m.kind === 'help') return this.helpPress(m);
			if (m.kind === 'box') {
				const b = m.buttons.find((b) => this.inside(b, x, y));
				if (b) this.closeBox(b);
			}
			return;
		}
		if (this.pageScreen && this.pagePress(x, y)) return;
		const a = this.areaAt(x, y);
		if (a && a.press) a.press();
	}

	closeBox(b) {
		this.modal = null;
		if (b.run) b.run();
	}

	typeInEntry(key) {
		const m = this.modal;
		if (key === 'Enter') {
			this.modal = null;
			// The pointer goes back to where the box was opened (as recorded);
			// a message box that follows places it again.
			if (m.back) this.movePointer(m.back.x, m.back.y);
			m.then(m.typed);
		} else if (key === 'Escape') {
			// Esc empties the box but leaves it open (seen on 4.10.05).
			this.movePointer(this.pointer.x - 8 * m.typed.length, this.pointer.y);
			m.typed = '';
			m.old = false;
		} else if (key === 'Backspace' || key === 'Rubout') {
			m.old = false;
			if (m.typed) this.movePointer(this.pointer.x - 8, this.pointer.y);
			m.typed = m.typed.slice(0, -1);
		} else if (key.length === 1 && m.typed.length < Math.floor((m.w - 4) / 8)) {
			// The first letter typed replaces text the box opened with (as recorded).
			if (m.old) {
				this.movePointer(this.pointer.x - 8 * m.typed.length, this.pointer.y);
				m.typed = '';
				m.old = false;
			}
			// The pointer moves along with the text (as recorded).
			m.typed += key;
			this.movePointer(this.pointer.x + 8, this.pointer.y);
		}
	}

	// ----- The main screen's fields --------------------------------------------

	editNode(which) {
		this.entryAt('Node Number ?', (text) => {
			const t = text.trim();
			if (t === '') return;
			const n = /^\d+$/.test(t) ? Number(t) : NaN;
			if (!(n >= 1 && n <= 255)) return this.tell('That is not a valid node number.');
			if (which === 'src') {
				// Only the fileserver, node 1, has a diskette drive on this network.
				if (n !== 1) return this.tell('That node does not have a floppy drive.');
				this.choice.src = n;
			} else {
				if (n === 16) return this.tell('That node does not have QDOS installed.');
				if (n !== 1) return this.tell('That is not a valid node number.');   // inferred: no such node
				this.choice.dest = n;
			}
		}, { titleX: 26, dy: 11 });   // the title where "Drive Number ?" is centred (as recorded)
	}

	editDrive(which) {
		this.entryAt('Drive Number ?', (text) => {
			const t = text.trim();
			if (t === '') return;
			const n = /^\d+$/.test(t) ? Number(t) : NaN;
			// Node 1 has hard disk 1 and diskette drive 2 (seen on 4.10.05).
			if (n !== 1 && n !== 2) return this.tell('That drive does not exist.');
			if (which === 'srcDrive') {
				if (n !== 2) return this.tell('That drive is not the correct type.');
				this.choice.srcDrive = n;
			} else {
				if (n !== 1) return this.tell('That drive is not the correct type.');   // inferred
				this.choice.destDrive = n;
			}
		}, { dy: 11 });
	}

	// Other is chosen like any application; its warning comes with Perform
	// (as recorded).
	chooseApp(app) {
		this.choice.app = app;
		this.fresh = true;
	}

	// ----- Perform's pages ----------------------------------------------------

	perform() {
		const c = this.choice;
		if (this.screen === 'summary') return this.install();
		if (this.screen !== 'main') return;
		if (c.dest === null || c.destDrive === null) return this.tell('You must choose a destination node first.');
		if (!c.app) return this.tell('You must choose an application first.');
		if (c.app.other) {
			this.ask(['The Other option cannot be used for installing', 'Applications which use the CDROM.'],
				[{ label: 'Cancel', run: () => {} }, { label: 'OK', run: () => this.otherPage() }], 1);
			return;
		}
		this.wsPage();
	}

	// Each page puts the pointer in its place (as recorded).
	toPage(screen, help, x = 320, y = 119) {
		this.screen = screen;
		this.pageHelp = help;
		this.movePointer(x, y);
	}

	wsPage() {
		this.toPage('ws', 'ws_choice');
	}

	nextAfterWs() {
		this.toPage('printer', 'pr_choice', 415, 159);
	}

	nextAfterPrinter() {
		if (this.choice.app.cd) this.toPage('cdrom', 'cd_rom_nodes');
		else this.nextAfterCd();
	}

	nextAfterCd() {
		if (this.choice.app.licence) this.toPage('licence', 'license');
		else this.toSummary();
	}

	toSummary() {
		this.toPage('summary', null, 595, 228);
	}

	backToMain() {
		this.screen = 'main';
	}

	// Each page's box and its parts, for drawing and pressing.
	pageParts() {
		const c = this.choice;
		const parts = { buttons: [] };
		const btn = (label, x, y, run) => parts.buttons.push({ label, x, y, w: label.length * 8 + 16, h: 12, run });
		switch (this.screen) {
		case 'ws':
			parts.box = { x: 36, y: 36, w: 568, h: 168 };
			parts.qy = 50;
			parts.question = 'On which types of workstation will this be run?';
			parts.ovals = IDP_TYPES.map((label, i) => ({ label, x: 122, y: 70 + i * 20, on: c.types.has(i), show: c.app.types[i],
				toggle: () => (c.types.has(i) ? c.types.delete(i) : c.types.add(i)) })).filter((o) => o.show);
			btn('CANCEL', 488, 183, () => this.backToMain());
			btn('OK', 560, 183, () => (c.types.size ? this.nextAfterWs() : this.tell('You must choose one or more workstations first.')));
			break;
		case 'printer':
			parts.box = { x: 191, y: 66, w: 258, h: 108 };
			parts.qy = 74;
			parts.labelDx = 21;
			parts.question = 'Which printer will be used?';
			parts.labels = [{ text: 'Printer Node:', x: 225, y: 100 }, { text: 'Printer Port:', x: 225, y: 120 }];
			parts.fields = [{ x: 334, y: 97, w: 37, h: 14, value: c.printer ? String(c.printer.node).padStart(3) : '', dx: 0, bold: true,
				press: () => this.entryAt('Node Number ?', (t) => {
					const n = Number(t.trim());
					if (t.trim() === '') return;
					if (!(n >= 1 && n <= 255)) return this.tell('That is not a valid node number.');
					c.printer = { ...(c.printer || { port: 'parallel' }), node: n };
				}, { titleX: 26 }) }];
			parts.ovals = [
				{ label: 'Parallel', x: 342, y: 120, on: !!c.printer && c.printer.port === 'parallel', toggle: () => { c.printer = { ...(c.printer || { node: 1 }), port: 'parallel' }; } },
				{ label: 'Serial', x: 342, y: 132, on: !!c.printer && c.printer.port === 'serial', toggle: () => { c.printer = { ...(c.printer || { node: 1 }), port: 'serial' }; } }
			];
			btn('NO PRINTER', 229, 153, () => { c.printer = null; this.nextAfterPrinter(); });
			btn('CANCEL', 333, 153, () => this.backToMain());
			btn('OK', 405, 153, () => this.nextAfterPrinter());
			break;
		case 'cdrom':
			parts.box = { x: 148, y: 56, w: 344, h: 88 };
			parts.qy = 64;
			parts.question = 'Which nodes have a CDROM drive?';
			parts.labels = [{ text: 'Nodes:', x: 168, y: 90 }];
			parts.fields = [{ x: 223, y: 87, w: 242, h: 14, value: c.cdNodes, bold: true,
				press: () => this.entryAt('Node Numbers ?', (t) => {
					if (t.trim() === '') return;   // just closes (as recorded)
					const nodes = t.trim().split(/\s+/).filter(Boolean);
					if (/^\s/.test(t) || !nodes.every((n) => /^\d+$/.test(n) && Number(n) >= 1 && Number(n) <= 255)) {
						return this.tell('Enter a series of node numbers (1 to 255) seperated by spaces.');
					}
					c.cdNodes = nodes.join(' ');
				}, { w: 228, typed: c.cdNodes }) }];   // it opens with the nodes already in it (as recorded)
			btn('CANCEL', 376, 123, () => this.backToMain());
			btn('OK', 448, 123, () => (c.cdNodes ? this.nextAfterCd() : this.tell('Enter node numbers first')));
			break;
		case 'licence':
			parts.box = { x: 148, y: 56, w: 344, h: 88 };
			parts.qy = 64;
			parts.question = 'Licensed for how many workstations?';
			parts.labels = [{ text: 'Workstations:', x: 168, y: 90 }];
			parts.fields = [{ x: 279, y: 87, w: 186, h: 14, value: c.licence, bold: true,
				press: () => this.entryAt('Licensed for how many workstations?', (t) => {
					if (t.trim() === '') return;   // just closes (as recorded)
					if (!/^\d+$/.test(t.trim()) || Number(t) < 1) return this.tell('Invalid number');
					c.licence = String(Number(t));
				}, { w: 324, titleX: 18 }) }];
			btn('CANCEL', 376, 123, () => this.backToMain());
			btn('OK', 448, 123, () => (c.licence ? this.toSummary() : this.tell('Enter number of workstations first')));
			break;
		case 'other':
			this.otherParts(parts, btn);
			break;
		default:
			break;
		}
		return parts;
	}

	renderPage() {
		const p = this.pageParts();
		if (!p.box) return;
		this.box(p.box.x, p.box.y, p.box.w, p.box.h);
		if (p.question) {
			const qx = p.box.x + Math.floor((p.box.w - 1 - p.question.length * 8) / 2);
			const qy = p.qy !== undefined ? p.qy : p.box.y + 14;
			if (p.plainQuestion) this.text(p.question, p.box.x + Math.floor((p.box.w - p.question.length * 8) / 2), qy, { underline: true });
			else this.text(p.question, qx, qy, { bold: true });
		}
		for (const l of p.labels || []) this.text(l.text, l.x, l.y);
		// A field under the pointer is drawn inverse (as recorded).
		for (const f of p.fields || []) {
			const on = !this.modal && this.inside(f, this.pointer.x, this.pointer.y);
			if (on) this.rect(f.x, f.y, f.w, f.h);
			else this.frame(f.x, f.y, f.w, f.h);
			this.text(f.value, f.x + (f.dx !== undefined ? f.dx : 4), f.y + 3, { bold: !!f.bold, color: on ? IDP_BG : IDP_FG });
		}
		for (const o of p.ovals || []) {
			this.bitmap(o.on ? IDP_OVAL_ON : IDP_OVAL, o.x, o.y);
			this.text(o.label, o.x + (p.labelDx !== undefined ? p.labelDx : 28), o.y);
		}
		// A page's buttons are never bold (as recorded).
		for (const b of p.buttons) this.renderButton(b.label, b.x, b.y, b.w, b.h, !this.modal && this.inside(b, this.pointer.x, this.pointer.y), null, false);
	}

	// Presses on a page's box: ovals (not their labels), fields and buttons.
	pagePress(x, y) {
		const p = this.pageParts();
		if (!p.box) return false;
		for (const o of p.ovals || []) {
			if (x >= o.x && x < o.x + 17 && y >= o.y && y < o.y + 9) {
				o.toggle();
				return true;
			}
		}
		for (const f of p.fields || []) if (this.inside(f, x, y)) { f.press(); return true; }
		for (const b of p.buttons) if (this.inside(b, x, y)) { b.run(); return true; }
		return this.inside(p.box, x, y);
	}

	// ----- Other ----------------------------------------------------------------

	otherPage() {
		this.toPage('other', 'other');
		const c = this.choice;
		c.other = c.other || { name: '', size: '0', writable: 'N', command: '', dir: '', mouse: 'N', french: 'N' };
	}

	otherParts(parts, btn) {
		const o = this.choice.other;
		parts.box = { x: 116, y: 38, w: 408, h: 164 };
		// Its title is underlined, not bold (as recorded).
		parts.question = 'Other information';
		parts.qy = 46;
		parts.plainQuestion = true;
		const rows = [
			['Pseudo-disk Name:', 'name', 130, 'Enter pseudo-disk name'],
			['Pseudo-disk Size:', 'size', 46, 'Enter pseudo-disk size'],
			['Pseudo-disk Writable:', 'writable', 14, null],
			['Startup Command:', 'command', 130, 'Enter startup command'],
			['Student Work Dir:', 'dir', 70, 'Enter user work dir'],
			['Mouse Emulation:', 'mouse', 14, null],
			['French Fonts-ICON II:', 'french', 14, null]
		];
		parts.labels = [];
		parts.fields = [];
		rows.forEach(([label, key, w, title], i) => {
			const y = 67 + i * 16;
			parts.labels.push({ text: label, x: 135, y: y + 3 });
			if (key === 'size') parts.labels.push({ text: 'K', x: 309 + w + 5, y: y + 3 });
			// The size stands at the right of its box (as recorded).
			const value = key === 'size' ? o[key].padStart(5) : o[key];
			parts.fields.push({ x: 309, y, w, h: 14, value, dx: key === 'size' ? w - 45 : 1,
				press: () => {
					if (!title) {
						o[key] = o[key] === 'N' ? 'Y' : 'N';
						return;
					}
					this.entryAt(title, (t) => this.otherEntry(key, t.trim()), {
						w: key === 'dir' ? 156 : 180, fill: key !== 'command',
						dx: key === 'dir' ? 4 : 0, titleX: key === 'command' ? 2 : null });   // (as recorded)
				} });
		});
		btn('CANCEL', 408, 182, () => this.backToMain());
		btn('OK', 480, 182, () => {
			if (!o.name || !o.size || o.size === '0' || !o.command || !o.dir) return this.tell('You must fill in all entries first.');
			// On to the workstation types (as recorded).
			this.wsPage();
		});
	}

	otherEntry(key, t) {
		const o = this.choice.other;
		const bad = /[!@#$%^&*()+~`=\-\][{}:;"',<>/?|\\ ]/;
		// An empty name or size just closes the box (as recorded).
		if ((key === 'name' || key === 'size') && t === '') return;
		if (key === 'name') {
			const base = t.replace(/\.ph$/, '');
			if (!base || base.length + 3 > 16) return this.tell(['Pseudo-disk name must be a maximum of 16 characters,', 'including a ".ph" extension.']);
			if (bad.test(base) || base.includes('.')) return this.tell(['Pseudo-disk name must be a maximum of 16 characters,', 'including a ".ph" extension.']);
			o.name = base + '.ph';
			// The name also fills in the startup command and the work directory
			// (seen on 4.10.05).
			if (!o.command) o.command = base.slice(0, 16);
			if (!o.dir) o.dir = base.slice(0, 8);
		} else if (key === 'size') {
			const n = /^\d+$/.test(t) ? Number(t) : NaN;
			if (!(n >= 32 && n <= 32000)) return this.tell('Pseudo-disk size must be between 32 and 32000 Kilobytes.');
			o.size = String(n);
		} else if (key === 'command') {
			if (t.length > 16) return this.tell('File name must be no more than 16 characters.');
			if (bad.test(t)) return this.tell('That name contains illegal characters.');
			o.command = t;
		} else if (key === 'dir') {
			if (t.length > 8) return this.tell('Student work directory name must be a maximum of 8 characters');
			if (/[<>/"|()[\]&.,:;*?^+= ]/.test(t)) return this.tell('That name contains illegal characters.');
			o.dir = t;
		}
	}

	// ----- The end ----------------------------------------------------------------

	quit() {
		this.ask(['Are you sure you want to quit?'],
			[{ label: 'Cancel', run: () => {} }, { label: 'OK', run: () => this.exit('Installation completed.\n') }], 0);
	}

	exit(text) {
		if (this.options.onExit) this.options.onExit(text);
	}

	// Perform on the summary, as recorded in icon-emu on this disk: the
	// screen clears to the title, the pointer becomes a watch, and after
	// about 40 seconds Qdos fails to start; the background is black from then
	// until the program ends. Then back to the main screen with the choices
	// kept. (The program's text also has a DFS warning and a request for the
	// diskettes, for a network where Qdos starts; that path is not simulated.)
	install() {
		const app = this.choice.app;
		const at = { ...this.pointer };
		this.screen = 'installing';
		this.busy = true;
		this.timer = setTimeout(() => {
			this.busy = false;
			this.blackout = true;
			this.tell('Unable to start Qdos.', () => this.tell('Unable to install ' + app.name, () => {
				this.screen = 'main';
				this.view = 'apps';
				this.movePointer(at.x, at.y);   // back where Perform was pressed (as recorded)
			}));
		}, 40000);
	}
}

window.InstallDosProgram = InstallDosProgram;
