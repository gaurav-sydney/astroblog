<?php
/**
 * The site index the assistant and partner sites read: public pages, plus the collections the config maps from
 * post types. Served at /?rest_route=/agentify/v1/index; rebuilt daily, on activation and when a mapped post changes.
 *
 * A collection field is a template: {title}, {url}, {excerpt}, {date}, {content}, {meta:key}, {meta_title:key}
 * (the title of the post a meta value points to) and {tax:taxonomy}. A `where` rule keeps a record only when a
 * template equals (or does not equal) a value.
 */
class Agentify_Index
{
    const OPTION = 'agentify_index';
    const CRON = 'agentify_reindex';
    const SOON = 'agentify_reindex_soon';

    public static function register(): void
    {
        add_action('rest_api_init', [self::class, 'routes']);
        add_action(self::CRON, [self::class, 'build']);
        add_action(self::SOON, [self::class, 'build']);
        add_action('save_post', [self::class, 'changed'], 20, 2);
    }

    public static function activate(): void
    {
        if (!wp_next_scheduled(self::CRON)) {
            wp_schedule_event(time() + 300, 'daily', self::CRON);
        }
        self::build();
    }

    public static function deactivate(): void
    {
        wp_clear_scheduled_hook(self::CRON);
    }

    public static function routes(): void
    {
        register_rest_route('agentify/v1', '/index', [
            'methods' => 'GET',
            'permission_callback' => '__return_true',
            'callback' => static function () {
                $index = get_option(self::OPTION);
                if (!is_array($index)) {
                    $index = self::build();
                }
                $index['today'] = wp_date('Y-m-d');
                $response = rest_ensure_response($index);
                $response->header('Cache-Control', 'public, max-age=300');
                return $response;
            },
        ]);
    }

    /**
     * A mapped post changed: rebuild once, shortly, not on every save.
     */
    public static function changed(int $post_id, WP_Post $post): void
    {
        if (wp_is_post_revision($post_id) || wp_is_post_autosave($post_id)) {
            return;
        }
        $types = array_merge(self::page_types(), array_column(self::collections(), 'post_type'));
        if (in_array($post->post_type, $types, true) && !wp_next_scheduled(self::SOON)) {
            wp_schedule_single_event(time() + 60, self::SOON);
        }
    }

    private static function collections(): array
    {
        return Agentify_Config::get()['index']['collections'] ?? [];
    }

    private static function page_types(): array
    {
        return Agentify_Config::get()['index']['pages']['post_types'] ?? ['page'];
    }

    /**
     * Build and store the index.
     *
     * :return: The index.
     */
    public static function build(): array
    {
        $config = Agentify_Config::get();
        $exclude = $config['index']['pages']['exclude'] ?? [];
        $pages = [];
        $query = new WP_Query(['post_type' => self::page_types(), 'post_status' => 'publish', 'posts_per_page' => 300,
            'has_password' => false, 'orderby' => 'menu_order title', 'order' => 'ASC', 'no_found_rows' => true]);
        foreach ($query->posts as $post) {
            $url = get_permalink($post);
            $path = (string) wp_parse_url($url, PHP_URL_PATH);
            foreach ($exclude as $prefix) {
                if (str_starts_with($path, $prefix)) {
                    continue 2;
                }
            }
            $pages[] = ['title' => html_entity_decode(get_the_title($post), ENT_QUOTES), 'url' => $url, 'text' => self::text($post, 1500)];
        }
        $collections = [];
        $labels = [];
        foreach (self::collections() as $spec) {
            $name = $spec['name'];
            $labels[$name] = $spec['label'] ?? $name;
            $collections[$name] = self::records($spec);
        }
        $index = ['site' => $config['site']['name'] ?? get_bloginfo('name'), 'home' => home_url('/'),
            'generated' => gmdate('c'), 'generator' => 'agentify ' . AGENTIFY_VERSION,
            'pages' => $pages, 'labels' => $labels, 'collections' => $collections];
        update_option(self::OPTION, $index, false);
        return $index;
    }

