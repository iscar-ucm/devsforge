<?php
/**
 * AI Validate Proxy Endpoint.
 *
 * Validates a DEVS project specification against structural and semantic rules.
 * Forwards the request to the AI Orchestrator's /validate endpoint.
 *
 * Validation checks performed (by ai_service/validators.py):
 *   - Project name and code folder are defined
 *   - Language/simulation type compatibility
 *   - Unique atomic model names
 *   - Ports have data types defined
 *   - Coupled model references resolve correctly
 *
 * Request format (JSON body):
 *   {"project": {DevsForgeProject JSON}, "session_id": "..."}
 *
 * Response format:
 *   {"success": true, "data": {"valid": true/false, "issues": [...]}}
 *   {"success": false, "error": "error description"}
 *
 * Timeout: 30s (validation is fast, no LLM involved).
 *
 * @see ai_service/validators.py - Validation logic.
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

    if (!$data || empty($data['project'])) {
        echo json_encode(['success' => false, 'error' => 'Project data is required']);
        exit;
    }

    // Forward to AI service /validate
    $ch = curl_init($aiServiceUrl . '/validate');
    curl_setopt_array($ch, [
        CURLOPT_POST => true,
        CURLOPT_POSTFIELDS => json_encode($data),
        CURLOPT_HTTPHEADER => ['Content-Type: application/json'],
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => 30,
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
            'error' => 'Validation error (HTTP ' . $httpCode . '): ' . ($errorData['detail'] ?? 'Unknown error')
        ]);
        exit;
    }

    $valResponse = json_decode($response, true);
    echo json_encode([
        'success' => true,
        'data' => $valResponse
    ]);

} catch (Exception $e) {
    error_log("ai_validate.php error: " . $e->getMessage());
    echo json_encode(['success' => false, 'error' => 'Server error: ' . $e->getMessage()]);
}
