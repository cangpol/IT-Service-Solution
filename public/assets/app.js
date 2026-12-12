/* IT Helpdesk UPITRA — pop-up SweetAlert2 untuk konfirmasi & notifikasi (tanpa alert/confirm bawaan browser). */

/* Navigasi: menu mobile + dropdown administrasi (tanpa Swal, jalan di semua halaman). */
(function () {
  'use strict';
  document.documentElement.classList.add('js');
  var header = document.getElementById('site-header');
  var toggle = header && header.querySelector('.nav-toggle');
  if (toggle) {
    var setOpen = function (open) {
      header.classList.toggle('nav-open', open);
      toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      toggle.setAttribute('aria-label', open ? 'Tutup menu' : 'Buka menu');
    };
    toggle.addEventListener('click', function () { setOpen(!header.classList.contains('nav-open')); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { setOpen(false); var d = header.querySelector('details[open]'); if (d) { d.removeAttribute('open'); } }
    });
  }
  // Tutup dropdown saat klik di luar.
  document.addEventListener('click', function (e) {
    var d = header && header.querySelector('details[open]');
    if (d && !d.contains(e.target) && window.matchMedia('(min-width: 1021px)').matches) { d.removeAttribute('open'); }
  });
})();

(function () {
  'use strict';
  if (typeof Swal === 'undefined') { return; }

  var base = Swal.mixin({
    buttonsStyling: false,
    reverseButtons: true,
    focusCancel: true,
    customClass: {
      popup: 'sw-popup', title: 'sw-title', htmlContainer: 'sw-text',
      confirmButton: 'btn', cancelButton: 'btn ghost', denyButton: 'btn ghost', actions: 'sw-actions'
    }
  });

  /** Notifikasi sederhana. type: success | error | info | warning */
  function notify(type, text, opts) {
    opts = opts || {};
    var titles = { success: 'Berhasil', error: 'Perhatian', info: 'Informasi', warning: 'Perhatian' };
    var cfg = {
      icon: type, title: opts.title || titles[type] || 'Informasi',
      confirmButtonText: 'OK'
    };
    if (text instanceof Node) { cfg.html = text; } else { cfg.text = text; }
    // Sukses biasa menutup sendiri; pesan penting (mis. password sementara) harus ditutup manual.
    if (type === 'success' && !opts.persist) { cfg.timer = 3500; cfg.timerProgressBar = true; }
    if (opts.copy) {
      cfg.showDenyButton = true; cfg.denyButtonText = 'Salin';
      cfg.preDeny = function () {
        if (navigator.clipboard) { navigator.clipboard.writeText(opts.copy); }
        Swal.showValidationMessage('Tersalin ke clipboard');
        return false;
      };
      cfg.allowOutsideClick = false;
    }
    return base.fire(cfg);
  }
  window.appNotify = notify;

  /** Daftar kesalahan validasi -> <ul> aman (textContent). */
  function list(items) {
    var ul = document.createElement('ul');
    ul.className = 'sw-list';
    items.forEach(function (t) { var li = document.createElement('li'); li.textContent = t; ul.appendChild(li); });
    return ul;
  }

  // 1) Tampilkan flash dari server sebagai pop-up.
  var box = document.getElementById('app-flash');
  if (box) {
    var data = [];
    try { data = JSON.parse(box.getAttribute('data-flash') || '[]'); } catch (e) { data = []; }
    var chain = Promise.resolve();
    data.forEach(function (f) {
      chain = chain.then(function () {
        if (f.list) { return notify('error', list(f.list), { title: 'Periksa isian Anda' }); }
        var copy = null;
        var m = /sekali\):\s*(\S+)\s*$/.exec(f.text || '');
        if (f.type === 'success' && m) { copy = m[1]; }
        return notify(f.type, f.text, { persist: !!copy, copy: copy });
      });
    });
    box.parentNode && box.parentNode.removeChild(box);
  }

  // 2) Konfirmasi sebelum aksi penting: <form data-confirm="..." data-confirm-title="..." data-confirm-ok="...">
  document.addEventListener('submit', function (e) {
    var form = e.target;
    if (!form || !form.getAttribute || form.dataset.confirmed === '1') { return; }
    var msg = form.getAttribute('data-confirm');
    if (!msg) { return; }
    e.preventDefault();
    var submitter = e.submitter || null;
    var m2 = submitter && submitter.getAttribute('data-confirm') ? submitter.getAttribute('data-confirm') : msg;
    base.fire({
      icon: 'warning',
      title: form.getAttribute('data-confirm-title') || 'Anda yakin?',
      text: m2,
      showCancelButton: true,
      confirmButtonText: form.getAttribute('data-confirm-ok') || 'Ya, lanjutkan',
      cancelButtonText: 'Batal'
    }).then(function (r) {
      if (!r.isConfirmed) { return; }
      form.dataset.confirmed = '1';
      if (submitter && submitter.name) { // pertahankan nilai tombol (mis. name="action")
        var h = document.createElement('input');
        h.type = 'hidden'; h.name = submitter.name; h.value = submitter.value;
        form.appendChild(h);
      }
      form.submit();
    });
  }, true);

  // 3) Tombol/tautan konfirmasi berbasis data-confirm pada submitter tertentu (tanpa data-confirm di form).
  document.addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('button[data-confirm]') : null;
    if (!b || !b.form || b.form.getAttribute('data-confirm')) { return; }
    e.preventDefault();
    var form = b.form;
    base.fire({
      icon: 'warning', title: b.getAttribute('data-confirm-title') || 'Anda yakin?', text: b.getAttribute('data-confirm'),
      showCancelButton: true, confirmButtonText: b.getAttribute('data-confirm-ok') || 'Ya, lanjutkan', cancelButtonText: 'Batal'
    }).then(function (r) {
      if (!r.isConfirmed) { return; }
      if (b.name) {
        var h = document.createElement('input');
        h.type = 'hidden'; h.name = b.name; h.value = b.value; form.appendChild(h);
      }
      form.dataset.confirmed = '1';
      form.submit();
    });
  });
})();

