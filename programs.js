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
        // Menu layout
        this.menuMaxLines = 20;
        this.menuStartY = 10;
        this.menuLineHeight = 19;
        this.menuPromptY = 440;
        this.loadPreRegisteredPrograms();
    }
    loadPreRegisteredPrograms() {
        for (const [id, programClass] of Object.entries(window.ICON_PROGRAMS)) {
            this.register(parseInt(id, 10), programClass);
        }
    }
    register(id, programClass) {
        this.programs.set(id, programClass);
        console.log(
            `Program registered: ${id} (${programClass.name})`
        );
    }
    has(id) {
        return this.programs.has(id);
    }
    /*
     * Build the logical menu entries.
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
     * Emulator programs fall back to emulatorConfig.title.
     */
    getMenuPrograms() {
        const entries = [];
        const sortedPrograms = Array.from(
            this.programs.entries()
        ).sort(
            ([idA], [idB]) => idA - idB
        );
        sortedPrograms.forEach(
            ([id, programClass]) => {
                let lines = [];
                if (
                    Array.isArray(programClass.menuLines) &&
                    programClass.menuLines.length > 0
                ) {
                    lines = [...programClass.menuLines];
                } else {
                    let title =
                        programClass.menuTitle;
                    if (!title && programClass.emulatorConfig) {
                        title =
                            programClass.emulatorConfig.title;
                    }
                    if (!title) {
                        title =
                            programClass.name
                                .replace(
                                    /Program$/,
                                    ''
                                )
                                .replace(
                                    /([a-z])([A-Z])/g,
                                    '$1 $2'
                                );
                    }
                    lines = [title];
                }
                /*
                 * The first line receives the numbered prefix.
                 * Additional lines are displayed as continuation lines.
                 */
                const numberedLines = [];
                lines.forEach(
                    (line, index) => {
                        if (index === 0) {
                            numberedLines.push(
                                `${id}. ${line}`
                            );
                        } else {
                            numberedLines.push(
                                `   ${line}`
                            );
                        }
                    }
                );
                entries.push({
                    id,
                    programClass,
                    lines: numberedLines
                });
            }
        );
        return entries;
    }
    /*
     * Split the program entries into pages based on the number
     * of actual display lines required by each entry.
     */
    getMenuPages() {
        const programs =
            this.getMenuPrograms();
        const pages = [];
        let currentPage = [];
        let currentLineCount = 0;
        programs.forEach(entry => {
            const entryLineCount =
                entry.lines.length;
            /*
             * Don't split an individual program across pages.
             * If it doesn't fit, start a new page.
             */
            if (
                currentPage.length > 0 &&
                currentLineCount + entryLineCount >
                    this.menuMaxLines
            ) {
                pages.push(currentPage);
                currentPage = [];
                currentLineCount = 0;
            }
            currentPage.push(entry);
            currentLineCount += entryLineCount;
        });
        if (currentPage.length > 0) {
            pages.push(currentPage);
        }
        return pages;
    }
    showMenu() {
        this.menuActive = true;
        /*
         * Do NOT clear menuInput here.
         *
         * This method is also called while the user is typing.
         */
        this.drawMenu();
    }
    drawMenu() {
        const pages =
            this.getMenuPages();
        if (pages.length === 0) {
            this.menuPage = 0;
        } else {
            if (this.menuPage < 0) {
                this.menuPage =
                    pages.length - 1;
            }
            if (this.menuPage >= pages.length) {
                this.menuPage = 0;
            }
        }
        const currentPage =
            pages[this.menuPage] || [];
        if (this.simulator.bootStyle === 'iconix') {
            this.simulator.clearScreen();
            this.simulator.ctx.fillStyle =
                '#FFFFFF';
            this.simulator.ctx.fillRect(
                0,
                0,
                this.simulator.canvas.width,
                this.simulator.canvas.height
            );
            let y =
                this.menuStartY;
            currentPage.forEach(entry => {
                entry.lines.forEach(line => {
                    this.simulator.font.drawText16x16(
                        line,
                        10,
                        y,
                        '#000000'
                    );
                    y +=
                        this.menuLineHeight;
                });
            });
            this.simulator.font.drawText16x16(
                '(P)revious / (N)ext / Choose #: ' +
                    this.menuInput,
                10,
                this.menuPromptY,
                '#000000'
            );
            this.startMenuCursor(
                10 +
                    (
                        '(P)revious / (N)ext / Choose #: '
                            .length +
                        this.menuInput.length
                    ) * 16,
                this.menuPromptY,
                '#000000'
            );
        } else {
            this.simulator.clearScreen();
            let y =
                this.menuStartY;
            currentPage.forEach(entry => {
                entry.lines.forEach(line => {
                    this.simulator.font.drawText8x16(
                        line,
                        10,
                        y,
                        '#00FFFF'
                    );
                    y +=
                        this.menuLineHeight;
                });
            });
            this.simulator.font.drawText8x16(
                '(P)revious / (N)ext / Choose #: ' +
                    this.menuInput,
                10,
                this.menuPromptY,
                '#00FFFF'
            );
            this.simulator.ctx.fillStyle =
                '#00FFFF';
            this.simulator.ctx.fillRect(
                10 +
                    (
                        '(P)revious / (N)ext / Choose #: '
                            .length +
                        this.menuInput.length
                    ) * 8,
                this.menuPromptY,
                8,
                16
            );
        }
    }
    startMenuCursor(
        x,
        y,
        color = '#FFFFFF'
    ) {
        this.simulator.startCursorBlink(
            x,
            y,
            color
        );
    }
    nextMenuPage() {
        const pages =
            this.getMenuPages();
        if (pages.length <= 1) {
            return;
        }
        this.menuPage++;
        if (this.menuPage >= pages.length) {
            this.menuPage = 0;
        }
        this.menuInput = '';
        this.drawMenu();
    }
    previousMenuPage() {
        const pages =
            this.getMenuPages();
        if (pages.length <= 1) {
            return;
        }
        this.menuPage--;
        if (this.menuPage < 0) {
            this.menuPage =
                pages.length - 1;
        }
        this.menuInput = '';
        this.drawMenu();
    }
    handleMenuInput(event) {
		if (!event) {
			return;
		}
		const key =
			typeof event.key === 'string'
				? event.key
				: '';
		const lowerKey =
			key.toLowerCase();
		/*
		 * P and N are page-navigation commands.
		 *
		 * They are only recognized when no program number
		 * has already been entered.
		 */
		if (
			!this.menuInput &&
			!event.ctrlKey &&
			!event.altKey &&
			!event.metaKey
		) {
			if (lowerKey === 'p') {
				event.preventDefault?.();
				this.previousMenuPage();
				return;
			}
			if (lowerKey === 'n') {
				event.preventDefault?.();
				this.nextMenuPage();
				return;
			}
		}
		/*
		 * Enter selects the currently entered program number.
		 */
		if (key === 'Enter') {
			event.preventDefault?.();
			const selection =
				parseInt(
					this.menuInput,
					10
				);
			this.menuInput = '';
			if (
				Number.isInteger(selection) &&
				this.has(selection)
			) {
				this.launch(selection);
			} else {
				this.drawMenu();
			}
			return;
		}
		/*
		 * Backspace edits the numeric selection.
		 */
		if (key === 'Backspace') {
			event.preventDefault?.();
			this.menuInput =
				this.menuInput.slice(
					0,
					-1
				);
			this.drawMenu();
			return;
		}
		/*
		 * Only numeric characters are permitted as
		 * program-number input.
		 *
		 * P and N have already been handled above.
		 * Every other character is ignored.
		 */
		if (
			key.length === 1 &&
			!event.ctrlKey &&
			!event.altKey &&
			!event.metaKey &&
			/^[0-9]$/.test(key)
		) {
			event.preventDefault?.();
			this.menuInput += key;
			this.drawMenu();
		}
	}
    launch(id) {
        if (!this.programs.has(id)) {
            console.log(
                `Program not found: ${id}`
            );
            return false;
        }
        if (this.currentProgram) {
            this.stop();
        }
        const ProgramClass =
            this.programs.get(id);
        this.currentProgram =
            new ProgramClass(
                this.simulator
            );
        this.menuActive = false;
        this.menuInput = '';
        this.simulator.clearCursor();
        this.currentProgram.start();
        return true;
    }
    stop() {
        if (this.currentProgram) {
            this.currentProgram.stop();
            this.currentProgram = null;
        }
        this.menuActive = false;
        this.menuInput = '';
        if (this.simulator.programManager) {
            this.simulator.programManager.menuPage = 0;
        }
        this.simulator.showLoggedInScreen();
    }
    resetMenu() {
        this.menuActive = false;
        this.menuInput = '';
        this.menuPage = 0;
    }
    handleInput(event) {
        if (
            this.currentProgram &&
            this.currentProgram.handleInput
        ) {
            this.currentProgram.handleInput(event);
        }
    }
    handleRelease(event) {
        if (
            this.currentProgram &&
            this.currentProgram.handleRelease
        ) {
            this.currentProgram.handleRelease(event);
        }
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
    
    // Utility: Draw text at position
    drawText(text, x, y, color = '#FFFFFF', size = 8) {
        if (size === 16) {
            this.font.drawText16x16(text, x, y, color);
        } else {
            this.font.drawText8x16(text, x, y, color);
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