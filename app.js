/* Web báo cáo thi công – S-Decoro. Nội dung và ảnh được mã hóa; chỉ giải mã trên trình duyệt sau khi nhập đúng mật khẩu.
   Hai chế độ xem: "sách" (lật trang bằng cuộn chuột, kéo chuột, vuốt, phím mũi tên) và "cuộn dọc". */
(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const b64d = s => { s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; return Uint8Array.from(atob(s), c => c.charCodeAt(0)); };
  const b64e = u => btoa(String.fromCharCode.apply(null, u)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const ngayVN = s => { if (!s) return ''; const [y, m, d] = String(s).slice(0, 10).split('-'); return d ? `${d}/${m}/${y}` : s; };
  const gioVN = iso => { const d = new Date(iso); if (isNaN(d)) return iso || ''; return d.toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' }); };
  const so2 = n => String(n).padStart(2, '0');
  const giam = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const LS_KHOA = 'sdk_khoa', LS_HAN = 'sdk_khoa_han', LS_TEN = 'sdk_nx_ten', LS_VT = 'sdk_nx_vt', LS_TAM = 'sdk_nx_tam', LS_CD = 'sdk_che_do';
  let META, KEY, D;

  // ---------- giải mã ----------
  async function nhapKhoa(raw) { return crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['decrypt']); }
  async function khoaTuMatKhau(mk) {
    const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(mk), 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: b64d(META.salt), iterations: META.iter }, base, 256);
    return new Uint8Array(bits);
  }
  async function giaiMa(buf, key) {
    const u = new Uint8Array(buf);
    return crypto.subtle.decrypt({ name: 'AES-GCM', iv: u.slice(0, 12) }, key || KEY, u.slice(12));
  }
  async function moBang(raw) {
    const key = await nhapKhoa(raw);
    const r = await fetch('data.bin', { cache: 'no-store' });
    if (!r.ok) throw new Error('Không tải được dữ liệu báo cáo');
    const txt = new TextDecoder().decode(await giaiMa(await r.arrayBuffer(), key));
    KEY = key; D = JSON.parse(txt);
  }

  // ---------- ảnh mã hóa ----------
  const anhCache = new Map();
  function urlAnh(id, v) {
    const k = id + '-' + v;
    if (!anhCache.has(k)) anhCache.set(k, fetch('img/' + k + '.bin').then(r => { if (!r.ok) throw new Error(); return r.arrayBuffer(); })
      .then(b => giaiMa(b)).then(p => URL.createObjectURL(new Blob([p], { type: 'image/jpeg' }))));
    return anhCache.get(k);
  }
  function napAnh(el) {
    if (el.dataset.nap) return; el.dataset.nap = '1';
    urlAnh(el.dataset.id, el.dataset.v || 't').then(u => {
      if (el.tagName === 'IMG') { el.onload = () => el.classList.add('ok'); el.src = u; }
      else el.style.backgroundImage = `url("${u}")`;
    }).catch(() => { el.alt = 'Không tải được ảnh'; });
  }
  const io = 'IntersectionObserver' in window ? new IntersectionObserver(es => es.forEach(e => {
    if (e.isIntersecting && document.body.classList.contains('che-cuon')) { io.unobserve(e.target); napAnh(e.target); }
  }), { rootMargin: '700px 0px' }) : null;
  const napTrang = el => { if (el) { if (el.dataset.id) napAnh(el); $$('[data-id]', el).forEach(napAnh); } };
  const img = (a, v = 't') => `<img class="enc" data-id="${esc(a.id)}" data-v="${v}" alt="${esc(a.cap)}" draggable="false">`;

  // ---------- dựng nội dung: mỗi phần là một trang ----------
  const moVM = p => p.vuong_mac.filter(v => !/xong|đã xử lý|đóng/i.test(v.trang_thai || '')).length;
  const nkMoi = p => p.nhat_ky[0] || null;
  const gdClass = g => /defect/i.test(g) ? 'gd defect' : 'gd';
  const nhan = (chu, t) => `<div class="nhan"><b>${chu}</b><span>${t}</span></div>`;
  const secDau = (ma, ten, tag, phai) => `<div class="sec-dau"><span class="sec-ma">${esc(ma)}</span><h2>${esc(ten)}</h2>${tag ? `<span class="sec-tag">${esc(tag)}</span>` : ''}${phai ? `<span class="sec-cn">${esc(phai)}</span>` : ''}</div>`;
  let TRANG = [];
  function trang(id, ten, da, noiDung, cls, attr) {
    TRANG.push({ id, ten, da });
    return `<section class="trang${cls ? ' ' + cls : ''}" id="${esc(id)}" data-da="${esc(da)}"${attr || ''}>${noiDung}</section>`;
  }

  function veTrang() {
    TRANG = [];
    const DA = D.du_an;
    const tongVM = DA.reduce((s, p) => s + moVM(p), 0);
    const dangTC = DA.filter(p => !/defect|bàn giao|hoàn thành/i.test(p.giai_doan)).length;
    let h = '';

    // bìa
    h += trang('bia', 'Bìa', 'bia', `<div class="bia">
      <div class="bia-trai" data-id="${esc(D.nen_toi)}" data-v="l">
        <img class="bia-logo" src="logo.png" alt="S-Decoro">
        <div class="caps" style="color:var(--soft)">Báo cáo nội bộ · ${ngayVN(D.ngay_bao_cao)}</div>
        <h1>BÁO CÁO<br>THI CÔNG</h1>
        <div class="bia-mo">Hiện trạng thi công và vướng mắc hồ sơ ${so2(DA.length)} dự án ${esc(D.don_vi)} đang triển khai</div>
        <div class="bia-so"><div><span class="caps">Dự án</span><b>${so2(DA.length)}</b></div><div><span class="caps">Đang thi công</span><b>${so2(dangTC)}</b></div><div><span class="caps">Vướng mắc</span><b>${so2(tongVM)}</b></div></div>
        <div class="bia-goi">Cuộn chuột, kéo trang hoặc bấm → để lật trang</div>
      </div>
      <div class="bia-anh" data-id="${esc(D.anh_bia)}" data-v="l" role="img" aria-label="Ảnh bìa"></div>
    </div>`, 'trang-bia');

    // dashboard 1: thẻ dự án + biểu đồ
    const nhom = {};
    DA.forEach(p => p.vuong_mac.forEach(v => { if (!/xong|đã xử lý|đóng/i.test(v.trang_thai || '')) nhom[v.nhom] = (nhom[v.nhom] || 0) + 1; }));
    const nhomDs = Object.entries(nhom).sort((a, b) => b[1] - a[1]);
    const maxN = Math.max(1, ...nhomDs.map(x => x[1]));
    h += trang('dashboard', 'Dashboard tổng hợp', 'dashboard', `<div class="khung">
      ${secDau('Tổng hợp', 'Dashboard — ' + so2(DA.length) + ' dự án đang triển khai', so2(tongVM) + ' hồ sơ vướng mắc')}
      <div class="sub">Cập nhật ${ngayVN(D.ngay_bao_cao)} · Hiện trạng thi công theo ảnh hiện trường và báo cáo các nhóm dự án · Vướng mắc tập trung vào hồ sơ hợp đồng, thanh toán, thiết kế và nghiệm thu</div>
      <div class="the-ds">${DA.map(p => {
        const n = nkMoi(p), tre = !n || n.ngay < D.ngay_bao_cao, a = p.anh_tong_quan[0];
        return `<a class="the" href="#${p.id}" draggable="false">
          <div class="the-anh">${a ? img(a) : ''}</div>
          <div class="the-than"><span class="the-ma">${esc(p.ma)}</span><h3>${esc(p.ten)}</h3><span class="the-dd">${esc(p.dia_diem)}</span>
          <div class="the-hang"><span class="${gdClass(p.giai_doan)}">${esc(p.giai_doan)}</span><span>${p.tien_do == null ? '—' : '~' + p.tien_do + '%'}</span></div>
          <div class="bar"><i style="width:${p.tien_do || 0}%"></i></div>
          <div class="the-hang"><span><span class="vm-so">${so2(moVM(p))}</span> vướng mắc</span><span class="cn${tre ? ' tre' : ''}">${n ? (tre ? 'Chưa cập nhật hôm nay · ' : 'Cập nhật ') + ngayVN(n.ngay) : 'Chưa có cập nhật'}</span></div></div>
        </a>`;
      }).join('')}</div>
      <div class="bieu">
        <div>${nhan('A.', 'Tiến độ thi công')}${DA.map(p => `<div class="bd-hang"><span>${esc(p.ten_ngan)}</span><div class="bar"><i style="width:${p.tien_do || 0}%"></i></div><b>${p.tien_do == null ? esc(p.giai_doan) : p.tien_do + '%'}</b></div>`).join('')}</div>
        <div>${nhan('B.', 'Vướng mắc đang mở theo nhóm')}${nhomDs.map(([k, v]) => `<div class="bd-hang"><span>${esc(k)}</span><div class="bar"><i style="width:${v / maxN * 100}%"></i></div><b>${so2(v)}</b></div>`).join('')}</div>
      </div></div>`);

    // dashboard 2: bảng tổng hợp + nhận xét chung
    h += trang('tong-hop', 'Bảng tổng hợp', 'dashboard', `<div class="khung">
      ${secDau('Tổng hợp', 'Bảng tổng hợp — ' + so2(DA.length) + ' dự án', so2(tongVM) + ' hồ sơ vướng mắc')}
      <div class="cuon"><table class="bang"><thead><tr><th>TT</th><th>Dự án</th><th>Nhà thầu</th><th>Giai đoạn</th><th>Thi công</th><th>Hiện trạng</th><th class="hl">Hồ sơ vướng mắc</th><th style="text-align:right">Số VM</th></tr></thead><tbody>
      ${DA.map((p, i) => { const n = nkMoi(p) || {}; return `<tr><td style="color:var(--muted)">${so2(i + 1)}</td><td class="ten"><a href="#${p.id}" style="color:inherit;text-decoration:none">${esc(p.ten)}</a><small>${esc(p.dia_diem)}</small></td><td>${esc(p.nha_thau)}</td><td><b style="${/defect/i.test(p.giai_doan) ? 'color:var(--red)' : ''}">${esc(p.giai_doan)}</b></td><td class="pt">${p.tien_do == null ? '—' : '~' + p.tien_do + '%'}</td><td>${esc(n.tinh_hinh)}</td><td>${esc(n.vuong_mac)}</td><td class="so">${so2(moVM(p))}</td></tr>`; }).join('')}
      </tbody></table></div>
      <div class="dai-toi">${D.nhom_ho_so.map(([t, d]) => `<div><b>${esc(t)}</b><p>${esc(d)}</p></div>`).join('')}</div>
      <div id="nhan-xet-chung">${khungNX('chung', 'Nhận xét chung')}</div>
    </div>`);

    // từng dự án
    DA.forEach(p => { h += veDuAn(p); });

    // kiến nghị
    h += trang('kien-nghi', 'Kiến nghị', 'kien-nghi', `<div class="khung">
      <img src="logo.png" alt="" style="width:70px;margin-bottom:26px">
      <h2>KIẾN NGHỊ</h2><div class="kn-mo">Đề nghị Ban Giám đốc chỉ đạo xử lý dứt điểm các hồ sơ đang vướng</div>
      <div class="kn-ds">${DA.map((p, i) => `<div><b>${so2(i + 1)}</b><h3>${esc(p.ten_ngan)}</h3><ul>${p.kien_nghi.map(k => `<li>${esc(k)}</li>`).join('')}</ul></div>`).join('')}</div>
      <div class="kn-cuoi">${esc(D.kien_nghi_chung)}</div>
      <div class="kn-cuoi" style="border:0;margin-top:6px">${esc(D.don_vi)} · Báo cáo nội bộ, không chia sẻ ra ngoài · Cập nhật ${ngayVN(D.ngay_bao_cao)}</div>
    </div>`, 'kn', ` data-id="${esc(D.nen_toi)}" data-v="l"`);

    const nav = [['dashboard', 'Tổng quan']].concat(DA.map(p => [p.id, p.ten_ngan]), [['kien-nghi', 'Kiến nghị']]);
    $('#app').innerHTML = `<header class="top">
      <img class="top-logo" src="logo.png" alt="S-Decoro">
      <div class="top-ten">${esc(D.ten_bao_cao)}<small>Cập nhật ${ngayVN(D.ngay_bao_cao)}</small></div>
      <nav>${nav.map(([id, t]) => `<a href="#${id}" data-spy="${id}">${esc(t)}</a>`).join('')}</nav>
      <button class="top-nut" id="nut-khoa" type="button" title="Khóa báo cáo trên máy này">Khóa</button>
    </header>
    <main id="sach">${h}<div id="bong" class="bong" hidden></div><button type="button" id="goc" class="goc" aria-label="Lật sang trang sau" title="Lật trang"></button></main>
    <div id="day" class="day">
      <button type="button" id="day-l" aria-label="Trang trước">‹</button>
      <div class="day-giua"><div class="day-ten" id="day-ten"></div><div class="day-bar"><i id="day-i"></i></div></div>
      <button type="button" id="day-r" aria-label="Trang sau">›</button>
      <button type="button" id="day-ml" class="day-cd" title="Mục lục">☰<span> Mục lục</span></button>
      <button type="button" id="day-cd" class="day-cd"></button>
    </div>`;
    $('#app').hidden = false;
  }

  function veDuAn(p) {
    const n = nkMoi(p);
    const tre = !n || n.ngay < D.ngay_bao_cao;
    const cu = p.nhat_ky.slice(1);
    const tag = 'Giai đoạn ' + p.giai_doan, cn = n ? 'Cập nhật ' + ngayVN(n.ngay) : '';
    const boAnh = n ? n.bo_anh : [];
    const cacTrang = [[p.id, 'Tổng quan'], [p.id + '-cap-nhat', 'Cập nhật ngày']]
      .concat(boAnh.length ? boAnh.map((b, j) => [p.id + '-hinh-anh' + (j ? '-' + (j + 1) : ''), b.tieu_de]) : [[p.id + '-hinh-anh', 'Hình ảnh thi công']])
      .concat([[p.id + '-vuong-mac', 'Vướng mắc · nhận xét']]);
    const subnav = cur => `<div class="subnav">${cacTrang.map(([id, t]) => `<a href="#${id}"${id === cur ? ' class="on"' : ''}>${esc(t)}</a>`).join('')}</div>`;
    const nkHtml = e => `<div class="nk">
      <div><span class="caps">Tình hình</span><p>${esc(e.tinh_hinh) || '—'}</p></div>
      <div><span class="caps">Nhân sự</span><p>${esc(e.nhan_su) || '—'}</p></div>
      <div class="vm"><span class="caps">Vướng mắc</span><p>${esc(e.vuong_mac) || 'Không có'}</p></div>
      <div><span class="caps">Đề xuất giải pháp</span><p>${esc(e.de_xuat) || '—'}</p></div></div>`;
    const tv = (ds, nhom) => `<div class="tv">${ds.map((a, i) => `<figure data-lb="${nhom}" data-i="${i}"><div class="k">${img(a)}</div><figcaption><i>${so2(i + 1)}</i>${esc(a.cap)}</figcaption></figure>`).join('')}</div>`;
    let h = '';

    h += trang(p.id, p.ten_ngan + ' · Tổng quan', p.id, `<div class="khung">
      ${secDau(p.ma, p.ten, tag, cn)}
      <div class="sub">${esc(p.dia_diem)} · ${esc(p.mo_ta)}${tre ? ' · <b class="red">Chưa cập nhật ngày ' + ngayVN(D.ngay_bao_cao) + '</b>' : ''}</div>
      ${subnav(p.id)}
      <div id="${p.id}-tong-quan" class="tq">
        <div>
          ${nhan('A.', 'Hình ảnh hiện trạng')}
          <div class="dai-anh">${p.anh_tong_quan.map((a, i) => `<figure data-lb="${p.id}-tq" data-i="${i}">${img(a)}</figure>`).join('')}</div>
          <div class="cot4">${p.hien_trang.map(([t, d]) => `<div><b>${esc(t)}</b><span>${esc(d)}</span></div>`).join('')}</div>
          <div class="o-ds">${p.chi_so.map(([t, v, hl]) => `<div class="o${hl ? ' hl' : ''}"><span class="caps">${esc(t)}</span><b>${esc(v)}</b></div>`).join('')}</div>
        </div>
        <div>
          ${nhan('B.', 'Thông tin dự án')}
          <div class="kv">${p.thong_tin.map(([k, v]) => `<div><span>${esc(k)}</span><b>${esc(v)}</b></div>`).join('')}</div>
          <div class="hop-toi"><span class="caps">${esc(p.ho_so.tieu_de)}</span>${p.ho_so.ds.map(([k, v, vm]) => `<div class="d"><span>${esc(k)}</span><b class="${vm ? 'vm' : ''}">${esc(v)}</b></div>`).join('')}</div>
        </div>
      </div>
      ${p.ghi_chu ? `<div class="ghichu"><b>GHI CHÚ</b><span>${esc(p.ghi_chu)}</span></div>` : ''}
    </div>`);

    h += trang(p.id + '-cap-nhat', p.ten_ngan + ' · Cập nhật ngày', p.id, `<div class="khung">
      ${secDau(p.ma, p.ten_ngan + ' – Cập nhật ngày ' + (n ? ngayVN(n.ngay) : ''), tag, cn)}
      ${subnav(p.id + '-cap-nhat')}
      ${n ? nkHtml(n) : '<div class="nx-rong">Chưa có cập nhật.</div>'}
      ${cu.length ? `<details class="nk-cu"><summary>Các ngày trước (${cu.length})</summary>${cu.map(e => `<h4>Ngày ${ngayVN(e.ngay)}</h4>${nkHtml(e)}${e.bo_anh.map((b, j) => `<div style="padding:0 16px"><div class="nhan"><span>${esc(b.tieu_de)}</span></div>${tv(b.anh, p.id + '-' + e.ngay + '-' + j)}</div>`).join('')}${e.luu_tru ? '<div style="padding:0 16px 12px;color:var(--muted);font-size:13px">Ảnh của ngày này đã lưu trữ.</div>' : ''}`).join('')}</details>` : ''}
    </div>`);

    if (boAnh.length) boAnh.forEach((b, j) => {
      const id = p.id + '-hinh-anh' + (j ? '-' + (j + 1) : '');
      h += trang(id, p.ten_ngan + ' · ' + b.tieu_de, p.id, `<div class="khung">
        ${secDau(p.ma, p.ten_ngan + ' – ' + b.tieu_de, tag, ngayVN(n.ngay))}
        ${subnav(id)}
        ${tv(b.anh, p.id + '-' + j)}
      </div>`);
    });
    else h += trang(p.id + '-hinh-anh', p.ten_ngan + ' · Hình ảnh thi công', p.id, `<div class="khung">${secDau(p.ma, p.ten_ngan + ' – Một số hình ảnh thi công', tag, cn)}${subnav(p.id + '-hinh-anh')}<div class="nx-rong">Chưa có ảnh mới.</div></div>`);

    h += trang(p.id + '-vuong-mac', p.ten_ngan + ' · Vướng mắc, nhận xét', p.id, `<div class="khung">
      ${secDau(p.ma, p.ten_ngan + ' – Vướng mắc hồ sơ và đề xuất', tag, so2(moVM(p)) + ' vướng mắc')}
      ${subnav(p.id + '-vuong-mac')}
      ${p.vuong_mac.length ? `<div class="cuon"><table class="bang vm-bang"><thead><tr><th>Nhóm</th><th>Vướng mắc</th><th>Đề xuất xử lý</th><th>Phụ trách</th><th>Hạn</th><th>Trạng thái</th></tr></thead><tbody>
      ${p.vuong_mac.map(v => `<tr><td>${esc(v.nhom)}</td><td>${esc(v.noi_dung)}</td><td>${esc(v.de_xuat)}</td><td>${esc(v.phu_trach) || '—'}</td><td style="white-space:nowrap">${esc(v.han) || '—'}</td><td><span class="tt${/xong|đã xử lý|đóng/i.test(v.trang_thai || '') ? ' xong' : ''}">${esc(v.trang_thai || 'Mở')}</span></td></tr>`).join('')}
      </tbody></table></div>` : '<div class="nx-rong">Không có vướng mắc.</div>'}
      <div id="${p.id}-nhan-xet">${khungNX(p.id, 'Nhận xét – ' + p.ten_ngan)}</div>
    </div>`);
    return h;
  }

  // ---------- nhận xét ----------
  function khungNX(da, tieuDe) {
    return `<div class="nhan" style="margin-top:30px"><b>✎</b><span>${esc(tieuDe)}</span><button class="nx-tai" type="button" data-tai>↻ Tải lại</button></div>
    <div class="nx" data-nx="${esc(da)}">
      <div><div class="nx-tb" hidden></div><div class="nx-ds"><div class="nx-rong">Đang tải nhận xét…</div></div></div>
      <form class="nx-form" data-da="${esc(da)}">
        <span class="caps">Gửi nhận xét</span>
        <div class="h2c"><input name="ten" placeholder="Họ tên" maxlength="60" required>
          <select name="vai_tro"><option>Lãnh đạo</option><option>Ban dự án</option><option>Phòng ban</option><option>Khác</option></select></div>
        <select name="muc"><option>Chung</option><option>Tiến độ</option><option>Hình ảnh</option><option>Vướng mắc</option><option>Đề xuất</option></select>
        <textarea name="noi_dung" placeholder="Nội dung nhận xét, chỉ đạo… (Ctrl + Enter để gửi)" maxlength="4000" required></textarea>
        <button type="submit">Gửi nhận xét</button>
        <div class="nx-tt" aria-live="polite"></div>
      </form>
    </div>`;
  }
  const NX = { ds: [], loi: '' };
  async function goiNX(body) {
    const r = await fetch(D.nhan_xet.url, { method: 'POST', body: JSON.stringify(Object.assign({ khoa: D.nhan_xet.khoa }, body)) });
    const j = await r.json();
    if (!j.ok) throw new Error(j.loi || 'Lỗi máy chủ');
    return j;
  }
  async function taiNX() {
    if (!D.nhan_xet.url) {
      NX.ds = JSON.parse(localStorage.getItem(LS_TAM) || '[]');
      NX.loi = 'Chưa kết nối Google Sheet – nhận xét đang lưu tạm trên trình duyệt này, người khác chưa xem được.';
    } else {
      try { NX.ds = (await goiNX({ hanh_dong: 'ds' })).ds; NX.loi = ''; }
      catch (e) { NX.loi = 'Không tải được nhận xét (' + e.message + '). Kiểm tra mạng rồi bấm Tải lại.'; }
    }
    veNX();
  }
  function veNX() {
    $$('[data-nx]').forEach(box => {
      const da = box.dataset.nx;
      const ds = NX.ds.filter(x => x.du_an === da).sort((a, b) => String(b.tg).localeCompare(String(a.tg)));
      const tb = $('.nx-tb', box);
      tb.hidden = !NX.loi; tb.textContent = NX.loi;
      $('.nx-ds', box).innerHTML = ds.length ? ds.map(x => `<div class="nx-muc${/lãnh đạo/i.test(x.vai_tro) ? ' ld' : ''}">
        <div class="nx-dau"><b>${esc(x.ten)}</b><span class="nx-vt">${esc(x.vai_tro)}</span><span>${esc(x.muc)}</span><span style="margin-left:auto">${esc(gioVN(x.tg))}</span></div>
        <div class="nx-nd">${esc(x.noi_dung)}</div></div>`).join('') : '<div class="nx-rong">Chưa có nhận xét.</div>';
    });
  }
  async function guiNX(form) {
    const tt = $('.nx-tt', form), nut = $('button', form);
    const v = Object.fromEntries(new FormData(form).entries());
    v.noi_dung = (v.noi_dung || '').trim(); v.ten = (v.ten || '').trim();
    if (!v.ten || !v.noi_dung) { tt.className = 'nx-tt loi'; tt.textContent = 'Nhập họ tên và nội dung.'; return; }
    localStorage.setItem(LS_TEN, v.ten); localStorage.setItem(LS_VT, v.vai_tro);
    const ban = { du_an: form.dataset.da, ngay: D.ngay_bao_cao, ten: v.ten, vai_tro: v.vai_tro, muc: v.muc, noi_dung: v.noi_dung };
    nut.disabled = true; tt.className = 'nx-tt'; tt.textContent = 'Đang gửi…';
    try {
      if (D.nhan_xet.url) await goiNX(Object.assign({ hanh_dong: 'them' }, ban));
      else { const l = JSON.parse(localStorage.getItem(LS_TAM) || '[]'); l.push(Object.assign({ tg: new Date().toISOString() }, ban)); localStorage.setItem(LS_TAM, JSON.stringify(l)); }
      form.noi_dung.value = ''; localStorage.removeItem('sdk_nhap_' + form.dataset.da);
      tt.className = 'nx-tt ok'; tt.textContent = D.nhan_xet.url ? 'Đã gửi và lưu vào Google Sheet.' : 'Đã lưu tạm trên trình duyệt này.';
      await taiNX();
    } catch (e) {
      tt.className = 'nx-tt loi'; tt.textContent = 'Chưa gửi được (' + e.message + '). Nội dung vẫn được giữ, bấm Gửi lại.';
    } finally { nut.disabled = false; }
  }

  // ======================================================================
  //  SÁCH: lật trang
  // ======================================================================
  let P = [], iHien = 0, LAT = null, cheDo = 'sach';
  const laSach = () => cheDo === 'sach';
  const sach = () => $('#sach');

  function datGoc(g) {
    LAT.g = g;
    const el = LAT.lat, s = Math.sin(-g * Math.PI / 180);
    el.style.transform = `rotateY(${g}deg)`;
    el.style.filter = `brightness(${(1 - 0.3 * s).toFixed(3)})`;
    el.style.boxShadow = `${(-18 * s).toFixed(1)}px 0 ${(40 * s).toFixed(0)}px rgba(0,0,0,${(0.28 * s).toFixed(2)})`;
    $('#bong').style.opacity = String(Math.max(0, 1 + g / 180) * 0.9);
  }
  function batDauLat(huong, dich, cuoi) {
    const cur = P[iHien], tgt = P[dich];
    napTrang(tgt); napTrang(P[dich + huong]);
    $('#bong').hidden = false;
    if (huong > 0) {
      tgt.classList.add('duoi'); tgt.scrollTop = 0;
      cur.classList.remove('hien'); cur.classList.add('lat');
      LAT = { lat: cur, duoi: tgt, huong, dich, g: 0 }; datGoc(0);
    } else {
      cur.classList.remove('hien'); cur.classList.add('duoi');
      tgt.classList.add('lat'); tgt.scrollTop = cuoi ? tgt.scrollHeight : 0;
      LAT = { lat: tgt, duoi: cur, huong, dich, g: -180 }; datGoc(-180);
    }
    document.body.classList.add('dang-lat');
  }
  function ketThucLat(hoanTat, tocDo) {
    const L = LAT; if (!L) return Promise.resolve();
    const dich = L.huong > 0 ? (hoanTat ? -180 : 0) : (hoanTat ? 0 : -180);
    const g0 = L.g, quang = Math.abs(dich - g0);
    const tg = giam ? 120 : Math.max(180, Math.min(720, quang / 180 * 720 / (tocDo || 1)));
    const t0 = performance.now();
    const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    return new Promise(res => {
      let xong = false;
      const hen = setTimeout(() => buoc(t0 + tg + 1), tg + 250); // tab ẩn: requestAnimationFrame không chạy
      const buoc = now => {
        if (xong) return;
        const t = Math.min(1, (now - t0) / tg);
        datGoc(g0 + (dich - g0) * ease(t));
        if (t < 1) return requestAnimationFrame(buoc);
        xong = true; clearTimeout(hen);
        [L.lat, L.duoi].forEach(el => { el.classList.remove('lat', 'duoi'); el.style.transform = el.style.filter = el.style.boxShadow = ''; });
        $('#bong').hidden = true;
        if (hoanTat) iHien = L.dich;
        P[iHien].classList.add('hien');
        LAT = null; document.body.classList.remove('dang-lat');
        capNhatViTri(); res();
      };
      requestAnimationFrame(buoc);
    });
  }
  function nay(huong) { // chạm đầu/cuối sách
    const el = P[iHien]; el.classList.remove('nay-l', 'nay-r'); void el.offsetWidth; el.classList.add(huong > 0 ? 'nay-r' : 'nay-l');
  }
  async function lat(huong, opt = {}) {
    if (LAT) return;
    const dich = iHien + huong;
    if (dich < 0 || dich >= P.length) return nay(huong);
    batDauLat(huong, dich, opt.cuoi);
    await ketThucLat(true);
  }
  async function latDen(dich, ngay) {
    if (LAT || dich === iHien || dich < 0 || dich >= P.length) return;
    if (ngay) { P[iHien].classList.remove('hien'); iHien = dich; P[iHien].classList.add('hien'); napTrang(P[iHien]); napTrang(P[iHien + 1]); capNhatViTri(); return; }
    batDauLat(dich > iHien ? 1 : -1, dich);
    await ketThucLat(true);
  }
  function capNhatViTri() {
    const t = TRANG[iHien]; if (!t) return;
    $('#day-ten').innerHTML = `<b>${so2(iHien + 1)}</b> / ${so2(P.length)} · ${esc(t.ten)}`;
    $('#day-i').style.width = ((iHien + 1) / P.length * 100) + '%';
    $('#day-l').disabled = iHien === 0; $('#day-r').disabled = iHien === P.length - 1;
    $('#goc').hidden = iHien === P.length - 1;
    danhDauNav(t.da);
    history.replaceState(null, '', '#' + t.id);
  }
  function danhDauNav(da) {
    const map = { bia: 'dashboard' };
    $$('[data-spy]').forEach(a => a.classList.toggle('on', a.dataset.spy === (map[da] || da)));
  }

  // cuộn chuột: hết nội dung trang thì lật
  const W = { batDau: true, bien: false, tong: 0, daLat: false, hen: 0 };
  function suKienCuon(e) {
    if (!laSach() || !$('#lb').hidden || !$('#drawer').hidden) return;
    if (e.ctrlKey) return; // phóng to trang
    if (LAT) { e.preventDefault(); return; }
    const cur = P[iHien];
    const ngang = Math.abs(e.deltaX) > Math.abs(e.deltaY);
    const d = ngang ? e.deltaX : e.deltaY; if (!d) return;
    const huong = d > 0 ? 1 : -1;
    // vùng cuộn con (bảng, danh sách nhận xét) còn cuộn được thì để yên
    const con = e.target.closest && e.target.closest('.nx-ds, .cuon, textarea');
    if (con && con !== cur && !ngang) {
      const conCon = huong > 0 ? con.scrollTop + con.clientHeight < con.scrollHeight - 1 : con.scrollTop > 0;
      if (conCon) return;
    }
    const bien = huong > 0 ? cur.scrollTop + cur.clientHeight >= cur.scrollHeight - 2 : cur.scrollTop <= 1;
    if (W.batDau) { W.bien = bien; W.tong = 0; W.daLat = false; W.batDau = false; }
    clearTimeout(W.hen); W.hen = setTimeout(() => { W.batDau = true; }, 230);
    if (!bien && !ngang) return; // cuộn nội dung trong trang
    e.preventDefault();
    if (W.daLat || !(W.bien || ngang)) return;
    W.tong += d;
    if (Math.abs(W.tong) > (ngang ? 60 : 30)) { W.daLat = true; lat(huong, { cuoi: huong < 0 && !ngang }); }
  }

  // kéo chuột / vuốt
  let K = null, chanClick = false;
  function keoXuong(e) {
    if (!laSach() || LAT || (e.pointerType === 'mouse' && e.button !== 0)) return;
    if (e.target.closest('input,textarea,select,button,label,.cuon,.nx-ds,#goc')) return;
    K = { x: e.clientX, y: e.clientY, id: e.pointerId, huong: 0, W: sach().clientWidth, ls: [] };
  }
  function keoDi(e) {
    if (!K || e.pointerId !== K.id) return;
    const dx = e.clientX - K.x, dy = e.clientY - K.y;
    if (!K.huong) {
      if (Math.abs(dx) < 10 || Math.abs(dx) < Math.abs(dy) * 1.2) { if (Math.abs(dy) > 12) K = null; return; }
      K.huong = dx < 0 ? 1 : -1;
      const dich = iHien + K.huong;
      if (dich < 0 || dich >= P.length) { nay(K.huong); K = null; return; }
      try { sach().setPointerCapture(e.pointerId); } catch (x) { /* bỏ qua */ }
      document.body.classList.add('dang-keo');
      const sel = getSelection(); if (sel) sel.removeAllRanges();
      batDauLat(K.huong, dich);
    }
    const rong = K.W * 0.85;
    const g = K.huong > 0 ? Math.max(-180, Math.min(0, dx / rong * 180)) : -180 + Math.max(0, Math.min(180, dx / rong * 180));
    datGoc(g);
    K.ls.push([performance.now(), e.clientX]); if (K.ls.length > 5) K.ls.shift();
  }
  function keoLen(e) {
    if (!K || e.pointerId !== K.id) return;
    const k = K; K = null;
    document.body.classList.remove('dang-keo');
    if (!k.huong) return;
    chanClick = true; setTimeout(() => { chanClick = false; }, 60);
    const a = k.ls[0], b = k.ls[k.ls.length - 1];
    const v = a && b && b[0] > a[0] ? (b[1] - a[1]) / (b[0] - a[0]) : 0; // px/ms
    const g = LAT ? LAT.g : 0;
    const xong = k.huong > 0 ? (g < -70 || v < -0.45) : (g > -110 || v > 0.45);
    ketThucLat(xong, Math.max(1, Math.abs(v) * 1.5));
  }

  function bamPhim(e) {
    if (e.target.closest && e.target.closest('input,textarea,select')) return;
    if (e.key === 'Escape') { dongCtx(); dongLB(); $('#drawer').hidden = true; return; }
    if (!$('#lb').hidden) { if (e.key === 'ArrowLeft') buocLB(-1); if (e.key === 'ArrowRight') buocLB(1); return; }
    if (!laSach()) return;
    if (e.key === 'ArrowRight' || e.key === 'PageDown') { e.preventDefault(); lat(1); }
    else if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); lat(-1); }
    else if (e.key === 'Home') { e.preventDefault(); latDen(0); }
    else if (e.key === 'End') { e.preventDefault(); latDen(P.length - 1); }
  }

  function datCheDo(cd, giuViTri) {
    const cu = laSach() ? P[iHien] : P.reduce((best, el) => Math.abs(el.getBoundingClientRect().top - 60) < Math.abs(best.getBoundingClientRect().top - 60) ? el : best, P[0]);
    cheDo = cd; localStorage.setItem(LS_CD, cd);
    document.body.classList.toggle('che-sach', cd === 'sach');
    document.body.classList.toggle('che-cuon', cd !== 'sach');
    $('#day-cd').innerHTML = cd === 'sach' ? '↕<span> Cuộn dọc</span>' : '📖<span> Lật trang</span>';
    $('#day-cd').title = cd === 'sach' ? 'Chuyển sang xem cuộn dọc' : 'Chuyển sang xem dạng sách lật trang';
    P.forEach(el => el.classList.remove('hien', 'lat', 'duoi'));
    if (cd === 'sach') {
      iHien = Math.max(0, P.indexOf(cu));
      P[iHien].classList.add('hien'); napTrang(P[iHien]); napTrang(P[iHien + 1]);
      capNhatViTri();
    } else {
      $$('[data-id]', $('#app')).forEach(el => { if (!el.dataset.nap && io) io.observe(el); else if (!io) napAnh(el); });
      if (giuViTri && cu) setTimeout(() => { const top = cu.getBoundingClientRect().top + scrollY - document.querySelector('.top').offsetHeight; scrollTo({ top, behavior: 'instant' }); }, 0);
    }
  }

  // đi đến mục theo id (menu chuột phải, mục lục, liên kết #)
  async function den(id, ngay) {
    const el = document.getElementById(id); if (!el) return;
    const tr = el.closest('.trang'); if (!tr) return;
    if (laSach()) {
      await latDen(P.indexOf(tr), ngay);
      if (el !== tr) { const y = el.getBoundingClientRect().top - tr.getBoundingClientRect().top + tr.scrollTop - 16; tr.scrollTo({ top: y, behavior: ngay ? 'auto' : 'smooth' }); }
      else tr.scrollTo({ top: 0 });
    } else {
      el.scrollIntoView({ behavior: ngay ? 'auto' : 'smooth', block: 'start' });
      history.replaceState(null, '', '#' + id);
    }
  }

  // ---------- gắn sự kiện ----------
  function ganSuKien() {
    P = $$('#sach > .trang');
    $('#nut-khoa').onclick = () => { localStorage.removeItem(LS_KHOA); localStorage.removeItem(LS_HAN); location.reload(); };
    $$('.nx-form').forEach(f => {
      f.ten.value = localStorage.getItem(LS_TEN) || '';
      if (localStorage.getItem(LS_VT)) f.vai_tro.value = localStorage.getItem(LS_VT);
      const kn = 'sdk_nhap_' + f.dataset.da;
      f.noi_dung.value = localStorage.getItem(kn) || '';
      f.noi_dung.addEventListener('input', () => localStorage.setItem(kn, f.noi_dung.value));
      f.noi_dung.addEventListener('keydown', e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); guiNX(f); } });
      f.addEventListener('submit', e => { e.preventDefault(); guiNX(f); });
    });
    $$('[data-tai]').forEach(b => b.onclick = taiNX);
    if (D.nhan_xet.url) setInterval(() => { if (!document.hidden) taiNX(); }, 120000);

    const s = sach();
    s.addEventListener('wheel', suKienCuon, { passive: false });
    s.addEventListener('pointerdown', keoXuong);
    s.addEventListener('pointermove', keoDi);
    s.addEventListener('pointerup', keoLen);
    s.addEventListener('pointercancel', keoLen);
    s.addEventListener('dragstart', e => e.preventDefault());
    document.addEventListener('click', e => { if (chanClick) { e.preventDefault(); e.stopPropagation(); chanClick = false; } }, true);
    document.addEventListener('keydown', bamPhim);
    $('#day-l').onclick = () => lat(-1);
    $('#day-r').onclick = () => lat(1);
    $('#goc').onclick = () => lat(1);
    $('#day-ml').onclick = () => $('#fab').click();
    $('#day-cd').onclick = () => datCheDo(laSach() ? 'cuon' : 'sach', true);

    // liên kết nội bộ (#...)
    document.addEventListener('click', e => {
      const a = e.target.closest('a[href^="#"]');
      if (a && $('#app').contains(a)) { e.preventDefault(); den(a.getAttribute('href').slice(1)); }
    });
    // lightbox
    document.addEventListener('click', e => {
      const fig = e.target.closest('figure[data-lb]');
      if (fig) moLB(fig.dataset.lb, +fig.dataset.i);
    });
    // chế độ cuộn dọc: đánh dấu mục đang xem
    const ob = new IntersectionObserver(es => es.forEach(en => {
      if (en.isIntersecting && !laSach()) danhDauNav(en.target.dataset.da);
    }), { rootMargin: '-45% 0px -50% 0px' });
    P.forEach(el => ob.observe(el));

    const luu = localStorage.getItem(LS_CD);
    datCheDo(luu === 'cuon' ? 'cuon' : 'sach');
  }

  // ---------- lightbox ----------
  const LB = { ds: [], i: 0 };
  function moLB(nhom, i) {
    LB.ds = $$(`figure[data-lb="${CSS.escape(nhom)}"]`).map(f => { const im = $('img', f); return { id: im.dataset.id, cap: im.alt }; });
    LB.i = i; veLB(); $('#lb').hidden = false;
  }
  function veLB() {
    const a = LB.ds[LB.i]; if (!a) return;
    const im = $('#lb img'); im.removeAttribute('src');
    urlAnh(a.id, 't').then(u => { if (!im.src) im.src = u; });
    urlAnh(a.id, 'l').then(u => { im.src = u; });
    $('#lb figcaption').textContent = `${so2(LB.i + 1)} / ${so2(LB.ds.length)}   ${a.cap}`;
  }
  const dongLB = () => { $('#lb').hidden = true; };
  const buocLB = d => { LB.i = (LB.i + d + LB.ds.length) % LB.ds.length; veLB(); };
  $('#lb .lb-x').onclick = dongLB; $('#lb .lb-l').onclick = () => buocLB(-1); $('#lb .lb-r').onclick = () => buocLB(1);
  $('#lb').addEventListener('click', e => { if (e.target.id === 'lb') dongLB(); });

  // ---------- mục lục: chuột phải + nút ----------
  let CAY = [];
  function taoMucLuc() {
    CAY = [{ id: 'bia', t: 'Bìa' }, { id: 'dashboard', t: 'Dashboard tổng hợp' }, { id: 'tong-hop', t: 'Bảng tổng hợp' }]
      .concat(D.du_an.map(p => ({ id: p.id, t: p.ma + ' · ' + p.ten_ngan, con: TRANG.filter(t => t.da === p.id).map(t => [t.id, t.ten.split(' · ').slice(1).join(' · ')]) })))
      .concat([{ id: 'kien-nghi', t: 'Kiến nghị' }]);
    const soTrang = id => so2(TRANG.findIndex(t => t.id === id) + 1);
    $('#drawer-ds').innerHTML = CAY.map(n => `<a href="#${n.id}"><span>${esc(n.t)}</span><i>${soTrang(n.id)}</i></a>` +
      (n.con || []).map(([id, t]) => `<a class="c" href="#${id}"><span>${esc(t)}</span><i>${soTrang(id)}</i></a>`).join('')).join('');
    $('#fab').hidden = false;
  }
  const ctx = $('#ctx');
  function dongCtx() { ctx.hidden = true; }
  document.addEventListener('contextmenu', e => {
    if (!D || e.shiftKey || e.target.closest('input,textarea,select,[contenteditable],#lb,#drawer')) return;
    e.preventDefault();
    ctx.innerHTML = '<div class="t">Đi đến mục</div>' + CAY.map(n => n.con
      ? `<div class="p" tabindex="0">${esc(n.t)}<span>›</span><div class="sub-m">${n.con.map(([id, t]) => `<a data-go="${id}">${esc(t)}</a>`).join('')}</div></div>`
      : `<a data-go="${n.id}">${esc(n.t)}</a>`).join('') +
      (laSach() ? '<hr><a data-go="__truoc">‹ Trang trước</a><a data-go="__sau">Trang sau ›</a>' : '<hr><a data-go="__top">↑ Lên đầu trang</a>');
    ctx.hidden = false;
    const w = ctx.offsetWidth, hh = ctx.offsetHeight;
    const x = Math.min(e.clientX, innerWidth - w - 8), y = Math.min(e.clientY, innerHeight - hh - 8);
    ctx.style.left = Math.max(8, x) + 'px'; ctx.style.top = Math.max(8, y) + 'px';
    if (x + w + 220 > innerWidth) $$('.sub-m', ctx).forEach(s => s.classList.add('trai'));
    $$('.sub-m', ctx).forEach(s => {
      const p = s.parentElement.getBoundingClientRect(); const over = p.top + s.scrollHeight + 8 - innerHeight;
      if (over > 0) s.style.top = (-6 - over) + 'px';
    });
  });
  ctx.addEventListener('click', e => {
    const p = e.target.closest('.p'); const a = e.target.closest('[data-go]');
    if (a) {
      dongCtx();
      const g = a.dataset.go;
      if (g === '__top') scrollTo({ top: 0, behavior: 'smooth' });
      else if (g === '__truoc') lat(-1);
      else if (g === '__sau') lat(1);
      else den(g);
    } else if (p) { $$('.p', ctx).forEach(x => x !== p && x.classList.remove('mo')); p.classList.toggle('mo'); }
  });
  document.addEventListener('click', e => { if (!ctx.hidden && !ctx.contains(e.target)) dongCtx(); });
  addEventListener('scroll', () => { if (!ctx.hidden) dongCtx(); }, { passive: true });
  addEventListener('wheel', () => { if (!ctx.hidden) dongCtx(); }, { passive: true });
  addEventListener('resize', dongCtx);
  $('#fab').onclick = () => {
    const cur = laSach() ? TRANG[iHien].id : location.hash.slice(1);
    $$('#drawer-ds a').forEach(a => a.classList.toggle('on', a.getAttribute('href') === '#' + cur));
    $('#drawer').hidden = false;
  };
  $('#drawer').addEventListener('click', e => {
    const a = e.target.closest('a'); if (a) { e.preventDefault(); $('#drawer').hidden = true; den(a.getAttribute('href').slice(1)); }
    else if (e.target.id === 'drawer' || e.target.id === 'drawer-dong') $('#drawer').hidden = true;
  });

  // ---------- khởi động ----------
  async function moVaVe(raw, nho) {
    await moBang(raw);
    if (nho) { localStorage.setItem(LS_KHOA, b64e(raw)); localStorage.setItem(LS_HAN, String(Date.now() + 30 * 864e5)); }
    $('#khoa').hidden = true;
    const hash = location.hash.slice(1);
    veTrang();
    ganSuKien();
    taoMucLuc();
    taiNX();
    if (hash && !hash.startsWith('k=') && document.getElementById(hash)) setTimeout(() => den(hash, true), 30);
  }
  async function batDau() {
    if (!window.crypto || !crypto.subtle) { $('#khoa-loi').textContent = 'Trình duyệt không hỗ trợ giải mã. Hãy mở bằng Chrome, Edge hoặc Safari bản mới qua đường dẫn https.'; return; }
    META = await (await fetch('meta.json', { cache: 'no-store' })).json();
    const m = location.hash.match(/(?:^#|&)k=([A-Za-z0-9_-]+)/);
    if (m) {
      history.replaceState(null, '', location.pathname + location.search);
      try { await moVaVe(b64d(m[1]), true); return; } catch (e) { $('#khoa-loi').textContent = 'Link truy cập đã hết hiệu lực. Vui lòng nhập mật khẩu.'; }
    }
    const luu = localStorage.getItem(LS_KHOA);
    if (luu && Number(localStorage.getItem(LS_HAN) || 0) > Date.now()) {
      try { await moVaVe(b64d(luu), false); return; } catch (e) { localStorage.removeItem(LS_KHOA); }
    }
    $('#khoa-mk').focus();
  }
  $('#khoa-form').addEventListener('submit', async e => {
    e.preventDefault();
    const nut = $('#khoa-nut'), loi = $('#khoa-loi');
    nut.disabled = true; loi.textContent = ''; nut.textContent = 'Đang mở…';
    try { await moVaVe(await khoaTuMatKhau($('#khoa-mk').value), $('#khoa-nho').checked); }
    catch (err) { loi.textContent = 'Sai mật khẩu hoặc báo cáo vừa được cập nhật mật khẩu mới.'; nut.disabled = false; nut.textContent = 'Xem báo cáo'; $('#khoa-mk').select(); }
  });
  batDau().catch(e => { $('#khoa-loi').textContent = 'Không tải được báo cáo: ' + e.message; });
})();
