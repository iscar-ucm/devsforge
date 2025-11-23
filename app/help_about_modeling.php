<?php
// header('Content-Type: application/json');

$content = <<<'HTML'
<div class="help-content">
    <h2><i class="fas fa-diagram-successor"></i> About Modeling - User Manual</h2>
    
    <div class="section">
        <h3>1. Getting Started with DEVSFORGE Modeling</h3>
        <p>DEVSFORGE provides a visual modeling environment for creating DEVS (Discrete Event System Specification) models. This tool allows you to create atomic and coupled models graphically.</p>
    </div>

    <div class="section">
        <h3>2. Main Interface Components</h3>
        
        <h4>2.1 Toolbox</h4>
        <ul>
            <li><strong>Atomic Models:</strong> Basic building blocks that contain the simulation logic</li>
            <li><strong>Ports:</strong> Input (green) and Output (red) connection points</li>
            <li><strong>Connections:</strong> Links between ports to define system coupling</li>
        </ul>

        <h4>2.2 Canvas</h4>
        <p>The main drawing area where you create your model structure by dragging and dropping elements from the toolbox.</p>

        <h4>2.3 Properties Panel (Structure Tab)</h4>
        <p>Configure selected elements with specific properties such as names, parameters, and behaviors.</p>
    </div>

    <div class="section">
        <h3>3. Creating Your First Model</h3>
        
        <h4>Step 1: Add Atomic Models</h4>
        <ol>
            <li>Drag an <strong>Atomic Model</strong> from the toolbox to the canvas</li>
            <li>Double-click to edit its name (e.g., "Generator", "Processor", "Transducer")</li>
            <li>In the Structure tab, configure the model properties</li>
        </ol>

        <h4>Step 2: Add Ports</h4>
        <ol>
            <li>Drag <strong>Input Ports</strong> (green) and <strong>Output Ports</strong> (red) to your atomic models</li>
            <li>Position them on the edges of your atomic models</li>
            <li>Name your ports descriptively (e.g., "iIn", "oOut", "iStop")</li>
        </ol>

        <h4>Step 3: Create Connections</h4>
        <ol>
            <li>Click and drag from an output port (red) to an input port (green)</li>
            <li>Connections represent data flow between models</li>
            <li>Ensure proper coupling for your system logic</li>
        </ol>
    </div>

    <div class="section">
        <h3>4. Working with the Structure Tab</h3>
        
        <h4>4.1 Atomic Model Properties</h4>
        <ul>
            <li><strong>Model Name:</strong> Unique identifier for your atomic model</li>
            <li><strong>Description:</strong> Brief explanation of the model's purpose</li>
            <li><strong>Parameters:</strong> Configuration values for the model behavior</li>
        </ul>

        <h4>4.2 Port Properties</h4>
        <ul>
            <li><strong>Port Name:</strong> Unique identifier within the model</li>
            <li><strong>Port Type:</strong> Input or Output</li>
            <li><strong>Data Type:</strong> Type of data transmitted through the port</li>
        </ul>
    </div>

    <div class="section">
        <h3>5. File Operations</h3>
        
        <h4>5.1 Saving Models</h4>
        <ul>
            <li>Use <strong>Modeling > Save</strong> to save your current model</li>
            <li>Use <strong>Modeling > Save As</strong> to save with a different name</li>
            <li>Models are saved in XML format with .xml extension</li>
        </ul>

        <h4>5.2 Loading Models</h4>
        <ul>
            <li>Use <strong>Modeling > Open</strong> to load existing models</li>
            <li>Select XML files created with DEVSFORGE</li>
            <li>The model structure will be restored on the canvas</li>
        </ul>

        <h4>5.3 New Models</h4>
        <ul>
            <li>Use <strong>Modeling > New</strong> to start a fresh model</li>
            <li>This clears the current canvas and resets all configurations</li>
        </ul>
    </div>

    <div class="section">
        <h3>6. Best Practices</h3>
        
        <h4>6.1 Model Organization</h4>
        <ul>
            <li>Use descriptive names for models and ports</li>
            <li>Arrange models logically on the canvas</li>
            <li>Group related functionality together</li>
        </ul>

        <h4>6.2 Port Naming Conventions</h4>
        <ul>
            <li>Input ports: start with "i" (e.g., "iIn", "iStart", "iStop")</li>
            <li>Output ports: start with "o" (e.g., "oOut", "oFinished", "oResult")</li>
            <li>Use camelCase for multi-word names</li>
        </ul>

        <h4>6.3 Model Validation</h4>
        <ul>
            <li>Ensure all models have appropriate input/output ports</li>
            <li>Check that connections are logically correct</li>
            <li>Verify model names are unique and descriptive</li>
            <li>Test your model with the simulation functionality</li>
        </ul>
    </div>

    <div class="section">
        <h3>7. Troubleshooting</h3>
        
        <h4>Common Issues:</h4>
        <ul>
            <li><strong>Cannot connect ports:</strong> Ensure you're connecting output to input ports only</li>
            <li><strong>Model not saving:</strong> Check that all models have valid names</li>
            <li><strong>Canvas not responsive:</strong> Try refreshing the browser or clearing cache</li>
            <li><strong>Elements not appearing:</strong> Check browser console for JavaScript errors</li>
        </ul>
    </div>

    <div class="section">
        <h3>8. Next Steps</h3>
        <p>Once you have created your model structure, proceed to the <strong>Code</strong> tab to define the behavior of your atomic models, and then use the <strong>Run</strong> tab to execute simulations.</p>
        <p>For simulation help, refer to the "About Simulation" documentation.</p>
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
