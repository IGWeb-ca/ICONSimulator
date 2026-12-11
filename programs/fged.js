// fgED reconstruction for the Unisys ICON simulator
// Reconstructed from surviving period screenshots and photographs.
//
// Known historical UI evidence:
//   fged      (84 04 01)
//
// Right-side controls:
//   LINE
//   REPEAT LINE
//   DRAW
//   RECTANGLE
//   RECTANGLE FILL
//
// Bottom controls:
//   EXIT
//   SMALL
//   MEDIUM
//   LARGE
//   PENCIL
//   ERASER
//
// The original software is lost. Undocumented screens, storage,
// animation and C-code export functions are intentionally not invented.
class FgedProgram extends Program {
    constructor(simulator) {
        super(simulator);
        /*
         * Layout scaled from the surviving printed screenshot
         * to the simulator's 640x480 logical screen.
         */
        this.layout = {
            canvas: {
                x: 72,
                y: 102,
                w: 340,
                h: 273
            },
            rightX: 418,
            rightW: 158,
            rightH: 45,
            rightYs: [
                66,
                117,
                167,
                216,
                264,
                313,
                362
            ],
            bottomY: 394,
            bottomH: 52,
            bottomXs: [
                74,
                130,
                188,
                246,
                304,
                362
            ],
            bottomWs: [
                50,
                52,
                52,
                52,
                52,
                52
            ]
        };
        /*
         * The real-hardware photograph shows a light-on-dark
         * monochrome appearance.
         */
        this.fg = '#C8FFFF';
        this.bg = '#000000';
        /*
         * The printed screenshot has DRAW, SMALL and PENCIL
         * selected, so those are our initial settings.
         */
        this.mode = 'draw';
        this.brushSize = 'small';
        this.medium = 'pencil';
        this.actionHeld = false;
        this.actionConsumed = false;
        this.strokeActive = false;
        this.lastPoint = null;
        /*
         * Used by LINE / RECTANGLE tools.
         */
        this.anchorPoint = null;
        /*
         * REPEAT LINE reuses the vector from the last LINE.
         * This is a conservative interpretation of the visible
         * control name.
         */
        this.lastLineVector = null;
        this.animFrame = null;
        /*
         * ICON pointer sprite already used by Input Test.
         */
        this.pointer = new Image();
        this.pointer.src = 'icon-pointer-white.png';
        /*
         * Drawing is stored separately from the UI so the screen
         * can be redrawn continuously as the trackball moves.
         */
        this.artCanvas = document.createElement('canvas');
        this.artCanvas.width = this.layout.canvas.w;
        this.artCanvas.height = this.layout.canvas.h;
        this.artCtx = this.artCanvas.getContext('2d');
        this.artCtx.imageSmoothingEnabled = false;
        this.clearArtwork();
        /*
         * Bound event-handler references for cleanup.
         */
        this.boundCanvasDown = null;
        this.boundCanvasUp = null;
        this.boundCanvasLeave = null;
    }
    static get menuTitle() {
        return 'fgED';
    }
    static get menuKind() {
        return 'Re-Creation';
    }
    start() {
        super.start();
        this.bindPointerControls();
        this.draw();
        this.loop();
    }
    stop() {
        if (this.animFrame) {
            cancelAnimationFrame(this.animFrame);
            this.animFrame = null;
        }
        this.unbindPointerControls();
    }
    loop() {
        this.updateContinuousDraw();
        this.draw();
        this.animFrame = requestAnimationFrame(
            () => this.loop()
        );
    }
    /*
     * Keyboard handling.
     *
     * The real ICON had dedicated ACTION keys which could be
     * held with one hand while the trackball was moved with the
     * other.
     *
     * On a normal PC, holding Space or Enter while dragging the
     * simulated trackball provides the same two-handed operation.
     */
    handleInput(event) {
        if (this.exitRequested(event)) {
            event.preventDefault?.();
            this.simulator.programManager.stop();
            return;
        }
        if (
            event.key === ' ' ||
            event.key === 'Enter' ||
            event.key === 'F13' ||
            event.key === 'F14' ||
            event.key === 'ActionL' ||
            event.key === 'ActionR'
        ) {
            event.preventDefault?.();
            this.actionDown();
        }
    }
    handleRelease(event) {
        if (
            event.key === ' ' ||
            event.key === 'Enter' ||
            event.key === 'F13' ||
            event.key === 'F14' ||
            event.key === 'ActionL' ||
            event.key === 'ActionR'
        ) {
            event.preventDefault?.();
            this.actionUp();
        }
    }
    /*
     * The on-screen ACTION keys (either keyboard, rendered or photo)
     * arrive through handleInput()/handleRelease() as 'ActionL' and
     * 'ActionR', so they need no listeners here.
     *
     * Direct mouse drawing on the CRT is also supported as a
     * simulator convenience. It behaves like positioning the
     * pointer and holding ACTION.
     */
    bindPointerControls() {
        this.boundCanvasDown = (event) => {
            if (event.button !== 0) {
                return;
            }
            this.updateCursorFromMouse(event);
            this.actionDown();
        };
        this.boundCanvasUp = () => {
            this.actionUp();
        };
        this.boundCanvasLeave = () => {
            if (this.actionHeld) {
                this.actionUp();
            }
        };
        this.canvas.addEventListener(
            'mousedown',
            this.boundCanvasDown
        );
        window.addEventListener(
            'mouseup',
            this.boundCanvasUp
        );
        this.canvas.addEventListener(
            'mouseleave',
            this.boundCanvasLeave
        );
    }
    unbindPointerControls() {
        if (this.boundCanvasDown) {
            this.canvas.removeEventListener(
                'mousedown',
                this.boundCanvasDown
            );
        }
        if (this.boundCanvasUp) {
            window.removeEventListener(
                'mouseup',
                this.boundCanvasUp
            );
        }
        if (this.boundCanvasLeave) {
            this.canvas.removeEventListener(
                'mouseleave',
                this.boundCanvasLeave
            );
        }
    }
    updateCursorFromMouse(event) {
        const rect =
            this.canvas.getBoundingClientRect();
        const scaleX =
            this.canvas.width / rect.width;
        const scaleY =
            this.canvas.height / rect.height;
        this.simulator.cursorX =
            Math.max(
                0,
                Math.min(
                    639,
                    (event.clientX - rect.left) *
                        scaleX
                )
            );
        this.simulator.cursorY =
            Math.max(
                0,
                Math.min(
                    479,
                    (event.clientY - rect.top) *
                        scaleY
                )
            );
    }
    /*
     * ACTION press.
     */
    actionDown() {
        if (this.actionHeld) {
            return;
        }
        this.actionHeld = true;
        this.actionConsumed = false;
        const point =
            this.pointerPoint();
        const control =
            this.hitControl(
                point.x,
                point.y
            );
        /*
         * Pointer is over a menu/control button.
         */
        if (control) {
            this.activateControl(control);
            this.actionConsumed = true;
            return;
        }
        /*
         * Pointer isn't inside the drawing area.
         */
        if (
            !this.pointInRect(
                point.x,
                point.y,
                this.layout.canvas
            )
        ) {
            this.actionConsumed = true;
            return;
        }
        const artPoint =
            this.toArtworkPoint(
                point.x,
                point.y
            );
        /*
         * DRAW is continuous while ACTION remains held.
         */
        if (this.mode === 'draw') {
            this.strokeActive = true;
            this.lastPoint = artPoint;
            this.drawDot(artPoint);
            return;
        }
        /*
         * Geometric tools operate using discrete ACTION clicks.
         */
        this.actionConsumed = true;
        this.handleGeometryAction(
            artPoint
        );
    }
    actionUp() {
        this.actionHeld = false;
        this.actionConsumed = false;
        this.strokeActive = false;
        this.lastPoint = null;
    }
    /*
     * Called continuously while ACTION is held in DRAW mode.
     */
    updateContinuousDraw() {
        if (
            !this.actionHeld ||
            this.actionConsumed ||
            !this.strokeActive ||
            this.mode !== 'draw'
        ) {
            return;
        }
        const point =
            this.pointerPoint();
        if (
            !this.pointInRect(
                point.x,
                point.y,
                this.layout.canvas
            )
        ) {
            return;
        }
        const current =
            this.toArtworkPoint(
                point.x,
                point.y
            );
        if (!this.lastPoint) {
            this.lastPoint = current;
            this.drawDot(current);
            return;
        }
        if (
            current.x !== this.lastPoint.x ||
            current.y !== this.lastPoint.y
        ) {
            this.drawStroke(
                this.lastPoint,
                current
            );
            this.lastPoint = current;
        }
    }
    /*
     * LINE and rectangle controls use two ACTION clicks:
     *
     * first click  = first endpoint/corner
     * second click = second endpoint/corner
     */
    handleGeometryAction(point) {
        if (this.mode === 'repeat-line') {
            if (this.lastLineVector) {
                const end = {
                    x:
                        point.x +
                        this.lastLineVector.x,
                    y:
                        point.y +
                        this.lastLineVector.y
                };
                this.drawStroke(
                    point,
                    end
                );
            }
            return;
        }
        if (!this.anchorPoint) {
            this.anchorPoint = point;
            return;
        }
        const start =
            this.anchorPoint;
        const end =
            point;
        this.anchorPoint = null;
        if (this.mode === 'line') {
            this.drawStroke(
                start,
                end
            );
            this.lastLineVector = {
                x: end.x - start.x,
                y: end.y - start.y
            };
            return;
        }
        if (
            this.mode === 'rectangle' ||
            this.mode === 'rectangle-fill'
        ) {
            this.drawRectangle(
                start,
                end,
                this.mode ===
                    'rectangle-fill'
            );
        }
    }
    activateControl(control) {
        switch (control) {
            case 'exit':
                this.simulator.programManager.stop();
                return;
            case 'small':
            case 'medium':
            case 'large':
                this.brushSize = control;
                return;
            case 'pencil':
            case 'eraser':
                this.medium = control;
                return;
            case 'line':
            case 'repeat-line':
            case 'draw':
            case 'rectangle':
            case 'rectangle-fill':
                this.mode = control;
                this.anchorPoint = null;
                return;
            default:
                return;
        }
    }
    /*
     * Artwork operations
     */
    clearArtwork() {
        this.artCtx.save();
        this.artCtx.fillStyle =
            this.bg;
        this.artCtx.fillRect(
            0,
            0,
            this.artCanvas.width,
            this.artCanvas.height
        );
        this.artCtx.restore();
    }
    brushWidth() {
        if (this.brushSize === 'large') {
            return 5;
        }
        if (this.brushSize === 'medium') {
            return 3;
        }
        return 1;
    }
    drawingColor() {
        return (
            this.medium === 'eraser'
                ? this.bg
                : this.fg
        );
    }
    /*
     * The ICON's screen had no blended pixels, so artwork is plotted one whole
     * pixel at a time. The canvas's own lines and arcs would be smoothed.
     */
    drawDot(point) {
        this.artCtx.fillStyle = this.drawingColor();
        const r = (this.brushWidth() - 1) / 2;
        for (let dy = -r; dy <= r; dy++) {
            for (let dx = -r; dx <= r; dx++) {
                // Round off the corners of the largest brush.
                if (dx * dx + dy * dy <= r * r + 1) {
                    this.artCtx.fillRect(point.x + dx, point.y + dy, 1, 1);
                }
            }
        }
    }
    // Bresenham's line, with the brush stamped at every step.
    drawStroke(start, end) {
        let { x, y } = start;
        const dx = Math.abs(end.x - x);
        const dy = -Math.abs(end.y - y);
        const stepX = x < end.x ? 1 : -1;
        const stepY = y < end.y ? 1 : -1;
        let error = dx + dy;
        for (;;) {
            this.drawDot({ x, y });
            if (x === end.x && y === end.y) {
                return;
            }
            const doubled = 2 * error;
            if (doubled >= dy) {
                error += dy;
                x += stepX;
            }
            if (doubled <= dx) {
                error += dx;
                y += stepY;
            }
        }
    }
    drawRectangle(start, end, filled) {
        if (filled) {
            this.artCtx.fillStyle = this.drawingColor();
            // Both corners are included, as in the outline.
            this.artCtx.fillRect(
                Math.min(start.x, end.x),
                Math.min(start.y, end.y),
                Math.abs(end.x - start.x) + 1,
                Math.abs(end.y - start.y) + 1
            );
            return;
        }
        const corners = [
            start,
            { x: end.x, y: start.y },
            end,
            { x: start.x, y: end.y }
        ];
        corners.forEach((corner, i) =>
            this.drawStroke(corner, corners[(i + 1) % 4])
        );
    }
    /*
     * Coordinate utilities
     */
    pointerPoint() {
        return {
            x:
                Math.max(
                    0,
                    Math.min(
                        639,
                        this.simulator.cursorX
                    )
                ),
            y:
                Math.max(
                    0,
                    Math.min(
                        479,
                        this.simulator.cursorY
                    )
                )
        };
    }
    toArtworkPoint(x, y) {
        const c =
            this.layout.canvas;
        return {
            x:
                Math.max(
                    0,
                    Math.min(
                        c.w - 1,
                        Math.round(
                            x - c.x
                        )
                    )
                ),
            y:
                Math.max(
                    0,
                    Math.min(
                        c.h - 1,
                        Math.round(
                            y - c.y
                        )
                    )
                )
        };
    }
    pointInRect(
        x,
        y,
        rect
    ) {
        return (
            x >= rect.x &&
            x < rect.x + rect.w &&
            y >= rect.y &&
            y < rect.y + rect.h
        );
    }
    /*
     * Determine which fgED control lies under the pointer.
     */
    hitControl(x, y) {
        const lx =
            this.layout;
        /*
         * The first two right-hand boxes are visibly blank
         * in both surviving references.
         */
        const rightControls = [
            null,
            null,
            'line',
            'repeat-line',
            'draw',
            'rectangle',
            'rectangle-fill'
        ];
        for (
            let i = 0;
            i < lx.rightYs.length;
            i++
        ) {
            const rect = {
                x: lx.rightX,
                y: lx.rightYs[i],
                w: lx.rightW,
                h: lx.rightH
            };
            if (
                this.pointInRect(
                    x,
                    y,
                    rect
                )
            ) {
                return rightControls[i];
            }
        }
        const bottomControls = [
            'exit',
            'small',
            'medium',
            'large',
            'pencil',
            'eraser'
        ];
        for (
            let i = 0;
            i < lx.bottomXs.length;
            i++
        ) {
            const rect = {
                x: lx.bottomXs[i],
                y: lx.bottomY,
                w: lx.bottomWs[i],
                h: lx.bottomH
            };
            if (
                this.pointInRect(
                    x,
                    y,
                    rect
                )
            ) {
                return bottomControls[i];
            }
        }
        return null;
    }
    /*
     * Complete screen redraw.
     */
    draw() {
        this.ctx.fillStyle =
            this.bg;
        this.ctx.fillRect(
            0,
            0,
            640,
            480
        );
        /*
         * Surviving title/version/date text.
         */
        this.drawText(
            'fged',
            74,
            42,
            this.fg,
            16
        );
        this.drawText(
            '(84 04 01)',
            208,
            42,
            this.fg,
            16
        );
        /*
         * Artwork viewport.
         */
        const c =
            this.layout.canvas;
        this.ctx.drawImage(
            this.artCanvas,
            c.x,
            c.y,
            c.w,
            c.h
        );
        this.strokeBox(
            c.x,
            c.y,
            c.w,
            c.h
        );
        /*
         * Right-hand controls.
         */
        const rightLabels = [
            '',
            '',
            'LINE',
            'REPEAT LINE',
            'DRAW',
            'RECTANGLE',
            'RECTANGLE FILL'
        ];
        const rightIds = [
            null,
            null,
            'line',
            'repeat-line',
            'draw',
            'rectangle',
            'rectangle-fill'
        ];
        for (
            let i = 0;
            i < this.layout.rightYs.length;
            i++
        ) {
            this.drawButton(
                this.layout.rightX,
                this.layout.rightYs[i],
                this.layout.rightW,
                this.layout.rightH,
                rightLabels[i],
                rightIds[i] === this.mode
            );
        }
        /*
         * Bottom controls.
         */
        const bottomLabels = [
            'EXIT',
            'SMALL',
            'MEDIUM',
            'LARGE',
            'PENCIL',
            'ERASER'
        ];
        const bottomIds = [
            'exit',
            'small',
            'medium',
            'large',
            'pencil',
            'eraser'
        ];
        for (
            let i = 0;
            i < this.layout.bottomXs.length;
            i++
        ) {
            const id =
                bottomIds[i];
            const selected =
                id === this.brushSize ||
                id === this.medium;
            this.drawButton(
                this.layout.bottomXs[i],
                this.layout.bottomY,
                this.layout.bottomWs[i],
                this.layout.bottomH,
                bottomLabels[i],
                selected
            );
        }
        /*
         * Show a small temporary cross after the first click
         * of LINE or RECTANGLE.
         */
        if (this.anchorPoint) {
            const sx =
                c.x + .5 +
                this.anchorPoint.x;
            const sy =
                c.y + .5 +
                this.anchorPoint.y;
            this.ctx.strokeStyle =
                this.fg;
            this.ctx.lineWidth = 1;
            this.ctx.beginPath();
            this.ctx.moveTo(
                sx - 3,
                sy
            );
            this.ctx.lineTo(
                sx + 3,
                sy
            );
            this.ctx.moveTo(
                sx,
                sy - 3
            );
            this.ctx.lineTo(
                sx,
                sy + 3
            );
            this.ctx.stroke();
        }
        /*
         * Pointer is always drawn last.
         */
        this.drawPointer();
    }
    strokeBox(
        x,
        y,
        w,
        h
    ) {
        this.ctx.strokeStyle =
            this.fg;
        this.ctx.lineWidth = 1;
        this.ctx.strokeRect(
            x + 0.5,
            y + 0.5,
            w - 1,
            h - 1
        );
    }
    drawButton(
        x,
        y,
        w,
        h,
        label,
        selected
    ) {
        if (selected) {
            this.ctx.fillStyle =
                this.fg;
            this.ctx.fillRect(
                x,
                y,
                w,
                h
            );
        }
        this.strokeBox(
            x,
            y,
            w,
            h
        );
        if (!label) {
            return;
        }
        const textColor =
            selected
                ? this.bg
                : this.fg;
        const textWidth =
            label.length * 8;
        const tx =
            Math.round(
                x +
                Math.max(
                    2,
                    (w - textWidth) / 2
                )
            );
        const ty =
            Math.round(
                y +
                (h - TEXT_CELL_HEIGHT) / 2
            );
        this.drawText(
            label,
            tx,
            ty,
            textColor,
            8
        );
    }
    drawPointer() {
        const p =
            this.pointerPoint();
        if (
            this.pointer.complete &&
            this.pointer.naturalWidth > 0
        ) {
            this.ctx.drawImage(
                this.pointer,
                Math.round(p.x),
                Math.round(p.y),
                20,
                20
            );
            return;
        }
        /*
         * Simple temporary pointer while image is loading.
         */
        this.ctx.strokeStyle =
            this.fg;
        this.ctx.lineWidth = 1;
        this.ctx.beginPath();
        this.ctx.moveTo(
            p.x,
            p.y
        );
        this.ctx.lineTo(
            p.x + 12,
            p.y + 8
        );
        this.ctx.lineTo(
            p.x + 6,
            p.y + 10
        );
        this.ctx.lineTo(
            p.x + 9,
            p.y + 18
        );
        this.ctx.lineTo(
            p.x + 6,
            p.y + 19
        );
        this.ctx.lineTo(
            p.x + 3,
            p.y + 11
        );
        this.ctx.lineTo(
            p.x,
            p.y + 15
        );
        this.ctx.closePath();
        this.ctx.stroke();
    }
}
/*
 * Math Maze is currently 9, so fgED becomes 10.
 */
window.ICON_PROGRAMS =
    window.ICON_PROGRAMS || {};
window.ICON_PROGRAMS[10] =
    FgedProgram;