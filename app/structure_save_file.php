<?php
header('Content-Type: application/json');

try {
    $filename = $_POST['filename'] ?? '';
    $content = $_POST['content'] ?? '';
    $subfolder = $_POST['subfolder'] ?? ''; // Optional project subfolder

    if (empty($filename) || empty($content)) {
        echo json_encode(['success' => false, 'error' => 'Filename and content are required']);
        exit;
    }

    // Ensure the code directory exists
    $baseDir = dirname(__DIR__) . DIRECTORY_SEPARATOR . rtrim(CODE_ROUTE, '/\\');
    
    // If there is subfolder, add it to the path
    if (!empty($subfolder)) {
        // Sanitize subfolder to prevent directory traversal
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

    // Verify that the directory has write permissions
    if (!is_writable($dir)) {
        echo json_encode(['success' => false, 'error' => 'Directory is not writable: ' . $dir]);
        exit;
    }

    // Normalize slashes in the filename for the current operating system
    $filename = str_replace(['/', '\\'], DIRECTORY_SEPARATOR, $filename);
    $filepath = $dir . DIRECTORY_SEPARATOR . $filename;

    // If the filename contains subdirectories, create them if they don't exist
    $fileDir = dirname($filepath);
    if (!is_dir($fileDir)) {
        if (!mkdir($fileDir, 0777, true)) {
            echo json_encode(['success' => false, 'error' => 'Failed to create subdirectory for file']);
            exit;
        }
    }

    // If the file exists, verify that it is writable
    if (file_exists($filepath) && !is_writable($filepath)) {
        echo json_encode(['success' => false, 'error' => 'File exists but is not writable: ' . $filepath]);
        exit;
    }

    $success = file_put_contents($filepath, $content) !== false;

    if ($success) {
        // Set write permissions explicitly to avoid future issues
        @chmod($filepath, 0666); // rw-rw-rw- (read/write for all)
        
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