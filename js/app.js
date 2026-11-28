/* 서리풀 남측 RFI / FCR 협업 PMIS — 프론트엔드 (Vanilla JS + Supabase) */
'use strict';
(() => {
  const CFG = window.PMIS_CONFIG;
  const db = window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
  });

  /* ============================== 상수 ============================== */
  const GROUPS = { posco: '포스코이앤씨', cm: '감리단', design: '설계사무소', client: '발주처', partner: '협력사' };
  const GROUP_COLOR = { posco: 'blue', cm: 'purple', design: 'teal', client: 'orange', partner: 'green' };
  const STATUS = {
    Draft: '초안(원청 검토대기)', Issued: '발송됨', Answered: '회신완료', Closed: '종결',
    CM_Review: '감리검토중', CM_Approved: '감리승인완료', Distributed: '협력사배포완료',
  };
  const FLOW = { RFI: ['Issued', 'Answered', 'Closed'], FCR: ['CM_Review', 'CM_Approved', 'Distributed', 'Closed'] };
  const WAITING = ['Issued', 'CM_Review'];             // 관계사 회신 대기 상태
  const ACTIONS = {
    posco: ['원청의견', '협력사배포', '보완요청'], cm: ['감리회신', '보완요청'],
    design: ['설계회신', '보완요청'], client: ['발주처의견'], partner: ['보완요청'],
  };
  const ACTION_COLOR = { 설계회신: 'teal', 감리회신: 'purple', 협력사배포: 'green', 발주처의견: 'orange', 보완요청: 'red', 원청의견: 'blue' };
  const VIEW_LABEL = { all: '전체 현황', RFI: 'RFI 기술질의', FCR: 'FCR 설계변경', draft: '초안 요청', users: '사용자 관리', settings: '알림 설정' };

  const ICONS = {
    building: '<svg viewBox="0 0 36 36" fill="none"><path d="M3 31h30" stroke="white" stroke-width="2.2" stroke-linecap="round"/><path d="M6 30V13l11-5v22M18 30V4l12 5v21" fill="#fff"/><path d="M21 12h5M21 17h5M21 22h5M9 17h5M9 22h5" stroke="#2563eb" stroke-width="1.6"/></svg>',
    grid: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
    question: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM9.5 9a2.6 2.6 0 0 1 5 1c0 1.8-2.5 2.2-2.5 4M12 17.5v.01',
    swap: 'M7 4 3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7',
    edit: 'M4 20h4L19 9l-4-4L4 16v4zM14 6l4 4',
    users: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21c0-4 3-6 7-6s7 2 7 6M16 3.5a4 4 0 0 1 0 7.5M18 15c2.5.5 4 2.5 4 6',
    bell: 'M6 16V11a6 6 0 1 1 12 0v5l2 2H4l2-2zM10 21h4',
    lock: 'M6 11h12v10H6zM8 11V7a4 4 0 0 1 8 0v4',
    search: 'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-4.3-4.3',
    plus: 'M12 5v14M5 12h14',
    reset: 'M4 4v6h6M20 20v-6h-6M5 15a8 8 0 0 0 14 2M19 9A8 8 0 0 0 5 7',
    link: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
    open: 'M14 4h6v6M20 4l-9 9M18 14v6H4V6h6',
    mail: 'M3 6h18v12H3zM3 7l9 6 9-6',
    web: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM3 12h18M12 3c2.5 2.6 3.5 5.6 3.5 9s-1 6.4-3.5 9c-2.5-2.6-3.5-5.6-3.5-9S9.5 5.6 12 3z',
  };

  /* ============================== 상태 ============================== */
  const S = {
    me: null, dir: new Map(), docs: [], replies: [], view: 'all', tab: 'all',
    disc: '', zone: '', sort: 'updated', mine: false, overdue: false, q: '', page: 1,
    current: null, booted: false, editing: null,
  };

  /* ============================== 유틸 ============================== */
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const isPosco = () => S.me?.group_type === 'posco';
  const today = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
  const dday = (date) => (date ? Math.round((new Date(`${date}T00:00:00`) - today()) / 86400000) : null);
  const fmt = (ts, withTime = true) => {
    if (!ts) return '-';
    const d = new Date(ts);
    const p = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}.${p(d.getMonth() + 1)}.${p(d.getDate())}${withTime ? ` ${p(d.getHours())}:${p(d.getMinutes())}` : ''}`;
  };
  const userName = (id) => { const u = S.dir.get(id); return u ? `${u.name} (${u.company_name})` : '알 수 없음'; };
  const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };

  function paintIcons(root = document) {
    $$('[data-icon]', root).forEach((el) => {
      if (el.dataset.painted) return;
      const ic = ICONS[el.dataset.icon];
      if (!ic) return;
      el.innerHTML = ic.startsWith('<svg') ? ic
        : `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${ic}"/></svg>`;
      el.dataset.painted = '1';
    });
  }

  let toastTimer;
  function toast(msg, err = false) {
    const t = $('#toast');
    t.textContent = msg; t.classList.toggle('err', err); t.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 3200);
  }

  function friendlyError(e) {
    const m = e?.message || String(e);
    if (/row-level security/i.test(m)) return '권한이 없습니다. (그룹 권한 정책)';
    if (/duplicate key.*doc_number/i.test(m)) return '이미 등록된 문서번호입니다.';
    if (/documents_number_format/i.test(m)) return '문서번호 형식은 RFI-2026-001 / FCR-2026-0001 입니다.';
    if (/documents_number_type/i.test(m)) return '문서번호 접두어와 문서구분이 다릅니다.';
    if (/Database error saving new user|미등록/i.test(m)) return 'PMIS에 등록되지 않은 이메일입니다. 관리자에게 등록을 요청하세요.';
    if (/Invalid login/i.test(m)) return '이메일 또는 비밀번호가 올바르지 않습니다.';
    return m;
  }

  const statusBadge = (s) => `<span class="status st-${esc(s)}">${esc(STATUS[s] || s)}</span>`;
  const groupTag = (g) => `<span class="tag ${GROUP_COLOR[g] || ''}">${esc(GROUPS[g] || g)}</span>`;

  async function notifyServer(body) {
    if (!CFG.NOTIFY_ENDPOINT) return;
    try {
      const { data: { session } } = await db.auth.getSession();
      const r = await fetch(CFG.NOTIFY_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
        body: JSON.stringify(body),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || r.status);
      return j;
    } catch (e) {
      toast(`알림 발송 실패: ${e.message}`, true);
    }
  }

  /* ============================== 인증 ============================== */
  function showAuth(mode = 'login') {
    $('#app').hidden = true;
    $('#authScreen').hidden = false;
    $('#loginForm').hidden = mode !== 'login';
    $('#newPwForm').hidden = mode !== 'newpw';
    $('#unregistered').hidden = mode !== 'unreg';
  }

  $('#loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const { error } = await db.auth.signInWithPassword({ email: $('#loginEmail').value.trim(), password: $('#loginPw').value });
    if (error) toast(friendlyError(error), true);
  });
  $('#signupBtn').addEventListener('click', async () => {
    const email = $('#loginEmail').value.trim(); const password = $('#loginPw').value;
    if (!email || password.length < 8) return toast('이메일과 8자 이상 비밀번호를 입력한 뒤 눌러 주세요.', true);
    const { data, error } = await db.auth.signUp({ email, password, options: { emailRedirectTo: CFG.APP_URL } });
    if (error) return toast(friendlyError(error), true);
    toast(data.session ? '가입되었습니다.' : '확인 메일을 보냈습니다. 메일의 링크를 눌러 가입을 완료하세요.');
  });
  $('#resetBtn').addEventListener('click', async () => {
    const email = $('#loginEmail').value.trim();
    if (!email) return toast('이메일을 먼저 입력하세요.', true);
    const { error } = await db.auth.resetPasswordForEmail(email, { redirectTo: CFG.APP_URL });
    toast(error ? friendlyError(error) : '비밀번호 재설정 메일을 보냈습니다.', !!error);
  });
  $('#newPwForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const { error } = await db.auth.updateUser({ password: $('#newPw').value });
    if (error) return toast(friendlyError(error), true);
    toast('비밀번호가 변경되었습니다.');
    const { data: { session } } = await db.auth.getSession();
    boot(session);
  });
  const logout = async () => { await db.auth.signOut(); location.hash = ''; location.reload(); };
  $('#logoutBtn').addEventListener('click', logout);
  $('#logoutUnreg').addEventListener('click', logout);

  db.auth.onAuthStateChange((event, session) => {
    if (event === 'PASSWORD_RECOVERY') return showAuth('newpw');
    if (event === 'SIGNED_IN' && session && !S.booted) setTimeout(() => boot(session), 0);
    if (event === 'SIGNED_OUT') { S.booted = false; showAuth('login'); }
  });

  async function boot(session) {
    if (!session || S.booted || S.booting) return;
    S.booting = true;
    const { data, error } = await db.rpc('my_profile');
    const me = data && data[0];
    S.booting = false;
    if (error || !me || !me.is_active) return showAuth('unreg');
    S.me = me; S.booted = true;
    $('#authScreen').hidden = true; $('#app').hidden = false;
    $('#meName').textContent = `${me.name}`;
    $('#meGroup').textContent = `${me.company_name} · ${GROUPS[me.group_type]}${me.is_admin ? ' · 관리자' : ''}`;
    $('#roleBadge').textContent = `${GROUPS[me.group_type]} 권한`;
    $$('[data-admin]').forEach((el) => { el.hidden = !me.is_admin; });
    $('#newDocLabel').textContent = me.group_type === 'partner' ? '초안 요청' : '신규 등록';
    $('#newDocBtn').hidden = !['posco', 'partner'].includes(me.group_type);
    paintIcons();
    await loadAll();
    subscribeRealtime();
    routeHash();
  }

  /* ============================== 데이터 ============================== */
  async function loadAll() {
    const [docs, dir, reps] = await Promise.all([
      db.from('documents').select('*').order('updated_at', { ascending: false }).limit(3000),
      db.from('user_directory').select('*').order('group_type').order('company_name').order('name'),
      db.from('replies').select('id,document_id,action_label,created_at').order('created_at', { ascending: false }).limit(5000),
    ]);
    if (docs.error) return toast(friendlyError(docs.error), true);
    S.docs = docs.data || [];
    S.dir = new Map((dir.data || []).map((u) => [u.id, u]));
    S.replies = reps.data || [];
    $('#syncTime').textContent = `동기화 ${fmt(new Date())}`;
    render();
  }

  function subscribeRealtime() {
    const reload = debounce(async (docId) => {
      await loadAll();
      if (S.current && (!docId || docId === S.current.id) && $('#detailDialog').open) refreshDetail(false);
    }, 700);
    db.channel('pmis-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'documents' }, (p) => reload(p.new?.id || p.old?.id))
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'replies' }, (p) => reload(p.new?.document_id))
      .subscribe((status) => $('#rtDot').classList.toggle('on', status === 'SUBSCRIBED'));
  }

  /* ============================== 목록 ============================== */
  function tabsFor(view) {
    const t = (key, label, test) => ({ key, label, test });
    if (view === 'RFI') return [t('all', '전체', () => true), ...FLOW.RFI.map((s) => t(s, STATUS[s], (d) => d.status === s))];
    if (view === 'FCR') return [t('all', '전체', () => true), ...FLOW.FCR.map((s) => t(s, STATUS[s], (d) => d.status === s))];
    if (view === 'draft') return [t('all', '검토 대기 초안', () => true)];
    return [
      t('all', '전체', () => true),
      t('wait', '회신 대기', (d) => WAITING.includes(d.status)),
      t('answered', '회신·승인 완료', (d) => ['Answered', 'CM_Approved'].includes(d.status)),
      t('dist', '협력사 배포', (d) => d.status === 'Distributed'),
      t('closed', '종결', (d) => d.status === 'Closed'),
    ];
  }

  const baseDocs = () => S.docs.filter((d) => {
    if (S.view === 'draft') return d.status === 'Draft';
    if (d.status === 'Draft') return false;
    return S.view === 'all' || d.doc_type === S.view;
  });

  function filtered() {
    const tab = tabsFor(S.view).find((t) => t.key === S.tab) || tabsFor(S.view)[0];
    const q = S.q.trim().toLowerCase();
    const terms = q ? q.split(/\s+/) : [];
    let list = baseDocs().filter(tab.test).filter((d) => {
      if (S.disc && d.discipline !== S.disc) return false;
      if (S.zone && !(d.zones || []).includes(S.zone)) return false;
      if (S.mine && !(d.assigned_users || []).includes(S.me.id) && d.created_by !== S.me.id) return false;
      if (S.overdue && !(WAITING.includes(d.status) && dday(d.due_date) !== null && dday(d.due_date) < 0)) return false;
      if (terms.length) {
        const hay = [d.doc_number, d.title, d.content, d.drawing_refs, d.discipline, (d.zones || []).join(' '), d.sharepoint_ref, STATUS[d.status]]
          .join(' ').toLowerCase();
        if (!terms.every((t) => hay.includes(t))) return false;
      }
      return true;
    });
    const by = {
      updated: (a, b) => new Date(b.updated_at) - new Date(a.updated_at),
      due: (a, b) => (a.due_date || '9999') .localeCompare(b.due_date || '9999'),
      number: (a, b) => String(b.doc_number || '').localeCompare(String(a.doc_number || '')),
    };
    list = list.sort(by[S.sort]);
    return list;
  }

  function render() {
    if (['users', 'settings'].includes(S.view)) return;
    renderCounts(); renderKpi(); renderTabs(); renderFilters(); renderTable();
  }

  function renderCounts() {
    const nd = S.docs.filter((d) => d.status !== 'Draft');
    $('#cntAll').textContent = nd.length || '';
    $('#cntRFI').textContent = nd.filter((d) => d.doc_type === 'RFI').length || '';
    $('#cntFCR').textContent = nd.filter((d) => d.doc_type === 'FCR').length || '';
    $('#cntDraft').textContent = S.docs.filter((d) => d.status === 'Draft').length || '';
  }

  function renderKpi() {
    const list = baseDocs();
    const ids = new Set(list.map((d) => d.id));
    const waiting = list.filter((d) => WAITING.includes(d.status));
    const over = waiting.filter((d) => dday(d.due_date) !== null && dday(d.due_date) < 0);
    const soon = waiting.filter((d) => { const n = dday(d.due_date); return n !== null && n >= 0 && n <= 3; });
    const weekAgo = Date.now() - 7 * 86400000;
    const recent = S.replies.filter((r) => ids.has(r.document_id) && new Date(r.created_at) > weekAgo);
    const open = list.filter((d) => !['Closed', 'Draft'].includes(d.status));
    $('#kTotal').innerHTML = `${list.length}<small>건</small>`;
    $('#kTotalFoot').textContent = S.view === 'draft' ? '원청 검토 대기 초안'
      : `RFI ${list.filter((d) => d.doc_type === 'RFI').length} · FCR ${list.filter((d) => d.doc_type === 'FCR').length}`;
    $('#kOpen').innerHTML = `${open.length}<small>건</small>`;
    $('#kOpenFoot').textContent = `관계사 회신 대기 ${waiting.length}건`;
    $('#kDue').innerHTML = `${over.length}<small>/ ${soon.length}건</small>`;
    $('#kDueFoot').textContent = over.length ? `가장 오래된 지연: ${over.sort((a, b) => a.due_date.localeCompare(b.due_date))[0].doc_number}` : '지연 건 없음';
    $('#kRecent').innerHTML = `${recent.length}<small>건</small>`;
    const last = list[0];
    $('#kRecentFoot').textContent = last ? `최근 갱신 ${last.doc_number || '초안'} · ${fmt(last.updated_at)}` : '-';
  }

  function renderTabs() {
    const list = baseDocs();
    $('#statusTabs').innerHTML = tabsFor(S.view).map((t) =>
      `<button class="category-tab ${t.key === S.tab ? 'active' : ''}" data-tab="${t.key}">${esc(t.label)}<span>${list.filter(t.test).length}</span></button>`).join('');
  }

  function renderFilters() {
    const list = baseDocs();
    const discs = [...new Set([...CFG.DISCIPLINES, ...list.map((d) => d.discipline).filter(Boolean)])];
    const zones = [...new Set(list.flatMap((d) => d.zones || []))].sort();
    const keep = (sel, opts, cur, allLabel) => {
      sel.innerHTML = `<option value="">${allLabel}</option>${opts.map((o) => `<option ${o === cur ? 'selected' : ''}>${esc(o)}</option>`).join('')}`;
    };
    keep($('#fDisc'), discs, S.disc, '공종 전체');
    keep($('#fZone'), zones, S.zone, '구간 전체');
    $('#discNav').innerHTML = discs.map((d) => {
      const n = list.filter((x) => x.discipline === d).length;
      return `<button class="topic-link ${S.disc === d ? 'active' : ''}" data-disc="${esc(d)}"><span>${esc(d)}</span><span>${n || ''}</span></button>`;
    }).join('');
    const quick = [...new Set([...zones.slice(0, 4), ...discs.filter((d) => list.some((x) => x.discipline === d)).slice(0, 4)])];
    $('#quickKeys').innerHTML = `<span>빠른 검색</span>${quick.map((k) => `<button data-q="${esc(k)}">${esc(k)}</button>`).join('')}<button data-q="">지우기</button>`;
  }

  function renderTable() {
    const list = filtered();
    const size = CFG.PAGE_SIZE || 20;
    const pages = Math.max(1, Math.ceil(list.length / size));
    S.page = Math.min(S.page, pages);
    const slice = list.slice((S.page - 1) * size, S.page * size);
    $('#resultCount').textContent = list.length;
    $('#resultTitle').firstChild.textContent = S.view === 'draft' ? '초안 목록' : '문서 목록';
    const replyCount = {};
    S.replies.forEach((r) => { replyCount[r.document_id] = (replyCount[r.document_id] || 0) + 1; });

    if (!slice.length) {
      $('#tableWrap').innerHTML = `<div class="empty-state"><strong>${S.docs.length ? '조건에 맞는 문서가 없습니다' : '아직 등록된 문서가 없습니다'}</strong>
        ${S.docs.length ? '필터나 검색어를 조정해 보세요.' : `제목에 [RFI-2026-001] 형식 번호를 넣고 ${esc(CFG.INBOUND_ADDRESS)} 를 참조로 발송하면 자동 등록됩니다.`}</div>`;
      $('#pagination').innerHTML = '';
      return;
    }
    $('#tableWrap').innerHTML = `<table class="records-table"><thead><tr><th>문서</th><th>상태 · 공종</th><th>회신기한</th><th>상세</th></tr></thead><tbody>
      ${slice.map((d) => {
        const n = dday(d.due_date);
        const waiting = WAITING.includes(d.status);
        const cls = waiting && n !== null ? (n < 0 ? 'over' : n <= 3 ? 'soon' : '') : '';
        const ddText = n === null ? '' : waiting ? (n < 0 ? `D+${-n} 경과` : n === 0 ? 'D-Day' : `D-${n}`) : '';
        return `<tr class="record-row" data-id="${d.id}">
          <td><div class="record-title"><span class="record-no">${esc(d.doc_number || `${d.doc_type} 초안`)}</span>${esc(d.title)}</div>
            <div class="record-summary">${esc((d.content || '').slice(0, 220))}</div>
            <div class="record-tags"><span class="tag ${d.doc_type === 'RFI' ? 'blue' : 'purple'}">${d.doc_type}</span>
              ${(d.zones || []).map((z) => `<span class="tag">${esc(z)}</span>`).join('')}
              ${d.drawing_refs ? `<span class="tag orange">${esc(d.drawing_refs)}</span>` : ''}
              <span class="tag gray">${d.source_channel === 'EMAIL' ? '메일 자동등록' : '웹 등록'}</span>
              ${replyCount[d.id] ? `<span class="tag teal">이력 ${replyCount[d.id]}</span>` : ''}</div></td>
          <td class="topic-cell">${statusBadge(d.status)}<small>${esc(d.discipline || '공종 미지정')}</small></td>
          <td class="round-cell"><strong class="${cls}">${d.due_date ? esc(d.due_date) : '-'}</strong><small>${ddText || `갱신 ${fmt(d.updated_at, false)}`}</small></td>
          <td class="page-cell"><span class="open-page">열기<span class="ico" data-icon="open"></span></span></td></tr>`;
      }).join('')}</tbody></table>`;
    paintIcons($('#tableWrap'));
    $('#pagination').innerHTML = pages > 1 ? `<span class="page-note">${S.page} / ${pages}</span>${
      Array.from({ length: pages }, (_, i) => `<button class="${i + 1 === S.page ? 'active' : ''}" data-page="${i + 1}">${i + 1}</button>`).join('')}` : '';
  }

  /* ============================== 이벤트 (목록) ============================== */
  function setView(view) {
    S.view = view; S.tab = 'all'; S.page = 1;
    $$('.nav-item').forEach((b) => b.classList.toggle('active', b.dataset.view === view));
    $('#viewLabel').textContent = VIEW_LABEL[view];
    $('#listView').hidden = ['users', 'settings'].includes(view);
    $('#usersView').hidden = view !== 'users';
    $('#settingsView').hidden = view !== 'settings';
    const titles = {
      all: ['서리풀 남측 RFI · FCR 현황', '사내 결재 후 공식 발송된 메일과 관계사 회신이 자동으로 적재됩니다.'],
      RFI: ['RFI 기술질의서', '포스코 발송 → 설계사 회신 → 종결'],
      FCR: ['FCR 설계변경요청서', '포스코 발송 → 감리 승인 → 협력사 배포'],
      draft: ['협력사 초안 요청', '협력사가 요청한 RFI/FCR 초안입니다. 원청 검토 후 번호를 부여해 발행합니다.'],
    };
    if (titles[view]) { $('#pageTitle').textContent = titles[view][0]; $('#pageDesc').textContent = titles[view][1]; }
    if (view === 'users') loadUsers();
    if (view === 'settings') renderSettings();
    render();
  }

  $$('.nav-item').forEach((b) => b.addEventListener('click', () => setView(b.dataset.view)));
  $('#statusTabs').addEventListener('click', (e) => { const b = e.target.closest('[data-tab]'); if (b) { S.tab = b.dataset.tab; S.page = 1; render(); } });
  $('#discNav').addEventListener('click', (e) => { const b = e.target.closest('[data-disc]'); if (b) { S.disc = S.disc === b.dataset.disc ? '' : b.dataset.disc; S.page = 1; render(); } });
  $('#clearDisc').addEventListener('click', () => { S.disc = ''; render(); });
  $('#fDisc').addEventListener('change', (e) => { S.disc = e.target.value; S.page = 1; render(); });
  $('#fZone').addEventListener('change', (e) => { S.zone = e.target.value; S.page = 1; render(); });
  $('#fSort').addEventListener('change', (e) => { S.sort = e.target.value; render(); });
  $('#fMine').addEventListener('change', (e) => { S.mine = e.target.checked; S.page = 1; render(); });
  $('#fOverdue').addEventListener('change', (e) => { S.overdue = e.target.checked; S.page = 1; render(); });
  $('#resetFilters').addEventListener('click', () => {
    Object.assign(S, { disc: '', zone: '', sort: 'updated', mine: false, overdue: false, q: '', tab: 'all', page: 1 });
    $('#searchInput').value = ''; $('#fSort').value = 'updated'; $('#fMine').checked = false; $('#fOverdue').checked = false; render();
  });
  $('#searchInput').addEventListener('input', debounce((e) => { S.q = e.target.value; S.page = 1; render(); }, 180));
  $('#quickKeys').addEventListener('click', (e) => { const b = e.target.closest('[data-q]'); if (b) { $('#searchInput').value = b.dataset.q; S.q = b.dataset.q; S.page = 1; render(); } });
  $('#pagination').addEventListener('click', (e) => { const b = e.target.closest('[data-page]'); if (b) { S.page = +b.dataset.page; renderTable(); window.scrollTo({ top: 0, behavior: 'smooth' }); } });
  $('#tableWrap').addEventListener('click', (e) => { const r = e.target.closest('.record-row'); if (r) openDetail(r.dataset.id); });
  document.addEventListener('keydown', (e) => {
    if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) { e.preventDefault(); $('#searchInput').focus(); }
  });

  /* ============================== 상세 ============================== */
  function routeHash() {
    const m = location.hash.match(/doc=([0-9a-f-]{36})/i);
    if (m) openDetail(m[1]);
  }
  window.addEventListener('hashchange', routeHash);

  async function openDetail(id) {
    S.current = { id };
    if (!location.hash.includes(id)) history.replaceState(null, '', `#doc=${id}`);
    const dlg = $('#detailDialog');
    if (!dlg.open) dlg.showModal();
    $('#dThread').innerHTML = '<div class="loading"><span class="spinner"></span>불러오는 중</div>';
    switchTab('info');
    await refreshDetail(true);
  }

  async function refreshDetail(rebuildReply) {
    const id = S.current.id;
    const [d, r] = await Promise.all([
      db.from('documents').select('*').eq('id', id).maybeSingle(),
      db.from('replies').select('*').eq('document_id', id).order('created_at'),
    ]);
    if (!d.data) { $('#dThread').innerHTML = '<div class="empty-state"><strong>열람 권한이 없거나 삭제된 문서입니다.</strong></div>'; return; }
    const doc = d.data; const replies = r.data || [];
    S.current = { id, doc, replies };

    $('#dMeta').innerHTML = `<b>${esc(doc.doc_number || `${doc.doc_type} 초안`)}</b>${statusBadge(doc.status)}
      <span>${esc(doc.discipline || '')}</span><span>${(doc.zones || []).map(esc).join(' · ')}</span>`;
    $('#dTitle').textContent = doc.title;

    // 진행 단계
    const flow = FLOW[doc.doc_type];
    const idx = flow.indexOf(doc.status);
    $('#dFlow').innerHTML = doc.status === 'Draft' ? '<i class="now">초안 · 원청 검토대기</i>'
      : flow.map((s, i) => `<i class="${i < idx ? 'done' : i === idx ? 'now' : ''}">${STATUS[s]}</i>`).join('<b>›</b>');

    // 상태 변경 (포스코)
    const sel = $('#dStatus');
    sel.hidden = !isPosco();
    if (isPosco()) {
      const opts = doc.status === 'Draft' ? ['Draft'] : flow;
      sel.innerHTML = opts.map((s) => `<option value="${s}" ${s === doc.status ? 'selected' : ''}>${STATUS[s]}</option>`).join('');
      sel.disabled = doc.status === 'Draft';
    }
    $$('[data-posco]', $('#detailDialog')).forEach((el) => { if (el !== sel) el.hidden = !isPosco(); });

    // 스레드
    const origin = `<article class="msg origin"><div class="msg-head"><span class="tag ${doc.doc_type === 'RFI' ? 'blue' : 'purple'}">${doc.status === 'Draft' ? '초안 요청' : '최초 발송'}</span>
        <strong>${esc(userName(doc.created_by))}</strong>${groupTag(S.dir.get(doc.created_by)?.group_type || 'posco')}
        <span class="tag gray">${doc.source_channel === 'EMAIL' ? '메일' : '웹'}</span><span class="when">${fmt(doc.created_at)}</span></div>
        <div class="msg-body">${esc(doc.content || '(내용 없음)')}</div>
        ${doc.drawing_refs ? `<div class="msg-foot"><span>관련도면 ${esc(doc.drawing_refs)}</span></div>` : ''}</article>`;
    $('#dThread').innerHTML = origin + replies.map((x) => `<article class="msg">
        <div class="msg-head"><span class="tag ${ACTION_COLOR[x.action_label] || ''}">${esc(x.action_label)}</span>
          <strong>${esc(userName(x.author_id))}</strong>${groupTag(x.author_group)}
          <span class="tag gray">${x.source_channel === 'EMAIL' ? '메일 회신' : '웹 회신'}</span><span class="when">${fmt(x.created_at)}</span></div>
        <div class="msg-body">${esc(x.content)}</div>
        ${x.drawing_refs || x.kakao_notified ? `<div class="msg-foot">${x.drawing_refs ? `<span>관련도면 ${esc(x.drawing_refs)}</span>` : ''}${x.kakao_notified ? '<span>카카오 알림 발송됨</span>' : ''}</div>` : ''}
      </article>`).join('');

    renderInfoTab(doc);
    if (rebuildReply) renderReplyTab(doc);
    if (isPosco()) renderLogTab(doc.id);
  }

  function renderInfoTab(doc) {
    const n = dday(doc.due_date);
    const assigned = (doc.assigned_users || []).map((id) => S.dir.get(id)).filter(Boolean);
    const extra = Object.entries(doc.custom_fields || {}).filter(([k]) => k !== 'email_subject');
    $('#tab-info').innerHTML = `
      <div class="info-section"><p class="info-label">기본 정보</p><dl class="kv">
        <dt>문서구분</dt><dd>${doc.doc_type === 'RFI' ? 'RFI (기술질의서)' : 'FCR (설계변경요청서)'}</dd>
        <dt>문서번호</dt><dd>${esc(doc.doc_number || '미부여 (초안)')}</dd>
        <dt>처리단계</dt><dd>${statusBadge(doc.status)}</dd>
        <dt>공종</dt><dd>${esc(doc.discipline || '-')}</dd>
        <dt>작업구간</dt><dd>${esc((doc.zones || []).join(', ') || '-')}</dd>
        <dt>회신기한</dt><dd>${esc(doc.due_date || '-')}${n !== null && WAITING.includes(doc.status) ? ` <span class="tag ${n < 0 ? 'red' : n <= 3 ? 'orange' : ''}">${n < 0 ? `D+${-n}` : `D-${n}`}</span>` : ''}</dd>
        <dt>관련도면</dt><dd>${esc(doc.drawing_refs || '-')}</dd>
        <dt>등록경로</dt><dd>${doc.source_channel === 'EMAIL' ? '이메일 자동등록' : '웹 직접등록'}</dd>
        <dt>등록 / 갱신</dt><dd>${fmt(doc.created_at)}<br>${fmt(doc.updated_at)}</dd>
        ${extra.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(typeof v === 'object' ? JSON.stringify(v) : v)}</dd>`).join('')}
      </dl></div>
      <div class="info-section"><p class="info-label">원문 · 첨부 (사내 SharePoint)</p>
        ${doc.sharepoint_ref ? `<div class="sp-ref"><span>${esc(doc.sharepoint_ref)}</span><button data-copy="${esc(doc.sharepoint_ref)}">경로 복사</button></div>`
          : '<p class="hint">등록된 SharePoint 경로가 없습니다.</p>'}
        <p class="hint">보안정책에 따라 첨부파일은 외부 DB에 저장하지 않습니다.</p></div>
      <div class="info-section"><p class="info-label">열람 권한</p>
        <div class="people">${(doc.assigned_groups || []).map(groupTag).join('') || '<span class="hint">지정 그룹 없음</span>'}</div>
        <p class="info-label" style="margin-top:12px">지정 인원 (${assigned.length})</p>
        <div class="people">${assigned.map((u) => `<span class="tag ${GROUP_COLOR[u.group_type]}">${esc(u.name)} · ${esc(u.company_name)}</span>`).join('') || '<span class="hint">-</span>'}</div></div>
      ${isPosco() ? `<div class="info-section"><p class="info-label">원청 관리</p><div class="people">
        ${doc.status === 'Draft' ? '<button class="btn primary sm" data-act="approve">번호 부여 후 발행</button>' : ''}
        <button class="btn sm" data-act="edit">정보 · 권한 수정</button>
        ${doc.status === 'Draft' || S.me.is_admin ? '<button class="btn danger sm" data-act="delete">삭제</button>' : ''}</div></div>`
        : doc.status === 'Draft' && doc.created_by === S.me.id ? `<div class="info-section"><div class="people">
        <button class="btn sm" data-act="edit">초안 수정</button><button class="btn danger sm" data-act="delete">초안 삭제</button></div></div>` : ''}`;
  }

  function partnerPicker(doc) {
    const partners = [...S.dir.values()].filter((u) => u.group_type === 'partner');
    const byCo = partners.reduce((m, u) => ((m[u.company_name] ||= []).push(u), m), {});
    return `<div class="pick">${Object.entries(byCo).map(([co, us]) => `<div class="pick-group">${esc(co)}</div>${
      us.map((u) => `<label><input type="checkbox" name="dist" value="${u.id}" ${(doc.assigned_users || []).includes(u.id) ? 'checked' : ''}>${esc(u.name)} · ${esc(u.email)}</label>`).join('')}`).join('')
      || '<span class="hint">등록된 협력사 사용자가 없습니다.</span>'}</div>`;
  }

  function renderReplyTab(doc) {
    const g = S.me.group_type;
    let actions = ACTIONS[g] || [];
    if (doc.doc_type === 'RFI') actions = actions.filter((a) => a !== '협력사배포');
    const el = $('#tab-reply');
    el.innerHTML = '';
    if (doc.status === 'Draft' && !isPosco()) { el.innerHTML = '<div class="notice">원청 검토 대기 중인 초안입니다. 발행 후 회신할 수 있습니다.</div>'; return; }
    if (doc.status === 'Closed') { el.innerHTML = '<div class="notice">종결된 문서입니다. 추가 의견이 필요하면 원청에 재개를 요청하세요.</div>'; if (!isPosco()) return; }
    const hint = {
      design: '설계회신 등록 시 RFI가 [회신완료]로 전환됩니다.', cm: '감리회신 등록 시 FCR이 [감리승인완료]로 전환됩니다.',
      posco: '협력사배포 시 선택한 협력사에 열람 권한이 부여되고 FCR이 [협력사배포완료]로 전환됩니다.',
      client: '발주처 의견은 스레드에 기록되고 관련자에게 알림이 발송됩니다.', partner: '자사 건에 대한 보완 의견을 남길 수 있습니다.',
    }[g];
    el.innerHTML += `<form id="replyForm" class="form-grid one">
      <label>구분<select name="action">${actions.map((a) => `<option>${a}</option>`).join('')}</select></label>
      <div id="distWrap" hidden><p class="info-label">배포 대상 협력사</p>${partnerPicker(doc)}</div>
      <label>회신 내용<textarea name="content" required placeholder="회신 내용을 입력하세요. (첨부는 SharePoint 경로로 기재)"></textarea></label>
      <label>관련도면<input name="drawing" class="text-input" placeholder="예: S-102, A-301"></label>
      <label class="check-label big"><input type="checkbox" name="kakao">카카오톡 알림 동시 발송</label>
      <div class="notice">${esc(hint)}</div>
      <button class="btn primary" type="submit">회신 등록</button></form>`;
    const form = $('#replyForm');
    const syncDist = () => { $('#distWrap').hidden = form.action.value !== '협력사배포'; };
    form.action.addEventListener('change', syncDist); syncDist();
    form.addEventListener('submit', (e) => { e.preventDefault(); submitReply(form); });
  }

  async function submitReply(form) {
    const { doc } = S.current;
    const btn = form.querySelector('[type=submit]'); btn.disabled = true;
    try {
      const action = form.action.value;
      let recipientIds = null;
      if (action === '협력사배포') {
        const picked = $$('input[name=dist]:checked', form).map((i) => i.value);
        if (!picked.length) throw new Error('배포할 협력사 담당자를 선택하세요.');
        const users = [...new Set([...(doc.assigned_users || []), ...picked])];
        const groups = [...new Set([...(doc.assigned_groups || []), 'partner'])];
        const { error } = await db.from('documents').update({ assigned_users: users, assigned_groups: groups }).eq('id', doc.id);
        if (error) throw error;
        recipientIds = picked;
      }
      const { data, error } = await db.from('replies').insert({
        document_id: doc.id, author_id: S.me.id, author_group: S.me.group_type, source_channel: 'WEB',
        action_label: action, content: form.content.value.trim(), drawing_refs: form.drawing.value.trim() || null,
      }).select().single();
      if (error) throw error;
      toast('회신이 등록되었습니다.');
      notifyServer({ document_id: doc.id, reply_id: data.id, kakao: form.kakao.checked, recipient_ids: recipientIds });
      form.reset();
      await loadAll(); await refreshDetail(true);
    } catch (e) { toast(friendlyError(e), true); } finally { btn.disabled = false; }
  }

  async function renderLogTab(docId) {
    const { data } = await db.from('notification_logs').select('*').eq('document_id', docId).order('sent_at', { ascending: false }).limit(200);
    $('#tab-log').innerHTML = (data || []).length ? data.map((l) => `<div class="log-row"><span class="tag ${l.channel === 'EMAIL' ? 'blue' : 'orange'}">${l.channel}</span>
      <span>${esc(l.recipient)}</span><span class="tag ${l.status === 'SENT' ? 'green' : 'red'}" title="${esc(l.error || '')}">${esc(l.status)}</span><small>${fmt(l.sent_at)}</small></div>`).join('')
      : '<p class="hint">발송 이력이 없습니다.</p>';
  }

  function switchTab(tab) {
    $$('#dTabs button').forEach((b) => b.classList.toggle('active', b.dataset.tab === tab));
    ['info', 'reply', 'log'].forEach((t) => { $(`#tab-${t}`).hidden = t !== tab; });
  }
  $('#dTabs').addEventListener('click', (e) => { const b = e.target.closest('[data-tab]'); if (b) switchTab(b.dataset.tab); });
  $('#dClose').addEventListener('click', () => $('#detailDialog').close());
  $('#detailDialog').addEventListener('close', () => { S.current = null; history.replaceState(null, '', location.pathname); });
  $('#dCopy').addEventListener('click', () => { navigator.clipboard?.writeText(`${CFG.APP_URL}/#doc=${S.current.id}`); toast('바로가기 링크를 복사했습니다.'); });
  $('#dStatus').addEventListener('change', async (e) => {
    const { error } = await db.from('documents').update({ status: e.target.value }).eq('id', S.current.id);
    if (error) return toast(friendlyError(error), true);
    toast(`상태를 [${STATUS[e.target.value]}](으)로 변경했습니다.`);
    await loadAll(); refreshDetail(false);
  });
  $('#tab-info').addEventListener('click', async (e) => {
    const c = e.target.closest('[data-copy]');
    if (c) { navigator.clipboard?.writeText(c.dataset.copy); return toast('SharePoint 경로를 복사했습니다.'); }
    const a = e.target.closest('[data-act]'); if (!a) return;
    const { doc } = S.current;
    if (a.dataset.act === 'edit') openDocForm(doc, false);
    if (a.dataset.act === 'approve') openDocForm(doc, true);
    if (a.dataset.act === 'delete') {
      if (!confirm(`${doc.doc_number || '초안'} 문서를 삭제할까요? 되돌릴 수 없습니다.`)) return;
      const { error } = await db.from('documents').delete().eq('id', doc.id);
      if (error) return toast(friendlyError(error), true);
      $('#detailDialog').close(); toast('삭제했습니다.'); loadAll();
    }
  });

  /* ============================== 등록 / 수정 폼 ============================== */
  function nextNumber(type) {
    const y = new Date().getFullYear();
    const nums = S.docs.map((d) => d.doc_number).filter((n) => n && n.startsWith(`${type}-${y}-`)).map((n) => +n.split('-')[2]);
    return `${type}-${y}-${String((nums.length ? Math.max(...nums) : 0) + 1).padStart(3, '0')}`;
  }

  function recipientPicker(doc) {
    const sel = new Set(doc?.assigned_users || []);
    const groups = Object.keys(GROUPS);
    return `<div class="full"><p class="info-label">열람 그룹 (수신·참조)</p><div class="checks">
      ${groups.map((g) => `<label class="check-label big"><input type="checkbox" name="grp" value="${g}" ${(doc?.assigned_groups || ['posco']).includes(g) ? 'checked' : ''} ${g === 'posco' ? 'disabled checked' : ''}>${GROUPS[g]}</label>`).join('')}</div></div>
      <div class="full"><p class="info-label">지정 인원 (알림 수신 · 협력사는 지정된 회사만 열람)</p><div class="pick">
      ${groups.map((g) => {
        const us = [...S.dir.values()].filter((u) => u.group_type === g);
        return us.length ? `<div class="pick-group">${GROUPS[g]}</div>${us.map((u) => `<label><input type="checkbox" name="usr" value="${u.id}" data-g="${g}" ${sel.has(u.id) ? 'checked' : ''}>${esc(u.name)} · ${esc(u.company_name)}</label>`).join('')}` : '';
      }).join('')}</div></div>`;
  }

  function openDocForm(doc = null, approve = false) {
    S.editing = { doc, approve };
    const partner = S.me.group_type === 'partner';
    const type = doc?.doc_type || 'RFI';
    $('#formTitle').textContent = approve ? '초안 검토 · 번호 부여 후 발행' : doc ? '문서 정보 수정' : partner ? 'RFI / FCR 초안 요청' : 'RFI / FCR 신규 등록';
    $('#formSubmit').textContent = approve ? '발행' : doc ? '저장' : partner ? '초안 요청' : '등록';
    $('#kakaoWrap').hidden = !!doc && !approve;
    $('#formKakao').checked = false;
    const discs = [...new Set([...CFG.DISCIPLINES, ...S.docs.map((d) => d.discipline).filter(Boolean)])];
    $('#formBody').innerHTML = `<div class="form-grid">
      <label>문서구분<select name="doc_type" ${doc ? 'disabled' : ''}><option value="RFI" ${type === 'RFI' ? 'selected' : ''}>RFI (기술질의서)</option><option value="FCR" ${type === 'FCR' ? 'selected' : ''}>FCR (설계변경요청서)</option></select></label>
      ${partner ? '<div class="hint">문서번호는 원청 검토 후 부여됩니다.</div>'
        : `<label>문서번호<input name="doc_number" class="text-input" required pattern="(RFI|FCR)-\\d{4}-\\d{3,4}" value="${esc(doc?.doc_number || nextNumber(type))}"></label>`}
      <label class="full">제목<input name="title" class="text-input" required value="${esc(doc?.title || '')}" placeholder="예: C1구간 지하층 코어 벽체 개구부 변경 요청"></label>
      <label>공종<input name="discipline" class="text-input" list="discList" value="${esc(doc?.discipline || '')}"><datalist id="discList">${discs.map((d) => `<option value="${esc(d)}">`).join('')}</datalist></label>
      <label>작업구간 (쉼표 구분)<input name="zones" class="text-input" value="${esc((doc?.zones || []).join(', '))}" placeholder="C1, C2"></label>
      <label>회신기한<input name="due_date" type="date" class="text-input" value="${esc(doc?.due_date || '')}"></label>
      <label>관련도면<input name="drawing_refs" class="text-input" value="${esc(doc?.drawing_refs || '')}" placeholder="S-102, S-105"></label>
      <label class="full">사내 SharePoint 경로<input name="sharepoint_ref" class="text-input" value="${esc(doc?.sharepoint_ref || '')}" placeholder="BIM주간회의자료/FCR_008"></label>
      <label class="full">내용요약<textarea name="content" required>${esc(doc?.content || '')}</textarea></label>
      ${partner ? '' : recipientPicker(doc)}
      <p class="hint full">${partner ? '초안은 원청(포스코이앤씨) 검토 후 공식 발행됩니다.' : '웹 등록은 사내 결재 완료 건만 진행하세요. 일반적으로는 결재 후 메일 발송(참조: inbound@srp-pmis.kr)으로 자동 등록됩니다.'}</p></div>`;
    const typeSel = $('#formBody [name=doc_type]'); const numIn = $('#formBody [name=doc_number]');
    typeSel.addEventListener('change', () => { if (numIn && !doc) numIn.value = nextNumber(typeSel.value); });
    $('#formDialog').showModal();
  }

  $('#newDocBtn').addEventListener('click', () => openDocForm());
  $$('[data-close]').forEach((b) => b.addEventListener('click', () => b.closest('dialog').close()));

  $('#docForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = $('#formBody'); const { doc, approve } = S.editing;
    const v = (n) => f.querySelector(`[name=${n}]`)?.value.trim();
    const partner = S.me.group_type === 'partner';
    const type = doc?.doc_type || v('doc_type');
    const row = {
      title: v('title'), discipline: v('discipline') || null,
      zones: (v('zones') || '').split(/[,\s/]+/).map((z) => z.trim()).filter(Boolean),
      due_date: v('due_date') || null, drawing_refs: v('drawing_refs') || null,
      sharepoint_ref: v('sharepoint_ref') || null, content: v('content'),
    };
    if (!partner) {
      row.doc_number = v('doc_number').toUpperCase();
      const users = $$('input[name=usr]:checked', f).map((i) => i.value);
      const groups = new Set(['posco', ...$$('input[name=grp]:checked', f).map((i) => i.value)]);
      $$('input[name=usr]:checked', f).forEach((i) => groups.add(i.dataset.g));
      row.assigned_users = [...new Set([...(doc ? [doc.created_by].filter(Boolean) : [S.me.id]), ...users])];
      row.assigned_groups = [...groups];
    }
    const btn = $('#formSubmit'); btn.disabled = true;
    try {
      let saved;
      if (doc) {
        if (approve) row.status = type === 'RFI' ? 'Issued' : 'CM_Review';
        const { data, error } = await db.from('documents').update(row).eq('id', doc.id).select().single();
        if (error) throw error; saved = data;
      } else {
        Object.assign(row, { doc_type: type, created_by: S.me.id, source_channel: 'WEB' });
        if (partner) Object.assign(row, { status: 'Draft', doc_number: null, assigned_users: [S.me.id], assigned_groups: ['partner'] });
        else row.status = type === 'RFI' ? 'Issued' : 'CM_Review';
        const { data, error } = await db.from('documents').insert(row).select().single();
        if (error) throw error; saved = data;
      }
      $('#formDialog').close();
      toast(approve ? '발행되었습니다.' : doc ? '저장되었습니다.' : partner ? '초안이 요청되었습니다.' : '등록되었습니다.');
      if (!doc || approve) notifyServer({ document_id: saved.id, kakao: $('#formKakao').checked });
      await loadAll(); openDetail(saved.id);
    } catch (err) { toast(friendlyError(err), true); } finally { btn.disabled = false; }
  });

  /* ============================== 사용자 관리 ============================== */
  let USERS = [];
  async function loadUsers() {
    const { data, error } = await db.from('users').select('*').order('group_type').order('company_name').order('name');
    if (error) return toast(friendlyError(error), true);
    USERS = data; renderUsers();
  }
  function renderUsers() {
    const g = $('#uGroup').value; const q = $('#uSearch').value.trim().toLowerCase();
    const list = USERS.filter((u) => (!g || u.group_type === g) && (!q || `${u.name} ${u.company_name} ${u.email}`.toLowerCase().includes(q)));
    $('#usersTable').innerHTML = `<table class="records-table"><thead><tr><th>이름 · 이메일</th><th>그룹 · 회사</th><th>알림</th><th>상태</th></tr></thead><tbody>
      ${list.map((u) => `<tr class="record-row" data-uid="${u.id}"><td><div class="record-title">${esc(u.name)}${u.is_admin ? ' <span class="tag blue">관리자</span>' : ''}</div><div class="record-summary">${esc(u.email)} ${u.phone_number ? `· ${esc(u.phone_number)}` : ''}</div></td>
      <td class="topic-cell">${groupTag(u.group_type)}<small>${esc(u.company_name)}</small></td>
      <td class="topic-cell">${u.notify_email ? '<span class="tag blue">메일</span>' : ''} ${u.notify_kakao ? '<span class="tag orange">카카오</span>' : ''}</td>
      <td class="page-cell">${u.is_active ? (u.auth_user_id ? '<span class="tag green">가입완료</span>' : '<span class="tag">가입대기</span>') : '<span class="tag red">비활성</span>'}</td></tr>`).join('')}
      </tbody></table>`;
  }
  $('#uGroup').innerHTML = `<option value="">그룹 전체</option>${Object.entries(GROUPS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}`;
  $('#uGroup').addEventListener('change', renderUsers);
  $('#uSearch').addEventListener('input', debounce(renderUsers, 150));

  let editingUser = null;
  function openUserForm(u = null) {
    editingUser = u;
    const f = $('#userForm');
    $('#userFormTitle').textContent = u ? '사용자 수정' : '사용자 추가';
    f.group_type.innerHTML = Object.entries(GROUPS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('');
    f.name.value = u?.name || ''; f.email.value = u?.email || ''; f.company_name.value = u?.company_name || '';
    f.group_type.value = u?.group_type || 'partner'; f.phone_number.value = u?.phone_number || '';
    f.notify_email.checked = u ? u.notify_email : true; f.notify_kakao.checked = !!u?.notify_kakao;
    f.is_admin.checked = !!u?.is_admin; f.is_active.checked = u ? u.is_active : true;
    $('#userDialog').showModal();
  }
  $('#addUserBtn').addEventListener('click', () => openUserForm());
  $('#usersTable').addEventListener('click', (e) => { const r = e.target.closest('[data-uid]'); if (r) openUserForm(USERS.find((u) => u.id === r.dataset.uid)); });
  $('#userForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target;
    const row = {
      name: f.name.value.trim(), email: f.email.value.trim().toLowerCase(), company_name: f.company_name.value.trim(),
      group_type: f.group_type.value, phone_number: f.phone_number.value.trim() || null,
      notify_email: f.notify_email.checked, notify_kakao: f.notify_kakao.checked, is_admin: f.is_admin.checked, is_active: f.is_active.checked,
    };
    const q = editingUser ? db.from('users').update(row).eq('id', editingUser.id) : db.from('users').insert(row);
    const { error } = await q;
    if (error) return toast(/duplicate/i.test(error.message) ? '이미 등록된 이메일입니다.' : friendlyError(error), true);
    $('#userDialog').close(); toast('저장되었습니다.'); loadUsers(); loadAll();
  });

  /* ============================== 알림 설정 ============================== */
  function renderSettings() {
    const me = S.me;
    $('#profileBox').innerHTML = `<b>${esc(me.name)}</b> · ${esc(me.email)}<br>${esc(me.company_name)} · ${GROUPS[me.group_type]}${me.is_admin ? ' · 관리자' : ''}`;
    $('#sEmail').checked = me.notify_email; $('#sKakao').checked = me.notify_kakao; $('#sPhone').value = me.phone_number || '';
  }
  $('#settingsForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const { error } = await db.rpc('update_my_notify', { p_email: $('#sEmail').checked, p_kakao: $('#sKakao').checked, p_phone: $('#sPhone').value });
    if (error) return toast(friendlyError(error), true);
    const { data } = await db.rpc('my_profile'); S.me = data[0];
    toast('알림 설정을 저장했습니다.');
  });

  /* ============================== 시작 ============================== */
  paintIcons();
  db.auth.getSession().then(({ data: { session } }) => {
    if (/type=recovery/.test(location.hash)) return showAuth('newpw');
    if (session) boot(session); else showAuth('login');
  });
})();
