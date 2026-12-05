<?php
require_once __DIR__ . '/../helpers/env.php';

header('Content-Type: application/json; charset=utf-8');

$tanggal = trim($_GET['tanggal'] ?? '');
$date = DateTime::createFromFormat('!Y-m-d', $tanggal);
if (!$date || $date->format('Y-m-d') !== $tanggal) {
    http_response_code(400);
    echo json_encode(['status' => 'error', 'message' => 'Format tanggal harus YYYY-MM-DD']);
    exit;
}

$db = getDbConfig();

try {
    $pdo = new PDO(
        "mysql:host={$db['host']};port={$db['port']};dbname={$db['name']};charset=utf8mb4",
        $db['user'],
        $db['pass'],
        [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]
    );
    $stmt = $pdo->prepare(
        "SELECT TIME_FORMAT(jam_mulai, '%H:%i') AS jam_mulai, durasi
         FROM booking
         WHERE tanggal = :tanggal
           AND status NOT IN ('canceled', 'dibatalkan')
         ORDER BY jam_mulai"
    );
    $stmt->execute(['tanggal' => $tanggal]);

    $jamTerisi = [];
    foreach ($stmt->fetchAll(PDO::FETCH_ASSOC) as $booking) {
        $mulai = ((int)substr($booking['jam_mulai'], 0, 2) * 60) + (int)substr($booking['jam_mulai'], 3, 2);
        for ($offset = 0; $offset < (int)$booking['durasi']; $offset++) {
            $menit = $mulai + ($offset * 60);
            if ($menit < 1440) $jamTerisi[] = sprintf('%02d:%02d', intdiv($menit, 60), $menit % 60);
        }
    }

    $jamTerisi = array_values(array_unique($jamTerisi));
    sort($jamTerisi);
    echo json_encode(['jam_terisi' => $jamTerisi]);
} catch (PDOException $e) {
    error_log('cek_jadwal.php: ' . $e->getMessage());
    http_response_code(500);
    echo json_encode(['status' => 'error', 'message' => 'Gagal memuat jadwal']);
}