/* Saran panduan KB otomatis saat pengguna mengetik judul kendala. */
(function () {
  'use strict';
  var input = document.querySelector('input[data-kb-suggest]');
  var box = document.getElementById('kb-suggest');
  if (!input || !box) { return; }
  var timer = null;
  var baseUrl = input.getAttribute('data-kb-suggest');
  input.addEventListener('input', function () {
    clearTimeout(timer);
    var q = input.value.trim();
    if (q.length < 3) { box.textContent = ''; return; }
    timer = setTimeout(function () {
      fetch(baseUrl + '?q=' + encodeURIComponent(q), { headers: { 'Accept': 'application/json' } })
        .then(function (r) { return r.ok ? r.json() : []; })
        .then(function (items) {
          box.textContent = '';
          if (!items || !items.length) { return; }
          var label = document.createElement('span');
          label.className = 'muted';
          label.textContent = 'Panduan terkait: ';
          box.appendChild(label);
          items.forEach(function (a, i) {
            if (i > 0) { box.appendChild(document.createTextNode(' · ')); }
            var link = document.createElement('a');
            link.href = baseUrl.replace(/\/kb\/suggest$/, '/kb/' + a.id);
            link.target = '_blank';
            link.rel = 'noopener';
            link.textContent = a.title;
            box.appendChild(link);
          });
        })
        .catch(function () {});
    }, 300);
  });
})();

/* Permintaan laptop: pilih paket spesifikasi -> isi otomatis kolom spesifikasi (tetap bisa diubah). */
(function () {
  'use strict';
  var sel = document.querySelector('select[data-spec-tiers]');
  if (!sel) { return; }
  var tiers = {};
  try { tiers = JSON.parse(sel.getAttribute('data-spec-tiers')) || {}; } catch (e) { return; }
  sel.addEventListener('change', function () {
    var t = tiers[sel.value];
    if (!t || sel.value === 'kustom') { return; }
    ['cpu', 'ram', 'storage', 'display', 'gpu', 'os', 'other'].forEach(function (k) {
      var el = document.getElementById('spec_' + k);
      if (el) { el.value = t[k] || ''; }
    });
  });
})();
