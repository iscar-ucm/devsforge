<?php
/**
 * Application entry point.
 * @package System
 */

//Include the configuration file
require_once("config.php");
require_once("errors.php");

//Include the Router class
require_once(LIB_ROUTE."Router.php");

//Create a Router instance
$objRouteMan = new Router();

//Configuration of routes allowed in the application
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

//Manage the routes.
$objRouteMan->manageRoutes();