<?php
if (isset($_appFilePath)) {
    require $_appFilePath;
}elseif (isset($_appFunction)) {
    $_appFunction();
}else{
    echo "Fatal error routing or layout.";
}