<?php
require_once __DIR__ . '/bitrix-config.php';

header('Content-Type: application/json; charset=utf-8');

set_exception_handler(function ($exception) {
    logError('Unhandled exception: ' . $exception->getMessage() . ' in ' . $exception->getFile() . ':' . $exception->getLine());
    respond(false, 'Ошибка сервера при обработке заявки', 500);
});

set_error_handler(function ($severity, $message, $file, $line) {
    if (!(error_reporting() & $severity)) {
        return false;
    }

    throw new ErrorException($message, 0, $severity, $file, $line);
});

register_shutdown_function(function () {
    $error = error_get_last();
    if ($error === null) {
        return;
    }

    $fatalTypes = [E_ERROR, E_PARSE, E_CORE_ERROR, E_COMPILE_ERROR, E_USER_ERROR];
    if (!in_array($error['type'], $fatalTypes, true)) {
        return;
    }

    logError('Fatal error: ' . $error['message'] . ' in ' . $error['file'] . ':' . $error['line']);

    if (!headers_sent()) {
        header('Content-Type: application/json; charset=utf-8');
    }

    http_response_code(500);
    echo json_encode([
        'success' => false,
        'message' => 'Ошибка сервера при обработке заявки',
    ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
});

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(204);
    exit;
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    respond(false, 'Метод не поддерживается', 405);
}

$input = $_POST;
if (empty($input)) {
    $raw = file_get_contents('php://input');
    $json = json_decode($raw, true);
    if (is_array($json)) {
        $input = $json;
    }
}

// Honeypot: бот заполнил скрытое поле — отвечаем успехом, но в CRM не отправляем.
if (!empty($input['website'] ?? '')) {
    respond(true, 'Заявка принята');
}

$name = clean($input['name'] ?? '');
$phone = clean($input['phone'] ?? '');
$email = clean($input['email'] ?? '');
$company = clean($input['company'] ?? '');
$message = clean($input['message'] ?? '');
$formType = clean($input['form_type'] ?? 'request');
$product = clean($input['product'] ?? '');
$equipmentType = clean($input['equipment_type'] ?? '');
$pageTitle = clean($input['page_title'] ?? '');
$pageUrl = clean($input['page_url'] ?? '');
$referrer = clean($input['referrer'] ?? '');
$userAgent = clean($input['user_agent'] ?? '');

if ($name === '' || $phone === '') {
    respond(false, 'Заполните имя и телефон', 422);
}

if ($email !== '' && !filter_var($email, FILTER_VALIDATE_EMAIL)) {
    respond(false, 'Проверьте email', 422);
}

$webhookBase = trim((string) BITRIX_WEBHOOK_BASE);
if ($webhookBase === '' || strpos($webhookBase, 'PASTE_BITRIX24') !== false) {
    respond(false, 'Не настроен BITRIX_WEBHOOK_BASE в bitrix-config.php', 500);
}

$utm = [];
foreach (['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'] as $key) {
    $utm[$key] = clean($input[$key] ?? '');
}

$titleParts = [];
$titleParts[] = 'Заявка с сайта STOLAB.KZ';
if ($formType === 'service') {
    $titleParts[] = 'сервис';
} elseif ($formType === 'catalog') {
    $titleParts[] = 'каталог';
} else {
    $titleParts[] = 'КП/консультация';
}
if ($product !== '') {
    $titleParts[] = mb_substr($product, 0, 120);
}
$title = implode(' — ', $titleParts);

$comments = buildComments([
    'Тип формы' => $formType,
    'Товар / интерес' => $product,
    'Тип оборудования' => $equipmentType,
    'Комментарий клиента' => $message,
    'Компания' => $company,
    'Страница' => $pageTitle,
    'URL страницы' => $pageUrl,
    'Referrer' => $referrer,
    'UTM source' => $utm['utm_source'],
    'UTM medium' => $utm['utm_medium'],
    'UTM campaign' => $utm['utm_campaign'],
    'UTM content' => $utm['utm_content'],
    'UTM term' => $utm['utm_term'],
    'User-Agent' => $userAgent,
    'IP' => $_SERVER['REMOTE_ADDR'] ?? '',
]);

$fields = [
    'title' => $title,
    'name' => $name,
    'companyTitle' => $company,
    'sourceId' => 'WEB',
    'sourceDescription' => 'stolab.kz website form',
    'opened' => 'Y',
    'comments' => $comments,
    'fm' => [],
];

if ((int) CRM_ASSIGNED_BY_ID > 0) {
    $fields['assignedById'] = (int) CRM_ASSIGNED_BY_ID;
}
if ($phone !== '') {
    $fields['fm'][] = ['typeId' => 'PHONE', 'valueType' => 'WORK', 'value' => $phone];
}
if ($email !== '') {
    $fields['fm'][] = ['typeId' => 'EMAIL', 'valueType' => 'WORK', 'value' => $email];
}
if ($utm['utm_source'] !== '') $fields['utmSource'] = $utm['utm_source'];
if ($utm['utm_medium'] !== '') $fields['utmMedium'] = $utm['utm_medium'];
if ($utm['utm_campaign'] !== '') $fields['utmCampaign'] = $utm['utm_campaign'];
if ($utm['utm_content'] !== '') $fields['utmContent'] = $utm['utm_content'];
if ($utm['utm_term'] !== '') $fields['utmTerm'] = $utm['utm_term'];

$result = bitrixCall('crm.item.add', [
    'entityTypeId' => 1,
    'fields' => $fields,
]);

if (!$result['ok'] && CRM_ENABLE_LEGACY_FALLBACK) {
    $legacyFields = [
        'TITLE' => $title,
        'NAME' => $name,
        'COMPANY_TITLE' => $company,
        'SOURCE_ID' => 'WEB',
        'SOURCE_DESCRIPTION' => 'stolab.kz website form',
        'OPENED' => 'Y',
        'COMMENTS' => $comments,
        'PHONE' => [['VALUE' => $phone, 'VALUE_TYPE' => 'WORK']],
    ];
    if ((int) CRM_ASSIGNED_BY_ID > 0) $legacyFields['ASSIGNED_BY_ID'] = (int) CRM_ASSIGNED_BY_ID;
    if ($email !== '') $legacyFields['EMAIL'] = [['VALUE' => $email, 'VALUE_TYPE' => 'WORK']];
    if ($utm['utm_source'] !== '') $legacyFields['UTM_SOURCE'] = $utm['utm_source'];
    if ($utm['utm_medium'] !== '') $legacyFields['UTM_MEDIUM'] = $utm['utm_medium'];
    if ($utm['utm_campaign'] !== '') $legacyFields['UTM_CAMPAIGN'] = $utm['utm_campaign'];
    if ($utm['utm_content'] !== '') $legacyFields['UTM_CONTENT'] = $utm['utm_content'];
    if ($utm['utm_term'] !== '') $legacyFields['UTM_TERM'] = $utm['utm_term'];

    $legacy = bitrixCall('crm.lead.add', [
        'fields' => $legacyFields,
        'params' => ['REGISTER_SONET_EVENT' => 'Y'],
    ]);
    if ($legacy['ok']) {
        respond(true, 'Заявка отправлена', 200, ['method' => 'crm.lead.add', 'result' => $legacy['result']]);
    }
}

if (!$result['ok']) {
    logError('Bitrix error: ' . json_encode($result, JSON_UNESCAPED_UNICODE));
    respond(false, 'Bitrix24 не принял заявку. Проверьте вебхук и права CRM.', 502, ['details' => $result['error'] ?? null]);
}

respond(true, 'Заявка отправлена', 200, ['method' => 'crm.item.add', 'result' => $result['result']]);

function clean($value): string
{
    if (is_array($value)) return '';
    $value = trim((string) $value);
    $value = preg_replace('/[\x00-\x1F\x7F]/u', ' ', $value);
    return mb_substr($value, 0, 2000);
}

function buildComments(array $data): string
{
    $lines = [];
    foreach ($data as $key => $value) {
        $value = trim((string) $value);
        if ($value === '') continue;
        $lines[] = $key . ': ' . $value;
    }
    return implode("\n", $lines);
}

function buildWebhookUrl(string $method): string
{
    $base = trim((string) BITRIX_WEBHOOK_BASE);
    if (preg_match('~/' . preg_quote($method, '~') . '(\.json)?/?$~', $base)) {
        return $base;
    }
    return rtrim($base, '/') . '/' . $method . '.json';
}

function bitrixCall(string $method, array $payload): array
{
    $url = buildWebhookUrl($method);
    $json = json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);

    $ch = curl_init($url);
    curl_setopt_array($ch, [
        CURLOPT_POST => true,
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_HTTPHEADER => [
            'Content-Type: application/json',
            'Accept: application/json',
        ],
        CURLOPT_POSTFIELDS => $json,
        CURLOPT_CONNECTTIMEOUT => 8,
        CURLOPT_TIMEOUT => 18,
    ]);
    $body = curl_exec($ch);
    $curlError = curl_error($ch);
    $httpCode = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);

    if ($body === false) {
        return ['ok' => false, 'error' => $curlError ?: 'curl_error', 'http' => $httpCode];
    }

    $decoded = json_decode($body, true);
    if (!is_array($decoded)) {
        return ['ok' => false, 'error' => 'invalid_json_response', 'http' => $httpCode, 'body' => mb_substr($body, 0, 500)];
    }

    if (isset($decoded['error'])) {
        return ['ok' => false, 'error' => $decoded, 'http' => $httpCode];
    }

    return ['ok' => $httpCode >= 200 && $httpCode < 300, 'result' => $decoded['result'] ?? $decoded, 'http' => $httpCode];
}

function logError(string $message): void
{
    if (!defined('CRM_LOG_ERRORS') || !CRM_LOG_ERRORS) return;
    $line = '[' . date('Y-m-d H:i:s') . '] ' . $message . PHP_EOL;
    @file_put_contents(__DIR__ . '/lead-errors.log', $line, FILE_APPEND | LOCK_EX);
}

function respond(bool $success, string $message, int $status = 200, array $extra = []): void
{
    http_response_code($status);
    echo json_encode(array_merge(['success' => $success, 'message' => $message], $extra), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}
