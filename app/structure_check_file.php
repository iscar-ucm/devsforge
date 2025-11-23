<?php
//header('Content-Type: application/json');

try {
    $filename = $_POST['filename'] ?? '';
    
    // Log para debugging
    error_log("check_file.php - Filename: $filename");
    
    if (empty($filename)) {
        echo json_encode(['exists' => false, 'error' => 'Filename is required']);
        exit;
    }

    // Validar extensiones de archivo permitidas
    $allowedExtensions = ['xml', 'java', 'py'];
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

    $dir = dirname(__DIR__) . DIRECTORY_SEPARATOR . CODE_ROUTE;
    
    // Asegurar que el directorio code existe
    if (!is_dir($dir)) {
        if (!mkdir($dir, 0755, true)) {
            echo json_encode(['exists' => false, 'error' => 'Failed to create directory']);
            exit;
        }
    }

    $filepath = $dir . $filename;
    
    echo json_encode([
        'exists' => file_exists($filepath),
        'filename' => $filename,
        'path' => $filepath
    ]);

} catch (Exception $e) {
    error_log("check_file.php error: " . $e->getMessage());
    echo json_encode(['exists' => false, 'error' => 'Server error: ' . $e->getMessage()]);
}