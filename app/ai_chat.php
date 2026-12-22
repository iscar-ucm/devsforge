<?php
/**
 * AI Chat Proxy Endpoint.
 *
 * Forwards user chat messages from the DevsForge frontend to the AI Orchestrator
 * FastAPI service (/chat endpoint). Acts as a bridge between the browser (which
 * cannot reach the Docker internal network directly) and the ai-orchestrator container.
 *
 * Request formats accepted:
 *   - JSON body: {"messages": [{"role": "user", "content": "..."}], "session_id": "..."}
 *   - Form-encoded: message=...&session_id=...
 *
 * Response format:
 *   {"success": true, "data": {ChatResponse from AI service}}
 *   {"success": false, "error": "error description"}
 *
 * Timeout: 3600s (several LLM calls of up to OLLAMA_TIMEOUT each on CPU-only setups).
 *
 * @see ai_service/main.py - The /chat endpoint this proxies to.
 * @see assets/js/AiProjectWizard.js - The frontend that calls this endpoint.
 */
header('Content-Type: application/json');

// AI Service URL: environment variable (Docker) or auto-detect local
$aiServiceUrl = getenv('AI_SERVICE_URL');
if (!$aiServiceUrl) {
    // If running locally (not Docker), connect to localhost
    $aiServiceUrl = getenv('DOCKER_CONTAINER') ? 'http://ai-orchestrator:8100' : 'http://localhost:8100';
}

try {
    // Get POST data
    $input = file_get_contents('php://input');
    $data = json_decode($input, true);

    if (!$data) {
        // Fallback to form-encoded
        $message = $_POST['message'] ?? '';
        $sessionId = $_POST['session_id'] ?? 'default';

        if (empty($message)) {
            echo json_encode(['success' => false, 'error' => 'Message is required']);
            exit;
        }

        $data = [
            'messages' => [['role' => 'user', 'content' => $message]],
            'session_id' => $sessionId
        ];
    }

    // Validate input
    if (empty($data['messages'])) {
        echo json_encode(['success' => false, 'error' => 'Messages array is required']);
        exit;
    }

    // Forward to AI service
    $ch = curl_init($aiServiceUrl . '/chat');
    curl_setopt_array($ch, [
        CURLOPT_POST => true,
        CURLOPT_POSTFIELDS => json_encode($data),
        CURLOPT_HTTPHEADER => ['Content-Type: application/json'],
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => 3600, // LLM can be slow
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
            'error' => 'AI service error (HTTP ' . $httpCode . '): ' . ($errorData['detail'] ?? 'Unknown error')
        ]);
        exit;
    }

    // Return AI response
    $aiResponse = json_decode($response, true);
    echo json_encode([
        'success' => true,
        'data' => $aiResponse
    ]);

} catch (Exception $e) {
    error_log("ai_chat.php error: " . $e->getMessage());
    echo json_encode(['success' => false, 'error' => 'Server error: ' . $e->getMessage()]);
}
