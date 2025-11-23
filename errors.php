<?php
/**
 * Contiene las constantes de la aplicación.
 * @package System
 */

//Lista de errores del sistema
$ERROR = array(
    '0001' => 
        function ($route) {
            echo "Error code: <strong> 0001 </strong> <br> Description: <strong>Route \"" . $route . "\" not found!</strong>";
        }
    ,'0002' => '<strong>Fatal error routing or layout.<strong>'
);
