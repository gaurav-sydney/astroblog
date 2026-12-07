<?php
/**
 * AutomationWorker hero: the capped server engine (agent assistant factory, server engine; FE-175 design, FE-182).
 *
 * A reader with no AI key of their own still gets the generative hero, on the site's key, within hard limits. A reader's
 * own key (BYOK, set in the assistant's settings) always goes direct to their provider and never comes here.
 *
 *   GET  /api/hero.php   {"enabled": bool, "model": "...", "reason": "..."}: whether the hero may use this engine now
 *   POST /api/hero.php   an OpenAI-compatible chat completion request; streamed back as server-sent events
 *
 * Configuration and the key live outside the web root, never in the repository:
 *   ~/fx-config/aw-hero.json      {"enabled", "until", "model", "max_tokens", "monthly_token_budget",
 *                                  "daily_requests", "per_ip_hour", "allowed_origins", "upstream"}
 *   ~/fx-config/aw-anthropic.key  the API key (mode 600)
 * State (counters only, no reader data) is in ~/fx-state/aw-hero/. Switching off: set "enabled": false, or let "until"
 * pass. Nothing about the reader is stored: counters are keyed by a salted hash of the IP and the hour.
 */
declare(strict_types=1);

$home = realpath(__DIR__ . '/../../../..') ?: '';
$configFile = $home . '/fx-config/aw-hero.json';
$keyFile = $home . '/fx-config/aw-anthropic.key';
$stateDir = $home . '/fx-state/aw-hero';

header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

function reply(int $status, array $body): void
{
    http_response_code($status);
    header('Content-Type: application/json');
    echo json_encode($body);
    exit;
}

$config = is_readable($configFile) ? json_decode((string) file_get_contents($configFile), true) : null;
if (!is_array($config)) {
    reply(200, ['enabled' => false, 'reason' => 'not configured']);
}
$today = gmdate('Y-m-d');
$month = gmdate('Y-m');
@mkdir($stateDir, 0700, true);

/** Read-modify-write a small JSON counter file under an exclusive lock. */
function counter(string $file, callable $change): array
{
    $handle = fopen($file, 'c+');
    if (!$handle) {
        return [];
    }
    flock($handle, LOCK_EX);
    $data = json_decode((string) stream_get_contents($handle), true) ?: [];
    $data = $change($data);
    ftruncate($handle, 0);
    rewind($handle);
    fwrite($handle, json_encode($data));
    fflush($handle);
    flock($handle, LOCK_UN);
    fclose($handle);
    return $data;
}

function peek(string $file): array
{
    return is_readable($file) ? (json_decode((string) file_get_contents($file), true) ?: []) : [];
}

/** Why the engine may not answer now, or null when it may. */
function closed(array $config, string $stateDir, string $today, string $month): ?string
{
    if (empty($config['enabled'])) {
        return 'switched off';
    }
    if (!empty($config['until']) && $today > $config['until']) {
        return 'the testing window has ended';
    }
    $usage = peek("$stateDir/month-$month.json");
    if (($usage['tokens'] ?? 0) >= (int) ($config['monthly_token_budget'] ?? 0)) {
        return 'the monthly budget is used';
    }
    $day = peek("$stateDir/day-$today.json");
    if (($day['requests'] ?? 0) >= (int) ($config['daily_requests'] ?? 0)) {
        return 'the daily limit is reached';
    }
    return null;
}

$why = closed($config, $stateDir, $today, $month);
if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    reply(200, ['enabled' => $why === null, 'model' => $config['model'] ?? null, 'reason' => $why]);
}
if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    reply(405, ['error' => 'POST a chat completion request']);
}
$origin = (string) ($_SERVER['HTTP_ORIGIN'] ?? '');
if (!in_array($origin, $config['allowed_origins'] ?? [], true)) {
    reply(403, ['error' => 'This engine answers only the site\'s own pages.']);
}
if ($why !== null) {
    reply(429, ['error' => "The site's AI engine is not available: $why. Add your own AI key in the assistant's settings to keep going."]);
}
$key = is_readable($keyFile) ? trim((string) file_get_contents($keyFile)) : '';
if ($key === '') {
    reply(503, ['error' => 'The site\'s AI engine has no key.']);
}

