import { Atomic } from "./Atomic.js";

export class CodeGenerator {
    #diagram = null;
    #codeSaveBtn = null;
    #newFileModal = null;
    #overwriteFileModal = null;
    #successModal = null;
    #editImpModal = null;
    #confirmCloseModal = null;
    #confirmResetModal = null;
    #impEditor = null;
    #hasUnsavedChanges = false;
    #originalContent = '';
    #currentMethod = '';

    constructor(diagram) {
        this.#diagram = diagram;
        this.#initializeModals();
        this.#setupEventListeners();
    }

    #initializeModals() {
        this.#newFileModal = new bootstrap.Modal(document.getElementById('newFileModal'));
        this.#overwriteFileModal = new bootstrap.Modal(document.getElementById('overwriteFileModal'));
        this.#successModal = new bootstrap.Modal(document.getElementById('successModal'));
        this.#editImpModal = new bootstrap.Modal(document.getElementById('editImpModal'));
        this.#confirmCloseModal = new bootstrap.Modal(document.getElementById('confirmCloseModal'));
        this.#confirmResetModal = new bootstrap.Modal(document.getElementById('confirmResetModal'));
        this.#codeSaveBtn = document.getElementById('code-save');
    }

    #setupEventListeners() {
        // Setup Save Button Listener
        if (this.#codeSaveBtn) {
            this.#codeSaveBtn.addEventListener('click', this.#handleMainSave.bind(this));
        }

        // Setup Implementation Code Buttons
        const methods = ['deltint', 'deltext', 'lambda'];
        methods.forEach(method => {
            this.#setupImplementationButtons(method);
        });

        // Setup Reset Button Listener
        const resetBtn = document.getElementById('code-reset');
        if (resetBtn) {
            resetBtn.addEventListener('click', this.#handleResetClick.bind(this));
        }

        // Setup Confirm Reset Button Listener
        const confirmResetBtn = document.getElementById('confirm-reset-btn');
        if (confirmResetBtn) {
            confirmResetBtn.addEventListener('click', this.#handleConfirmReset.bind(this));
        }

        // Setup Modal Button Listeners
        this.#setupModalListeners();
    }

    async #handleMainSave(e) {
        e.preventDefault();
        const atomic = this.#diagram.getSelectedAtomic();
        if (!atomic) return;

        const exists = await this.#checkFileExists(atomic.getName());
        
        if (!exists) {
            this.#showNewFileDialog(atomic);
        } else {
            this.#showOverwriteDialog(atomic);
        }
    }

    #setupImplementationButtons(method) {
        const generateBtn = document.getElementById(`generate-imp${method === 'deltint' ? '' : '-' + method}`);
        const editBtn = document.getElementById(`edit-imp${method === 'deltint' ? '' : '-' + method}`);
        
        if (generateBtn) {
            generateBtn.addEventListener('click', async () => {
                const atomic = this.#diagram.getSelectedAtomic();
                if (!atomic) return;
                
                this.#currentMethod = method;
                const exists = await this.#checkFileExists(atomic.getName() + 'Imp');
                
                if (exists) {
                    this.#showImpOverwriteDialog(atomic);
                } else {
                    await this.#generateNewImpFile(atomic);
                }
            });
        }

        if (editBtn) {
            editBtn.addEventListener('click', async () => {
                const atomic = this.#diagram.getSelectedAtomic();
                if (!atomic) return;
                
                this.#currentMethod = method;
                const exists = await this.#checkImpFileExists(atomic.getName());
                
                if (!exists) {
                    const language = atomic.getCodeLanguage();
                    const fileExtension = language === 'Python' ? '.py' : '.java';
                    const fileName = language === 'Python' ? 
                        `${this.#convertClassNameToSnakeCase(atomic.getName())}_imp${fileExtension}` : 
                        `${atomic.getName()}Imp${fileExtension}`;
                    this.#showErrorMessage(`The implementation file ${fileName} does not exist, you must generate it first.`);
                    return;
                }
                
                try {
                    const content = await this.#readImpFile(atomic.getName());
                    if (content !== null) {
                        this.#initImpEditor(content);
                        this.#editImpModal.show();
                    }
                } catch (error) {
                    console.error('Error loading implementation file:', error);
                    this.#showErrorMessage('Error loading implementation file');
                }
            });
        }
    }

    #setupModalListeners() {
        document.getElementById('save-imp-btn')?.addEventListener('click', 
            this.#handleImpSave.bind(this));

        document.getElementById('close-imp-btn')?.addEventListener('click', 
            this.#handleImpClose.bind(this));

        document.getElementById('cancel-close-btn')?.addEventListener('click', 
            () => {
                this.#confirmCloseModal.hide();
                this.#editImpModal.show();
            });

        document.getElementById('confirm-close-btn')?.addEventListener('click', 
            () => {
                this.#confirmCloseModal.hide();
                this.#hasUnsavedChanges = false;
                this.#editImpModal.hide();
            });

        document.getElementById('save-close-btn')?.addEventListener('click', 
            this.#handleSaveAndClose.bind(this));
    }

    #handleResetClick() {
        this.#confirmResetModal.show();
    }

    #handleConfirmReset() {
        const atomic = this.#diagram.getSelectedAtomic();
        if (!atomic) return;

        // Reinicializar los editores con el código original
        const parts = ['libraries', 'attributes', 'constructor', 'initialize', 'exit'];
        const editors = this.#diagram.getCodeEditors();
        
        for (const part of parts) {
            const declareId = `${part}-declare`;
            if (editors[declareId]) {
                const originalDeclare = atomic.getCode(part, 'declare') || '';
                editors[declareId].setValue(originalDeclare);
            }
            if (part !== 'attributes' && part !== 'libraries') {
                const bodyId = `${part}-body`;
                if (editors[bodyId]) {
                    const originalBody = atomic.getCode(part, 'body') || '';
                    editors[bodyId].setValue(originalBody);
                }
            }
        }

        // Refrescar los editores
        Object.values(editors).forEach(editor => {
            setTimeout(() => editor.refresh(), 10);
        });

        // Ocultar el modal de confirmación
        this.#confirmResetModal.hide();

        // Mostrar mensaje de éxito
        this.#showSuccessMessage('Code parts have been reset to their original state.');
    }

    // File Operations
    #convertClassNameToSnakeCase(className) {
        // Convert PascalCase/camelCase to snake_case for Python file names
        return className.replace(/([A-Z])/g, '_$1').toLowerCase().replace(/^_/, '');
    }

    async #checkFileExists(modelName) {
        try {
            const atomic = this.#diagram.getSelectedAtomic();
            const language = atomic.getCodeLanguage();
            const fileExtension = language === 'Python' ? '.py' : '.java';
            const fileName = language === 'Python' ? 
                `${this.#convertClassNameToSnakeCase(modelName)}${fileExtension}` : 
                `${modelName}${fileExtension}`;
                
            const response = await fetch('structure_check_file', {
                method: 'POST',
                headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                body: `filename=${fileName}`
            });
            const data = await response.json();
            return data.exists;
        } catch (error) {
            console.error('Error checking file:', error);
            return false;
        }
    }
    
    async #checkImpFileExists(modelName) {
        try {
            const atomic = this.#diagram.getSelectedAtomic();
            const language = atomic.getCodeLanguage();
            const fileExtension = language === 'Python' ? '.py' : '.java';
            const fileName = language === 'Python' ? 
                `${this.#convertClassNameToSnakeCase(modelName)}_imp${fileExtension}` : 
                `${modelName}Imp${fileExtension}`;
                
            const response = await fetch('structure_check_file', {
                method: 'POST',
                headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                body: `filename=${fileName}`
            });
            const data = await response.json();
            return data.exists;
        } catch (error) {
            console.error('Error checking implementation file:', error);
            return false;
        }
    }

    async #saveFile(modelName, content, isImp = false) {
        try {
            const atomic = this.#diagram.getSelectedAtomic();
            const language = atomic.getCodeLanguage();
            const fileExtension = language === 'Python' ? '.py' : '.java';
            const filename = isImp ? 
                (language === 'Python' ? `${this.#convertClassNameToSnakeCase(modelName)}_imp${fileExtension}` : `${modelName}Imp${fileExtension}`) : 
                (language === 'Python' ? `${this.#convertClassNameToSnakeCase(modelName)}${fileExtension}` : `${modelName}${fileExtension}`);
            
            const response = await fetch('structure_save_file', {
                method: 'POST',
                headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                body: `filename=${encodeURIComponent(filename)}&content=${encodeURIComponent(content)}`
            });
            
            if (!response.ok) {
                throw new Error(`HTTP error! status: ${response.status}`);
            }
            
            const data = await response.json();
            
            if (!data.success) {
                console.error('Save failed:', data.error);
            }
            
            return data.success;
        } catch (error) {
            console.error('Error saving file:', error);
            return false;
        }
    }

    async #readImpFile(modelName) {
        try {
            const atomic = this.#diagram.getSelectedAtomic();
            const language = atomic.getCodeLanguage();
            const fileExtension = language === 'Python' ? '.py' : '.java';
            const filename = language === 'Python' ? 
                `${this.#convertClassNameToSnakeCase(modelName)}_imp${fileExtension}` : 
                `${modelName}Imp${fileExtension}`;
            
            const response = await fetch('structure_read_file', {
                method: 'POST',
                headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                body: `filename=${encodeURIComponent(filename)}`
            });
            
            if (!response.ok) {
                throw new Error(`HTTP error! status: ${response.status}`);
            }
            
            const data = await response.json();
            
            if (data.success) {
                return data.content;
            } else {
                console.error('Read failed:', data.error);
                return null;
            }
        } catch (error) {
            console.error('Error reading file:', error);
            return null;
        }
    }

    #initImpEditor(content) {
        if (!content) {
            console.error('No content provided for implementation editor');
            return;
        }

        const editorElement = document.getElementById('imp-editor');
        if (!editorElement) {
            console.error('Implementation editor element not found');
            return;
        }

        // Destruir editor existente si hay uno
        if (this.#impEditor) {
            const wrapper = this.#impEditor.getWrapperElement();
            if (wrapper && wrapper.parentNode) {
                wrapper.parentNode.removeChild(wrapper);
            }
            this.#impEditor = null;
        }

        // Limpiar el contenedor
        editorElement.innerHTML = '';

        // Determinar el modo basado en el lenguaje
        const atomic = this.#diagram.getSelectedAtomic();
        const language = atomic ? atomic.getCodeLanguage() : 'Java';
        const mode = language === 'Python' ? 'python' : 'text/x-java';

        // Crear el editor
        this.#impEditor = CodeMirror(editorElement, {
            value: content,
            mode: mode,
            lineNumbers: true,
            theme: 'default',
            viewportMargin: Infinity,
            lineWrapping: false, // Deshabilitar el ajuste de línea para permitir el scroll horizontal
            autofocus: true,
            scrollbarStyle: 'native',
            indentUnit: 4
        });

        this.#impEditor.on('change', () => {
            this.#hasUnsavedChanges = this.#impEditor.getValue() !== this.#originalContent;
        });

        this.#originalContent = content;
        this.#hasUnsavedChanges = false;

        // Actualizar título del modal con nombre del archivo
        const selectedAtomic = this.#diagram.getSelectedAtomic();
        if (selectedAtomic) {
            const language = selectedAtomic.getCodeLanguage();
            const fileExtension = language === 'Python' ? '.py' : '.java';
            const fileName = language === 'Python' ? 
                `${this.#convertClassNameToSnakeCase(selectedAtomic.getName())}_imp${fileExtension}` : 
                `${selectedAtomic.getName()}Imp${fileExtension}`;
            document.getElementById('editImpModalLabel').textContent = `Edit Implementation File - ${fileName}`;
        }

        // Configurar el botón de copiar
        const copyBtn = document.getElementById('copyCodeImpBtn');
        if (copyBtn) {
            // Remover listener anterior si existe
            copyBtn.replaceWith(copyBtn.cloneNode(true));
            const newCopyBtn = document.getElementById('copyCodeImpBtn');
            
            newCopyBtn.onclick = () => {
                const text = this.#impEditor.getValue();
                navigator.clipboard.writeText(text).then(() => {
                    // Cambiar temporalmente el texto del botón
                    const originalText = newCopyBtn.textContent;
                    newCopyBtn.textContent = 'Copied!';
                    newCopyBtn.classList.remove('btn-outline-secondary');
                    newCopyBtn.classList.add('btn-success');
                    
                    setTimeout(() => {
                        newCopyBtn.textContent = originalText;
                        newCopyBtn.classList.remove('btn-success');
                        newCopyBtn.classList.add('btn-outline-secondary');
                    }, 1500);
                }).catch(err => {
                    console.error('Error copying to clipboard:', err);
                });
            };
        }

        // Asegurar que el editor se refresque cuando el modal se muestre
        this.#editImpModal._element.addEventListener('shown.bs.modal', () => {
            if (this.#impEditor) {
                this.#impEditor.refresh();
                this.#impEditor.focus();
            }
        }, { once: true });
    }

    #cleanupEditor() {
        if (this.#impEditor) {
            const editorElement = document.getElementById('imp-editor');
            if (editorElement) {
                const wrapper = this.#impEditor.getWrapperElement();
                if (wrapper && wrapper.parentNode) {
                    wrapper.parentNode.removeChild(wrapper);
                }
                editorElement.innerHTML = '';
            }
            this.#impEditor = null;
        }
        this.#hasUnsavedChanges = false;
        this.#originalContent = '';
    }

    // Dialog Management
    #showNewFileDialog(atomic) {
        const language = atomic.getCodeLanguage();
        const fileExtension = language === 'Python' ? '.py' : '.java';
        const fileName = language === 'Python' ? 
            `${this.#convertClassNameToSnakeCase(atomic.getName())}${fileExtension}` : 
            `${atomic.getName()}${fileExtension}`;
        
        document.getElementById('new-file-message').textContent = 
            `The ${language} file ${fileName} does not exist, Are you sure you want to save the changes to the ${fileName} file?`;
        
        const confirmBtn = document.getElementById('confirm-new-file-btn');
        if (confirmBtn) {
            confirmBtn.onclick = async () => {
                await this.#saveMainFile(atomic);
            };
        }
        
        this.#newFileModal.show();
    }

    #showOverwriteDialog(atomic) {
        const language = atomic.getCodeLanguage();
        const fileExtension = language === 'Python' ? '.py' : '.java';
        const fileName = language === 'Python' ? 
            `${this.#convertClassNameToSnakeCase(atomic.getName())}${fileExtension}` : 
            `${atomic.getName()}${fileExtension}`;
            
        document.getElementById('overwrite-file-message').textContent = 
            `The ${language} file ${fileName} already exists. Are you sure you want to save your changes and overwrite the ${fileName} file?`;
        
        const confirmBtn = document.getElementById('confirm-overwrite-file-btn');
        if (confirmBtn) {
            confirmBtn.onclick = async () => {
                await this.#saveMainFile(atomic);
            };
        }
        
        this.#overwriteFileModal.show();
    }

    #showImpOverwriteDialog(atomic) {
        const language = atomic.getCodeLanguage();
        const fileExtension = language === 'Python' ? '.py' : '.java';
        const fileName = language === 'Python' ? 
            `${this.#convertClassNameToSnakeCase(atomic.getName())}_imp${fileExtension}` : 
            `${atomic.getName()}Imp${fileExtension}`;
            
        document.getElementById('overwrite-message').textContent = 
            `The ${fileName} implementation file already exists, do you want to overwrite it with a new one?`;
        
        const confirmBtn = document.getElementById('confirm-overwrite-btn');
        if (confirmBtn) {
            confirmBtn.onclick = async () => {
                document.getElementById('confirmOverwriteModal').querySelector('.btn-close').click();
                await this.#generateNewImpFile(atomic);
            };
        }
        
        new bootstrap.Modal(document.getElementById('confirmOverwriteModal')).show();
    }

    #showErrorMessage(message) {
        const messageModal = new bootstrap.Modal(document.getElementById('messageModal'));
        document.getElementById('messageModalLabel').textContent = 'Error';
        document.getElementById('messageModalBody').textContent = message;
        messageModal.show();
    }

    #showSuccessMessage(message) {
        document.getElementById('success-message').textContent = message;
        this.#successModal.show();
    }

    // File Save Operations
    async #saveMainFile(atomic) {
        // Actualizar el código antes de guardarlo
        const parts = Atomic.codeParts;
        const editors = this.#diagram.getCodeEditors();
        
        for (const part of parts) {
            const declareId = `${part}-declare`;
            if (editors[declareId]) {
                const declareValue = editors[declareId].getValue();
                atomic.setCode(part, 'declare', declareValue);
            }
            if (part !== 'attributes' && part !== 'libraries') {
                const bodyId = `${part}-body`;
                if (editors[bodyId]) {
                    const bodyValue = editors[bodyId].getValue();
                    atomic.setCode(part, 'body', bodyValue);
                }
            }
        }
        
        const code = atomic.generateCode();
        atomic.setCodeGenerated(code);

        // Guardar el archivo
        const language = atomic.getCodeLanguage();
        const fileExtension = language === 'Python' ? '.py' : '.java';
        const fileName = language === 'Python' ? 
            `${this.#convertClassNameToSnakeCase(atomic.getName())}${fileExtension}` : 
            `${atomic.getName()}${fileExtension}`;
            
        const saved = await this.#saveFile(atomic.getName(), code);
        if (saved) {
            if (this.#newFileModal._isShown) this.#newFileModal.hide();
            if (this.#overwriteFileModal._isShown) this.#overwriteFileModal.hide();
            this.#showSuccessMessage(`The file ${fileName} has been saved successfully.`);

            // Esperar a que se cierre el modal de éxito
            await new Promise(resolve => {
                this.#successModal._element.addEventListener('hidden.bs.modal', () => {
                    resolve();
                }, { once: true });
            });

            // Mostrar el código generado
            this.#diagram.viewGeneratedCode(atomic);
        }
    }

    async #generateNewImpFile(atomic) {
        const language = atomic.getCodeLanguage();
        const content = this.#generateImpContent(atomic.getName(), language);
        const saved = await this.#saveFile(atomic.getName(), content, true);
        
        if (saved) {
            const fileExtension = language === 'Python' ? '.py' : '.java';
            const fileName = language === 'Python' ? 
                `${this.#convertClassNameToSnakeCase(atomic.getName())}_imp${fileExtension}` : 
                `${atomic.getName()}Imp${fileExtension}`;
            
            this.#showSuccessMessage(`The ${fileName} implementation file has been generated`);
        }
    }

    #generateImpContent(modelName, language = 'Java') {
        if (language === 'Python') {
            const className = modelName + 'Imp';
            const paramName = modelName.toLowerCase();
            return `class ${className}:
    def __init__(self):
        pass
    
    def deltint(self, ${paramName}):
        pass

    def deltext(self, e, ${paramName}):
        pass

    def lambdaf(self, ${paramName}):
        pass
`;
        } else {
            return `public class ${modelName}Imp {

    public ${modelName}Imp() {
    }

    public void deltint(${modelName} ${modelName.toLowerCase()}) {
    }

    public void deltext(double e, ${modelName} ${modelName.toLowerCase()}) {
    }

    public void lambda(${modelName} ${modelName.toLowerCase()}) {
    }
}`;
        }
    }

    // Event Handlers
    async #handleImpSave() {
        const atomic = this.#diagram.getSelectedAtomic();
        if (!atomic || !this.#impEditor) return;

        const content = this.#impEditor.getValue();
        const saved = await this.#saveFile(atomic.getName(), content, true);
        
        if (saved) {
            this.#originalContent = content;
            this.#hasUnsavedChanges = false;
            const saveMessage = document.getElementById('save-message');
            saveMessage.style.display = 'block';
            setTimeout(() => saveMessage.style.display = 'none', 3000);
        }
    }

    #handleImpClose() {
        if (this.#hasUnsavedChanges) {
            this.#editImpModal.hide();
            this.#confirmCloseModal.show();
        } else {
            this.#cleanupEditor();
            this.#editImpModal.hide();
        }
    }

    async #handleSaveAndClose() {
        const atomic = this.#diagram.getSelectedAtomic();
        if (!atomic || !this.#impEditor) return;

        const content = this.#impEditor.getValue();
        const saved = await this.#saveFile(atomic.getName(), content, true);
        
        if (saved) {
            this.#hasUnsavedChanges = false;
            this.#confirmCloseModal.hide();
            this.#editImpModal.hide();
            this.#cleanupEditor();
        }
    }

    // Método auxiliar para actualizar y generar código
    async #triggerRealSave() {
        const atomic = this.#diagram.getSelectedAtomic();
        if (!atomic) return;

        // Actualizar código desde los editores
        const parts = Atomic.codeParts;
        const editors = this.#diagram.getCodeEditors();
        
        for (const part of parts) {
            const declareId = `${part}-declare`;
            if (editors[declareId]) {
                const declareValue = editors[declareId].getValue();
                atomic.setCode(part, 'declare', declareValue);
            }
            if (part !== 'attributes' && part !== 'libraries') {
                const bodyId = `${part}-body`;
                if (editors[bodyId]) {
                    const bodyValue = editors[bodyId].getValue();
                    atomic.setCode(part, 'body', bodyValue);
                }
            }
        }

        // Generar el código actualizado
        atomic.setCodeGenerated(atomic.generateCode());
    }

    // Función para obtener el código generado
    async #getGeneratedCode() {
        // Primero disparar el evento real-save para actualizar el código
        await this.#triggerRealSave();
        
        const atomic = this.#diagram.getSelectedAtomic();
        if (!atomic) return null;

        // Mostrar el código generado
        this.#diagram.viewGeneratedCode(atomic);
        
        // Esperar un momento para que se actualice el código
        await new Promise(resolve => setTimeout(resolve, 100));
        
        // Obtener el código del viewer
        const codeElement = document.getElementById('generated-code');
        if (codeElement && codeElement.querySelector('.CodeMirror')) {
            return codeElement.querySelector('.CodeMirror').CodeMirror.getValue();
        }
        return null;
    }

    // Método para manejar el Reset
    #handleReset() {
        const atomic = this.#diagram.getSelectedAtomic();
        if (!atomic) return;

        // Reinicializar los editores con el código original
        const parts = Atomic.codeParts;
        const editors = this.#diagram.getCodeEditors();
        
        for (const part of parts) {
            const declareId = `${part}-declare`;
            if (editors[declareId]) {
                const originalDeclare = atomic.getCode(part, 'declare') || '';
                editors[declareId].setValue(originalDeclare);
            }
            if (part !== 'attributes') {
                const bodyId = `${part}-body`;
                if (editors[bodyId]) {
                    const originalBody = atomic.getCode(part, 'body') || '';
                    editors[bodyId].setValue(originalBody);
                }
            }
        }

        // Refrescar los editores
        Object.values(editors).forEach(editor => {
            setTimeout(() => editor.refresh(), 10);
        });
    }
}