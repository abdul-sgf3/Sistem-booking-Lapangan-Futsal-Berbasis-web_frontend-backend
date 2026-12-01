-- Jalankan satu kali pada database yang sudah berisi tabel booking.
ALTER TABLE `booking`
  ADD COLUMN `alasan_pembatalan` varchar(40) DEFAULT NULL AFTER `canceled_at`,
  ADD COLUMN `catatan_pembatalan` text DEFAULT NULL AFTER `alasan_pembatalan`;
