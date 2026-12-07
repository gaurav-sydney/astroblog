<?php
/**
 * The optional chat assistant: a launcher in the page corner that opens the agentic-web runtime's own chat, running
 * this site's network on the visitor's own AI key (BYOK). Off unless the config's `widget` is true, so a site that
 * already has an assistant only publishes its network and bridge.
 */
class Agentify_Widget
{
    public static function register(): void
    {
        if (empty(Agentify_Config::get()['widget'])) {
            return;
        }
        add_action('wp_footer', [self::class, 'render']);
    }

    public static function render(): void
    {
        $config = Agentify_Config::get();
        $name = esc_html($config['site']['assistant'] ?? (($config['site']['name'] ?? get_bloginfo('name')) . ' assistant'));
        $base = esc_url(AGENTIFY_URL . 'agent/');
        echo '<div id="agentify" hidden><div id="agent-app"></div></div>';
        echo '<button id="agentify-launcher" type="button" aria-controls="agentify" aria-expanded="false">' . $name . '</button>';
        echo '<link rel="stylesheet" href="' . $base . 'widget.css?v=' . esc_attr(AGENTIFY_VERSION) . '">';
        echo '<script type="module" src="' . $base . 'widget.js?v=' . esc_attr(AGENTIFY_VERSION) . '"></script>';
    }
}
