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

if (empty($fileName) || empty($language)) {
    echo json_encode(['error' => 'Missing required parameters']);
    exit;
}

$codeDir = dirname(__DIR__) . DIRECTORY_SEPARATOR . rtrim(CODE_ROUTE, '/');

if (!is_dir($codeDir)) {
    echo json_encode(['error' => 'Code directory not found: ' . $codeDir]);
    exit;
}

$filePath = $codeDir . DIRECTORY_SEPARATOR . $fileName;

if (!file_exists($filePath)) {
    echo json_encode(['error' => 'File not found: ' . $fileName]);
    exit;
}

// Change to code directory
$oldDir = getcwd();
chdir($codeDir);

try {
    // Detectar sistema operativo
    $isWindows = strtoupper(substr(PHP_OS, 0, 3)) === 'WIN';
    
    if ($language === 'java') {
        // Java execution
        $className = pathinfo($fileName, PATHINFO_FILENAME);
        $jar = 'xdevs-24.04.jar';
        
        // Compile command (compatible con Windows y Linux)
        if ($isWindows) {
            $compileCmd = "del *.class 2>nul & javac -encoding UTF-8 -cp \".;{$jar}\" -Xlint:none {$fileName}";
        } else {
            $compileCmd = "rm -f *.class && javac -encoding UTF-8 -cp \".:${jar}\" -Xlint:none {$fileName}";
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
                $runCmd = "java -cp \".;{$jar}\" {$className}";
            } else {
                $runCmd = "java -cp \".:${jar}\" {$className}";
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