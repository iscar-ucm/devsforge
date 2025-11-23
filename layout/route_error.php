<!DOCTYPE html>
<html lang="en">

<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Simulación UI</title>
    <!-- Favicon -->
    <link rel="icon" href="<?php echo ASSETS_IMG_ROUTE; ?>favicon.ico" type="image/x-icon">
    <!-- Bootstrap 5 CSS -->
    <link href="<?php echo ASSETS_CSS_ROUTE; ?>bootstrap/bootstrap.min.css" rel="stylesheet">
    <!-- Font Awesome Icons -->
    <link rel="stylesheet" href="<?php echo ASSETS_CSS_ROUTE; ?>fontawesome/css/all.min.css">
    <!-- Custom CSS -->
    <link rel="stylesheet" href="<?php echo ASSETS_CSS_ROUTE; ?>style.css">
</head>

<body>

    <!-- Navigation Bar -->
    <nav class="navbar navbar-expand-lg navbar-light menu-bar">
        <div class="container-fluid">
            <!-- Logo and Name -->
            <a class="navbar-brand" href="<?php echo SYSTEM_ROUTE; ?>">
                <img src="<?php echo ASSETS_IMG_ROUTE; ?>logo.png" alt="Logo" class="logo">
                <span class="logo-text">DEVSFORGE</span>
            </a>
            <button class="navbar-toggler" type="button" data-bs-toggle="collapse" data-bs-target="#navbarNav"
                aria-controls="navbarNav" aria-expanded="false" aria-label="Toggle navigation">
                <span class="navbar-toggler-icon"></span>
            </button>
        </div>
    </nav>

    <!-- Content Section -->
    <div class="container mt-5">
        <!-- Alerta de error -->
        <div class="alert alert-danger" role="alert">
            <strong>Page not found!</strong> 
            Please return to the <a href="javascript:void(0);" onclick="window.history.back();" class="link-body-emphasis link-offset-2 link-underline-opacity-25 link-underline-opacity-75-hover">previous page</a> or contact the application administrator. 
            <br>
            <button class="btn btn-outline-danger btn-sm mt-2" type="button" data-bs-toggle="collapse"
                data-bs-target="#errorDetails">
                View error details
            </button>
            <!-- Detalles del error colapsables -->
            <div class="collapse mt-2" id="errorDetails">
                <div class="card card-body bg-light text-danger">
                <?php
                    if (isset($_appErrorRoute)) {
                        $_appErrorRoute($_appCurrentRoute);
                    } else {
                        echo $ERROR['0002'];
                    }
                ?>                
                </div>
            </div>
        </div>
    </div>

    <!-- Footer -->
    <footer>
        Modeling and Simulation &copy; DEVSFORGE 2025
    </footer>

    <!-- Bootstrap 5 JS -->
    <script src="<?php echo ASSETS_JS_ROUTE; ?>bootstrap/bootstrap.bundle.min.js"></script>
</body>

</html>