<?php
/**
 * Настройки передачи заявок STOLAB.KZ в Bitrix24 CRM.
 *
 * 1) В Bitrix24 откройте: Приложения / Developer resources / Входящий вебхук.
 * 2) Дайте права CRM.
 * 3) Скопируйте базовый URL вебхука вида:
 *    https://your-domain.bitrix24.kz/rest/1/xxxxxxxxxxxx/
 * 4) Вставьте его ниже в BITRIX_WEBHOOK_BASE.
 *
 * Важно: не вставляйте вебхук в JS/HTML — это секретный ключ.
 */

define('BITRIX_WEBHOOK_BASE', 'https://stolab.bitrix24.kz/rest/79/zmjo6gukv3nijoel/');

define('CRM_ASSIGNED_BY_ID', 0); // ID ответственного менеджера в Bitrix24, 0 = пользователь вебхука.
define('CRM_ENABLE_LEGACY_FALLBACK', true); // Если crm.item.add недоступен, попробовать crm.lead.add.
define('CRM_LOG_ERRORS', true);
