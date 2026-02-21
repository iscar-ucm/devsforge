<?php
header('Content-Type: application/json');
require_once __DIR__ . '/../config.php';

try {
    $subfolder = $_POST['subfolder'] ?? '';
    
    // Log for debugging
    error_log("create_folder.php - Subfolder: $subfolder");
    
    if (empty($subfolder)) {
        echo json_encode(['success' => false, 'error' => 'Subfolder is required']);
        exit;
    }
    
    // Sanitize subfolder to prevent directory traversal
    $subfolder = str_replace(['..', '\\', '/'], '', $subfolder);
    
    if (empty($subfolder)) {
        echo json_encode(['success' => false, 'error' => 'Invalid subfolder name']);
        exit;
    }
    
    // Build the directory path
    $baseDir = dirname(__DIR__) . DIRECTORY_SEPARATOR . rtrim(CODE_ROUTE, '/\\');
    $targetDir = $baseDir . DIRECTORY_SEPARATOR . $subfolder;
    
    // Check if it already exists
    if (is_dir($targetDir)) {
        echo json_encode([
            'success' => true, 
            'message' => 'Folder already exists',
            'path' => CODE_ROUTE . $subfolder,
            'exists' => true
        ]);
        exit;
    }
    
    // Create the base directory if it doesn't exist
    if (!is_dir($baseDir)) {
        if (!mkdir($baseDir, 0777, true)) {
            throw new Exception('Failed to create base directory');
        }
    }
    
    // Create the subdirectory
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
