<?php
/**
 * Plugin Name: Agentify
 * Description: Makes this WordPress site an Open Agentic Web site: publishes its agent network, shares public reads and consented writes with partner agent sites through the action bridge, and (optionally) adds a chat assistant. Built per site from an assistant definition.
 * Version: 0.1.1
 * Requires at least: 6.4
 * Requires PHP: 8.1
 * License: Apache-2.0
 * Text Domain: agentify
 */

if (!defined('ABSPATH')) {
    exit;
}

define('AGENTIFY_VERSION', '0.1.1');
define('AGENTIFY_DIR', __DIR__);
define('AGENTIFY_URL', plugin_dir_url(__FILE__));

require_once __DIR__ . '/includes/class-agentify-config.php';
require_once __DIR__ . '/includes/class-agentify-index.php';
require_once __DIR__ . '/includes/class-agentify-writes.php';
require_once __DIR__ . '/includes/class-agentify-widget.php';

Agentify_Index::register();
Agentify_Writes::register();
Agentify_Widget::register();

register_activation_hook(__FILE__, ['Agentify_Index', 'activate']);
register_deactivation_hook(__FILE__, ['Agentify_Index', 'deactivate']);

if (defined('WP_CLI') && WP_CLI) {
    WP_CLI::add_command('agentify reindex', static function () {
        $index = Agentify_Index::build();
        WP_CLI::success(sprintf('Indexed %d pages and %d records.', count($index['pages']), array_sum(array_map('count', $index['collections']))));
    });
}
