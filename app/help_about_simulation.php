<?php
// header('Content-Type: application/json');

$content = <<<'HTML'
<div class="help-content">
    <h2><i class="fas fa-code-fork"></i> About Simulation - User Manual</h2>
    
    <div class="section">
        <h3>1. Introduction to DEVSFORGE Simulation</h3>
        <p>The DEVSFORGE simulation engine allows you to execute your DEVS models and observe their behavior over time. This guide will help you understand how to configure, run, and analyze simulations using Java, Python, and Rust code generation.</p>
        
        <h4>1.1 Simulation Workflow Overview</h4>
        <ol>
            <li>Create atomic models with ports (Modeling)</li>
            <li>Define behavioral code for each atomic model (Code Tab)</li>
            <li>Create a coupled model connecting instances (Coupled Mode)</li>
            <li>Configure simulation parameters (Run Tab)</li>
            <li>Generate and execute the simulation</li>
        </ol>
    </div>

    <div class="section">
        <h3>2. Prerequisites</h3>
        
        <h4>2.1 Model Requirements</h4>
        <ul>
            <li>At least one atomic model defined with ports</li>
            <li>Implementation code defined in the Code Tab for each atomic model</li>
            <li>A coupled model with instances and connections</li>
        </ul>

        <h4>2.2 System Requirements</h4>
        <ul>
            <li><strong>For Java Simulations:</strong> Java Development Kit (JDK) installed and configured</li>
            <li><strong>For Python Simulations:</strong> Python 3.x with xdevs.py library installed</li>
            <li><strong>For Rust Simulations:</strong> Rust toolchain (rustc and cargo) with xdevs.rs library configured</li>
            <li>Server properly configured (XAMPP or similar)</li>
        </ul>
    </div>

    <div class="section">
        <h3>3. The Code Tab - Defining Atomic Behavior</h3>
        
        <h4>3.1 Code Tab Interface</h4>
        <p>The Code Tab allows you to define the behavioral implementation of your atomic models:</p>
        <ul>
            <li><strong>Language Selection:</strong> Choose between Java, Python, or Rust</li>
            <li><strong>Method Editors:</strong> Define code for each DEVS function</li>
            <li><strong>Syntax Highlighting:</strong> CodeMirror editor with proper syntax support for all languages</li>
        </ul>

        <h4>3.2 DEVS Methods</h4>
        <table style="width:100%; border-collapse: collapse; margin: 15px 0;">
            <tr style="background: #f5f5f5;">
                <th style="border: 1px solid #ddd; padding: 8px; text-align: left;">Method</th>
                <th style="border: 1px solid #ddd; padding: 8px; text-align: left;">Purpose</th>
            </tr>
            <tr>
                <td style="border: 1px solid #ddd; padding: 8px;"><strong>State Variables</strong></td>
                <td style="border: 1px solid #ddd; padding: 8px;">Define the model's state (e.g., phase, sigma, counters)</td>
            </tr>
            <tr>
                <td style="border: 1px solid #ddd; padding: 8px;"><strong>Constructor</strong></td>
                <td style="border: 1px solid #ddd; padding: 8px;">Initialize ports, state variables, and parameters</td>
            </tr>
            <tr>
                <td style="border: 1px solid #ddd; padding: 8px;"><strong>deltint (δint)</strong></td>
                <td style="border: 1px solid #ddd; padding: 8px;">Internal transition - state change when time expires</td>
            </tr>
            <tr>
                <td style="border: 1px solid #ddd; padding: 8px;"><strong>deltext (δext)</strong></td>
                <td style="border: 1px solid #ddd; padding: 8px;">External transition - state change when input arrives</td>
            </tr>
            <tr>
                <td style="border: 1px solid #ddd; padding: 8px;"><strong>deltcon (δcon)</strong></td>
                <td style="border: 1px solid #ddd; padding: 8px;">Confluent transition - when both occur simultaneously</td>
            </tr>
            <tr>
                <td style="border: 1px solid #ddd; padding: 8px;"><strong>lambda (λ)</strong></td>
                <td style="border: 1px solid #ddd; padding: 8px;">Output function - generate output before internal transition</td>
            </tr>
            <tr>
                <td style="border: 1px solid #ddd; padding: 8px;"><strong>ta</strong></td>
                <td style="border: 1px solid #ddd; padding: 8px;">Time advance - return time until next internal transition</td>
            </tr>
        </table>

        <h4>3.3 Code Tab Buttons</h4>
        <ul>
            <li><strong>New:</strong> Generate a new implementation file with template code</li>
            <li><strong>Edit:</strong> Open and modify existing implementation code</li>
            <li><strong>Reset:</strong> Clear all code editors</li>
        </ul>
    </div>

    <div class="section">
        <h3>4. The Run Tab - Simulation Configuration</h3>
        
        <h4>4.1 Accessing the Run Tab</h4>
        <p>Click on the <strong>Run</strong> tab at the bottom of the interface, or use <strong>Simulation > Run</strong> from the menu.</p>

        <h4>4.2 Configuration Parameters</h4>
        <ul>
            <li><strong>Code Language:</strong> Select Java, Python, or Rust for code generation</li>
            <li><strong>Coupled Name:</strong> Name of the main coupled class (required)</li>
            <li><strong>Description:</strong> Optional description of the simulation</li>
            <li><strong>Simulation Type:</strong> Sequential or Parallel execution mode</li>
        </ul>

        <h4>4.3 Atomic Times Configuration</h4>
        <p>For each atomic model in your coupled diagram, configure timing parameters:</p>
        <ul>
            <li>The system automatically detects instances from your coupled diagram</li>
            <li>Configure <strong>period</strong>, <strong>processing time</strong>, or other model-specific parameters</li>
            <li>These values are passed to the model constructors during simulation</li>
        </ul>
    </div>

    <div class="section">
        <h3>5. Run Tab Buttons</h3>
        
        <h4>5.1 Save Button</h4>
        <ul>
            <li>Saves the current Run Tab configuration</li>
            <li>Configuration is stored in the XML project file</li>
            <li>Shows a success message when saved</li>
        </ul>

        <h4>5.2 View Code Button</h4>
        <ul>
            <li>Opens a modal showing the generated simulation code</li>
            <li>Displays the complete coupled class with all instances and couplings</li>
            <li>Includes a main method for execution</li>
            <li>Code can be copied for external use</li>
        </ul>

        <h4>5.3 Run Simulation Button</h4>
        <ul>
            <li>Generates the simulation code</li>
            <li>Compiles (for Java and Rust) or validates (for Python)</li>
            <li>Executes the simulation</li>
            <li>Displays results in a modal window</li>
        </ul>

        <h4>5.4 Reset Button</h4>
        <ul>
            <li>Clears all Run Tab configuration fields</li>
            <li>Resets to default values</li>
            <li>Requires confirmation before resetting</li>
        </ul>
    </div>

    <div class="section">
        <h3>6. Running a Simulation</h3>
        
        <h4>Step 1: Ensure Prerequisites</h4>
        <ol>
            <li>Verify all atomic models have implementation code defined</li>
            <li>Ensure the coupled diagram has at least one instance</li>
            <li>Check that all connections are properly made</li>
        </ol>

        <h4>Step 2: Configure Simulation</h4>
        <ol>
            <li>Select the <strong>Code Language</strong> (Java, Python, or Rust)</li>
            <li>Enter a <strong>Coupled Name</strong> (e.g., "GPT", "MySimulation")</li>
            <li>Optionally add a description</li>
            <li>Select <strong>Simulation Type</strong></li>
            <li>Configure atomic model times if needed</li>
        </ol>

        <h4>Step 3: Preview Code (Optional)</h4>
        <ol>
            <li>Click <strong>View Code</strong> to see the generated code</li>
            <li>Review the coupled class structure</li>
            <li>Verify instances and couplings are correct</li>
        </ol>

        <h4>Step 4: Execute</h4>
        <ol>
            <li>Click <strong>Run Simulation</strong></li>
            <li>Wait for compilation and execution</li>
            <li>Review results in the modal window</li>
        </ol>
    </div>

    <div class="section">
        <h3>7. Understanding Simulation Results</h3>
        
        <h4>7.1 Result Modal</h4>
        <p>The result modal shows "Result of the [Coupled Name] simulation - [Status]":</p>
        <ul>
            <li><strong>Success:</strong> Green alert with simulation output</li>
            <li><strong>Error:</strong> Red alert with error details</li>
        </ul>

        <h4>7.2 Simulation Output</h4>
        <p>Successful simulations display:</p>
        <ul>
            <li><strong>Event Log:</strong> Time-stamped events and transitions</li>
            <li><strong>Model Interactions:</strong> Messages passed between models</li>
            <li><strong>State Changes:</strong> Internal state modifications</li>
            <li><strong>Statistics:</strong> Summary metrics (e.g., throughput, jobs processed)</li>
        </ul>

        <h4>7.3 Error Information</h4>
        <p>If simulation fails, check:</p>
        <ul>
            <li><strong>Compilation Errors:</strong> Syntax issues in generated code</li>
            <li><strong>Runtime Errors:</strong> Exceptions during execution</li>
            <li><strong>Missing Implementations:</strong> Atomic models without code</li>
            <li><strong>Connection Issues:</strong> Invalid port couplings</li>
        </ul>
    </div>

    <div class="section">
        <h3>8. Simulation Types</h3>
        
        <h4>8.1 Sequential Simulation</h4>
        <ul>
            <li>Events processed one at a time in chronological order</li>
            <li>Deterministic and easier to debug</li>
            <li>Recommended for most use cases</li>
            <li>Lower computational overhead</li>
        </ul>

        <h4>8.2 Parallel Simulation</h4>
        <ul>
            <li>Multiple events can be processed simultaneously</li>
            <li>Better performance for large models</li>
            <li>Requires careful synchronization</li>
            <li>Useful for complex, distributed systems</li>
        </ul>
    </div>

    <div class="section">
        <h3>9. Code Generation Details</h3>
        
        <h4>9.1 Java Code Generation</h4>
        <ul>
            <li>Generates a class extending <code>Coupled</code></li>
            <li>Includes proper imports for xDEVS framework</li>
            <li>Constructor creates instances and adds couplings</li>
            <li>Main method with <code>Coordinator</code> for execution</li>
            <li>Files saved with <code>.java</code> extension</li>
        </ul>

        <h4>9.2 Python Code Generation</h4>
        <ul>
            <li>Generates a class extending <code>Coupled</code></li>
            <li>Uses xdevs.py library</li>
            <li>Snake_case naming convention for files and methods</li>
            <li>Main block with Coordinator for execution</li>
            <li>Files saved with <code>.py</code> extension</li>
        </ul>

        <h4>9.3 Rust Code Generation</h4>
        <ul>
            <li>Generates a struct-based implementation with <code>Coupled</code> trait</li>
            <li>Uses xdevs.rs framework from GitHub</li>
            <li>All files saved in <code>src/</code> subdirectory following Cargo conventions</li>
            <li>Snake_case naming convention for files and functions</li>
            <li>Generates <code>Cargo.toml</code> configuration file automatically</li>
            <li>Main function with <code>Coordinator</code> for execution</li>
            <li>Files saved with <code>.rs</code> extension</li>
            <li>Compiled and executed using <code>cargo run</code></li>
        </ul>
    </div>

    <div class="section">
        <h3>10. Example: Generator-Processor-Transducer (GPT)</h3>
        
        <h4>10.1 Model Description</h4>
        <p>A classic DEVS example with three atomic models:</p>
        <ul>
            <li><strong>Generator:</strong> Creates jobs at regular intervals</li>
            <li><strong>Processor:</strong> Processes jobs with a delay</li>
            <li><strong>Transducer:</strong> Collects statistics and stops the simulation</li>
        </ul>

        <h4>10.2 Couplings</h4>
        <ul>
            <li>Generator.oOut → Processor.iIn (jobs to process)</li>
            <li>Processor.oOut → Transducer.iSolved (processed jobs)</li>
            <li>Generator.oOut → Transducer.iArrived (arrival tracking)</li>
            <li>Transducer.oOut → Generator.iStop (stop signal)</li>
        </ul>

        <h4>10.3 Expected Output</h4>
        <pre style="background: #f5f5f5; padding: 10px; border-radius: 4px; font-size: 12px;">
