<?php
header('Content-Type: application/json');

try {
    $subfolder = $_POST['subfolder'] ?? '';
    $extension = strtolower($_POST['extension'] ?? 'rs');

    $allowedExtensions = ['rs', 'py', 'java', 'toml', 'xml'];
    if (!in_array($extension, $allowedExtensions)) {
        echo json_encode([
            'success' => false,
            'files' => [],
            'error' => 'Invalid extension. Allowed extensions: ' . implode(', ', $allowedExtensions)
        ]);
        exit;
    }

    $baseDir = dirname(__DIR__) . DIRECTORY_SEPARATOR . rtrim(CODE_ROUTE, '/\\');

    if (!empty($subfolder)) {
        // Sanitize subfolder to prevent directory traversal
        $subfolder = str_replace(['..', '\\', '/'], '', $subfolder);
        $dir = $baseDir . DIRECTORY_SEPARATOR . $subfolder;
    } else {
        $dir = $baseDir;
    }

    if (!is_dir($dir)) {
        echo json_encode(['success' => true, 'files' => []]);
        exit;
    }

    // `target` holds build artifacts and can contain thousands of vendored sources
    $skippedDirs = ['target', 'images', '.git'];
    $maxFiles = 500;
    $files = [];

    $iterator = new RecursiveIteratorIterator(
        new RecursiveCallbackFilterIterator(
            new RecursiveDirectoryIterator($dir, FilesystemIterator::SKIP_DOTS),
            function ($current) use ($skippedDirs) {
                return !$current->isDir() || !in_array($current->getFilename(), $skippedDirs, true);
            }
        )
    );

    foreach ($iterator as $file) {
        if (!$file->isFile()) {
            continue;
        }
        if (strtolower($file->getExtension()) !== $extension) {
            continue;
        }

        $relative = substr($file->getPathname(), strlen($dir) + 1);
        $files[] = str_replace(DIRECTORY_SEPARATOR, '/', $relative);

        if (count($files) >= $maxFiles) {
            break;
        }
    }

    echo json_encode(['success' => true, 'files' => $files]);

} catch (Exception $e) {
    error_log("structure_list_files.php error: " . $e->getMessage());
    echo json_encode(['success' => false, 'files' => [], 'error' => 'Failed to list files']);
}
