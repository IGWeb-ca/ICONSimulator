class FurTraderProgram extends EmulatorProgram {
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
