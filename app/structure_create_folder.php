<?php
header('Content-Type: application/json');
require_once __DIR__ . '/../config.php';

try {
    $subfolder = $_POST['subfolder'] ?? '';
    
    // Log para debugging
    error_log("create_folder.php - Subfolder: $subfolder");
    
    if (empty($subfolder)) {
        echo json_encode(['success' => false, 'error' => 'Subfolder is required']);
        exit;
    }
    
    // Sanitizar subfolder para evitar directory traversal
    $subfolder = str_replace(['..', '\\', '/'], '', $subfolder);
    
    if (empty($subfolder)) {
        echo json_encode(['success' => false, 'error' => 'Invalid subfolder name']);
        exit;
    }
    
    // Construir la ruta del directorio
    $baseDir = dirname(__DIR__) . DIRECTORY_SEPARATOR . rtrim(CODE_ROUTE, '/\\');
    $targetDir = $baseDir . DIRECTORY_SEPARATOR . $subfolder;
    
    // Verificar si ya existe
    if (is_dir($targetDir)) {
        echo json_encode([
            'success' => true, 
            'message' => 'Folder already exists',
            'path' => CODE_ROUTE . $subfolder,
            'exists' => true
        ]);
        exit;
    }
    
    // Crear el directorio base si no existe
    if (!is_dir($baseDir)) {
        if (!mkdir($baseDir, 0777, true)) {
            throw new Exception('Failed to create base directory');
        }
    }
    
    // Crear el subdirectorio
    if (!mkdir($targetDir, 0777, true)) {
        throw new Exception('Failed to create folder');
    }
    
    echo json_encode([
        'success' => true, 
        'message' => 'Folder created successfully',
        'path' => CODE_ROUTE . $subfolder,
        'exists' => false
    ]);
    
} catch (Exception $e) {
    error_log("Error in create_folder.php: " . $e->getMessage());
    echo json_encode(['success' => false, 'error' => $e->getMessage()]);
}
