(function () {
  'use strict';

  const isLocalAdminHost = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
  const API_BASE = isLocalAdminHost
    ? `${location.protocol}//${location.hostname}/vincent-arena/Backend/API`
    : 'https://sistem-booking-lapangan-futsal-berbasis-webfron-production.up.railway.app/API';
  const STATUS_LABEL = {
    pending: 'Menunggu',
    confirmed: 'Dikonfirmasi',
    completed: 'Selesai',
    canceled: 'Dibatalkan'
  };
  const CANCEL_REASON_LABEL = {
    proof_invalid: 'Bukti pembayaran tidak valid',
    slot_unavailable: 'Jadwal tidak tersedia / bentrok',
    customer_request: 'Permintaan pelanggan',
    other: 'Lainnya'
  };
  const $ = (selector, root) => (root || document).querySelector(selector);
  const esc = value => String(value == null ? '' : value).replace(/[&<>"']/g, ch => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[ch]));
  const pad = n => String(n).padStart(2, '0');
  const dateInputValue = date => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  const toDate = value => {
    const parts = String(value || '').slice(0, 10).split('-').map(Number);
    return parts.length === 3 && parts.every(Number.isFinite) ? new Date(parts[0], parts[1] - 1, parts[2]) : null;
  };
  const formatDate = value => {
    const date = toDate(value);
    return date ? new Intl.DateTimeFormat('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(date) : '-';
  };
  const formatShortDate = value => {
    const date = toDate(value);
    return date ? new Intl.DateTimeFormat('id-ID', { day: '2-digit', month: 'short', year: 'numeric' }).format(date) : '-';
  };
  const formatTime = value => String(value || '').slice(0, 5);
  const formatMoney = value => 'Rp ' + Number(value || 0).toLocaleString('id-ID');
  const endTime = booking => {
    const [hour, minute] = formatTime(booking.jam_mulai).split(':').map(Number);
    const total = (hour || 0) * 60 + (minute || 0) + (Number(booking.durasi) || 1) * 60;
    return `${pad(Math.floor(total / 60) % 24)}:${pad(total % 60)}`;
  };
  const statusClass = status => STATUS_LABEL[status] ? status : 'pending';
  const statusText = booking => {
    if (booking.status === 'pending') return booking.bukti_url || booking.bukti_pembayaran ? 'Perlu verifikasi' : 'Belum ada bukti';
    return STATUS_LABEL[booking.status] || booking.status || 'Status tidak diketahui';
  };
  const proofUrl = booking => booking.bukti_url || booking.bukti_pembayaran || '';
  const bookingDate = booking => String(booking.tanggal || '').slice(0, 10);
  const timeRange = booking => `${formatTime(booking.jam_mulai)}–${endTime(booking)}`;

  let toastTimer;
  function toast(message, error) {
    let node = $('#adminToast');
    if (!node) {
      node = document.createElement('div');
      node.id = 'adminToast';
      node.className = 'admin-toast';
      node.setAttribute('role', 'status');
      document.body.appendChild(node);
    }
    node.textContent = message;
    node.classList.toggle('error', !!error);
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => node.remove(), 4200);
  }

  async function api(path, options) {
    let response;
    try {
      response = await fetch(API_BASE + path, Object.assign({
        credentials: 'include',
        cache: 'no-store',
        headers: { Accept: 'application/json' }
      }, options || {}));
    } catch (error) {
      throw new Error('Tidak dapat terhubung ke server. Periksa koneksi lalu coba lagi.');
    }
    const payload = await response.json().catch(() => ({}));
    if (response.status === 401 || response.status === 403) {
      location.replace('admin_login.html');
      throw new Error('Sesi admin berakhir. Silakan masuk kembali.');
    }
    if (!response.ok || payload.status !== 'success') {
      throw new Error(payload.message || `Permintaan gagal (${response.status}).`);
    }
    return payload.data;
  }

  function setAdminIdentity() {
    let admin = {};
    try { admin = JSON.parse(localStorage.getItem('vsq_admin') || '{}'); } catch (error) { admin = {}; }
    const name = admin.nama || admin.name || (isLocalAdminHost ? 'Admin Lokal' : 'Admin');
    document.querySelectorAll('[data-admin-name]').forEach(node => { node.textContent = name; });
    document.querySelectorAll('[data-admin-initial]').forEach(node => { node.textContent = name.trim().charAt(0).toUpperCase() || 'A'; });
    const date = $('[data-header-date]');
    if (date) date.textContent = new Intl.DateTimeFormat('id-ID', {
      weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
    }).format(new Date());
  }

  function setPendingIndicators(bookings) {
    const count = bookings.filter(booking => booking.status === 'pending').length;
    document.querySelectorAll('[data-admin-pending-count]').forEach(node => {
      node.textContent = node.classList.contains('admin-notification-count')
        ? ''
        : (count > 99 ? '99+' : String(count));
      node.hidden = count === 0;
    });
  }

  function initNotifications() {
    const trigger = $('.admin-notifications');
    if (!trigger || !trigger.parentElement) return;

    const wrapper = document.createElement('div');
    wrapper.className = 'admin-notification-wrap';
    trigger.parentElement.insertBefore(wrapper, trigger);
    wrapper.appendChild(trigger);

    const panel = document.createElement('section');
    panel.className = 'admin-notification-panel';
    panel.id = 'adminNotificationPanel';
    panel.hidden = true;
    panel.setAttribute('role', 'region');
    panel.setAttribute('aria-label', 'Notifikasi booking');
    panel.innerHTML = `
      <header class="admin-notification-heading">
        <strong>Notifikasi booking</strong>
        <button type="button" class="admin-notification-close" aria-label="Tutup notifikasi">×</button>
      </header>
      <div class="admin-notification-list" aria-live="polite">
        <p class="admin-notification-state">Memuat notifikasi…</p>
      </div>
      <footer class="admin-notification-footer">
        <a href="admin_kelola_booking.html">Buka daftar booking</a>
      </footer>`;
    wrapper.appendChild(panel);
    trigger.setAttribute('aria-controls', panel.id);
    trigger.setAttribute('aria-haspopup', 'true');
    trigger.setAttribute('aria-expanded', 'false');

    const list = $('.admin-notification-list', panel);
    const closeButton = $('.admin-notification-close', panel);

    function close() {
      panel.hidden = true;
      trigger.setAttribute('aria-expanded', 'false');
    }

    function render(bookings) {
      const pending = bookings
        .filter(booking => booking.status === 'pending')
        .sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')));

      if (!pending.length) {
        list.innerHTML = '<p class="admin-notification-state">Tidak ada booking yang perlu ditinjau.</p>';
        return;
      }

      list.innerHTML = pending.map(booking => `
        <a class="admin-notification-item" href="admin_detail_booking.html?id=${encodeURIComponent(booking.id)}">
          <strong>${esc(booking.user_nama || 'Booking baru')}</strong>
          <span>${esc(booking.kode_booking || `#${booking.id}`)} · ${esc(booking.nama_lapangan || 'Lapangan')}</span>
          <small>${esc(formatDate(bookingDate(booking)))} · ${esc(timeRange(booking))}</small>
        </a>`).join('');
    }

    async function refresh() {
      list.innerHTML = '<p class="admin-notification-state">Memuat notifikasi…</p>';
      try {
        const bookings = await fetchBookings();
        setPendingIndicators(bookings);
        render(bookings);
      } catch (error) {
        list.innerHTML = `<p class="admin-notification-state admin-error">${esc(error.message)}</p>`;
      }
    }

    trigger.addEventListener('click', event => {
      event.preventDefault();
      const shouldOpen = panel.hidden;
      panel.hidden = !shouldOpen;
      trigger.setAttribute('aria-expanded', String(shouldOpen));
      if (shouldOpen) refresh();
    });
    closeButton.addEventListener('click', close);
    document.addEventListener('click', event => {
      if (!wrapper.contains(event.target)) close();
    });
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape' && !panel.hidden) {
        close();
        trigger.focus();
      }
    });
  }

  async function logout() {
    try {
      await api('/auth/logout.php', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ type: 'admin' })
      });
    } catch (error) {
      toast(error.message, true);
      return;
    }
    localStorage.removeItem('vsq_admin');
    location.replace('admin_login.html');
  }

  function statusBadge(booking) {
    const status = statusClass(booking.status);
    const extraClass = booking.status === 'pending' && !proofUrl(booking) ? ' no-proof' : '';
    return `<span class="admin-badge ${status}${extraClass}">${esc(statusText(booking))}</span>`;
  }

  function init() {
    setAdminIdentity();
    initNotifications();
    const logoutButton = $('[data-admin-logout]');
    if (logoutButton) {
      if (isLocalAdminHost) logoutButton.hidden = true;
      else logoutButton.addEventListener('click', logout);
    }

    const page = document.body.dataset.adminPage;
    if (page === 'schedule') initSchedule();
    if (page === 'bookings') initBookings();
    if (page === 'booking-detail') initDetail();
    if (page === 'reports') initReports();
    if (['courts', 'cashier', 'reports'].includes(page)) {
      fetchBookings().then(setPendingIndicators).catch(error => {
        console.error('Gagal memperbarui jumlah booking yang perlu ditinjau:', error);
      });
    }
  }

  function initReports() {
    const refreshButton = $('#reportRefresh');
    const summary = $('#reportSummary');

    async function load() {
      if (refreshButton) refreshButton.disabled = true;
      try {
        const stats = await api('/admin/statistik.php');
        if (!stats || typeof stats !== 'object') {
          throw new Error('Format data laporan dari server tidak sesuai.');
        }

        const values = [
          ['revenue', stats.pendapatan, formatMoney],
          ['bookings', stats.total_booking, value => Number(value).toLocaleString('id-ID')],
          ['customers', stats.total_user, value => Number(value).toLocaleString('id-ID')],
          ['courts', stats.total_lapangan, value => Number(value).toLocaleString('id-ID')]
        ];
        values.forEach(([key, rawValue, format]) => {
          const value = Number(rawValue);
          const node = $(`[data-report-value="${key}"]`);
          if (!Number.isFinite(value) || !node) {
            throw new Error('Data ringkasan laporan tidak lengkap.');
          }
          node.textContent = format(value);
        });
        if (summary) summary.textContent = 'Ringkasan seluruh data yang tersimpan.';
      } catch (error) {
        if (summary) summary.textContent = `Laporan belum dapat dimuat: ${error.message}`;
        if (summary) summary.classList.add('admin-error');
        toast(error.message, true);
      } finally {
        if (refreshButton) refreshButton.disabled = false;
      }
    }

    if (refreshButton) refreshButton.addEventListener('click', load);
    load();
  }

  async function fetchBookings() {
    const result = await api('/admin/booking_list.php?status=all');
    if (!Array.isArray(result)) throw new Error('Format data booking dari server tidak sesuai.');
    return result;
  }

  async function fetchCourts() {
    const result = await api('/admin/lapangan_list.php');
    if (!Array.isArray(result)) throw new Error('Format data lapangan dari server tidak sesuai.');
    return result;
  }

  function activeBooking(booking) {
    return booking.status !== 'canceled';
  }

  function courtTypeLabel(court) {
    const description = `${court.jenis_lapangan || ''} ${court.kategori || ''} ${court.deskripsi || ''} ${court.nama_lapangan || ''}`.toLocaleLowerCase('id');
    if (/\b(vip|premium)\b/.test(description)) return 'VIP';
    if (/\b(outdoor|terbuka)\b/.test(description)) return 'Outdoor';
    return 'Futsal';
  }

  function paymentCategory(booking) {
    const hasProof = !!proofUrl(booking);
    if (booking.status === 'pending') return hasProof ? 'review' : 'unpaid';
    if (booking.status === 'canceled') return hasProof ? 'review' : 'unpaid';
    if (booking.status === 'confirmed' && !hasProof) return 'onsite';
    if (booking.status === 'confirmed' || booking.status === 'completed') return 'verified';
    return 'unpaid';
  }

  function paymentMethodLabel(value) {
    const method = String(value || '').trim();
    const normalized = method.toLowerCase();
    if (['transfer', 'bank_transfer', 'transfer_bank'].includes(normalized)) return 'Transfer Bank';
    if (['cash', 'tunai'].includes(normalized)) return 'Tunai';
    if (['onsite', 'bayar_di_tempat'].includes(normalized)) return 'Bayar di lokasi';
    return method ? method.charAt(0).toUpperCase() + method.slice(1) : '-';
  }

  function paymentBadge(booking) {
    const category = paymentCategory(booking);
    const label = {
      unpaid: 'Belum dibayar',
      review: 'Perlu verifikasi',
      verified: 'Terverifikasi',
      onsite: 'Bayar di lokasi'
    }[category];
    return `<span class="payment-badge ${category}">${label}</span><span class="sub">${esc(formatMoney(booking.total_harga))}</span>`;
  }

  function initSchedule() {
    const root = $('#scheduleRoot');
    const dateInput = $('#scheduleDate');
    const courtSelect = $('#scheduleCourt');
    const statusSelect = $('#scheduleStatus');
    const searchInput = $('#scheduleSearch');
    const needsActionToggle = $('#scheduleNeedsAction');
    const today = dateInputValue(new Date());
    dateInput.value = today;
    let bookings = [];
    let courts = [];
    let interval;

    async function load() {
      root.innerHTML = '<div class="admin-loading">Memuat jadwal lapangan…</div>';
      try {
        const values = await Promise.all([fetchBookings(), fetchCourts()]);
        bookings = values[0];
        courts = values[1];
        setPendingIndicators(bookings);
        const selectedCourt = courtSelect.value;
        courtSelect.innerHTML = '<option value="">Semua lapangan</option>' + courts.map(court =>
          `<option value="${esc(court.id)}">${esc(court.nama_lapangan)}</option>`).join('');
        if (courts.some(court => String(court.id) === selectedCourt)) courtSelect.value = selectedCourt;
        render();
        $('#scheduleLive').textContent = `Diperbarui ${new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}`;
        $('#scheduleLive').classList.remove('offline');
      } catch (error) {
        root.innerHTML = `<div class="admin-error">${esc(error.message)}</div>`;
        $('#scheduleLive').textContent = 'Koneksi terputus';
        $('#scheduleLive').classList.add('offline');
      }
    }

    function render() {
      const date = dateInput.value;
      const courtFilter = courtSelect.value;
      const stateFilter = statusSelect.value;
      const query = searchInput.value.trim().toLocaleLowerCase('id');
      const needsAction = needsActionToggle.checked;
      const daily = bookings.filter(item => bookingDate(item) === date && activeBooking(item));
      const visibleCourts = courts.filter(court => !courtFilter || String(court.id) === courtFilter);
      const listed = daily.filter(item => (!courtFilter || String(item.id_lapangan) === courtFilter)
        && (!stateFilter || item.status === stateFilter)
        && (!needsAction || item.status === 'pending')
        && (!query || [item.kode_booking, item.user_nama, item.user_email, item.user_wa, item.nama_pemesan, item.nama_lapangan, item.catatan]
          .join(' ').toLocaleLowerCase('id').includes(query)));
      const waiting = daily.filter(item => item.status === 'pending').length;

      $('#scheduleDateTitle').textContent = formatDate(date);
      $('#schedulePendingCount').textContent = `${waiting} booking perlu tindakan`;

      if (!visibleCourts.length) {
        root.innerHTML = '<div class="admin-empty">Belum ada lapangan untuk ditampilkan.</div>';
        return;
      }

      const starts = listed.map(item => parseInt(formatTime(item.jam_mulai).slice(0, 2), 10)).filter(Number.isFinite);
      const finishes = listed.map(item => {
        const [h, m] = formatTime(item.jam_mulai).split(':').map(Number);
        return (h || 0) + (m || 0) / 60 + (Number(item.durasi) || 1);
      }).filter(Number.isFinite);
      const firstHour = Math.min(8, ...(starts.length ? starts : [8]));
      const lastHour = Math.max(22, Math.ceil(Math.max(...(finishes.length ? finishes : [22]))));
      const hourCount = Math.max(1, lastHour - firstHour);
      const slotCount = hourCount * 2;
      const html = [`<div class="schedule-grid" style="--hours:${hourCount};--slots:${slotCount};--courts:${visibleCourts.length}">`];
      html.push('<div class="schedule-head schedule-time-head" style="grid-column:1;grid-row:1">JAM</div>');
      visibleCourts.forEach((court, index) => {
        const courtBookings = daily.filter(item => String(item.id_lapangan) === String(court.id));
        const bookedHours = courtBookings.reduce((sum, item) => sum + (Number(item.durasi) || 1), 0);
        const occupancy = Math.min(100, (bookedHours / hourCount) * 100);
        const name = String(court.nama_lapangan || `Lapangan ${court.id}`).replace(/^lapangan\s*/i, '');
        html.push(`<div class="schedule-court-head" style="grid-column:${index + 2};grid-row:1"><div><strong>${esc(name)}</strong><span class="schedule-court-kind">${esc(courtTypeLabel(court))}</span></div><small>${bookedHours}/${hourCount} jam</small><span class="schedule-occupancy"><i style="width:${occupancy}%"></i></span></div>`);
      });
      for (let slot = 0; slot < slotCount; slot++) {
        const hour = firstHour + Math.floor(slot / 2);
        const label = slot % 2 === 0 ? `${pad(hour)}:00` : '';
        const halfHour = slot % 2 === 1;
        html.push(`<div class="schedule-time ${halfHour ? 'half-hour' : ''}" style="grid-column:1;grid-row:${slot + 2}">${label}</div>`);
        visibleCourts.forEach((court, index) => {
          html.push(`<div class="schedule-slot ${halfHour ? 'half-hour' : ''}" style="grid-column:${index + 2};grid-row:${slot + 2}" aria-hidden="true"></div>`);
        });
      }

      const placements = [];
      const laneEndsByCourt = new Map();
      const byCourtAndTime = listed.slice().sort((left, right) => {
        const leftCourt = visibleCourts.findIndex(court => String(court.id) === String(left.id_lapangan));
        const rightCourt = visibleCourts.findIndex(court => String(court.id) === String(right.id_lapangan));
        const leftTime = formatTime(left.jam_mulai).split(':').map(Number);
        const rightTime = formatTime(right.jam_mulai).split(':').map(Number);
        return leftCourt - rightCourt || (leftTime[0] * 60 + leftTime[1]) - (rightTime[0] * 60 + rightTime[1]);
      });
      byCourtAndTime.forEach(item => {
        const courtIndex = visibleCourts.findIndex(court => String(court.id) === String(item.id_lapangan));
        if (courtIndex < 0) return;
        const [hour, minutes] = formatTime(item.jam_mulai).split(':').map(Number);
        const start = (hour || 0) * 60 + (minutes || 0);
        const finish = start + (Number(item.durasi) || 1) * 60;
        const startSlot = Math.max(0, Math.floor((start - firstHour * 60) / 30));
        const endSlot = Math.min(slotCount, Math.max(startSlot + 1, Math.ceil((finish - firstHour * 60) / 30)));
        const laneEnds = laneEndsByCourt.get(courtIndex) || [];
        let lane = laneEnds.findIndex(end => end <= start);
        if (lane < 0) {
          lane = laneEnds.length;
          laneEnds.push(finish);
        } else {
          laneEnds[lane] = finish;
        }
        laneEndsByCourt.set(courtIndex, laneEnds);
        placements.push({ item, courtIndex, startSlot, endSlot, lane });
      });
      placements.forEach(({ item, courtIndex, startSlot, endSlot, lane }) => {
        const status = statusClass(item.status);
        const eventClass = status === 'pending' && !proofUrl(item) ? 'no-proof' : status;
        const title = item.user_nama || item.nama_pemesan || item.catatan || item.kode_booking || 'Booking';
        const lanes = laneEndsByCourt.get(courtIndex).length;
        const laneWidth = (100 / lanes).toFixed(2);
        const laneOffset = (lane * 100 / lanes).toFixed(2);
        html.push(`<a class="schedule-event ${eventClass}" href="admin_detail_booking.html?id=${encodeURIComponent(item.id)}" style="grid-column:${courtIndex + 2};grid-row:${startSlot + 2}/${endSlot + 2};--lane-width:${laneWidth}%;--lane-offset:${laneOffset}%" aria-label="${esc(`${title}, ${timeRange(item)}, ${statusText(item)}`)}"><strong>${esc(title)}</strong><small>${esc(timeRange(item))} · ${esc(item.kode_booking || `#${item.id}`)}</small></a>`);
      });
      const now = new Date();
      if (date === dateInputValue(now) && now.getHours() >= firstHour && now.getHours() < lastHour) {
        const currentMinutes = now.getHours() * 60 + now.getMinutes() - firstHour * 60;
        const slot = Math.floor(currentMinutes / 30);
        const offset = (currentMinutes % 30) / 30 * 24;
        html.push(`<div class="schedule-now" style="grid-row:${slot + 2};--now-offset:${offset.toFixed(2)}px" title="Waktu sekarang"><span>${pad(now.getHours())}:${pad(now.getMinutes())}</span></div>`);
      }
      html.push('</div>');
      root.innerHTML = html.join('');
      $('#scheduleResults').textContent = `${listed.length} dari ${daily.length} booking tampil`;
    }

    $('#schedulePrev').addEventListener('click', () => shiftDate(-1));
    $('#scheduleNext').addEventListener('click', () => shiftDate(1));
    $('#scheduleToday').addEventListener('click', () => { dateInput.value = dateInputValue(new Date()); render(); });
    $('#scheduleRefresh').addEventListener('click', load);
    dateInput.addEventListener('change', render);
    courtSelect.addEventListener('change', render);
    statusSelect.addEventListener('change', render);
    searchInput.addEventListener('input', render);
    needsActionToggle.addEventListener('change', render);
    function shiftDate(delta) {
      const date = toDate(dateInput.value) || new Date();
      date.setDate(date.getDate() + delta);
      dateInput.value = dateInputValue(date);
      render();
    }
    load();
    interval = setInterval(() => { if (!document.hidden) load(); }, 30000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) load(); });
    window.addEventListener('pagehide', () => clearInterval(interval), { once: true });
  }

  function initBookings() {
    const table = $('#bookingRows');
    const search = $('#bookingSearch');
    const paymentSelect = $('#bookingPayment');
    const dateSelect = $('#bookingDate');
    const dateEnabled = $('#bookingDateEnabled');
    const environmentNotice = $('#bookingEnvironmentNotice');
    if (environmentNotice) environmentNotice.hidden = !isLocalAdminHost;
    let all = [];
    let page = 1;
    let statusFilter = '';
    let loading = false;
    let loadedOnce = false;
    const perPage = 10;

    async function load() {
      if (loading) return;
      loading = true;
      if (!loadedOnce) table.innerHTML = '<tr><td class="admin-loading" colspan="7">Memuat booking…</td></tr>';
      try {
        const latest = await fetchBookings();
        const knownIds = new Set(all.map(item => String(item.id)));
        const newBookings = loadedOnce ? latest.filter(item => !knownIds.has(String(item.id))) : [];
        all = latest;
        if (newBookings.length) {
          page = 1;
          toast(`${newBookings.length} booking baru masuk.`);
        }
        setPendingIndicators(all);
        render();
        $('#bookingLive').textContent = `Diperbarui ${new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}`;
        $('#bookingLive').classList.remove('offline');
        loadedOnce = true;
      } catch (error) {
        if (!loadedOnce) table.innerHTML = `<tr><td class="admin-error" colspan="7">${esc(error.message)}</td></tr>`;
        $('#bookingLive').textContent = 'Koneksi terputus';
        $('#bookingLive').classList.add('offline');
      } finally {
        loading = false;
      }
    }

    function filtered() {
      const query = search.value.trim().toLocaleLowerCase('id');
      const payment = paymentSelect.value;
      const date = dateEnabled.checked ? '' : dateSelect.value;
      return all.filter(item => {
        const haystack = [item.kode_booking, item.user_nama, item.user_email, item.nama_lapangan, item.id].join(' ').toLocaleLowerCase('id');
        return (!query || haystack.includes(query))
          && (!statusFilter || item.status === statusFilter)
          && (!payment || paymentCategory(item) === payment)
          && (!date || bookingDate(item) === date);
      });
    }

    function render() {
      const rows = filtered();
      const pageCount = Math.max(1, Math.ceil(rows.length / perPage));
      page = Math.min(page, pageCount);
      const offset = (page - 1) * perPage;
      document.querySelectorAll('[data-filter-count]').forEach(node => {
        const status = node.dataset.filterCount;
        node.textContent = String(status === 'all' ? all.length : all.filter(item => item.status === status).length);
      });
      document.querySelectorAll('[data-booking-filter]').forEach(button => {
        const isActive = button.dataset.bookingFilter === statusFilter;
        button.classList.toggle('active', isActive);
        button.setAttribute('aria-pressed', String(isActive));
      });
      $('#bookingCount').textContent = `${rows.length} booking`;
      if (!rows.length) {
        table.innerHTML = '<tr><td class="admin-empty" colspan="7">Tidak ada booking yang cocok dengan filter.</td></tr>';
      } else {
        table.innerHTML = rows.slice(offset, offset + perPage).map(item => `
          <tr>
            <td><a class="admin-link admin-code" href="admin_detail_booking.html?id=${encodeURIComponent(item.id)}">${esc(item.kode_booking || `#${item.id}`)}</a><span class="sub">Dibuat ${esc(formatShortDate(item.created_at))}</span></td>
            <td><span class="main-cell">${esc(item.user_nama || '-')}</span><span class="sub">${esc(item.user_email || item.user_wa || '')}</span></td>
            <td><span class="main-cell">${esc(item.nama_lapangan || '-')}</span><span class="sub">${esc(formatDate(bookingDate(item)))}</span></td>
            <td>${esc(timeRange(item))}<span class="sub">${Number(item.durasi) || 1} jam</span></td>
            <td>${paymentBadge(item)}</td>
            <td>${statusBadge(item)}</td>
            <td><a class="admin-btn" href="admin_detail_booking.html?id=${encodeURIComponent(item.id)}">Detail</a></td>
          </tr>`).join('');
      }
      $('#bookingPaginationInfo').textContent = rows.length ? `${offset + 1}–${Math.min(offset + perPage, rows.length)} dari ${rows.length}` : '0 booking';
      const buttons = [];
      buttons.push(`<button type="button" data-page="${Math.max(1, page - 1)}" aria-label="Halaman sebelumnya" ${page === 1 ? 'disabled' : ''}>‹</button>`);
      for (let current = 1; current <= pageCount; current++) {
        if (pageCount <= 5 || current === 1 || current === pageCount || Math.abs(current - page) <= 1) {
          buttons.push(`<button type="button" class="${current === page ? 'active' : ''}" data-page="${current}" aria-current="${current === page ? 'page' : 'false'}">${current}</button>`);
        } else if (current === 2 && page > 3 || current === pageCount - 1 && page < pageCount - 2) {
          buttons.push('<span aria-hidden="true">…</span>');
        }
      }
      buttons.push(`<button type="button" data-page="${Math.min(pageCount, page + 1)}" aria-label="Halaman berikutnya" ${page === pageCount ? 'disabled' : ''}>›</button>`);
      $('#bookingPageButtons').innerHTML = buttons.join('');
    }

    function updateDateInput() {
      dateSelect.disabled = dateEnabled.checked;
      if (dateEnabled.checked) dateSelect.value = '';
      page = 1;
      render();
    }

    [search, dateSelect].forEach(input => input.addEventListener('input', () => { page = 1; render(); }));
    paymentSelect.addEventListener('change', () => { page = 1; render(); });
    dateEnabled.addEventListener('change', updateDateInput);
    document.querySelectorAll('[data-booking-filter]').forEach(button => button.addEventListener('click', () => {
      statusFilter = button.dataset.bookingFilter;
      page = 1;
      render();
    }));
    $('#bookingRefresh').addEventListener('click', load);
    $('#bookingPageButtons').addEventListener('click', event => {
      const button = event.target.closest('[data-page]');
      if (!button || button.disabled) return;
      page = Number(button.dataset.page);
      render();
    });
    updateDateInput();
    load();
    const refreshInterval = setInterval(() => { if (!document.hidden) load(); }, 5000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) load(); });
    window.addEventListener('online', load);
    window.addEventListener('pagehide', () => clearInterval(refreshInterval), { once: true });
  }

  async function initDetail() {
    const root = $('#bookingDetailRoot');
    const id = new URLSearchParams(location.search).get('id');
    if (!id || !/^\d+$/.test(id) || Number(id) <= 0) {
      root.innerHTML = '<div class="admin-error">ID booking tidak valid.</div>';
      return;
    }

    async function load() {
      root.innerHTML = '<div class="admin-loading">Memuat detail booking…</div>';
      try {
        const booking = await api('/admin/booking_detail.php?id=' + encodeURIComponent(id));
        if (!booking || Number(booking.id) !== Number(id)) throw new Error('Data booking tidak valid.');
        render(booking);
        fetchBookings().then(setPendingIndicators).catch(error => {
          console.error('Gagal memperbarui jumlah booking yang perlu ditinjau:', error);
        });
      } catch (error) {
        root.innerHTML = `<div class="admin-error">${esc(error.message)}</div>`;
      }
    }

    function render(booking) {
      const proof = proofUrl(booking);
      const proofName = String(booking.bukti_pembayaran || '').split(/[\\/]/).pop() || 'Bukti pembayaran';
      const duration = Number(booking.durasi) || 1;
      const total = Number(booking.total_harga) || 0;
      const unitPrice = Number(booking.harga_per_jam) || total / duration;
      const rentalSubtotal = unitPrice * duration;
      const serviceFee = Math.max(0, total - rentalSubtotal);
      const paymentMethod = paymentMethodLabel(booking.metode_pembayaran);
      const cancellationInfo = booking.alasan_pembatalan
        ? `<dt>Alasan pembatalan</dt><dd>${esc(CANCEL_REASON_LABEL[booking.alasan_pembatalan] || booking.alasan_pembatalan)}${booking.catatan_pembatalan ? `<span class="sub">${esc(booking.catatan_pembatalan)}</span>` : ''}</dd>`
        : (booking.status === 'canceled' ? '<dt>Alasan pembatalan</dt><dd>Tidak ada alasan tercatat.</dd>' : '');
      const actions = [];
      if (booking.status === 'pending' && proof) {
        actions.push('<button class="admin-btn primary" type="button" data-booking-action="confirmed"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M12 3 19 6v5c0 4.7-3 8-7 10-4-2-7-5.3-7-10V6z"/><path d="m9 12 2 2 4-4"/></svg>Verifikasi Pembayaran</button>');
      } else if (booking.status === 'pending') {
        actions.push('<button class="admin-btn primary" type="button" data-booking-action="confirmed">Konfirmasi di lokasi</button>');
      }
      if (booking.status === 'pending' && proof) {
        actions.push('<button class="detail-action-reject" type="button" data-booking-action="canceled">Bukti tidak sesuai? Tolak booking</button>');
      } else if (booking.status === 'pending' || booking.status === 'confirmed') {
        actions.push('<button class="admin-btn danger" type="button" data-booking-action="canceled">Batalkan Booking</button>');
      }
      if (booking.status === 'confirmed' && canMarkCompleted(booking)) {
        actions.push('<button class="admin-btn primary" type="button" data-booking-action="completed">Tandai selesai</button>');
      }
      const progress = progressFor(booking);
      const detailStatus = detailStatusBadge(booking);
      const detailPayment = detailPaymentBadge(booking);
      const statusSummary = statusDescription(booking);
      const bookingCode = booking.kode_booking || `#${booking.id}`;
      const title = booking.status === 'pending' ? 'Tinjau Booking' : `Detail Booking ${esc(bookingCode)}`;
      const breadcrumb = $('[data-detail-breadcrumb]');
      if (breadcrumb) breadcrumb.textContent = bookingCode;
      root.innerHTML = `
        <div class="admin-page-heading detail-heading">
          <div>
            <div class="detail-title-row">
              <a class="detail-back" href="admin_kelola_booking.html" aria-label="Kembali ke daftar booking"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="m15 18-6-6 6-6"/><path d="M9 12h12"/></svg></a>
              <h1>${title}</h1>
              ${detailStatus}
              ${detailPayment}
            </div>
            <p>${esc(booking.kode_booking || `#${booking.id}`)} · Dibuat ${esc(formatDateTime(booking.created_at))}${booking.user_nama ? ` oleh ${esc(booking.user_nama)}` : ''}</p>
          </div>
        </div>
        <div class="detail-grid">
          <div class="detail-column">
            <section class="admin-card detail-card">
              <h2>Informasi Booking</h2>
              <div class="detail-info-grid">
                <div class="detail-info-item"><small>Pelanggan</small><strong>${esc(booking.user_nama || '-')}</strong></div>
                <div class="detail-info-item"><small>No. WhatsApp</small><strong>${esc(booking.user_wa || '-')}</strong></div>
                <div class="detail-info-item"><small>Lapangan</small><strong>${esc(booking.nama_lapangan || '-')}</strong></div>
                <div class="detail-info-item"><small>Durasi</small><strong>${duration} jam</strong></div>
                <div class="detail-info-item"><small>Tanggal main</small><strong>${esc(formatDate(bookingDate(booking)))}</strong></div>
                <div class="detail-info-item"><small>Jam main</small><strong>${esc(timeRange(booking))} WIB</strong></div>
                <div class="detail-info-item"><small>Kode booking</small><strong>${esc(booking.kode_booking || `#${booking.id}`)}</strong></div>
                <div class="detail-info-item"><small>Dibuat</small><strong>${esc(formatDateTime(booking.created_at))}</strong></div>
              </div>
              ${booking.catatan ? `<p class="detail-note"><strong>Catatan pelanggan:</strong> ${esc(booking.catatan)}</p>` : ''}
            </section>
            <section class="admin-card detail-card">
              <h2>Rincian Pembayaran</h2>
              <div class="detail-payment-lines">
                <div><span>Sewa lapangan (${duration} jam × ${esc(formatMoney(unitPrice))})</span><strong>${esc(formatMoney(rentalSubtotal))}</strong></div>
                <div><span>Biaya layanan</span><strong>${esc(formatMoney(serviceFee))}</strong></div>
              </div>
              <div class="detail-total"><span>Total</span><strong>${esc(formatMoney(booking.total_harga))}</strong></div>
              <p class="detail-payment-method">Metode: ${esc(paymentMethod)}</p>
            </section>
            <section class="admin-card detail-card">
              <h2>Riwayat Status</h2>
              <div class="detail-timeline" style="--steps:${progress.length}" aria-label="Tahapan booking">${progress.map(step => `<div class="detail-step ${step.state}"><strong>${esc(step.label)}</strong>${step.meta ? `<small>${esc(step.meta)}</small>` : ''}</div>`).join('')}</div>
            </section>
          </div>
          <aside class="detail-column">
            <section class="admin-card detail-card">
              <h2>Bukti Pembayaran</h2>
              ${proof
                ? `<a class="proof-preview has-proof" href="${esc(proof)}" target="_blank" rel="noopener noreferrer" aria-label="Perbesar bukti pembayaran"><img src="${esc(proof)}" alt="Bukti pembayaran booking ${esc(bookingCode)}"></a><div class="proof-meta"><div><strong>${esc(proofName)}</strong><small>Diunggah ${esc(formatDateTime(booking.uploaded_at))}</small></div><a href="${esc(proof)}" target="_blank" rel="noopener noreferrer">Perbesar</a></div>`
                : '<div class="proof-preview"><div class="proof-empty">Pelanggan belum mengunggah bukti pembayaran.</div></div>'}
            </section>
            ${booking.status === 'pending'
              ? `<section class="admin-card detail-card">
                  <h2>Tindakan</h2>
                  ${proof ? '' : `<div class="detail-action-state waiting"><span aria-hidden="true">!</span>Belum ada bukti pembayaran</div><p class="detail-status-summary">${esc(statusSummary)}</p>`}
                  <div class="admin-actions">${actions.join('')}</div>
                </section>`
              : `<section class="admin-card detail-card">
                  <h2>Informasi Status</h2>
                  <div class="detail-status-pair"><div><small>Status Booking</small>${detailStatus}</div><div><small>Status Pembayaran</small>${detailPayment}</div></div>
                  <p class="detail-status-summary">${esc(statusSummary)}</p>
                  ${cancellationInfo ? `<dl class="detail-dl">${cancellationInfo}</dl>` : ''}
                  ${actions.length ? `<div class="admin-actions">${actions.join('')}</div>` : ''}
                </section>`}
          </aside>
        </div>
        <div class="admin-dialog-backdrop" id="actionDialogBackdrop" hidden>
          <section class="admin-dialog" role="dialog" aria-modal="true" aria-labelledby="actionDialogTitle">
            <span class="admin-dialog-icon" id="actionDialogIcon" aria-hidden="true"></span>
            <h2 id="actionDialogTitle"></h2><p id="actionDialogMessage"></p>
            <div class="admin-dialog-summary" id="actionDialogSummary"></div>
            <div class="verification-checks" id="verificationChecks" hidden>
              <label class="verification-check"><input type="checkbox" value="amount"><span>Nominal pada bukti sesuai dengan total booking</span></label>
              <label class="verification-check"><input type="checkbox" value="transfer"><span>Waktu dan tujuan transfer sudah sesuai</span></label>
              <p class="verification-error" id="verificationError" role="alert" hidden></p>
            </div>
            <div id="cancellationFields" hidden>
              <span class="cancel-reason-label">Alasan penolakan / pembatalan</span>
              <div class="cancel-reason-options" role="radiogroup" aria-label="Alasan penolakan atau pembatalan">
                <label class="cancel-reason-option"><input type="radio" name="cancelReason" value="proof_invalid"><span>Bukti tidak valid</span></label>
                <label class="cancel-reason-option"><input type="radio" name="cancelReason" value="slot_unavailable"><span>Jadwal bentrok</span></label>
                <label class="cancel-reason-option"><input type="radio" name="cancelReason" value="customer_request"><span>Permintaan pelanggan</span></label>
                <label class="cancel-reason-option"><input type="radio" name="cancelReason" value="other"><span>Lainnya</span></label>
              </div>
              <label for="cancelNote">Catatan tambahan <span>(wajib untuk alasan Lainnya)</span></label>
              <textarea id="cancelNote" maxlength="500" placeholder="Tuliskan penjelasan singkat"></textarea>
              <p class="cancel-reason-error" id="cancelReasonError" role="alert" hidden></p>
            </div>
            <div class="admin-dialog-actions">
              <button class="admin-btn" type="button" data-dialog-cancel>Batal</button>
              <button class="admin-btn primary" type="button" id="confirmBookingAction">Ya, lanjutkan</button>
            </div>
          </section>
        </div>`;
      bindActions(booking);
    }

    function bindActions(booking) {
      let nextStatus = '';
      const backdrop = $('#actionDialogBackdrop');
      const cancel = $('[data-dialog-cancel]', backdrop);
      const confirm = $('#confirmBookingAction', backdrop);
      const dialogIcon = $('#actionDialogIcon', backdrop);
      const dialogSummary = $('#actionDialogSummary', backdrop);
      const verificationChecks = $('#verificationChecks', backdrop);
      const verificationInputs = verificationChecks.querySelectorAll('input[type="checkbox"]');
      const verificationError = $('#verificationError', backdrop);
      const cancellationFields = $('#cancellationFields', backdrop);
      const cancelReasonOptions = backdrop.querySelectorAll('input[name="cancelReason"]');
      const cancelNote = $('#cancelNote', backdrop);
      const cancelReasonError = $('#cancelReasonError', backdrop);
      root.querySelectorAll('[data-booking-action]').forEach(button => button.addEventListener('click', () => {
        nextStatus = button.dataset.bookingAction;
        const messages = {
          confirmed: proofUrl(booking)
            ? ['Verifikasi pembayaran?', 'Pastikan bukti transfer sesuai. Pembayaran akan diverifikasi dan booking dikonfirmasi.']
            : ['Konfirmasi booking?', 'Booking akan dikonfirmasi untuk pembayaran di lokasi dan slot jadwal akan diamankan.'],
          canceled: ['Tolak atau batalkan booking?', 'Booking akan dibatalkan dan slot jadwalnya akan dilepas. Tindakan ini tidak dapat dibatalkan dari halaman ini.'],
          completed: ['Tandai booking selesai?', 'Status booking akan diubah menjadi selesai.']
        };
        $('#actionDialogTitle', backdrop).textContent = messages[nextStatus][0];
        $('#actionDialogMessage', backdrop).textContent = messages[nextStatus][1];
        dialogIcon.className = `admin-dialog-icon ${nextStatus}`;
        dialogIcon.textContent = nextStatus === 'canceled' ? '!' : (nextStatus === 'completed' ? '✓' : '✓');
        dialogSummary.innerHTML = `<strong>${esc(booking.kode_booking || `#${booking.id}`)} · ${esc(booking.user_nama || '-')}</strong><span>${esc(formatMoney(booking.total_harga))} · ${esc(paymentMethodLabel(booking.metode_pembayaran))}</span><span>${esc(booking.nama_lapangan || '-')} · ${esc(formatDate(bookingDate(booking)))}</span><span>${esc(timeRange(booking))} WIB</span>`;
        verificationChecks.hidden = !(nextStatus === 'confirmed' && !!proofUrl(booking));
        verificationInputs.forEach(input => { input.checked = false; });
        verificationError.hidden = true;
        cancellationFields.hidden = nextStatus !== 'canceled';
        cancelReasonOptions.forEach(option => { option.checked = false; });
        cancelNote.value = '';
        cancelReasonError.hidden = true;
        confirm.classList.toggle('danger', nextStatus === 'canceled');
        confirm.classList.toggle('primary', nextStatus !== 'canceled');
        confirm.textContent = nextStatus === 'confirmed'
          ? (proofUrl(booking) ? 'Ya, verifikasi' : 'Ya, konfirmasi')
          : (nextStatus === 'canceled' ? 'Tolak booking' : 'Tandai selesai');
        backdrop.hidden = false;
        (nextStatus === 'canceled' ? cancelReasonOptions[0] : confirm).focus();
      }));
      cancel.addEventListener('click', () => { backdrop.hidden = true; });
      backdrop.addEventListener('click', event => { if (event.target === backdrop) backdrop.hidden = true; });
      cancelReasonOptions.forEach(option => option.addEventListener('change', () => { cancelReasonError.hidden = true; }));
      verificationInputs.forEach(input => input.addEventListener('change', () => { verificationError.hidden = true; }));
      cancelNote.addEventListener('input', () => { if (cancelNote.value.trim()) cancelReasonError.hidden = true; });
      backdrop.addEventListener('keydown', event => {
        if (event.key === 'Escape' && !backdrop.hidden) backdrop.hidden = true;
      });
      confirm.addEventListener('click', async () => {
        if (!nextStatus) return;
        if (!verificationChecks.hidden && Array.from(verificationInputs).some(input => !input.checked)) {
          verificationError.textContent = 'Konfirmasi kedua pemeriksaan sebelum melanjutkan.';
          verificationError.hidden = false;
          Array.from(verificationInputs).find(input => !input.checked).focus();
          return;
        }
        const selectedReason = backdrop.querySelector('input[name="cancelReason"]:checked');
        const reason = selectedReason ? selectedReason.value : '';
        const reasonNote = cancelNote.value.trim();
        if (nextStatus === 'canceled' && (!reason || (reason === 'other' && !reasonNote))) {
          cancelReasonError.textContent = reason ? 'Jelaskan alasan pembatalan lainnya.' : 'Pilih alasan pembatalan terlebih dahulu.';
          cancelReasonError.hidden = false;
          (reason ? cancelNote : cancelReasonOptions[0]).focus();
          return;
        }
        confirm.disabled = true;
        confirm.textContent = 'Menyimpan…';
        try {
          await api('/admin/booking_status.php', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
            body: JSON.stringify({
              booking_id: Number(booking.id),
              status: nextStatus,
              ...(nextStatus === 'canceled' ? {
                alasan_pembatalan: reason,
                catatan_pembatalan: reasonNote
              } : {})
            })
          });
          toast('Status booking berhasil diperbarui.');
          await load();
        } catch (error) {
          toast(error.message, true);
        } finally {
          confirm.disabled = false;
          backdrop.hidden = true;
        }
      });
    }

    load();
  }

  function paymentLabel(booking) {
    if (booking.status === 'canceled') return proofUrl(booking) ? 'Dibatalkan · pembayaran perlu ditinjau' : 'Belum dibayar';
    if (booking.status === 'pending') return proofUrl(booking) ? 'Menunggu verifikasi admin' : 'Menunggu pembayaran';
    if (booking.status === 'confirmed' && !proofUrl(booking)) return 'Bayar di lokasi';
    if (booking.status === 'confirmed' || booking.status === 'completed') return 'Terverifikasi';
    return '-';
  }

  function detailStatusBadge(booking) {
    let label = STATUS_LABEL[booking.status] || booking.status || 'Status tidak diketahui';
    let state = statusClass(booking.status);
    if (booking.status === 'pending') label = 'Menunggu Konfirmasi';
    if (booking.status === 'confirmed' && isBookingInProgress(booking)) {
      label = 'Sedang Berlangsung';
      state = 'in-progress';
    }
    return `<span class="admin-badge ${state}">${esc(label)}</span>`;
  }

  function detailPaymentBadge(booking) {
    const category = paymentCategory(booking);
    const label = {
      unpaid: 'Belum Bayar',
      review: 'Perlu Verifikasi',
      verified: 'Lunas',
      onsite: 'Belum Bayar'
    }[category];
    return `<span class="payment-badge ${category}">${label}</span>`;
  }

  function statusDescription(booking) {
    if (booking.status === 'pending') {
      return proofUrl(booking)
        ? 'Bukti pembayaran sudah diterima dan menunggu verifikasi admin.'
        : 'Menunggu pelanggan mengunggah bukti pembayaran.';
    }
    if (booking.status === 'confirmed') {
      return isBookingInProgress(booking)
        ? 'Booking sedang berlangsung. Status mengikuti jadwal bermain.'
        : 'Booking telah dikonfirmasi dan menunggu waktu bermain.';
    }
    if (booking.status === 'completed') return 'Booking telah selesai.';
    return 'Booking telah dibatalkan.';
  }

  function formatDateTime(value) {
    if (!value) return '-';
    const normalized = String(value).replace(' ', 'T');
    const date = new Date(normalized);
    return Number.isNaN(date.getTime()) ? String(value) : new Intl.DateTimeFormat('id-ID', {
      day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit'
    }).format(date);
  }

  function canMarkCompleted(booking) {
    const date = bookingDate(booking);
    const start = toDate(date);
    if (!start) return false;
    const [hours, minutes] = formatTime(booking.jam_mulai).split(':').map(Number);
    start.setHours((hours || 0) + (Number(booking.durasi) || 1), minutes || 0, 0, 0);
    return new Date() >= start;
  }

  function isBookingInProgress(booking) {
    const start = toDate(bookingDate(booking));
    if (!start) return false;
    const [hours, minutes] = formatTime(booking.jam_mulai).split(':').map(Number);
    start.setHours(hours || 0, minutes || 0, 0, 0);
    const end = new Date(start.getTime() + (Number(booking.durasi) || 1) * 60 * 60 * 1000);
    const now = new Date();
    return now >= start && now < end;
  }

  function progressFor(booking) {
    if (booking.status === 'canceled') {
      return [
        { label: 'Booking dibuat', state: 'done', meta: formatDateTime(booking.created_at) },
        { label: 'Pembayaran', state: proofUrl(booking) ? 'current' : '', meta: proofUrl(booking) ? 'Perlu ditinjau' : 'Belum dibayar' },
        { label: 'Dibatalkan', state: 'canceled', meta: booking.alasan_pembatalan ? 'Alasan tercatat' : '' }
      ];
    }
    const completed = booking.status === 'completed';
    const confirmed = booking.status === 'confirmed' || completed;
    const inProgress = booking.status === 'confirmed' && isBookingInProgress(booking);
    const hasProof = !!proofUrl(booking);
    const paymentComplete = confirmed && (hasProof || completed);
    return [
      { label: 'Booking dibuat', state: 'done', meta: formatDateTime(booking.created_at) },
      {
        label: paymentComplete ? 'Bayar terverifikasi' : 'Verifikasi bayar',
        state: paymentComplete ? 'done' : 'current',
        meta: paymentComplete
          ? (booking.uploaded_at ? formatDateTime(booking.uploaded_at) : 'Pembayaran terverifikasi')
          : (hasProof ? 'Menunggu admin' : (confirmed ? 'Bayar di lokasi' : 'Menunggu pembayaran'))
      },
      { label: 'Dikonfirmasi', state: confirmed ? 'done' : '', meta: confirmed ? formatShortDate(bookingDate(booking)) : '' },
      { label: 'Sedang Berlangsung', state: inProgress ? 'current' : (completed || (confirmed && canMarkCompleted(booking)) ? 'done' : ''), meta: formatTime(booking.jam_mulai) },
      { label: 'Selesai', state: completed ? 'done' : '', meta: endTime(booking) }
    ];
  }

  document.addEventListener('DOMContentLoaded', init);
})();
