class MathMazeProgram extends EmulatorProgram {
    static get emulatorConfig() {
        return {
            title: "Math Maze",
            baseUrl: "software/math-maze/",
            files: [
                "MathMaze.img"
            ],
            dosboxConf: [
                "[dosbox]",
                "machine=cga",
                "memsize=2",
                "",
                "[render]",
                "aspect=false",
                "",
                "[cpu]",
                "core=auto",
                "cputype=auto",
                "cycles=300",
                "",
                "[autoexec]",
                "mount c .",
                "c:",
                "cls",
                "boot MathMaze.img -l a",
                "exit"
            ].join("\n"),
            jsdos: {
                version: "8"
            }
        };
    }
}

window.ICON_PROGRAMS = window.ICON_PROGRAMS || {};
window.ICON_PROGRAMS[9] = MathMazeProgram;