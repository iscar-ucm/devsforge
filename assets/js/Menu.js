class Menu {
    constructor() {
        this.init();
    }

    /**
     * Initializes menu event listeners
     */
    init() {
        this.setupRunMenuItem();
    }

    /**
     * Sets up event listener for 'Run' menu item
     */
    setupRunMenuItem() {
        const runMenuItem = document.getElementById('run-menu-item');
        if (runMenuItem) {
            runMenuItem.addEventListener('click', (e) => {
                e.preventDefault();
                this.handleRunMenuClick();
            });
        }
        
        // Setup AI Assistant button
        this.setupAiAssistantButton();
        
        // Setup help menu items
        this.setupHelpMenuItems();
    }

    /**
     * Sets up event listener for AI Assistant button in navbar
     */
    setupAiAssistantButton() {
        const aiBtn = document.getElementById('aiAssistantBtn');
        if (aiBtn) {
            aiBtn.addEventListener('click', (e) => {
                e.preventDefault();
                this.activateAiTab();
            });
        }
    }

    /**
     * Activates the AI Project tab
     */
    activateAiTab() {
        const aiTab = document.getElementById('ai-tab');
        if (aiTab) {
            const tabTrigger = new bootstrap.Tab(aiTab);
            tabTrigger.show();
        }
    }
    
    /**
     * Sets up event listeners for Help menu elements
     */
    setupHelpMenuItems() {
        const helpModelingItem = document.getElementById('helpModelingItem');
        const helpSimulationItem = document.getElementById('helpSimulationItem');
        
        if (helpModelingItem) {
            helpModelingItem.addEventListener('click', (e) => {
                e.preventDefault();
                this.showHelpModal('modeling');
            });
        }
        
        if (helpSimulationItem) {
            helpSimulationItem.addEventListener('click', (e) => {
                e.preventDefault();
                this.showHelpModal('simulation');
            });
        }
    }

    /**
     * Handles click on 'Run' menu
     */
    handleRunMenuClick() {
        // Activate Run tab
        this.activateRunTab();
        
        // Close dropdown menu
        this.closeRunDropdown();
    }

    /**
     * Activates 'Run' tab
     */
    activateRunTab() {
        const runTab = document.getElementById('run-tab');
        if (runTab) {
            // Use Bootstrap Tab API to activate tab
            const tabTrigger = new bootstrap.Tab(runTab);
            tabTrigger.show();
        }
    }

    /**
     * Closes 'Simulation' menu dropdown
     */
    closeRunDropdown() {
        const runMenuItem = document.getElementById('run-menu-item');
        const dropdownMenu = runMenuItem?.closest('.dropdown-menu');
        const dropdownToggle = document.getElementById('runDropdown');
        
        if (dropdownToggle && dropdownMenu) {
            // Use Bootstrap Dropdown API to close
            const dropdown = bootstrap.Dropdown.getInstance(dropdownToggle);
            if (dropdown) {
                dropdown.hide();
            }
        }
    }

    /**
     * Shows help modal with corresponding content
     */
    async showHelpModal(type) {
        const helpModal = document.getElementById('helpModal');
        const helpModalLabel = document.getElementById('helpModalLabel');
        const helpModalBody = document.getElementById('helpModalBody');
        
        if (!helpModal || !helpModalLabel || !helpModalBody) {
            console.error('Help modal elements not found');
            return;
        }
        
        // Close any open dropdown
        this.closeHelpDropdown();
        
        try {
            // Load help content using route system
            const response = await fetch(`help_about_${type}`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/x-www-form-urlencoded',
                },
                body: ''
            });
            
            if (!response.ok) {
                throw new Error(`HTTP error! status: ${response.status}`);
            }
            
            const data = await response.json();
            
            if (data.success) {
                helpModalBody.innerHTML = data.content;
                helpModalLabel.textContent = data.title;
            } else {
                throw new Error(data.error || 'Unknown error loading help content');
            }
            
            // Show modal
            const modal = new bootstrap.Modal(helpModal);
            modal.show();
            
        } catch (error) {
            console.error('Error loading help content:', error);
            helpModalBody.innerHTML = '<div class="alert alert-danger">Error loading help content. Please try again.</div>';
            
            const modal = new bootstrap.Modal(helpModal);
            modal.show();
        }
    }
    
    /**
     * Closes Help menu dropdown
     */
    closeHelpDropdown() {
        const helpDropdown = document.getElementById('helpDropdown');
        if (helpDropdown) {
            const dropdown = bootstrap.Dropdown.getInstance(helpDropdown);
            if (dropdown) {
                dropdown.hide();
            }
        }
    }
    
    /**
     * Public method to programmatically activate Run tab
     * Useful for calling from other modules
     */
    static activateRunTab() {
        const runTab = document.getElementById('run-tab');
        if (runTab) {
            const tabTrigger = new bootstrap.Tab(runTab);
            tabTrigger.show();
        }
    }
    
    /**
     * Static method to show help modal from external scripts
     */
    static showHelpModal(type) {
        if (window.menuHandler && window.menuHandler instanceof Menu) {
            window.menuHandler.showHelpModal(type);
        }
    }
}

// Initialize menu when DOM is ready
document.addEventListener('DOMContentLoaded', function() {
    window.menuHandler = new Menu();
});

// Export for use as module if needed
if (typeof module !== 'undefined' && module.exports) {
    module.exports = Menu;
}