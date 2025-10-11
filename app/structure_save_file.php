<?php
//header('Content-Type: application/json');

$filename = $_POST['filename'] ?? '';
$content = $_POST['content'] ?? '';

if (empty($filename) || empty($content)) {
    echo json_encode(['success' => false]);
    exit;
}

// Asegurar que el directorio code existe
$dir = dirname(__DIR__) . DIRECTORY_SEPARATOR . CODE_ROUTE;

if ( !is_dir($dir) ) {
    mkdir($dir);
}

$filepath = $dir . DIRECTORY_SEPARATOR . $filename;

$success = file_put_contents($filepath, $content) !== false;

echo json_encode([
    'success' => $success
]);