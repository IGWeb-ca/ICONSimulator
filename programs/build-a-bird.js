// Build-A-Bird
// Simple demonstration program for ICON 2
// Press Ctrl-C to return to menu

class BuildABirdProgram extends Program {
    constructor(simulator) {
        super(simulator);
        this.birdParts = {
            head: 0,
            body: 0,
            wings: 0
        };
        this.selectedPart = 'head';
        this.maxVariants = 3;
    }
	
	static get menuTitle() {
		return 'Build-A-Bird';
	}
	
	// Not a re-creation of the ICON program: a placeholder.
	static get menuKind() {
		return 'Placeholder';
	}
    
    start() {
        super.start();
        this.draw();
    }
    
    handleInput(event) {
        if (this.exitRequested(event)) {
			this.simulator.programManager.stop();
			return;
		}
        
        // Arrow keys to change selection
        if (/^Arrow/.test(event.key)) event.preventDefault?.();   // don't scroll the page
        if (event.key === 'ArrowUp') {
            const parts = ['head', 'body', 'wings'];
            const index = parts.indexOf(this.selectedPart);
            this.selectedPart = parts[(index - 1 + parts.length) % parts.length];
            this.draw();
        } else if (event.key === 'ArrowDown') {
            const parts = ['head', 'body', 'wings'];
            const index = parts.indexOf(this.selectedPart);
            this.selectedPart = parts[(index + 1) % parts.length];
            this.draw();
        } else if (event.key === 'ArrowLeft') {
            this.birdParts[this.selectedPart] = 
                (this.birdParts[this.selectedPart] - 1 + this.maxVariants) % this.maxVariants;
            this.draw();
        } else if (event.key === 'ArrowRight') {
            this.birdParts[this.selectedPart] = 
                (this.birdParts[this.selectedPart] + 1) % this.maxVariants;
            this.draw();
        }
    }
    
    draw() {
        this.clearScreen();
        
        // Title
        this.drawText('BUILD-A-BIRD', 240, 20, '#FFFF00', 16);
        
        // Instructions
        this.drawText('Use arrow keys to change bird parts', 160, 60, '#00FFFF', 8);
        this.drawText('Press Ctrl-C to return to menu', 180, 80, '#00FFFF', 8);
        
        // Bird display area
        const birdX = 280;
        const birdY = 200;
        
        // Draw bird parts (simple ASCII art style)
        this.drawBirdPart('head', birdX, birdY - 60, this.birdParts.head, this.selectedPart === 'head');
        this.drawBirdPart('body', birdX, birdY, this.birdParts.body, this.selectedPart === 'body');
        this.drawBirdPart('wings', birdX, birdY + 20, this.birdParts.wings, this.selectedPart === 'wings');
        
        // Part selection menu
        let menuY = 350;
        const menuX = 100;
        this.drawText('HEAD:', menuX, menuY, this.selectedPart === 'head' ? '#FFFF00' : '#FFFFFF', 8);
        this.drawText(`Style ${this.birdParts.head + 1}`, menuX + 80, menuY, '#FFFFFF', 8);
        
        menuY += 25;
        this.drawText('BODY:', menuX, menuY, this.selectedPart === 'body' ? '#FFFF00' : '#FFFFFF', 8);
        this.drawText(`Style ${this.birdParts.body + 1}`, menuX + 80, menuY, '#FFFFFF', 8);
        
        menuY += 25;
        this.drawText('WINGS:', menuX, menuY, this.selectedPart === 'wings' ? '#FFFF00' : '#FFFFFF', 8);
        this.drawText(`Style ${this.birdParts.wings + 1}`, menuX + 80, menuY, '#FFFFFF', 8);
    }
    
    drawBirdPart(part, x, y, variant, selected) {
        const color = selected ? '#FFFF00' : '#FFFFFF';
        
        if (part === 'head') {
            const heads = [
                ['  O  ', ' (.) '],
                [' <o> ', ' (..) '],
                ['  @  ', ' (^) ']
            ];
            const lines = heads[variant];
            lines.forEach((line, i) => {
                this.drawText(line, x - 20, y + i * TEXT_CELL_HEIGHT, color, 8);
            });
        } else if (part === 'body') {
            const bodies = [
                [' /|\\ ', ' \\|/ '],
                [' |=| ', ' |=| '],
                [' <#> ', ' <#> ']
            ];
            const lines = bodies[variant];
            lines.forEach((line, i) => {
                this.drawText(line, x - 20, y + i * TEXT_CELL_HEIGHT, color, 8);
            });
        } else if (part === 'wings') {
            const wings = [
                ['--   --', '  \\_/  '],
                ['~~   ~~', '  \\_/  '],
                ['**   **', '  \\_/  ']
            ];
            const lines = wings[variant];
            lines.forEach((line, i) => {
                this.drawText(line, x - 30, y + i * TEXT_CELL_HEIGHT, color, 8);
            });
        }
    }
}

// Register program (will be loaded by ProgramManager when it's created)
window.ICON_PROGRAMS = window.ICON_PROGRAMS || {};
window.ICON_PROGRAMS[16] = BuildABirdProgram;
