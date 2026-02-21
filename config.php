<?php
/**
 * Contiene las constantes de la aplicación.
 * @package System
 */

//Ruta del sistema. Debe coincidir con la ruta relativa del directorio base de la aplicación que se colocó en .htaccess.
define('SYSTEM_ROUTE','/devsforge');

// Rutas hacia los directorios y subdirectorios de la aplicación.
define('APP_ROUTE', 'app/');  
define('LAYOUT_ROUTE', 'layout/');
define('LIB_ROUTE', 'lib/');  
define('ASSETS_ROUTE', 'assets/'); 
define('ASSETS_CSS_ROUTE', ASSETS_ROUTE.'css/'); 
define('ASSETS_IMG_ROUTE', ASSETS_ROUTE.'img/'); 
define('ASSETS_JS_ROUTE', ASSETS_ROUTE.'js/'); 
define('CODE_ROUTE', 'code/' );
define('BIN', 'bin/' );

// Diseño por defecto de la aplicación.
define('DEFAULT_LAYOUT', LAYOUT_ROUTE.'developer.php');

// Diseño para emitir un error de ruta cuando no se encuentra.
define('ROUTE_ERROR_LAYOUT', LAYOUT_ROUTE.'route_error.php');
