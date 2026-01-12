<?php
// header('Content-Type: application/json');

$content = <<<'HTML'
<div class="help-content">
    <h2><i class="fas fa-diagram-successor"></i> About Modeling - User Manual</h2>
    
    <div class="section">
        <h3>1. Getting Started with DEVSFORGE Modeling</h3>
        <p>DEVSFORGE provides a visual modeling environment for creating DEVS (Discrete Event System Specification) models. This tool allows you to create atomic and coupled models graphically, supporting both structural modeling and behavioral code generation.</p>
        
        <h4>1.1 Understanding DEVS</h4>
        <p>DEVS is a modular and hierarchical formalism for modeling and analyzing complex systems. It consists of:</p>
        <ul>
            <li><strong>Atomic Models:</strong> Basic components that define system behavior through state transitions and event processing</li>
            <li><strong>Coupled Models:</strong> Composite structures that connect multiple atomic models through ports and couplings</li>
        </ul>
    </div>

    <div class="section">
        <h3>2. Main Interface Components</h3>
        
        <h4>2.1 Mode Selection (Atomic / Coupled)</h4>
        <p>DEVSFORGE operates in two modes, selectable via the toggle button at the top-left of the canvas:</p>
        <ul>
            <li><strong>Atomic Mode:</strong> For creating individual atomic models with their ports and defining behavior</li>
            <li><strong>Coupled Mode:</strong> For composing multiple atomic models into a coupled system with connections</li>
        </ul>

        <h4>2.2 Toolbox</h4>
        <p>Located on the left side, the toolbox provides draggable elements:</p>
        <ul>
            <li><strong>In Atomic Mode:</strong>
                <ul>
                    <li><span style="color: green;">●</span> <strong>Input Port (In):</strong> Green port for receiving events</li>
                    <li><span style="color: red;">●</span> <strong>Output Port (Out):</strong> Red port for sending events</li>
                </ul>
            </li>
            <li><strong>In Coupled Mode:</strong>
                <ul>
                    <li><strong>Atomic Model Icons:</strong> Each defined atomic model appears as a draggable icon</li>
                    <li>Icons are sorted alphabetically for easy access</li>
                </ul>
            </li>
        </ul>

        <h4>2.3 Canvas</h4>
        <p>The main drawing area where you create your model structure:</p>
        <ul>
            <li><strong>Atomic Mode Canvas:</strong> Shows a single atomic model where you add input/output ports</li>
            <li><strong>Coupled Mode Canvas:</strong> Shows the coupled model diagram where you place instances and create connections</li>
            <li>The current file name is displayed at the bottom-right corner of each canvas</li>
        </ul>

        <h4>2.4 Bottom Tabs Panel</h4>
        <p>A resizable panel at the bottom with the following tabs:</p>
        <ul>
            <li><strong>Atomic Tab:</strong> Configure atomic model properties (name, description)</li>
            <li><strong>Port Tab:</strong> Configure port properties (name, data type, description)</li>
            <li><strong>Instance Tab:</strong> Configure instance properties in coupled mode</li>
            <li><strong>Code Tab:</strong> Define behavioral code for atomic models</li>
            <li><strong>Run Tab:</strong> Configure and execute simulations</li>
        </ul>
    </div>

    <div class="section">
        <h3>3. Creating Atomic Models</h3>
        
        <h4>Step 1: Configure the Atomic Model</h4>
        <ol>
            <li>In <strong>Atomic Mode</strong>, the canvas shows your atomic model</li>
            <li>Click on the atomic model shape to select it</li>
            <li>In the <strong>Atomic Tab</strong>:
                <ul>
                    <li>Enter a <strong>Name</strong> (required field, marked with *)</li>
                    <li>Add an optional <strong>Description</strong></li>
                    <li>Click <strong>Save</strong> to apply changes</li>
                </ul>
            </li>
        </ol>

        <h4>Step 2: Add Ports</h4>
        <ol>
            <li>Drag <strong>Input Ports</strong> (green, "In") from the toolbox onto the atomic model</li>
            <li>Drag <strong>Output Ports</strong> (red, "Out") from the toolbox onto the atomic model</li>
            <li>Ports automatically attach to the model's edges</li>
            <li>Select a port to configure it in the <strong>Port Tab</strong></li>
        </ol>

        <h4>Step 3: Configure Ports</h4>
        <ol>
            <li>Click on a port to select it</li>
            <li>In the <strong>Port Tab</strong>:
                <ul>
                    <li>Enter a <strong>Name</strong> (required field)</li>
                    <li>Select or enter a <strong>Data Type</strong> (required field) - e.g., Job, Integer, Double, String</li>
                    <li>Add an optional <strong>Description</strong></li>
                    <li>Click <strong>Save</strong> to apply changes</li>
                </ul>
            </li>
        </ol>

        <h4>Step 4: Define Behavior in Code Tab</h4>
        <ol>
            <li>Go to the <strong>Code Tab</strong> to define the model's behavior</li>
            <li>Configure:
                <ul>
                    <li><strong>State Variables:</strong> Define model states</li>
                    <li><strong>Constructor:</strong> Initialize the model</li>
                    <li><strong>Transitions:</strong> deltint (internal), deltext (external), deltcon (confluent)</li>
                    <li><strong>Output Function (lambda):</strong> Generate output events</li>
                    <li><strong>Time Advance (ta):</strong> Define time until next internal transition</li>
                </ul>
            </li>
            <li>Use <strong>New</strong> to generate a new implementation file, or <strong>Edit</strong> to modify existing code</li>
        </ol>
    </div>

    <div class="section">
        <h3>4. Creating Coupled Models</h3>
        
        <h4>Step 1: Switch to Coupled Mode</h4>
        <ol>
            <li>Click the <strong>Coupled</strong> button at the top-left of the canvas</li>
            <li>The toolbox now shows all defined atomic models as draggable icons</li>
        </ol>

        <h4>Step 2: Add Instances</h4>
        <ol>
            <li>Drag atomic model icons from the toolbox onto the coupled diagram canvas</li>
            <li>Each dropped icon creates an <strong>Instance</strong> of that atomic model</li>
            <li>Instances are named automatically (e.g., "generator1", "processor1")</li>
            <li>You can add multiple instances of the same atomic model</li>
        </ol>

        <h4>Step 3: Configure Instances</h4>
        <ol>
            <li>Click on an instance to select it</li>
            <li>In the <strong>Instance Tab</strong>:
                <ul>
                    <li>View the <strong>Model Name</strong> (read-only, shows the atomic model type)</li>
                    <li>Edit the <strong>Instance Name</strong> (required field)</li>
                    <li>Add an optional <strong>Description</strong></li>
                    <li>View the list of ports inherited from the atomic model</li>
                    <li>Click <strong>Sync</strong> to update ports if the atomic model changed</li>
                    <li>Click <strong>Save</strong> to apply changes</li>
                </ul>
            </li>
        </ol>

        <h4>Step 4: Create Connections (Couplings)</h4>
        <ol>
            <li>Click on an <strong>output port</strong> (red) of one instance</li>
            <li>Drag to an <strong>input port</strong> (green) of another instance</li>
            <li>A connection line appears, representing the coupling</li>
            <li>Connections define the data flow between models</li>
        </ol>
    </div>

    <div class="section">
        <h3>5. File Operations</h3>
        
        <h4>5.1 New Project</h4>
        <ul>
            <li>Use <strong>Modeling > New</strong> from the menu</li>
            <li>Clears all atomic models, coupled diagram, and configurations</li>
            <li>A confirmation dialog appears if there are unsaved changes</li>
        </ul>

        <h4>5.2 Saving Projects</h4>
        <ul>
            <li><strong>Modeling > Save:</strong> Saves to the current file (or prompts for name if new)</li>
            <li><strong>Modeling > Save As:</strong> Saves with a new filename</li>
            <li>Files are saved in XML format (.xml extension)</li>
            <li>The save includes: atomic models, ports, coupled structure, instances, connections, and code</li>
            <li>A success message confirms when the file is saved</li>
        </ul>

        <h4>5.3 Opening Projects</h4>
        <ul>
            <li>Use <strong>Modeling > Open</strong> from the menu</li>
            <li>Select an XML file created with DEVSFORGE</li>
            <li>The complete project structure is restored</li>
            <li>A success message confirms when the file is loaded</li>
        </ul>
    </div>

    <div class="section">
        <h3>6. Property Forms - Buttons Reference</h3>
        
        <h4>6.1 Atomic Tab Buttons</h4>
        <ul>
            <li><strong>Save:</strong> Saves the atomic model name and description</li>
            <li><strong>Reset:</strong> Reverts to previously saved values (with confirmation)</li>
        </ul>

        <h4>6.2 Port Tab Buttons</h4>
        <ul>
            <li><strong>Save:</strong> Saves the port name, data type, and description</li>
            <li><strong>Reset:</strong> Reverts to previously saved values (with confirmation)</li>
        </ul>

        <h4>6.3 Instance Tab Buttons</h4>
        <ul>
            <li><strong>Save:</strong> Saves the instance name and description</li>
            <li><strong>Reset:</strong> Reverts to previously saved values (with confirmation)</li>
            <li><strong>Sync:</strong> Updates instance ports from the source atomic model</li>
        </ul>
    </div>

    <div class="section">
        <h3>7. Best Practices</h3>
        
        <h4>7.1 Naming Conventions</h4>
        <ul>
            <li><strong>Atomic Models:</strong> Use PascalCase (e.g., Generator, Processor, Transducer)</li>
            <li><strong>Input Ports:</strong> Prefix with "i" (e.g., iIn, iStart, iStop, iJob)</li>
            <li><strong>Output Ports:</strong> Prefix with "o" (e.g., oOut, oFinished, oResult, oJob)</li>
            <li><strong>Instances:</strong> Use camelCase with numbers (e.g., generator1, processor1)</li>
        </ul>

        <h4>7.2 Model Organization</h4>
        <ul>
            <li>Create and test atomic models individually before combining them</li>
            <li>Use descriptive names that indicate the model's purpose</li>
            <li>Add descriptions to document complex models</li>
            <li>Arrange instances logically in the coupled diagram</li>
        </ul>

        <h4>7.3 Port Design</h4>
        <ul>
            <li>Use consistent data types across connected ports</li>
            <li>Input and output ports should have matching data types when connected</li>
            <li>Common data types: Job, Integer, Double, String, Entity</li>
        </ul>
    </div>

    <div class="section">
        <h3>8. Troubleshooting</h3>
        
        <h4>Common Issues:</h4>
        <ul>
            <li><strong>Cannot save atomic/port/instance:</strong> Ensure all required fields (marked with *) are filled</li>
            <li><strong>Port not appearing on instance:</strong> Use the Sync button in the Instance Tab</li>
            <li><strong>Cannot connect ports:</strong> Connections must go from output (red) to input (green) ports</li>
            <li><strong>Atomic icon not in toolbox:</strong> Make sure you have saved the atomic model with a valid name</li>
            <li><strong>Changes lost:</strong> Remember to click Save after modifying properties</li>
        </ul>
    </div>

    <div class="section">
        <h3>9. Next Steps</h3>
        <p>After creating your model structure:</p>
        <ol>
            <li>Go to the <strong>Code Tab</strong> to define behavioral implementation for each atomic model</li>
            <li>Go to the <strong>Run Tab</strong> to configure and execute simulations</li>
            <li>For simulation help, see <strong>Help > About Simulation</strong></li>
        </ol>
    </div>
</div>

<style>
.help-content {
    line-height: 1.6;
    color: #333;
}

.help-content h2 {
    color: #2c5aa0;
    border-bottom: 2px solid #2c5aa0;
    padding-bottom: 10px;
    margin-bottom: 20px;
}

.help-content h3 {
    color: #34495e;
    margin-top: 25px;
    margin-bottom: 15px;
}

.help-content h4 {
    color: #2c3e50;
    margin-top: 20px;
    margin-bottom: 10px;
}

.help-content .section {
    margin-bottom: 30px;
}

.help-content ul, .help-content ol {
    margin-left: 20px;
    margin-bottom: 15px;
}

.help-content li {
    margin-bottom: 5px;
}

.help-content strong {
    color: #2c5aa0;
    font-weight: 600;
}

.help-content p {
    margin-bottom: 10px;
    text-align: justify;
}
</style>
HTML;

echo json_encode([
    'success' => true,
    'content' => $content,
    'title' => 'About Modeling - User Manual'
]);
