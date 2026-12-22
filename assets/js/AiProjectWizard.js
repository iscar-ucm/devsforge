/**
 * AiProjectWizard - AI-powered DEVS project creation wizard for DevsForge.
 *
 * Provides a chat-based interface that guides users through creating complete
 * DEVS simulation projects via natural language conversation with an AI agent.
 *
 * Workflow:
 *   1. User describes the desired simulation in the chat input
 *   2. Messages are sent to the AI service via the PHP proxy (ai_chat.php)
 *   3. AI extracts atomic models, ports, behavior; asks clarifying questions
 *   4. Once the spec is complete (project_ready=true), "Generate" button appears
 *   5. Generation creates XML + code files via ai_generate.php
 *   6. User can load the generated XML directly into the DevsForge diagram editor
 *
 * UI Elements (defined in app/modeling_structure.php):
 *   #ai-chat-messages   - Message display area
 *   #ai-chat-input      - Text input field
 *   #ai-chat-send       - Send button
 *   #ai-generate-btn    - Generate project button (hidden until ready)
 *   #ai-status-badge    - Status indicator (Waiting/Needs Info/Ready/Generated)
 *   #ai-project-preview - Preview card showing extracted project summary
 *   #ai-typing-indicator- Animated dots shown during AI processing
 *   #ai-new-session     - Reset session button
 *
 * @module AiProjectWizard
 * @see app/ai_chat.php - Backend proxy for chat messages
 * @see app/ai_generate.php - Backend proxy for project generation
 * @see ai_service/orchestrator.py - AI conversation logic
 */
export class AiProjectWizard {
    /** Private state fields */
    #sessionId = null;
    #messages = [];
    #project = null;
    #isProcessing = false;
    #chatContainer = null;
    #inputField = null;
    #sendBtn = null;
    #generateBtn = null;
    #statusBadge = null;
    #projectPreview = null;
    #pendingImages = [];  // Images waiting to be sent with next message

    /**
     * Creates a new AiProjectWizard instance.
     * Generates a unique session ID and binds to DOM elements.
     */
    constructor() {
        this.#sessionId = 'session_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
        this.#initialize();
    }

    #initialize() {
        this.#chatContainer = document.getElementById('ai-chat-messages');
        this.#inputField = document.getElementById('ai-chat-input');
        this.#sendBtn = document.getElementById('ai-chat-send');
        this.#generateBtn = document.getElementById('ai-generate-btn');
        this.#statusBadge = document.getElementById('ai-status-badge');
        this.#projectPreview = document.getElementById('ai-project-preview');

        if (!this.#chatContainer || !this.#inputField || !this.#sendBtn) {
            return;
        }

