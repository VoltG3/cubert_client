<?php
// Run from any directory after building to regenerate the Apache configuration.
$source = __DIR__ . '/htaccess.conf';
$destination = dirname(__DIR__) . '/build/.htaccess';
$content = file_get_contents($source);
if ($content === false || file_put_contents($destination, $content) === false) {
    fwrite(STDERR, "Failed to generate $destination\n");
    exit(1);
}
echo "Generated $destination\n";