Starting Simulation...
Generator: Job generated at time 1.0
Processor: Received job, processing...
Processor: Job completed at time 4.0
Transducer: Arrived=5, Solved=5
Throughput: 0.5 jobs/time unit
Simulation completed.
        </pre>
    </div>

    <div class="section">
        <h3>11. Troubleshooting</h3>
        
        <h4>11.1 "No instances found in Coupled diagram"</h4>
        <ul>
            <li>Switch to Coupled mode and add instances from the toolbox</li>
            <li>Ensure you have saved your atomic models first</li>
        </ul>

        <h4>11.2 "Please enter a Coupled Name first"</h4>
        <ul>
            <li>The Coupled Name field is required</li>
            <li>Enter a valid class name (PascalCase, no spaces)</li>
        </ul>

        <h4>11.3 Compilation Errors</h4>
        <ul>
            <li>Check the Code Tab for each atomic model</li>
            <li>Verify syntax in all method implementations</li>
            <li>Ensure port names match in couplings</li>
        </ul>

        <h4>11.4 Runtime Errors</h4>
        <ul>
            <li>Check time advance function (must return positive values or INFINITY)</li>
            <li>Verify state transitions don't create infinite loops</li>
            <li>Ensure output function produces valid data</li>
        </ul>

        <h4>11.5 Empty Output</h4>
        <ul>
            <li>Verify models generate initial events</li>
            <li>Check that Generator or similar model starts the event chain</li>
            <li>Review output function (lambda) implementations</li>
        </ul>
    </div>

    <div class="section">
        <h3>12. Best Practices</h3>
        
        <h4>12.1 Development Workflow</h4>
        <ol>
            <li>Start with simple models and test incrementally</li>
            <li>Use View Code to verify generated code before running</li>
            <li>Save your work frequently</li>
            <li>Test each atomic model individually if possible</li>
        </ol>

        <h4>12.2 Debugging Tips</h4>
        <ul>
            <li>Add print/log statements in your code for tracing</li>
            <li>Start with short simulation times</li>
            <li>Check the console for additional error details</li>
            <li>Compare generated code with working examples</li>
        </ul>
    </div>

    <div class="section">
        <h3>13. Additional Resources</h3>
        <p>For more information:</p>
        <ul>
            <li>See <strong>Help > About Modeling</strong> for model creation help</li>
            <li>Review the example files in the <code>code/</code> directory</li>
            <li>Consult DEVS formalism documentation for theoretical background</li>
        </ul>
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

.help-content code {
    background: #f5f5f5;
    padding: 2px 6px;
    border-radius: 3px;
    font-family: 'Courier New', monospace;
}

.help-content pre {
    overflow-x: auto;
}
</style>
HTML;

echo json_encode([
    'success' => true,
    'content' => $content,
    'title' => 'About Simulation - User Manual'
]);