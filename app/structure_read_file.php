<?php
header('Content-Type: application/json');

try {
    $filename = $_POST['filename'] ?? '';
    $subfolder = $_POST['subfolder'] ?? ''; // Subcarpeta opcional del proyecto
    
    // Log para debugging
    error_log("read_file.php - Filename: $filename, Subfolder: $subfolder");
    
    if (empty($filename)) {
        echo json_encode(['success' => false, 'content' => null, 'error' => 'Filename is required']);
        exit;
    }

    // Validar extensiones de archivo permitidas
    $allowedExtensions = ['xml', 'java', 'py', 'rs'];
    $extension = strtolower(pathinfo($filename, PATHINFO_EXTENSION));
    
    if (!in_array($extension, $allowedExtensions)) {
        echo json_encode([
            'success' => false, 
            'content' => null,
            'error' => 'Invalid file extension. Allowed extensions: ' . implode(', ', $allowedExtensions)
        ]);
        exit;
    }

    // Validar caracteres permitidos en el nombre base del archivo
    $basename = pathinfo($filename, PATHINFO_FILENAME);
    if (!preg_match('/^[a-zA-Z0-9_-]+$/', $basename)) {
        echo json_encode([
            'success' => false, 
            'content' => null,
            'error' => 'Invalid filename format. Use only letters, numbers, underscore and dash'
        ]);
        exit;
    }

    $baseDir = dirname(__DIR__) . DIRECTORY_SEPARATOR . rtrim(CODE_ROUTE, '/\\');
    
    // Si hay subfolder, agregarlo al path
    if (!empty($subfolder)) {
        // Sanitizar subfolder para evitar directory traversal
        $subfolder = str_replace(['..', '\\', '/'], '', $subfolder);
        $dir = $baseDir . DIRECTORY_SEPARATOR . $subfolder;
    } else {
        $dir = $baseDir;
    }

    // Normalizar barras en el nombre del archivo para el sistema operativo actual
    $filename = str_replace(['/', '\\'], DIRECTORY_SEPARATOR, $filename);
    $filepath = $dir . DIRECTORY_SEPARATOR . $filename;

    if (file_exists($filepath)) {
        $content = file_get_contents($filepath);
        if ($content === false) {
            echo json_encode([
                'success' => false,
                'content' => null,
                'error' => 'Failed to read file'
            ]);
        } else {
            echo json_encode([
                'success' => true,
                'content' => $content,
                'filename' => $filename,
                'size' => strlen($content)
            ]);
        }
    } else {
        echo json_encode([
            'success' => false,
            'content' => null,
            'error' => 'File not found'
        ]);
    }

} catch (Exception $e) {
    error_log("read_file.php error: " . $e->getMessage());
    echo json_encode([
        'success' => false, 
        'content' => null, 
        'error' => 'Server error: ' . $e->getMessage()
    ]);
}