/**
 * FullscreenToggle - Handles the canvas fullscreen mode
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
        // Get DOM elements
        this.#mainContainer = document.querySelector('.d-flex.flex-column.vh-100');
        this.#navbar = document.querySelector('.menu-bar');
        this.#footer = document.querySelector('footer');
        this.#toggleButton = document.getElementById('navbar-toggle');

        if (!this.#toggleButton || !this.#mainContainer) {
            console.warn('FullscreenToggle: Required elements not found');
            return;
        }

        // Create compact mini navbar (replaces ESC button)
        this.#createMiniNavbar();

        // Set up event listeners
        this.#setupEventListeners();

        // Set up the escape key
        this.#setupKeyboardShortcuts();
    }

    #createMiniNavbar() {
        this.#miniNavbar = document.createElement('div');
        this.#miniNavbar.className = 'mini-navbar';
        
        // Get the logo image source
        const logoSrc = this.#toggleButton.querySelector('.logo')?.src || '';
        
        // Compact version: only logo + exit icon
        this.#miniNavbar.innerHTML = `
            <img src="${logoSrc}" alt="Logo" style="width: 24px; height: 24px; border-radius: 4px;">
            <i class="fas fa-times" style="font-size: 16px; opacity: 0.8; margin-left: 6px; color: #dc3545;"></i>
        `;
        this.#miniNavbar.title = 'Click to exit fullscreen mode (or press ESC)';
        
        // Make sure it is added to the DOM
        document.body.appendChild(this.#miniNavbar);
    }



    #setupEventListeners() {
        // Toggle with the main logo
        this.#toggleButton.addEventListener('click', (e) => {
            e.preventDefault();
            this.toggle();
        });

        // Toggle with the mini navbar
        this.#miniNavbar.addEventListener('click', () => {
            this.toggle();
        });

        // Prevent clicks on the mini navbar from propagating
        this.#miniNavbar.addEventListener('click', (e) => {
            e.stopPropagation();
        });
    }

    #setupKeyboardShortcuts() {
        document.addEventListener('keydown', (e) => {
            // ESC to exit fullscreen mode
            if (e.key === 'Escape' && this.#isFullscreen) {
                this.toggle();
            }
            
            // F11 or Ctrl+Shift+F to toggle
            if (e.key === 'F11' || (e.ctrlKey && e.shiftKey && e.key === 'F')) {
                e.preventDefault();
                this.toggle();
            }
        });
    }

    toggle() {
        // Prevent multiple rapid executions
        if (this.#isToggling) return;
        this.#isToggling = true;
        
        this.#isFullscreen = !this.#isFullscreen;
        
        if (this.#isFullscreen) {
            this.#enterFullscreen();
        } else {
            this.#exitFullscreen();
        }
        
        // Unlock after transition
        setTimeout(() => {
            this.#isToggling = false;
        }, 800); // Increase time to prevent rapid toggles
    }

    #enterFullscreen() {
        // Add class to the main container
        this.#mainContainer.classList.add('fullscreen-mode');
        
        // Dynamically adjust tabs-container to take advantage of footer space
        this.#adjustTabsContainerForFullscreen(true);
        
        // Force mini navbar visibility (needed because of CSS conflicts)
        if (this.#miniNavbar) {
            this.#miniNavbar.style.display = 'flex';
            this.#miniNavbar.style.visibility = 'visible';
            this.#miniNavbar.style.opacity = '1';
        }
        
        // Animate the icon
        const icon = document.getElementById('fullscreen-icon');
        if (icon) {
            icon.className = 'fas fa-compress-arrows-alt';
        }

        // Show temporary message
        this.#showTemporaryMessage('Fullscreen mode enabled - press ESC or click the floating logo to exit');
        
        // Save the state
        localStorage.setItem('devsforge-fullscreen', 'true');
    }

    #exitFullscreen() {
        // Remove class from the main container
        this.#mainContainer.classList.remove('fullscreen-mode');
        
        // Restore tabs-container to its original size
        this.#adjustTabsContainerForFullscreen(false);
        
        // Explicitly hide mini navbar
        if (this.#miniNavbar) {
            this.#miniNavbar.style.display = 'none';
            this.#miniNavbar.style.visibility = 'hidden';
            this.#miniNavbar.style.opacity = '0';
        }
        
        // Restore the icon
        const icon = document.getElementById('fullscreen-icon');
        if (icon) {
            icon.className = 'fas fa-expand-arrows-alt';
        }

        // Show temporary message
        this.#showTemporaryMessage('Normal mode restored');
        
        // Save the state
        localStorage.setItem('devsforge-fullscreen', 'false');
    }

    #adjustTabsContainerForFullscreen(isFullscreen) {
        const tabsContainer = document.getElementById('tabs-container');
        const footer = document.querySelector('footer');
        
        if (!tabsContainer || !footer) return;

        if (isFullscreen) {
            // CORRECT STRATEGY: The tabs-container is inside the included content,
            // we need to expand the content area that IS a direct child of the main flexbox
            
            const footerRect = footer.getBoundingClientRect();
            const footerHeight = footerRect.height;
            
            // DIRECT APPROACH: instead of manipulating parent containers,
            // just make the tabs-container "grow downwards" using a negative margin
            // to compensate for the hidden footer space
            
            // Get current position of tabs-container
            const tabsRect = tabsContainer.getBoundingClientRect();
            const viewportHeight = window.innerHeight;
            
            // Calculate how much space we can gain to viewport bottom
            const spaceToViewportBottom = viewportHeight - tabsRect.bottom;
            const expandableSpace = spaceToViewportBottom + footerHeight;
            
            if (expandableSpace > 0) {
                const currentTabsHeight = parseInt(window.getComputedStyle(tabsContainer).height) || 400;
                const newTabsHeight = currentTabsHeight + expandableSpace;
                
                // Expand the tabs-container to fill the footer space
                tabsContainer.style.setProperty('height', newTabsHeight + 'px', 'important');
                tabsContainer.style.setProperty('max-height', newTabsHeight + 'px', 'important');
                
                // Use a negative margin-bottom to "push" the tabs-container into the footer space
                tabsContainer.style.setProperty('margin-bottom', `-${footerHeight}px`, 'important');
            }
            
        } else {
            // Restore original properties
            
            // Remove the tabs-container styles
            tabsContainer.style.removeProperty('height');
            tabsContainer.style.removeProperty('max-height');
            tabsContainer.style.removeProperty('margin-bottom');
        }
        
        // Update canvas after changes
        if (window.library && typeof window.library.updateCanvasHeight === 'function') {
            setTimeout(() => {
                window.library.updateCanvasHeight();
            }, 500);
        }
    }

    #showTemporaryMessage(message) {
        // Create message element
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
        
        // Add CSS animation if it doesn't exist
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
        
        // Remove after 3 seconds
        setTimeout(() => {
            messageEl.style.animation = 'slideOutRight 0.3s ease';
            setTimeout(() => {
                if (messageEl.parentNode) {
                    messageEl.parentNode.removeChild(messageEl);
                }
            }, 300);
        }, 3000);
    }

    // Restore state when loading page
    restoreState() {
        const savedState = localStorage.getItem('devsforge-fullscreen');
        if (savedState === 'true') {
            // Delay to let the DOM finish loading
            setTimeout(() => {
                this.toggle();
            }, 100);
        }
    }

    // Public method to get current state
    isFullscreen() {
        return this.#isFullscreen;
    }
}