import { Atomic } from "./Atomic.js";
import { DragShapeTool } from "./DragShapeTool.js";

export class ToolBar {
    // Private Attributes
    #graph = null;
    #toolbar = null;
    #type = 'structure'; // values: 'structure', 'state'
    #title = 'Title';
    #description = 'Description';

    // Constructor
    constructor(graph, toolbar, type = null, attrToolbar = {}) {
        this.#graph = graph||this.#graph;
        this.#toolbar = toolbar||this.#toolbar;
        this.#type = type||this.#type;
        this.#title = attrToolbar.title||this.#title;
        this.#description = attrToolbar.description||this.#description;   
        this.#init();
    }

    // Private Methods
    #init() {
        let shapes = null;        
        if (this.#type === 'structure') { // structure
            shapes = [
                {  
                    name: Atomic.type,
                    icon: this.#createIcon(0, 'A'), // Normal rectangle icon
                    style: 'shape=rectangle;' 
                }
                // ,{ 
                //     icon: this.#createIcon(1, 'C'), // Rounded rectangle icon
                //     style: 'shape=rectangle;rounded=1;arcSize=10;' 
                // }
            ];
        } else if (this.#type === 'state') { // state
            shapes = [
                { 
                    icon: this.createIcon(2,'S'), // State icon
                    style: 'shape=rectangle;' 
                }
            ];
        } else {
            mxUtils.error('Invalid toolbar type:', this.#type);
        }
        
        // Create the toolbar elements        
        shapes.forEach(shape => {
            const shapeTool = new DragShapeTool(this.#graph, shape.name, shape.icon, shape.style);
            this.#toolbar.appendChild(shapeTool.getElement());
        });
    }
    
    #createIcon(type, title) {
        const canvas = document.createElement('canvas');
        canvas.width = 40;
        canvas.height = 40;
        const ctx = canvas.getContext('2d');
        
        ctx.fillStyle = '#FFFFFF';
        ctx.strokeStyle = '#000000';
        ctx.lineWidth = 2;

        if (type === 1) {
            // Draw rounded rectangle
            const radius = 5;
            ctx.beginPath();
            ctx.moveTo(5 + radius, 10);
            ctx.lineTo(35 - radius, 10);
            ctx.quadraticCurveTo(35, 10, 35, 10 + radius);
            ctx.lineTo(35, 30 - radius);
            ctx.quadraticCurveTo(35, 30, 35 - radius, 30);
            ctx.lineTo(5 + radius, 30);
            ctx.quadraticCurveTo(5, 30, 5, 30 - radius);
            ctx.lineTo(5, 10 + radius);
            ctx.quadraticCurveTo(5, 10, 5 + radius, 10);
            ctx.closePath();
        } else if (type === 0) {
            // Draw normal rectangle
            ctx.beginPath();
            ctx.rect(5, 10, 30, 20);
        }
        
        ctx.fill();
        ctx.stroke();

        // Agregar letra centrada
        ctx.font = 'bold 14px Arial';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#000000';
        ctx.fillText(title, 20, 20);
        
        return canvas.toDataURL();
    }
}