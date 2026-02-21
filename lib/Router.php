<?php
/**
 * Router class that provides routing functionality.
 *
 * @package System
 */
class Router
{
    /** @var string The path to the directory of files for "file" type routes. */
    private string $appRoutePath;

    /** @var string The path to the layout/template directory of the application. */
    private string $layoutRoutePath;    

    /** @var string The default content type. */
    private string $defaultContentType;

    /** @var array The array of configured routes. */
    private array $arrRoutes;

    /** @var string The protocol used to access the route HTTP/HTTPS. */
    private string $requestURL;

    /** @var string The current managed route. */
    private string $currentRoute;

    /** @var string The rewrite base for the routes. */
    private string $rewriteBase;

    /** @var string The layout/template file that will be applied to the application code */
    private string $currentAppLayout;    

    /**
     * Router constructor.
     */
    public function __construct()
    {
        // Initialize properties
        $this->requestURL = (isset($_SERVER["HTTPS"]) ? "https://" : "http://") 
                            . $_SERVER["HTTP_HOST"] . $_SERVER["REQUEST_URI"];
        $this->appRoutePath = APP_ROUTE;
        $this->layoutRoutePath = LAYOUT_ROUTE;
        $this->defaultContentType = 'text/html';
        $this->currentRoute = '';
        $this->rewriteBase = SYSTEM_ROUTE; 
        $this->currentAppLayout = DEFAULT_LAYOUT;
        //default message when a route is not found.
        $this->addRoute('error', [
            'function' => function ($route) {
                global $ERROR;
                echo $ERROR['0001']($route);
            }
            ,'layout' => ROUTE_ERROR_LAYOUT
        ]);

    }

    /**
     * Adds a route to the Router instance.
     *
     * @param string $url The route URL, example "help".
     * @param array $routeAttr The route file attribute. This parameter
     * has the following structure:
     *
     * array("file" => "name of the php file to use", 
     *       "content" => "text/html")
     *
     * array("function" => function(){
     *         echo "Greetings.";
     *       }, 
     *       "content" => "text/html")
     *
     * @return void
     */
    public function addRoute(string $url, array $routeAttr): void
    {
        $arrURLs = explode(",", $url);

        foreach ($arrURLs as $urlItem) {
            $this->arrRoutes[$urlItem] = $routeAttr;
        }
    }

    /**
     * Manages the actions and access to configured routes from the URL
     *
     * @return void
     */
    public function manageRoutes(): void
    {

        $arrURL = parse_url($this->requestURL);

        // This associative array $arrURLParams contains the URL parameters
        $arrURLParams = array();

        if (isset($arrURL['query'])) {

            parse_str($arrURL['query'], $arrURLParams);
        }

        // Convert parameters sent through javascript using .fetch() to a "global" array like $_POST or $_GET
        // This associative array $_RMFETCH contains the parameters sent through javascript using .fetch()
        $_RMFETCH = json_decode(file_get_contents("php://input"), true);

        if (is_null($_RMFETCH)) {

            $_RMFETCH = array();
        }

        $arrURL["path"] = str_replace($this->rewriteBase, "", $arrURL["path"]);
        $this->currentRoute = trim($arrURL['path'], "/");

        if (array_key_exists($this->currentRoute, $this->arrRoutes)) {

            if (array_key_exists('content', $this->arrRoutes[$this->currentRoute])) {

                $this->setHeaderType($this->arrRoutes[$this->currentRoute]['content']);
            } else {

                $this->setHeaderType();
            }

            // Define the application layout/template
            if (array_key_exists('layout', $this->arrRoutes[$this->currentRoute])) {
                $this->currentAppLayout = $this->layoutRoutePath.$this->arrRoutes[$this->currentRoute]['layout'];
            }

            if (isset($this->arrRoutes[$this->currentRoute]['file'])) {
                // This variable $_appFilePath contains the path to the application file
                $_appFilePath = $this->appRoutePath . $this->arrRoutes[$this->currentRoute]['file'];

                if (file_exists($_appFilePath)) {
                    require $this->currentAppLayout;
                    exit;
                }
            }elseif (isset($this->arrRoutes[$this->currentRoute]['function'])) {

                $_appFunction = $this->arrRoutes[$this->currentRoute]['function'];
                require $this->currentAppLayout;
                exit;
            }
        } else {
            // This variable $_appCurrentRoute contains the current route
            $_appCurrentRoute = $this->currentRoute;
            // This variable $_appErrorRoute contains the path to the application error file
            $_appErrorRoute = $this->arrRoutes["error"]['function'];
            require $this->arrRoutes["error"]['layout'];
            exit;
        }
    }

    /**
     * Sets the Content-Type to use for each invoked route.
     *
     * @param string|null $type The content type
     * @return void
     */
    public function setHeaderType($type = null): void
    {
        if (is_null($type)) {

            $type = $this->defaultContentType;
        }

        header("Content-Type: " . $type . "; charset=UTF-8");
    }
}