    /**
     * The records of one collection.
     */
    private static function records(array $spec): array
    {
        if (!post_type_exists($spec['post_type'])) {
            return [];
        }
        $args = ['post_type' => $spec['post_type'], 'post_status' => 'publish', 'has_password' => false,
            'posts_per_page' => (int) ($spec['limit'] ?? 200), 'orderby' => 'date', 'order' => 'DESC', 'no_found_rows' => true];
        if (!empty($spec['suppress_query_filters'])) {
            // Some plugins narrow their post type's queries (The Events Calendar shows only upcoming events); the
            // index wants every published record, so "nothing upcoming, the latest was ..." can be answered.
            $args += ['suppress_filters' => true, 'tribe_suppress_query_filters' => true, 'eventDisplay' => 'custom'];
        }
        $query = new WP_Query($args);
        $rows = [];
        foreach ($query->posts as $post) {
            foreach ($spec['where'] ?? [] as $rule) {
                $value = self::fill($rule['field'], $post);
                if (array_key_exists('equals', $rule) && $value !== (string) $rule['equals']) {
                    continue 2;
                }
                if (array_key_exists('not_equals', $rule) && $value === (string) $rule['not_equals']) {
                    continue 2;
                }
            }
            $row = ['id' => (string) $post->ID, 'title' => html_entity_decode(get_the_title($post), ENT_QUOTES), 'url' => get_permalink($post)];
            foreach ($spec['fields'] ?? [] as $field => $template) {
                $row[$field] = self::fill($template, $post);
            }
            $rows[] = $row;
        }
        return $rows;
    }

    /**
     * Fill one template for a post. A result with no letters or digits (an empty "{a}-{b}") is empty.
     */
    public static function fill(string $template, WP_Post $post): string
    {
        $out = preg_replace_callback('/\{([a-z_]+)(?::([A-Za-z0-9_\-]+))?\}/', static function ($m) use ($post) {
            $key = $m[2] ?? '';
            switch ($m[1]) {
                case 'title':
                    return html_entity_decode(get_the_title($post), ENT_QUOTES);
                case 'url':
                    return get_permalink($post);
                case 'date':
                    return get_the_date('Y-m-d H:i', $post);
                case 'excerpt':
                    return self::text($post, 300);
                case 'content':
                    return self::text($post, 1200);
                case 'meta':
                    $value = get_post_meta($post->ID, $key, true);
                    return is_scalar($value) ? trim((string) $value) : '';
                case 'meta_title':
                    $id = (int) get_post_meta($post->ID, $key, true);
                    return $id ? html_entity_decode(get_the_title($id), ENT_QUOTES) : '';
                case 'tax':
                    $terms = get_the_terms($post, $key);
                    return is_array($terms) ? implode(', ', wp_list_pluck($terms, 'name')) : '';
            }
            return '';
        }, $template);
        $out = trim((string) $out);
        return preg_match('/[A-Za-z0-9]/', $out) ? $out : '';
    }

    /**
     * Plain text of a post: shortcodes and tags removed, whitespace collapsed, cut at a word.
     */
    private static function text(WP_Post $post, int $limit): string
    {
        $source = $post->post_excerpt && $limit <= 300 ? $post->post_excerpt : $post->post_content;
        // Block ends and line breaks become spaces, so words from separate paragraphs never run together.
        $source = preg_replace('#<br\s*/?>|</(p|div|li|h[1-6]|td|th|blockquote|figcaption)>#i', ' ', preg_replace('/<!--.*?-->/s', '', $source));
        $text = wp_strip_all_tags(strip_shortcodes($source));
        $text = trim(preg_replace('/\s+/', ' ', html_entity_decode($text, ENT_QUOTES)));
        return mb_strlen($text) > $limit ? rtrim(mb_substr($text, 0, $limit), " ,.;:") . '…' : $text;
    }
}