        this.#setupEventListeners();
        this.#addSystemMessage('Welcome! Describe the DEVS simulation you want to create. You can include:\n• Atomic models with their ports and data types\n• Behavior (states and transitions)\n• Project settings (name, language, simulation type)\n\nOr just describe what you want to simulate and I\'ll guide you.');
    }

    #setupEventListeners() {
        this.#sendBtn.addEventListener('click', () => this.#handleSend());
        this.#inputField.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                this.#handleSend();
            }
        });

        if (this.#generateBtn) {
            this.#generateBtn.addEventListener('click', () => this.#handleGenerate());
        }

        // New session button
        const newSessionBtn = document.getElementById('ai-new-session');
        if (newSessionBtn) {
            newSessionBtn.addEventListener('click', () => this.#resetSession());
        }

        // Image upload button
        const uploadBtn = document.getElementById('ai-upload-image');
        const imageInput = document.getElementById('ai-image-input');
        if (uploadBtn && imageInput) {
            uploadBtn.addEventListener('click', () => imageInput.click());
            imageInput.addEventListener('change', (e) => this.#handleImageSelect(e));
        }
    }

    /**
     * Handle image file selection. Shows preview and stores for sending.
     * @param {Event} event - File input change event
     */
    #handleImageSelect(event) {
        const files = Array.from(event.target.files);
        if (!files.length) return;

        const previewContainer = document.getElementById('ai-image-preview');

        for (const file of files) {
            if (!file.type.startsWith('image/')) continue;

            const reader = new FileReader();
            reader.onload = (e) => {
                const base64 = e.target.result;
                this.#pendingImages.push({
                    name: file.name,
                    data: base64,
                    type: file.type
                });

                // Show preview
                if (previewContainer) {
                    previewContainer.style.display = 'flex';
                    const thumb = document.createElement('div');
                    thumb.className = 'ai-image-thumb';
                    thumb.innerHTML = `
                        <img src="${base64}" alt="${file.name}" title="${file.name}">
                        <button type="button" class="ai-image-remove" data-index="${this.#pendingImages.length - 1}">&times;</button>
                    `;
                    thumb.querySelector('.ai-image-remove').addEventListener('click', (ev) => {
                        const idx = parseInt(ev.target.dataset.index);
                        this.#pendingImages.splice(idx, 1);
                        thumb.remove();
                        if (this.#pendingImages.length === 0) {
                            previewContainer.style.display = 'none';
                        }
                    });
                    previewContainer.appendChild(thumb);
                }
            };
            reader.readAsDataURL(file);
        }

        // Reset input so same file can be selected again
        event.target.value = '';
    }

    /**
     * Send the current input message to the AI service and display the response.
     * Handles project_ready state transitions and clarification display.
     */
    async #handleSend() {
        const message = this.#inputField.value.trim();
        if (!message && this.#pendingImages.length === 0) return;
        if (this.#isProcessing) return;

        this.#inputField.value = '';

        // Build display message with image indicators
        let displayMsg = message;
        if (this.#pendingImages.length > 0) {
            const imgNames = this.#pendingImages.map(i => i.name).join(', ');
            displayMsg += (message ? '\n' : '') + `📎 ${imgNames}`;
        }
        this.#addUserMessage(displayMsg);

        // Capture and clear pending images
        const images = [...this.#pendingImages];
        this.#pendingImages = [];
        const previewContainer = document.getElementById('ai-image-preview');
        if (previewContainer) {
            previewContainer.innerHTML = '';
            previewContainer.style.display = 'none';
        }

        this.#setProcessing(true);

        try {
            const response = await this.#sendToAI(message, images);
            if (response.success) {
                const data = response.data;
                this.#addAssistantMessage(data.content);

                if (data.project_ready) {
                    this.#project = data.project;
                    this.#updateStatus('ready');
                    this.#showProjectPreview(data.project);
                    this.#showGenerateButton();
                } else if (data.clarifications && data.clarifications.length > 0) {
                    this.#updateStatus('needs-info');
                }
            } else {
                this.#addErrorMessage(response.error || 'Error communicating with AI service.');
            }
        } catch (error) {
            console.error('AI chat error:', error);
            this.#addErrorMessage('Connection error. Make sure the AI service is running.');
        } finally {
            this.#setProcessing(false);
        }
    }

    /**
     * Send a message to the AI service via the PHP proxy.
     * @param {string} message - User message text
     * @param {Array} images - Array of {name, data, type} image objects (optional)
     * @returns {Promise<Object>} Parsed JSON response {success, data/error}
     */
    async #sendToAI(message, images = []) {
        const payload = {
            messages: [{ role: 'user', content: message }],
            session_id: this.#sessionId
        };

        // Include images if present (base64 encoded)
        if (images.length > 0) {
            payload.images = images.map(img => ({
                name: img.name,
                data: img.data,
                type: img.type
            }));
        }

        const response = await fetch('ai_chat', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });

        if (!response.ok) {
            throw new Error(`HTTP error: ${response.status}`);
        }

        return await response.json();
    }

    /**
     * Trigger project generation via the AI generate endpoint.
     * Writes XML + code files to the server's code/ directory.
     */
    async #handleGenerate() {
        if (!this.#project || this.#isProcessing) return;

        this.#setProcessing(true);
        this.#addSystemMessage('Generating project...');

        try {
            const response = await fetch('ai_generate', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    session_id: this.#sessionId,
                    project: this.#project
                })
            });

            const result = await response.json();

            if (result.success && result.data.success) {
                const data = result.data;
                this.#addSuccessMessage(
                    `Project generated successfully!\n` +
                    `Files created: ${data.files_generated.length}\n` +
                    data.files_generated.map(f => `  • ${f}`).join('\n')
                );
                this.#updateStatus('generated');
                this.#showOpenProjectButton(data);
            } else {
                const errorMsg = result.data?.message || result.error || 'Generation failed.';
                this.#addErrorMessage(errorMsg);
            }
        } catch (error) {
            console.error('Generation error:', error);
            this.#addErrorMessage('Error generating project. Check AI service status.');
        } finally {
            this.#setProcessing(false);
        }
    }

    // ============================================================
    // UI Methods
    // ============================================================

    #addUserMessage(text) {
        this.#messages.push({ role: 'user', content: text });
        const el = this.#createMessageElement('user', text);
        this.#chatContainer.appendChild(el);
        this.#scrollToBottom();
    }

    #addAssistantMessage(text) {
        this.#messages.push({ role: 'assistant', content: text });
        const el = this.#createMessageElement('assistant', text);
        this.#chatContainer.appendChild(el);
        this.#scrollToBottom();
    }

    #addSystemMessage(text) {
        const el = this.#createMessageElement('system', text);
        this.#chatContainer.appendChild(el);
        this.#scrollToBottom();
    }

    #addErrorMessage(text) {
        const el = this.#createMessageElement('error', text);
        this.#chatContainer.appendChild(el);
        this.#scrollToBottom();
    }

    #addSuccessMessage(text) {
        const el = this.#createMessageElement('success', text);
        this.#chatContainer.appendChild(el);
        this.#scrollToBottom();
    }

    #createMessageElement(type, text) {
        const wrapper = document.createElement('div');
        wrapper.className = `ai-message ai-message-${type}`;

        const bubble = document.createElement('div');
        bubble.className = `ai-bubble ai-bubble-${type}`;

        // Simple markdown-like formatting
        const formatted = text
            .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
            .replace(/\*(.*?)\*/g, '<em>$1</em>')
            .replace(/`(.*?)`/g, '<code>$1</code>')
            .replace(/\n/g, '<br>')
            .replace(/•/g, '&bull;');

        bubble.innerHTML = formatted;
        wrapper.appendChild(bubble);
        return wrapper;
    }

    #scrollToBottom() {
        if (this.#chatContainer) {
            this.#chatContainer.scrollTop = this.#chatContainer.scrollHeight;
        }
    }

    #setProcessing(processing) {
        this.#isProcessing = processing;
        if (this.#sendBtn) {
            this.#sendBtn.disabled = processing;
        }
        if (this.#inputField) {
            this.#inputField.disabled = processing;
        }
        if (this.#generateBtn) {
            this.#generateBtn.disabled = processing;
        }

        // Show/hide typing indicator
        const typing = document.getElementById('ai-typing-indicator');
        if (typing) {
            typing.style.display = processing ? 'block' : 'none';
        }
    }

    #updateStatus(status) {
        if (!this.#statusBadge) return;

        const statusMap = {
            'idle': { text: 'Waiting', class: 'bg-secondary' },
            'needs-info': { text: 'Needs Info', class: 'bg-warning text-dark' },
            'ready': { text: 'Ready to Generate', class: 'bg-success' },
            'generated': { text: 'Generated', class: 'bg-primary' },
        };

        const s = statusMap[status] || statusMap['idle'];
        this.#statusBadge.className = `badge ${s.class}`;
        this.#statusBadge.textContent = s.text;
    }

    #showGenerateButton() {
        if (this.#generateBtn) {
            this.#generateBtn.style.display = 'inline-block';
        }
    }

    #showProjectPreview(project) {
        if (!this.#projectPreview || !project) return;

        const p = project.project || project;
        const atomics = project.atomic_models || [];

        let html = '<div class="ai-preview-card">';
        html += `<h6><i class="fas fa-project-diagram"></i> Project Preview</h6>`;
        html += `<div class="ai-preview-row"><span>Name:</span> <strong>${p.xml_name || 'N/A'}</strong></div>`;
        html += `<div class="ai-preview-row"><span>Language:</span> <strong>${p.language || 'N/A'}</strong></div>`;
        html += `<div class="ai-preview-row"><span>Simulation:</span> <strong>${p.simulation_type || 'N/A'}</strong></div>`;
        html += `<div class="ai-preview-row"><span>Atomics:</span> <strong>${atomics.length}</strong></div>`;

        if (atomics.length > 0) {
            html += '<div class="ai-preview-atomics mt-2">';
            for (const a of atomics) {
                const inP = (a.input_ports || []).length;
                const outP = (a.output_ports || []).length;
                html += `<span class="badge bg-info me-1">${a.name} (${inP}in/${outP}out)</span>`;
            }
            html += '</div>';
        }

        html += '</div>';
        this.#projectPreview.innerHTML = html;
        this.#projectPreview.style.display = 'block';
    }

    #showOpenProjectButton(data) {
        if (!data.xml_content) return;

        const wrapper = document.createElement('div');
        wrapper.className = 'ai-action-buttons mt-2';

        const openBtn = document.createElement('button');
        openBtn.className = 'btn btn-sm btn-outline-primary me-2';
        openBtn.innerHTML = '<i class="fas fa-folder-open"></i> Open in DevsForge';
        openBtn.addEventListener('click', () => {
            const xmlFileName = (data.files_generated || []).find(f => f.endsWith('.xml')) || 'generated.xml';
            this.#loadXmlInDevsForge(data.xml_content, xmlFileName);
        });

        wrapper.appendChild(openBtn);
        this.#chatContainer.appendChild(wrapper);
        this.#scrollToBottom();
    }

    /**
     * Load the generated XML content into DevsForge's diagram editor.
     * Dispatches a custom 'ai-project-load' event for FileSimulation to handle.
     * @param {string} xmlContent - The generated DevsForge XML string
     * @param {string} fileName - The XML filename to use
     */
    #loadXmlInDevsForge(xmlContent, fileName = 'generated.xml') {
        // Trigger file load in the main application
        if (window.appInstance) {
            try {
                const blob = new Blob([xmlContent], { type: 'application/xml' });
                const file = new File([blob], fileName, { type: 'application/xml' });

                // Dispatch a custom event that FileSimulation can listen to
                const event = new CustomEvent('ai-project-load', { detail: { xmlContent, file, fileName } });
                document.dispatchEvent(event);

                this.#addSystemMessage('Project loaded in DevsForge. Switch to the Modeling view to see it.');
            } catch (e) {
                console.error('Error loading XML:', e);
                this.#addErrorMessage('Could not load project automatically. Please use File > Open.');
            }
        }
    }

    /**
     * Reset the conversation state and start a new session.
     * Clears messages, project data, and UI elements.
     */
    #resetSession() {
        this.#sessionId = 'session_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
        this.#messages = [];
        this.#project = null;
        this.#pendingImages = [];

        if (this.#chatContainer) {
            this.#chatContainer.innerHTML = '';
        }
        if (this.#projectPreview) {
            this.#projectPreview.innerHTML = '';
            this.#projectPreview.style.display = 'none';
        }
        if (this.#generateBtn) {
            this.#generateBtn.style.display = 'none';
        }

        // Clear image preview
        const previewContainer = document.getElementById('ai-image-preview');
        if (previewContainer) {
            previewContainer.innerHTML = '';
            previewContainer.style.display = 'none';
        }

        this.#updateStatus('idle');
        this.#addSystemMessage('New session started. Describe the DEVS simulation you want to create.');
    }

    // ============================================================
    // Public API - used by other modules (Menu.js, Application.js)
    // ============================================================

    /** @returns {string} Current session ID */
    getSessionId() { return this.#sessionId; }
    /** @returns {Object|null} Extracted project schema or null */
    getProject() { return this.#project; }
    /** @returns {boolean} Whether the project is ready for generation */
    isReady() { return this.#project !== null; }
}
