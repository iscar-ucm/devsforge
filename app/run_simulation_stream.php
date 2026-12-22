<?php
// Enable output buffering flush for real-time streaming
// ESP32 first build can take 10+ minutes (ESP-IDF download + compile)
set_time_limit(3600);
ignore_user_abort(false); // Terminate PHP when client disconnects (Stop Monitor button)
// Content-Type is set by Router, but we need the other SSE headers
header('Cache-Control: no-cache');
header('Connection: keep-alive');
header('X-Accel-Buffering: no'); // Disable proxy buffering

// Disable all output buffering
while (ob_get_level()) {
    ob_end_clean();
}

// Function to send SSE message
function sendSSE($event, $data) {
    // Tools like probe-rs colour their output; the browser would show the escape codes as text
    foreach (['line', 'message'] as $key) {
        if (isset($data[$key]) && is_string($data[$key])) {
            $data[$key] = preg_replace('/\x1b\[[0-9;?]*[A-Za-z]/', '', $data[$key]);
        }
    }
    echo "event: {$event}\n";
    echo "data: " . json_encode($data) . "\n\n";
    if (ob_get_level() > 0) {
        ob_flush();
    }
    flush();
}

// Classifies a cargo stderr line as 'status' (build progress), 'output' (program output or an
// error diagnostic) or null for warning blocks, which are dropped whole. Cargo emits a header
// line followed by detail lines, so the current block kind has to be carried across calls.
function classifyCargoStderrLine($line, &$diagnosticKind) {
    if (preg_match('/^\s*(Compiling|Checking|Finished|Running|Downloading|Updating|Adding|Blocking)/i', $line)) {
        $diagnosticKind = null;
        return 'status';
    }
    if (preg_match('/^warning/i', $line)) {
        $diagnosticKind = 'warning';
        return null;
    }
    if (preg_match('/^error/i', $line)) {
        $diagnosticKind = 'error';
    } elseif ($diagnosticKind === 'warning') {
        return null;
    }
    return 'output';
}

// A manifest whose [[bin]] target no longer exists cannot build. Only the name and path
// are rewritten, so dependencies and any other section the project defines are preserved.
function repairStaleCargoManifest($cargoTomlPath, $codeDir, $projectName, $binRelPath) {
    $content = file_get_contents($cargoTomlPath);
    if ($content === false) {
        return false;
    }

    if (!preg_match('/^\s*path\s*=\s*"([^"]+)"/m', $content, $matches)) {
        return false;
    }

    $currentTarget = str_replace(['/', '\\'], DIRECTORY_SEPARATOR, $matches[1]);
    if (file_exists($codeDir . DIRECTORY_SEPARATOR . $currentTarget)) {
        return false;
    }

    $repaired = preg_replace('/^(\s*name\s*=\s*)"[^"]*"/m', '${1}"' . $projectName . '"', $content);
    $repaired = preg_replace('/^(\s*path\s*=\s*)"[^"]*"/m', '${1}"' . $binRelPath . '"', $repaired);

    return file_put_contents($cargoTomlPath, $repaired) !== false;
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    sendSSE('error', ['message' => 'Method not allowed']);
    exit;
}

// Handle kill_probe_rs action (Stop Monitor button)
if (isset($_POST['action']) && $_POST['action'] === 'kill_probe_rs') {
    header('Content-Type: application/json');
    $isWindows = strtoupper(substr(PHP_OS, 0, 3)) === 'WIN';
    if ($isWindows) {
        @exec('taskkill /F /IM probe-rs.exe 2>NUL');
    } else {
        @exec('pkill -f "probe-rs" 2>/dev/null');
    }
    echo json_encode(['success' => true]);
    exit;
}

$fileName = $_POST['fileName'] ?? '';
$language = strtolower($_POST['language'] ?? '');
$subfolder = $_POST['subfolder'] ?? '';
$typeSimulation = $_POST['typeSimulation'] ?? 'Sequential';
// Board of the bare-metal Rust No-Std types => Rust target and probe-rs chip (whitelisted: used in commands)
$noStdBoards = [
    'ESP32-C3' => ['target' => 'riscv32imc-unknown-none-elf', 'chip' => 'esp32c3'],
    'ESP32-C6' => ['target' => 'riscv32imac-unknown-none-elf', 'chip' => 'esp32c6'],
];
$targetBoard = $_POST['targetBoard'] ?? 'ESP32-C3';
if (!isset($noStdBoards[$targetBoard])) {
    $targetBoard = 'ESP32-C3';
}
$noStdTarget = $noStdBoards[$targetBoard]['target'];
$noStdChip = $noStdBoards[$targetBoard]['chip'];
// Compile: build only; Flash: build + flash + reset (no monitor); Simulation: build + flash + RTT monitor
$runMode = $_POST['runMode'] ?? 'Simulation';
if (!in_array($runMode, ['Compile', 'Flash', 'Simulation'], true)) {
    $runMode = 'Simulation';
}
$runModeNoun = ['Compile' => 'compilation', 'Flash' => 'build and flash', 'Simulation' => 'simulation'][$runMode];

if (empty($fileName) || empty($language)) {
    sendSSE('error', ['message' => 'Missing required parameters']);
    exit;
}

$baseDir = dirname(__DIR__) . DIRECTORY_SEPARATOR . rtrim(CODE_ROUTE, '/');

if (!empty($subfolder)) {
    $subfolder = str_replace(['..', '\\', '/'], '', $subfolder);
    $codeDir = $baseDir . DIRECTORY_SEPARATOR . $subfolder;
} else {
    $codeDir = $baseDir;
}

if (!is_dir($codeDir)) {
    sendSSE('error', ['message' => 'Code directory not found: ' . $codeDir]);
    exit;
}

$fileName = str_replace(['/', '\\'], DIRECTORY_SEPARATOR, $fileName);
$filePath = $codeDir . DIRECTORY_SEPARATOR . $fileName;

if (!file_exists($filePath)) {
    sendSSE('error', ['message' => 'File not found: ' . $fileName]);
    exit;
}

$binDir = dirname(__DIR__) . DIRECTORY_SEPARATOR . rtrim(BIN, '/\\');
$jarPath = $binDir . DIRECTORY_SEPARATOR . 'xdevs.jar';

$oldDir = getcwd();
chdir($codeDir);

// Send initial connection message
sendSSE('status', ['message' => "Connected. Starting {$runModeNoun}...", 'phase' => 'init']);

