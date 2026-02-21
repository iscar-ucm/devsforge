<?php
header('Content-Type: application/json');

try {
    $filename = $_POST['filename'] ?? '';
    $content = $_POST['content'] ?? '';
    $subfolder = $_POST['subfolder'] ?? ''; // Subcarpeta opcional del proyecto

    if (empty($filename) || empty($content)) {
        echo json_encode(['success' => false, 'error' => 'Filename and content are required']);
        exit;
    }

    // Asegurar que el directorio code existe
    $baseDir = dirname(__DIR__) . DIRECTORY_SEPARATOR . rtrim(CODE_ROUTE, '/\\');
    
    // Si hay subfolder, agregarlo al path
    if (!empty($subfolder)) {
        // Sanitizar subfolder para evitar directory traversal
        $subfolder = str_replace(['..', '\\', '/'], '', $subfolder);
        $dir = $baseDir . DIRECTORY_SEPARATOR . $subfolder;
    } else {
        $dir = $baseDir;
    }

    if (!is_dir($dir)) {
        if (!mkdir($dir, 0777, true)) {
            echo json_encode(['success' => false, 'error' => 'Failed to create directory']);
            exit;
        }
    }

    // Verificar que el directorio tenga permisos de escritura
    if (!is_writable($dir)) {
        echo json_encode(['success' => false, 'error' => 'Directory is not writable: ' . $dir]);
        exit;
    }

    // Normalizar barras en el nombre del archivo para el sistema operativo actual
    $filename = str_replace(['/', '\\'], DIRECTORY_SEPARATOR, $filename);
    $filepath = $dir . DIRECTORY_SEPARATOR . $filename;

    // Si el filename contiene subdirectorios, crearlos si no existen
    $fileDir = dirname($filepath);
    if (!is_dir($fileDir)) {
        if (!mkdir($fileDir, 0777, true)) {
            echo json_encode(['success' => false, 'error' => 'Failed to create subdirectory for file']);
            exit;
        }
    }

    // Si el archivo existe, verificar que sea escribible
    if (file_exists($filepath) && !is_writable($filepath)) {
        echo json_encode(['success' => false, 'error' => 'File exists but is not writable: ' . $filepath]);
        exit;
    }

    $success = file_put_contents($filepath, $content) !== false;

    if ($success) {
        // Establecer permisos de escritura explícitamente para evitar problemas futuros
        @chmod($filepath, 0666); // rw-rw-rw- (lectura/escritura para todos)
        
        echo json_encode([
            'success' => true,
            'message' => 'File saved successfully',
            'path' => $filepath
        ]);
    } else {
        echo json_encode(['success' => false, 'error' => 'Failed to write file']);
    }

} catch (Exception $e) {
    error_log("structure_save_file.php error: " . $e->getMessage());
    echo json_encode(['success' => false, 'error' => 'Server error: ' . $e->getMessage()]);
}