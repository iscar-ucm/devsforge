<?php
/**
 * AI Generate Proxy Endpoint.
 *
 * Triggers project file generation from a validated DEVS specification.
 * Forwards the request to the AI Orchestrator's /generate endpoint, which:
 *   1. Validates the project schema
 *   2. Generates DevsForge-compatible XML
 *   3. Generates source code files for the chosen language
 *   4. Writes all files to the shared code/ volume
 *
 * Request format (JSON body):
 *   {"session_id": "...", "project": {optional project override}}
 *   If project is omitted, uses the project stored in the session from /chat.
 *
 * Response format:
 *   {"success": true, "data": {"success": true, "xml_content": "...", "files_generated": [...]}}
 *   {"success": false, "error": "error description"}
 *
 * Timeout: 60s (file generation is fast, mostly I/O).
 *
 * @see ai_service/main.py - The /generate endpoint this proxies to.
 * @see ai_service/xml_generator.py - XML file generation logic.
 * @see ai_service/code_generator.py - Source code generation logic.
 */
header('Content-Type: application/json');

// AI Service URL: environment variable (Docker) or auto-detect local
$aiServiceUrl = getenv('AI_SERVICE_URL');
if (!$aiServiceUrl) {
    $aiServiceUrl = getenv('DOCKER_CONTAINER') ? 'http://ai-orchestrator:8100' : 'http://localhost:8100';
}

try {
    $input = file_get_contents('php://input');
    $data = json_decode($input, true);

    if (!$data) {
        $sessionId = $_POST['session_id'] ?? 'default';
        $projectJson = $_POST['project'] ?? '';

        $data = ['session_id' => $sessionId];
        if (!empty($projectJson)) {
            $data['project'] = json_decode($projectJson, true);
        }
    }

    if (empty($data['session_id'])) {
        $data['session_id'] = 'default';
    }

    // Forward to AI service /generate
    $ch = curl_init($aiServiceUrl . '/generate');
    curl_setopt_array($ch, [
        CURLOPT_POST => true,
        CURLOPT_POSTFIELDS => json_encode($data),
        CURLOPT_HTTPHEADER => ['Content-Type: application/json'],
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => 60,
        CURLOPT_CONNECTTIMEOUT => 10,
    ]);

    $response = curl_exec($ch);
    $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    $curlError = curl_error($ch);
    curl_close($ch);

    if ($curlError) {
        echo json_encode([
            'success' => false,
            'error' => 'AI service connection error: ' . $curlError
        ]);
        exit;
    }

    if ($httpCode !== 200) {
        $errorData = json_decode($response, true);
        echo json_encode([
            'success' => false,
            'error' => 'Generation error (HTTP ' . $httpCode . '): ' . ($errorData['detail'] ?? 'Unknown error')
        ]);
        exit;
    }

    $genResponse = json_decode($response, true);
    echo json_encode([
        'success' => true,
        'data' => $genResponse
    ]);

} catch (Exception $e) {
    error_log("ai_generate.php error: " . $e->getMessage());
    echo json_encode(['success' => false, 'error' => 'Server error: ' . $e->getMessage()]);
}
