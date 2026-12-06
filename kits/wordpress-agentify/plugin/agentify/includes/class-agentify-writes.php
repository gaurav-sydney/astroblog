<?php
/**
 * Consented writes shared with partner agent sites: POST /?rest_route=/agentify/v1/write/<name>.
 *
 * The request comes from this site's own write window (bridge/write-window.js), which a partner's assistant opened
 * and where the visitor typed their own details. The endpoint checks, in order: the write exists, the request comes
 * from this site's own origin, the calling site is one the write lists, consent, the honeypot, rate limits and the
 * fields. Then it sends one email to the `agentify_recipient` option (admin email by default) and returns a
 * reference. It stores nothing. A write from a test caller is marked as a test so a live site can ignore it.
 */
class Agentify_Writes
{
    const PER_IP_HOUR = 5;
    const PER_DAY = 50;

    public static function register(): void
    {
        add_action('rest_api_init', static function () {
            register_rest_route('agentify/v1', '/write/(?P<name>[a-z][a-z0-9_]{2,40})', [
                'methods' => 'POST',
                'permission_callback' => '__return_true',
                'callback' => [self::class, 'handle'],
            ]);
        });
    }

    public static function handle(WP_REST_Request $request)
    {
        $write = Agentify_Config::write((string) $request['name']);
        if (!$write) {
            return self::refuse('This site does not take that request.', 404);
        }
        $home = wp_parse_url(home_url('/'));
        $own = $home['scheme'] . '://' . $home['host'] . (isset($home['port']) ? ':' . $home['port'] : '');
        if ((string) $request->get_header('origin') !== $own) {
            return self::refuse('Send this from the site\'s own window.', 403);
        }
        $body = $request->get_json_params() ?: [];
        $caller = (string) ($body['caller'] ?? '');
        if (!in_array($caller, $write['callers'] ?? [], true)) {
            return self::refuse('This site does not take this request from that website.', 403);
        }
        if (($body['consent'] ?? false) !== true) {
            return self::refuse('Please tick the box so we can send your details.');
        }
        if (trim((string) ($body['website'] ?? '')) !== '') {
            return ['ok' => true, 'reference' => self::reference(), 'summary' => 'Sent.'];   // a bot: say nothing
        }
        $ip = preg_replace('/[^0-9a-f:.]/i', '', (string) ($_SERVER['REMOTE_ADDR'] ?? ''));
        if (!self::within_limit('agentify_ip_' . md5($ip), self::PER_IP_HOUR, HOUR_IN_SECONDS)
            || !self::within_limit('agentify_day', self::PER_DAY, DAY_IN_SECONDS)) {
            return self::refuse('Too many requests right now. Please try again later.', 429);
        }
        $fields = is_array($body['fields'] ?? null) ? $body['fields'] : [];
        $clean = [];
        $reply_to = '';
        foreach ($write['fields'] ?? [] as $field) {
            $value = trim(wp_strip_all_tags((string) ($fields[$field['name']] ?? '')));
            $value = mb_substr($value, 0, (int) ($field['maxLength'] ?? 2000));
            if (!empty($field['required']) && $value === '') {
                return self::refuse(sprintf('Please fill in %s.', strtolower($field['label'])));
            }
            if ($value !== '' && ($field['type'] ?? '') === 'email') {
                if (!is_email($value)) {
                    return self::refuse('Please enter a valid email address.');
                }
                $reply_to = $value;
            }
            $clean[$field['label']] = $value;
        }
        $config = Agentify_Config::get();
        $test = in_array($caller, $config['test_tag']['callers'] ?? [], true);
        $tag = $test ? '[' . ($config['test_tag']['label'] ?? 'TEST') . '] ' : '';
        $reference = self::reference();
        $topic = mb_substr(trim(wp_strip_all_tags((string) ($body['topic'] ?? ''))), 0, 200);
        $lines = [];
        if ($test) {
            $lines[] = 'TEST: made through the assistant on ' . $caller . ' to check the agentic-web connection. You can ignore it.';
            $lines[] = '';
        }
        $lines[] = $write['title'] . ' (reference ' . $reference . ')';
        $lines[] = 'Asked for through the assistant on: ' . $caller;
        if ($topic !== '') {
            $lines[] = 'About: ' . $topic;
        }
        $lines[] = '';
        foreach ($clean as $label => $value) {
            if ($value !== '') {
                $lines[] = $label . ': ' . $value;
            }
        }
        $lines[] = '';
        $lines[] = 'The visitor ticked consent to send these details. Nothing was stored on the website.';
        $recipient = get_option('agentify_recipient') ?: get_option('admin_email');
        $headers = $reply_to ? ['Reply-To: ' . $reply_to] : [];
        $site = $config['site']['name'] ?? get_bloginfo('name');
        $sent = wp_mail($recipient, $tag . $write['title'] . ' - ' . $site . ' (' . $reference . ')', implode("\n", $lines), $headers);
        if (!$sent) {
            return self::refuse('The site could not send this right now. Nothing was sent; please try again later.', 502);
        }
        return ['ok' => true, 'reference' => $reference, 'test' => $test,
            'summary' => sprintf('%s sent to %s%s.', $write['title'], $config['site']['org'] ?? $site, $test ? ' (marked as a test)' : '')];
    }

    private static function refuse(string $reason, int $status = 400): WP_REST_Response
    {
        return new WP_REST_Response(['ok' => false, 'reason' => $reason], $status);
    }

    private static function within_limit(string $key, int $max, int $window): bool
    {
        $count = (int) get_transient($key);
        if ($count >= $max) {
            return false;
        }
        set_transient($key, $count + 1, $window);
        return true;
    }

    private static function reference(): string
    {
        return 'AG-' . strtoupper(substr(bin2hex(random_bytes(4)), 0, 6));
    }
}
