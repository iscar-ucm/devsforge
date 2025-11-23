class Menu {
    constructor() {
        this.init();
    }

    /**
     * Inicializa los event listeners del menú
     */
    init() {
        this.setupRunMenuItem();
    }

    /**
     * Configura el event listener para el menú item "Run"
     */
    setupRunMenuItem() {
        const runMenuItem = document.getElementById('run-menu-item');
        if (runMenuItem) {
            runMenuItem.addEventListener('click', (e) => {
                e.preventDefault();
                this.handleRunMenuClick();
            });
        }
        
        // Setup help menu items
        this.setupHelpMenuItems();
    }
    
    /**
     * Configura los event listeners para los elementos del menú Help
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
     * Maneja el click en el menú "Run"
     */
    handleRunMenuClick() {
        // Activar la pestaña Run
        this.activateRunTab();
        
        // Cerrar el dropdown menu
        this.closeRunDropdown();
    }

    /**
     * Activa la pestaña "Run"
     */
    activateRunTab() {
        const runTab = document.getElementById('run-tab');
        if (runTab) {
            // Usar Bootstrap Tab API para activar la pestaña
            const tabTrigger = new bootstrap.Tab(runTab);
            tabTrigger.show();
        }
    }

    /**
     * Cierra el dropdown del menú "Simulation"
     */
    closeRunDropdown() {
        const runMenuItem = document.getElementById('run-menu-item');
        const dropdownMenu = runMenuItem?.closest('.dropdown-menu');
        const dropdownToggle = document.getElementById('runDropdown');
        
        if (dropdownToggle && dropdownMenu) {
            // Usar Bootstrap Dropdown API para cerrar
            const dropdown = bootstrap.Dropdown.getInstance(dropdownToggle);
            if (dropdown) {
                dropdown.hide();
            }
        }
    }

    /**
     * Muestra el modal de ayuda con el contenido correspondiente
     */
    async showHelpModal(type) {
        const helpModal = document.getElementById('helpModal');
        const helpModalLabel = document.getElementById('helpModalLabel');
        const helpModalBody = document.getElementById('helpModalBody');
        
        if (!helpModal || !helpModalLabel || !helpModalBody) {
            console.error('Help modal elements not found');
            return;
        }
        
        // Cerrar cualquier dropdown abierto
        this.closeHelpDropdown();
        
        try {
            // Cargar contenido de ayuda usando el sistema de rutas
            const response = await fetch(`devsforge/help_about_${type}`, {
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
            
            // Mostrar modal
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
     * Cierra el dropdown del menú Help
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
     * Método público para activar programáticamente la pestaña Run
     * Útil para ser llamado desde otros módulos
     */
    static activateRunTab() {
        const runTab = document.getElementById('run-tab');
        if (runTab) {
            const tabTrigger = new bootstrap.Tab(runTab);
            tabTrigger.show();
        }
    }
    
    /**
     * Método estático para mostrar modal de ayuda desde scripts externos
     */
    static showHelpModal(type) {
        if (window.menuHandler && window.menuHandler instanceof Menu) {
            window.menuHandler.showHelpModal(type);
        }
    }
}

// Inicializar el menú cuando el DOM esté listo
document.addEventListener('DOMContentLoaded', function() {
    window.menuHandler = new Menu();
});

// Exportar para uso como módulo si es necesario
if (typeof module !== 'undefined' && module.exports) {
    module.exports = Menu;
}