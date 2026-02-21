<?php
header('Content-Type: application/json');

try {
    $filename = $_POST['filename'] ?? '';
    $subfolder = $_POST['subfolder'] ?? ''; // Subcarpeta opcional del proyecto
    
    // Log para debugging
    error_log("check_file.php - Filename: $filename, Subfolder: $subfolder");
    
    if (empty($filename)) {
        echo json_encode(['exists' => false, 'error' => 'Filename is required']);
        exit;
    }

    // Validar extensiones de archivo permitidas
    $allowedExtensions = ['xml', 'java', 'py', 'rs'];
    $extension = strtolower(pathinfo($filename, PATHINFO_EXTENSION));
    
    if (!in_array($extension, $allowedExtensions)) {
        echo json_encode([
            'exists' => false, 
            'error' => 'Invalid file extension. Allowed extensions: ' . implode(', ', $allowedExtensions)
        ]);
        exit;
    }

    // Validar caracteres permitidos en el nombre base del archivo
    $basename = pathinfo($filename, PATHINFO_FILENAME);
    if (!preg_match('/^[a-zA-Z0-9_-]+$/', $basename)) {
        echo json_encode([
            'exists' => false, 
            'error' => 'Invalid filename format. Use only letters, numbers, underscore and dash'
        ]);
        exit;
    }

    $baseDir = dirname(__DIR__) . DIRECTORY_SEPARATOR . CODE_ROUTE;
    
    // Si hay subfolder, agregarlo al path
    if (!empty($subfolder)) {
        // Sanitizar subfolder para evitar directory traversal
        $subfolder = str_replace(['..', '\\', '/'], '', $subfolder);
        $dir = $baseDir . DIRECTORY_SEPARATOR . $subfolder;
    } else {
        $dir = $baseDir;
    }
    
    // Asegurar que el directorio code existe
    if (!is_dir($dir)) {
        if (!mkdir($dir, 0755, true)) {
            echo json_encode(['exists' => false, 'error' => 'Failed to create directory']);
            exit;
        }
    }

    // Normalizar barras en el nombre del archivo para el sistema operativo actual
    $filename = str_replace(['/', '\\'], DIRECTORY_SEPARATOR, $filename);
    $filepath = $dir . DIRECTORY_SEPARATOR . $filename;
    
    echo json_encode([
        'exists' => file_exists($filepath),
        'filename' => $filename,
        'path' => $filepath
    ]);

} catch (Exception $e) {
    error_log("check_file.php error: " . $e->getMessage());
    echo json_encode(['exists' => false, 'error' => 'Server error: ' . $e->getMessage()]);
}