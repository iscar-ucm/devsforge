import { Atomic } from "./Atomic.js";

export class CodeGenerator {
    #diagram = null;
    #codeSaveBtn = null;
    #newFileModal = null;
    #overwriteFileModal = null;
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

    // Helper methods for language-specific handling
    #getFileExtension(language) {
        if (language === 'Python') return '.py';
        if (language === 'Rust' || language === 'Rust No-Std') return '.rs';
        return '.java';
    }

    #getEditorMode(language) {
        if (language === 'Python') return 'python';
        if (language === 'Rust' || language === 'Rust No-Std') return 'rust';
        return 'text/x-java';
    }

    #getFileName(atomicName, language, isImplementation = false) {
        if (language === 'Python' || language === 'Rust' || language === 'Rust No-Std') {
            const snakeName = this.#convertClassNameToSnakeCase(atomicName);
            return isImplementation ? `${snakeName}_imp` : snakeName;
        }
        return isImplementation ? `${atomicName}Imp` : atomicName;
    }

    #initializeModals() {
        // Do not initialize the modals here; they are initialized lazily
        // We only keep references to the elements
        this.#codeSaveBtn = document.getElementById('code-save');
    }

    // Helper methods to get modal instances only when needed
    #getNewFileModal() {
        if (!this.#newFileModal) {
            const element = document.getElementById('newFileModal');
            if (element) {
                this.#newFileModal = new bootstrap.Modal(element);
            }
        }
        return this.#newFileModal;
    }

    #getOverwriteFileModal() {
        if (!this.#overwriteFileModal) {
            const element = document.getElementById('overwriteFileModal');
            if (element) {
                this.#overwriteFileModal = new bootstrap.Modal(element);
            }
        }
        return this.#overwriteFileModal;
    }

    #getEditImpModal() {
        if (!this.#editImpModal) {
            const element = document.getElementById('editImpModal');
            if (element) {
                this.#editImpModal = new bootstrap.Modal(element);
            }
        }
        return this.#editImpModal;
    }

    #getConfirmCloseModal() {
        if (!this.#confirmCloseModal) {
            const element = document.getElementById('confirmCloseModal');
            if (element) {
                this.#confirmCloseModal = new bootstrap.Modal(element);
            }
        }
        return this.#confirmCloseModal;
    }

    #getConfirmResetModal() {
        if (!this.#confirmResetModal) {
            const element = document.getElementById('confirmResetModal');
            if (element) {
                this.#confirmResetModal = new bootstrap.Modal(element);
            }
        }
        return this.#confirmResetModal;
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
                    const fileExtension = this.#getFileExtension(language);
                    const baseFileName = this.#getFileName(atomic.getName(), language, true);
                    const fileName = `${baseFileName}${fileExtension}`;
                    this.#showErrorMessage(`The implementation file ${fileName} does not exist, you must generate it first.`);
                    return;
                }
                
                try {
                    const content = await this.#readImpFile(atomic.getName());
                    if (content !== null) {
                        this.#initImpEditor(content);
                        this.#getEditImpModal()?.show();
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
                this.#getConfirmCloseModal()?.hide();
                this.#getEditImpModal()?.show();
            });

        document.getElementById('confirm-close-btn')?.addEventListener('click', 
            () => {
                this.#getConfirmCloseModal()?.hide();
                this.#hasUnsavedChanges = false;
                this.#getEditImpModal()?.hide();
            });

        document.getElementById('save-close-btn')?.addEventListener('click', 
            this.#handleSaveAndClose.bind(this));

        // Listener for new file confirmation button
        document.getElementById('confirm-new-file-btn')?.addEventListener('click', 
            async () => {
                const atomic = this.#diagram.getSelectedAtomic();
                if (!atomic) return;
                
                this.#getNewFileModal()?.hide();
                await this.#saveMainFile(atomic);
            });

        // Listener for overwrite confirmation button
        document.getElementById('confirm-overwrite-file-btn')?.addEventListener('click', 
            async () => {
                const atomic = this.#diagram.getSelectedAtomic();
                if (!atomic) return;
                
                this.#getOverwriteFileModal()?.hide();
                await this.#saveMainFile(atomic);
            });
    }

    #handleResetClick() {
        this.#getConfirmResetModal()?.show();
    }

    #handleConfirmReset() {
        const atomic = this.#diagram.getSelectedAtomic();
        if (!atomic) return;

        // Reinitialize editors with original code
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

        // Refresh the editors
        Object.values(editors).forEach(editor => {
            setTimeout(() => editor.refresh(), 10);
        });

        // Hide confirmation modal
        this.#getConfirmResetModal()?.hide();

        // Show success message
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
            const fileExtension = this.#getFileExtension(language);
            const baseFileName = this.#getFileName(modelName, language, false);
            let fileName = `${baseFileName}${fileExtension}`;
            
            // For Rust, check files in src/ subdirectory
            if (language === 'Rust' || language === 'Rust No-Std') {
                fileName = `src/${fileName}`;
            }
            
            // Get the project folder
            const subfolder = this.#diagram.getProjectCodeFolder();
                
            const response = await fetch('structure_check_file', {
                method: 'POST',
                headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                body: `filename=${fileName}&subfolder=${encodeURIComponent(subfolder)}`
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
            const fileExtension = this.#getFileExtension(language);
            const baseFileName = this.#getFileName(modelName, language, true);
            let fileName = `${baseFileName}${fileExtension}`;
            
            // For Rust, check files in src/ subdirectory
            if (language === 'Rust' || language === 'Rust No-Std') {
                fileName = `src/${fileName}`;
            }
            
            // Get the project folder
            const subfolder = this.#diagram.getProjectCodeFolder();
                
            const response = await fetch('structure_check_file', {
                method: 'POST',
                headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                body: `filename=${fileName}&subfolder=${encodeURIComponent(subfolder)}`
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
            const fileExtension = this.#getFileExtension(language);
            const baseFileName = this.#getFileName(modelName, language, isImp);
            let filename = `${baseFileName}${fileExtension}`;
            
            // For Rust, save files in src/ subdirectory
            if (language === 'Rust' || language === 'Rust No-Std') {
                filename = `src/${filename}`;
            }
            
            // Get the project folder
            const subfolder = this.#diagram.getProjectCodeFolder();
            
            const response = await fetch('structure_save_file', {
                method: 'POST',
                headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                body: `filename=${encodeURIComponent(filename)}&content=${encodeURIComponent(content)}&subfolder=${encodeURIComponent(subfolder)}`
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
            const fileExtension = this.#getFileExtension(language);
            const baseFileName = this.#getFileName(modelName, language, true);
            let filename = `${baseFileName}${fileExtension}`;
            
            // For Rust, read files from src/ subdirectory
            if (language === 'Rust' || language === 'Rust No-Std') {
                filename = `src/${filename}`;
            }
            
            // Get the project folder
            const subfolder = this.#diagram.getProjectCodeFolder();
            
            const response = await fetch('structure_read_file', {
                method: 'POST',
                headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                body: `filename=${encodeURIComponent(filename)}&subfolder=${encodeURIComponent(subfolder)}`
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

        // Destroy the existing editor if there is one
        if (this.#impEditor) {
            const wrapper = this.#impEditor.getWrapperElement();
            if (wrapper && wrapper.parentNode) {
                wrapper.parentNode.removeChild(wrapper);
            }
            this.#impEditor = null;
        }

        // Clear the container
        while (editorElement.firstChild) {
            editorElement.removeChild(editorElement.firstChild);
        }

        // Determine the mode based on the language
        const atomic = this.#diagram.getSelectedAtomic();
        const language = atomic ? atomic.getCodeLanguage() : 'Java';
        const mode = this.#getEditorMode(language);

        // Create the editor with the same options as in RunSimulation
        this.#impEditor = CodeMirror(editorElement, {
            value: content,
            mode: mode,
            theme: 'default',
            lineNumbers: true,
            matchBrackets: true,
            autoCloseBrackets: true,
            indentUnit: 4,
            tabSize: 4,
            indentWithTabs: false,
            lineWrapping: false,
            scrollbarStyle: 'native',
            viewportMargin: Infinity,
            readOnly: false
        });

        this.#impEditor.on('change', () => {
            this.#hasUnsavedChanges = this.#impEditor.getValue() !== this.#originalContent;
        });

        this.#originalContent = content;
        this.#hasUnsavedChanges = false;

        // Update modal title with file name
        const selectedAtomic = this.#diagram.getSelectedAtomic();
        if (selectedAtomic) {
            const lang = selectedAtomic.getCodeLanguage();
            const fileExtension = this.#getFileExtension(lang);
            const baseFileName = this.#getFileName(selectedAtomic.getName(), lang, true);
            const fileName = `${baseFileName}${fileExtension}`;
            document.getElementById('editImpModalLabel').textContent = `Edit: ${fileName}`;
        }

        // Configure copy button
        const copyBtn = document.getElementById('copyCodeImpBtn');
        if (copyBtn) {
            // Remove previous listener if exists
            copyBtn.replaceWith(copyBtn.cloneNode(true));
            const newCopyBtn = document.getElementById('copyCodeImpBtn');
            
            newCopyBtn.onclick = () => {
                const text = this.#impEditor.getValue();
                navigator.clipboard.writeText(text).then(() => {
                    // Temporarily change button text
                    const originalText = newCopyBtn.textContent;
                    newCopyBtn.textContent = 'Copied!';
                    newCopyBtn.classList.remove('btn-primary');
                    newCopyBtn.classList.add('btn-success');
                    
                    setTimeout(() => {
                        newCopyBtn.textContent = originalText;
                        newCopyBtn.classList.remove('btn-success');
                        newCopyBtn.classList.add('btn-primary');
                    }, 1500);
                }).catch(err => {
                    console.error('Error copying to clipboard:', err);
                });
            };
        }

        // Make sure the editor refreshes when the modal is shown
        const modalElement = document.getElementById('editImpModal');
        modalElement.addEventListener('shown.bs.modal', () => {
            if (this.#impEditor) {
                this.#impEditor.refresh();
                this.#impEditor.setSize('100%', '100%');
                this.#impEditor.focus();
                this.#impEditor.setCursor(0, 0);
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
        const fileExtension = this.#getFileExtension(language);
        const baseFileName = this.#getFileName(atomic.getName(), language, false);
        const fileName = `${baseFileName}${fileExtension}`;
        
        document.getElementById('new-file-message').textContent = 
            `The ${language} file ${fileName} does not exist, Are you sure you want to save the changes to the ${fileName} file?`;
        
        this.#getNewFileModal()?.show();
    }

    #showOverwriteDialog(atomic) {
        const language = atomic.getCodeLanguage();
        const fileExtension = this.#getFileExtension(language);
        const baseFileName = this.#getFileName(atomic.getName(), language, false);
        const fileName = `${baseFileName}${fileExtension}`;
            
        document.getElementById('overwrite-file-message').textContent = 
            `The ${language} file ${fileName} already exists. Are you sure you want to save your changes and overwrite the ${fileName} file?`;
        
        this.#getOverwriteFileModal()?.show();
    }

    #showImpOverwriteDialog(atomic) {
        const language = atomic.getCodeLanguage();
        const fileExtension = this.#getFileExtension(language);
        const baseFileName = this.#getFileName(atomic.getName(), language, true);
        const fileName = `${baseFileName}${fileExtension}`;
            
        document.getElementById('overwrite-message').textContent = 
            `The ${fileName} implementation file already exists, do you want to overwrite it with a new one?`;
        
        const modalElement = document.getElementById('confirmOverwriteModal');
        const modalInstance = bootstrap.Modal.getOrCreateInstance(modalElement);
        
        // Remove previous listener by cloning button
        const confirmBtn = document.getElementById('confirm-overwrite-btn');
        if (confirmBtn) {
            const newConfirmBtn = confirmBtn.cloneNode(true);
            confirmBtn.parentNode.replaceChild(newConfirmBtn, confirmBtn);
            
            newConfirmBtn.addEventListener('click', async () => {
                modalInstance.hide();
                
                // Wait for the modal to close completely before continuing
                modalElement.addEventListener('hidden.bs.modal', async () => {
                    await this.#generateNewImpFile(atomic);
                }, { once: true });
            });
        }
        
        modalInstance.show();
    }

    #showErrorMessage(message) {
        const messageModal = bootstrap.Modal.getOrCreateInstance(document.getElementById('messageModal'));
        document.getElementById('messageModalLabel').textContent = 'Error';
        document.getElementById('messageModalBody').textContent = message;
        messageModal.show();
    }

    #showSuccessMessage(message) {
        document.getElementById('success-message').textContent = message;
        const successModal = bootstrap.Modal.getOrCreateInstance(document.getElementById('successModal'));
        successModal.show();
    }

    // File Save Operations
    async #saveMainFile(atomic) {
        // Update code before saving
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

        // Save the file
        const language = atomic.getCodeLanguage();
        const fileExtension = this.#getFileExtension(language);
        const baseFileName = this.#getFileName(atomic.getName(), language, false);
        const fileName = `${baseFileName}${fileExtension}`;
            
        const saved = await this.#saveFile(atomic.getName(), code);
        if (saved) {
            const newFileModal = this.#getNewFileModal();
            const overwriteFileModal = this.#getOverwriteFileModal();
            if (newFileModal && newFileModal._isShown) newFileModal.hide();
            if (overwriteFileModal && overwriteFileModal._isShown) overwriteFileModal.hide();
            this.#showSuccessMessage(`The file ${fileName} has been saved successfully.`);

            // Wait for success modal to close
            const successModalElement = document.getElementById('successModal');
            await new Promise(resolve => {
                successModalElement.addEventListener('hidden.bs.modal', () => {
                    resolve();
                }, { once: true });
            });

            // Show generated code
            this.#diagram.viewGeneratedCode(atomic);
        }
    }

    async #generateNewImpFile(atomic) {
        const language = atomic.getCodeLanguage();
        const content = this.#generateImpContent(atomic.getName(), language);
        const saved = await this.#saveFile(atomic.getName(), content, true);
        
        if (saved) {
            const fileExtension = this.#getFileExtension(language);
            const baseFileName = this.#getFileName(atomic.getName(), language, true);
            const fileName = `${baseFileName}${fileExtension}`;
            
            // Show generated code in read-only mode (without Save button)
            this.#showImpCodeModal(content, fileName, language);
            
            // Show success modal on top of code modal (with delay so Bootstrap handles it correctly)
            setTimeout(() => {
                this.#showSuccessMessage(`The ${fileName} implementation file has been generated`);
            }, 300);
        }
    }

    // Shows implementation code in modal (read-only mode)
    #showImpCodeModal(code, fileName, language) {
        const editorElement = document.getElementById('imp-editor');
        if (!editorElement) {
            console.error('Implementation editor element not found');
            return;
        }

        // Destroy the existing editor if there is one
        if (this.#impEditor) {
            const wrapper = this.#impEditor.getWrapperElement();
            if (wrapper && wrapper.parentNode) {
                wrapper.parentNode.removeChild(wrapper);
            }
            this.#impEditor = null;
        }

        // Clear the container
        while (editorElement.firstChild) {
            editorElement.removeChild(editorElement.firstChild);
        }

        // Determine the mode based on the language
        const mode = this.#getEditorMode(language);

        // Create the editor in read-only mode
        this.#impEditor = CodeMirror(editorElement, {
            value: code,
            mode: mode,
            theme: 'default',
            lineNumbers: true,
            matchBrackets: true,
            indentUnit: 4,
            tabSize: 4,
            lineWrapping: false,
            scrollbarStyle: 'native',
            viewportMargin: Infinity,
            readOnly: true  // Read-only for visualization
        });

        // Update modal title
        document.getElementById('editImpModalLabel').textContent = `Generated: ${fileName}`;

        // Hide Save button (view-only mode)
        const saveBtn = document.getElementById('save-imp-btn');
        if (saveBtn) {
            saveBtn.style.display = 'none';
        }

        // Configure copy button
        const copyBtn = document.getElementById('copyCodeImpBtn');
        if (copyBtn) {
            // Remove previous listener if exists
            copyBtn.replaceWith(copyBtn.cloneNode(true));
            const newCopyBtn = document.getElementById('copyCodeImpBtn');
            
            newCopyBtn.onclick = () => {
                const text = this.#impEditor.getValue();
                navigator.clipboard.writeText(text).then(() => {
                    const originalText = newCopyBtn.textContent;
                    newCopyBtn.textContent = 'Copied!';
                    newCopyBtn.classList.remove('btn-primary');
                    newCopyBtn.classList.add('btn-success');
                    
                    setTimeout(() => {
                        newCopyBtn.textContent = originalText;
                        newCopyBtn.classList.remove('btn-success');
                        newCopyBtn.classList.add('btn-primary');
                    }, 1500);
                }).catch(err => {
                    console.error('Error copying to clipboard:', err);
                });
            };
        }

        // Show modal
        this.#getEditImpModal()?.show();

        // Ensure editor refreshes when modal is shown
        const modalElement = document.getElementById('editImpModal');
        modalElement.addEventListener('shown.bs.modal', () => {
            if (this.#impEditor) {
                this.#impEditor.refresh();
                this.#impEditor.setSize('100%', '100%');
            }
        }, { once: true });

        // Restore Save button visibility when modal closes
        modalElement.addEventListener('hidden.bs.modal', () => {
            if (saveBtn) {
                saveBtn.style.display = '';
            }
        }, { once: true });
    }

    #generateImpContent(modelName, language = 'Java') {
        if (language === 'Python') {
            const className = modelName + 'Imp';
            const paramName = this.#convertClassNameToSnakeCase(modelName);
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
        } else if (language === 'Rust No-Std') {
            const moduleName = this.#convertClassNameToSnakeCase(modelName);
            return `#![allow(unused_variables)]

use super::{${modelName}Input, ${modelName}Output, ${modelName}State};

/// Internal transition: update state after timeout.
pub fn delta_int(state: &mut ${modelName}State) {
    // TODO: Implement delta_int function
    // Update state and set sigma for next internal transition
    // Example: state.sigma = state.period;
}

/// External transition: react to external input.
pub fn delta_ext(state: &mut ${modelName}State, input: &${modelName}Input, e: f64) {
    // TODO: Implement delta_ext function
    // React to external input
    // Example: state.sigma -= e;
}

/// Output function: produce output based on current state.
pub fn lambda(state: &${modelName}State, output: &mut ${modelName}Output) {
    // TODO: Implement lambda function
    // Produce output based on current state
    // Example: output.port_name.add_value(value).unwrap();
}
`;
        } else if (language === 'Rust') {
            const moduleName = this.#convertClassNameToSnakeCase(modelName);
            const paramName = moduleName;
            return `use crate::${moduleName}::${modelName};

pub fn delta_int(${paramName}: &mut ${modelName}) {
    // TODO: Implement delta_int function
    // Example: ${paramName}.sigma = ${paramName}.period;
}

pub fn delta_ext(${paramName}: &mut ${modelName}, e: f64) {
    // TODO: Implement delta_ext function
    // Example: ${paramName}.sigma -= e;
}

pub fn lambda(${paramName}: &${modelName}) {
    // TODO: Implement lambda function
    // Example: unsafe { ${paramName}.output_port.add_value(value) };
}
`;
        } else {
            const paramName = modelName.charAt(0).toLowerCase() + modelName.slice(1);
            return `public class ${modelName}Imp {

    public ${modelName}Imp() {
    }

    public void deltint(${modelName} ${paramName}) {
    }

    public void deltext(double e, ${modelName} ${paramName}) {
    }

    public void lambda(${modelName} ${paramName}) {
    }
}`;
        }
    }

    // Event Handlers
    async #handleImpSave() {
        const atomic = this.#diagram.getSelectedAtomic();
        if (!atomic || !this.#impEditor) return;

        const content = this.#impEditor.getValue();
        const language = atomic.getCodeLanguage();
        const fileExtension = this.#getFileExtension(language);
        const baseFileName = this.#getFileName(atomic.getName(), language, true);
        const fileName = `${baseFileName}${fileExtension}`;
        
        const saved = await this.#saveFile(atomic.getName(), content, true);
        
        if (saved) {
            this.#originalContent = content;
            this.#hasUnsavedChanges = false;
            this.#cleanupEditor();
            
            // Wait for edit modal to close completely before showing success modal
            const modalElement = document.getElementById('editImpModal');
            modalElement.addEventListener('hidden.bs.modal', () => {
                this.#showSuccessMessage(`File "${fileName}" saved successfully.`);
            }, { once: true });
            
            // Close edit modal
            this.#getEditImpModal()?.hide();
        }
    }

    #handleImpClose() {
        if (this.#hasUnsavedChanges) {
            this.#getEditImpModal()?.hide();
            this.#getConfirmCloseModal()?.show();
        } else {
            this.#cleanupEditor();
            this.#getEditImpModal()?.hide();
        }
    }

    async #handleSaveAndClose() {
        const atomic = this.#diagram.getSelectedAtomic();
        if (!atomic || !this.#impEditor) return;

        const content = this.#impEditor.getValue();
        const saved = await this.#saveFile(atomic.getName(), content, true);
        
        if (saved) {
            this.#hasUnsavedChanges = false;
            this.#getConfirmCloseModal()?.hide();
            this.#getEditImpModal()?.hide();
            this.#cleanupEditor();
        }
    }

    // Helper method to update and generate code
    async #triggerRealSave() {
        const atomic = this.#diagram.getSelectedAtomic();
        if (!atomic) return;

        // Update code from editors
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

        // Generate updated code
        atomic.setCodeGenerated(atomic.generateCode());
    }

    // Function to get generated code
    async #getGeneratedCode() {
        // First trigger real-save event to update code
        await this.#triggerRealSave();
        
        const atomic = this.#diagram.getSelectedAtomic();
        if (!atomic) return null;

        // Show generated code
        this.#diagram.viewGeneratedCode(atomic);
        
        // Wait a moment for code to update
        await new Promise(resolve => setTimeout(resolve, 100));
        
        // Get code from viewer
        const codeElement = document.getElementById('generated-code');
        if (codeElement && codeElement.querySelector('.CodeMirror')) {
            return codeElement.querySelector('.CodeMirror').CodeMirror.getValue();
        }
        return null;
    }

    // Method to handle Reset
    #handleReset() {
        const atomic = this.#diagram.getSelectedAtomic();
        if (!atomic) return;

        // Reinitialize editors with original code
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

        // Refresh the editors
        Object.values(editors).forEach(editor => {
            setTimeout(() => editor.refresh(), 10);
        });
    }
}