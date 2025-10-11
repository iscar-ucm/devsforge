<?php
/**
 * Clase Router que permite tener la funcionalidad de enrutamiento.
 *
 * @package System
 */
class Router
{
    /** @var string La ruta al directorio de archivos para rutas tipo "file". */
    private string $appRoutePath;

    /** @var string La ruta al directorio de diseño/plantilla de la aplicación. */
    private string $layoutRoutePath;    

    /** @var string El tipo de contenido predeterminado. */
    private string $defaultContentType;

    /** @var array El arreglo de rutas configuradas. */
    private array $arrRoutes;

    /** @var string El protocolo usado para acceder la ruta HTTP/HTTPS. */
    private string $requestURL;

    /** @var string La ruta actual gestionada. */
    private string $currentRoute;

    /** @var string La base de reescritura para las rutas. */
    private string $rewriteBase;

    /** @var string El archivo de diseño/plantilla que será aplicado a codigo de la aplicación */
    private string $currentAppLayout;    

    /**
     * Constructor de Router.
     */
    public function __construct()
    {
        // Inicializar propiedades
        $this->requestURL = (isset($_SERVER["HTTPS"]) ? "https://" : "http://") 
                            . $_SERVER["HTTP_HOST"] . $_SERVER["REQUEST_URI"];
        $this->appRoutePath = APP_ROUTE;
        $this->layoutRoutePath = LAYOUT_ROUTE;
        $this->defaultContentType = 'text/html';
        $this->currentRoute = '';
        $this->rewriteBase = SYSTEM_ROUTE; 
        $this->currentAppLayout = DEFAULT_LAYOUT;
        //mensaje por defecto cuando no se encuentra una ruta.
        $this->addRoute('error', [
            'function' => function ($route) {
                global $ERROR;
                echo $ERROR['0001']($route);
            }
            ,'layout' => ROUTE_ERROR_LAYOUT
        ]);

    }

    /**
     * Agrega una ruta a la instancia de Router.
     *
     * @param string $url La URL de la ruta, ejemplo "help".
     * @param array $routeAttr El atributo de archivo de la ruta. Este parámetro
     * tiene la siguiente estructura:
     *
     * array("file" => "nombre del archivo php a usar", 
     *       "content" => "text/html")
     *
     * array("function" => function(){
     *         echo "Saludos.";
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
     * Gestiona las acciones y acceso a las rutas configuradas a partir del URL
     *
     * @return void
     */
    public function manageRoutes(): void
    {

        $arrURL = parse_url($this->requestURL);

        // Este arreglo asociativo $arrURLParams contiene los parámetros de la URL
        $arrURLParams = array();

        if (isset($arrURL['query'])) {

            parse_str($arrURL['query'], $arrURLParams);
        }

        // Convertir los parámetros enviados a través de javascript usando .fetch() a un arreglo "global" como $_POST o $_GET
        // Este arreglo asociativo $_RMFETCH contiene los parámetros enviados a través de javascript usando .fetch()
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

            // Definir el diseño/plantilla de la aplicación
            if (array_key_exists('layout', $this->arrRoutes[$this->currentRoute])) {
                $this->currentAppLayout = $this->layoutRoutePath.$this->arrRoutes[$this->currentRoute]['layout'];
            }

            if (isset($this->arrRoutes[$this->currentRoute]['file'])) {
                // Esta variable $_appFilePath contiene la ruta al archivo de la aplicación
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
            // Esta variable $_appCurrentRoute contiene la ruta actual
            $_appCurrentRoute = $this->currentRoute;
            // Esta variable $_appErrorRoute contiene la ruta al archivo de error de la aplicación
            $_appErrorRoute = $this->arrRoutes["error"]['function'];
            require $this->arrRoutes["error"]['layout'];
            exit;
        }
    }

    /**
     * Fija el Content-Type a usar para cada ruta invocada.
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