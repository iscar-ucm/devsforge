<?php
header('Content-Type: application/json');

try {
    $filename = $_POST['filename'] ?? '';
    $subfolder = $_POST['subfolder'] ?? ''; // Optional project subfolder
    
    // Log for debugging
    error_log("read_file.php - Filename: $filename, Subfolder: $subfolder");
    
    if (empty($filename)) {
        echo json_encode(['success' => false, 'content' => null, 'error' => 'Filename is required']);
        exit;
    }

    // Validate allowed file extensions
    $allowedExtensions = ['xml', 'java', 'py', 'rs', 'toml'];
    $extension = strtolower(pathinfo($filename, PATHINFO_EXTENSION));
    
    if (!in_array($extension, $allowedExtensions)) {
        echo json_encode([
            'success' => false, 
            'content' => null,
            'error' => 'Invalid file extension. Allowed extensions: ' . implode(', ', $allowedExtensions)
        ]);
        exit;
    }

    // Validate allowed characters in the file base name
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
    
    // If there is subfolder, add it to the path
    if (!empty($subfolder)) {
        // Sanitize subfolder to prevent directory traversal
        $subfolder = str_replace(['..', '\\', '/'], '', $subfolder);
        $dir = $baseDir . DIRECTORY_SEPARATOR . $subfolder;
    } else {
        $dir = $baseDir;
    }

    // Normalize slashes in the filename for the current operating system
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