try {
    $isWindows = strtoupper(substr(PHP_OS, 0, 3)) === 'WIN';
    
    if ($language === 'java') {
        $className = pathinfo($fileName, PATHINFO_FILENAME);
        
        sendSSE('status', ['message' => 'Compiling Java code...', 'phase' => 'compile']);
        
        if ($isWindows) {
            $compileCmd = "del *.class 2>nul & javac -encoding UTF-8 -cp \".;{$jarPath}\" -Xlint:none {$fileName} 2>&1";
        } else {
            $compileCmd = "rm -f *.class && javac -encoding UTF-8 -cp \".:${jarPath}\" -Xlint:none {$fileName} 2>&1";
        }
        
        // Execute compilation with streaming output
        $descriptorspec = [
            0 => ["pipe", "r"],
            1 => ["pipe", "w"],
            2 => ["pipe", "w"]
        ];
        
        $process = proc_open($compileCmd, $descriptorspec, $pipes);
        
        if (is_resource($process)) {
            // Close stdin immediately
            fclose($pipes[0]);
            
            stream_set_blocking($pipes[1], false);
            stream_set_blocking($pipes[2], false);
            
            // Capture compilation output for error checking
            $compileStdout = '';
            $compileStderr = '';
            
            while (true) {
                $stdout = fgets($pipes[1]);
                $stderr = fgets($pipes[2]);
                
                if ($stdout !== false && trim($stdout) !== '') {
                    $compileStdout .= $stdout;
                    sendSSE('output', ['line' => rtrim($stdout), 'phase' => 'compile']);
                }
                
                if ($stderr !== false && trim($stderr) !== '') {
                    $compileStderr .= $stderr;
                    sendSSE('output', ['line' => rtrim($stderr), 'phase' => 'compile']);
                }
                
                $status = proc_get_status($process);
                if (!$status['running']) {
                    break;
                }
                
                usleep(50000); // 50ms
            }
            
            // Read remaining output
            stream_set_blocking($pipes[1], true);
            stream_set_blocking($pipes[2], true);
            
            while (!feof($pipes[1])) {
                $stdout = fgets($pipes[1]);
                if ($stdout !== false && trim($stdout) !== '') {
                    $compileStdout .= $stdout;
                    sendSSE('output', ['line' => rtrim($stdout), 'phase' => 'compile']);
                }
            }
            
            while (!feof($pipes[2])) {
                $stderr = fgets($pipes[2]);
                if ($stderr !== false && trim($stderr) !== '') {
                    $compileStderr .= $stderr;
                    sendSSE('output', ['line' => rtrim($stderr), 'phase' => 'compile']);
                }
            }
            
            fclose($pipes[1]);
            fclose($pipes[2]);
            
            $compileStatus = proc_close($process);
            
            // Check if compilation was successful by looking for indicators
            // Success = .class file exists AND no compilation errors
            $classFile = $codeDir . DIRECTORY_SEPARATOR . $className . '.class';
            $classFileExists = file_exists($classFile);
            
            $hasCompileErrors = (stripos($compileStderr, 'error:') !== false) ||
                               (stripos($compileStderr, 'cannot find symbol') !== false) ||
                               (stripos($compileStderr, 'class, interface, or enum expected') !== false);
            
            $compileSuccess = ($compileStatus === 0) || ($classFileExists && !$hasCompileErrors);
            
            if ($compileSuccess) {
                sendSSE('status', ['message' => 'Compilation successful. Running simulation...', 'phase' => 'run']);
                
                // Use temporary files for stdout/stderr - pipes don't work reliably on Windows
                $tempDir = sys_get_temp_dir();
                $stdoutFile = tempnam($tempDir, 'devs_stdout_');
                $stderrFile = tempnam($tempDir, 'devs_stderr_');
                
                sendSSE('status', ['message' => 'Created temp files for output', 'phase' => 'debug']);
                
                if ($isWindows) {
                    $runCmd = "java -Djava.awt.headless=true -Xrs -cp \".;{$jarPath}\" {$className} > \"{$stdoutFile}\" 2> \"{$stderrFile}\"";
                } else {
                    $runCmd = "java -Djava.awt.headless=true -Xrs -cp \".:${jarPath}\" {$className} > \"{$stdoutFile}\" 2> \"{$stderrFile}\"";
                }
                
                // Use simpler descriptors since we're redirecting in the command
                $simpleDescriptorspec = [
                    0 => ["pipe", "r"],  // stdin
                ];
                
                sendSSE('status', ['message' => 'Starting process with file redirection', 'phase' => 'debug']);
                $process = proc_open($runCmd, $simpleDescriptorspec, $pipes);
                
                if (is_resource($process)) {
                    fclose($pipes[0]); // Close stdin
                    
                    sendSSE('status', ['message' => 'Process started, monitoring output files...', 'phase' => 'run']);
                    
                    $stdout_content = '';
                    $stderr_content = '';
                    $stdout_pos = 0;
                    $stderr_pos = 0;
                    $timeout = 60;
                    $startTime = time();
                    
                    sendSSE('status', ['message' => 'Entering read loop...', 'phase' => 'debug']);
                    
                    // Read output from files with timeout
                    $loopCount = 0;
                    while (true) {
                        $loopCount++;
                        
                        if ($loopCount == 1) {
                            sendSSE('status', ['message' => 'Loop iteration 1 started', 'phase' => 'debug']);
                        }
                        
                        // Check if process is still running
                        $status = proc_get_status($process);
                        $isRunning = $status['running'];
                        
                        // Read new content from stdout file
                        if (file_exists($stdoutFile)) {
                            $currentSize = filesize($stdoutFile);
                            if ($currentSize > $stdout_pos) {
                                if ($loopCount == 1) {
                                    $newBytes = $currentSize - $stdout_pos;
                                    sendSSE('status', ['message' => "Stdout file grew by {$newBytes} bytes", 'phase' => 'debug']);
                                }
                                
                                $fp = fopen($stdoutFile, 'r');
                                fseek($fp, $stdout_pos);
                                $newContent = fread($fp, $currentSize - $stdout_pos);
                                fclose($fp);
                                
                                if ($newContent !== false && $newContent !== '') {
                                    $stdout_content .= $newContent;
                                    $stdout_pos = $currentSize;
                                    
                                    // Send lines immediately
                                    $lines = explode("\n", $newContent);
                                    foreach ($lines as $line) {
                                        $trimmed = rtrim($line, "\r\n");
                                        if ($trimmed !== '') {
                                            sendSSE('output', ['line' => $trimmed, 'phase' => 'run']);
                                        }
                                    }
                                    
                                    if ($loopCount == 1) {
                                        sendSSE('status', ['message' => 'Sent ' . count($lines) . ' lines from stdout', 'phase' => 'debug']);
                                    }
                                }
                            }
                        }
                        
                        // Read new content from stderr file
                        if (file_exists($stderrFile)) {
                            $currentSize = filesize($stderrFile);
                            if ($currentSize > $stderr_pos) {
                                if ($loopCount == 1) {
                                    $newBytes = $currentSize - $stderr_pos;
                                    sendSSE('status', ['message' => "Stderr file grew by {$newBytes} bytes", 'phase' => 'debug']);
                                }
                                
                                $fp = fopen($stderrFile, 'r');
                                fseek($fp, $stderr_pos);
                                $newContent = fread($fp, $currentSize - $stderr_pos);
                                fclose($fp);
                                
                                if ($newContent !== false && $newContent !== '') {
                                    $stderr_content .= $newContent;
                                    $stderr_pos = $currentSize;
                                    
                                    // Send lines immediately
                                    $lines = explode("\n", $newContent);
                                    foreach ($lines as $line) {
                                        $trimmed = rtrim($line, "\r\n");
                                        if ($trimmed !== '') {
                                            sendSSE('output', ['line' => $trimmed, 'phase' => 'run']);
                                        }
                                    }
                                }
                            }
                        }
                        
                        // Debug: Log every 10 loops (~1 second)
                        if ($loopCount % 10 == 0) {
                            $elapsed = time() - $startTime;
                            $runStatus = $isRunning ? 'yes' : 'no';
                            sendSSE('status', ['message' => "Loop {$loopCount}: running={$runStatus}, elapsed={$elapsed}s", 'phase' => 'debug']);
                        }
                        
                        // If process finished, we're done
                        if (!$isRunning) {
                            sendSSE('status', ['message' => 'Process finished', 'phase' => 'run']);
                            // Wait a bit for final file writes
                            usleep(500000); // 0.5 seconds
                            
                            // Read any remaining data from files
                            if (file_exists($stdoutFile)) {
                                $currentSize = filesize($stdoutFile);
                                if ($currentSize > $stdout_pos) {
                                    $fp = fopen($stdoutFile, 'r');
                                    fseek($fp, $stdout_pos);
                                    $newContent = fread($fp, $currentSize - $stdout_pos);
                                    fclose($fp);
                                    
                                    if ($newContent !== false && $newContent !== '') {
                                        $stdout_content .= $newContent;
                                        $lines = explode("\n", $newContent);
                                        foreach ($lines as $line) {
                                            $trimmed = rtrim($line, "\r\n");
                                            if ($trimmed !== '') {
                                                sendSSE('output', ['line' => $trimmed, 'phase' => 'run']);
                                            }
                                        }
                                    }
                                }
                            }
                            
                            if (file_exists($stderrFile)) {
                                $currentSize = filesize($stderrFile);
                                if ($currentSize > $stderr_pos) {
                                    $fp = fopen($stderrFile, 'r');
                                    fseek($fp, $stderr_pos);
                                    $newContent = fread($fp, $currentSize - $stderr_pos);
                                    fclose($fp);
                                    
                                    if ($newContent !== false && $newContent !== '') {
                                        $stderr_content .= $newContent;
                                        $lines = explode("\n", $newContent);
                                        foreach ($lines as $line) {
                                            $trimmed = rtrim($line, "\r\n");
                                            if ($trimmed !== '') {
                                                sendSSE('output', ['line' => $trimmed, 'phase' => 'run']);
                                            }
                                        }
                                    }
                                }
                            }
                            
                            sendSSE('status', ['message' => 'All data read', 'phase' => 'run']);
                            break;
                        }
                        
                        // Check timeout
                        $elapsed = time() - $startTime;
                        if ($elapsed > $timeout) {
                            sendSSE('status', ['message' => 'Timeout reached, stopping simulation...', 'phase' => 'run']);
                            proc_terminate($process);
                            sleep(1);
                            break;
                        }
                        
                        // Small sleep to avoid busy-waiting
                        usleep(100000); // 100ms
                    }
                    
                    $runStatus = proc_close($process);
                    
                    // Clean up temporary files
                    if (file_exists($stdoutFile)) {
                        unlink($stdoutFile);
                    }
                    if (file_exists($stderrFile)) {
                        unlink($stderrFile);
                    }
                    
                    // Debug: Send info about captured content
                    $stdoutLen = strlen($stdout_content);
                    $stderrLen = strlen($stderr_content);
                    sendSSE('status', ['message' => "Captured {$stdoutLen} bytes stdout, {$stderrLen} bytes stderr", 'phase' => 'run']);
                    
                    sendSSE('status', ['message' => 'Execution completed', 'phase' => 'run']);
                    
                    // Check if simulation completed successfully by looking for success indicators
                    // Java simulations use logging that outputs to stderr (not errors)
                    // Real errors have specific patterns like "Exception in thread"
                    $hasJavaErrors = (stripos($stderr_content, 'Exception in thread') !== false) ||
                                    (stripos($stderr_content, 'Error:') !== false) ||
                                    (stripos($stderr_content, 'at java.') !== false && stripos($stderr_content, 'Exception') !== false);
                    
                    // Success = exit code 0 OR (no Java exceptions AND has output in stdout or stderr)
                    $hasOutput = !empty($stdout_content) || !empty($stderr_content);
                    $isSuccess = ($runStatus === 0) || (!$hasJavaErrors && $hasOutput);
                    
                    if ($isSuccess) {
                        sendSSE('complete', ['success' => true, 'message' => 'Simulation completed successfully']);
                    } else {
                        sendSSE('complete', ['success' => false, 'message' => 'Execution failed']);
                    }
                } else {
                    sendSSE('error', ['message' => 'Failed to start execution']);
                }
            } else {
                // Provide more diagnostic information for compilation failure
                $debugInfo = "Compile exit code: {$compileStatus}, .class exists: " . ($classFileExists ? 'yes' : 'no');
                if ($hasCompileErrors) {
                    $debugInfo .= ", has errors: yes";
                }
                sendSSE('status', ['message' => $debugInfo, 'phase' => 'compile']);
                sendSSE('complete', ['success' => false, 'message' => 'Compilation failed']);
            }
        } else {
            sendSSE('error', ['message' => 'Failed to start compilation']);
        }
        
    } elseif ($language === 'python') {
        sendSSE('status', ['message' => 'Running Python simulation...', 'phase' => 'run']);
        
        // Create temporary files for output capture (same as Java approach)
        $stdoutFile = tempnam(sys_get_temp_dir(), 'python_stdout_');
        $stderrFile = tempnam(sys_get_temp_dir(), 'python_stderr_');
        
        $pythonExe = $isWindows ? 'python' : 'python3';
        
        if ($isWindows) {
            $pythonCmd = "{$pythonExe} -u {$fileName} > \"{$stdoutFile}\" 2> \"{$stderrFile}\"";
        } else {
            $pythonCmd = "{$pythonExe} -u {$fileName} > \"{$stdoutFile}\" 2> \"{$stderrFile}\"";
        }
        
        // Use simpler descriptors since we're redirecting in the command
        $simpleDescriptorspec = [
            0 => ["pipe", "r"],  // stdin
        ];
        
        $process = proc_open($pythonCmd, $simpleDescriptorspec, $pipes);
        
        if (is_resource($process)) {
            fclose($pipes[0]); // Close stdin
            
            sendSSE('status', ['message' => 'Process started, monitoring output files...', 'phase' => 'run']);
            
            $stdout_content = '';
            $stderr_content = '';
            $stdout_pos = 0;
            $stderr_pos = 0;
            $timeout = 120;
            $startTime = time();
            
            // Read output from files progressively with timeout
            while (true) {
                // Check if process is still running
                $status = proc_get_status($process);
                $isRunning = $status['running'];
                
                // Read new content from stdout file
                if (file_exists($stdoutFile)) {
                    clearstatcache(true, $stdoutFile);
                    $currentSize = filesize($stdoutFile);
                    if ($currentSize > $stdout_pos) {
                        $fp = fopen($stdoutFile, 'r');
                        fseek($fp, $stdout_pos);
                        $newContent = fread($fp, $currentSize - $stdout_pos);
                        fclose($fp);
                        
                        if ($newContent !== false && $newContent !== '') {
                            $stdout_content .= $newContent;
                            $stdout_pos = $currentSize;
                            
                            // Send lines immediately
                            $lines = explode("\n", $newContent);
                            foreach ($lines as $line) {
                                $trimmed = rtrim($line, "\r\n");
                                if ($trimmed !== '') {
                                    sendSSE('output', ['line' => $trimmed, 'phase' => 'run']);
                                }
                            }
                        }
                    }
                }
                
                // Read new content from stderr file
                if (file_exists($stderrFile)) {
                    clearstatcache(true, $stderrFile);
                    $currentSize = filesize($stderrFile);
                    if ($currentSize > $stderr_pos) {
                        $fp = fopen($stderrFile, 'r');
                        fseek($fp, $stderr_pos);
                        $newContent = fread($fp, $currentSize - $stderr_pos);
                        fclose($fp);
                        
                        if ($newContent !== false && $newContent !== '') {
                            $stderr_content .= $newContent;
                            $stderr_pos = $currentSize;
                            
                            // Send lines immediately
                            $lines = explode("\n", $newContent);
                            foreach ($lines as $line) {
                                $trimmed = rtrim($line, "\r\n");
                                if ($trimmed !== '') {
                                    sendSSE('output', ['line' => $trimmed, 'phase' => 'run']);
                                }
                            }
                        }
                    }
                }
                
                // If process finished, read any remaining data and exit
                if (!$isRunning) {
                    sendSSE('status', ['message' => 'Process finished', 'phase' => 'run']);
                    usleep(300000); // Wait 0.3s for final file writes
                    
                    // Final read from stdout
                    if (file_exists($stdoutFile)) {
                        clearstatcache(true, $stdoutFile);
                        $currentSize = filesize($stdoutFile);
                        if ($currentSize > $stdout_pos) {
                            $fp = fopen($stdoutFile, 'r');
                            fseek($fp, $stdout_pos);
                            $newContent = fread($fp, $currentSize - $stdout_pos);
                            fclose($fp);
                            
                            if ($newContent !== false && $newContent !== '') {
                                $stdout_content .= $newContent;
                                $lines = explode("\n", $newContent);
                                foreach ($lines as $line) {
                                    $trimmed = rtrim($line, "\r\n");
                                    if ($trimmed !== '') {
                                        sendSSE('output', ['line' => $trimmed, 'phase' => 'run']);
                                    }
                                }
                            }
                        }
                    }
                    
                    // Final read from stderr
                    if (file_exists($stderrFile)) {
                        clearstatcache(true, $stderrFile);
                        $currentSize = filesize($stderrFile);
                        if ($currentSize > $stderr_pos) {
                            $fp = fopen($stderrFile, 'r');
                            fseek($fp, $stderr_pos);
                            $newContent = fread($fp, $currentSize - $stderr_pos);
                            fclose($fp);
                            
                            if ($newContent !== false && $newContent !== '') {
                                $stderr_content .= $newContent;
                                $lines = explode("\n", $newContent);
                                foreach ($lines as $line) {
                                    $trimmed = rtrim($line, "\r\n");
                                    if ($trimmed !== '') {
                                        sendSSE('output', ['line' => $trimmed, 'phase' => 'run']);
                                    }
                                }
                            }
                        }
                    }
                    
                    break;
                }
                
                // Check timeout
                $elapsed = time() - $startTime;
                if ($elapsed > $timeout) {
                    sendSSE('status', ['message' => 'Timeout reached, stopping simulation...', 'phase' => 'run']);
                    proc_terminate($process);
                    sleep(1);
                    break;
                }
                
                // Small sleep to avoid busy-waiting
                usleep(100000); // 100ms
            }
            
            $exitStatus = proc_close($process);
            
            // Check if simulation completed successfully by looking for success indicators
            // Python simulations that complete successfully often print statistics like "Throughput", "Average TA", etc.
            // Also check for absence of Python errors
            $hasSuccessIndicators = (stripos($stdout_content, 'Throughput') !== false) ||
                                   (stripos($stdout_content, 'Average TA') !== false) ||
                                   (stripos($stdout_content, 'Jobs solved') !== false) ||
                                   (stripos($stdout_content, 'End time') !== false);
            
            $hasPythonErrors = (stripos($stderr_content, 'Traceback') !== false) ||
                              (stripos($stderr_content, 'Error:') !== false) ||
                              (stripos($stderr_content, 'Exception') !== false);
            
            $isSuccess = ($exitStatus === 0) || ($hasSuccessIndicators && !$hasPythonErrors);
            
            // Clean up temporary files
            if (file_exists($stdoutFile)) {
                unlink($stdoutFile);
            }
            if (file_exists($stderrFile)) {
                unlink($stderrFile);
            }
            
            if ($isSuccess) {
                sendSSE('complete', ['success' => true, 'message' => 'Simulation completed successfully']);
            } else {
                sendSSE('complete', ['success' => false, 'message' => 'Python execution failed']);
            }
        } else {
            sendSSE('error', ['message' => 'Failed to start Python execution']);
        }
        
    } elseif ($language === 'rust') {
        
        // Check if this is an ESP32 simulation
        $isEsp32 = ($typeSimulation === 'Real Time ESP32-C3');
        
        if ($isEsp32) {
            // ESP32-C3 Real Time simulation: cross-compile and flash
            sendSSE('status', ['message' => 'Running ESP32-C3 Real Time simulation (build + flash + monitor)...', 'phase' => 'run']);
            
            $projectName = pathinfo($fileName, PATHINFO_FILENAME);
            $projectName = str_replace('src/', '', $projectName);
            
            // Generate ESP32 project support files if they don't exist
            // These files are required for build-std to work with ESP-IDF
            $cargoTomlPath = $codeDir . DIRECTORY_SEPARATOR . 'Cargo.toml';
            $cargoConfigDir = $codeDir . DIRECTORY_SEPARATOR . '.cargo';
            $cargoConfigPath = $cargoConfigDir . DIRECTORY_SEPARATOR . 'config.toml';
            $buildRsPath = $codeDir . DIRECTORY_SEPARATOR . 'build.rs';
            $sdkconfigPath = $codeDir . DIRECTORY_SEPARATOR . 'sdkconfig.defaults';
            $toolchainPath = $codeDir . DIRECTORY_SEPARATOR . 'rust-toolchain.toml';
            
            // Helper: only write file if content differs (preserves mtime for skip-build detection)
            $writeIfChanged = function($path, $content) {
                if (file_exists($path) && file_get_contents($path) === $content) {
                    return false; // no change
                }
                file_put_contents($path, $content);
                return true;
            };
            
            // Base Cargo.toml with ESP-IDF dependencies, only used when the project has none
            $cargoTomlContent = <<<TOML
[package]
name = "{$projectName}"
version = "0.1.0"
edition = "2021"

[[bin]]
name = "{$projectName}"
path = "src/{$projectName}.rs"

[dependencies]
esp-idf-svc = { version = "0.52", features = ["binstart"] }
esp-idf-hal = { version = "0.46", features = ["rmt-legacy"] }
esp-idf-sys = { version = "0.37", features = ["binstart"] }
log = "0.4"
anyhow = "1"
xdevs = "=0.4.0"

[build-dependencies]
embuild = { version = "0.33", features = ["espidf"] }

[profile.release]
opt-level = "s"

[profile.dev]
debug = true
opt-level = "z"
TOML;
            if (!file_exists($cargoTomlPath)) {
                $writeIfChanged($cargoTomlPath, $cargoTomlContent);
            } elseif (repairStaleCargoManifest($cargoTomlPath, $codeDir, $projectName, "src/{$projectName}.rs")) {
                sendSSE('status', ['message' => 'Cargo.toml pointed to a missing binary; name and path updated.', 'phase' => 'build']);
            }
            
            // Generate .cargo/config.toml
            if (!is_dir($cargoConfigDir)) {
                mkdir($cargoConfigDir, 0777, true);
            }
            $cargoConfigContent = <<<TOML
[build]
target = "riscv32imc-esp-espidf"

[target.riscv32imc-esp-espidf]
linker = "ldproxy"
runner = "espflash flash --monitor"

[unstable]
build-std = ["std", "panic_abort"]

[env]
MCU = "esp32c3"
ESP_IDF_VERSION = "v5.3.2"
TOML;
            $writeIfChanged($cargoConfigPath, $cargoConfigContent);
            
            // Generate build.rs
            $buildRsContent = <<<'RS'
fn main() {
    embuild::espidf::sysenv::output();
}
RS;
            $writeIfChanged($buildRsPath, $buildRsContent);
            
            // Generate sdkconfig.defaults
            $sdkconfigContent = <<<SDK
CONFIG_BLINK_LED_STRIP=y
CONFIG_BLINK_LED_STRIP_BACKEND_RMT=y
CONFIG_BLINK_GPIO=2
CONFIG_BLINK_PERIOD=1000
SDK;
            $writeIfChanged($sdkconfigPath, $sdkconfigContent);
            
            // Generate rust-toolchain.toml
            $toolchainContent = <<<TOML
[toolchain]
channel = "esp"
components = ["rust-src"]
TOML;
            $writeIfChanged($toolchainPath, $toolchainContent);
            
            sendSSE('status', ['message' => 'ESP32 project files generated.', 'phase' => 'setup']);
            
            // Check if binary already exists (skip build if up-to-date)
            $binaryRelPath = "target/riscv32imc-esp-espidf/release/{$projectName}";
            $binaryFullPath = $codeDir . '/' . $binaryRelPath;
            $skipBuild = false;
            
            if (file_exists($binaryFullPath)) {
                $binaryTime = filemtime($binaryFullPath);
                // Check if any .rs source file is newer than binary
                $srcFiles = glob($codeDir . '/src/*.rs');
                $needsRebuild = false;
                foreach ($srcFiles as $srcFile) {
                    if (filemtime($srcFile) > $binaryTime) {
                        $needsRebuild = true;
                        break;
                    }
                }
                // Also check Cargo.toml
                $cargoToml = $codeDir . '/Cargo.toml';
                if (file_exists($cargoToml) && filemtime($cargoToml) > $binaryTime) {
                    $needsRebuild = true;
                }
                if (!$needsRebuild) {
                    $skipBuild = true;
                    sendSSE('status', ['message' => 'Binary is up-to-date, skipping build...', 'phase' => 'build']);
                }
            }
            
            if ($skipBuild) {
                $buildSuccess = true;
                $stderr_content = '';
            } else {
            // ESP32 build command: cross-compile for riscv32imc-esp-espidf
            // Target is set in .cargo/config.toml (with build-std for ESP-IDF std support)
            // Do NOT pass --target here; it's read from the project config along with build-std
            // Write build script to /tmp/ (NOT to codeDir which is volume-mounted to Windows)
            $buildScript = tempnam(sys_get_temp_dir(), 'esp32_build_') . '.sh';
            $scriptContent = "#!/bin/bash\n" .
                "export PATH=/root/.cargo/bin:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin\n" .
                "export HOME=/var/www\n" .
                "export CARGO_HOME=/var/www/.cargo\n" .
                "export RUSTUP_HOME=/var/www/.rustup\n" .
                "export CARGO_HTTP_CHECK_REVOKE=false\n" .
                "export GIT_SSL_NO_VERIFY=1\n" .
                "export CURL_CA_BUNDLE=\n" .
                "export SSL_CERT_FILE=\n" .
                "cd " . $codeDir . "\n" .
                "cargo build --release\n";
            file_put_contents($buildScript, $scriptContent);
            chmod($buildScript, 0755);
            
            $simpleDescriptorspec = [
                0 => ["pipe", "r"],
                1 => ["pipe", "w"],
                2 => ["pipe", "w"],
            ];
            
            $process = proc_open($buildScript, $simpleDescriptorspec, $pipes, $codeDir);
            
            if (is_resource($process)) {
                fclose($pipes[0]);
                // Use non-blocking pipes to read output in real time
                stream_set_blocking($pipes[1], false);
                stream_set_blocking($pipes[2], false);
                
                sendSSE('status', ['message' => 'Compiling for ESP32-C3 (riscv32imc-esp-espidf)...', 'phase' => 'build']);
                sendSSE('status', ['message' => 'First build may take several minutes downloading ESP-IDF components...', 'phase' => 'build']);
                
                $stdout_content = '';
                $stderr_content = '';
                $timeout = 3600; // ESP32 first build needs 20-30 min (ESP-IDF clone + cmake build)
                $startTime = time();
                $lastOutputTime = time();
                $lastHeartbeat = 0;
                
                while (true) {
                    $status = proc_get_status($process);
                    $isRunning = $status['running'];
                    $gotOutput = false;
                    
                    // Read stdout (non-blocking)
                    $chunk = fread($pipes[1], 8192);
                    if ($chunk !== false && $chunk !== '') {
                        $gotOutput = true;
                        $stdout_content .= $chunk;
                        $lines = explode("\n", $chunk);
                        foreach ($lines as $line) {
                            $trimmed = rtrim($line, "\r\n\0");
                            if ($trimmed !== '') {
                                sendSSE('output', ['line' => $trimmed, 'phase' => 'build']);
                            }
                        }
                    }
                    
                    // Read stderr (non-blocking) - cargo outputs progress here
                    $chunk = fread($pipes[2], 8192);
                    if ($chunk !== false && $chunk !== '') {
                        $gotOutput = true;
                        $stderr_content .= $chunk;
                        $lines = explode("\n", $chunk);
                        foreach ($lines as $line) {
                            $trimmed = rtrim($line, "\r\n\0");
                            if ($trimmed !== '') {
                                if (stripos($trimmed, 'Blocking waiting for file lock') !== false) {
                                    sendSSE('status', ['message' => 'Waiting for another build to finish (file lock)...', 'phase' => 'build']);
                                } elseif (preg_match('/^\s*(Compiling|Downloading|Finished|Running)/i', $trimmed)) {
                                    sendSSE('status', ['message' => $trimmed, 'phase' => 'build']);
                                } else {
                                    sendSSE('output', ['line' => $trimmed, 'phase' => 'build']);
                                }
                            }
                        }
                    }
                    
                    if ($gotOutput) {
                        $lastOutputTime = time();
                    }
                    
                    // Send heartbeat every 15s during silent periods to keep connection alive
                    $elapsed = time() - $startTime;
                    $silentSeconds = time() - $lastOutputTime;
                    if ($silentSeconds >= 15 && ($elapsed - $lastHeartbeat) >= 15) {
                        $lastHeartbeat = $elapsed;
                        sendSSE('status', ['message' => "Still compiling ESP-IDF components... ({$elapsed}s elapsed)", 'phase' => 'build']);
                    }
                    
                    if (!$isRunning) {
                        // Final read
                        $chunk = stream_get_contents($pipes[1]);
                        if ($chunk) { $stdout_content .= $chunk; }
                        $chunk = stream_get_contents($pipes[2]);
                        if ($chunk) {
                            $stderr_content .= $chunk;
                            $lines = explode("\n", $chunk);
                            foreach ($lines as $line) {
                                $trimmed = rtrim($line, "\r\n\0");
                                if ($trimmed !== '') {
                                    sendSSE('output', ['line' => $trimmed, 'phase' => 'build']);
                                }
                            }
                        }
                        break;
                    }
                    
                    if ($elapsed > $timeout) {
                        sendSSE('status', ['message' => 'Build timeout reached, stopping...', 'phase' => 'build']);
                        proc_terminate($process);
                        sleep(1);
                        break;
                    }
                    
                    usleep(100000);
                }
                
                fclose($pipes[1]);
                fclose($pipes[2]);
                $buildExitStatus = proc_close($process);
                @unlink($buildScript);
                
                // Check build success - only exit code 0 or "Finished" in output
                $buildSuccess = ($buildExitStatus === 0) ||
                    (stripos($stderr_content, 'Finished') !== false && stripos($stderr_content, 'error[') === false);
                
                // If we think it succeeded but stderr has errors, override
                if ($buildSuccess && stripos($stderr_content, 'error[') !== false) {
                    $buildSuccess = false;
                }
            } else {
                sendSSE('error', ['message' => 'Failed to start ESP32-C3 build process']);
                exit;
            }
            } // end if (!$skipBuild) else block
                
            if (!$buildSuccess) {
                // Send diagnostic info so user can see what went wrong
                sendSSE('output', ['line' => "Build exit code: {$buildExitStatus}", 'phase' => 'build']);
                if (empty($stderr_content)) {
                    sendSSE('output', ['line' => 'No stderr output captured (possible timeout or process error)', 'phase' => 'build']);
                } else {
                    // Send last few lines of stderr as error context
                    $lastLines = array_slice(explode("\n", trim($stderr_content)), -10);
                    foreach ($lastLines as $line) {
                        if (trim($line) !== '') {
                            sendSSE('output', ['line' => $line, 'phase' => 'build']);
                        }
                    }
                }
                sendSSE('complete', ['success' => false, 'message' => 'ESP32-C3 build failed. Check errors above.']);
            } else {
                sendSSE('status', ['message' => 'Build successful! Flashing and monitoring ESP32-C3...', 'phase' => 'flash']);
                
                // Flash and monitor using espflash
                $binaryPath = "target/riscv32imc-esp-espidf/release/{$projectName}";
                $espPort = getenv('ESP32_PORT') ?: '/dev/ttyACM0';
                
                // Write flash script to /tmp/ (NOT to volume-mounted codeDir)
                $flashScript = tempnam(sys_get_temp_dir(), 'esp32_flash_') . '.sh';
                $flashScriptContent = "#!/bin/bash\n" .
                    "export PATH=/root/.cargo/bin:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin\n" .
                    "export HOME=/var/www\n" .
                    "export CARGO_HOME=/var/www/.cargo\n" .
                    "export RUSTUP_HOME=/var/www/.rustup\n" .
                    "cd " . $codeDir . "\n" .
                    "# Flash the binary (stderr merged to stdout for unified capture)\n" .
                    "espflash flash -p {$espPort} {$binaryPath} 2>&1\n" .
                    "FLASH_EXIT=\$?\n" .
                    "if [ \$FLASH_EXIT -ne 0 ]; then\n" .
                    "  echo \"Flash failed with exit code \$FLASH_EXIT\"\n" .
                    "  exit \$FLASH_EXIT\n" .
                    "fi\n" .
                    "echo \"Flash complete. Starting serial monitor...\"\n" .
                    "# Configure serial port and read output directly\n" .
                    "stty -F {$espPort} 115200 raw -echo 2>/dev/null\n" .
                    "sleep 1\n" .
                    "cat {$espPort}\n" .
                    "exit 0\n";
                file_put_contents($flashScript, $flashScriptContent);
                chmod($flashScript, 0755);
                
                $flashDescriptorspec = [
                    0 => ["pipe", "r"],
                    1 => ["pipe", "w"],
                    2 => ["pipe", "w"],
                ];
                
                $process = proc_open($flashScript, $flashDescriptorspec, $pipes, $codeDir);
                
                if (is_resource($process)) {
                    fclose($pipes[0]);
                    // Set stdout and stderr pipes to non-blocking
                    stream_set_blocking($pipes[1], false);
                    stream_set_blocking($pipes[2], false);
                    
                    sendSSE('status', ['message' => "Flashing to {$espPort} and starting monitor...", 'phase' => 'flash']);
                    
                    // Helper to strip ANSI escape codes from serial output
                    $stripAnsi = function($text) {
                        return preg_replace('/\x1b\[[0-9;]*[a-zA-Z]/', '', $text);
                    };
                    
                    $stdout_content = '';
                    $stderr_content = '';
                    $timeout = 600; // Safety net: 10 min max (user controls via Stop button)
                    $startTime = time();
                    
                    while (true) {
                        $status = proc_get_status($process);
                        $isRunning = $status['running'];
                        
                        // Read stdout (non-blocking)
                        $chunk = fread($pipes[1], 8192);
                        if ($chunk !== false && $chunk !== '') {
                            $stdout_content .= $chunk;
                            $lines = explode("\n", $chunk);
                            foreach ($lines as $line) {
                                $trimmed = $stripAnsi(rtrim($line, "\r\n\0"));
                                if ($trimmed !== '') {
                                    sendSSE('output', ['line' => $trimmed, 'phase' => 'run']);
                                }
                            }
                        }
                        
                        // Read stderr (non-blocking)
                        $chunk = fread($pipes[2], 8192);
                        if ($chunk !== false && $chunk !== '') {
                            $stderr_content .= $chunk;
                            $lines = explode("\n", $chunk);
                            foreach ($lines as $line) {
                                $trimmed = $stripAnsi(rtrim($line, "\r\n\0"));
                                if ($trimmed !== '') {
                                    sendSSE('output', ['line' => $trimmed, 'phase' => 'run']);
                                }
                            }
                        }
                        
                        if (!$isRunning) {
                            // One final read after process ends
                            $chunk = stream_get_contents($pipes[1]);
                            if ($chunk) {
                                $stdout_content .= $chunk;
                                $lines = explode("\n", $chunk);
                                foreach ($lines as $line) {
                                    $trimmed = $stripAnsi(rtrim($line, "\r\n\0"));
                                    if ($trimmed !== '') {
                                        sendSSE('output', ['line' => $trimmed, 'phase' => 'run']);
                                    }
                                }
                            }
                            $chunk = stream_get_contents($pipes[2]);
                            if ($chunk) {
                                $stderr_content .= $chunk;
                                $lines = explode("\n", $chunk);
                                foreach ($lines as $line) {
                                    $trimmed = $stripAnsi(rtrim($line, "\r\n\0"));
                                    if ($trimmed !== '') {
                                        sendSSE('output', ['line' => $trimmed, 'phase' => 'run']);
                                    }
                                }
                            }
                            break;
                        }
                        
                        $elapsed = time() - $startTime;
                        if ($elapsed > $timeout) {
                            sendSSE('status', ['message' => 'Monitor timeout reached (simulation continues on device)', 'phase' => 'run']);
                            proc_terminate($process);
                            sleep(1);
                            break;
                        }
                        
                        // Check if client disconnected (Stop Monitor button)
                        if (connection_aborted()) {
                            proc_terminate($process);
                            sleep(1);
                            break;
                        }
                        
                        usleep(100000);
                    }
                    
                    fclose($pipes[1]);
                    fclose($pipes[2]);
                    $flashExitStatus = proc_close($process);
                    @unlink($flashScript);
                    
                    $flashSuccess = ($flashExitStatus === 0) ||
                        (stripos($stdout_content, 'Flashing has completed') !== false) ||
                        (stripos($stderr_content, 'Flashing has completed') !== false);
                    
                    if ($flashSuccess) {
                        sendSSE('complete', ['success' => true, 'message' => 'ESP32-C3 flashed successfully! Program is now running on device.']);
                    } else {
                        $errMsg = 'Flash/monitor failed. ';
                        if (stripos($stderr_content, 'No such file or directory') !== false ||
                            stripos($stderr_content, 'Permission denied') !== false) {
                            $errMsg .= "Cannot access {$espPort}. Ensure the ESP32-C3 is connected and the container has USB access (--device flag).";
                        }
                        sendSSE('complete', ['success' => false, 'message' => $errMsg]);
                    }
                } else {
                    sendSSE('complete', ['success' => false, 'message' => 'Failed to start espflash. Is it installed?']);
                }
            }
            
        } else {
            // Standard Rust simulation (Sequential / Real Time)
            sendSSE('status', ['message' => 'Running Rust simulation with cargo...', 'phase' => 'run']);
        
        // Extract project name from filename (remove src/ prefix and .rs extension)
        $projectName = pathinfo($fileName, PATHINFO_FILENAME);
        $projectName = str_replace('src/', '', $projectName);
        
        // Generate Cargo.toml based on typeSimulation
        $isRealTime = ($typeSimulation === 'Real Time');
        
        if ($isRealTime) {
            $cargoTomlContent = <<<TOML
[package]
name = "{$projectName}"
version = "0.1.0"
edition = "2021"

[[bin]]
name = "{$projectName}"
path = "src/{$projectName}.rs"

[dependencies]
xdevs = { version = "=0.4.0", features = ["rt"] }
tokio = { version = "1", features = ["full"] }
tracing = "0.1"
tracing-subscriber = "0.3"
TOML;
        } else {
            $cargoTomlContent = <<<TOML
[package]
name = "{$projectName}"
version = "0.1.0"
edition = "2021"

[[bin]]
name = "{$projectName}"
path = "src/{$projectName}.rs"

[dependencies]
xdevs = "=0.4.0"
TOML;
        }
        
        // Only bootstrap Cargo.toml when it is missing: the editor owns its dependencies
        $cargoTomlPath = $codeDir . DIRECTORY_SEPARATOR . 'Cargo.toml';
        if (!file_exists($cargoTomlPath)) {
            if (file_put_contents($cargoTomlPath, $cargoTomlContent) === false) {
                sendSSE('error', ['message' => 'Failed to write Cargo.toml']);
                return;
            }
        } elseif (repairStaleCargoManifest($cargoTomlPath, $codeDir, $projectName, "src/{$projectName}.rs")) {
            sendSSE('status', ['message' => 'Cargo.toml pointed to a missing binary; name and path updated.', 'phase' => 'build']);
        }
        
        // Create temporary files for output capture (same as Java approach)
        $stdoutFile = tempnam(sys_get_temp_dir(), 'cargo_stdout_');
        $stderrFile = tempnam(sys_get_temp_dir(), 'cargo_stderr_');
        
        if ($isWindows) {
            $cargoCmd = "cargo run > \"{$stdoutFile}\" 2> \"{$stderrFile}\"";
        } else {
            // Set environment variables to disable SSL verification completely
            // CURL_CA_BUNDLE="" forces curl to not use any CA certificates
            // SSL_CERT_FILE="" also disables cert verification
            $cargoCmd = "HOME=/var/www CARGO_HOME=/var/www/.cargo RUSTUP_HOME=/var/www/.rustup CARGO_HTTP_CHECK_REVOKE=false GIT_SSL_NO_VERIFY=1 CURL_CA_BUNDLE='' SSL_CERT_FILE='' REQUESTS_CA_BUNDLE='' cargo run > \"{$stdoutFile}\" 2> \"{$stderrFile}\"";
        }
        
        // Use simpler descriptors since we're redirecting in the command
        $simpleDescriptorspec = [
            0 => ["pipe", "r"],  // stdin
        ];
        
        $process = proc_open($cargoCmd, $simpleDescriptorspec, $pipes);
        
        if (is_resource($process)) {
            fclose($pipes[0]); // Close stdin
            
            sendSSE('status', ['message' => 'Process started, monitoring output files...', 'phase' => 'run']);
            
            $stdout_content = '';
            $stderr_content = '';
            $stdout_pos = 0;
            $stderr_pos = 0;
            $timeout = 120; // Rust compilation can be slower
            $startTime = time();
            
            // Cargo writes diagnostics to stderr as a header line followed by detail lines
            // (gutter, notes, suggestions). Warning blocks are dropped whole; errors are kept.
            $diagnosticKind = null;
            $emitStderrLine = function ($trimmed) use (&$diagnosticKind) {
                $kind = classifyCargoStderrLine($trimmed, $diagnosticKind);
                if ($kind === 'status') {
                    sendSSE('status', ['message' => $trimmed, 'phase' => 'build']);
                } elseif ($kind === 'output') {
                    sendSSE('output', ['line' => $trimmed, 'phase' => 'run']);
                }
            };
            
            // Read output from files progressively with timeout
            while (true) {
                // Check if process is still running
                $status = proc_get_status($process);
                $isRunning = $status['running'];
                
                // Read new content from stdout file
                if (file_exists($stdoutFile)) {
                    clearstatcache(true, $stdoutFile);
                    $currentSize = filesize($stdoutFile);
                    if ($currentSize > $stdout_pos) {
                        $fp = fopen($stdoutFile, 'r');
                        fseek($fp, $stdout_pos);
                        $newContent = fread($fp, $currentSize - $stdout_pos);
                        fclose($fp);
                        
                        if ($newContent !== false && $newContent !== '') {
                            $stdout_content .= $newContent;
                            $stdout_pos = $currentSize;
                            
                            // Send lines immediately
                            $lines = explode("\n", $newContent);
                            foreach ($lines as $line) {
                                $trimmed = rtrim($line, "\r\n");
                                if ($trimmed !== '') {
                                    // Show cargo build/run status
                                    if (preg_match('/^\s*(Compiling|Finished|Running)/i', $trimmed)) {
                                        sendSSE('status', ['message' => $trimmed, 'phase' => 'build']);
                                    } else {
                                        sendSSE('output', ['line' => $trimmed, 'phase' => 'run']);
                                    }
                                }
                            }
                        }
                    }
                }
                
                // Read new content from stderr file
                if (file_exists($stderrFile)) {
                    clearstatcache(true, $stderrFile);
                    $currentSize = filesize($stderrFile);
                    if ($currentSize > $stderr_pos) {
                        $fp = fopen($stderrFile, 'r');
                        fseek($fp, $stderr_pos);
                        $newContent = fread($fp, $currentSize - $stderr_pos);
                        fclose($fp);
                        
                        if ($newContent !== false && $newContent !== '') {
                            $stderr_content .= $newContent;
                            $stderr_pos = $currentSize;
                            
                            // Send lines immediately (many Rust programs output to stderr)
                            $lines = explode("\n", $newContent);
                            foreach ($lines as $line) {
                                $trimmed = rtrim($line, "\r\n");
                                if ($trimmed !== '') {
                                    $emitStderrLine($trimmed);
                                }
                            }
                        }
                    }
                }
                
                // If process finished, read any remaining data and exit
                if (!$isRunning) {
                    sendSSE('status', ['message' => 'Process finished', 'phase' => 'run']);
                    usleep(300000); // Wait 0.3s for final file writes
                    
                    // Final read from stdout
                    if (file_exists($stdoutFile)) {
                        clearstatcache(true, $stdoutFile);
                        $currentSize = filesize($stdoutFile);
                        if ($currentSize > $stdout_pos) {
                            $fp = fopen($stdoutFile, 'r');
                            fseek($fp, $stdout_pos);
                            $newContent = fread($fp, $currentSize - $stdout_pos);
                            fclose($fp);
                            
                            if ($newContent !== false && $newContent !== '') {
                                $stdout_content .= $newContent;
                                $lines = explode("\n", $newContent);
                                foreach ($lines as $line) {
                                    $trimmed = rtrim($line, "\r\n");
                                    if ($trimmed !== '') {
                                        if (preg_match('/^\s*(Compiling|Finished|Running)/i', $trimmed)) {
                                            sendSSE('status', ['message' => $trimmed, 'phase' => 'build']);
                                        } else {
                                            sendSSE('output', ['line' => $trimmed, 'phase' => 'run']);
                                        }
                                    }
                                }
                            }
                        }
                    }
                    
                    // Final read from stderr
                    if (file_exists($stderrFile)) {
                        clearstatcache(true, $stderrFile);
                        $currentSize = filesize($stderrFile);
                        if ($currentSize > $stderr_pos) {
                            $fp = fopen($stderrFile, 'r');
                            fseek($fp, $stderr_pos);
                            $newContent = fread($fp, $currentSize - $stderr_pos);
                            fclose($fp);
                            
                            if ($newContent !== false && $newContent !== '') {
                                $stderr_content .= $newContent;
                                $lines = explode("\n", $newContent);
                                foreach ($lines as $line) {
                                    $trimmed = rtrim($line, "\r\n");
                                    if ($trimmed !== '') {
                                        $emitStderrLine($trimmed);
                                    }
                                }
                            }
                        }
                    }
                    
                    break;
                }
                
                // Check timeout
                $elapsed = time() - $startTime;
                if ($elapsed > $timeout) {
                    sendSSE('status', ['message' => 'Timeout reached, stopping simulation...', 'phase' => 'run']);
                    proc_terminate($process);
                    sleep(1);
                    break;
                }
                
                // Small sleep to avoid busy-waiting
                usleep(100000); // 100ms
            }
            
            $exitStatus = proc_close($process);
            
            // Check if simulation completed successfully by looking for success indicators
            // In Rust RT simulations, "simulation completed" or "Finished" in stderr indicates success
            $isSuccess = ($exitStatus === 0) || 
                         (stripos($stderr_content, 'simulation completed') !== false) ||
                         (stripos($stderr_content, 'Finished `dev` profile') !== false) ||
                         (stripos($stderr_content, 'Finished `release` profile') !== false);
            
            // Clean up temporary files
            if (file_exists($stdoutFile)) {
                unlink($stdoutFile);
            }
            if (file_exists($stderrFile)) {
                unlink($stderrFile);
            }
            
            if ($isSuccess) {
                sendSSE('complete', ['success' => true, 'message' => 'Simulation completed successfully']);
            } else {
                sendSSE('complete', ['success' => false, 'message' => 'Rust cargo run failed']);
            }
        } else {
            sendSSE('error', ['message' => 'Failed to start cargo']);
        }
        
        } // end else (standard Rust simulation)
        
    } elseif ($language === 'rust-no-std') {
        // Rust No-Std: bare-metal cross-compilation + flash + RTT monitor for the selected ESP32 board
        // Uses 'cargo run' which: compiles -> flashes via probe-rs -> opens RTT monitor
        // (.cargo/config.toml defines: runner = "probe-rs run --chip=<chip> ...")
        
        $projectName = pathinfo($fileName, PATHINFO_FILENAME);
        $projectName = str_replace(['src/bin/', 'src/'], '', $projectName);
        
        // Determine binary name from the file name (e.g., src/bin/my_simulation.rs -> my_simulation)
        $binName = pathinfo($fileName, PATHINFO_FILENAME);
        
        // Real Time Simulation runs the DEVS model on the host, so there is no flashing step
        if ($typeSimulation === 'Real Time Simulation') {
            sendSSE('status', ['message' => 'Running Rust No-Std simulation on the host with cargo...', 'phase' => 'run']);
            
            $stdoutFile = tempnam(sys_get_temp_dir(), 'host_stdout_');
            $stderrFile = tempnam(sys_get_temp_dir(), 'host_stderr_');
            
            if ($isWindows) {
                $hostCmd = "cargo run --bin {$binName} > \"{$stdoutFile}\" 2> \"{$stderrFile}\"";
            } else {
                $hostCmd = "HOME=/var/www CARGO_HOME=/var/www/.cargo RUSTUP_HOME=/var/www/.rustup cargo run --bin {$binName} > \"{$stdoutFile}\" 2> \"{$stderrFile}\"";
            }
            
            $process = proc_open($hostCmd, [0 => ["pipe", "r"]], $pipes, $codeDir);
            
            if (!is_resource($process)) {
                sendSSE('error', ['message' => 'Failed to start cargo run']);
                return;
            }
            
            fclose($pipes[0]);
            sendSSE('status', ['message' => 'Process started, monitoring output files...', 'phase' => 'run']);
            
            $stdoutPos = 0;
            $stderrPos = 0;
            $stderrContent = '';
            $diagnosticKind = null;
            $startTime = time();
            $timeout = 300;
            
            $readNew = function ($file, &$pos) {
                if (!file_exists($file)) {
                    return '';
                }
                clearstatcache(true, $file);
                $size = filesize($file);
                if ($size <= $pos) {
                    return '';
                }
                $fp = fopen($file, 'r');
                fseek($fp, $pos);
                $chunk = fread($fp, $size - $pos);
                fclose($fp);
                $pos = $size;
                return $chunk === false ? '' : $chunk;
            };
            
            while (true) {
                $status = proc_get_status($process);
                $isRunning = $status['running'];
                
                foreach (explode("\n", $readNew($stdoutFile, $stdoutPos)) as $line) {
                    $line = rtrim($line, "\r\n");
                    if ($line !== '') {
                        sendSSE('output', ['line' => $line, 'phase' => 'run']);
                    }
                }
                
                $newStderr = $readNew($stderrFile, $stderrPos);
                $stderrContent .= $newStderr;
                foreach (explode("\n", $newStderr) as $line) {
                    $line = rtrim($line, "\r\n");
                    if ($line === '') {
                        continue;
                    }
                    $kind = classifyCargoStderrLine($line, $diagnosticKind);
                    if ($kind === 'status') {
                        sendSSE('status', ['message' => $line, 'phase' => 'build']);
                    } elseif ($kind === 'output') {
                        sendSSE('output', ['line' => $line, 'phase' => 'run']);
                    }
                }
                
                if (!$isRunning) {
                    $finalExitCode = $status['exitcode'];
                    sendSSE('status', ['message' => 'Process finished', 'phase' => 'run']);
                    break;
                }
                
                if ((time() - $startTime) > $timeout) {
                    sendSSE('status', ['message' => 'Timeout reached, stopping simulation...', 'phase' => 'run']);
                    proc_terminate($process);
                    sleep(1);
                    break;
                }
                
                usleep(100000);
            }
            
            $exitStatus = proc_close($process);
            // proc_close returns -1 once proc_get_status has reported the exit
            if ($exitStatus === -1 && isset($finalExitCode) && $finalExitCode !== -1) {
                $exitStatus = $finalExitCode;
            }
            @unlink($stdoutFile);
            @unlink($stderrFile);
            
            $isSuccess = ($exitStatus === 0) || (stripos($stderrContent, 'Finished') !== false && stripos($stderrContent, 'error') === false);
            
            if ($isSuccess) {
                sendSSE('complete', ['success' => true, 'message' => 'Simulation completed successfully']);
            } else {
                sendSSE('complete', ['success' => false, 'message' => 'Rust No-Std host simulation failed']);
            }
            
            return;
        }
        
        // Kill any previous probe-rs process that may still hold the USB JTAG interface
        // This prevents "interface is busy (errno 16)" errors when running consecutive simulations
        $isWindows = strtoupper(substr(PHP_OS, 0, 3)) === 'WIN';
        if ($isWindows) {
            @exec('taskkill /F /IM probe-rs.exe 2>NUL');
        } else {
            @exec('pkill -f "probe-rs" 2>/dev/null');
            usleep(500000); // 500ms wait for USB interface to be released
        }
        
        if (!preg_match('/^[A-Za-z0-9_-]+$/', $binName)) {
            sendSSE('error', ['message' => 'Invalid binary name']);
            return;
        }
        
        $envPrefix = $isWindows ? '' : 'export HOME=/var/www CARGO_HOME=/var/www/.cargo RUSTUP_HOME=/var/www/.rustup; ';
        $elfPath = escapeshellarg("target/{$noStdTarget}/release/{$binName}");
        $buildCmd = "cargo build --release --bin {$binName}";
        $flashCmd = "probe-rs download --chip {$noStdChip} {$elfPath} && probe-rs reset --chip {$noStdChip}";
        
        if ($runMode === 'Compile') {
            sendSSE('status', ['message' => "Compiling Rust No-Std ({$binName}) for {$targetBoard}...", 'phase' => 'run']);
            sendSSE('output', ['line' => "Command: {$buildCmd}"]);
            $cargoCmd = $envPrefix . $buildCmd;
        } elseif ($runMode === 'Flash') {
            sendSSE('status', ['message' => "Building and flashing Rust No-Std ({$binName}) to {$targetBoard}...", 'phase' => 'run']);
            sendSSE('output', ['line' => "Command: {$buildCmd} && {$flashCmd}"]);
            sendSSE('output', ['line' => '(The board is reset after flashing: the program keeps running without the RTT monitor)']);
            $cargoCmd = "{$envPrefix}{$buildCmd} && {$flashCmd}";
        } else {
            sendSSE('status', ['message' => "Building and flashing Rust No-Std ({$binName}) to {$targetBoard}...", 'phase' => 'run']);
            sendSSE('output', ['line' => "Command: cargo run --release --bin {$binName}"]);
            sendSSE('output', ['line' => '(This compiles, flashes via probe-rs, and opens RTT monitor)']);
            // 'cargo run' triggers the runner of .cargo/config.toml: probe-rs run --chip=<chip> --preverify --no-location
            // NOTE: Do NOT use 2>&1 here - cargo writes compilation to stderr, probe-rs RTT to stdout
            $cargoCmd = "{$envPrefix}cargo run --release --bin {$binName}";
        }
        sendSSE('output', ['line' => '']);
        $buildDoneStatus = $runMode === 'Compile' ? 'Build complete.' : 'Build complete. Flashing...';
        $buildDonePhase = $runMode === 'Compile' ? 'build' : 'flash';
        
        // Windows pipes cannot be read without blocking: PHP waits on one pipe while cargo fills the
        // other and both hang. There the output goes to temp files that are read incrementally.
        $stdoutFile = $isWindows ? tempnam(sys_get_temp_dir(), 'nostd_stdout_') : null;
        $stderrFile = $isWindows ? tempnam(sys_get_temp_dir(), 'nostd_stderr_') : null;
        $descriptorspec = [
            0 => ["pipe", "r"],
            1 => $isWindows ? ["file", $stdoutFile, "w"] : ["pipe", "w"],
            2 => $isWindows ? ["file", $stderrFile, "w"] : ["pipe", "w"]
        ];
        
        $process = proc_open($cargoCmd, $descriptorspec, $pipes, $codeDir);
        
        $filePos = [1 => 0, 2 => 0];
        $readOutput = function ($fd) use ($isWindows, &$pipes, &$filePos, $stdoutFile, $stderrFile) {
            if (!$isWindows) {
                return stream_get_contents($pipes[$fd]);
            }
            $file = $fd === 1 ? $stdoutFile : $stderrFile;
            clearstatcache(true, $file);
            $size = @filesize($file);
            if (!$size || $size <= $filePos[$fd]) {
                return '';
            }
            $fp = fopen($file, 'r');
            fseek($fp, $filePos[$fd]);
            $chunk = fread($fp, $size - $filePos[$fd]);
            fclose($fp);
            $filePos[$fd] = $size;
            return $chunk === false ? '' : $chunk;
        };
        
        if (is_resource($process)) {
            fclose($pipes[0]);
            if (!$isWindows) {
                stream_set_blocking($pipes[1], false);
                stream_set_blocking($pipes[2], false);
            }
            
            $timeout = 600; // 10 minutes (first build + flash can be slow)
            $startTime = time();
            $buildComplete = false;
            $flashStarted = false;
            $probeRsError = false;
            $exitStatus = null;
            
            while (true) {
                // Check if client disconnected (Stop button pressed)
                if (connection_aborted()) {
                    proc_terminate($process);
                    sendSSE('status', ['message' => ucfirst($runModeNoun) . ' stopped by user.', 'phase' => 'stopped']);
                    break;
                }
                
                $status = proc_get_status($process);
                
                if (!$status['running']) {
                    // Only the first proc_get_status after the exit reports the code; proc_close then returns -1
                    $exitStatus = $status['exitcode'];
                    break;
                }
                
                if ((time() - $startTime) > $timeout) {
                    proc_terminate($process);
                    sendSSE('error', ['message' => 'Build/flash timeout exceeded (10 minutes)']);
                    break;
                }
                
                // Read stdout (probe-rs RTT output goes here)
                $stdoutContent = $readOutput(1);
                if ($stdoutContent) {
                    $lines = explode("\n", $stdoutContent);
                    foreach ($lines as $line) {
                        $line = trim($line);
                        if (!empty($line)) {
                            if (!$flashStarted && (strpos($line, 'Flashing') !== false || strpos($line, 'Programming') !== false)) {
                                $flashStarted = true;
                                sendSSE('status', ['message' => 'Flashing to device...', 'phase' => 'flash']);
                            }
                            // Also detect build completion in stdout (in case output is merged)
                            if (!$buildComplete && (strpos($line, 'Finished') !== false)) {
                                $buildComplete = true;
                                sendSSE('status', ['message' => $buildDoneStatus, 'phase' => $buildDonePhase]);
                            }
                            // Detect probe-rs errors (USB issues, probe not found, etc.)
                            if (strpos($line, 'Error:') !== false || strpos($line, 'ERROR') !== false || strpos($line, 'SIGTERM') !== false) {
                                $probeRsError = true;
                            }
                            sendSSE('output', ['line' => $line]);
                        }
                    }
                }
                
                // Read stderr (cargo compilation output goes here)
                $stderrContent = $readOutput(2);
                if ($stderrContent) {
                    $lines = explode("\n", $stderrContent);
                    foreach ($lines as $line) {
                        $line = trim($line);
                        if (!empty($line)) {
                            // Detect compilation phases
                            if (!$buildComplete && strpos($line, 'Compiling') !== false) {
                                sendSSE('status', ['message' => 'Compiling...', 'phase' => 'compile']);
                            }
                            if (!$buildComplete && (strpos($line, 'Finished') !== false)) {
                                $buildComplete = true;
                                sendSSE('status', ['message' => $buildDoneStatus, 'phase' => $buildDonePhase]);
                            }
                            // Detect probe-rs or cargo errors in stderr
                            if ($buildComplete && (strpos($line, 'Error:') !== false || strpos($line, 'ERROR') !== false || strpos($line, 'SIGTERM') !== false)) {
                                $probeRsError = true;
                            }
                            sendSSE('output', ['line' => $line]);
                        }
                    }
                }
                
                usleep(100000); // 100ms
            }
            
            // Read remaining output
            $remainingStdout = $readOutput(1);
            if ($remainingStdout) {
                $lines = explode("\n", $remainingStdout);
                foreach ($lines as $line) {
                    $line = trim($line);
                    if (!empty($line)) {
                        if (strpos($line, 'SIGTERM') !== false || strpos($line, 'Error:') !== false || strpos($line, 'ERROR') !== false) {
                            $probeRsError = true;
                        }
                        sendSSE('output', ['line' => $line]);
                    }
                }
            }
            
            $remainingStderr = $readOutput(2);
            if ($remainingStderr) {
                $lines = explode("\n", $remainingStderr);
                foreach ($lines as $line) {
                    $line = trim($line);
                    if (!empty($line)) {
                        if (strpos($line, 'SIGTERM') !== false || strpos($line, 'Error:') !== false || strpos($line, 'ERROR') !== false) {
                            $probeRsError = true;
                        }
                        sendSSE('output', ['line' => $line]);
                    }
                }
            }
            
            if (!$isWindows) {
                fclose($pipes[1]);
                fclose($pipes[2]);
            }
            $returnCode = proc_close($process);
            if ($returnCode === -1 && $exitStatus !== null && $exitStatus !== -1) {
                $returnCode = $exitStatus;
            }
            if ($isWindows) {
                @unlink($stdoutFile);
                @unlink($stderrFile);
            }
            
            // Detect if probe-rs was killed by our pkill (SIGTERM from a new simulation starting)
            // On Linux, SIGTERM causes exit code 143 (128+15) or -1
            $wasKilled = ($returnCode === 143 || $returnCode === -1 || $returnCode === 137) && $buildComplete;
            
            // For Rust No-Std, probe-rs often exits with non-zero when:
            // - The RTT session ends (target program finishes)
            // - The monitor is terminated after successful flash
            // If build completed, no probe-rs error, and wasn't killed by SIGTERM, consider success.
            // Compile and Flash have no monitor, so their exit code is reliable.
            $isSuccess = ($runMode === 'Simulation')
                ? ($returnCode === 0 || ($buildComplete && !$probeRsError && !$wasKilled))
                : ($returnCode === 0);
            if ($isSuccess) {
                $doneMessages = [
                    'Compile' => ["=== Build completed successfully ===", "Rust No-Std ({$binName}) compiled successfully for {$targetBoard}."],
                    'Flash' => ["=== Flash completed successfully ===", "Rust No-Std ({$binName}) flashed to {$targetBoard}. The program is running on the board."],
                    'Simulation' => ["=== Simulation completed successfully ===", "Rust No-Std simulation ({$binName}) executed successfully on {$targetBoard}."],
                ];
                sendSSE('output', ['line' => '']);
                sendSSE('output', ['line' => $doneMessages[$runMode][0]]);
                sendSSE('complete', ['success' => true, 'message' => $doneMessages[$runMode][1]]);
            } else {
                sendSSE('output', ['line' => '']);
                sendSSE('output', ['line' => "=== Process exited with code: {$returnCode} ==="]);
                
                // Provide helpful messages based on common failure modes
                if (!$buildComplete) {
                    sendSSE('output', ['line' => 'Hint: Build failed. Check that rust-src component is installed and target is correct.']);
                    sendSSE('output', ['line' => "  rustup target add {$noStdTarget}"]);
                    sendSSE('output', ['line' => '  rustup component add rust-src']);
                } else {
                    sendSSE('output', ['line' => 'Hint: Flash/monitor failed. Check that:']);
                    sendSSE('output', ['line' => '  1. probe-rs is installed: cargo install probe-rs-tools']);
                    sendSSE('output', ['line' => "  2. The {$targetBoard} device is connected via USB JTAG (native USB port)"]);
                    sendSSE('output', ['line' => '  3. Docker has USB access: --privileged -v /dev/bus/usb:/dev/bus/usb']);
                    sendSSE('output', ['line' => '  4. On Linux: udev rules for probe-rs or run container as --privileged']);
                    sendSSE('output', ['line' => '  5. On Windows: use usbipd to attach the device to WSL2 first']);
                }
                
                sendSSE('complete', ['success' => false, 'message' => "Rust No-Std ({$binName}) failed. See output for details."]);
            }
        } else {
            sendSSE('error', ['message' => 'Failed to start cargo run. Is Rust toolchain installed?']);
        }
        
    } else {
        sendSSE('error', ['message' => 'Unsupported language: ' . $language]);
    }
    
} catch (Exception $e) {
    sendSSE('error', ['message' => 'Execution error: ' . $e->getMessage()]);
} finally {
    chdir($oldDir);
    sendSSE('close', ['message' => 'Stream closed']);
}
?>
