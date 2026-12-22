<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>DEVSFORGE Modeling & Simulation</title>

    <!-- Favicon -->
    <link rel="icon" href="<?php echo ASSETS_IMG_ROUTE; ?>favicon.ico" type="image/x-icon">
    
    <!-- Bootstrap 5 CSS -->
    <link href="<?php echo ASSETS_CSS_ROUTE; ?>bootstrap/bootstrap.min.css" rel="stylesheet">
    
    <!-- Font Awesome Icons -->
    <link rel="stylesheet" href="<?php echo ASSETS_CSS_ROUTE; ?>fontawesome/css/all.min.css">

    <!-- CodeMirror for syntax highlighting -->
    <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/codemirror/5.65.2/codemirror.min.css">
    <script src="https://cdnjs.cloudflare.com/ajax/libs/codemirror/5.65.2/codemirror.min.js"></script>
    <script src="https://cdnjs.cloudflare.com/ajax/libs/codemirror/5.65.2/addon/mode/simple.min.js"></script>
    <script src="https://cdnjs.cloudflare.com/ajax/libs/codemirror/5.65.2/mode/clike/clike.min.js"></script>
    <script src="https://cdnjs.cloudflare.com/ajax/libs/codemirror/5.65.2/mode/python/python.min.js"></script>
    <script src="https://cdnjs.cloudflare.com/ajax/libs/codemirror/5.65.2/mode/rust/rust.min.js"></script>    

    <!-- Custom CSS -->
    <link rel="stylesheet" href="<?php echo ASSETS_CSS_ROUTE; ?>style.css">
</head>
<body>
    <div class="d-flex flex-column vh-100">

        <!-- Navigation Bar -->
        <nav class="navbar navbar-expand-lg navbar-light menu-bar">
        <div class="container-fluid">
            <!-- Logo and Name - With toggle functionality -->
            <a class="navbar-brand" href="#" id="navbar-toggle" title="Click to toggle fullscreen mode">
                <img src="<?php echo ASSETS_IMG_ROUTE; ?>logo.png" alt="Logo" class="logo">
                <span class="logo-text">DEVSFORGE</span>
                <i class="fas fa-expand-arrows-alt" id="fullscreen-icon" style="margin-left: 8px; font-size: 12px; opacity: 0.7;"></i>
            </a>
            <button class="navbar-toggler" type="button" data-bs-toggle="collapse" data-bs-target="#navbarNav" aria-controls="navbarNav" aria-expanded="false" aria-label="Toggle navigation">
                <span class="navbar-toggler-icon"></span>
            </button>
            <div class="collapse navbar-collapse justify-content-center" id="navbarNav">
                <div class="menu-container mx-auto">
                    <!-- Build Menu -->
                    <div class="dropdown">
                        <button class="btn btn-light dropdown-toggle" type="button" id="buildDropdown" data-bs-toggle="dropdown" aria-expanded="false">
                            <i class="fas fa-wrench"></i> Modeling
                        </button>
                        <ul class="dropdown-menu" aria-labelledby="buildDropdown">
                            <li><a class="dropdown-item" href="#" id="new-model"><i class="fas fa-file"></i> New</a></li>
                            <li><a class="dropdown-item" href="#" id="open-model"><i class="fas fa-folder-open"></i> Open</a></li>
                            <li><a class="dropdown-item" href="#" id="save-model"><i class="fas fa-save"></i> Save</a></li>
                            <li><a class="dropdown-item" href="#" id="save-as-model"><i class="fas fa-save"></i> Save As</a></li>
                        </ul>
                    </div>
                    <!-- Run Menu -->
                    <div class="dropdown">
                        <button class="btn btn-light dropdown-toggle" type="button" id="runDropdown" data-bs-toggle="dropdown" aria-expanded="false">
                            <i class="fas fa-gears"></i> Simulation
                        </button>
                        <ul class="dropdown-menu" aria-labelledby="runDropdown">
                            <li><a class="dropdown-item" href="#" id="run-menu-item"><i class="fas fa-play"></i> Run </a></li>
                        </ul>
                    </div>
                    <!-- Help Menu -->
                    <div class="dropdown">
                        <button class="btn btn-light dropdown-toggle" type="button" id="helpDropdown" data-bs-toggle="dropdown" aria-expanded="false">
                            <i class="fas fa-question-circle"></i> Help
                        </button>
                        <ul class="dropdown-menu" aria-labelledby="helpDropdown">
                            <li><a class="dropdown-item" href="#" id="helpModelingItem"><i class="fas fa-diagram-successor"></i> About Modeling</a></li>
                            <li><hr class="dropdown-divider"></li>
                            <li><a class="dropdown-item" href="#" id="helpSimulationItem"><i class="fas fa-code-fork"></i> About Simulation</a></li>
                        </ul>
                    </div>
                    <!-- AI Assistant Menu -->
                    <div class="dropdown">
                        <button class="btn btn-light" type="button" id="aiAssistantBtn" title="Open AI Project Assistant">
                            <i class="fas fa-robot"></i> AI Assistant
                        </button>
                    </div>
                </div>
            </div>
        </div>
        </nav>

        <!-- Content Section -->
        <?php
        if (isset($_appFilePath)) {
            require $_appFilePath;
        }elseif (isset($_appFunction)) {
            $_appFunction();
        }else{
            echo "Fatal error routing or layout.";
        }
        ?>

        <!-- Footer -->
        <footer>
            Modeling and Simulation &copy; DEVSFORGE 2025
        </footer>
    </div>
    
    <!-- Menu Navigation Script -->
    <script src="<?php echo ASSETS_JS_ROUTE; ?>Menu.js"></script>
</body>
</html>