// Rate limit per visitor per hour: a salted hash, never the address itself.
$salt = hash('sha256', $key . $month);
$visitor = hash('sha256', $salt . ($_SERVER['REMOTE_ADDR'] ?? '') . gmdate('YmdH'));
$hour = counter("$stateDir/hour-" . gmdate('YmdH') . '.json', function (array $d) use ($visitor) {
    $d[$visitor] = ($d[$visitor] ?? 0) + 1;
    return $d;
});
if (($hour[$visitor] ?? 0) > (int) ($config['per_ip_hour'] ?? 0)) {
    reply(429, ['error' => 'Too many questions from here this hour. Try again later, or add your own AI key in the assistant\'s settings.']);
}
counter("$stateDir/day-$today.json", function (array $d) {
    $d['requests'] = ($d['requests'] ?? 0) + 1;
    return $d;
});

$raw = (string) file_get_contents('php://input');
if (strlen($raw) > 600000) {
    reply(413, ['error' => 'The request is too large.']);
}
// Decoded as objects, not arrays, so an empty JSON object (a tool with no parameters) stays {} when re-encoded.
$in = json_decode($raw);
if (!is_object($in) || !is_array($in->messages ?? null)) {
    reply(400, ['error' => 'Send messages.']);
}
// Only what the hero needs passes through; the model and the token ceiling are the site's.
$out = [
    'model' => $config['model'],
    'messages' => array_slice($in->messages, -40),
    'max_tokens' => min((int) ($in->max_tokens ?? $config['max_tokens']), (int) $config['max_tokens']),
    'stream' => true,
    'stream_options' => ['include_usage' => true],
];
if (!empty($in->tools) && is_array($in->tools)) {
    $out['tools'] = array_slice($in->tools, 0, 12);
    if (isset($in->tool_choice)) {
        $out['tool_choice'] = $in->tool_choice;
    }
}

// Stream the provider's events straight through, and count the tokens its usage event reports.
@ini_set('zlib.output_compression', '0');
while (ob_get_level() > 0) {
    ob_end_flush();
}
header('Content-Type: text/event-stream');
header('X-Accel-Buffering: no');
$tokens = 0;
$tail = '';
$ch = curl_init($config['upstream'] ?? 'https://api.anthropic.com/v1/chat/completions');
curl_setopt_array($ch, [
    CURLOPT_POST => true,
    CURLOPT_POSTFIELDS => json_encode($out),
    CURLOPT_HTTPHEADER => ['Content-Type: application/json', 'Authorization: Bearer ' . $key],
    CURLOPT_TIMEOUT => 120,
    CURLOPT_WRITEFUNCTION => function ($ch, string $chunk) use (&$tokens, &$tail) {
        echo $chunk;
        flush();
        $tail .= $chunk;
        while (($nl = strpos($tail, "\n")) !== false) {
            $line = trim(substr($tail, 0, $nl));
            $tail = substr($tail, $nl + 1);
            if (str_starts_with($line, 'data:') && str_contains($line, '"usage"')) {
                $event = json_decode(trim(substr($line, 5)), true);
                $usage = $event['usage'] ?? null;
                if (is_array($usage)) {
                    $tokens = (int) ($usage['total_tokens'] ?? (($usage['prompt_tokens'] ?? 0) + ($usage['completion_tokens'] ?? 0)));
                }
            }
        }
        return strlen($chunk);
    },
]);
$ok = curl_exec($ch);
$status = curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
curl_close($ch);
if (!$ok || $status >= 400) {
    // On its own line: the provider's error body may not end with a newline.
    echo "\n\ndata: " . json_encode(['error' => ['message' => "The site's AI engine could not use its provider (HTTP $status)."]]) . "\n\n";
}
counter("$stateDir/month-$month.json", function (array $d) use ($tokens) {
    $d['tokens'] = ($d['tokens'] ?? 0) + $tokens;
    $d['requests'] = ($d['requests'] ?? 0) + 1;
    return $d;
});
