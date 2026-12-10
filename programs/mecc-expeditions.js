class MeccExpeditionsProgram extends EmulatorProgram {
    static get emulatorConfig() {
        return {
            title: "MECC Expeditions",
            baseUrl: "software/mecc-expeditions/",
            loadingNote: [
                "This program takes about two minutes to reach its menu.",
                "The screen stays blank or still for most of that time.",
                ""
            ],
            emulator: {
                type: "vice"
            },
            vice: {
                machine: "c64",
                ntsc: true,
                keymap: 0,
                sound: true,
                soundRate: 22050,
                soundFragmentSize: 2,
                soundSync: 0,
                autoStart: true
            },
            files: [
                "mecc_expeditions.d64"
            ]
        };
    }
}

window.ICON_PROGRAMS = window.ICON_PROGRAMS || {};
window.ICON_PROGRAMS[7] = MeccExpeditionsProgram;
