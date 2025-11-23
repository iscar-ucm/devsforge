/**
 * FullscreenToggle - Maneja el modo fullscreen del lienzo
 */
export class FullscreenToggle {
    #isFullscreen = false;
    #isToggling = false;
    #mainContainer = null;
    #navbar = null;
    #footer = null;
    #toggleButton = null;
    #miniNavbar = null;
    #escapeButton = null;

    constructor() {
        this.#init();
    }

    #init() {
        // Obtener elementos del DOM
        this.#mainContainer = document.querySelector('.d-flex.flex-column.vh-100');
        this.#navbar = document.querySelector('.menu-bar');
        this.#footer = document.querySelector('footer');
        this.#toggleButton = document.getElementById('navbar-toggle');

        if (!this.#toggleButton || !this.#mainContainer) {
            console.warn('FullscreenToggle: Required elements not found');
            return;
        }

        // Crear mini navbar compacto (reemplaza al botón ESC)
        this.#createMiniNavbar();

        // Configurar event listeners
        this.#setupEventListeners();

        // Configurar tecla de escape
        this.#setupKeyboardShortcuts();
    }

    #createMiniNavbar() {
        this.#miniNavbar = document.createElement('div');
        this.#miniNavbar.className = 'mini-navbar';
        
        // Obtener la fuente de la imagen del logo
        const logoSrc = this.#toggleButton.querySelector('.logo')?.src || '';
        
        // Versión compacta: solo logo + ícono de salida
        this.#miniNavbar.innerHTML = `
            <img src="${logoSrc}" alt="Logo" style="width: 24px; height: 24px; border-radius: 4px;">
            <i class="fas fa-times" style="font-size: 16px; opacity: 0.8; margin-left: 6px; color: #dc3545;"></i>
        `;
        this.#miniNavbar.title = 'Click to exit fullscreen mode (or press ESC)';
        
        // Asegurar que se agrega al DOM
        document.body.appendChild(this.#miniNavbar);
    }



    #setupEventListeners() {
        // Toggle con el logo principal
        this.#toggleButton.addEventListener('click', (e) => {
            e.preventDefault();
            this.toggle();
        });

        // Toggle con la mini navbar
        this.#miniNavbar.addEventListener('click', () => {
            this.toggle();
        });

        // Prevenir que el click en mini navbar se propague
        this.#miniNavbar.addEventListener('click', (e) => {
            e.stopPropagation();
        });
    }

    #setupKeyboardShortcuts() {
        document.addEventListener('keydown', (e) => {
            // ESC para salir del modo fullscreen
            if (e.key === 'Escape' && this.#isFullscreen) {
                this.toggle();
            }
            
            // F11 o Ctrl+Shift+F para toggle
            if (e.key === 'F11' || (e.ctrlKey && e.shiftKey && e.key === 'F')) {
                e.preventDefault();
                this.toggle();
            }
        });
    }

    toggle() {
        // Prevenir múltiples ejecuciones rápidas
        if (this.#isToggling) return;
        this.#isToggling = true;
        
        this.#isFullscreen = !this.#isFullscreen;
        
        if (this.#isFullscreen) {
            this.#enterFullscreen();
        } else {
            this.#exitFullscreen();
        }
        
        // Desbloquear después de la transición
        setTimeout(() => {
            this.#isToggling = false;
        }, 800); // Aumentar el tiempo para evitar toggles rápidos
    }

    #enterFullscreen() {
        // Agregar clase al contenedor principal
        this.#mainContainer.classList.add('fullscreen-mode');
        
        // Ajustar dinámicamente el tabs-container para aprovechar el espacio del footer
        this.#adjustTabsContainerForFullscreen(true);
        
        // Forzar la visibilidad del mini navbar (necesario por conflictos CSS)
        if (this.#miniNavbar) {
            this.#miniNavbar.style.display = 'flex';
            this.#miniNavbar.style.visibility = 'visible';
            this.#miniNavbar.style.opacity = '1';
        }
        
        // Animar el icono
        const icon = document.getElementById('fullscreen-icon');
        if (icon) {
            icon.className = 'fas fa-compress-arrows-alt';
        }

        // Mostrar mensaje temporal
        this.#showTemporaryMessage('Modo fullscreen activado - Presiona ESC o click en el logo flotante para salir');
        
        // Guardar el estado
        localStorage.setItem('devsforge-fullscreen', 'true');
    }

    #exitFullscreen() {
        // Remover clase del contenedor principal
        this.#mainContainer.classList.remove('fullscreen-mode');
        
        // Restaurar el tabs-container a su tamaño original
        this.#adjustTabsContainerForFullscreen(false);
        
        // Ocultar el mini navbar explícitamente
        if (this.#miniNavbar) {
            this.#miniNavbar.style.display = 'none';
            this.#miniNavbar.style.visibility = 'hidden';
            this.#miniNavbar.style.opacity = '0';
        }
        
        // Restaurar el icono
        const icon = document.getElementById('fullscreen-icon');
        if (icon) {
            icon.className = 'fas fa-expand-arrows-alt';
        }

        // Mostrar mensaje temporal
        this.#showTemporaryMessage('Modo normal restaurado');
        
        // Guardar el estado
        localStorage.setItem('devsforge-fullscreen', 'false');
    }

    #adjustTabsContainerForFullscreen(isFullscreen) {
        const tabsContainer = document.getElementById('tabs-container');
        const footer = document.querySelector('footer');
        
        if (!tabsContainer || !footer) return;

        if (isFullscreen) {
            // ESTRATEGIA CORRECTA: El tabs-container está dentro del contenido incluído,
            // necesitamos expandir el área de contenido que SÍ es hijo directo del flexbox principal
            
            const footerRect = footer.getBoundingClientRect();
            const footerHeight = footerRect.height;
            
            // ENFOQUE DIRECTO: En lugar de manipular contenedores padre,
            // simplemente hacer que el tabs-container "crezca hacia abajo" usando margin negativo
            // para compensar el espacio del footer oculto
            
            // Obtener la posición actual del tabs-container
            const tabsRect = tabsContainer.getBoundingClientRect();
            const viewportHeight = window.innerHeight;
            
            // Calcular cuánto espacio podemos ganar hasta el bottom del viewport
            const spaceToViewportBottom = viewportHeight - tabsRect.bottom;
            const expandableSpace = spaceToViewportBottom + footerHeight;
            
            if (expandableSpace > 0) {
                const currentTabsHeight = parseInt(window.getComputedStyle(tabsContainer).height) || 400;
                const newTabsHeight = currentTabsHeight + expandableSpace;
                
                // Expandir el tabs-container hasta ocupar el espacio del footer
                tabsContainer.style.setProperty('height', newTabsHeight + 'px', 'important');
                tabsContainer.style.setProperty('max-height', newTabsHeight + 'px', 'important');
                
                // Usar margin-bottom negativo para "empujar" el tabs-container hacia el espacio del footer
                tabsContainer.style.setProperty('margin-bottom', `-${footerHeight}px`, 'important');
            }
            
        } else {
            // Restaurar propiedades originales
            
            // Remover los estilos del tabs-container
            tabsContainer.style.removeProperty('height');
            tabsContainer.style.removeProperty('max-height');
            tabsContainer.style.removeProperty('margin-bottom');
        }
        
        // Actualizar canvas después de cambios
        if (window.library && typeof window.library.updateCanvasHeight === 'function') {
            setTimeout(() => {
                window.library.updateCanvasHeight();
            }, 500);
        }
    }

    #showTemporaryMessage(message) {
        // Crear elemento de mensaje
        const messageEl = document.createElement('div');
        messageEl.style.cssText = `
            position: fixed;
            top: 20px;
            right: 20px;
            background: rgba(0,123,255,0.9);
            color: white;
            padding: 8px 16px;
            border-radius: 6px;
            font-size: 13px;
            z-index: 10000;
            backdrop-filter: blur(10px);
            animation: slideInRight 0.3s ease;
        `;
        messageEl.textContent = message;
        
        // Agregar animación CSS si no existe
        if (!document.querySelector('#fullscreen-animations')) {
            const style = document.createElement('style');
            style.id = 'fullscreen-animations';
            style.textContent = `
                @keyframes slideInRight {
                    from { transform: translateX(100%); opacity: 0; }
                    to { transform: translateX(0); opacity: 1; }
                }
                @keyframes slideOutRight {
                    from { transform: translateX(0); opacity: 1; }
                    to { transform: translateX(100%); opacity: 0; }
                }
            `;
            document.head.appendChild(style);
        }
        
        document.body.appendChild(messageEl);
        
        // Remover después de 3 segundos
        setTimeout(() => {
            messageEl.style.animation = 'slideOutRight 0.3s ease';
            setTimeout(() => {
                if (messageEl.parentNode) {
                    messageEl.parentNode.removeChild(messageEl);
                }
            }, 300);
        }, 3000);
    }

    // Restaurar estado al cargar la página
    restoreState() {
        const savedState = localStorage.getItem('devsforge-fullscreen');
        if (savedState === 'true') {
            // Delay para permitir que el DOM se cargue completamente
            setTimeout(() => {
                this.toggle();
            }, 100);
        }
    }

    // Método público para obtener el estado actual
    isFullscreen() {
        return this.#isFullscreen;
    }
}