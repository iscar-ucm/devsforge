<?php
// header('Content-Type: application/json');

set_time_limit(60);

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode(['error' => 'Method not allowed']);
    exit;
}

$fileName = $_POST['fileName'] ?? '';
$language = strtolower($_POST['language'] ?? '');
$subfolder = $_POST['subfolder'] ?? ''; // Subcarpeta opcional del proyecto

if (empty($fileName) || empty($language)) {
    echo json_encode(['error' => 'Missing required parameters']);
    exit;
}

$baseDir = dirname(__DIR__) . DIRECTORY_SEPARATOR . rtrim(CODE_ROUTE, '/');

// Si hay subfolder, agregarlo al path
if (!empty($subfolder)) {
    // Sanitizar subfolder para evitar directory traversal
    $subfolder = str_replace(['..', '\\', '/'], '', $subfolder);
    $codeDir = $baseDir . DIRECTORY_SEPARATOR . $subfolder;
} else {
    $codeDir = $baseDir;
}

if (!is_dir($codeDir)) {
    echo json_encode(['error' => 'Code directory not found: ' . $codeDir]);
    exit;
}

// Normalizar barras en el nombre del archivo para el sistema operativo actual
$fileName = str_replace(['/', '\\'], DIRECTORY_SEPARATOR, $fileName);
$filePath = $codeDir . DIRECTORY_SEPARATOR . $fileName;

if (!file_exists($filePath)) {
    echo json_encode(['error' => 'File not found: ' . $fileName]);
    exit;
}

// Construir ruta absoluta al JAR antes de cambiar de directorio
$binDir = dirname(__DIR__) . DIRECTORY_SEPARATOR . rtrim(BIN, '/\\');
$jarPath = $binDir . DIRECTORY_SEPARATOR . 'xdevs.jar';

// Change to code directory
$oldDir = getcwd();
chdir($codeDir);

try {
    // Detectar sistema operativo
    $isWindows = strtoupper(substr(PHP_OS, 0, 3)) === 'WIN';
    
    if ($language === 'java') {
        // Java execution
        $className = pathinfo($fileName, PATHINFO_FILENAME);
        
        // Compile command (compatible con Windows y Linux)
        if ($isWindows) {
            $compileCmd = "del *.class 2>nul & javac -encoding UTF-8 -cp \".;{$jarPath}\" -Xlint:none {$fileName}";
        } else {
            $compileCmd = "rm -f *.class && javac -encoding UTF-8 -cp \".:${jarPath}\" -Xlint:none {$fileName}";
        }
        
        // Execute compilation
        exec($compileCmd . " 2>&1", $compileOutput, $compileStatus);
        
        $result = [
            'compile' => [
                'status' => $compileStatus,
                'output' => $compileOutput
            ]
        ];
        
        // If compilation successful, run the program
        if ($compileStatus === 0) {
            if ($isWindows) {
                $runCmd = "java -cp \".;{$jarPath}\" {$className}";
            } else {
                $runCmd = "java -cp \".:${jarPath}\" {$className}";
            }
            exec($runCmd . " 2>&1", $runOutput, $runStatus);
            
            $result['run'] = [
                'status' => $runStatus,
                'output' => $runOutput
            ];
            
            // Set success based on both compile and run status
            $result['success'] = ($compileStatus === 0 && $runStatus === 0);
            
            // Create consolidated output for display
            if ($result['success']) {
                $result['output'] = implode("\n", $runOutput);
            } else {
                $result['error'] = 'Execution failed';
                if ($compileStatus !== 0) {
                    $result['error'] = 'Compilation failed';
                    $result['output'] = implode("\n", $compileOutput);
                } else {
                    $result['output'] = implode("\n", $runOutput);
                }
            }
            
        } else {
            // Compilation failed
            $result['success'] = false;
            $result['error'] = 'Compilation failed';
            $result['output'] = implode("\n", $compileOutput);
        }
        
        echo json_encode($result);
        
    } elseif ($language === 'python') {
        // Python execution (compatible con Windows y Linux)
        $pythonExe = $isWindows ? 'python' : 'python3';
        $pythonCmd = "{$pythonExe} {$fileName}";
        
        // Execute Python script
        exec($pythonCmd . " 2>&1", $output, $status);
        
        $result = [
            'status' => $status,
            'output' => $output,
            'success' => $status === 0
        ];
        
        if ($status !== 0) {
            $result['error'] = 'Python execution failed';
        }
        
        echo json_encode($result);
        
    } elseif ($language === 'rust') {
        // Rust execution using cargo
        
        // Note: cargo run combines build and execution
        $cargoCmd = "cargo run";
        
        // Execute cargo run
        exec($cargoCmd . " 2>&1", $output, $status);
        
        $result = [
            'status' => $status,
            'output' => $output,
            'success' => $status === 0
        ];
        
        if ($status !== 0) {
            $result['error'] = 'Rust cargo run failed';
        } else {
            // Filter out cargo build messages, keep only program output
            $filtered = [];
            $inProgramOutput = false;
            foreach ($output as $line) {
                // Skip cargo compile messages
                if (preg_match('/^\s*(Compiling|Finished|Running)/i', $line)) {
                    $inProgramOutput = true;
                    continue;
                }
                if ($inProgramOutput || !preg_match('/^\s*(warning:|error\[)/i', $line)) {
                    $filtered[] = $line;
                }
            }
            $result['output'] = $filtered;
        }
        
        echo json_encode($result);
        
    } else {
        echo json_encode(['error' => 'Unsupported language: ' . $language]);
    }
    
} catch (Exception $e) {
    echo json_encode(['error' => 'Execution error: ' . $e->getMessage()]);
} finally {
    // Restore original directory
    chdir($oldDir);
}
?>