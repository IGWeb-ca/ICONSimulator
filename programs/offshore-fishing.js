// Offshore Fishing - ICON reconstruction
// Based on surviving printed facsimile screenshots and firsthand recollections.
// Undocumented mechanics are intentionally simple and easy to revise.
class OffshoreFishingProgram extends Program {
    constructor(simulator) {
        super(simulator);
        this.C = {
            bg: '#000000',
            fg: '#FFFFFF',
            black: '#000000',
            white: '#FFFFFF',
            cyan: '#00FFFF',
            yellow: '#FFFF00',
            red: '#FF5555',
            land: '#5E9F45',
            coast: '#6B3F1F',
            water0: '#8CC0FF',   // 0-100M
            water1: '#5E94DC',   // 100-200M
            water2: '#2F63AE',   // 200-1000M
            water3: '#163A73',   // 1000+M
            bottom: '#6A4A2D'
        };
        this.screen = 'map';
        this.overlay = null;
        this.animFrame = null;
        this.lastTime = performance.now();
        this.season = 'Summer';
        this.fuel = 100;
        this.hold = 0;
        this.holdMax = 100;
        this.map = {
            x: 18,
            y: 18,
            w: 414,
            h: 328
        };
        this.mapRef = {
            w: 616,
            h: 488
        };
        this.mapGeometry =
            this.buildMapGeometry();
        {
            const p =
                this.mapPoint(
                    45,
                    120
                );
            this.ship = {
                x: p[0],
                y: p[1]
            };
        }
        this.depthBand = 1;
        this.cross = {
            x: 70,
            y: 12,
            w: 410,
            h: 300
        };
        this.bottomType = 'Soft';
        this.bottom = [];
        this.fish = [];
        this.direction = 1;
        this.netMode = 'idle';
        this.netX = 230;
        this.netY = 185;
        this.netBroken = false;
        this.trawlTime = 0;
        this.status =
            'Select a command';
        this.lastCatch = '';
        this.catchTimer = 0;
        this.commandRects = [];
        this.lastCursorX =
            simulator.cursorX;
        this.lastCursorY =
            simulator.cursorY;
        this.pointer = new Image();
        this.pointer.src =
            'icon-pointer-white.png';
        /*
         * Modern mouse support.
         *
         * On the map, moving the mouse inside the map area
         * steers the boat directly.
         *
         * On the fishing screen, mouse movement controls the
         * simulated ICON pointer.
         *
         * Left mouse button always acts as ACTION.
         */
        this.mouseInsideMap = false;
        this.mouseLastX = null;
        this.mouseLastY = null;
        this.boundMouseMove = null;
        this.boundMouseDown = null;
        this.boundMouseLeave = null;
        this.previousCanvasCursor = '';
    }
    static get menuTitle() {
        return 'Offshore Fishing';
    }
    start() {
        super.start();
        this.lastCursorX =
            this.simulator.cursorX;
        this.lastCursorY =
            this.simulator.cursorY;
        this.lastTime =
            performance.now();
        this.bindMouseControls();
        this.loop();
    }
    stop() {
        if (this.animFrame) {
            cancelAnimationFrame(
                this.animFrame
            );
        }
        this.animFrame = null;
        this.unbindMouseControls();
    }
    loop(
        now = performance.now()
    ) {
        const dt =
            Math.min(
                .05,
                Math.max(
                    0,
                    (
                        now -
                        this.lastTime
                    ) / 1000
                )
            );
        this.lastTime = now;
        this.update(dt);
        this.draw();
        this.animFrame =
            requestAnimationFrame(
                t =>
                    this.loop(t)
            );
    }
    handleInput(event) {
        if (
            this.exitRequested(
                event
            )
        ) {
            event.preventDefault?.();
            this.simulator
                .programManager
                .stop();
            return;
        }
        if (
            [
                'ActionL',
                'ActionR',
                ' ',
                'Enter',
                'F13',
                'F14'
            ].includes(
                event.key
            )
        ) {
            event.preventDefault?.();
            // Holding the key down is still one press.
            if (!event.repeat) {
                this.action();
            }
        }
    }
    bindMouseControls() {
        this.previousCanvasCursor =
            this.canvas.style.cursor;
        this.canvas.style.cursor =
            'none';
        this.boundMouseMove =
            event => {
                const p =
                    this.mouseToCanvas(
                        event
                    );
                /*
                 * MAP SCREEN
                 *
                 * The simulator itself also maps normal mouse
                 * movement onto cursorX/cursorY. Every mousemove
                 * therefore synchronizes lastCursorX/Y so the same
                 * physical movement is not interpreted again as
                 * trackball movement by update().
                 */
                if (
                    this.screen ===
                    'map'
                ) {
                    const insideMap =
                        p.x >=
                            this.map.x &&
                        p.x <
                            this.map.x +
                            this.map.w &&
                        p.y >=
                            this.map.y &&
                        p.y <
                            this.map.y +
                            this.map.h;
                    if (!insideMap) {
                        this.mouseInsideMap =
                            false;
                        this.mouseLastX =
                            null;
                        this.mouseLastY =
                            null;
                        this.lastCursorX =
                            this.simulator.cursorX;
                        this.lastCursorY =
                            this.simulator.cursorY;
                        return;
                    }
                    if (
                        !this.mouseInsideMap ||
                        this.mouseLastX ===
                            null ||
                        this.mouseLastY ===
                            null
                    ) {
                        this.mouseInsideMap =
                            true;
                        this.mouseLastX =
                            p.x;
                        this.mouseLastY =
                            p.y;
                        this.lastCursorX =
                            this.simulator.cursorX;
                        this.lastCursorY =
                            this.simulator.cursorY;
                        return;
                    }
                    const dx =
                        p.x -
                        this.mouseLastX;
                    const dy =
                        p.y -
                        this.mouseLastY;
                    this.mouseLastX =
                        p.x;
                    this.mouseLastY =
                        p.y;
                    this.moveBoat(
                        dx,
                        dy
                    );
                    /*
                     * Consume the simulator's parallel mouse-to-
                     * cursor update so this exact mouse movement
                     * is not applied to the boat a second time.
                     */
                    this.lastCursorX =
                        this.simulator.cursorX;
                    this.lastCursorY =
                        this.simulator.cursorY;
                    return;
                }
                /*
                 * FISHING SCREEN
                 *
                 * Mouse movement drives the simulated ICON
                 * pointer. During DRAG/TRAWL, update() then uses
                 * those cursor deltas to manipulate the net.
                 */
                this.mouseInsideMap =
                    false;
                this.mouseLastX =
                    null;
                this.mouseLastY =
                    null;
                this.simulator.cursorX =
                    this.clamp(
                        p.x,
                        0,
                        639
                    );
                this.simulator.cursorY =
                    this.clamp(
                        p.y,
                        0,
                        479
                    );
            };
        this.boundMouseDown =
            event => {
                /*
                 * Left mouse button is always ACTION.
                 */
                if (
                    event.button !==
                    0
                ) {
                    return;
                }
                event.preventDefault();
                const p =
                    this.mouseToCanvas(
                        event
                    );
                /*
                 * Outside the sailing map, synchronize the
                 * simulated pointer with the click position.
                 */
                if (
                    this.screen !==
                    'map'
                ) {
                    this.simulator.cursorX =
                        this.clamp(
                            p.x,
                            0,
                            639
                        );
                    this.simulator.cursorY =
                        this.clamp(
                            p.y,
                            0,
                            479
                        );
                }
                this.action();
            };
        this.boundMouseLeave =
            () => {
                this.mouseInsideMap =
                    false;
                this.mouseLastX =
                    null;
                this.mouseLastY =
                    null;
                this.lastCursorX =
                    this.simulator.cursorX;
                this.lastCursorY =
                    this.simulator.cursorY;
            };
        this.canvas.addEventListener(
            'mousemove',
            this.boundMouseMove
        );
        this.canvas.addEventListener(
            'mousedown',
            this.boundMouseDown
        );
        this.canvas.addEventListener(
            'mouseleave',
            this.boundMouseLeave
        );
    }
    unbindMouseControls() {
        if (this.boundMouseMove) {
            this.canvas.removeEventListener(
                'mousemove',
                this.boundMouseMove
            );
        }
        if (this.boundMouseDown) {
            this.canvas.removeEventListener(
                'mousedown',
                this.boundMouseDown
            );
        }
        if (this.boundMouseLeave) {
            this.canvas.removeEventListener(
                'mouseleave',
                this.boundMouseLeave
            );
        }
        this.boundMouseMove = null;
        this.boundMouseDown = null;
        this.boundMouseLeave = null;
        this.mouseInsideMap = false;
        this.mouseLastX = null;
        this.mouseLastY = null;
        this.canvas.style.cursor =
            this.previousCanvasCursor;
    }
    mouseToCanvas(event) {
        const rect =
            this.canvas
                .getBoundingClientRect();
        return {
            x:
                (
                    event.clientX -
                    rect.left
                ) *
                (
                    this.canvas.width /
                    rect.width
                ),
            y:
                (
                    event.clientY -
                    rect.top
                ) *
                (
                    this.canvas.height /
                    rect.height
                )
        };
    }
    moveBoat(dx, dy) {
        /*
         * 1:1 logical movement. Mouse deltas and trackball
         * cursor deltas now use the same boat-control path.
         */
        const candidateX =
            this.clamp(
                this.ship.x + dx,
                this.map.x + 5,
                this.map.x +
                    this.map.w -
                    5
            );
        const candidateY =
            this.clamp(
                this.ship.y + dy,
                this.map.y + 5,
                this.map.y +
                    this.map.h -
                    5
            );
        if (
            this.depthAt(
                candidateX,
                candidateY
            ) < 0
        ) {
            return;
        }
        const distance =
            Math.hypot(
                candidateX -
                    this.ship.x,
                candidateY -
                    this.ship.y
            );
        this.ship.x =
            candidateX;
        this.ship.y =
            candidateY;
        this.fuel =
            Math.max(
                0,
                this.fuel -
                    distance *
                    .025
            );
    }
    update(dt) {
        const cx =
            this.simulator.cursorX;
        const cy =
            this.simulator.cursorY;
        const dx =
            cx -
            this.lastCursorX;
        const dy =
            cy -
            this.lastCursorY;
        this.lastCursorX = cx;
        this.lastCursorY = cy;
        if (this.overlay) {
            return;
        }
        /*
         * Authentic simulated-trackball navigation.
         *
         * Ordinary canvas mouse movement is consumed/synchronized
         * in bindMouseControls(), so update() only sees cursor
         * motion that was not already handled as direct mouse
         * steering (for example, the simulated physical trackball).
         */
        if (
            this.screen ===
            'map'
        ) {
            if (
                dx !== 0 ||
                dy !== 0
            ) {
                this.moveBoat(
                    dx,
                    dy
                );
            }
            return;
        }
        if (
            this.netMode ===
            'drag'
        ) {
            this.netX =
                this.clamp(
                    this.netX +
                        dx * .45,
                    this.cross.x +
                        45,
                    this.cross.x +
                        this.cross.w -
                        30
                );
            this.netY =
                this.clamp(
                    this.netY +
                        dy * .45,
                    this.cross.y +
                        75,
                    this.cross.y +
                        this.cross.h -
                        25
                );
            this.fuel =
                Math.max(
                    0,
                    this.fuel -
                        dt * .08
                );
            this.checkCatches();
        }
        if (
            this.netMode ===
            'trawl'
        ) {
            this.trawlTime -= dt;
            this.fuel =
                Math.max(
                    0,
                    this.fuel -
                        dt * .45
                );
            this.netY =
                this.clamp(
                    this.netY +
                        dy * .35,
                    this.cross.y +
                        80,
                    this.cross.y +
                        this.cross.h -
                        25
                );
            this.fish.forEach(
                f => {
                    f.x -=
                        30 *
                        this.direction *
                        dt;
                    if (
                        f.x <
                        this.cross.x +
                            15
                    ) {
                        f.x =
                            this.cross.x +
                            this.cross.w -
                            15;
                        f.y =
                            this.randomFishY(
                                f.species
                            );
                    }
                    if (
                        f.x >
                        this.cross.x +
                            this.cross.w -
                            10
                    ) {
                        f.x =
                            this.cross.x +
                            15;
                        f.y =
                            this.randomFishY(
                                f.species
                            );
                    }
                }
            );
            this.checkCatches();
            if (
                this.trawlTime <= 0 ||
                this.fuel <= 0 ||
                this.netBroken
            ) {
                this.netMode =
                    'idle';
                this.status =
                    this.netBroken
                        ? 'The shark has broken your net'
                        : 'Select a command';
            }
        }
        this.fish.forEach(
            f => {
                f.phase +=
                    dt *
                    f.speed;
                f.y +=
                    Math.sin(
                        f.phase
                    ) * .05;
            }
        );
        if (
            this.catchTimer >
                0 &&
            (
                this.catchTimer -=
                    dt
            ) <= 0
        ) {
            this.lastCatch = '';
        }
    }
    action() {
        if (this.overlay) {
            this.overlay = null;
            return;
        }
        if (
            this.screen ===
            'map'
        ) {
            if (
                this.fuel <= 0
            ) {
                this.overlay =
                    'OUT OF FUEL\n\n' +
                    'Press ACTION to continue';
                return;
            }
            this.enterFishing();
            return;
        }
        if (
            this.netMode ===
            'drag'
        ) {
            this.netMode =
                'idle';
            this.status =
                'Select a command';
            return;
        }
        const cmd =
            this.hitCommand(
                this.simulator
                    .cursorX,
                this.simulator
                    .cursorY
            );
        if (cmd) {
            this.command(cmd);
        }
    }
    enterFishing() {
        this.screen =
            'cross';
        this.netMode =
            'idle';
        this.netBroken =
            false;
        this.status =
            'Select a command';
        this.mouseInsideMap =
            false;
        this.mouseLastX =
            null;
        this.mouseLastY =
            null;
        this.depthBand =
            this.depthAt(
                this.ship.x,
                this.ship.y
            );
        this.bottomType =
            [
                'Soft',
                'Soft',
                'Hard',
                'Rocky'
            ][
                this.depthBand
            ] ||
            'Soft';
        this.netX =
            this.cross.x +
            160;
        this.netY =
            this.cross.y +
            180;
        this.makeBottom();
        this.makeFish();
        this.simulator.cursorX =
            110;
        this.simulator.cursorY =
            390;
        this.lastCursorX =
            this.simulator.cursorX;
        this.lastCursorY =
            this.simulator.cursorY;
    }
    command(cmd) {
        if (
            cmd === 'TURN'
        ) {
            this.direction *= -1;
            this.status =
                'Vessel turned';
        }
        else if (
            cmd === 'DRAG'
        ) {
            if (
                this.netBroken
            ) {
                this.status =
                    'Your net is broken - return to MAP';
                return;
            }
            this.netMode =
                'drag';
            this.status =
                'Move the trackball or mouse to manoeuvre the net - ACTION stops';
        }
        else if (
            cmd === 'TRAWL'
        ) {
            if (
                this.netBroken
            ) {
                this.status =
                    'Your net is broken - return to MAP';
                return;
            }
            this.netMode =
                'trawl';
            this.trawlTime =
                12;
            this.status =
                'Trawling - move trackball or mouse to change net depth';
        }
        else if (
            cmd === 'MAP'
        ) {
            this.screen =
                'map';
            this.netMode =
                'idle';
            this.netBroken =
                false;
            this.simulator.cursorX =
                this.ship.x;
            this.simulator.cursorY =
                this.ship.y;
            this.lastCursorX =
                this.simulator
                    .cursorX;
            this.lastCursorY =
                this.simulator
                    .cursorY;
            this.mouseInsideMap =
                false;
            this.mouseLastX =
                null;
            this.mouseLastY =
                null;
        }
        else if (
            cmd === 'HELP'
        ) {
            this.overlay = [
                'OFFSHORE FISHING',
                '',
                'MAP',
                'Move the trackball or mouse to sail.',
                'Press ACTION or left-click to start fishing.',
                '',
                'FISHING',
                'Point to a command and press ACTION or left-click.',
                'DRAG lets the trackball or mouse move the net.',
                'TRAWL runs the net through the fishing ground.',
                'A shark can break the net.',
                '',
                'Press ACTION or left-click to return.'
            ].join('\n');
        }
        else if (
            cmd === 'MENU'
        ) {
            this.simulator
                .programManager
                .stop();
        }
    }
    depthAt(x, y) {
        const p =
            this.screenToMapReference(
                x,
                y
            );
        const rx = p[0];
        const ry = p[1];
        for (
            const polygon of
            this.mapGeometry.land
        ) {
            if (
                this.pointInPolygon(
                    rx,
                    ry,
                    polygon
                )
            ) {
                return -1;
            }
        }
        for (
            const polygon of
            this.mapGeometry.abyss
        ) {
            if (
                this.pointInPolygon(
                    rx,
                    ry,
                    polygon
                )
            ) {
                return 3;
            }
        }
        for (
            const polygon of
            this.mapGeometry.deep
        ) {
            if (
                this.pointInPolygon(
                    rx,
                    ry,
                    polygon
                )
            ) {
                return 2;
            }
        }
        for (
            const polygon of
            this.mapGeometry.shallow
        ) {
            if (
                this.pointInPolygon(
                    rx,
                    ry,
                    polygon
                )
            ) {
                return 0;
            }
        }
        return 1;
    }
    makeBottom() {
        this.bottom = [];
        const rough =
            this.bottomType ===
            'Rocky'
                ? 19
                : this.bottomType ===
                    'Hard'
                    ? 10
                    : 5;
        const base =
            this.cross.y +
            this.cross.h -
            28;
        for (
            let x = 0;
            x <=
            this.cross.w;
            x += 12
        ) {
            const y =
                base -
                Math.abs(
                    Math.sin(
                        (
                            x +
                            this.ship.x
                        ) *
                        .035
                    )
                ) *
                rough -
                Math.abs(
                    Math.sin(
                        (
                            x +
                            this.ship.y
                        ) *
                        .081
                    )
                ) *
                rough *
                .35;
            this.bottom.push({
                x:
                    this.cross.x +
                    x,
                y
            });
        }
    }
    makeFish() {
        const byDepth = [
            [
                'Herring',
                'Cod',
                'Haddock',
                'Pollock'
            ],
            [
                'Cod',
                'Haddock',
                'Redfish',
                'Herring',
                'Pollock'
            ],
            [
                'Cod',
                'Haddock',
                'Redfish',
                'Pollock',
                'Shrimp'
            ],
            [
                'Redfish',
                'Pollock',
                'Shrimp',
                'Lobster'
            ]
        ];
        const choices =
            byDepth[
                this.depthBand
            ] ||
            byDepth[1];
        this.fish = [];
        for (
            let i = 0;
            i < 13;
            i++
        ) {
            const species =
                choices[
                    Math.floor(
                        Math.random() *
                        choices.length
                    )
                ];
            this.fish.push({
                species,
                x:
                    this.cross.x +
                    65 +
                    Math.random() *
                    (
                        this.cross.w -
                        105
                    ),
                y:
                    this.randomFishY(
                        species
                    ),
                phase:
                    Math.random() *
                    6.28,
                speed:
                    .6 +
                    Math.random() *
                    1.2
            });
        }
        if (
            Math.random() <
            .55
        ) {
            this.fish.push({
                species:
                    'Shark',
                x:
                    this.cross.x +
                    190 +
                    Math.random() *
                    160,
                y:
                    this.cross.y +
                    120 +
                    Math.random() *
                    90,
                phase: 0,
                speed: .8
            });
        }
        if (
            this.bottomType !==
            'Soft'
        ) {
            this.fish.push({
                species:
                    'Lobster',
                x:
                    this.cross.x +
                    250,
                y:
                    this.cross.y +
                    this.cross.h -
                    47,
                phase: 0,
                speed: .2
            });
        }
    }
    randomFishY(
        species = ''
    ) {
        if (
            species ===
                'Shrimp' ||
            species ===
                'Lobster'
        ) {
            return (
                this.cross.y +
                this.cross.h -
                48 -
                Math.random() *
                16
            );
        }
        return (
            this.cross.y +
            90 +
            Math.random() *
            (
                this.cross.h -
                145
            )
        );
    }
    checkCatches() {
        if (
            this.netBroken
        ) {
            return;
        }
        const n = {
            x:
                this.netX -
                17,
            y:
                this.netY -
                12,
            w: 34,
            h: 24
        };
        const caught = [];
        this.fish.forEach(
            (f, i) => {
                const r =
                    f.species ===
                    'Shark'
                        ? 18
                        : 10;
                const hit =
                    f.x + r >=
                        n.x &&
                    f.x - r <=
                        n.x +
                        n.w &&
                    f.y + r >=
                        n.y &&
                    f.y - r <=
                        n.y +
                        n.h;
                if (!hit) {
                    return;
                }
                if (
                    f.species ===
                    'Shark'
                ) {
                    this.netBroken =
                        true;
                    this.netMode =
                        'idle';
                    this.status =
                        'The shark has broken your net';
                    return;
                }
                const weight = {
                    Cod: 8,
                    Haddock: 6,
                    Redfish: 5,
                    Herring: 3,
                    Pollock: 7,
                    Shrimp: 2,
                    Lobster: 4
                }[
                    f.species
                ] || 4;
                if (
                    this.hold >=
                    this.holdMax
                ) {
                    this.status =
                        'Fish hold is full';
                    return;
                }
                this.hold =
                    Math.min(
                        this.holdMax,
                        this.hold +
                        weight
                    );
                this.lastCatch =
                    f.species;
                this.catchTimer =
                    1.2;
                caught.push(i);
            }
        );
        this.fish =
            this.fish.filter(
                (_, i) =>
                    !caught.includes(
                        i
                    )
            );
    }
    draw() {
        this.ctx.fillStyle =
            this.C.bg;
        this.ctx.fillRect(
            0,
            0,
            640,
            480
        );
        if (
            this.screen ===
            'map'
        ) {
            this.drawMap();
        }
        else {
            this.drawCross();
        }
        if (this.overlay) {
            this.drawOverlay(
                this.overlay
            );
        }
    }
    drawTopDownBoat(
        x,
        y,
        scale = 1
    ) {
        this.ctx.save();
        this.ctx.translate(
            x,
            y
        );
        this.ctx.scale(
            scale,
            scale
        );
        this.ctx.beginPath();
        this.ctx.moveTo(
            0,
            16
        );
        this.ctx.bezierCurveTo(
            10,
            8,
            9,
            -5,
            0,
            -15
        );
        this.ctx.bezierCurveTo(
            -9,
            -5,
            -10,
            8,
            0,
            16
        );
        this.ctx.closePath();
        this.ctx.fillStyle =
            this.C.white;
        this.ctx.fill();
        this.ctx.strokeStyle =
            this.C.black;
        this.ctx.lineWidth = 2;
        this.ctx.stroke();
        this.ctx.restore();
    }
    mapPoint(x, y) {
        return [
            this.map.x +
            (
                x /
                this.mapRef.w
            ) *
            this.map.w,
            this.map.y +
            (
                y /
                this.mapRef.h
            ) *
            this.map.h
        ];
    }
    mapPolygon(
        points,
        fill
    ) {
        if (
            !points.length
        ) {
            return;
        }
        const first =
            this.mapPoint(
                points[0][0],
                points[0][1]
            );
        this.ctx.beginPath();
        this.ctx.moveTo(
            first[0],
            first[1]
        );
        for (
            let i = 1;
            i <
            points.length;
            i++
        ) {
            const p =
                this.mapPoint(
                    points[i][0],
                    points[i][1]
                );
            this.ctx.lineTo(
                p[0],
                p[1]
            );
        }
        this.ctx.closePath();
        this.ctx.fillStyle =
            fill;
        this.ctx.fill();
    }
    mapLandPolygon(
        points
    ) {
        if (
            !points.length
        ) {
            return;
        }
        const first =
            this.mapPoint(
                points[0][0],
                points[0][1]
            );
        this.ctx.beginPath();
        this.ctx.moveTo(
            first[0],
            first[1]
        );
        for (
            let i = 1;
            i <
            points.length;
            i++
        ) {
            const p =
                this.mapPoint(
                    points[i][0],
                    points[i][1]
                );
            this.ctx.lineTo(
                p[0],
                p[1]
            );
        }
        this.ctx.closePath();
        this.ctx.fillStyle =
            this.C.land;
        this.ctx.fill();
        this.ctx.strokeStyle =
            this.C.coast;
        this.ctx.lineWidth = 2;
        this.ctx.stroke();
    }
    pointInPolygon(
        x,
        y,
        polygon
    ) {
        let inside = false;
        for (
            let i = 0,
                j =
                    polygon.length -
                    1;
            i <
            polygon.length;
            j = i++
        ) {
            const xi =
                polygon[i][0];
            const yi =
                polygon[i][1];
            const xj =
                polygon[j][0];
            const yj =
                polygon[j][1];
            const intersects =
                (
                    (yi > y) !==
                    (yj > y)
                ) &&
                (
                    x <
                    (
                        (
                            xj -
                            xi
                        ) *
                        (
                            y -
                            yi
                        )
                    ) /
                    (
                        yj -
                        yi
                    ) +
                    xi
                );
            if (intersects) {
                inside =
                    !inside;
            }
        }
        return inside;
    }
    screenToMapReference(
        x,
        y
    ) {
        return [
            (
                (
                    x -
                    this.map.x
                ) /
                this.map.w
            ) *
            this.mapRef.w,
            (
                (
                    y -
                    this.map.y
                ) /
                this.map.h
            ) *
            this.mapRef.h
        ];
    }
    buildMapGeometry() {
        return {
            land: [
                [
                    [0,0],
                    [103,0],
                    [95,17],
                    [95,55],
                    [88,83],
                    [86,100],
                    [75,110],
                    [60,114],
                    [51,107],
                    [41,121],
                    [24,111],
                    [11,122],
                    [0,130]
                ],
                [
                    [236,0],
                    [529,0],
                    [518,8],
                    [513,21],
                    [506,27],
                    [489,30],
                    [481,45],
                    [439,46],
                    [418,66],
                    [393,68],
                    [382,84],
                    [336,84],
                    [331,67],
                    [319,60],
                    [281,65],
                    [270,40],
                    [239,35]
                ]
            ],
            shallow: [
                [
                    [0,112],
                    [23,97],
                    [22,55],
                    [33,45],
                    [57,49],
                    [57,92],
                    [63,101],
                    [71,99],
                    [93,53],
                    [93,20],
                    [100,7],
                    [150,8],
                    [146,44],
                    [129,63],
                    [127,102],
                    [102,119],
                    [95,153],
                    [75,158],
                    [67,173],
                    [22,181],
                    [11,190],
                    [0,202]
                ],
                [
                    [229,7],
                    [236,38],
                    [269,44],
                    [281,69],
                    [325,65],
                    [336,88],
                    [384,87],
                    [396,70],
                    [423,67],
                    [439,55],
                    [458,45],
                    [481,45],
                    [489,30],
                    [506,27],
                    [518,8],
                    [492,7],
                    [477,4],
                    [474,13],
                    [458,21],
                    [394,20],
                    [390,25],
                    [391,49],
                    [383,52],
                    [379,59],
                    [353,59],
                    [350,54],
                    [337,51],
                    [333,22],
                    [287,22],
                    [269,18],
                    [264,6]
                ],
                [
                    [197,177],
                    [184,174],
                    [167,180],
                    [157,193],
                    [143,216],
                    [122,219],
                    [112,238],
                    [100,247],
                    [71,251],
                    [60,262],
                    [57,277],
                    [47,284],
                    [45,296],
                    [48,320],
                    [51,342],
                    [58,359],
                    [70,372],
                    [78,376],
                    [114,377],
                    [126,365],
                    [151,356],
                    [165,328],
                    [178,327],
                    [192,316],
                    [199,301],
                    [199,279],
                    [205,271],
                    [206,257],
                    [220,244],
                    [223,232],
                    [219,200],
                    [210,187]
                ],
                [
                    [605,5],
                    [559,7],
                    [555,28],
                    [528,51],
                    [520,79],
                    [510,87],
                    [489,91],
                    [485,112],
                    [480,118],
                    [454,120],
                    [437,139],
                    [420,146],
                    [409,171],
                    [405,206],
                    [391,220],
                    [392,254],
                    [395,292],
                    [409,309],
                    [419,320],
                    [438,353],
                    [455,370],
                    [481,391],
                    [482,400],
                    [475,396],
                    [466,400],
                    [470,418],
                    [480,416],
                    [484,402],
                    [505,410],
                    [520,402],
                    [524,391],
                    [548,371],
                    [555,356],
                    [557,330],
                    [572,315],
                    [582,301],
                    [587,270],
                    [587,229],
                    [602,205],
                    [600,164],
                    [608,145],
                    [610,80]
                ],
                [
                    [7,443],
                    [9,481],
                    [187,481],
                    [192,477],
                    [190,467],
                    [176,458],
                    [166,444],
                    [154,441],
                    [146,433],
                    [109,415],
                    [54,417],
                    [45,421],
                    [30,439]
                ]
            ],
            deep: [
                [
                    [151,0],
                    [169,7],
                    [171,33],
                    [184,46],
                    [196,57],
                    [202,69],
                    [209,101],
                    [209,134],
                    [224,145],
                    [242,158],
                    [258,164],
                    [268,185],
                    [286,218],
                    [292,252],
                    [290,281],
                    [288,323],
                    [276,342],
                    [276,352],
                    [286,372],
                    [292,385],
                    [296,410],
                    [299,438],
                    [308,459],
                    [320,478],
                    [335,482],
                    [444,482],
                    [436,476],
                    [435,462],
                    [419,454],
                    [417,434],
                    [403,422],
                    [399,401],
                    [383,386],
                    [379,362],
                    [363,340],
                    [361,308],
                    [343,296],
                    [345,274],
                    [336,260],
                    [335,239],
                    [321,227],
                    [316,204],
                    [299,195],
                    [295,170],
                    [281,158],
                    [268,134],
                    [242,128],
                    [232,91],
                    [219,51],
                    [205,39],
                    [190,25],
                    [190,7],
                    [184,7]
                ]
            ],
            abyss: [
                [
                    [315,488],
                    [320,478],
                    [327,462],
                    [335,454],
                    [361,453],
                    [390,462],
                    [403,479],
                    [410,488]
                ],
                [
                    [569,488],
                    [569,478],
                    [581,448],
                    [594,441],
                    [595,407],
                    [607,358],
                    [616,352],
                    [616,488]
                ]
            ],
            facilities: [
                {
                    x: 31,
                    y: 51,
                    w: 23,
                    h: 41
                },
                {
                    x: 352,
                    y: 28,
                    w: 29,
                    h: 29
                }
            ]
        };
    }
    drawMap() {
        const r =
            this.map;
        const g =
            this.mapGeometry;
        this.ctx.fillStyle =
            this.C.water1;
        this.ctx.fillRect(
            r.x,
            r.y,
            r.w,
            r.h
        );
        g.deep.forEach(
            polygon =>
                this.mapPolygon(
                    polygon,
                    this.C.water2
                )
        );
        g.abyss.forEach(
            polygon =>
                this.mapPolygon(
                    polygon,
                    this.C.water3
                )
        );
        g.shallow.forEach(
            polygon =>
                this.mapPolygon(
                    polygon,
                    this.C.water0
                )
        );
        g.land.forEach(
            polygon =>
                this.mapLandPolygon(
                    polygon
                )
        );
        g.facilities.forEach(
            f => {
                const a =
                    this.mapPoint(
                        f.x,
                        f.y
                    );
                const b =
                    this.mapPoint(
                        f.x +
                            f.w,
                        f.y +
                            f.h
                    );
                this.ctx.fillStyle =
                    this.C.black;
                this.ctx.fillRect(
                    a[0],
                    a[1],
                    b[0] -
                        a[0],
                    b[1] -
                        a[1]
                );
                this.ctx.strokeStyle =
                    this.C.coast;
                this.ctx.lineWidth =
                    1;
                this.ctx.strokeRect(
                    a[0] + .5,
                    a[1] + .5,
                    b[0] -
                        a[0] -
                        1,
                    b[1] -
                        a[1] -
                        1
                );
            }
        );
        this.box(
            r.x,
            r.y,
            r.w,
            r.h
        );
        this.drawTopDownBoat(
            this.ship.x,
            this.ship.y,
            .9
        );
        this.box(
            466,
            28,
            110,
            42
        );
        this.drawText(
            this.season,
            486,
            41,
            this.C.fg,
            8
        );
        this.drawText(
            'DEPTH SCALE',
            462,
            94,
            this.C.fg,
            8
        );
        [
            [
                this.C.water0,
                '0-100M'
            ],
            [
                this.C.water1,
                '100-200M'
            ],
            [
                this.C.water2,
                '200-1000M'
            ],
            [
                this.C.water3,
                '1000+M'
            ]
        ].forEach(
            (band, i) => {
                const y =
                    124 +
                    i * 54;
                this.ctx.fillStyle =
                    band[0];
                this.ctx.fillRect(
                    452,
                    y,
                    46,
                    26
                );
                this.box(
                    452,
                    y,
                    46,
                    26
                );
                this.drawText(
                    band[1],
                    510,
                    y + 5,
                    this.C.fg,
                    8
                );
            }
        );
        /*
         * Preserve the original published instructions even
         * though ordinary mouse control is also supported.
         */
        this.box(
            18,
            356,
            594,
            54
        );
        this.drawText(
            'To sail your ship, move the trackball.',
            28,
            365,
            this.C.fg,
            8
        );
        this.drawText(
            'To start fishing, press ACTION',
            28,
            386,
            this.C.fg,
            8
        );
        this.drawMeters(
            424
        );
    }
    drawCross() {
        const c =
            this.cross;
        this.ctx.fillStyle =
            this.C.water1;
        this.ctx.fillRect(
            c.x,
            c.y,
            c.w,
            c.h
        );
        this.ctx.fillStyle =
            this.C.water2;
        this.ctx.fillRect(
            c.x,
            c.y,
            c.w,
            42
        );
        [
            25,
            50,
            75,
            100
        ].forEach(
            (d, i) => {
                this.drawText(
                    String(d),
                    28,
                    c.y +
                        64 +
                        i *
                        58,
                    this.C.fg,
                    8
                );
            }
        );
        this.ctx.beginPath();
        this.ctx.moveTo(
            c.x,
            c.y +
                c.h
        );
        this.bottom.forEach(
            p =>
                this.ctx.lineTo(
                    p.x,
                    p.y
                )
        );
        this.ctx.lineTo(
            c.x +
                c.w,
            c.y +
                c.h
        );
        this.ctx.closePath();
        this.ctx.fillStyle =
            this.C.bottom;
        this.ctx.fill();
        this.drawShip(
            c.x + 62,
            c.y + 31,
            1,
            this.direction
        );
        this.fish.forEach(
            f =>
                this.drawFish(f)
        );
        if (
            this.netMode !==
                'idle' ||
            this.netBroken
        ) {
            this.drawNet();
        }
        this.box(
            c.x,
            c.y,
            c.w,
            c.h
        );
        [
            'Cod',
            'Haddock',
            'Redfish',
            'Herring',
            'Pollock',
            'Shrimp',
            'Lobster',
            'Shark'
        ].forEach(
            (s, i) => {
                const y =
                    28 +
                    i * 25;
                this.drawText(
                    s,
                    492,
                    y,
                    this.C.fg,
                    8
                );
                this.drawFish({
                    species: s,
                    x: 590,
                    y:
                        y + 7,
                    icon: true
                });
            }
        );
        this.drawText(
            'Soft',
            492,
            230,
            this.C.fg,
            8
        );
        this.drawText(
            'Hard',
            492,
            257,
            this.C.fg,
            8
        );
        this.drawText(
            'Rocky',
            492,
            284,
            this.C.fg,
            8
        );
        this.ctx.fillStyle =
            '#7A5A3A';
        this.ctx.fillRect(
            586,
            233,
            28,
            7
        );
        this.ctx.fillStyle =
            '#9C7C52';
        this.ctx.fillRect(
            586,
            260,
            28,
            7
        );
        this.ctx.fillStyle =
            '#806040';
        this.poly([
            [586,296],
            [594,280],
            [603,289],
            [612,278],
            [616,296]
        ]);
        this.box(
            18,
            324,
            594,
            48
        );
        this.drawText(
            this.status,
            27,
            337,
            this.netBroken
                ? this.C.red
                : this.C.fg,
            8
        );
        const names = [
            'TURN',
            'DRAG',
            'TRAWL',
            'MAP',
            'HELP',
            'MENU'
        ];
        const xs = [
            28,
            112,
            197,
            286,
            455,
            535
        ];
        const ws = [
            74,
            74,
            80,
            72,
            70,
            68
        ];
        this.commandRects = [];
        names.forEach(
            (name, i) => {
                const r = {
                    x:
                        xs[i],
                    y:
                        380,
                    w:
                        ws[i],
                    h:
                        38,
                    command:
                        name
                };
                this.commandRects.push(
                    r
                );
                this.button(
                    r,
                    name,
                    (
                        name ===
                            'DRAG' &&
                        this.netMode ===
                            'drag'
                    ) ||
                    (
                        name ===
                            'TRAWL' &&
                        this.netMode ===
                            'trawl'
                    )
                );
            }
        );
        this.drawMeters(
            442
        );
        if (this.lastCatch) {
            this.drawText(
                'Caught: ' +
                    this.lastCatch,
                425,
                311,
                this.C.yellow,
                8
            );
        }
        this.drawPointer();
    }
    drawMeters(y) {
        this.drawText(
            'Fish Hold: E',
            24,
            y + 5,
            this.C.fg,
            8
        );
        this.bar(
            146,
            y,
            120,
            23,
            this.hold /
                this.holdMax,
            this.C.cyan
        );
        this.drawText(
            'Fuel: E',
            290,
            y + 5,
            this.C.fg,
            8
        );
        this.bar(
            365,
            y,
            247,
            23,
            this.fuel /
                100,
            this.fuel <
                20
                ? this.C.red
                : this.C.fg
        );
    }
    drawShip(
        x,
        y,
        s = 1,
        dir = 1
    ) {
        this.ctx.save();
        this.ctx.translate(
            x,
            y
        );
        this.ctx.scale(
            dir * s,
            s
        );
        this.ctx.fillStyle =
            this.C.fg;
        this.poly([
            [-28,8],
            [30,8],
            [20,20],
            [-23,20]
        ]);
        this.ctx.fillRect(
            -14,
            -5,
            23,
            14
        );
        this.ctx.fillRect(
            -7,
            -13,
            4,
            9
        );
        this.ctx.fillStyle =
            this.C.bg;
        this.ctx.fillRect(
            -10,
            -2,
            6,
            5
        );
        this.ctx.fillRect(
            0,
            -2,
            6,
            5
        );
        this.ctx.restore();
    }
    drawFish(f) {
        const x =
            f.x;
        const y =
            f.y;
        const s =
            f.species;
        if (
            s ===
            'Shark'
        ) {
            this.ctx.fillStyle =
                '#B0B0B0';
            this.poly([
                [x-22,y],
                [x-9,y-8],
                [x+11,y-6],
                [x+18,y-15],
                [x+21,y-5],
                [x+30,y],
                [x+21,y+4],
                [x+17,y+13],
                [x+9,y+5],
                [x-10,y+7]
            ]);
            return;
        }
        if (
            s ===
            'Shrimp'
        ) {
            this.ctx.strokeStyle =
                '#FFAAAA';
            this.ctx.lineWidth =
                2;
            this.ctx.beginPath();
            this.ctx.arc(
                x,
                y,
                7,
                .4,
                5.1
            );
            this.ctx.stroke();
            return;
        }
        if (
            s ===
            'Lobster'
        ) {
            this.ctx.strokeStyle =
                '#FF8844';
            this.ctx.lineWidth =
                2;
            this.ctx.strokeRect(
                x - 6,
                y - 4,
                12,
                8
            );
            this.ctx.beginPath();
            this.ctx.moveTo(
                x - 6,
                y
            );
            this.ctx.lineTo(
                x - 14,
                y - 6
            );
            this.ctx.moveTo(
                x + 6,
                y
            );
            this.ctx.lineTo(
                x + 14,
                y - 6
            );
            this.ctx.stroke();
            return;
        }
        const size =
            f.icon
                ? 7
                : s ===
                    'Herring'
                    ? 8
                    : 10;
        const colors = {
            Cod:
                '#E6E6A0',
            Haddock:
                '#C0D8FF',
            Redfish:
                '#FF7777',
            Herring:
                '#C8FFFF',
            Pollock:
                '#B8E090'
        };
        this.ctx.fillStyle =
            colors[s] ||
            this.C.fg;
        this.ctx.beginPath();
        this.ctx.ellipse(
            x,
            y,
            size,
            size * .48,
            0,
            0,
            6.28
        );
        this.ctx.fill();
        this.poly([
            [x-size,y],
            [x-size-6,y-4],
            [x-size-6,y+4]
        ]);
    }
    drawNet() {
        const b = {
            x:
                this.netX -
                17,
            y:
                this.netY -
                12,
            w: 34,
            h: 24
        };
        this.ctx.strokeStyle =
            this.netBroken
                ? this.C.red
                : this.C.yellow;
        this.ctx.lineWidth =
            1;
        if (
            this.netBroken
        ) {
            this.ctx.beginPath();
            this.ctx.moveTo(
                b.x,
                b.y
            );
            this.ctx.lineTo(
                b.x + 13,
                b.y + 11
            );
            this.ctx.lineTo(
                b.x + 4,
                b.y + b.h
            );
            this.ctx.moveTo(
                b.x + b.w,
                b.y
            );
            this.ctx.lineTo(
                b.x + 19,
                b.y + 13
            );
            this.ctx.lineTo(
                b.x + 30,
                b.y + b.h
            );
            this.ctx.stroke();
            return;
        }
        this.ctx.strokeRect(
            b.x,
            b.y,
            b.w,
            b.h
        );
        for (
            let x =
                b.x + 6;
            x <
            b.x +
            b.w;
            x += 6
        ) {
            this.ctx.beginPath();
            this.ctx.moveTo(
                x,
                b.y
            );
            this.ctx.lineTo(
                x,
                b.y +
                b.h
            );
            this.ctx.stroke();
        }
        for (
            let y =
                b.y + 6;
            y <
            b.y +
            b.h;
            y += 6
        ) {
            this.ctx.beginPath();
            this.ctx.moveTo(
                b.x,
                y
            );
            this.ctx.lineTo(
                b.x +
                b.w,
                y
            );
            this.ctx.stroke();
        }
        this.ctx.beginPath();
        this.ctx.moveTo(
            b.x,
            b.y +
                b.h / 2
        );
        this.ctx.lineTo(
            this.cross.x +
                72,
            this.cross.y +
                49
        );
        this.ctx.stroke();
    }
    drawPointer() {
        if (
            this.netMode !==
            'idle'
        ) {
            return;
        }
        const x =
            this.simulator.cursorX;
        const y =
            this.simulator.cursorY;
        if (
            this.pointer.complete &&
            this.pointer.naturalWidth >
                0
        ) {
            this.ctx.drawImage(
                this.pointer,
                x,
                y,
                20,
                20
            );
        }
    }
    drawOverlay(text) {
        this.ctx.fillStyle =
            'rgba(0,0,0,.94)';
        this.ctx.fillRect(
            55,
            45,
            530,
            380
        );
        this.box(
            55,
            45,
            530,
            380
        );
        let y = 67;
        String(text)
            .split('\n')
            .forEach(
                line => {
                    this.drawText(
                        line,
                        76,
                        y,
                        this.C.fg,
                        8
                    );
                    y += 22;
                }
            );
    }
    hitCommand(x, y) {
        const r =
            this.commandRects.find(
                r =>
                    x >=
                        r.x &&
                    x <
                        r.x +
                        r.w &&
                    y >=
                        r.y &&
                    y <
                        r.y +
                        r.h
            );
        return r
            ? r.command
            : null;
    }
    button(
        r,
        label,
        on = false
    ) {
        if (on) {
            this.ctx.fillStyle =
                this.C.fg;
            this.ctx.fillRect(
                r.x,
                r.y,
                r.w,
                r.h
            );
        }
        this.box(
            r.x,
            r.y,
            r.w,
            r.h
        );
        this.drawText(
            label,
            r.x +
                Math.max(
                    4,
                    (
                        r.w -
                        label.length *
                        8
                    ) /
                    2
                ),
            r.y + 11,
            on
                ? this.C.bg
                : this.C.fg,
            8
        );
    }
    bar(
        x,
        y,
        w,
        h,
        ratio,
        color
    ) {
        this.box(
            x,
            y,
            w,
            h
        );
        this.ctx.fillStyle =
            color;
        this.ctx.fillRect(
            x + 4,
            y + 4,
            (
                w -
                8
            ) *
            this.clamp(
                ratio,
                0,
                1
            ),
            h - 8
        );
    }
    box(
        x,
        y,
        w,
        h
    ) {
        this.ctx.strokeStyle =
            this.C.fg;
        this.ctx.lineWidth =
            1;
        this.ctx.strokeRect(
            x + .5,
            y + .5,
            w - 1,
            h - 1
        );
    }
    poly(points) {
        this.ctx.beginPath();
        this.ctx.moveTo(
            points[0][0],
            points[0][1]
        );
        for (
            let i = 1;
            i <
            points.length;
            i++
        ) {
            this.ctx.lineTo(
                points[i][0],
                points[i][1]
            );
        }
        this.ctx.closePath();
        this.ctx.fill();
    }
    clamp(
        v,
        min,
        max
    ) {
        return Math.max(
            min,
            Math.min(
                max,
                v
            )
        );
    }
}
window.ICON_PROGRAMS =
    window.ICON_PROGRAMS ||
    {};
window.ICON_PROGRAMS[11] =
    OffshoreFishingProgram;