<?php
// ============================================================
// admin/booking_status.php - Ubah status booking
// POST /API/admin/booking_status.php   Body: { id, status }
// POST /API/admin/bookings/{id}/status Body: { status }
// status: pending | confirmed | completed | canceled
// ============================================================

require_once '../config.php';

requireMethod('POST');
requireAdminLogin();
expireUnpaidBookings($conn);

$input  = getJsonInput();
$id     = getRequestId($input, ['id', 'booking_id']);
$status = $input['status'] ?? '';
$reasonInput = $input['alasan_pembatalan'] ?? '';
$reasonNoteInput = $input['catatan_pembatalan'] ?? '';
$allowedReasons = ['proof_invalid', 'slot_unavailable', 'customer_request', 'other'];

if ($id <= 0 || !in_array($status, ['pending', 'confirmed', 'completed', 'canceled'], true)) {
    sendError('Data tidak valid', 400);
}
if (!is_string($reasonInput) || !is_string($reasonNoteInput)) {
    sendError('Alasan pembatalan tidak valid', 400);
}
$reason = trim($reasonInput);
$reasonNote = trim($reasonNoteInput);
if ($status === 'canceled') {
    if (!in_array($reason, $allowedReasons, true)) {
        sendError('Pilih alasan pembatalan yang valid', 400);
    }
    if (mb_strlen($reasonNote) > 500) {
        sendError('Catatan pembatalan maksimal 500 karakter', 400);
    }
    if ($reason === 'other' && $reasonNote === '') {
        sendError('Jelaskan alasan pembatalan lainnya', 400);
    }
} else {
    $reason = '';
    $reasonNote = '';
}

$stmt = mysqli_prepare($conn,
    "SELECT id, id_lapangan, tanggal, jam_mulai, durasi, status FROM booking WHERE id = ? LIMIT 1");
mysqli_stmt_bind_param($stmt, "i", $id);
mysqli_stmt_execute($stmt);
$booking = mysqli_fetch_assoc(mysqli_stmt_get_result($stmt));

if (!$booking) sendError('Booking tidak ditemukan', 404);
if (
    ($booking['status'] === 'pending' && !in_array($status, ['confirmed', 'canceled'], true))
    || ($booking['status'] === 'confirmed' && !in_array($status, ['completed', 'canceled'], true))
    || in_array($booking['status'], ['completed', 'canceled'], true)
) {
    sendError('Perubahan status booking tidak diizinkan', 400);
}

mysqli_begin_transaction($conn);
try {
    $stmt = mysqli_prepare($conn, "SELECT id FROM lapangan WHERE id = ? FOR UPDATE");
    mysqli_stmt_bind_param($stmt, "i", $booking['id_lapangan']);
    mysqli_stmt_execute($stmt);
    if (!mysqli_fetch_assoc(mysqli_stmt_get_result($stmt))) {
        mysqli_rollback($conn);
        sendError('Lapangan booking tidak ditemukan', 404);
    }

    if ($status === 'confirmed') {
        $start = $booking['jam_mulai'];
        $end = minutesToTime(timeToMinutes($start) + ((int)$booking['durasi'] * 60));
        $conflicts = findBookingConflicts(
            $conn,
            (int)$booking['id_lapangan'],
            $booking['tanggal'],
            $start,
            $end
        );
        $conflicts = array_values(array_filter($conflicts, function ($conflict) use ($id) {
            return $conflict['tipe'] !== 'booking' || $conflict['id'] !== $id;
        }));
        if ($conflicts) {
            mysqli_rollback($conn);
            sendErrorData('Jadwal booking berbenturan dengan pemesanan atau blok lapangan lain.', [
                'conflicts' => $conflicts,
            ], 409);
        }
    }

    $stmt = mysqli_prepare($conn,
        "UPDATE booking
            SET status = ?,
                canceled_at = IF(? = 'canceled', NOW(), NULL),
                alasan_pembatalan = IF(? = 'canceled', ?, NULL),
                catatan_pembatalan = IF(? = 'canceled', ?, NULL)
          WHERE id = ?");
    mysqli_stmt_bind_param($stmt, "ssssssi", $status, $status, $status, $reason, $status, $reasonNote, $id);
    mysqli_stmt_execute($stmt);

    if ($status === 'confirmed') {
        // Hapus jadwal lama booking ini, lalu isi slot per jam
        $stmt = mysqli_prepare($conn, "DELETE FROM jadwal WHERE booking_id = ?");
        mysqli_stmt_bind_param($stmt, "i", $id);
        mysqli_stmt_execute($stmt);

        $start_min = timeToMinutes($booking['jam_mulai']);
        for ($i = 0; $i < (int)$booking['durasi']; $i++) {
            $jam = minutesToTime($start_min + $i * 60);
            $stmt = mysqli_prepare($conn,
                "INSERT INTO jadwal (id_lapangan, tanggal, jam, status, booking_id)
                 VALUES (?, ?, ?, 'booked', ?)");
            mysqli_stmt_bind_param($stmt, "issi", $booking['id_lapangan'], $booking['tanggal'], $jam, $id);
            mysqli_stmt_execute($stmt);
        }
    } elseif ($status === 'canceled') {
        $stmt = mysqli_prepare($conn, "DELETE FROM jadwal WHERE booking_id = ?");
        mysqli_stmt_bind_param($stmt, "i", $id);
        mysqli_stmt_execute($stmt);
    }

    mysqli_commit($conn);
} catch (Throwable $e) {
    mysqli_rollback($conn);
    throw $e;
}

sendResponse(['id' => $id, 'status' => $status], 'Status berhasil diubah');
?>
