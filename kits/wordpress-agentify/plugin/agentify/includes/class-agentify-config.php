<?php
/**
 * The site's agent config, agent/agentify.json, written by the build from the assistant definition.
 * It holds no secrets: the recipient for writes is the `agentify_recipient` option, set on the server.
 */
class Agentify_Config
{
    private static ?array $config = null;

    /**
     * The whole config, read once per request.
     */
    public static function get(): array
    {
        if (self::$config === null) {
            $raw = @file_get_contents(AGENTIFY_DIR . '/agent/agentify.json');
            $data = $raw ? json_decode($raw, true) : null;
            self::$config = is_array($data) ? $data : ['site' => ['name' => get_bloginfo('name')], 'reads' => [], 'writes' => [], 'index' => []];
        }
        return self::$config;
    }

    /**
     * One write's config by name, or null when the site shares no such write.
     */
    public static function write(string $name): ?array
    {
        foreach (self::get()['writes'] ?? [] as $write) {
            if (($write['name'] ?? '') === $name) {
                return $write;
            }
        }
        return null;
    }
}
