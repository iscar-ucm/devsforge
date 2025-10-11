<?php
//header('Content-Type: application/json');

try {
    $filename = $_POST['filename'] ?? '';
    
    // Log para debugging
    error_log("read_file.php - Filename: $filename");
    
    if (empty($filename)) {
        echo json_encode(['success' => false, 'content' => null, 'error' => 'Filename is required']);
        exit;
    }

    // Validar extensiones de archivo permitidas
    $allowedExtensions = ['xml', 'java', 'py'];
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

    $filepath = dirname(__DIR__) . DIRECTORY_SEPARATOR . CODE_ROUTE . $filename;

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