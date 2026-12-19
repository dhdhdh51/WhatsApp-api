<?php
declare(strict_types=1);

/**
 * Cron: every hour.  17 * * * *  php bin/app_ping.php
 * Sends a silent Firebase message to every BC phone running app 1.0.14 or newer. Firebase answers
 * "UNREGISTERED" once the app has been removed, and Fcm::pushToBc then records the uninstall
 * (app_tokens.uninstalled_at, bcs.app_uninstalled_at). Older app versions are skipped because
 * they would show an empty notification for this message.
 */

if (PHP_SAPI !== 'cli') {
    exit("CLI only\n");
}
require __DIR__ . '/../src/bootstrap.php';

use App\App;
use App\DB;
use App\Fcm;

const MIN_SILENT_VERSION = 14;

if (!Fcm::enabled()) {
    exit(0);
}
$sent = 0;
$dead = 0;
$bcs = [];
foreach (DB::all('SELECT id, bc_id, device FROM app_tokens WHERE fcm_token IS NOT NULL') as $t) {
    $v = App::versionFromDevice((string) $t['device']);
    if ($v === null || (int) substr($v, strrpos($v, '.') + 1) < MIN_SILENT_VERSION) {
        continue;
    }
    $bcs[(int) $t['bc_id']] = true;
}
foreach (array_keys($bcs) as $bcId) {
    $before = (int) DB::val('SELECT COUNT(*) FROM app_tokens WHERE bc_id = ? AND fcm_token IS NOT NULL', [$bcId]);
    $reached = Fcm::pushToBc($bcId, ['id' => 0, 'kind' => 'ping']);
    DB::exec('UPDATE app_tokens SET pinged_at = NOW() WHERE bc_id = ?', [$bcId]);
    $sent += $reached;
    $dead += $before - (int) DB::val('SELECT COUNT(*) FROM app_tokens WHERE bc_id = ? AND fcm_token IS NOT NULL', [$bcId]);
}
echo date('Y-m-d H:i') . " app_ping: bcs=" . count($bcs) . " reached=$sent uninstalled_now=$dead\n";
