<?php
// header('Content-Type: application/json');

$content = <<<'HTML'
<div class="help-content">
    <h2><i class="fas fa-code-fork"></i> About Simulation - User Manual</h2>
    
    <div class="section">
        <h3>1. Introduction to DEVSFORGE Simulation</h3>
        <p>The DEVSFORGE simulation engine allows you to execute your DEVS models and observe their behavior over time. This guide will help you understand how to configure, run, and analyze simulations effectively.</p>
    </div>

    <div class="section">
        <h3>2. Prerequisites</h3>
        <ul>
            <li>A complete model structure created in the modeling interface</li>
            <li>Atomic models with defined behavior in the Code tab</li>
            <li>Proper port connections between models</li>
            <li>Java runtime environment (for Java simulations)</li>
        </ul>
    </div>

    <div class="section">
        <h3>3. Simulation Configuration</h3>
        
        <h4>3.1 Accessing the Run Tab</h4>
        <p>Click on the <strong>Run</strong> tab at the bottom of the interface or use <strong>Simulation > Run</strong> from the menu to access simulation controls.</p>

        <h4>3.2 Simulation Parameters</h4>
        <ul>
            <li><strong>Code Language:</strong> Choose between Java or Python for code generation</li>
            <li><strong>Class Name:</strong> Specify the main simulation class name</li>
            <li><strong>Simulation Type:</strong> Select Sequential or Parallel execution mode</li>
            <li><strong>Atomic Times:</strong> Configure timing parameters for each atomic model</li>
        </ul>
    </div>

    <div class="section">
        <h3>4. Setting Up Atomic Model Times</h3>
        
        <h4>4.1 Time Configuration</h4>
        <p>Each atomic model in your simulation needs timing parameters:</p>
        <ul>
            <li><strong>Processing Time:</strong> How long the model takes to process events</li>
            <li><strong>Initial Delay:</strong> Delay before the model starts processing</li>
            <li><strong>Period:</strong> For periodic models, the time between cycles</li>
        </ul>

        <h4>4.2 Automatic Detection</h4>
        <p>The system automatically detects atomic models from your diagram and displays them in the atomic models section. You can configure timing for each detected model.</p>
    </div>

    <div class="section">
        <h3>5. Running Simulations</h3>
        
        <h4>5.1 Save Simulation</h4>
        <ol>
            <li>Click <strong>Save</strong> to store your simulation configuration</li>
            <li>The system saves both the model structure and simulation parameters</li>
            <li>This creates/updates an XML file with your complete simulation setup</li>
        </ol>

        <h4>5.2 Reset Configuration</h4>
        <ul>
            <li>Use <strong>Reset</strong> to clear current simulation settings</li>
            <li>This restores default values for all parameters</li>
            <li>Model structure remains unchanged</li>
        </ul>

        <h4>5.3 View Generated Code</h4>
        <ol>
            <li>Click <strong>View Code</strong> to inspect the generated simulation code</li>
            <li>This shows the complete Java or Python code for your simulation</li>
            <li>You can copy the code for external use or debugging</li>
        </ol>

        <h4>5.4 Execute Simulation</h4>
        <ol>
            <li>Click <strong>Run Simulation</strong> to start execution</li>
            <li>The system generates code, compiles it, and executes the simulation</li>
            <li>A progress modal appears during execution</li>
            <li>Results are displayed when simulation completes</li>
        </ol>
    </div>

    <div class="section">
        <h3>6. Understanding Simulation Results</h3>
        
        <h4>6.1 Simulation Output</h4>
        <p>The simulation results window displays:</p>
        <ul>
            <li><strong>Compilation Status:</strong> Success/failure of code compilation</li>
            <li><strong>Execution Log:</strong> Runtime messages and events</li>
            <li><strong>Model Interactions:</strong> Communication between atomic models</li>
            <li><strong>Timing Information:</strong> Event timestamps and durations</li>
            <li><strong>Final Statistics:</strong> Summary metrics like throughput</li>
        </ul>

        <h4>6.2 Error Handling</h4>
        <p>If simulation fails, check:</p>
        <ul>
            <li>Compilation errors in the generated code</li>
            <li>Missing or incorrectly configured atomic models</li>
            <li>Invalid port connections</li>
            <li>Runtime exceptions during execution</li>
        </ul>
    </div>

    <div class="section">
        <h3>7. Simulation Types</h3>
        
        <h4>7.1 Sequential Simulation</h4>
        <ul>
            <li>Events are processed one at a time in chronological order</li>
            <li>Simpler to debug and understand</li>
            <li>Suitable for most educational and research purposes</li>
            <li>Lower computational requirements</li>
        </ul>

        <h4>7.2 Parallel Simulation</h4>
        <ul>
            <li>Multiple events can be processed simultaneously</li>
            <li>Better performance for complex models</li>
            <li>Requires careful synchronization</li>
            <li>More suitable for large-scale simulations</li>
        </ul>
    </div>

    <div class="section">
        <h3>8. Working with Generated Code</h3>
        
        <h4>8.1 Java Code Generation</h4>
        <ul>
            <li>Creates a complete Java project with DEVS framework</li>
            <li>Includes atomic model implementations</li>
            <li>Generates coupling and simulation structure</li>
            <li>Ready to compile and execute with Java runtime</li>
        </ul>

        <h4>8.2 Python Code Generation</h4>
        <ul>
            <li>Produces Python code compatible with PyDEVS</li>
            <li>Includes model definitions and connections</li>
            <li>Suitable for rapid prototyping and education</li>
            <li>Easy to modify and extend</li>
        </ul>
    </div>

    <div class="section">
        <h3>9. Best Practices for Simulation</h3>
        
        <h4>9.1 Model Preparation</h4>
        <ul>
            <li>Ensure all atomic models have complete behavioral code</li>
            <li>Verify all ports are properly connected</li>
            <li>Test with simple models before complex ones</li>
            <li>Use meaningful names for models and ports</li>
        </ul>

        <h4>9.2 Parameter Tuning</h4>
        <ul>
            <li>Start with simple timing values</li>
            <li>Gradually increase complexity</li>
            <li>Document parameter choices for reproducibility</li>
            <li>Consider the physical meaning of time units</li>
        </ul>

        <h4>9.3 Result Analysis</h4>
        <ul>
            <li>Save simulation configurations for future reference</li>
            <li>Compare results across different parameter sets</li>
            <li>Look for patterns in model interactions</li>
            <li>Validate results against expected behavior</li>
        </ul>
    </div>

    <div class="section">
        <h3>10. Troubleshooting Common Issues</h3>
        
        <h4>Compilation Errors:</h4>
        <ul>
            <li><strong>Missing Models:</strong> Ensure all atomic models are properly defined in the Code tab</li>
            <li><strong>Syntax Errors:</strong> Check generated code for proper syntax</li>
            <li><strong>Missing Dependencies:</strong> Verify Java/Python runtime is properly installed</li>
        </ul>

        <h4>Runtime Errors:</h4>
        <ul>
            <li><strong>No Events:</strong> Check that models generate initial events</li>
            <li><strong>Infinite Loops:</strong> Verify model logic doesn't create endless cycles</li>
            <li><strong>Port Mismatches:</strong> Ensure port types and connections are correct</li>
        </ul>

        <h4>Performance Issues:</h4>
        <ul>
            <li><strong>Slow Execution:</strong> Consider using parallel simulation mode</li>
            <li><strong>Memory Problems:</strong> Reduce simulation time or model complexity</li>
            <li><strong>Long Compilation:</strong> Check for overly complex generated code</li>
        </ul>
    </div>

    <div class="section">
        <h3>11. Advanced Features</h3>
        
        <h4>11.1 File Management</h4>
        <ul>
            <li>Save simulation configurations with models</li>
            <li>Load previous simulation setups</li>
            <li>Export simulation results for analysis</li>
        </ul>

        <h4>11.2 Code Customization</h4>
        <ul>
            <li>View and modify generated code if needed</li>
            <li>Add custom logging or debugging statements</li>
            <li>Integrate with external analysis tools</li>
        </ul>
    </div>

    <div class="section">
        <h3>12. Getting Help</h3>
        <p>If you encounter issues not covered in this manual:</p>
        <ul>
            <li>Check the browser console for JavaScript errors</li>
            <li>Verify your model structure in the modeling interface</li>
            <li>Review the generated code for obvious issues</li>
            <li>Try with simpler models to isolate problems</li>
        </ul>
        <p>For modeling help, refer to the "About Modeling" documentation.</p>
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
    'title' => 'About Simulation - User Manual'
]);