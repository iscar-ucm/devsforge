<?php
// Enable output buffering flush for real-time streaming
set_time_limit(120);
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
    echo "event: {$event}\n";
    echo "data: " . json_encode($data) . "\n\n";
    if (ob_get_level() > 0) {
        ob_flush();
    }
    flush();
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    sendSSE('error', ['message' => 'Method not allowed']);
    exit;
}

$fileName = $_POST['fileName'] ?? '';
$language = strtolower($_POST['language'] ?? '');
$subfolder = $_POST['subfolder'] ?? '';
$typeSimulation = $_POST['typeSimulation'] ?? 'Sequential';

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
sendSSE('status', ['message' => 'Connected. Starting simulation...', 'phase' => 'init']);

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
xdevs = { git = "https://github.com/iscar-ucm/xdevs.rs", branch = "main", features = ["rt"] }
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
xdevs = { git = "https://github.com/iscar-ucm/xdevs.rs", branch = "main" }
TOML;
        }
        
        // Write Cargo.toml to the project directory
        $cargoTomlPath = $codeDir . DIRECTORY_SEPARATOR . 'Cargo.toml';
        if (file_put_contents($cargoTomlPath, $cargoTomlContent) === false) {
            sendSSE('error', ['message' => 'Failed to write Cargo.toml']);
            return;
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
            $cargoCmd = "HOME=/var/www CARGO_HOME=/var/www/.cargo RUSTUP_HOME=/var/www/.rustup CARGO_HTTP_CHECK_REVOKE=false CARGO_REGISTRIES_CRATES_IO_PROTOCOL=git GIT_SSL_NO_VERIFY=1 CURL_CA_BUNDLE='' SSL_CERT_FILE='' REQUESTS_CA_BUNDLE='' cargo run > \"{$stdoutFile}\" 2> \"{$stderrFile}\"";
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
                                    // Skip cargo warnings/errors, show actual program output
                                    if (preg_match('/^\s*(Compiling|Finished|Running)/i', $trimmed)) {
                                        sendSSE('status', ['message' => $trimmed, 'phase' => 'build']);
                                    } elseif (!preg_match('/^\s*(warning:|error\[)/i', $trimmed)) {
                                        sendSSE('output', ['line' => $trimmed, 'phase' => 'run']);
                                    }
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
                                        if (preg_match('/^\s*(Compiling|Finished|Running)/i', $trimmed)) {
                                            sendSSE('status', ['message' => $trimmed, 'phase' => 'build']);
                                        } elseif (!preg_match('/^\s*(warning:|error\[)/i', $trimmed)) {
                                            sendSSE('output', ['line' => $trimmed, 'phase' => 'run']);
                                        }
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
