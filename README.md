# Vincent'SQ Arena - Sistem Booking Lapangan Futsal Berbasis Web

Dokumentasi teknis untuk menjalankan proyek Sistem Booking Lapangan Futsal (Frontend & Backend).

## Prasyarat (Requirements)
Sebelum menjalankan proyek ini, pastikan Anda sudah menginstal:
1. **Web Server:** XAMPP atau Laragon (PHP versi 7.4 atau lebih baru).
2. **Database:** MySQL (biasanya sudah termasuk dalam XAMPP/Laragon).
3. **Code Editor:** Visual Studio Code.
4. **Ekstensi:** Live Server (untuk VS Code).

---

## Struktur Folder
- `Frontend/`: Berisi kode HTML, CSS, dan JavaScript untuk tampilan pengguna.
- `Backend/`: Berisi kode PHP (REST API) untuk memproses data.
- `db/`: Berisi file SQL untuk struktur database.
- `postman/`: Koleksi untuk testing API (opsional).

---

## Cara Menjalankan Proyek

### 1. Menyiapkan Database (Backend)
1. Nyalakan modul **Apache** dan **MySQL** di XAMPP/Laragon Control Panel.
2. Buka browser dan akses `http://localhost/phpmyadmin`.
3. Buat database baru dengan nama `vincent_sqdb` (atau sesuaikan dengan nama di kode).
4. Klik tab **Import**, pilih file `.sql` yang ada di dalam folder `db/` (jika ada), lalu klik **Go**.
   *(Jika tidak ada file `.sql`, buat tabel secara manual sesuai skema di kode).*

### 2. Konfigurasi Backend (PHP)
1. Buka file `Backend/config.php`.
2. Sesuaikan pengaturan koneksi database dengan lingkungan lokal Anda:
   ```php
   $host = "localhost";
   $user = "root";
   $pass = ""; // Biasanya kosong di XAMPP
   $db   = "vincent_sqdb";
