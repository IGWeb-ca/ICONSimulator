// ICON Program Manager
// Modular system for loading and running educational software
// Global program registry (programs register here before manager exists)
window.ICON_PROGRAMS = window.ICON_PROGRAMS || {};
class ProgramManager {
    constructor(simulator) {
        this.simulator = simulator;
        this.programs = new Map();
        this.currentProgram = null;
        // Menu state
        this.menuActive = false;
        this.menuInput = '';
        this.menuPage = 0;
        // Menu layout, on the screen's 24 lines: programs on lines 2-21, prompt on line 23
        this.menuMaxLines = 20;
        this.menuLineHeight = TEXT_CELL_HEIGHT;
        this.menuStartY = this.menuLineHeight;
        this.menuPromptY = 22 * this.menuLineHeight;
        this.loadPreRegisteredPrograms();
    }
    loadPreRegisteredPrograms() {
        for (const [id, programClass] of Object.entries(window.ICON_PROGRAMS)) {
            this.register(parseInt(id, 10), programClass);
        }
    }
    register(id, programClass) {
        this.programs.set(id, programClass);
        console.log(`Program registered: ${id} (${programClass.name})`);
    }
    has(id) {
        return this.programs.has(id);
    }
    /*
     * The menu lines for one program.
     *
     * Each program can provide either:
     *
     *   static get menuLines() {
     *       return [
     *           'The Bartlett Saga Part I:',
     *           'Refugees in the Wilderness'
     *       ];
     *   }
     *
     * or:
     *
     *   static get menuTitle() {
     *       return 'Build-A-Bird';
     *   }
     *
     * followed by its menuKind, if it has one: 'DOS', 'C64' or 'Re-Creation'.
     *
     * Emulator programs fall back to emulatorConfig.title, and anything else
     * to its class name.
     */
    getMenuLines(id, programClass) {
        let lines = programClass.menuLines;
        if (!Array.isArray(lines) || lines.length === 0) {
            lines = [
                programClass.menuTitle ||
                programClass.emulatorConfig?.title ||
                programClass.name
                    .replace(/Program$/, '')
                    .replace(/([a-z])([A-Z])/g, '$1 $2')
            ];
        }
        if (programClass.menuKind) {
            lines = [...lines];
            lines[lines.length - 1] += ` (${programClass.menuKind})`;
        }
        // The first line is numbered; any others are continuation lines.
        return lines.map((line, index) => (index === 0 ? `${id}. ` : '   ') + line);
    }
    /*
     * The menu as pages of lines, in program-number order. A program is never
     * split across pages: if it doesn't fit, it starts a new one.
     */
    getMenuPages() {
        const pages = [];
        const sorted = [...this.programs].sort(([idA], [idB]) => idA - idB);
        for (const [id, programClass] of sorted) {
            const lines = this.getMenuLines(id, programClass);
            const page = pages[pages.length - 1];
            if (page && page.length + lines.length <= this.menuMaxLines) {
                page.push(...lines);
            } else {
                pages.push(lines);
            }
        }
        return pages;
    }
    // Show the menu, keeping whatever has been typed at its prompt.
    showMenu() {
        this.menuActive = true;
        this.drawMenu();
    }
    drawMenu() {
        const sim = this.simulator;
        const iconix = sim.bootStyle === 'iconix';
        // ICON 2: 40-column black on white. CEMCORP: 80-column cyan on black.
        const color = iconix ? '#000000' : '#00FFFF';
        const charWidth = iconix ? 16 : 8;
        const left = 10;
        const drawLine = (text, y) => {
            if (iconix) sim.font.drawText40(text, left, y, color);
            else sim.font.drawText80(text, left, y, color);
        };
        sim.clearScreen();
        if (iconix) {
            sim.ctx.fillStyle = '#FFFFFF';
            sim.ctx.fillRect(0, 0, sim.canvas.width, sim.canvas.height);
        }
        const lines = this.getMenuPages()[this.menuPage] || [];
        lines.forEach((line, i) => drawLine(line, this.menuStartY + i * this.menuLineHeight));
        const prompt = '(P)revious / (N)ext / Choose #: ' + this.menuInput;
        drawLine(prompt, this.menuPromptY);
        const cursorX = left + prompt.length * charWidth;
        if (iconix) {
            sim.startCursorBlink(cursorX, this.menuPromptY, color);
        } else {
            sim.ctx.fillStyle = color;
            sim.ctx.fillRect(cursorX, this.menuPromptY, 8, this.menuLineHeight);
        }
    }
    // Move forward (1) or back (-1) a page, wrapping at either end.
    turnMenuPage(step) {
        const count = this.getMenuPages().length;
        if (count <= 1) return;
        this.menuPage = (this.menuPage + step + count) % count;
        this.menuInput = '';
        this.drawMenu();
    }
    handleMenuInput(event) {
        const key = event.key;
        if (key === 'Enter') {
            event.preventDefault();
            const selection = parseInt(this.menuInput, 10);
            this.menuInput = '';
            if (this.has(selection)) {
                this.launch(selection);
            } else {
                this.drawMenu();
            }
            return;
        }
        if (key === 'Backspace') {
            event.preventDefault();
            this.menuInput = this.menuInput.slice(0, -1);
            this.drawMenu();
            return;
        }
        if (event.ctrlKey || event.altKey || event.metaKey) return;
        // P and N turn the page, but only before a number has been started.
        if (!this.menuInput && /^[pn]$/i.test(key)) {
            event.preventDefault();
            this.turnMenuPage(key.toLowerCase() === 'n' ? 1 : -1);
        } else if (/^[0-9]$/.test(key)) {
            event.preventDefault();
            this.menuInput += key;
            this.drawMenu();
        }
    }
    launch(id) {
        const ProgramClass = this.programs.get(id);
        if (!ProgramClass) {
            console.log(`Program not found: ${id}`);
            return false;
        }
        if (this.currentProgram) {
            this.stop({ showScreen: false });
        }
        this.menuActive = false;
        this.menuInput = '';
        this.simulator.stopCursorBlink();
        this.currentProgram = new ProgramClass(this.simulator);
        this.currentProgram.start();
        return true;
    }
    // End the running program and return to the first page of the menu, or
    // with showScreen: false leave the screen alone (power off, relaunch).
    stop({ showScreen = true } = {}) {
        if (this.currentProgram) {
            this.currentProgram.stop();
            this.currentProgram = null;
        }
        this.resetMenu();
        if (showScreen) this.showMenu();
    }
    resetMenu() {
        this.menuActive = false;
        this.menuInput = '';
        this.menuPage = 0;
    }
    handleInput(event) {
        this.currentProgram?.handleInput?.(event);
    }
    handleRelease(event) {
        this.currentProgram?.handleRelease?.(event);
    }
    isRunning() {
        return this.currentProgram !== null;
    }
    isMenuActive() {
        return this.menuActive;
    }
}
// Base Program class that all programs should extend
class Program {
    constructor(simulator) {
        this.simulator = simulator;
        this.canvas = simulator.canvas;
        this.ctx = simulator.ctx;
        this.font = simulator.font;
    }
    
    // Called when program starts
    start() {
        this.clearScreen();
    }
    
    // Called when program stops
    stop() {
        // Override in subclass if cleanup needed
    }
    
    // Handle keyboard input
    handleInput(event) {
		// Ctrl+C returns to the menu by default.
		// Programs that need Ctrl+C can override this method.
		if (this.exitRequested(event)) {
			event.preventDefault();
			this.simulator.programManager.stop();
		}
	}
    
    // Utility: Clear the screen
    clearScreen() {
        this.ctx.fillStyle = '#000000';
        this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    }
    
    // Utility: Draw text at position, 20 pixels high: size 8 is 80-column text, 16 is 40-column
    drawText(text, x, y, color = '#FFFFFF', size = 8) {
        if (size === 16) {
            this.font.drawText40(text, x, y, color);
        } else {
            this.font.drawText80(text, x, y, color);
        }
    }
	
	exitRequested(event) {
		return event.ctrlKey && (event.key === 'c' || event.key === 'C');
	}
}
// Export for use in other files
if (typeof module !== 'undefined' && module.exports) {
    module.exports = { ProgramManager, Program };
}