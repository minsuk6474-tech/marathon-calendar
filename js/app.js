/* ==========================================================================
   RUN CAL — 전국 러닝·마라톤 대회 캘린더
   데이터: data/races.json (빌드 시 data/races.data.js 로도 생성) · data/partners.json
   의존성 없는 바닐라 JS
   ========================================================================== */
(function () {
  'use strict';

  /* ---------- 상수 ---------- */
  var STATUS_ORDER = ['접수중', '접수예정', '마감', '미정'];
  var STATUS_CLASS = { '접수중': 'open', '접수예정': 'upcoming', '마감': 'closed', '미정': 'tbd' };
  var DIST_ORDER = ['Full', 'Half', '10K', '5K'];
  var REGION_ORDER = ['서울', '경기', '인천', '강원', '대전', '세종', '충남', '충북', '전북', '전남', '광주', '경북', '경남', '대구', '울산', '부산', '제주'];
  var DOW = ['일', '월', '화', '수', '목', '금', '토'];
  var CAL_MONTHS = ['2027-01', '2027-02', '2027-03', '2027-04', '2027-05', '2027-06'];
  var WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];

  var RACES = [];
  var META = {};
  var PARTNERS = [];
  var PARTNER_META = {};

  var state = {
    q: '',
    month: 'all',
    region: 'all',
    distances: [],
    status: 'all',
    openOnly: false,
    sort: 'date',
    view: 'list',
    season: 'all'
  };

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  /* ---------- 유틸 ---------- */
  function escapeHtml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }

  function kstToday() {
    var s = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
    return new Date(s + 'T00:00:00+09:00');
  }
  function parseISO(d) { return new Date(d + 'T00:00:00+09:00'); }
  function daysUntil(dateStr) {
    if (!dateStr || dateStr === '미정') return null;
    return Math.round((parseISO(dateStr).getTime() - kstToday().getTime()) / 86400000);
  }
  function kstWeekday(dateStr) {
    var d = parseISO(dateStr);
    return new Date(d.getTime() + 9 * 3600 * 1000).getUTCDay();
  }
  function fmtMD(dateStr) {
    var d = parseISO(dateStr);
    var k = new Date(d.getTime() + 9 * 3600 * 1000);
    return (k.getUTCMonth() + 1) + '.' + pad2(k.getUTCDate()) + ' (' + DOW[k.getUTCDay()] + ')';
  }
  function fmtDateLong(dateStr) {
    var d = parseISO(dateStr);
    var k = new Date(d.getTime() + 9 * 3600 * 1000);
    return k.getUTCFullYear() + '.' + pad2(k.getUTCMonth() + 1) + '.' + pad2(k.getUTCDate()) + ' (' + DOW[k.getUTCDay()] + ')';
  }
  function monthLabel(ym) {
    var p = ym.split('-');
    return p[0] + '년 ' + parseInt(p[1], 10) + '월';
  }
  function normalizeDistance(d) {
    if (d === '21K' || d === '21.1K' || d === 'Half') return 'Half';
    if (d === '42.195K' || d === '42K' || d === 'Full') return 'Full';
    return d;
  }
  function isDate(r) { return r.date && r.date !== '미정'; }

  /* ---------- 데이터 로드 ---------- */
  function loadRaces() {
    if (window.RACES_DATA && window.RACES_DATA.races) {
      META = window.RACES_DATA.meta || {};
      return Promise.resolve(window.RACES_DATA.races);
    }
    return fetch('data/races.json').then(function (r) { return r.json(); }).then(function (j) {
      META = j.meta || {};
      return j.races;
    });
  }
  function loadPartners() {
    if (window.PARTNERS_DATA && window.PARTNERS_DATA.items) {
      PARTNER_META = window.PARTNERS_DATA.meta || {};
      return Promise.resolve(window.PARTNERS_DATA.items);
    }
    return fetch('data/partners.json').then(function (r) { return r.json(); }).then(function (j) {
      PARTNER_META = j.meta || {};
      return j.items;
    }).catch(function () { return []; });
  }

  /* ---------- 상태(URL 해시) ---------- */
  function readHash() {
    var h = location.hash.replace(/^#/, '');
    if (!h || h.indexOf('=') === -1) return;
    var p = new URLSearchParams(h);
    if (p.get('q')) state.q = p.get('q');
    if (p.get('month')) state.month = p.get('month');
    if (p.get('region')) state.region = p.get('region');
    if (p.get('dist')) state.distances = p.get('dist').split(',').filter(function (d) { return DIST_ORDER.indexOf(d) !== -1; });
    if (p.get('status')) state.status = p.get('status');
    if (p.get('open') === '1') state.openOnly = true;
    if (p.get('sort')) state.sort = p.get('sort');
    if (p.get('view') === 'calendar') state.view = 'calendar';
  }
  function writeHash() {
    var p = new URLSearchParams();
    if (state.q) p.set('q', state.q);
    if (state.month !== 'all') p.set('month', state.month);
    if (state.region !== 'all') p.set('region', state.region);
    if (state.distances.length) p.set('dist', state.distances.join(','));
    if (state.status !== 'all') p.set('status', state.status);
    if (state.openOnly) p.set('open', '1');
    if (state.sort !== 'date') p.set('sort', state.sort);
    if (state.view === 'calendar') p.set('view', 'calendar');
    var s = p.toString();
    var url = location.pathname + location.search + (s ? '#' + s : '');
    try { history.replaceState(null, '', url); } catch (e) { /* 무시 */ }
  }

  /* ---------- 테마 ---------- */
  function initTheme() {
    var saved = null;
    try { saved = localStorage.getItem('runcall-theme'); } catch (e) {}
    if (saved === 'light' || saved === 'dark' || saved === 'auto') document.documentElement.setAttribute('data-theme', saved);
    var btn = $('#themeToggle');
    if (btn) btn.addEventListener('click', function () {
      var cur = document.documentElement.getAttribute('data-theme') || 'auto';
      var prefersLight = window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches;
      var resolved = cur === 'auto' ? (prefersLight ? 'light' : 'dark') : cur;
      var next = resolved === 'dark' ? 'light' : 'dark';
      document.documentElement.setAttribute('data-theme', next);
      try { localStorage.setItem('runcall-theme', next); } catch (e) {}
    });
  }

  /* ---------- 필터 칩 ---------- */
  function buildChips() {
    // 월별
    var monthMap = {};
    RACES.forEach(function (r) {
      var k = isDate(r) ? r.date.slice(0, 7) : 'tbd';
      monthMap[k] = (monthMap[k] || 0) + 1;
    });
    var monthKeys = Object.keys(monthMap).filter(function (k) { return k !== 'tbd'; }).sort();
    var mHtml = '<button type="button" class="chip" data-month="all">전체</button>';
    monthKeys.forEach(function (k) {
      mHtml += '<button type="button" class="chip" data-month="' + k + '">' + parseInt(k.slice(5), 10) + '월<span class="chip-count">' + monthMap[k] + '</span></button>';
    });
    if (monthMap.tbd) mHtml += '<button type="button" class="chip" data-month="tbd">미정<span class="chip-count">' + monthMap.tbd + '</span></button>';
    $('#monthChips').innerHTML = mHtml;

    // 지역별
    var regionMap = {};
    RACES.forEach(function (r) { regionMap[r.region] = (regionMap[r.region] || 0) + 1; });
    var regions = Object.keys(regionMap).sort(function (a, b) {
      var ia = REGION_ORDER.indexOf(a), ib = REGION_ORDER.indexOf(b);
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib) || a.localeCompare(b);
    });
    var rHtml = '<button type="button" class="chip" data-region="all">전체</button>';
    regions.forEach(function (k) {
      rHtml += '<button type="button" class="chip" data-region="' + escapeHtml(k) + '">' + escapeHtml(k) + '<span class="chip-count">' + regionMap[k] + '</span></button>';
    });
    $('#regionChips').innerHTML = rHtml;

    // 종목
    var distMeta = { Full: 'Full 42.195', Half: 'Half 21.1', '10K': '10K', '5K': '5K' };
    var dHtml = '';
    DIST_ORDER.forEach(function (d) {
      var cnt = RACES.filter(function (r) { return r.distances.indexOf(d) !== -1; }).length;
      dHtml += '<button type="button" class="chip chip-dist" data-distance="' + d + '" data-color="' + d + '">' + distMeta[d] + '<span class="chip-count">' + cnt + '</span></button>';
    });
    $('#distanceChips').innerHTML = dHtml;

    // 접수 상태
    var sHtml = '<button type="button" class="chip chip-status" data-status="all">전체</button>';
    STATUS_ORDER.forEach(function (s) {
      var cnt = RACES.filter(function (r) { return r.registration_status === s; }).length;
      sHtml += '<button type="button" class="chip chip-status" data-status="' + s + '">' + s + '<span class="chip-count">' + cnt + '</span></button>';
    });
    $('#statusChips').innerHTML = sHtml;
  }

  function syncChipUI() {
    $$('#monthChips .chip').forEach(function (b) { b.classList.toggle('is-active', b.getAttribute('data-month') === state.month); });
    $$('#regionChips .chip').forEach(function (b) { b.classList.toggle('is-active', b.getAttribute('data-region') === state.region); });
    $$('#distanceChips .chip').forEach(function (b) { b.classList.toggle('is-active', state.distances.indexOf(b.getAttribute('data-distance')) !== -1); });
    $$('#statusChips .chip').forEach(function (b) {
      var v = state.status;
      if (state.openOnly) v = '접수중';
      b.classList.toggle('is-active', b.getAttribute('data-status') === v);
      if (state.openOnly && b.getAttribute('data-status') !== 'all' && b.getAttribute('data-status') !== '접수중') b.disabled = false;
    });
    var openBox = $('#openOnly');
    if (openBox) openBox.checked = state.openOnly;
    var sortSel = $('#sortSelect');
    if (sortSel) sortSel.value = state.sort;
    $$('.vt-btn').forEach(function (b) {
      var active = b.getAttribute('data-view') === state.view;
      b.classList.toggle('is-active', active);
      b.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
    var si = $('#searchInput');
    if (si && si.value !== state.q) si.value = state.q;
    var sc = $('#searchClear');
    if (sc) sc.hidden = !state.q;
  }

  /* ---------- 필터링/정렬 ---------- */
  function haystack(r) {
    return [r.name, r.region, r.city, r.venue, r.note, r.fee, r.registration_period, r.registration_status, r.date_text, r.distances.join(' ')]
      .join(' ').toLowerCase();
  }
  function matchesQuery(r) {
    if (!state.q) return true;
    var tokens = state.q.trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (!tokens.length) return true;
    var h = haystack(r);
    return tokens.every(function (t) { return h.indexOf(t) !== -1; });
  }
  function urgencyScore(r) {
    if (r.registration_status === '접수중') {
      if (r.registration_close) return Math.max(-30, daysUntil(r.registration_close));
      return 400;
    }
    if (r.registration_status === '접수예정') {
      if (r.registration_open) return 100 + Math.max(0, daysUntil(r.registration_open));
      return 600;
    }
    if (r.registration_status === '마감') return 900;
    return 1200;
  }
  function getFiltered() {
    return RACES.filter(function (r) {
      if (state.month !== 'all') {
        if (state.month === 'tbd') { if (isDate(r)) return false; }
        else if (!isDate(r) || r.date.slice(0, 7) !== state.month) return false;
      }
      if (state.region !== 'all' && r.region !== state.region) return false;
      if (state.distances.length && !state.distances.some(function (d) { return r.distances.indexOf(d) !== -1; })) return false;
      var st = state.openOnly ? '접수중' : state.status;
      if (st !== 'all' && r.registration_status !== st) return false;
      return matchesQuery(r);
    }).sort(function (a, b) {
      if (state.sort === 'deadline') return urgencyScore(a) - urgencyScore(b) || compareDate(a, b);
      if (state.sort === 'name') return a.name.localeCompare(b.name, 'ko');
      return compareDate(a, b);
    });
  }
  function compareDate(a, b) {
    var ad = isDate(a), bd = isDate(b);
    if (ad && bd) return a.date < b.date ? -1 : a.date > b.date ? 1 : 0;
    if (ad) return -1;
    if (bd) return 1;
    return a.name.localeCompare(b.name, 'ko');
  }

  /* ---------- 뱃지/뱃지 텍스트 ---------- */
  function ddayInfo(r) {
    if (!isDate(r)) return { text: '일정 미정', cls: 'is-tbd' };
    var d = daysUntil(r.date);
    if (d < 0) return { text: '종료', cls: 'is-done' };
    if (d === 0) return { text: 'D-DAY', cls: 'is-today' };
    return { text: 'D-' + d, cls: d <= 14 ? 'is-soon' : '' };
  }
  function regNote(r) {
    var s = r.registration_status;
    if (s === '접수중') {
      if (r.registration_close) {
        var d = daysUntil(r.registration_close);
        if (d < 0) return { text: '접수 기간 종료', cls: '' };
        if (d === 0) return { text: '오늘 접수 마감', cls: 'is-urgent' };
        if (d <= 3) return { text: '접수 마감 D-' + d, cls: 'is-urgent' };
        if (d <= 14) return { text: '접수 마감 D-' + d, cls: 'is-soon' };
        return { text: '접수 마감 D-' + d, cls: 'is-open' };
      }
      return { text: '선착순 접수 중', cls: 'is-open' };
    }
    if (s === '접수예정') {
      if (r.registration_open) {
        var dd = daysUntil(r.registration_open);
        if (dd <= 0) return { text: '오늘 접수 시작', cls: 'is-soon' };
        return { text: '접수 시작 D-' + dd, cls: dd <= 7 ? 'is-soon' : '' };
      }
      return { text: '접수 일정 발표 전', cls: '' };
    }
    if (s === '마감') return { text: '접수 마감됨', cls: '' };
    return { text: '접수 일정 미정', cls: '' };
  }
  function distClass(d) {
    if (d === 'Full') return 'dist-Full';
    if (d === 'Half') return 'dist-Half';
    if (d === '10K') return 'dist-10K';
    if (d === '5K') return 'dist-5K';
    return 'dist-other';
  }
  function distLabel(d) {
    if (d === 'Full') return 'FULL 42.195K';
    if (d === 'Half') return 'HALF 21.1K';
    return d;
  }

  /* ---------- 카드/리스트 렌더 ---------- */
  function cardHtml(r) {
    var dd = ddayInfo(r);
    var rn = regNote(r);
    var stCls = STATUS_CLASS[r.registration_status] || 'tbd';
    var distHtml = r.distances.map(function (d) {
      return '<span class="dist-tag ' + distClass(d) + '">' + escapeHtml(distLabel(d)) + '</span>';
    }).join('');
    var dateBlock, dateMain;
    if (isDate(r)) {
      var k = new Date(parseISO(r.date).getTime() + 9 * 3600 * 1000);
      var wd = k.getUTCDay();
      dateBlock = '<div class="race-date">' +
        '<span class="rd-month">' + (k.getUTCMonth() + 1) + '월</span>' +
        '<span class="rd-day">' + pad2(k.getUTCDate()) + '</span>' +
        '<span class="rd-dow ' + (wd === 0 ? 'sun' : wd === 6 ? 'sat' : '') + '">' + DOW[wd] + '요일</span>' +
        '<span class="dday-badge ' + dd.cls + '">' + dd.text + '</span>' +
        '</div>';
      dateMain = fmtDateLong(r.date) + (r.end_date ? ' ~ ' + fmtMD(r.end_date) : '');
    } else {
      dateBlock = '<div class="race-date is-tbd">' +
        '<span class="rd-month">대회일</span>' +
        '<span class="rd-day">미정</span>' +
        '<span class="dday-badge is-tbd">발표 전</span>' +
        '</div>';
      dateMain = r.date_text || '미정';
    }
    return '<article class="race-card' + (r.registration_status === '마감' ? ' is-closed' : '') + '" data-id="' + escapeHtml(r.id) + '" data-status="' + escapeHtml(r.registration_status) + '" tabindex="0" role="button" aria-label="' + escapeHtml(r.name) + ' 상세 보기">' +
      dateBlock +
      '<div class="race-main">' +
        '<div class="race-top">' +
          '<span class="status-badge status-' + stCls + '">' + escapeHtml(r.registration_status) + '</span>' +
          '<span class="region-pill">' + escapeHtml(r.region) + '</span>' +
          '<span class="venue-pill">' + escapeHtml(r.venue) + '</span>' +
        '</div>' +
        '<h3 class="race-name">' + escapeHtml(r.name) + '</h3>' +
        '<div class="race-tags">' + distHtml + '</div>' +
        '<dl class="race-meta">' +
          '<div><dt>접수</dt><dd>' + escapeHtml(r.registration_period) + '</dd></div>' +
          '<div><dt>참가비</dt><dd>' + escapeHtml(r.fee) + '</dd></div>' +
        '</dl>' +
      '</div>' +
      '<div class="race-side">' +
        '<span class="reg-note ' + rn.cls + '">' + rn.text + '</span>' +
        '<a class="btn btn-primary" href="' + escapeHtml(r.official_url) + '" target="_blank" rel="noopener noreferrer">공식 접수처 ↗</a>' +
        '<button type="button" class="btn btn-ghost" data-detail="' + escapeHtml(r.id) + '">상세·준비물</button>' +
      '</div>' +
    '</article>';
  }

  function renderList(races) {
    var groups = {};
    var order = [];
    races.forEach(function (r) {
      var k = isDate(r) ? r.date.slice(0, 7) : 'tbd';
      if (!groups[k]) { groups[k] = []; order.push(k); }
      groups[k].push(r);
    });
    if (state.sort === 'date' || state.sort === 'name') {
      order.sort(function (a, b) {
        if (a === 'tbd') return 1; if (b === 'tbd') return -1; return a < b ? -1 : a > b ? 1 : 0;
      });
    }
    var html = '';
    order.forEach(function (k) {
      var list = groups[k];
      var openCnt = list.filter(function (r) { return r.registration_status === '접수중'; }).length;
      var title = k === 'tbd' ? '일정 미정 · 발표 예정' : monthLabel(k);
      var sub = list.length + '개 대회' + (openCnt ? ' · 접수중 ' + openCnt : '');
      html += '<section class="month-block" data-month="' + k + '">' +
        '<div class="month-head"><h2>' + title + '</h2><span class="month-sub">' + sub + '</span><span class="month-line"></span></div>' +
        '<div class="month-cards">' + list.map(cardHtml).join('') + '</div>' +
        '</section>';
    });
    $('#listView').innerHTML = html;
  }

  /* ---------- 캘린더 뷰 ---------- */
  function renderCalendar(races) {
    var byMonth = {};
    var tbd = [];
    races.forEach(function (r) {
      if (!isDate(r)) { tbd.push(r); return; }
      var k = r.date.slice(0, 7);
      if (!byMonth[k]) byMonth[k] = {};
      var d = parseInt(r.date.slice(8), 10);
      if (!byMonth[k][d]) byMonth[k][d] = [];
      byMonth[k][d].push(r);
    });
    var months = CAL_MONTHS.slice();
    Object.keys(byMonth).forEach(function (k) { if (months.indexOf(k) === -1) months.push(k); });
    months.sort();

    var todayIso = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
    var html = '';

    months.forEach(function (ym) {
      var evs = byMonth[ym] || {};
      var count = Object.keys(evs).reduce(function (a, d) { return a + evs[d].length; }, 0);
      var y = parseInt(ym.slice(0, 4), 10), m = parseInt(ym.slice(5), 10);
      var firstDow = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
      var daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
      var cells = '';
      WEEKDAYS.forEach(function (w, i) {
        cells += '<div class="cal-dow' + (i === 0 ? ' sun' : i === 6 ? ' sat' : '') + '">' + w + '</div>';
      });
      for (var i = 0; i < firstDow; i++) cells += '<div class="cal-cell is-empty" aria-hidden="true"></div>';
      for (var d = 1; d <= daysInMonth; d++) {
        var iso = ym + '-' + pad2(d);
        var dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
        var isToday = iso === todayIso;
        var dayEvs = evs[d] || [];
        cells += '<div class="cal-cell' + (isToday ? ' is-today' : '') + '" data-date="' + iso + '">' +
          '<span class="cal-day-num' + (dow === 0 ? ' sun' : dow === 6 ? ' sat' : '') + '">' + d + (isToday ? ' · 오늘' : '') + '</span>';
        dayEvs.forEach(function (r) {
          var shortName = r.name.replace(/^2027\s*/, '').replace(/^제\d+회\s*/, '');
          cells += '<button type="button" class="cal-event" data-id="' + escapeHtml(r.id) + '" data-status="' + escapeHtml(r.registration_status) + '" title="' + escapeHtml(r.name) + '">' + escapeHtml(shortName) + '</button>';
        });
        cells += '</div>';
      }
      html += '<section class="cal-month">' +
        '<div class="cal-month-head"><h2>' + monthLabel(ym) + '</h2><span>' + count + '개 대회</span></div>' +
        '<div class="cal-scroll"><div class="cal-grid">' + cells + '</div></div>' +
        '</section>';
    });

    if (tbd.length) {
      html += '<section class="cal-month"><div class="cal-month-head"><h2>일정 미정 · 발표 예정</h2><span>' + tbd.length + '개 대회</span></div><div class="cal-tbd-box"><span class="cal-tbd-label">공식 발표 전</span>' +
        tbd.map(function (r) {
          return '<button type="button" class="cal-tbd-item" data-id="' + escapeHtml(r.id) + '">' + escapeHtml(r.name) + '</button>';
        }).join('') + '</div></section>';
    }

    html += '<div class="cal-legend">' +
      '<span><i class="legend-dot" style="background:var(--green)"></i>접수중</span>' +
      '<span><i class="legend-dot" style="background:var(--amber)"></i>접수예정</span>' +
      '<span><i class="legend-dot" style="background:var(--coral)"></i>마감</span>' +
      '<span>대회명을 누르면 상세 정보가 열립니다.</span></div>';

    $('#calendarView').innerHTML = html;
  }

  /* ---------- 결과 요약 ---------- */
  function renderResultsInfo(races) {
    var tags = [];
    if (state.q) tags.push('검색 "' + state.q + '"');
    if (state.month !== 'all') tags.push(state.month === 'tbd' ? '월: 미정' : monthLabel(state.month));
    if (state.region !== 'all') tags.push('지역: ' + state.region);
    if (state.distances.length) tags.push('종목: ' + state.distances.join(', '));
    if (state.openOnly) tags.push('접수중만');
    else if (state.status !== 'all') tags.push('상태: ' + state.status);
    var html = '<strong>' + races.length + '</strong>개 대회';
    tags.forEach(function (t) { html += '<span class="active-tag">' + escapeHtml(t) + '</span>'; });
    $('#resultsInfo').innerHTML = html;
  }

  /* ---------- 파트너(준비물) ---------- */
  function partnerCardHtml(item) {
    var hasUrl = !!item.url;
    var btn = hasUrl
      ? '<a class="btn btn-primary partner-btn" href="' + escapeHtml(item.url) + '" target="_blank" rel="nofollow sponsored noopener noreferrer">' + escapeHtml(item.cta) + ' ↗</a>'
      : '<span class="btn partner-btn is-pending" aria-disabled="true" title="data/partners.json 의 url 에 쿠팡 파트너스 링크를 넣으면 활성화됩니다">파트너스 링크 준비 중</span>';
    var tags = item.tags.map(function (t) { return '<span class="mini-tag">' + escapeHtml(t === 'winter' ? '동계' : distLabel(t)) + '</span>'; }).join('');
    return '<article class="partner-card" data-id="' + escapeHtml(item.id) + '">' +
      '<span class="partner-emoji" aria-hidden="true">' + escapeHtml(item.emoji) + '</span>' +
      '<h3 class="partner-title">' + escapeHtml(item.title) + '</h3>' +
      '<p class="partner-desc">' + escapeHtml(item.desc) + '</p>' +
      '<div class="partner-tags">' + tags + '</div>' +
      btn +
      '</article>';
  }
  function renderPartners() {
    var items = PARTNERS.filter(function (it) {
      if (state.season === 'winter') return it.tags.indexOf('winter') !== -1 || it.tags.indexOf('10K') !== -1;
      if (state.season === 'spring') return it.tags.indexOf('winter') === -1;
      return true;
    });
    $('#partnerGrid').innerHTML = items.map(partnerCardHtml).join('');
    if (PARTNER_META.disclosure) $('#partnerDisclosure').textContent = PARTNER_META.disclosure;
  }

  /* ---------- 히어로 통계 ---------- */
  function renderHeroStats() {
    var total = RACES.length;
    var open = RACES.filter(function (r) { return r.registration_status === '접수중'; }).length;
    var closing = RACES.filter(function (r) {
      if (r.registration_status !== '접수중' || !r.registration_close) return false;
      var d = daysUntil(r.registration_close);
      return d >= 0 && d <= 7;
    }).length;
    var next = RACES.filter(function (r) { return isDate(r) && daysUntil(r.date) >= 0; })
      .sort(function (a, b) { return a.date < b.date ? -1 : 1; })[0];
    $('#statTotal').textContent = total;
    $('#statOpen').textContent = open;
    $('#statClosing').textContent = closing;
    if (next) {
      var d = daysUntil(next.date);
      $('#statNext').textContent = d === 0 ? 'D-DAY' : 'D-' + d;
      $('#statNextName').textContent = next.name;
      $('#statNextName').title = next.name;
    } else {
      $('#statNext').textContent = '–';
      $('#statNextName').textContent = '예정된 대회 없음';
    }
    if (META.updated_at) {
      $('#updatedAt').textContent = META.updated_at;
      var fu = $('#footerUpdated'); if (fu) fu.textContent = META.updated_at;
    }
  }

  /* ---------- 상세 다이얼로그 ---------- */
  function gearItemsFor(race) {
    return PARTNERS.filter(function (it) {
      if (it.tags.indexOf('winter') !== -1) return false;
      return it.tags.some(function (t) { return race.distances.indexOf(t) !== -1; });
    }).slice(0, 4);
  }
  function openDialog(id) {
    var r = RACES.filter(function (x) { return x.id === id; })[0];
    if (!r) return;
    var dlg = $('#raceDialog');
    var dd = ddayInfo(r);
    var stCls = STATUS_CLASS[r.registration_status] || 'tbd';
    var dateStr = isDate(r) ? fmtDateLong(r.date) + (r.end_date ? ' ~ ' + fmtDateLong(r.end_date) : '') + ' · ' + dd.text : (r.date_text || '미정');
    var distHtml = r.distances.map(function (d) { return '<span class="dist-tag ' + distClass(d) + '">' + escapeHtml(distLabel(d)) + '</span>'; }).join('');
    var gears = gearItemsFor(r);
    var gearHtml = gears.map(function (it) {
      var link = it.url
        ? '<a class="dlg-gear-link" href="' + escapeHtml(it.url) + '" target="_blank" rel="nofollow sponsored noopener noreferrer">쿠팡 보기 ↗</a>'
        : '<span class="dlg-gear-link is-pending">준비 중</span>';
      return '<div class="dlg-gear"><span class="dlg-gear-emoji" aria-hidden="true">' + escapeHtml(it.emoji) + '</span>' +
        '<div class="dlg-gear-info"><strong>' + escapeHtml(it.title) + '</strong><small>' + escapeHtml(it.desc) + '</small></div>' + link + '</div>';
    }).join('');

    $('#dialogContent').innerHTML =
      '<div class="dlg-eyebrow">' +
        '<span class="status-badge status-' + stCls + '">' + escapeHtml(r.registration_status) + '</span>' +
        '<span class="region-pill">' + escapeHtml(r.region) + ' · ' + escapeHtml(r.city) + '</span>' +
      '</div>' +
      '<h2 class="dlg-title" id="dlgTitle">' + escapeHtml(r.name) + '</h2>' +
      '<p class="dlg-date">📅 ' + escapeHtml(dateStr) + '</p>' +
      '<div class="race-tags" style="margin-top:10px">' + distHtml + '</div>' +
      '<dl class="dlg-facts">' +
        '<div class="dlg-fact"><dt>장소</dt><dd>' + escapeHtml(r.venue) + '</dd></div>' +
        '<div class="dlg-fact"><dt>접수 기간</dt><dd>' + escapeHtml(r.registration_period) + '</dd></div>' +
        '<div class="dlg-fact wide"><dt>참가비</dt><dd>' + escapeHtml(r.fee) + '</dd></div>' +
      '</dl>' +
      (r.note ? '<p class="dlg-note">💡 ' + escapeHtml(r.note) + '</p>' : '') +
      '<div class="dlg-actions">' +
        '<a class="btn btn-primary" href="' + escapeHtml(r.official_url) + '" target="_blank" rel="noopener noreferrer">공식 홈페이지·접수처 바로가기 ↗</a>' +
        '<button type="button" class="btn btn-ghost" id="dlgCopy">대회 정보 복사</button>' +
      '</div>' +
      (gears.length ? '<h3 class="dlg-gear-title">이 대회 추천 준비물</h3><p class="dlg-gear-sub">' + escapeHtml(r.distances.join(' · ')) + ' 코스 기준 · 쿠팡 파트너스 링크</p><div class="dlg-gear-list">' + gearHtml + '</div>' : '') +
      '<p class="dlg-gear-sub" style="margin-top:14px">정보 확인일 ' + escapeHtml(r.source_checked || META.updated_at || '') + ' · 일정과 참가비는 주최 측 사정으로 바뀔 수 있으니 신청 전 공식 홈페이지를 다시 확인하세요.</p>';

    var copyBtn = $('#dlgCopy');
    if (copyBtn) copyBtn.addEventListener('click', function () {
      var txt = r.name + ' / ' + dateStr + ' / ' + r.venue + ' / 접수: ' + r.registration_period + ' / 참가비: ' + r.fee + ' / ' + r.official_url;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(txt).then(function () { copyBtn.textContent = '복사됨 ✓'; setTimeout(function () { copyBtn.textContent = '대회 정보 복사'; }, 1600); });
      }
    });

    if (typeof dlg.showModal === 'function') dlg.showModal();
    else dlg.setAttribute('open', '');
  }

  function bindDialog() {
    var dlg = $('#raceDialog');
    if (!dlg) return;
    $('#dialogClose').addEventListener('click', function () { dlg.close ? dlg.close() : dlg.removeAttribute('open'); });
    dlg.addEventListener('click', function (e) { if (e.target === dlg) dlg.close(); });
  }

  /* ---------- 렌더 전체 ---------- */
  function render() {
    var races = getFiltered();
    syncChipUI();
    renderResultsInfo(races);
    var listEl = $('#listView'), calEl = $('#calendarView'), emptyEl = $('#emptyState');
    if (!races.length) {
      listEl.innerHTML = '';
      calEl.innerHTML = '';
      listEl.hidden = true; calEl.hidden = true; emptyEl.hidden = false;
      writeHash();
      return;
    }
    emptyEl.hidden = true;
    if (state.view === 'calendar') {
      listEl.hidden = true; calEl.hidden = false;
      renderCalendar(races);
    } else {
      calEl.hidden = true; listEl.hidden = false;
      renderList(races);
    }
    writeHash();
  }

  /* ---------- 이벤트 ---------- */
  function bindEvents() {
    // 검색
    var si = $('#searchInput'), timer = null;
    si.addEventListener('input', function () {
      clearTimeout(timer);
      timer = setTimeout(function () { state.q = si.value.trim(); render(); }, 120);
    });
    $('#searchClear').addEventListener('click', function () { si.value = ''; state.q = ''; render(); si.focus(); });

    // 칩 클릭 (위임)
    $('#monthChips').addEventListener('click', function (e) {
      var b = e.target.closest('[data-month]'); if (!b) return;
      state.month = b.getAttribute('data-month'); render();
    });
    $('#regionChips').addEventListener('click', function (e) {
      var b = e.target.closest('[data-region]'); if (!b) return;
      state.region = b.getAttribute('data-region'); render();
    });
    $('#distanceChips').addEventListener('click', function (e) {
      var b = e.target.closest('[data-distance]'); if (!b) return;
      var d = b.getAttribute('data-distance');
      var i = state.distances.indexOf(d);
      if (i === -1) state.distances.push(d); else state.distances.splice(i, 1);
      state.distances.sort(function (a, b) { return DIST_ORDER.indexOf(a) - DIST_ORDER.indexOf(b); });
      render();
    });
    $('#statusChips').addEventListener('click', function (e) {
      var b = e.target.closest('[data-status]'); if (!b) return;
      var s = b.getAttribute('data-status');
      if (s === '접수중') { state.openOnly = false; state.status = state.status === '접수중' ? 'all' : '접수중'; }
      else { state.openOnly = false; state.status = s; }
      render();
    });

    // 접수중만 보기 스위치
    $('#openOnly').addEventListener('change', function (e) {
      state.openOnly = e.target.checked;
      if (state.openOnly) state.status = 'all';
      render();
    });

    // 정렬
    $('#sortSelect').addEventListener('change', function (e) { state.sort = e.target.value; render(); });

    // 필터 초기화
    function resetFilters() {
      state.q = ''; state.month = 'all'; state.region = 'all'; state.distances = []; state.status = 'all'; state.openOnly = false; state.sort = 'date';
      si.value = '';
      render();
    }
    $('#resetFilters').addEventListener('click', resetFilters);
    $('#emptyReset').addEventListener('click', resetFilters);

    // 보기 전환
    $$('.vt-btn').forEach(function (b) {
      b.addEventListener('click', function () { state.view = b.getAttribute('data-view'); render(); });
    });

    // 리스트 카드 클릭/키보드
    var listEl = $('#listView');
    listEl.addEventListener('click', function (e) {
      if (e.target.closest('a')) return;
      var card = e.target.closest('.race-card'); if (!card) return;
      openDialog(card.getAttribute('data-id'));
    });
    listEl.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      var card = e.target.closest('.race-card'); if (!card || e.target.closest('a,button')) return;
      e.preventDefault(); openDialog(card.getAttribute('data-id'));
    });

    // 캘린더 이벤트 클릭
    $('#calendarView').addEventListener('click', function (e) {
      var b = e.target.closest('[data-id]'); if (!b) return;
      openDialog(b.getAttribute('data-id'));
    });

    // 준비물 시즌 필터
    $$('.season-btn').forEach(function (b) {
      b.addEventListener('click', function () {
        state.season = b.getAttribute('data-season');
        $$('.season-btn').forEach(function (x) { x.classList.toggle('is-active', x === b); });
        renderPartners();
      });
    });

    // 해시 변경(뒤로가기 등)
    window.addEventListener('hashchange', function () {
      var old = JSON.stringify(state);
      readHash();
      if (JSON.stringify(state) !== old) render();
    });
  }

  /* ---------- 시작 ---------- */
  function init() {
    initTheme();
    readHash();
    Promise.all([loadRaces(), loadPartners()]).then(function (res) {
      var races = res[0], partners = res[1];
      RACES = races.map(function (r) {
        var c = Object.assign({}, r);
        c.distances = (c.distances || []).map(normalizeDistance);
        if (!c.registration_status) c.registration_status = '미정';
        return c;
      });
      PARTNERS = partners || [];
      buildChips();
      bindEvents();
      bindDialog();
      renderHeroStats();
      renderPartners();
      if (state.view !== 'list' && state.view !== 'calendar') state.view = 'list';
      render();
    }).catch(function (err) {
      console.error('[RUN CAL] 데이터를 불러오지 못했습니다.', err);
      var el = $('#listView');
      if (el) el.innerHTML = '<div class="empty-state"><div class="empty-emoji">⚠️</div><h3>대회 데이터를 불러오지 못했습니다</h3><p>사이트를 HTTP 서버(예: <code>python3 -m http.server</code>)로 열었는지 확인해 주세요.</p></div>';
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
