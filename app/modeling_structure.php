    <!-- Contenedor principal que ocupará la mayor parte del espacio -->
    <div class="flex-grow-1 position-relative">
        <div id="toolbar_diagram">
            <div style="width:100%;text-align:center;font-weight:bold;font-size:10px;margin-bottom:3px;text-decoration:underline;">Toolbox</div>
            <!-- Atomic Toolbox (visible por defecto) -->
            <div id="atomic_toolbox" class="toolbox-content"></div>
            <!-- Coupled Toolbox (oculto por defecto) -->
            <div id="coupled_toolbox" class="toolbox-content" style="display: none;"></div>
        </div>
        <div id="canvas_container">
            <!-- Toggle Buttons Atomic/Coupled -->
            <div id="diagram-mode-toggle" class="diagram-mode-toggle">
                <button id="btn-atomic" class="mode-btn active" data-mode="atomic">
                    <span class="mode-icon">A</span>
                    <span class="mode-label">Atomic</span>
                </button>
                <button id="btn-coupled" class="mode-btn" data-mode="coupled">
                    <span class="mode-icon">C</span>
                    <span class="mode-label">Coupled</span>
                </button>
            </div>
            <!-- Atomic Diagram (visible por defecto) -->
            <div id="canvas_diagram" class="canvas-diagram active">
                <div id="file-name-display" class="file-name-display">
                    <span class="file-name-text">File name: Undefined</span>
                    <button class="file-name-close" title="Close">&times;</button>
                </div>
            </div>
            <!-- Coupled Diagram (oculto por defecto) -->
            <div id="canvas_coupled_diagram" class="canvas-diagram" style="display: none;">
                <div id="coupled-file-name-display" class="file-name-display">
                    <span class="file-name-text">File name: Undefined</span>
                    <button class="file-name-close" title="Close">&times;</button>
                </div>
            </div>
        </div>        
    </div>
    
    <!-- Pestañas en la parte inferior con resizeable -->
    <div id="resize-handle" class="resize-handle"></div>
    <div id="tabs-container" class="container-fluid mt-auto border-top position-relative">
        
        
        <ul class="nav nav-tabs label-form" id="myTab" role="tablist">
            <li class="nav-item" role="presentation">
                <button class="nav-link active" id="project-tab" data-bs-toggle="tab" data-bs-target="#project-tab-pane" 
                        type="button" role="tab" aria-controls="project-tab-pane" aria-selected="true">
                    Project
                </button>
            </li>
            <li class="nav-item" role="presentation">
                <button class="nav-link" id="atomic-tab" data-bs-toggle="tab" data-bs-target="#atomic-tab-pane" 
                        type="button" role="tab" aria-controls="atomic-tab-pane" aria-selected="false">
                    Atomic
                </button>
            </li>
            <li class="nav-item" role="presentation">
                <button class="nav-link" id="instance-tab" data-bs-toggle="tab" data-bs-target="#instance-tab-pane" 
                        type="button" role="tab" aria-controls="instance-tab-pane" aria-selected="false">
                    Instance
                </button>
            </li>
            <li class="nav-item" role="presentation">
                <button class="nav-link" id="code-tab" data-bs-toggle="tab" data-bs-target="#code-tab-pane" 
                        type="button" role="tab" aria-controls="code-tab-pane" aria-selected="false">
                    Code
                </button>
            </li>
            <li class="nav-item" role="presentation">
                <button class="nav-link" id="run-tab" data-bs-toggle="tab" data-bs-target="#run-tab-pane" 
                        type="button" role="tab" aria-controls="run-tab-pane" aria-selected="false">
                    Run
                </button>
            </li>
        </ul>
        <div class="tab-content label-form" id="myTabContent">
            <div class="tab-pane fade show active p-2" id="project-tab-pane" role="tabpanel" aria-labelledby="project-tab" tabindex="0">
                <form id="project-form" class="row g-2">
                    <div class="col-md-12">
                        <label for="project-file-name" class="form-label label-form">File Name:</label>
                        <input type="text" class="form-control form-control-sm value-form" id="project-file-name" readonly>
                    </div>
                    <div class="col-md-12">
                        <label for="project-code-folder" class="form-label label-form">Code Folder:</label>
                        <input type="text" class="form-control form-control-sm value-form" id="project-code-folder" placeholder="Leave empty for default (code/)">
                        <div class="form-text" style="font-size: 0.75rem;">Relative path from ./code/ directory. Example: "my_project" will create ./code/my_project/</div>
                    </div>
                    <div class="col-md-12">
                        <label for="project-description" class="form-label label-form">Project Description:</label>
                        <textarea class="form-control form-control-sm value-form" id="project-description" rows="4"></textarea>
                    </div>
                    <div class="col-12 mt-2">
                        <button type="button" id="project-save" class="btn btn-sm btn-primary">Save</button>
                        <button type="button" id="project-reset" class="btn btn-sm btn-secondary">Reset</button>
                    </div>
                </form>
            </div>
            <div class="tab-pane fade p-2" id="atomic-tab-pane" role="tabpanel" aria-labelledby="atomic-tab" tabindex="0">
                <div id="atomic-default-content">
                    <p class="label-form">Atomic content will be displayed here</p>
                </div>
                <div id="atomic-properties-form" style="display: none;">
                    <form id="atomic-form" class="row g-2">
                        <div class="col-md-12">
                            <label for="atomic-name" class="form-label label-form">Atomic Name: <span class="text-danger">*</span></label>
                            <input type="text" class="form-control form-control-sm value-form" id="atomic-name" required>
                            <div class="invalid-feedback">Atomic Name is required.</div>
                        </div>
                        <div class="col-md-12">
                            <label for="atomic-description" class="form-label label-form">Description:</label>
                            <textarea class="form-control form-control-sm value-form" id="atomic-description" rows="3"></textarea>
                        </div>
                        <div class="col-12 mt-2">
                            <button type="button" id="atomic-save" class="btn btn-sm btn-primary">Save</button>
                            <button type="button" id="atomic-reset" class="btn btn-sm btn-secondary">Reset</button>
                        </div>
                    </form>
                </div>
                <div id="port-properties-form" style="display: none;">
                    <form id="port-form" class="row g-2">
                        <div class="col-md-12">
                            <label for="port-atomic-name" class="form-label label-form">Atomic:</label>
                            <input type="text" class="form-control form-control-sm value-form" id="port-atomic-name" readonly>
                        </div>
                        <div class="col-md-12">
                            <label for="port-type" class="form-label label-form">Port Type:</label>
                            <input type="text" class="form-control form-control-sm value-form" id="port-type" readonly>
                        </div>
                        <div class="col-md-12">
                            <label for="port-name" class="form-label label-form">Port Name: <span class="text-danger">*</span></label>
                            <input type="text" class="form-control form-control-sm value-form" id="port-name" required>
                            <div class="invalid-feedback">Port Name is required.</div>
                        </div>
                        <div class="col-md-12">
                            <label for="port-data-type" class="form-label label-form">Port Data Type: <span class="text-danger">*</span></label>
                            <input type="text" class="form-control form-control-sm value-form" id="port-data-type" required>
                            <div class="invalid-feedback">Port Data Type is required.</div>
                        </div>
                        <div class="col-md-12">
                            <label for="port-description" class="form-label label-form">Description:</label>
                            <textarea class="form-control form-control-sm value-form" id="port-description" rows="3"></textarea>
                        </div>
                        <div class="col-12 mt-2">
                            <button type="button" id="port-save" class="btn btn-sm btn-primary">Save</button>
                            <button type="button" id="port-reset" class="btn btn-sm btn-secondary">Reset</button>
                        </div>
                    </form>
                </div>
            </div>
            <!-- Instance Tab Pane (para modo Coupled) -->
            <div class="tab-pane fade p-2" id="instance-tab-pane" role="tabpanel" aria-labelledby="instance-tab" tabindex="0">
                <div id="instance-default-content">
                    <p class="label-form">Instance content will be displayed here</p>
                    <p class="label-form text-muted small">Switch to Coupled mode and select an instance to view its properties</p>
                </div>
                <div id="instance-properties-form" style="display: none;">
                    <form id="instance-form" class="row g-2">
                        <div class="col-md-12">
                            <label for="instance-model" class="form-label label-form">Atomic Model:</label>
                            <input type="text" class="form-control form-control-sm value-form" id="instance-model" readonly>
                        </div>
                        <div class="col-md-12">
                            <label for="instance-name" class="form-label label-form">Instance Name: <span class="text-danger">*</span></label>
                            <input type="text" class="form-control form-control-sm value-form" id="instance-name" required>
                            <div class="invalid-feedback">Instance Name is required.</div>
                        </div>
                        <div class="col-md-12">
                            <label for="instance-description" class="form-label label-form">Description:</label>
                            <textarea class="form-control form-control-sm value-form" id="instance-description" rows="3"></textarea>
                        </div>
                        <div class="col-md-12">
                            <label class="form-label label-form">Ports:</label>
                            <div id="instance-ports-list" class="border p-2 rounded" style="max-height: 100px; overflow-y: auto;">
                                <!-- Puertos de la instancia (sólo lectura) -->
                            </div>
                        </div>
                        <div class="col-12 mt-2">
                            <button type="button" id="instance-save" class="btn btn-sm btn-primary">Save</button>
                            <button type="button" id="instance-reset" class="btn btn-sm btn-secondary">Reset</button>
                            <button type="button" id="instance-sync" class="btn btn-sm btn-outline-secondary" title="Sync ports with Atomic model">
                                <i class="fas fa-sync-alt"></i> Sync
                            </button>
                        </div>
                    </form>
                </div>
                <div id="instance-port-properties-form" style="display: none;">
                    <form id="instance-port-form" class="row g-2">
                        <div class="col-md-12">
                            <label for="instance-port-atomic-instance" class="form-label label-form">Atomic Instance:</label>
                            <input type="text" class="form-control form-control-sm value-form" id="instance-port-atomic-instance" readonly>
                        </div>
                        <div class="col-md-12">
                            <label for="instance-port-type" class="form-label label-form">Port Type:</label>
                            <input type="text" class="form-control form-control-sm value-form" id="instance-port-type" readonly>
                        </div>
                        <div class="col-md-12">
                            <label for="instance-port-name" class="form-label label-form">Port Name:</label>
                            <input type="text" class="form-control form-control-sm value-form" id="instance-port-name" readonly>
                        </div>
                        <div class="col-md-12">
                            <label for="instance-port-data-type" class="form-label label-form">Port Data Type:</label>
                            <input type="text" class="form-control form-control-sm value-form" id="instance-port-data-type" readonly>
                        </div>
                        <div class="col-md-12">
                            <label for="instance-port-description" class="form-label label-form">Description:</label>
                            <textarea class="form-control form-control-sm value-form" id="instance-port-description" rows="2" readonly></textarea>
                        </div>
                        <div class="col-12 mt-2" id="instance-port-datatype-error-alert" style="display: none;">
                            <div class="alert alert-danger alert-sm mb-0 py-2">
                                <i class="fas fa-exclamation-triangle"></i> <strong>Port Data Type Mismatch!</strong>
                                <p class="mb-0 mt-1 small" id="instance-port-error-message"></p>
                            </div>
                        </div>
                        <div class="col-12 mt-2">
                            <p class="text-muted small mb-0"><i class="fas fa-info-circle"></i> Port properties are inherited from the Atomic model and cannot be edited here.</p>
                        </div>
                    </form>
                </div>
            </div>
            <div class="tab-pane fade p-2" id="code-tab-pane" role="tabpanel" aria-labelledby="code-tab" tabindex="0">
                <div id="code-default-content">
                    <p class="small">Code content will be displayed here</p>
                </div>
                <div id="atomic-code-form" style="display: none;">
                    <div class="d-flex justify-content-between align-items-center mb-3">
                        <h5 id="code-class-title" class="mb-0">Class</h5>
                        <div class="d-flex align-items-center">
                            <label for="code-language" class="me-2 mb-0">Code Language:</label>
                            <select id="code-language" class="form-select form-select-sm" style="width: auto;">
                                <option value="Java">Java</option>
                                <option value="Python">Python</option>
                                <option value="Rust">Rust</option>
                            </select>
                        </div>
                    </div>
                    <form id="code-form" class="row g-2">
                        <!-- Libraries Section -->
                        <div class="col-12 mb-2">
                            <div class="card">
                                <div class="card-header bg-light d-flex justify-content-between align-items-center collapsible-header" data-bs-toggle="collapse" data-bs-target="#libraries-content" aria-expanded="true">
                                    <h6 class="m-0">Libraries and other headers</h6>
                                    <i class="collapse-icon">-</i>
                                </div>
                                <div id="libraries-content" class="collapse show">
                                    <div class="card-body">
                                        <div class="mb-2">
                                            <label for="libraries-declare" class="form-label label-form">Declare:</label>
                                            <div id="libraries-declare" class="code-editor"></div>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                        <!-- Attributes Section -->
                        <div class="col-12 mb-2">
                            <div class="card">
                                <div class="card-header bg-light d-flex justify-content-between align-items-center collapsible-header" data-bs-toggle="collapse" data-bs-target="#attributes-content" aria-expanded="true">
                                    <h6 class="m-0">Attributes</h6>
                                    <i class="collapse-icon">-</i>
                                </div>
                                <div id="attributes-content" class="collapse show">
                                    <div class="card-body">
                                        <div class="mb-2">
                                            <label for="attributes-declare" class="form-label label-form">Declare:</label>
                                            <div id="attributes-declare" class="code-editor"></div>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                        <!-- Constructor Section -->
                        <div class="col-12 mb-2">
                            <div class="card">
                                <div class="card-header bg-light d-flex justify-content-between align-items-center collapsible-header" data-bs-toggle="collapse" data-bs-target="#constructor-content" aria-expanded="false">
                                    <h6 class="m-0">Constructor</h6>
                                    <i class="collapse-icon">+</i>
                                </div>
                                <div id="constructor-content" class="collapse">
                                    <div class="card-body">
                                        <div class="mb-2">
                                            <label for="constructor-declare" class="form-label label-form">Declare:</label>
                                            <div id="constructor-declare" class="code-declare"></div>
                                        </div>
                                        <div>
                                            <label for="constructor-body" class="form-label label-form">Body:</label>
                                            <div id="constructor-body" class="code-editor"></div>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                        <!-- Method initialize Section -->
                        <div id="initialize-card" class="col-12 mb-2">
                            <div class="card">
                                <div class="card-header bg-light d-flex justify-content-between align-items-center collapsible-header" data-bs-toggle="collapse" data-bs-target="#initialize-content" aria-expanded="false">
                                    <h6 class="m-0">Method initialize</h6>
                                    <i class="collapse-icon">+</i>
                                </div>
                                <div id="initialize-content" class="collapse">
                                    <div class="card-body">
                                        <div class="mb-2">
                                            <label for="initialize-declare" class="form-label label-form">Declare:</label>
                                            <div id="initialize-declare" class="code-declare"></div>
                                        </div>
                                        <div>
                                            <label for="initialize-body" class="form-label label-form">Body:</label>
                                            <div id="initialize-body" class="code-editor"></div>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                        <!-- Method exit Section -->
                        <div id="exit-card" class="col-12 mb-2">
                            <div class="card">
                                <div class="card-header bg-light d-flex justify-content-between align-items-center collapsible-header" data-bs-toggle="collapse" data-bs-target="#exit-content" aria-expanded="false">
                                    <h6 class="m-0">Method exit</h6>
                                    <i class="collapse-icon">+</i>
                                </div>
                                <div id="exit-content" class="collapse">
                                    <div class="card-body">
                                        <div class="mb-2">
                                            <label for="exit-declare" class="form-label label-form">Declare:</label>
                                            <div id="exit-declare" class="code-declare"></div>
                                        </div>
                                        <div>
                                            <label for="exit-body" class="form-label label-form">Body:</label>
                                            <div id="exit-body" class="code-editor"></div>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                        <!-- Method deltint Section -->
                        <div class="col-12 mb-2">
                            <div class="card">
                                <div class="card-header bg-light d-flex justify-content-between align-items-center collapsible-header" data-bs-toggle="collapse" data-bs-target="#deltint-content" aria-expanded="false">
                                    <h6 class="m-0">Method deltint</h6>
                                    <i class="collapse-icon">+</i>
                                </div>
                                <div id="deltint-content" class="collapse">
                                    <div class="card-body">
                                        <div class="mb-2">
                                            <label for="deltint-declare" class="form-label label-form">Declare:</label>
                                            <div id="deltint-declare" class="code-declare-imp code-disabled"></div>
                                        </div>
                                        <div>
                                            <label for="deltint-body" class="form-label label-form">Body:</label>
                                            <div id="deltint-body" class="code-editor-imp code-disabled"></div>
                                        </div>
                                        <div class="text-center mt-3">
                                            <button type="button" id="generate-imp" class="btn btn-sm btn-success">Generate new implementation file</button>
                                            <button type="button" id="edit-imp" class="btn btn-sm btn-primary">Edit current implementation file</button>
                                        </div>                                        
                                    </div>
                                </div>
                            </div>
                        </div>
                        <!-- Method deltext Section -->
                        <div class="col-12 mb-2">
                            <div class="card">
                                <div class="card-header bg-light d-flex justify-content-between align-items-center collapsible-header" data-bs-toggle="collapse" data-bs-target="#deltext-content" aria-expanded="false">
                                    <h6 class="m-0">Method deltext</h6>
                                    <i class="collapse-icon">+</i>
                                </div>
                                <div id="deltext-content" class="collapse">
                                    <div class="card-body">
                                        <div class="mb-2">
                                            <label for="deltext-declare" class="form-label label-form">Declare:</label>
                                            <div id="deltext-declare" class="code-declare-imp code-disabled"></div>
                                        </div>
                                        <div>
                                            <label for="deltext-body" class="form-label label-form">Body:</label>
                                            <div id="deltext-body" class="code-editor-imp code-disabled"></div>
                                        </div>
                                        <div class="text-center mt-3">
                                            <button type="button" id="generate-imp-deltext" class="btn btn-sm btn-success">Generate new implementation file</button>
                                            <button type="button" id="edit-imp-deltext" class="btn btn-sm btn-primary">Edit current implementation file</button>
                                        </div>                                        
                                    </div>
                                </div>
                            </div>
                        </div>
                        <!-- Method lambda Section -->
                        <div class="col-12 mb-2">
                            <div class="card">
                                <div class="card-header bg-light d-flex justify-content-between align-items-center collapsible-header" data-bs-toggle="collapse" data-bs-target="#lambda-content" aria-expanded="false">
                                    <h6 class="m-0">Method lambda</h6>
                                    <i class="collapse-icon">+</i>
                                </div>
                                <div id="lambda-content" class="collapse">
                                    <div class="card-body">
                                        <div class="mb-2">
                                            <label for="lambda-declare" class="form-label label-form">Declare:</label>
                                            <div id="lambda-declare" class="code-declare-imp code-disabled"></div>
                                        </div>
                                        <div>
                                            <label for="lambda-body" class="form-label label-form">Body:</label>
                                            <div id="lambda-body" class="code-editor-imp code-disabled"></div>
                                        </div>
                                        <div class="text-center mt-3">
                                            <button type="button" id="generate-imp-lambda" class="btn btn-sm btn-success">Generate new implementation file</button>
                                            <button type="button" id="edit-imp-lambda" class="btn btn-sm btn-primary">Edit current implementation file</button>
                                        </div>                                        
                                    </div>
                                </div>
                            </div>
                        </div>
                        <div class="col-12 mt-2 text-center">
                            <button type="button" id="code-save" class="btn btn-sm btn-primary">Save</button>
                            <button type="button" id="code-reset" class="btn btn-sm btn-secondary mx-2">Reset</button>
                            <button type="button" id="code-view" class="btn btn-sm btn-info">View Code Pre Generated</button>
                        </div>
                    </form>
                </div>
            </div>
            <div class="tab-pane fade p-2" id="run-tab-pane" role="tabpanel" aria-labelledby="run-tab" tabindex="0">
                <div class="run-simulation-container">
                    <div class="d-flex justify-content-between align-items-center mb-3">
                        <h5 class="mb-0">Run Simulation</h5>
                        <div class="d-flex align-items-center">
                            <label for="codeLanguageSelect" class="form-label me-2 mb-0">Code Language:</label>
                            <select class="form-select form-select-sm" id="codeLanguageSelect" style="width: auto;">
                                <option value="Java" selected>JAVA</option>
                                <option value="Python">Python</option>
                                <option value="Rust">Rust</option>
                            </select>
                        </div>
                    </div>

                    <div class="card mb-3">
                        <div class="card-header">
                            <h6 class="mb-0">Configuration</h6>
                        </div>
                        <div class="card-body">
                            <div class="mb-3">
                                <label for="classNameInput" class="form-label">Coupled Name <span class="text-danger">*</span></label>
                                <input type="text" class="form-control" id="classNameInput" required>
                                <div class="invalid-feedback">
                                    Coupled name is required and cannot contain spaces.
                                </div>
                            </div>

                            <div class="mb-3">
                                <label for="descriptionInput" class="form-label">Description</label>
                                <textarea class="form-control" id="descriptionInput" rows="3" placeholder="Enter a description for this simulation (optional)"></textarea>
                            </div>

                            <div class="mb-3">
                                <label for="typeSimulationSelect" class="form-label">Type Simulation</label>
                                <select class="form-select" id="typeSimulationSelect">
                                    <option value="Sequential" selected>Sequential</option>
                                    <option value="Parallel">Parallel</option>
                                </select>
                                <div class="form-text" id="simulationTypeHelp" style="display: none;">
                                    <small class="text-muted">Parallel simulation is only available for Java.</small>
                                </div>
                            </div>
                        </div>
                    </div>

                    <div class="d-flex gap-2">
                        <button type="button" class="btn btn-primary" id="generateSimulationBtn">Generate new simulation file</button>
                        <button type="button" class="btn btn-secondary" id="editSimulationBtn">Edit current simulation file</button>
                        <button type="button" class="btn btn-success" id="runSimulationBtn">Run Simulation</button>
                    </div>
                </div>
            </div>
        </div>
    </div>

    <div class="modal fade" id="codeViewModal" tabindex="-1" aria-labelledby="codeViewModalLabel" aria-hidden="true">
        <div class="modal-dialog modal-xl modal-dialog-centered">
            <div class="modal-content" style="height: 80vh; max-height: 80vh;">
                <div class="modal-header">
                    <h5 class="modal-title" id="codeViewModalLabel">Generated Code</h5>
                    <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>
                </div>
                <div class="modal-body d-flex flex-column">
                    <div id="generated-code" class="code-viewer flex-grow-1"></div>
                </div>
                <div class="modal-footer">
                    <button type="button" class="btn btn-primary" id="copyCodeViewBtn">Copy Code</button>
                    <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Close</button>
                </div>
            </div>
        </div>
    </div>

    <!-- Modal para confirmación de sobrescritura -->
    <div class="modal fade" id="confirmOverwriteModal" tabindex="-1" aria-labelledby="confirmOverwriteModalLabel" aria-hidden="true">
        <div class="modal-dialog modal-dialog-centered">
            <div class="modal-content">
                <div class="modal-header">
                    <h5 class="modal-title" id="confirmOverwriteModalLabel">Confirm Overwrite</h5>
                    <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>
                </div>
                <div class="modal-body">
                    <p id="overwrite-message"></p>
                </div>
                <div class="modal-footer">
                    <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Cancel</button>
                    <button type="button" class="btn btn-danger" id="confirm-overwrite-btn">Yes, overwrite</button>
                </div>
            </div>
        </div>
    </div>

    <!-- Modal para editar archivo de implementación -->
    <div class="modal fade" id="editImpModal" tabindex="-1" aria-labelledby="editImpModalLabel" aria-hidden="true">
        <div class="modal-dialog modal-xl modal-dialog-centered">
            <div class="modal-content" style="height: 80vh; max-height: 80vh;">
                <div class="modal-header">
                    <h5 class="modal-title" id="editImpModalLabel">Edit Implementation File</h5>
                    <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>
                </div>
                <div class="modal-body d-flex flex-column">
                    <div id="imp-editor" class="code-viewer flex-grow-1"></div>
                </div>
                <div class="modal-footer">
                    <button type="button" class="btn btn-success" id="save-imp-btn">
                        <i class="fas fa-save"></i> Save
                    </button>
                    <button type="button" class="btn btn-primary" id="copyCodeImpBtn">Copy Code</button>
                    <button type="button" class="btn btn-secondary" id="close-imp-btn">Close</button>
                </div>
            </div>
        </div>
    </div>

    <!-- Modal genérico -->
    <div class="modal fade" id="messageModal" tabindex="-1" aria-labelledby="messageModalLabel" aria-hidden="true">
        <div class="modal-dialog modal-dialog-centered">
            <div class="modal-content">
                <div class="modal-header">
                    <h5 class="modal-title" id="messageModalLabel">Message</h5>
                    <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>
                </div>
                <div class="modal-body">
                    <p id="messageModalBody"></p>
                </div>
                <div class="modal-footer">
                    <button type="button" class="btn btn-primary" data-bs-dismiss="modal">OK</button>
                </div>
            </div>
        </div>
    </div>

    <!-- Modal para confirmar cierre con cambios sin guardar -->
    <div class="modal fade" id="confirmCloseModal" tabindex="-1" aria-labelledby="confirmCloseModalLabel" aria-hidden="true">
        <div class="modal-dialog modal-dialog-centered">
            <div class="modal-content">
                <div class="modal-header">
                    <h5 class="modal-title" id="confirmCloseModalLabel">Confirm Close</h5>
                    <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>
                </div>
                <div class="modal-body">
                    <p>There are unsaved changes. Do you want to save them before closing?</p>
                </div>
                <div class="modal-footer">
                    <button type="button" class="btn btn-secondary" id="cancel-close-btn">Cancel</button>
                    <button type="button" class="btn btn-primary" id="save-close-btn">Save & Close</button>
                    <button type="button" class="btn btn-danger" id="confirm-close-btn">Close without saving</button>
                </div>
            </div>
        </div>
    </div>

    <!-- Modal para confirmación de guardado de archivo principal nuevo -->
    <div class="modal fade" id="newFileModal" tabindex="-1" aria-labelledby="newFileModalLabel" aria-hidden="true">
        <div class="modal-dialog modal-dialog-centered">
            <div class="modal-content">
                <div class="modal-header">
                    <h5 class="modal-title" id="newFileModalLabel">Confirm Save</h5>
                    <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>
                </div>
                <div class="modal-body">
                    <p id="new-file-message"></p>
                </div>
                <div class="modal-footer">
                    <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Cancel</button>
                    <button type="button" class="btn btn-primary" id="confirm-new-file-btn">Save</button>
                </div>
            </div>
        </div>
    </div>

    <!-- Modal para confirmación de sobrescritura de archivo principal -->
    <div class="modal fade" id="overwriteFileModal" tabindex="-1" aria-labelledby="overwriteFileModalLabel" aria-hidden="true">
        <div class="modal-dialog modal-dialog-centered">
            <div class="modal-content">
                <div class="modal-header">
                    <h5 class="modal-title" id="overwriteFileModalLabel">Confirm Overwrite</h5>
                    <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>
                </div>
                <div class="modal-body">
                    <p id="overwrite-file-message"></p>
                </div>
                <div class="modal-footer">
                    <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Cancel</button>
                    <button type="button" class="btn btn-danger" id="confirm-overwrite-file-btn">Overwrite</button>
                </div>
            </div>
        </div>
    </div>

    <!-- Modal para mensajes de éxito de archivo principal-->
    <div class="modal fade" id="successModal" tabindex="-1" aria-labelledby="successModalLabel" aria-hidden="true">
        <div class="modal-dialog modal-dialog-centered">
            <div class="modal-content">
                <div class="modal-header">
                    <h5 class="modal-title" id="successModalLabel">Success</h5>
                    <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>
                </div>
                <div class="modal-body">
                    <p id="success-message"></p>
                </div>
                <div class="modal-footer">
                    <button type="button" class="btn btn-primary" data-bs-dismiss="modal">OK</button>
                </div>
            </div>
        </div>
    </div>

    <!-- Modal para confirmar Reset -->
    <div class="modal fade" id="confirmResetModal" tabindex="-1" aria-labelledby="confirmResetModalLabel" aria-hidden="true">
        <div class="modal-dialog modal-dialog-centered">
            <div class="modal-content">
                <div class="modal-header">
                    <h5 class="modal-title" id="confirmResetModalLabel">Confirm Reset</h5>
                    <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>
                </div>
                <div class="modal-body">
                    <p>Are you sure you want to reset all parts of the code to their previous saved state? This will affect:</p>
                    <ul>
                        <li>Attributes</li>
                        <li>Constructor</li>
                        <li>Method initialize</li>
                        <li>Method exit</li>
                    </ul>
                    <p>This action cannot be undone.</p>
                </div>
                <div class="modal-footer">
                    <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Cancel</button>
                    <button type="button" class="btn btn-danger" id="confirm-reset-btn">Reset</button>
                </div>
            </div>
        </div>
    </div>

    <!-- Modal para confirmar Reset de Atomic -->
    <div class="modal fade" id="confirmAtomicResetModal" tabindex="-1" aria-labelledby="confirmAtomicResetModalLabel" aria-hidden="true">
        <div class="modal-dialog modal-dialog-centered">
            <div class="modal-content">
                <div class="modal-header">
                    <h5 class="modal-title" id="confirmAtomicResetModalLabel">Confirm Reset</h5>
                    <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>
                </div>
                <div class="modal-body">
                    <p>Are you sure you want to reset the Atomic properties to their previous saved state? This will affect:</p>
                    <ul>
                        <li>Atomic Name</li>
                        <li>Description</li>
                    </ul>
                    <p>This action cannot be undone.</p>
                </div>
                <div class="modal-footer">
                    <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Cancel</button>
                    <button type="button" class="btn btn-danger" id="confirm-atomic-reset-btn">Reset</button>
                </div>
            </div>
        </div>
    </div>

    <!-- Modal para confirmar Reset de Port -->
    <div class="modal fade" id="confirmPortResetModal" tabindex="-1" aria-labelledby="confirmPortResetModalLabel" aria-hidden="true">
        <div class="modal-dialog modal-dialog-centered">
            <div class="modal-content">
                <div class="modal-header">
                    <h5 class="modal-title" id="confirmPortResetModalLabel">Confirm Reset</h5>
                    <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>
                </div>
                <div class="modal-body">
                    <p>Are you sure you want to reset the Port properties to their previous saved state? This will affect:</p>
                    <ul>
                        <li>Port Name</li>
                        <li>Port Data Type</li>
                        <li>Description</li>
                    </ul>
                    <p>This action cannot be undone.</p>
                </div>
                <div class="modal-footer">
                    <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Cancel</button>
                    <button type="button" class="btn btn-danger" id="confirm-port-reset-btn">Reset</button>
                </div>
            </div>
        </div>
    </div>

    <!-- Modal para confirmar Reset de Instance -->
    <div class="modal fade" id="confirmInstanceResetModal" tabindex="-1" aria-labelledby="confirmInstanceResetModalLabel" aria-hidden="true">
        <div class="modal-dialog modal-dialog-centered">
            <div class="modal-content">
                <div class="modal-header">
                    <h5 class="modal-title" id="confirmInstanceResetModalLabel">Confirm Reset</h5>
                    <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>
                </div>
                <div class="modal-body">
                    <p>Are you sure you want to reset the Instance properties to their previous saved state? This will affect:</p>
                    <ul>
                        <li>Instance Name</li>
                        <li>Description</li>
                    </ul>
                    <p>This action cannot be undone.</p>
                </div>
                <div class="modal-footer">
                    <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Cancel</button>
                    <button type="button" class="btn btn-danger" id="confirm-instance-reset-btn">Reset</button>
                </div>
            </div>
        </div>
    </div>

    <!-------------------------------------- Modals para FILE SIMULATION -------------------------------------->
    <!-- File Name Modal -->
    <div class="modal fade" id="fileNameModal" tabindex="-1">
        <div class="modal-dialog">
            <div class="modal-content">
                <div class="modal-header">
                    <h5 class="modal-title">Save File</h5>
                    <button type="button" class="btn-close" data-bs-dismiss="modal"></button>
                </div>
                <div class="modal-body">
                    <div class="mb-3">
                        <label for="fileName" class="form-label">File Name:</label>
                        <input type="text" class="form-control" id="fileName">
                    </div>
                </div>
                <div class="modal-footer">
                    <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Cancel</button>
                    <button type="button" class="btn btn-primary" id="confirmFileName">Save</button>
                </div>
            </div>
        </div>
    </div>

    <!-- Confirm Save Modal -->
    <div class="modal fade" id="confirmSaveModal" tabindex="-1">
        <div class="modal-dialog">
            <div class="modal-content">
                <div class="modal-header">
                    <h5 class="modal-title">Save Changes</h5>
                    <button type="button" class="btn-close" data-bs-dismiss="modal"></button>
                </div>
                <div class="modal-body">
                    <p>Save changes to <span id="currentFileName"></span>?</p>
                </div>
                <div class="modal-footer">
                    <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Cancel</button>
                    <button type="button" class="btn btn-primary" id="confirmSave">Save</button>
                </div>
            </div>
        </div>
    </div>

    <!-- Confirm Overwrite Modal -->
    <div class="modal fade" id="confirmOverwriteFileSimulationModal" tabindex="-1">
        <div class="modal-dialog">
            <div class="modal-content">
                <div class="modal-header">
                    <h5 class="modal-title">Confirm Overwrite</h5>
                    <button type="button" class="btn-close" data-bs-dismiss="modal"></button>
                </div>
                <div class="modal-body">
                    <p id="overwrite-file-simulation-message"></p>
                </div>
                <div class="modal-footer">
                    <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Cancel</button>
                    <button type="button" class="btn btn-primary" id="confirmOverwrite">Overwrite</button>
                </div>
            </div>
        </div>
    </div>

    <!-- Modal para cambios no guardados -->
    <div class="modal fade" id="confirmUnsavedModal" tabindex="-1">
        <div class="modal-dialog">
            <div class="modal-content">
                <div class="modal-header">
                    <h5 class="modal-title">Unsaved Changes</h5>
                    <button type="button" class="btn-close" data-bs-dismiss="modal"></button>
                </div>
                <div class="modal-body">
                    <p>There are unsaved changes. Do you want to continue without saving?</p>
                </div>
                <div class="modal-footer">
                    <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Cancel</button>
                    <button type="button" class="btn btn-danger" id="confirmUnsavedNo">No</button>
                    <button type="button" class="btn btn-primary" id="confirmUnsavedYes">Yes</button>
                </div>
            </div>
        </div>
    </div>

    <!-------------------------------------- Modals para RUN SIMULATION ------------------------------------>
    <!-- Modal para ver código generado de simulación -->
    <div class="modal fade" id="codeViewSimulationModal" tabindex="-1" aria-labelledby="codeViewSimulationModalTitle" aria-hidden="true">
        <div class="modal-dialog modal-xl modal-dialog-centered">
            <div class="modal-content" style="height: 80vh; max-height: 80vh;">
                <div class="modal-header">
                    <h5 class="modal-title" id="codeViewSimulationModalTitle">Generated Code</h5>
                    <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>
                </div>
                <div class="modal-body d-flex flex-column">
                    <div id="codeViewSimulationContent" class="code-viewer flex-grow-1"></div>
                </div>
                <div class="modal-footer">
                    <button type="button" class="btn btn-success" id="saveCodeSimulationBtn" style="display: none;">
                        <i class="fas fa-save"></i> Save
                    </button>
                    <button type="button" class="btn btn-primary" id="copyCodeBtn">Copy Code</button>
                    <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Close</button>
                </div>
            </div>
        </div>
    </div>

    <!-- Modal para simulación en progreso -->
    <div class="modal fade" id="runningSimulationModal" tabindex="-1" data-bs-backdrop="static">
        <div class="modal-dialog modal-dialog-centered">
            <div class="modal-content">
                <div class="modal-header">
                    <h5 class="modal-title">Running Simulation</h5>
                </div>
                <div class="modal-body text-center">
                    <div class="spinner-border text-primary" role="status">
                        <span class="visually-hidden">Loading...</span>
                    </div>
                    <p class="mt-3">Please wait while the simulation is running...</p>
                </div>
            </div>
        </div>
    </div>

    <!-- Modal para resultado de simulación -->
    <div class="modal fade" id="runResultModal" tabindex="-1">
        <div class="modal-dialog modal-lg modal-dialog-centered modal-dialog-scrollable">
            <div class="modal-content">
                <div class="modal-header">
                    <h5 class="modal-title" id="runResultModalTitle">Simulation Result</h5>
                    <button type="button" class="btn-close" data-bs-dismiss="modal"></button>
                </div>
                <div class="modal-body">
                    <pre class="bg-light p-3" style="white-space: pre-wrap; word-wrap: break-word; max-height: 400px; overflow-y: auto;" id="runResultContent"></pre>
                </div>
                <div class="modal-footer">
                    <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Close</button>
                </div>
            </div>
        </div>
    </div>

    <!-- Modal para confirmación de sobrescritura en RunSimulation -->
    <div class="modal fade" id="confirmOverwriteRunSimulationModal" tabindex="-1">
        <div class="modal-dialog modal-dialog-centered">
            <div class="modal-content">
                <div class="modal-header">
                    <h5 class="modal-title">Confirm Overwrite</h5>
                    <button type="button" class="btn-close" data-bs-dismiss="modal"></button>
                </div>
                <div class="modal-body">
                    <p id="overwrite-run-simulation-message">Do you want to overwrite the existing file?</p>
                </div>
                <div class="modal-footer">
                    <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Cancel</button>
                    <button type="button" class="btn btn-danger" id="confirmOverwriteRunSimulation">Yes, Overwrite</button>
                </div>
            </div>
        </div>
    </div>

    <!-- Modal genérico para mensajes de RunSimulation -->
    <div class="modal fade" id="runSimulationMessageModal" tabindex="-1">
        <div class="modal-dialog modal-dialog-centered">
            <div class="modal-content">
                <div class="modal-header">
                    <h5 class="modal-title" id="runSimulationMessageTitle">Message</h5>
                    <button type="button" class="btn-close" data-bs-dismiss="modal"></button>
                </div>
                <div class="modal-body">
                    <p id="runSimulationMessageContent">Message content</p>
                </div>
                <div class="modal-footer">
                    <button type="button" class="btn btn-primary" data-bs-dismiss="modal">OK</button>
                </div>
            </div>
        </div>
    </div>

    <!-- Modal para ayuda -->
    <div class="modal fade" id="helpModal" tabindex="-1" aria-labelledby="helpModalLabel" aria-hidden="true">
        <div class="modal-dialog modal-xl">
            <div class="modal-content">
                <div class="modal-header">
                    <h5 class="modal-title" id="helpModalLabel">Help</h5>
                    <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>
                </div>
                <div class="modal-body" id="helpModalBody">
                    <!-- El contenido de ayuda se carga aquí dinámicamente -->
                </div>
                <div class="modal-footer">
                    <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Close</button>
                </div>
            </div>
        </div>
    </div>

    <!-- Bootstrap 5 Scripts -->
    <script src="<?php echo ASSETS_JS_ROUTE; ?>bootstrap/bootstrap.bundle.min.js"></script>
    
    <!-- mxGraph Scripts  -->
    <script type="text/javascript">
		var mxBasePath = '<?php echo ASSETS_JS_ROUTE; ?>mxgraph';
	</script>
    <script type="text/javascript" src="<?php echo ASSETS_JS_ROUTE; ?>mxgraph/mxClient.min.js"></script>

    <!-- Application Scripts -->
    <script type="module" src="<?php echo ASSETS_JS_ROUTE; ?>Application.js"></script>
    <script type="module">
        import { Library } from '<?php echo './'.ASSETS_JS_ROUTE; ?>Library.js';
        // Initialize Library functionality and make it globally accessible
        window.library = new Library();
    </script>