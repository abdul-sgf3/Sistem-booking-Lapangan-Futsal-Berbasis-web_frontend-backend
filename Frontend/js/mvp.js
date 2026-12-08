(function () {
    'use strict';

    const apiBase = /localhost|127\.0\.0\.1/.test(location.hostname)
        ? 'http://localhost/vincent-arena/Backend/API'
        : 'https://sistem-booking-lapangan-futsal-berbasis-webfron-production.up.railway.app/API';

    window.handleLogout = async function () {
        try {
            const response = await fetch(apiBase + '/auth/logout.php', {
                method: 'POST',
                credentials: 'include',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ type: 'user' })
            });
            if (!response.ok) throw new Error('Logout API: HTTP ' + response.status);

            const result = await response.json();
            if (result.status !== 'success') {
                throw new Error(result.message || 'Logout API gagal');
            }
        } catch (error) {
            console.error('Logout API gagal; melanjutkan logout lokal.', error);
        } finally {
            if (typeof window.gtag === 'function') {
                window.gtag('config', 'G-81JS1FC1W7', { user_id: null, send_page_view: false });
                window.gtag('set', 'user_properties', { login_status: 'anonymous' });
            }
            localStorage.clear();
            sessionStorage.clear();
            window.location.href = 'login.html';
        }
    };

    window.cekJamTersedia = async function (tanggalPilihan) {
        const response = await fetch(
            apiBase + '/customer/cek_jadwal.php?tanggal=' + encodeURIComponent(tanggalPilihan),
            { credentials: 'include' }
        );
        if (!response.ok) throw new Error('Gagal memuat jadwal: HTTP ' + response.status);

        const result = await response.json();
        if (!Array.isArray(result.jam_terisi)) {
            throw new Error(result.message || 'Respons API tidak berisi jam_terisi');
        }

        const jamTerisi = new Set(result.jam_terisi.map(jam => String(jam).slice(0, 5)));
        document.querySelectorAll('button[data-jam]').forEach(button => {
            if (button.dataset.teksAwal === undefined) button.dataset.teksAwal = button.textContent.trim();
            if (button.dataset.warnaAwal === undefined) {
                button.dataset.warnaAwal = JSON.stringify({
                    background: button.style.backgroundColor,
                    color: button.style.color,
                    border: button.style.borderColor
                });
            }

            const penuh = jamTerisi.has(button.dataset.jam.slice(0, 5));
            button.disabled = penuh;
            button.classList.toggle('abu-abu', penuh);
            button.textContent = penuh ? 'Penuh' : button.dataset.teksAwal;
            const warna = penuh
                ? { background: '#e5e7eb', color: '#6b7280', border: '#d1d5db' }
                : JSON.parse(button.dataset.warnaAwal);
            button.style.backgroundColor = warna.background;
            button.style.color = warna.color;
            button.style.borderColor = warna.border;
        });
    };
})();
