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

$objRouteMan->addRoute('structure_list_files', [
    'file' => 'structure_list_files.php',
    'layout' => 'json.php',
    'content' => 'application/json'
]);

$objRouteMan->addRoute('structure_create_folder', [
    'file' => 'structure_create_folder.php',
    'layout' => 'json.php',
    'content' => 'application/json'
]);

$objRouteMan->addRoute('run_simulation_stream', [
    'file' => 'run_simulation_stream.php',
    'layout' => 'json.php',
    'content' => 'text/event-stream'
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

// AI Agent routes
$objRouteMan->addRoute('ai_chat', [
    'file' => 'ai_chat.php',
    'layout' => 'json.php',
    'content' => 'application/json'
]);

$objRouteMan->addRoute('ai_generate', [
    'file' => 'ai_generate.php',
    'layout' => 'json.php',
    'content' => 'application/json'
]);

$objRouteMan->addRoute('ai_validate', [
    'file' => 'ai_validate.php',
    'layout' => 'json.php',
    'content' => 'application/json'
]);

//Manage the routes.
$objRouteMan->manageRoutes();