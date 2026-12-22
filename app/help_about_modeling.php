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
                    <li><strong>Handlers:</strong> <em>Input Handler</em> (In ⇥) and <em>Output Handler</em> (Out ⇤), to open the root coupled model to the outside world (see section 4, Step 5)</li>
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
            <li><strong>Project Tab:</strong> Code folder, <strong>Code Language</strong> and description of the project</li>
            <li><strong>Atomic Tab:</strong> Configure atomic model properties (name, description)</li>
            <li><strong>Port Tab:</strong> Configure port properties (name, data type, description)</li>
            <li><strong>Instance Tab:</strong> Configure instance properties in coupled mode (and root ports of the coupled model)</li>
            <li><strong>Handler Tab:</strong> Configure the Input/Output Handlers of the root coupled model and generate their files</li>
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
            <li>Select the <strong>Code Language</strong> (Java, Python, Rust, or Rust No-Std). The language belongs to the whole project: the combos of the Project, Code and Run tabs are kept in sync, and changing any of them applies the language to every atomic model</li>
            <li>Configure:
                <ul>
                    <li><strong>State Variables:</strong> Define model states</li>
                    <li><strong>Constructor:</strong> Initialize the model (ports, state variables, parameters)</li>
                    <li><strong>Transitions:</strong> deltint (internal), deltext (external), deltcon (confluent)</li>
                    <li><strong>Output Function (lambda):</strong> Generate output events</li>
                    <li><strong>Time Advance (ta):</strong> Define time until next internal transition</li>
                </ul>
            </li>
            <li>Use <strong>New</strong> to generate a new implementation file, or <strong>Edit</strong> to modify existing code</li>
        </ol>

        <h4>Step 4.1: Language-Specific Code Generation</h4>
        <ul>
            <li><strong>Java:</strong> Generates a class extending <code>Atomic</code> with methods like <code>deltint()</code>, <code>deltext(double e)</code>, etc. Implementation file: <code>ModelNameImp.java</code></li>
            <li><strong>Python:</strong> Generates a class extending <code>Atomic</code> with methods like <code>deltint(self)</code>, <code>deltext(self, e)</code>, etc. Implementation file: <code>model_name_imp.py</code></li>
            <li><strong>Rust:</strong> Generates a struct implementing the DEVS trait with methods like <code>delta_int(&amp;mut self)</code>, <code>delta_ext(&amp;mut self, e: f64)</code>, etc. Two files are generated:
                <ul>
                    <li><code>model_name.rs</code>: Struct definition with ports and state variables</li>
                    <li><code>model_name_imp.rs</code>: Implementation with DEVS transition functions</li>
                </ul>
            </li>
        </ul>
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

        <h4>Step 5: Open Models - Root Ports and Input/Output Handlers</h4>
        <p>A closed coupled model only exchanges events between its instances. To feed it from the outside (a sensor, a CSV file, the network) or to send its outputs out (an actuator, a log), add <strong>handlers</strong>. They are not DEVS models: they belong to the real-time execution environment (e.g. a hardware-in-the-loop setup, with an I2C sensor as input and a motor driver as output).</p>
        <ol>
            <li>Drag an <strong>Input Handler</strong> or <strong>Output Handler</strong> from the <em>Handlers</em> group of the toolbox. A dashed <strong>boundary</strong> appears around the instances: handlers stay outside it, instances inside</li>
            <li>Connect the handler to an instance port: an Input Handler to an input port, an Output Handler to an output port. DEVSForge creates the <strong>root port</strong> on the boundary and its coupling: <strong>EIC</strong> (root input &rarr; instance input) or <strong>EOC</strong> (instance output &rarr; root output). The root port takes the data type of the instance port</li>
            <li>One handler can own several root ports (e.g. <code>imu_in</code> feeds <code>i_q</code> and <code>i_w</code> together, in the same instant); each root port belongs to a single handler</li>
            <li>Select a root port to rename it in the Instance tab, or a handler to configure it in the <strong>Handler Tab</strong></li>
            <li>When the last handler and root port are removed, the boundary disappears and the model is closed again</li>
        </ol>

        <h4>Step 6: Configure Handlers (Handler Tab)</h4>
        <ul>
            <li><strong>Name:</strong> unique identifier; it is also the file name (<code>src/&lt;name&gt;.rs</code>)</li>
            <li><strong>Type:</strong> only the types valid for the Code Language and Simulation Type of the Run tab are listed:
                <ul>
                    <li><strong>function</strong> (IN/OUT, all): user code that reads the source or consumes the output. For an Input Handler on Rust No-Std Real Time Simulation (Host PC) the parameter <em>Poll period [ms]</em> sets how often <code>poll</code> is called while waiting</li>
                    <li><strong>embedded-channel</strong> (IN, Rust No-Std Real Time Async): an Embassy task reads the sensor and sends each sample through a queue (parameter <em>Queue size</em>)</li>
                    <li><strong>callback</strong> (OUT, all): one call per output value (e.g. write the PWM of the motor)</li>
                    <li><strong>csv</strong> (IN replay / OUT log; Python, Rust, Rust No-Std Real Time Simulation): parameter <em>CSV file</em></li>
                    <li><strong>mqtt</strong>, <strong>tcp</strong> and <strong>none</strong> (sleep) for the targets that support them. On Rust No-Std Real Time Async <em>mqtt</em> can be selected but no code is generated for it yet (the main file gets a <code>TODO</code>): write the network code in your own files and connect it with queues</li>
                </ul>
                The function to write for each type and the generated files are described in Help &gt; About Simulation, section 9.4.3
            </li>
            <li><strong>Port mapping:</strong> root ports of the handler with their data type and EIC/EOC</li>
            <li>Buttons (Rust No-Std): <strong>Save</strong> writes the generated <code>src/&lt;handler&gt;.rs</code> (and <code>src/input_handler.rs</code> when there are several Input Handlers); <strong>View handler file</strong> shows it; <strong>Generate new implementation handler file</strong> writes the user file <code>src/&lt;handler&gt;_imp.rs</code>; <strong>Edit current implementation handler file</strong> edits it; <strong>Remove handler</strong> deletes it from the diagram. Existing files are only overwritten after confirmation</li>
            <li>The generated simulation file declares the root ports in the <code>component!</code> (<code>input</code>/<code>output</code>) with the EIC/EOC, builds the handler resources and passes the handlers to <code>simulate_rt</code> / <code>simulate_rt_async</code></li>
            <li><strong>Cold boot on a board:</strong> sensors may need time after power-on (some I2C sensors, e.g. the BNO055, about 650 ms). Wait and retry their initialisation in the main instead of <code>unwrap()</code>/<code>expect()</code>; and saturate actuator values to their safe range in the <code>callback</code></li>
        </ul>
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

        <h4>6.4 Handler Tab Buttons</h4>
        <ul>
            <li><strong>Save:</strong> Saves name, type and parameters, and writes the generated handler file</li>
            <li><strong>View handler file:</strong> Shows the generated <code>src/&lt;handler&gt;.rs</code></li>
            <li><strong>Generate new implementation handler file:</strong> Writes the user file <code>src/&lt;handler&gt;_imp.rs</code> (asks before overwriting)</li>
            <li><strong>Edit current implementation handler file:</strong> Opens <code>src/&lt;handler&gt;_imp.rs</code> in the editor</li>
            <li><strong>Remove handler:</strong> Removes the handler; its root ports stay until they are removed too</li>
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
            <li><strong>Handler type missing in the list:</strong> the types depend on the Code Language and Simulation Type of the Run tab (e.g. <em>embedded-channel</em> needs Rust No-Std Real Time Async)</li>
            <li><strong>Cannot drop an instance outside the boundary / a handler inside it:</strong> instances belong to the model and handlers to the environment</li>
        </ul>
    </div>

    <div class="section">
        <h3>9. AI Project Assistant</h3>
        <p>The <strong>AI Project</strong> tab in the left panel allows you to create complete DEVS projects using natural language and/or SysML diagram images. The AI extracts models, ports, behavior, and connections automatically.</p>

        <h4>9.1 Accessing the AI Project Assistant</h4>
        <ul>
            <li>Click on the <strong>AI Project</strong> tab in the left sidebar panel</li>
            <li>A chat interface appears where you can describe your simulation</li>
            <li>The assistant uses LLM models (text + vision) running locally via Ollama</li>
        </ul>

        <h4>9.2 Input Options</h4>
        <ul>
            <li><strong>Text Only (Prompt 1):</strong> Describe models, ports, states, transitions, and connections in natural language. Most reliable method.</li>
            <li><strong>Images Only (Prompt 2):</strong> Attach SysML IBD + STM diagram images. The vision model extracts structure automatically.</li>
            <li><strong>Text + Images (Prompt 3 - Recommended):</strong> Combine images with text that reinforces port definitions and connection count. Best balance of accuracy and ease.</li>
        </ul>

        <h4>9.3 Using Images (IBD/STM Diagrams)</h4>
        <ul>
            <li>Click the 📷 button to attach images</li>
            <li>Provide <strong>1 IBD image</strong> (Internal Block Diagram) showing the coupled model with blocks, ports, and connections</li>
            <li>Provide <strong>1 STM image per atomic model</strong> (State Machine Diagram) showing states, transitions, and guards</li>
            <li><strong>Resolution:</strong> Minimum 800px width, text must be legible</li>
            <li><strong>Format:</strong> PNG or JPG (avoid PDF)</li>
        </ul>

        <h4>9.4 Recommended Prompt Structure</h4>
        <p>For best results with images, include this text:</p>
        <pre style="background: #f5f5f5; padding: 10px; border-radius: 4px; font-size: 12px;">
