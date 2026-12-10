class FurTraderProgram extends EmulatorProgram {
    constructor(simulator) {
        super(simulator);
        this.versionChosen = false;
        this.turnedCapsLockOn = false;
    }

    // The Classic version understands only capital letters ("yes" ends the
    // game), so choosing it turns Caps Lock on. The game itself is unchanged.
    handleInput(event) {
        super.handleInput(event);

        if (!this.ci || this.versionChosen || event.shiftKey) return;

        const key = this.mapKey(event);
        if (key !== 0x31 && key !== 0x32) return;   // 1 is Modern, 2 is Classic

        this.versionChosen = true;
        if (key === 0x32 && !this.simulator.capsLock) {
            this.turnedCapsLockOn = true;
            this.simulator.handleKeyPress("CapsLock");
            this.simulator.handleKeyRelease("CapsLock");
        }
    }

    stop() {
        super.stop();
        if (this.turnedCapsLockOn && this.simulator.capsLock) {
            this.simulator.toggleLock("capsLock");
        }
        this.turnedCapsLockOn = false;
    }

    static get emulatorConfig() {
        return {
            title: "Fur Trader",
            baseUrl: "software/fur-trader/",
            files: [
                "menu.exe",
                "classic.exe",
                "modern.exe"
            ],
            dosbox: {
                machine: "vga",
                memsize: 16,
                autoexec: [
                    "MENU.EXE"
                ]
            },
            jsdos: {
                version: "8"
            }
        };
    }
}

window.ICON_PROGRAMS = window.ICON_PROGRAMS || {};
window.ICON_PROGRAMS[6] = FurTraderProgram;
