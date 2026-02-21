<?php
/**
 * Punto de inicio a la aplicación.
 * @package System
 */

//Incluir el archivo de configuración
require_once("config.php");
require_once("errors.php");

//Incluir la clase Router
require_once(LIB_ROUTE."Router.php");

//Crear una instancia de Router
$objRouteMan = new Router();

//Configuración de las rutas admitidas en la aplicación
$objRouteMan->addRoute(',modeling_structure', [
    'file' => 'modeling_structure.php',
    'layout' => 'developer.php'
]);

$objRouteMan->addRoute('structure_check_file', [
    'file' => 'structure_check_file.php',
    'layout' => 'json.php',
    'content' => 'application/json'
]);

$objRouteMan->addRoute('structure_read_file', [
    'file' => 'structure_read_file.php',
    'layout' => 'json.php',
    'content' => 'application/json'
]);

$objRouteMan->addRoute('structure_save_file', [
    'file' => 'structure_save_file.php',
    'layout' => 'json.php',
    'content' => 'application/json'
]);

$objRouteMan->addRoute('structure_create_folder', [
    'file' => 'structure_create_folder.php',
    'layout' => 'json.php',
    'content' => 'application/json'
]);

$objRouteMan->addRoute('run_simulation', [
    'file' => 'run_simulation.php',
    'layout' => 'json.php',
    'content' => 'application/json'
]);

$objRouteMan->addRoute('help_about_modeling', [
    'file' => 'help_about_modeling.php',
    'layout' => 'json.php',
    'content' => 'application/json'
]);

$objRouteMan->addRoute('help_about_simulation', [
    'file' => 'help_about_simulation.php',
    'layout' => 'json.php',
    'content' => 'application/json'
]);

$objRouteMan->addRoute('json', [
    'file' => 'testjson.php',
    'layout' => 'json.php',
    'content' => 'application/json'
]);

$objRouteMan->addRoute('testfunct', [
    'function' => function () {
        echo "<!DOCTYPE html>
        <html>
        
        <head>
            <title>About</title>
        </head>
        
        <body>
        
            <h1>This is a function generated content</h1>
            <p>Great!.</p>
        
        </body>
        
        </html>";
    }
]);

//Gestionar las rutas.
$objRouteMan->manageRoutes();