Create DEVS simulation in Python, sequential.
Name: MyProject, Folder: MyProject

Attached:
1. IBD of coupled model "TopModel" with N instances and M connections
2. STM of Model1 (states: s1, s2; ports: i_in Type IN, o_out Type OUT)
3. STM of Model2 (states: s1, s2; ports: i_port Type IN, o_port Type OUT)

Port data types are: TypeA and TypeB.
        </pre>

        <h4>9.5 Multi-Pass Vision Analysis</h4>
        <p>When images are provided, the AI uses a multi-pass approach for maximum accuracy:</p>
        <ul>
            <li><strong>IBD Pass 1:</strong> Extracts block names and port labels (simpler task)</li>
            <li><strong>IBD Pass 2:</strong> Traces connection lines using Pass 1 results as context</li>
            <li><strong>STM Passes:</strong> One per model, extracts states, transitions, guards, and notes</li>
            <li><strong>Cross-validation:</strong> STM port references verify IBD port assignments</li>
        </ul>

        <h4>9.6 Connection Inference</h4>
        <p>If the vision model fails to extract all connections, the system automatically infers missing ones:</p>
        <ul>
            <li>Activated when you state the connection count (e.g., "4 connections")</li>
            <li>Uses port data type matching: output ports connect to input ports of the same type on other instances</li>
            <li>Respects DEVS rules: each input receives from one source, outputs can fan-out</li>
        </ul>

        <h4>9.7 Smart Code Generation</h4>
        <p>The AI detects model patterns and generates functional implementation code:</p>
        <table style="width:100%; border-collapse: collapse; margin: 15px 0;">
            <tr style="background: #f5f5f5;">
                <th style="border: 1px solid #ddd; padding: 8px;">Pattern</th>
                <th style="border: 1px solid #ddd; padding: 8px;">Detection</th>
                <th style="border: 1px solid #ddd; padding: 8px;">Generates</th>
            </tr>
            <tr>
                <td style="border: 1px solid #ddd; padding: 8px;"><strong>Generator</strong></td>
                <td style="border: 1px solid #ddd; padding: 8px;">Custom type output, no same-type input</td>
                <td style="border: 1px solid #ddd; padding: 8px;">Counter, time parameter, periodic scheduling, item creation</td>
            </tr>
            <tr>
                <td style="border: 1px solid #ddd; padding: 8px;"><strong>Processor</strong></td>
                <td style="border: 1px solid #ddd; padding: 8px;">Same custom type in input AND output</td>
                <td style="border: 1px solid #ddd; padding: 8px;">Item storage, processing time, pass-through logic</td>
            </tr>
            <tr>
                <td style="border: 1px solid #ddd; padding: 8px;"><strong>Monitor</strong></td>
                <td style="border: 1px solid #ddd; padding: 8px;">Multiple inputs, simple output (bool)</td>
                <td style="border: 1px solid #ddd; padding: 8px;">Collection lists, clock tracking, observation period, stop signal</td>
            </tr>
        </table>

        <h4>9.8 Generation Workflow</h4>
        <ol>
            <li>Describe your project (text and/or images)</li>
            <li>The AI extracts models, ports, behavior, and connections</li>
            <li>Preview shows the extracted structure for verification</li>
            <li>If information is missing, the AI asks clarification questions</li>
            <li>When status shows <strong>Ready ✅</strong>, click <strong>Generate Project</strong></li>
            <li>Click <strong>Open in DevsForge</strong> to load the generated project</li>
        </ol>

        <h4>9.9 Vision Model Requirements</h4>
        <table style="width:100%; border-collapse: collapse; margin: 15px 0;">
            <tr style="background: #f5f5f5;">
                <th style="border: 1px solid #ddd; padding: 8px;">Model</th>
                <th style="border: 1px solid #ddd; padding: 8px;">VRAM</th>
                <th style="border: 1px solid #ddd; padding: 8px;">Quality</th>
            </tr>
            <tr>
                <td style="border: 1px solid #ddd; padding: 8px;"><code>gemma4:12b</code></td>
                <td style="border: 1px solid #ddd; padding: 8px;">8+ GB</td>
                <td style="border: 1px solid #ddd; padding: 8px;"><strong>Recommended</strong> — Best port and connection reading in tests</td>
            </tr>
            <tr>
                <td style="border: 1px solid #ddd; padding: 8px;"><code>qwen2.5vl:7b</code></td>
                <td style="border: 1px solid #ddd; padding: 8px;">6+ GB</td>
                <td style="border: 1px solid #ddd; padding: 8px;"><strong>Recommended</strong> — Reads diagrams well and loads in current Ollama</td>
            </tr>
            <tr>
                <td style="border: 1px solid #ddd; padding: 8px;"><code>llama3.2-vision:11b</code></td>
                <td style="border: 1px solid #ddd; padding: 8px;">8+ GB</td>
                <td style="border: 1px solid #ddd; padding: 8px;">Needs an Ollama build with <code>mllama</code> support (fails to load in 0.40.x)</td>
            </tr>
            <tr>
                <td style="border: 1px solid #ddd; padding: 8px;"><code>llava:13b</code></td>
                <td style="border: 1px solid #ddd; padding: 8px;">10+ GB</td>
                <td style="border: 1px solid #ddd; padding: 8px;">Good reasoning + vision</td>
            </tr>
            <tr>
                <td style="border: 1px solid #ddd; padding: 8px;"><code>llava:7b</code></td>
                <td style="border: 1px solid #ddd; padding: 8px;">5+ GB</td>
                <td style="border: 1px solid #ddd; padding: 8px;">Limited — basic OCR, weak line tracing</td>
            </tr>
        </table>

        <h4>9.10 Tips for Best Results</h4>
        <ul>
            <li>Always state the <strong>number of connections</strong> explicitly (e.g., "4 conexiones")</li>
            <li>List port definitions in text even when using images (text overrides image)</li>
            <li>Use high-resolution images with clear, legible text labels</li>
            <li>Port labels in IBD should follow "name:Type" format</li>
            <li>Use <code>gemma4:12b</code> (default) for diagram comprehension</li>
        </ul>

        <h4>9.11 Boards, Run Mode and Open Models</h4>
        <ul>
            <li><strong>Board:</strong> for Rust No-Std Real Time Blocking/Async you can ask for the ESP32-C6 (default ESP32-C3). The project opens with that Target Board and includes <code>Cargo.toml</code>, <code>.cargo/config.toml</code>, <code>rust-toolchain.toml</code> and <code>build.rs</code> for it</li>
            <li><strong>Run Mode:</strong> you can also ask for "Flash" or "Compile" (default Simulation)</li>
            <li><strong>Open models:</strong> describe what comes from outside and what goes out, e.g. <em>"the controller receives i_q and i_w from an I2C sensor through an embedded-channel handler imu_in, and o_torque goes to the motor through a callback handler motor_out"</em>. The assistant creates the root ports, the EIC/EOC and the handlers; their code is generated afterwards from the Handler tab</li>
            <li>If a handler type is not valid for the language and simulation type, or a port belongs to two handlers, the assistant asks you before generating</li>
            <li>Project and folder names may only use letters, digits, <code>_</code> and <code>-</code>; model and handler names must be identifiers</li>
        </ul>
    </div>

    <div class="section">
        <h3>10. Next Steps</h3>
        <p>After creating your model structure:</p>
        <ol>
            <li>Go to the <strong>Code Tab</strong> to define behavioral implementation for each atomic model</li>
            <li>Go to the <strong>Run Tab</strong> to configure and execute simulations</li>
            <li>Choose a simulation type:
                <ul>
                    <li><strong>Sequential / Parallel:</strong> Standard simulation on the server (Java, Python, Rust)</li>
                    <li><strong>Real Time:</strong> Wall-clock time simulation using tokio (Rust only)</li>
                    <li><strong>Real Time ESP32-C3:</strong> Deploy to ESP32-C3-DevKitC-RUST-1 WS2812 hardware (Rust only)</li>
                    <li><strong>Real Time Blocking/Async (No-Std):</strong> Deploy bare-metal to the selected Target Board (ESP32-C3 or ESP32-C6) via JTAG using probe-rs (Rust No-Std only)</li>
                    <li><strong>Real Time Simulation (No-Std):</strong> Run the same bare-metal model on the host PC, with no board required (Rust No-Std only)</li>
                </ul>
            </li>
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
