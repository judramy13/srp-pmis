/* 서리풀 북측 RFI / FCR / 도면배포 PMIS — 프론트엔드 v3.0 (Vanilla JS + Supabase) */
window.PMIS_VERSION = '3.0';
'use strict';
(() => {
  const CFG = window.PMIS_CONFIG;
  // 초대·비밀번호 재설정 링크로 들어왔는지 (Supabase 가 주소를 지우기 전에 확인)
  const AUTH_HASH = location.hash;
  const LINK_TYPE = (AUTH_HASH.match(/type=(invite|recovery|signup|magiclink)/) || [])[1] || '';
  const LINK_ERROR = /error_code=([a-z_]+)/.exec(AUTH_HASH)?.[1] || '';
  const db = window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
  });

  /* ============================== 상수 ============================== */
  // 그룹은 DB(groups)에서 불러와 채움 — 그룹·권한 관리 화면에서 추가·수정·삭제
  const GROUPS = {};          // code → 그룹명
  const GROUP_COLOR = {};     // code → 색
  const GRP = {};             // code → 그룹 권한 전체
  const REPLY_LABELS = ['설계회신', '감리회신', '발주처의견', '원청의견', '보완요청'];
  const REPLY_HINT = {
    설계회신: '설계회신 등록 시 RFI가 [회신완료]로 전환됩니다.', 감리회신: '감리회신 등록 시 FCR이 [감리승인완료]로 전환됩니다.',
    협력사배포: '선택한 회사에 알림이 가고 FCR이 [협력사배포완료]로 전환됩니다.',
    발주처의견: '의견은 스레드에 기록되고 관련자에게 알림이 발송됩니다.', 원청의견: '의견은 스레드에 기록되고 관련자에게 알림이 발송됩니다.',
    보완요청: '보완 요청은 스레드에 기록되고 관련자에게 알림이 발송됩니다.',
  };
  const COLORS = { blue: '파랑', purple: '보라', teal: '청록', orange: '주황', green: '초록', red: '빨강', gray: '회색' };
  const RFI_SCOPE = { all: '전체', assigned: '지정된 건', company: '같은 회사 지정 건' };
  const DWG_SCOPE = { all: '전체', company: '자사 수신 건' };
  const MENUS = { RFI: 'RFI 기술질의', FCR: 'FCR 설계변경', DWG: '도면배포현황' };
  // DB default_menus() 와 동일
  const DEFAULT_MENUS = {};    // code → 기본 메뉴
  const STATUS = {
    Draft: '초안', Issued: '발송됨', Answered: '회신완료', Closed: '종결',
    CM_Review: '감리검토중', CM_Approved: '감리승인완료', Distributed: '협력사배포완료',
  };
  const FLOW = { RFI: ['Issued', 'Answered', 'Closed'], FCR: ['CM_Review', 'CM_Approved', 'Distributed', 'Closed'] };
  const WAITING = ['Issued', 'CM_Review'];
  const DUE_DAYS = 7;          // 회신기한 기본값 (발송일 + 7일)
  const SOON_DAYS = 7;         // '임박' 표시 기준 (회신기한 7일 이내)
  const ACTION_COLOR = { 설계회신: 'teal', 감리회신: 'purple', 협력사배포: 'green', 발주처의견: 'orange', 보완요청: 'red', 원청의견: 'blue' };
  const ROLES = { user: '일반사용자', admin: '관리자', super: '최고관리자' };
  const VIEW_LABEL = { groups: '그룹·권한 관리', all: '전체 현황', RFI: 'RFI 기술질의', FCR: 'FCR 설계변경', DWG: '도면배포현황', users: '사용자 관리', settings: '설정', help: '사용법', contacts: '협력사 연락처' };

  const ICONS = {
    building: '<svg viewBox="0 0 36 36" fill="none"><path d="M3 31h30" stroke="white" stroke-width="2.2" stroke-linecap="round"/><path d="M6 30V13l11-5v22M18 30V4l12 5v21" fill="#fff"/><path d="M21 12h5M21 17h5M21 22h5M9 17h5M9 22h5" stroke="#2563eb" stroke-width="1.6"/></svg>',
    grid: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
    question: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM9.5 9a2.6 2.6 0 0 1 5 1c0 1.8-2.5 2.2-2.5 4M12 17.5v.01',
    swap: 'M7 4 3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7',
    layers: 'M12 3 2 8l10 5 10-5-10-5zM2 13l10 5 10-5M2 17.5l10 5 10-5',
    users: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21c0-4 3-6 7-6s7 2 7 6M16 3.5a4 4 0 0 1 0 7.5M18 15c2.5.5 4 2.5 4 6',
    bell: 'M6 16V11a6 6 0 1 1 12 0v5l2 2H4l2-2zM10 21h4',
    gear: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z',
    book: 'M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2zM4 21V5M8 7h7M8 11h7',
    lock: 'M6 11h12v10H6zM8 11V7a4 4 0 0 1 8 0v4',
    search: 'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-4.3-4.3',
    plus: 'M12 5v14M5 12h14',
    reset: 'M4 4v6h6M20 20v-6h-6M5 15a8 8 0 0 0 14 2M19 9A8 8 0 0 0 5 7',
    link: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
    open: 'M14 4h6v6M20 4l-9 9M18 14v6H4V6h6',
    shield: 'M12 3 4 6v6c0 4.5 3.4 8.3 8 9 4.6-.7 8-4.5 8-9V6l-8-3zM9 12l2 2 4-4',
  };

  /* ============================== 상태 ============================== */
  const S = {
    me: null, menus: [], dir: new Map(), docs: [], replies: [], dwg: [], resp: {},
    view: 'all', contacts: [], tab: 'all', disc: '', zone: '', sort: 'sent', mine: false, overdue: false, q: '', page: 1, dwgMode: 'list',
    current: null, booted: false, booting: false, editing: null,
  };

  /* ============================== 유틸 ============================== */
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const myGrp = () => GRP[S.me?.group_type] || {};
  // 등록·상태관리 권한 (최고관리자 포함)
  const isPosco = () => ['admin', 'super'].includes(S.me?.role);   // 등록·상태관리 = 관리자 이상
  // 도면배포를 '자사 수신 건'만 보는 계정 (협력사 시점)
  const isPartner = () => !isPosco() && myGrp().dwg_scope === 'company';
  const canReceive = () => !!myGrp().can_receive_dwg;
  const manageCodes = () => (S.me ? [S.me.group_type] : []);
  const receiverUser = (u) => !!GRP[u.group_type]?.can_receive_dwg;
  const isSuper = () => S.me?.role === 'super';
  const isAdmin = () => ['admin', 'super'].includes(S.me?.role);
  const activeUsers = () => [...S.dir.values()].filter((u) => u.is_active !== false && !u.deleted_at);
  const can = (m) => S.menus.includes(m);
  const kstDate = (offsetDays = 0) => new Date(Date.now() + 9 * 3600e3 + offsetDays * 86400e3).toISOString().slice(0, 10);
  const dday = (date) => (date ? Math.round((new Date(`${date}T00:00:00+09:00`) - new Date(`${kstDate()}T00:00:00+09:00`)) / 86400000) : null);
  const fmt = (ts, withTime = true) => {
    if (!ts) return '-';
    const d = new Date(ts); const p = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}.${p(d.getMonth() + 1)}.${p(d.getDate())}${withTime ? ` ${p(d.getHours())}:${p(d.getMinutes())}` : ''}`;
  };
  const userName = (id) => { const u = S.dir.get(id); return u ? `${u.name} (${u.company_name})${u.deleted_at ? ' · 삭제된 사용자' : ''}` : '알 수 없음'; };
  const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
  const statusBadge = (s) => `<span class="status st-${esc(s)}">${esc(STATUS[s] || s)}</span>`;
  const groupTag = (g) => `<span class="tag ${GROUP_COLOR[g] || 'gray'}">${esc(GROUPS[g] || '(삭제된 그룹)')}</span>`;

  // 문서번호 인식 (Worker 의 parseDocRef 와 동일 규칙)
  function parseDocRef(subject = '') {
    const s = subject.normalize('NFC').replace(/^\s*((re|fw|fwd|회신|전달|답장)\s*[:：]\s*)+/gi, '');
    let m = s.match(/서리풀\s*북\s*[-_ ]\s*(RFI|FCR)\s*[-_ ]\s*(?:([^\s\-_()\d][^\s\-_()]*?)\s*[-_ ]\s*)?(\d{6})(?:\s*-\s*(\d{1,2}))?(?!\d)/i);
    let type; let disc; let date; let seq;
    if (m) [, type, disc, date, seq] = m;
    else {
      m = s.match(/(?<!\d)(\d{6})(?:\s*-\s*(\d{1,2}))?\s*[-_ ]\s*서리풀\s*북\s*[-_ ]\s*(RFI|FCR)\s*[-_ ]\s*([^\s\-_()]+)/i);
      if (m) [, date, seq, type, disc] = m;
    }
    if (!m) {   // 짧은 형식: RFI-260625-01
      m = s.match(/(?<![A-Za-z])(RFI|FCR)\s*-\s*(\d{6})(?:\s*-\s*(\d{1,2}))?(?!\d)/i);
      if (m) [, type, date, seq] = m;
    }
    if (!m) return null;
    type = type.toUpperCase(); seq = seq ? seq.padStart(2, '0') : ''; disc = disc || '';
    const tail = seq ? `-${seq}` : '';
    return { type, disc, date, key: `${type}-${date}${tail}`, number: `서리풀북-${type}${disc ? `-${disc}` : ''}-${date}${tail}`,
      title: s.slice(m.index + m[0].length).replace(/^\s*\([^)]*\)/, '').replace(/^[\s_\-:)]+/, '').trim() };
  }
  // 날짜(YYYY-MM-DD) 사이 일수
  const daysBetween = (a, b) => (a && b ? Math.round((new Date(`${b}T00:00:00+09:00`) - new Date(`${a}T00:00:00+09:00`)) / 86400000) : null);
  const replyDays = (d) => daysBetween(d.sent_at, d.replied_at);                       // 회신 소요일
  const elapsedDays = (d) => (d.replied_at ? null : daysBetween(d.sent_at, kstDate())); // 미회신 경과일
  const fmtSize = (b) => (b == null ? '' : b > 1048576 ? `${(b / 1048576).toFixed(1)}MB` : `${Math.max(1, Math.round(b / 1024))}KB`);

  async function loadGroups() {
    const { data, error } = await db.from('groups').select('*').order('sort').order('name');
    if (error) { toast(friendlyError(error), true); return; }
    [GROUPS, GROUP_COLOR, GRP, DEFAULT_MENUS].forEach((o) => Object.keys(o).forEach((k) => delete o[k]));
    data.forEach((g) => { GROUPS[g.code] = g.name; GROUP_COLOR[g.code] = g.color; GRP[g.code] = g; DEFAULT_MENUS[g.code] = g.default_menus || []; });
    const cur = $('#uGroup').value;
    $('#uGroup').innerHTML = `<option value="">그룹 전체</option>${data.map((g) => `<option value="${g.code}" ${g.code === cur ? 'selected' : ''}>${esc(g.name)}</option>`).join('')}`;
  }

  function paintIcons(root = document) {
    $$('[data-icon]', root).forEach((el) => {
      if (el.dataset.painted) return;
      const ic = ICONS[el.dataset.icon]; if (!ic) return;
      el.innerHTML = ic.startsWith('<svg') ? ic
        : `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${ic}"/></svg>`;
      el.dataset.painted = '1';
    });
  }

  let toastTimer;
  function toast(msg, err = false) {
    const t = $('#toast');
    t.textContent = msg; t.classList.toggle('err', err); t.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 3500);
  }

  function friendlyError(e) {
    const m = e?.message || String(e);
    if (/row-level security/i.test(m)) return '권한이 없습니다. (그룹·메뉴 권한 정책)';
    if (/duplicate key.*doc_number/i.test(m)) return '이미 등록된 문서번호입니다.';
    if (/duplicate key.*dist_number/i.test(m)) return '이미 등록된 배포번호입니다.';
    if (/documents_doc_key_uq/i.test(m)) return '같은 문서번호(날짜·순번)가 이미 있습니다.';
    if (/documents_key_ck/i.test(m)) return '문서번호를 인식할 수 없습니다. 예: 서리풀북-RFI-건축-260625-01';
    if (/documents_number_type/i.test(m)) return '문서번호 접두어와 문서구분이 다릅니다.';
    if (/Database error saving new user|미등록/i.test(m)) return 'PMIS에 등록되지 않은 이메일입니다. 관리자에게 등록을 요청하세요.';
    if (/Invalid login/i.test(m)) return '이메일 또는 비밀번호가 올바르지 않습니다.';
    if (/different from the old password/i.test(m)) return '지금과 다른 비밀번호를 입력하세요.';
    if (/Password should be|weak password|at least/i.test(m)) return '비밀번호가 너무 단순합니다. 8자 이상, 영문·숫자를 섞어 주세요.';
    if (/reauthenticat/i.test(m)) return '보안을 위해 다시 로그인한 뒤 비밀번호를 변경해 주세요.';
    return m;
  }

  async function inviteServer(userId) {
    const { data: { session } } = await db.auth.getSession();
    const r = await fetch(CFG.NOTIFY_ENDPOINT.replace(/\/notify$/, '/invite'), {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
      body: JSON.stringify({ user_id: userId }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || r.status);
    return j;
  }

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
    } catch (e) { toast(`알림 발송 실패: ${e.message}`, true); }
  }

  /* ============================== 인증 ============================== */
  function showPwSetup(type) {
    S.pwSetup = true;
    $('#newPwMsg').innerHTML = type === 'invite'
      ? '<b>서리풀 PMIS에 오신 것을 환영합니다.</b><br>앞으로 로그인할 때 쓸 비밀번호를 정해 주세요. (8자 이상)'
      : '새 비밀번호를 정해 주세요. (8자 이상)';
    $('#newPwBtn').textContent = type === 'invite' ? '비밀번호 설정하고 시작하기' : '비밀번호 변경';
    showAuth('newpw');
  }

  function showAuth(mode = 'login') {
    $('#app').hidden = true; $('#authScreen').hidden = false;
    $('#loginForm').hidden = mode !== 'login';
    $('#newPwForm').hidden = mode !== 'newpw';
    $('#unregistered').hidden = mode !== 'unreg';
  }

  $('#loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const { error } = await db.auth.signInWithPassword({ email: $('#loginEmail').value.trim(), password: $('#loginPw').value });
    if (error) toast(friendlyError(error), true);
  });
  $('#newPwForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    if ($('#newPw').value !== $('#newPw2').value) return toast('두 비밀번호가 다릅니다.', true);
    const { error } = await db.auth.updateUser({ password: $('#newPw').value });
    if (error) return toast(friendlyError(error), true);
    toast('비밀번호가 설정되었습니다.');
    S.pwSetup = false; history.replaceState(null, '', location.pathname);
    const { data: { session } } = await db.auth.getSession(); boot(session);
  });
  const logout = async () => { await db.auth.signOut(); location.hash = ''; location.reload(); };
  $('#logoutBtn').addEventListener('click', logout);
  $('#logoutUnreg').addEventListener('click', logout);

  db.auth.onAuthStateChange((event, session) => {
    if (event === 'PASSWORD_RECOVERY') { S.pwSetup = true; return showPwSetup('recovery'); }
    if (event === 'SIGNED_IN' && session && !S.booted) setTimeout(() => boot(session), 0);
    if (event === 'SIGNED_OUT') { S.booted = false; showAuth('login'); }
  });

  function applyProfile(me) {
    S.me = me;
    S.menus = me.role === 'super' ? ['RFI', 'FCR', 'DWG'] : (me.menu_perms || DEFAULT_MENUS[me.group_type] || []).filter((m) => m !== 'DWG');   // 도면배포 = 최고관리자 전용
    $('#meName').textContent = me.name;
    $('#meGroup').textContent = `${me.company_name} · ${GROUPS[me.group_type]} · ${ROLES[me.role] || '일반사용자'}`;
    $('#roleBadge').textContent = me.role === 'user' ? `${GROUPS[me.group_type]} · 일반사용자` : ROLES[me.role];
    $$('.nav-item[data-menu]').forEach((b) => { b.hidden = !b.dataset.menu.split(',').some(can); });
    $$('[data-admin]').forEach((el) => { el.hidden = !['admin', 'super'].includes(me.role); });
    $$('[data-super]').forEach((el) => { el.hidden = me.role !== 'super'; });
  }

  async function boot(session) {
    if (!session || S.booted || S.booting || S.pwSetup) return;
    S.booting = true;
    const { data, error } = await db.rpc('my_profile');
    const me = data && data[0];
    S.booting = false;
    if (error || !me || !me.is_active) return showAuth('unreg');
    S.booted = true;
    $('#authScreen').hidden = true; $('#app').hidden = false;
    await loadGroups();
    applyProfile(me);
    paintIcons();
    await loadAll();
    subscribeRealtime();
    const first = $$('.nav-item[data-menu]').find((b) => !b.hidden);
    setView(first ? first.dataset.view : 'settings');
    routeHash();
  }

  /* ============================== 데이터 ============================== */
  async function loadAll() {
    const jobs = [
      db.from('documents').select('*').order('updated_at', { ascending: false }).limit(3000),
      db.from('user_directory').select('*').order('group_type').order('company_name').order('name'),
      db.from('replies').select('id,document_id,action_label,created_at').order('created_at', { ascending: false }).limit(5000),
      can('DWG') ? db.from('drawing_transmittals').select('*, drawing_items(*), drawing_recipients(*)').order('distributed_at', { ascending: false }).limit(2000)
        : Promise.resolve({ data: [] }),
      db.from('document_responses').select('*').order('company_name'),
      isSuper() ? db.from('dwg_contacts').select('*').order('company_name').order('name') : Promise.resolve({ data: [] }),
    ];
    const [docs, dir, reps, dwg, resp, cts] = await Promise.all(jobs);
    S.contacts = cts.data || [];
    if (docs.error) toast(friendlyError(docs.error), true);
    if (dwg.error) toast(friendlyError(dwg.error), true);
    S.docs = docs.data || [];
    S.dir = new Map((dir.data || []).map((u) => [u.id, u]));
    S.replies = reps.data || [];
    S.resp = {}; (resp.data || []).forEach((r) => { (S.resp[r.document_id] ||= []).push(r); });
    S.dwg = (dwg.data || []).map((t) => ({ ...t, drawing_items: (t.drawing_items || []).sort((a, b) => a.seq - b.seq) }));
    $('#syncTime').textContent = `동기화 ${fmt(new Date())}`;
    loadUsage();
    render();
    autoProcessDwg();
  }

  function subscribeRealtime() {
    const reload = debounce(async () => {
      await loadAll();
      if (S.current && $('#detailDialog').open) refreshDetail(false);
    }, 700);
    db.channel('pmis-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'documents' }, reload)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'replies' }, reload)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'drawing_transmittals' }, reload)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'drawing_recipients' }, reload)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'mail_archives' }, reload)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'document_responses' }, reload)
      .subscribe((status) => $('#rtDot').classList.toggle('on', status === 'SUBSCRIBED'));
  }

  /* ---------- 도면배포 헬퍼 ---------- */
  const myRcpt = (t) => (t.drawing_recipients || []).find((r) => r.company_name === S.me.company_name);
  const rcptStat = (t) => {
    const rs = t.drawing_recipients || [];
    return { total: rs.length, done: rs.filter((r) => r.received_at).length };
  };
  const dwgPending = (t) => (isPartner() ? !!myRcpt(t) && !myRcpt(t).received_at : rcptStat(t).done < rcptStat(t).total);

  /* ============================== 목록 ============================== */
  const isDwgView = () => S.view === 'DWG';

  function tabsFor(view) {
    const t = (key, label, test) => ({ key, label, test });
    if (view === 'DWG') {
      return [t('all', '전체', () => true), t('pending', isPartner() ? '수령 대기' : '수령 대기 있음', dwgPending), t('done', '수령 완료', (d) => !dwgPending(d)),
        ...(isPosco() ? [t('nolist', '도면목록 확인 필요', (d) => (d.list_status || 'DONE') !== 'DONE')] : [])];
    }
    if (view === 'RFI' || view === 'FCR') return [t('all', '전체', () => true), ...FLOW[view].map((s) => t(s, STATUS[s], (d) => d.status === s))];
    return [
      t('all', '전체', () => true),
      t('wait', '회신 대기', (d) => WAITING.includes(d.status)),
      t('answered', '회신·승인 완료', (d) => ['Answered', 'CM_Approved'].includes(d.status)),
      t('dist', '협력사 배포', (d) => d.status === 'Distributed'),
      t('closed', '종결', (d) => d.status === 'Closed'),
    ];
  }

  const baseDocs = () => S.docs.filter((d) => d.status !== 'Draft' && can(d.doc_type) && (S.view === 'all' || d.doc_type === S.view));
  const baseList = () => (isDwgView() ? S.dwg : baseDocs());

  function filtered() {
    const tab = tabsFor(S.view).find((t) => t.key === S.tab) || tabsFor(S.view)[0];
    const terms = S.q.trim().toLowerCase().split(/\s+/).filter(Boolean);
    let list = baseList().filter(tab.test).filter((d) => {
      if (S.disc && d.discipline !== S.disc && !(isDwgView() && (d.drawing_items || []).some((i) => i.discipline === S.disc))) return false;
      if (S.zone && !(d.zones || []).includes(S.zone)) return false;
      if (isDwgView()) {
        if (S.overdue && !dwgPending(d)) return false;
      } else {
        if (S.mine && !(d.assigned_users || []).includes(S.me.id) && d.created_by !== S.me.id) return false;
        if (S.overdue && !(WAITING.includes(d.status) && dday(d.due_date) !== null && dday(d.due_date) < 0)) return false;
      }
      if (terms.length) {
        const hay = (isDwgView()
          ? [d.dist_number, d.title, d.note, d.discipline, (d.zones || []).join(' '), (d.related_docs || []).join(' '),
            (d.drawing_items || []).map((i) => `${i.drawing_no} ${i.drawing_title || ''} ${i.discipline || ''} ${i.note || ''}`).join(' '),
            (d.drawing_recipients || []).map((r) => r.company_name).join(' ')]
          : [d.doc_number, d.doc_key, d.title, d.content, d.drawing_refs, d.discipline, (d.zones || []).join(' '), d.sharepoint_ref, STATUS[d.status]])
          .join(' ').toLowerCase();
        if (!terms.every((t) => hay.includes(t))) return false;
      }
      return true;
    });
    const by = isDwgView()
      ? { sent: (a, b) => new Date(b.distributed_at) - new Date(a.distributed_at),
        updated: (a, b) => new Date(b.updated_at || b.distributed_at) - new Date(a.updated_at || a.distributed_at), due: (a, b) => new Date(b.distributed_at) - new Date(a.distributed_at), number: (a, b) => b.dist_number.localeCompare(a.dist_number) }
      : {
        // 최근 발송순: 발송일 최신 → 같은 날이면 문서번호 큰 것(-02가 -01보다 위)
        sent: (a, b) => (b.sent_at || '0000').localeCompare(a.sent_at || '0000') || String(b.doc_number || '').localeCompare(String(a.doc_number || '')),
        updated: (a, b) => new Date(b.updated_at) - new Date(a.updated_at),
        due: (a, b) => (a.due_date || '9999').localeCompare(b.due_date || '9999'),
        days: (a, b) => (replyDays(b) ?? elapsedDays(b) ?? -1) - (replyDays(a) ?? elapsedDays(a) ?? -1),
        number: (a, b) => String(b.doc_number || '').localeCompare(String(a.doc_number || '')),
      };
    return list.sort(by[S.sort] || by.sent);
  }

  function render() {
    if (['users', 'settings', 'groups', 'help', 'contacts'].includes(S.view)) return;
    renderCounts(); renderKpi(); renderTabs(); renderFilters(); renderTable();
  }

  function renderCounts() {
    const nd = S.docs.filter((d) => d.status !== 'Draft' && can(d.doc_type));
    $('#cntAll').textContent = nd.length || '';
    $('#cntRFI').textContent = nd.filter((d) => d.doc_type === 'RFI').length || '';
    $('#cntFCR').textContent = nd.filter((d) => d.doc_type === 'FCR').length || '';
    $('#cntDWG').textContent = S.dwg.filter(dwgPending).length || '';
  }

  function setKpi(id, n, unit, foot) { $(`#${id}`).innerHTML = `${n}<small>${unit}</small>`; $(`#${id}Foot`).textContent = foot; }

  function renderKpi() {
    const labels = $$('.stats .stat-label');
    const weekAgo = Date.now() - 7 * 86400000;
    if (isDwgView()) {
      const list = S.dwg;
      const pend = list.filter(dwgPending);
      const sheets = list.reduce((n, t) => n + (t.drawing_items || []).length, 0);
      const waitingCo = list.reduce((n, t) => n + (t.drawing_recipients || []).filter((r) => !r.received_at && (!isPartner() || r.company_name === S.me.company_name)).length, 0);
      ['배포 건수', '수령 대기', '최근 7일 배포', '수령 완료율'].forEach((l, i) => { labels[i].textContent = l; });
      setKpi('kTotal', list.length, '건', `배포 도면 ${sheets}매`);
      setKpi('kOpen', pend.length, '건', isPartner() ? '우리 회사 미수령' : `미수령 협력사 ${waitingCo}곳(건)`);
      $('#kDue').classList.remove('warn');
      setKpi('kDue', list.filter((t) => new Date(t.distributed_at) > weekAgo).length, '건', '최근 일주일');
      const all = list.flatMap((t) => (t.drawing_recipients || []).filter((r) => !isPartner() || r.company_name === S.me.company_name));
      const rate = all.length ? Math.round((all.filter((r) => r.received_at).length / all.length) * 100) : 0;
      setKpi('kRecent', rate, '%', list[0] ? `최근 배포 ${list[0].dist_number} · ${fmt(list[0].distributed_at, false)}` : '-');
      return;
    }
    ['등록 문서', '회신 대기 · 진행중', '회신기한 경과', '평균 회신 소요'].forEach((l, i) => { labels[i].textContent = l; });
    $('#kDue').classList.add('warn');
    const list = baseDocs(); const ids = new Set(list.map((d) => d.id));
    const waiting = list.filter((d) => WAITING.includes(d.status));
    const over = waiting.filter((d) => dday(d.due_date) !== null && dday(d.due_date) < 0);
    const soon = waiting.filter((d) => { const n = dday(d.due_date); return n !== null && n >= 0 && n <= SOON_DAYS; });
    const recent = S.replies.filter((r) => ids.has(r.document_id) && new Date(r.created_at) > weekAgo);
    const open = list.filter((d) => d.status !== 'Closed');
    setKpi('kTotal', list.length, '건', `RFI ${list.filter((d) => d.doc_type === 'RFI').length} · FCR ${list.filter((d) => d.doc_type === 'FCR').length}`);
    setKpi('kOpen', open.length, '건', `관계사 회신 대기 ${waiting.length}건`);
    $('#kDue').innerHTML = `${over.length}<small>건</small>`;
    const oldest = over.length ? [...over].sort((a, b) => a.due_date.localeCompare(b.due_date))[0].doc_number : '';
    $('#kDueFoot').textContent = oldest ? `가장 오래된 지연: ${oldest}` : '지연 건 없음';
    const done = list.filter((d) => replyDays(d) !== null);
    const avg = done.length ? done.reduce((n, d) => n + replyDays(d), 0) / done.length : null;
    const longest = [...done].sort((a, b) => replyDays(b) - replyDays(a))[0];
    const late = done.filter((d) => d.due_date && d.replied_at > d.due_date).length;
    setKpi('kRecent', avg === null ? '-' : avg.toFixed(1), '일',
      done.length ? `회신 ${done.length}건 · 기한초과 ${late}건 · 최장 ${replyDays(longest)}일 (${longest.doc_number})` : '회신 완료 건 없음');
  }

  function renderTabs() {
    const list = baseList();
    $('#statusTabs').innerHTML = tabsFor(S.view).map((t) =>
      `<button class="category-tab ${t.key === S.tab ? 'active' : ''}" data-tab="${t.key}">${esc(t.label)}<span>${list.filter(t.test).length}</span></button>`).join('');
  }

  function renderFilters() {
    const list = baseList();
    const discOf = (x) => (isDwgView() ? [x.discipline, ...(x.drawing_items || []).map((i) => i.discipline)] : [x.discipline]).filter(Boolean);
    const discs = [...new Set([...CFG.DISCIPLINES, ...list.flatMap(discOf)])];
    const zones = [...new Set(list.flatMap((d) => d.zones || []))].sort();
    const fill = (sel, opts, cur, allLabel) => {
      sel.innerHTML = `<option value="">${allLabel}</option>${opts.map((o) => `<option ${o === cur ? 'selected' : ''}>${esc(o)}</option>`).join('')}`;
    };
    fill($('#fDisc'), discs, S.disc, '공종 전체');
    fill($('#fZone'), zones, S.zone, '구간 전체');
    $('#fMineWrap').hidden = isDwgView();
    $('#fOverdueText').textContent = isDwgView() ? '수령 대기만' : '기한 경과만';
    $('#fSort').querySelector('[value=sent]').textContent = isDwgView() ? '최근 배포순' : '최근 발송순';
    $('#fSort').querySelector('[value=due]').hidden = isDwgView();
    $('#fSort').querySelector('[value=days]').hidden = isDwgView();
    const quick = [...new Set([...zones.slice(0, 4), ...discs.filter((d) => list.some((x) => discOf(x).includes(d))).slice(0, 4)])];
    $('#quickKeys').innerHTML = `<span>빠른 검색</span>${quick.map((k) => `<button data-q="${esc(k)}">${esc(k)}</button>`).join('')}<button data-q="">지우기</button>`;
  }

  function pageSlice(list) {
    const size = CFG.PAGE_SIZE || 20;
    const pages = Math.max(1, Math.ceil(list.length / size));
    S.page = Math.min(S.page, pages);
    $('#pagination').innerHTML = pages > 1 ? `<span class="page-note">${S.page} / ${pages}</span>${
      Array.from({ length: pages }, (_, i) => `<button class="${i + 1 === S.page ? 'active' : ''}" data-page="${i + 1}">${i + 1}</button>`).join('')}` : '';
    return list.slice((S.page - 1) * size, S.page * size);
  }

  function emptyState() {
    const has = baseList().length;
    const hint = isDwgView()
      ? `제목 아무 곳에 [DWG] 를 넣고 협력사를 받는사람, ${esc(CFG.INBOUND_ADDRESS)} 를 참조로, "도면배포이력" 엑셀을 첨부해 발송하면 자동 등록됩니다.`
      : `제목에 [RFI-2026-001] 형식 번호를 넣고 ${esc(CFG.INBOUND_ADDRESS)} 를 참조로 발송하면 자동 등록됩니다.`;
    $('#tableWrap').innerHTML = `<div class="empty-state"><strong>${has ? '조건에 맞는 항목이 없습니다' : '아직 등록된 항목이 없습니다'}</strong>${has ? '필터나 검색어를 조정해 보세요.' : hint}</div>`;
    $('#pagination').innerHTML = '';
  }

  function renderTable() {
    const list = filtered();
    $('#resultCount').textContent = list.length;
    const matrix = isDwgView() && S.dwgMode === 'matrix';
    $('#resultTitle').firstChild.textContent = isDwgView() ? (matrix ? '도면별 배포 이력' : '배포 목록') : '문서 목록';
    $('#resultNote').innerHTML = isDwgView()
      ? `<span class="seg"><button data-mode="list" class="${matrix ? '' : 'on'}">배포 목록</button><button data-mode="matrix" class="${matrix ? 'on' : ''}">도면별 이력</button></span>
         <button class="btn sm" data-export title="분출대장 · 배포 상세 이력 · 도면별 이력">엑셀로 내려받기</button>`
      : '행을 눌러 상세 이력을 확인하세요.';
    if (matrix) { $('#pagination').innerHTML = ''; return renderDwgMatrix(list); }
    const slice = pageSlice(list);
    if (!slice.length) return emptyState();
    if (isDwgView()) return renderDwgTable(slice);

    const replyCount = {};
    S.replies.forEach((r) => { replyCount[r.document_id] = (replyCount[r.document_id] || 0) + 1; });
    $('#tableWrap').innerHTML = `<table class="records-table"><thead><tr><th>문서</th><th>상태 · 공종</th><th class="c">발송일</th><th class="c">회신기한</th><th class="c">최종 회신</th><th class="c">소요일</th><th>상세</th></tr></thead><tbody>
      ${slice.map((d) => {
        const rd = replyDays(d); const el = elapsedDays(d);
        const lateReply = d.replied_at && d.due_date && d.replied_at > d.due_date;
        const daysCell = d.replied_at
          ? `<span class="${lateReply ? 'over' : 'ok'}" title="${lateReply ? `기한초과 ${daysBetween(d.due_date, d.replied_at)}일` : '기한 내 회신'}">${rd ?? '-'}일</span>`
          : `<span class="muted" title="미회신 · 발송 후 경과일">${el !== null ? `${el}일 경과` : '-'}</span>`;
        const n = dday(d.due_date); const waiting = WAITING.includes(d.status);
        const cls = waiting && n !== null ? (n < 0 ? 'over' : n <= SOON_DAYS ? 'soon' : '') : '';
        const ddText = n === null ? '' : waiting ? (n < 0 ? `D+${-n} 경과` : n === 0 ? 'D-Day' : `D-${n}`) : '';
        return `<tr class="record-row" data-id="${d.id}">
          <td><div class="record-title"><span class="record-no">${esc(d.doc_number)}</span>${esc(d.title)}</div>
            <div class="record-summary">${esc((d.content || '').slice(0, 220))}</div>
            <div class="record-tags"><span class="tag ${d.doc_type === 'RFI' ? 'blue' : 'purple'}">${d.doc_type}</span>
              ${(d.zones || []).map((z) => `<span class="tag">${esc(z)}</span>`).join('')}
              ${d.drawing_refs ? `<span class="tag orange">${esc(d.drawing_refs)}</span>` : ''}
              <span class="tag gray">${d.source_channel === 'EMAIL' ? '메일 자동등록' : '웹 등록'}</span>
              ${replyCount[d.id] ? `<span class="tag teal">이력 ${replyCount[d.id]}</span>` : ''}</div></td>
          <td class="topic-cell">${statusBadge(d.status)}<small>${esc(d.discipline || '공종 미지정')}</small></td>
          <td class="date-cell" data-label="발송일">${esc(d.sent_at || '-')}</td>
          <td class="date-cell" data-label="회신기한"><span class="${cls}" title="${esc(ddText)}">${esc(d.due_date || '-')}</span></td>
          <td class="date-cell" data-label="최종 회신">${d.replied_at ? esc(d.replied_at) : '<span class="muted">미회신</span>'}${respBadge(d)}</td>
          <td class="date-cell" data-label="소요일">${daysCell}</td>
          <td class="page-cell"><span class="open-page">열기<span class="ico" data-icon="open"></span></span></td></tr>`;
      }).join('')}</tbody></table>`;
    paintIcons($('#tableWrap'));
  }

  function renderDwgTable(slice) {
    $('#tableWrap').innerHTML = `<table class="records-table"><thead><tr><th>배포</th><th>수령 현황</th><th>배포일</th><th>상세</th></tr></thead><tbody>
      ${slice.map((t) => {
        const st = rcptStat(t); const mine = myRcpt(t);
        const badge = isPartner()
          ? (mine?.received_at ? '<span class="status st-Closed">수령완료</span>' : '<span class="status st-Issued">수령 대기</span>')
          : `<span class="status rcpt-hover ${st.total && st.done === st.total ? 'st-Closed' : 'st-Issued'}" data-rcpt="${t.id}">수령 ${st.done}/${st.total}</span>`;
        const cos = (t.drawing_recipients || []).map((r) => `${r.company_name}${r.received_at ? ' ✓' : ''}`).join(', ');
        const items = t.drawing_items || [];
        const discs = [...new Set(items.map((i) => i.discipline).filter(Boolean))];
        return `<tr class="record-row" data-dwg="${t.id}">
          <td><div class="record-title"><span class="record-no">${esc(t.dist_number)}</span>${esc(t.title)}</div>
            <div class="record-summary">${items.length ? esc(items.slice(0, 6).map((i) => i.drawing_no).join(' · ')) + (items.length > 6 ? ` 외 ${items.length - 6}매` : '') : ''}</div>
            <div class="record-tags">${items.length ? `<span class="tag green">도면 ${items.length}매</span>` : `<span class="tag ${t.list_status === 'PENDING' ? 'orange' : 'red'}">${esc(LIST_LABEL[t.list_status] || '도면목록 없음')}</span>`}
              ${discs.map((z) => `<span class="tag">${esc(z)}</span>`).join('')}
              ${(t.related_docs || []).map((n) => `<span class="tag ${n.startsWith('RFI') ? 'blue' : 'purple'}">${esc(n)}</span>`).join('')}</div></td>
          <td class="topic-cell">${badge}<small>${esc(cos || '배포 협력사 없음')}</small></td>
          <td class="round-cell"><strong>${fmt(t.distributed_at, false)}</strong><small>${t.source_channel === 'EMAIL' ? '메일 자동등록' : '웹 등록'}</small></td>
          <td class="page-cell"><span class="open-page">열기<span class="ico" data-icon="open"></span></span></td></tr>`;
      }).join('')}</tbody></table>`;
    paintIcons($('#tableWrap'));
  }

  /* ============================== 화면 전환 ============================== */
  function setView(view) {
    S.view = view; S.tab = 'all'; S.page = 1; S.disc = ''; S.zone = '';
    $$('.nav-item').forEach((b) => b.classList.toggle('active', b.dataset.view === view));
    $('#viewLabel').textContent = VIEW_LABEL[view];
    $('#listView').hidden = ['users', 'settings', 'groups', 'help', 'contacts'].includes(view);
    $('#contactsView').hidden = view !== 'contacts';
    $('#helpView').hidden = view !== 'help';
    $('#groupsView').hidden = view !== 'groups';
    $('#usersView').hidden = view !== 'users';
    $('#settingsView').hidden = view !== 'settings';
    const titles = {
      all: ['RFI / FCR TRACKER', '서리풀 북측 RFI · FCR 현황', '사내 결재 후 공식 발송된 메일과 관계사 회신이 자동으로 적재됩니다.'],
      RFI: ['RFI TRACKER', 'RFI 기술질의서', '포스코 발송 → 설계사 회신 → 종결 · 회신기한 미기재 시 발송일+7일'],
      FCR: ['FCR TRACKER', 'FCR 설계변경요청서', '포스코 발송 → 감리 승인 → 협력사 배포'],
      DWG: ['DRAWING TRANSMITTAL', '도면배포현황', '제목에 [DWG] 가 들어간 배포 메일이 발송일 순으로 쌓입니다. 첨부한 "도면배포이력" 엑셀로 도면목록이 자동 정리되고, 협력사는 PMIS 가입 없이 메일 속 [수령확인] 버튼이나 회신으로 회사 단위 수령 처리됩니다. 최고관리자 전용 메뉴입니다.'],
    };
    if (titles[view]) {
      $('.page-heading .eyebrow').textContent = titles[view][0];
      $('#pageTitle').textContent = titles[view][1]; $('#pageDesc').textContent = titles[view][2];
    }
    $('#newDocLabel').textContent = view === 'DWG' ? '배포 등록' : '신규 등록';
    $('#newDocBtn').hidden = !isPosco();
    if (view === 'users') loadUsers();
    if (view === 'groups') loadGroupsView();
    if (view === 'settings') renderSettings();
    if (view === 'help') renderHelp();
    if (view === 'contacts') loadContacts();
    render();
  }

  $$('.nav-item').forEach((b) => b.addEventListener('click', () => setView(b.dataset.view)));
  $('#usageMini').addEventListener('click', () => loadUsage(true));
  // 좌상단 로고 → 전체 현황 (권한 없으면 첫 메뉴)
  $('.sidebar .brand').addEventListener('click', (e) => {
    e.preventDefault();
    const allBtn = $('.nav-item[data-view=all]');
    const first = allBtn && !allBtn.hidden ? allBtn : $$('.nav-item[data-menu]').find((b) => !b.hidden);
    if (first) { setView(first.dataset.view); window.scrollTo({ top: 0, behavior: 'smooth' }); }
    if ($('#detailDialog').open) $('#detailDialog').close();
  });
  $('#statusTabs').addEventListener('click', (e) => { const b = e.target.closest('[data-tab]'); if (b) { S.tab = b.dataset.tab; S.page = 1; render(); } });
  $('#fDisc').addEventListener('change', (e) => { S.disc = e.target.value; S.page = 1; render(); });
  $('#fZone').addEventListener('change', (e) => { S.zone = e.target.value; S.page = 1; render(); });
  $('#fSort').addEventListener('change', (e) => { S.sort = e.target.value; render(); });
  $('#fMine').addEventListener('change', (e) => { S.mine = e.target.checked; S.page = 1; render(); });
  $('#fOverdue').addEventListener('change', (e) => { S.overdue = e.target.checked; S.page = 1; render(); });
  $('#resetFilters').addEventListener('click', () => {
    Object.assign(S, { disc: '', zone: '', sort: 'sent', mine: false, overdue: false, q: '', tab: 'all', page: 1 });
    $('#searchInput').value = ''; $('#fSort').value = 'sent'; $('#fMine').checked = false; $('#fOverdue').checked = false; render();
  });
  $('#searchInput').addEventListener('input', debounce((e) => { S.q = e.target.value; S.page = 1; render(); }, 180));
  $('#quickKeys').addEventListener('click', (e) => { const b = e.target.closest('[data-q]'); if (b) { $('#searchInput').value = b.dataset.q; S.q = b.dataset.q; S.page = 1; render(); } });
  $('#pagination').addEventListener('click', (e) => { const b = e.target.closest('[data-page]'); if (b) { S.page = +b.dataset.page; renderTable(); window.scrollTo({ top: 0, behavior: 'smooth' }); } });
  $('#resultNote').addEventListener('click', (e) => {
    const m = e.target.closest('[data-mode]');
    if (m) { S.dwgMode = m.dataset.mode; return renderTable(); }
    if (e.target.closest('[data-export]')) exportDwgExcel(filtered()).catch((err) => toast(`엑셀 만들기 실패: ${err.message || err}`, true));
  });
  $('#tableWrap').addEventListener('click', (e) => {
    const o = e.target.closest('[data-open-dwg]'); if (o) return openDwg(o.dataset.openDwg);
    const r = e.target.closest('.record-row'); if (!r) return;
    if (r.dataset.dwg) openDwg(r.dataset.dwg); else openDetail(r.dataset.id);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) { e.preventDefault(); $('#searchInput').focus(); }
  });

  /* ============================== 상세 공통 ============================== */
  function routeHash() {
    const d = location.hash.match(/doc=([0-9a-f-]{36})/i);
    const w = location.hash.match(/dwg=([0-9a-f-]{36})/i);
    if (d) openDetail(d[1]); else if (w) openDwg(w[1]);
  }
  window.addEventListener('hashchange', routeHash);

  function switchTab(tab) {
    $$('#dTabs button').forEach((b) => b.classList.toggle('active', b.dataset.tab === tab));
    ['info', 'reply', 'files', 'log'].forEach((t) => { $(`#tab-${t}`).hidden = t !== tab; });
  }
  $('#dThread').addEventListener('click', (e) => { if (e.target.closest('[data-goto-files]')) switchTab('files'); });
  // 도면목록: 다시 읽기 · 파일 선택 → 미리보기 → 저장
  async function previewDrawingList(file = null) {
    const t = S.current?.t; const box = $('#listPreview'); if (!t || !box) return;
    box.innerHTML = '<div class="loading"><span class="spinner"></span>엑셀을 읽는 중</div>';
    try {
      const res = await readDistExcel(t, file);
      if (res.status !== 'DONE') { box.innerHTML = `<div class="notice warn">${esc(res.note)}</div>`; return; }
      S.listPreview = { id: t.id, res };
      box.innerHTML = `<div class="preview-box"><p><b>${esc(res.source)}</b>에서 도면 <b>${res.items.length}매</b>를 읽었습니다${res.sheets.length > 1 ? ` (시트: ${esc(res.sheets.join(', '))})` : ''}. 확인 후 저장하세요.</p>
        <div class="preview-scroll"><table class="dwg-table"><thead><tr><th>도면번호</th><th>도면명</th><th>공종</th><th>비고</th></tr></thead><tbody>
        ${res.items.slice(0, 300).map((i) => `<tr><td>${esc(i.drawing_no)}</td><td>${esc(i.drawing_title || '-')}</td><td>${esc(i.discipline || '-')}</td><td>${esc(i.note || '')}</td></tr>`).join('')}</tbody></table></div>
        <div class="people"><button class="btn primary sm" data-list="save">이대로 저장${t.drawing_items.length ? ' (기존 목록 교체)' : ''}</button><button class="btn sm" data-list="cancel">취소</button></div></div>`;
    } catch (e) { box.innerHTML = `<div class="notice warn">엑셀을 읽지 못했습니다: ${esc(friendlyError(e))}</div>`; }
  }
  $('#dThread').addEventListener('click', async (e) => {
    if (e.target.closest('[data-act=edit]') && S.current?.kind === 'dwg') return openDwgForm(S.current.t);
    const b = e.target.closest('button[data-list]'); if (!b) return;
    if (b.dataset.list === 'reread') return previewDrawingList();
    if (b.dataset.list === 'cancel') { S.listPreview = null; $('#listPreview').innerHTML = ''; return; }
    if (b.dataset.list === 'save' && S.listPreview?.id === S.current?.id) {
      b.disabled = true;
      try {
        await saveDrawingList(S.current.t, S.listPreview.res);
        toast(`도면 ${S.listPreview.res.items.length}매를 저장했습니다.`); S.listPreview = null;
        await loadAll(); refreshDwg();
      } catch (err) { toast(friendlyError(err), true); b.disabled = false; }
    }
  });
  $('#dThread').addEventListener('change', (e) => {
    const f = e.target.closest('input[data-list=file]'); if (f && f.files[0]) { previewDrawingList(f.files[0]); f.value = ''; }
  });
  $('#dTabs').addEventListener('click', (e) => { const b = e.target.closest('[data-tab]'); if (b) switchTab(b.dataset.tab); });
  $('#dClose').addEventListener('click', () => $('#detailDialog').close());
  $('#detailDialog').addEventListener('close', () => { S.current = null; history.replaceState(null, '', location.pathname); });
  $('#dCopy').addEventListener('click', () => {
    navigator.clipboard?.writeText(`${CFG.APP_URL}/#${S.current.kind === 'dwg' ? 'dwg' : 'doc'}=${S.current.id}`);
    toast('바로가기 링크를 복사했습니다.');
  });

  function openShell(kind, id) {
    S.current = { kind, id };
    history.replaceState(null, '', `#${kind}=${id}`);
    const dlg = $('#detailDialog'); if (!dlg.open) dlg.showModal();
    $('#dThread').innerHTML = '<div class="loading"><span class="spinner"></span>불러오는 중</div>';
    $('#tbInfo').textContent = kind === 'dwg' ? '배포 정보' : '문서 정보';
    $('#tbReply').textContent = '수령 현황';
    $('#tbReply').hidden = kind !== 'dwg';   // 문서 회신은 메일로만
    $('#dToolbarTitle').textContent = kind === 'dwg' ? '배포 도면 목록' : '진행 이력';
    S.viewModeTouched = false; pdfShownKey = null; $('#dPdf').innerHTML = ''; $('#dViewSeg').hidden = true;
    $('#dPdf').hidden = true; $('#dThread').hidden = false; $('#dToolbarTitle').hidden = false;
    switchTab('info');
  }

  const refreshDetail = (rebuild) => (S.current?.kind === 'dwg' ? refreshDwg(rebuild) : refreshDoc(rebuild));

  /* ---------- 저장공간 사용량 (최고관리자) ---------- */
  const LIMIT = { storage: (CFG.STORAGE_LIMIT_MB || 1024) * 1048576, db: (CFG.DB_LIMIT_MB || 500) * 1048576 };
  const fmtBig = (b) => (b >= 1073741824 ? `${(b / 1073741824).toFixed(2)}GB` : b >= 1048576 ? `${(b / 1048576).toFixed(1)}MB` : `${Math.round((b || 0) / 1024)}KB`);
  const level = (pct) => (pct >= 95 ? 'red' : pct >= 80 ? 'orange' : 'blue');
  async function loadUsage(open = false) {
    if (S.me?.role !== 'super') return;
    const { data, error } = await db.rpc('storage_usage');
    if (error) { if (open) toast(friendlyError(error), true); return; }
    S.usage = data;
    const pct = Math.min(100, (data.storage_bytes / LIMIT.storage) * 100);
    const mini = $('#usageMini'); mini.hidden = false;
    mini.innerHTML = `<span>저장공간 ${fmtBig(data.storage_bytes)} / ${fmtBig(LIMIT.storage)}</span>
      <i class="bar"><b class="${level(pct)}" style="width:${pct.toFixed(1)}%"></b></i>`;
    if (open) renderUsage();
  }
  function usageBar(label, used, limit, foot) {
    const pct = Math.min(100, (used / limit) * 100);
    return `<div class="usage-row"><div class="usage-head"><b>${label}</b><span>${fmtBig(used)} / ${fmtBig(limit)} · <b class="${level(pct)}-t">${pct.toFixed(1)}%</b></span></div>
      <i class="bar big"><b class="${level(pct)}" style="width:${pct.toFixed(1)}%"></b></i><div class="hint">${foot}</div></div>`;
  }
  function renderUsage() {
    const u = S.usage; const left = LIMIT.storage - u.storage_bytes;
    const months = u.month_bytes > 0 ? left / u.month_bytes : null;
    $('#usageBody').innerHTML = `
      ${usageBar('파일 저장소 (메일 원본·첨부)', u.storage_bytes, LIMIT.storage, `파일 ${u.storage_files}개 · 남은 공간 ${fmtBig(Math.max(0, left))}`)}
      ${usageBar('데이터베이스 (문서·회신·사용자 정보)', u.db_bytes, LIMIT.db, '글자 정보라 거의 늘지 않습니다.')}
      <div class="info-section"><p class="info-label">내역</p><dl class="kv">
        <dt>메일 원본</dt><dd>${u.email_count}통 · ${fmtBig(u.email_bytes)}</dd>
        <dt>직접 올린 파일</dt><dd>${u.file_count}개 · ${fmtBig(u.file_bytes)}</dd>
        <dt>이번 달 증가</dt><dd>${fmtBig(u.month_bytes)}${months !== null ? ` · 이 속도면 약 <b>${months < 1 ? '1개월 이내' : `${Math.floor(months)}개월`}</b> 뒤 가득 참` : ''}</dd></dl></div>
      <div class="info-section"><p class="info-label">용량 큰 문서 상위 5건</p>
        ${(u.top_docs || []).map((t) => `<div class="log-row"><b>${esc(t.number || '-')}</b><span>${esc(t.title || '')}</span><small>${t.files}개 · ${fmtBig(t.bytes)}</small></div>`).join('') || '<p class="hint">아직 없습니다.</p>'}</div>
      <div class="notice">무료 요금제 한도: 파일 1GB, DB 500MB, <b>다운로드 전송량 월 5GB</b>. 전송량은 여기서 볼 수 없으니 Supabase 대시보드의 Usage 화면에서 확인하세요. 80%를 넘으면 주황, 95%를 넘으면 빨강으로 표시됩니다.</div>`;
    $('#usageDialog').showModal();
  }

  /* ---------- 첨부·원본 탭 ---------- */
  let PostalMimeLib = null;
  const POSTAL_URL = CFG.POSTAL_MIME_URL || 'https://cdn.jsdelivr.net/npm/postal-mime@2.4.4/+esm';
  const loadPostal = async () => (PostalMimeLib ||= (await import(POSTAL_URL)).default);
  async function openMail(path, box) {
    box.innerHTML = '<div class="loading"><span class="spinner"></span>메일을 여는 중</div>';
    try {
      const { data, error } = await db.storage.from('pmis').download(path);
      if (error) throw error;
      await loadPostal();
      const mail = await PostalMimeLib.parse(await data.arrayBuffer());
      const atts = mail.attachments || [];
      const body = (mail.text && mail.text.trim()) ? mail.text
        : (mail.html || '').replace(/<style[\s\S]*?<\/style>/gi, '').replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|div|tr)>/gi, '\n').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/\n{3,}/g, '\n\n');
      box.innerHTML = `<div class="mail-view">
        <div class="mail-meta"><b>${esc(mail.subject || '')}</b><br>보낸 사람: ${esc(mail.from?.name || '')} &lt;${esc(mail.from?.address || '')}&gt;
          <br>받는 사람: ${esc((mail.to || []).map((a) => a.name || a.address).join(', '))}${mail.cc?.length ? `<br>참조: ${esc(mail.cc.map((a) => a.name || a.address).join(', '))}` : ''}
          <br>날짜: ${esc(mail.date ? fmt(mail.date) : '')}</div>
        <p class="info-label">첨부파일 (${atts.length})</p>
        <div class="att-list">${atts.map((a, i) => `<span class="att-wrap"><button class="att" data-att="${i}">${esc(a.filename || `첨부${i + 1}`)} <small>${fmtSize(a.content?.byteLength)}</small></button>${S.current?.kind === 'doc' && isPosco() && (isPdfName(a.filename) || a.mimeType === 'application/pdf') ? `<button class="btn sm primary-line" data-att-main="${i}">메인으로 띄우기</button>` : ''}</span>`).join('') || '<span class="hint">첨부 없음</span>'}</div>
        <p class="info-label" style="margin-top:14px">본문</p><div class="mail-body">${esc(body.slice(0, 20000))}</div></div>`;
      $$('[data-att]', box).forEach((b) => b.addEventListener('click', () => {
        const a = atts[+b.dataset.att];
        saveBlob(new Blob([a.content], { type: a.mimeType || 'application/octet-stream' }), a.filename || 'attachment');
      }));
      $$('[data-att-main]', box).forEach((b) => b.addEventListener('click', () => {
        const a = atts[+b.dataset.attMain]; b.disabled = true; chooseMainFromMail(a.filename || '첨부.pdf', a.content);
      }));
    } catch (e) { box.innerHTML = `<div class="notice warn">메일을 열 수 없습니다: ${esc(e.message || e)}</div>`; }
  }

  function saveBlob(blob, name) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 1000);
  }

  async function renderFilesTab(col, id) {
    const el = $('#tab-files');
    const { data, error } = await db.from('mail_archives').select('*').eq(col, id).order('received_at');
    if (error) { el.innerHTML = `<div class="notice warn">${esc(friendlyError(error))}</div>`; return; }
    const rows = data || [];
    $('#tbFiles').textContent = `첨부·원본 (${rows.length})`;
    el.innerHTML = `${isPosco() ? `<div class="upload-box"><label class="btn sm">파일 직접 올리기<input type="file" id="fileUp" multiple hidden></label>
        <span class="hint">과거 자료나 메일로 오지 않은 파일 (관리자)</span></div>` : ''}
      ${rows.length ? rows.map((r, i) => `<div class="file-item" data-path="${esc(r.storage_path)}" data-kind="${r.kind}" data-name="${esc(r.file_name || '')}">
          <div class="file-head"><span class="tag ${r.kind === 'EMAIL' ? 'blue' : 'green'}">v${i + 1} ${r.kind === 'EMAIL' ? '메일' : '파일'}</span>
            <b>${esc(r.kind === 'EMAIL' ? (r.subject || '(제목 없음)') : r.file_name)}</b>${col === 'document_id' && S.current?.doc?.main_file_id === r.id ? '<span class="tag purple main-tag">메인 PDF</span>' : ''}</div>
          <div class="file-sub">${esc(r.from_name || '')} ${r.from_email ? `&lt;${esc(r.from_email)}&gt;` : ''} · ${fmt(r.received_at)} · ${fmtSize(r.size_bytes)}</div>
          <div class="people">${r.kind === 'EMAIL' ? '<button class="btn sm" data-fa="open">메일·첨부 열기</button>' : ''}
            <button class="btn sm" data-fa="down">${r.kind === 'EMAIL' ? '원본(.eml) 받기' : '내려받기'}</button>
            ${col === 'document_id' && isPosco() && r.kind === 'FILE' && isPdfName(r.file_name) && (S.current?.doc?.main_file_id !== r.id || S.current?.doc?.main_file_auto !== false)
              ? `<button class="btn sm primary-line" data-fa="main" data-id="${r.id}">${S.current?.doc?.main_file_id === r.id ? '최종으로 확정' : '메인으로 띄우기'}</button>` : ''}
            ${isPosco() ? `<button class="btn danger sm" data-fa="del" data-id="${r.id}">삭제</button>` : ''}</div>
          <div class="file-open"></div></div>`).join('')
        : '<p class="hint">보관된 메일·파일이 없습니다. 이 문서 메일에 inbound@srp-pmis.kr 을 참조로 넣으면 자동 보관됩니다.</p>'}`;
    $('#fileUp')?.addEventListener('change', (e) => uploadFiles(col, id, [...e.target.files]));
  }

  $('#tab-files').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-fa]'); if (!b) return;
    const item = b.closest('.file-item'); const path = item.dataset.path;
    if (b.dataset.fa === 'open') {
      const box = $('.file-open', item);
      if (box.innerHTML) { box.innerHTML = ''; return; }
      return openMail(path, box);
    }
    if (b.dataset.fa === 'down') {
      const { data, error } = await db.storage.from('pmis').download(path);
      if (error) return toast(friendlyError(error), true);
      return saveBlob(data, item.dataset.kind === 'EMAIL' ? `${(item.querySelector('b').textContent || 'mail').slice(0, 80)}.eml` : item.dataset.name);
    }
    if (b.dataset.fa === 'main') return chooseMainFile(b.dataset.id);
    if (b.dataset.fa === 'del') {
      if (!confirm('이 파일을 삭제할까요? 되돌릴 수 없습니다.')) return;
      await db.storage.from('pmis').remove([path]);
      const { error } = await db.from('mail_archives').delete().eq('id', b.dataset.id);
      if (error) return toast(friendlyError(error), true);
      toast('삭제했습니다.'); refreshDetail(false);
    }
  });

  /* ---------- 이미지: 큰 사진은 올리기 전에 줄여서 저장공간(1GB) 절약 ---------- */
  const IMG_RE = /\.(jpe?g|png|gif|webp|bmp)$/i;
  const isImageFile = (f) => /^image\//.test(f.type || '') || IMG_RE.test(f.name || '');
  async function shrinkImage(f) {
    if (!/^image\/(jpeg|png|webp|bmp)$/.test(f.type) || f.size < 600 * 1024 || !window.createImageBitmap) return f;
    try {
      const bmp = await createImageBitmap(f);
      const sc = Math.min(1, 2400 / Math.max(bmp.width, bmp.height));
      const c = document.createElement('canvas'); c.width = Math.round(bmp.width * sc); c.height = Math.round(bmp.height * sc);
      const ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height); ctx.drawImage(bmp, 0, 0, c.width, c.height);
      const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.85));
      if (!blob || blob.size >= f.size) return f;
      return new File([blob], `${f.name.replace(/\.[^.]+$/, '')}.jpg`, { type: 'image/jpeg' });
    } catch { return f; }
  }
  // 붙여넣기 이미지 이름: image.png → 붙여넣기_20261128_184012.png
  const pastedName = (f, i = 0) => {
    if (f.name && !/^image\.(png|jpe?g|gif|webp)$/i.test(f.name)) return f;
    const d = new Date(); const p = (n) => String(n).padStart(2, '0');
    const ext = (f.type.split('/')[1] || 'png').replace('jpeg', 'jpg');
    return new File([f], `붙여넣기_${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}${i ? `_${i}` : ''}.${ext}`, { type: f.type });
  };
  const imagesFrom = (list) => [...(list || [])].filter(isImageFile).map(pastedName);

  async function uploadFiles(col, id, files) {
    await uploadCore(col, id, files);
    refreshDetail(false); loadUsage();
  }
  async function uploadCore(col, id, files) {
    const folder = col === 'transmittal_id' ? 'dwg' : 'doc';
    for (const raw of files) {
      const f = isImageFile(raw) ? await shrinkImage(raw) : raw;
      const ext = (f.name.match(/\.[A-Za-z0-9]{1,8}$/) || [''])[0];
      const path = `${folder}/${id}/${Date.now()}_${Math.random().toString(36).slice(2, 10)}${ext}`;
      toast(`${f.name} 올리는 중…`);
      const up = await db.storage.from('pmis').upload(path, f, { contentType: f.type || 'application/octet-stream' });
      if (up.error) { toast(`${f.name}: ${friendlyError(up.error)}`, true); continue; }
      const { error } = await db.from('mail_archives').insert({
        [col]: id, kind: 'FILE', storage_path: path, file_name: f.name, size_bytes: f.size,
        uploaded_by: S.me.id, from_name: S.me.name, from_email: S.me.email,
      });
      if (error) toast(friendlyError(error), true);
    }
    toast('업로드했습니다.');
    if (col === 'document_id') pdfShownKey = null;   // 새 PDF가 생겼을 수 있으니 메인 PDF 다시 확인
  }

  async function renderLogTab(col, id) {
    const { data } = await db.from('notification_logs').select('*').eq(col, id).order('sent_at', { ascending: false }).limit(200);
    $('#tab-log').innerHTML = (data || []).length ? data.map((l) => `<div class="log-row"><span class="tag ${l.channel === 'EMAIL' ? 'blue' : 'orange'}">${l.channel}</span>
      <span>${esc(l.recipient)}</span><span class="tag ${l.status === 'SENT' ? 'green' : 'red'}" title="${esc(l.error || '')}">${esc(l.status)}</span><small>${fmt(l.sent_at)}</small></div>
      ${l.error ? `<div class="hint">${esc(l.error)}</div>` : ''}`).join('') : '<p class="hint">발송 이력이 없습니다.</p>';
  }

  /* ============================== 메인 PDF 뷰어 (RFI/FCR) ============================== */
  // 브라우저·휴대폰 어디서나 같은 모양으로 보이도록 pdf.js 로 직접 그림. 실패하면 브라우저 기본 뷰어.
  const PDFJS_VER = '4.10.38';
  const PDFJS_URL = CFG.PDFJS_URL || `https://cdn.jsdelivr.net/npm/pdfjs-dist@${PDFJS_VER}/build/pdf.min.mjs`;
  const PDFJS_WORKER = CFG.PDFJS_WORKER_URL || `https://cdn.jsdelivr.net/npm/pdfjs-dist@${PDFJS_VER}/build/pdf.worker.min.mjs`;
  let pdfjsLib = null;
  async function loadPdfjs() {
    if (pdfjsLib) return pdfjsLib;
    const lib = await import(PDFJS_URL);
    const src = await (await fetch(PDFJS_WORKER)).text();      // 다른 도메인 worker 제한 회피
    lib.GlobalWorkerOptions.workerPort = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })), { type: 'module' });
    pdfjsLib = lib; return lib;
  }
  const isPdfName = (n = '') => /\.pdf$/i.test(n);
  const isFinalStatus = (doc) => FLOW[doc.doc_type].at(-1) === doc.status;

  // 메인 PDF 찾기: ① 관리자가 지정한 파일 ② 없으면 가장 먼저 온 PDF (직접 올린 파일 또는 메일 첨부)
  async function resolveMainPdf(doc) {
    const { data: arcs, error } = await db.from('mail_archives').select('*').eq('document_id', doc.id).order('received_at');
    if (error) throw error;
    const rows = arcs || [];
    const dl = async (path) => { const r = await db.storage.from('pmis').download(path); if (r.error) throw r.error; return r.data.arrayBuffer(); };
    if (doc.main_file_id) {
      const m = rows.find((r) => r.id === doc.main_file_id);
      if (m) return { name: m.file_name, buf: await dl(m.storage_path), archiveId: m.id, auto: doc.main_file_auto !== false };
    }
    let mailsTried = 0;
    for (const r of rows) {
      if (r.kind === 'FILE' && isPdfName(r.file_name)) return { name: r.file_name, buf: await dl(r.storage_path), archiveId: r.id, auto: true, needLink: true };
      if (r.kind === 'EMAIL' && mailsTried < 3) {
        mailsTried += 1;
        const mail = await (await loadPostal()).parse(await dl(r.storage_path));
        const a = (mail.attachments || []).find((x) => isPdfName(x.filename) || x.mimeType === 'application/pdf');
        if (a) return { name: a.filename || '첨부.pdf', buf: a.content, auto: true, fromMail: r, needCopy: true };
      }
    }
    return null;
  }

  // 메일 속 PDF는 따로 한 부 저장해 두고(다음부터 메일 전체를 받지 않도록) 메인으로 연결
  async function saveMainCopy(docId, name, buf, { auto, claim }) {
    const path = `doc/${docId}/${Date.now()}_main_${Math.random().toString(36).slice(2, 8)}.pdf`;
    const up = await db.storage.from('pmis').upload(path, new Blob([buf], { type: 'application/pdf' }), { contentType: 'application/pdf' });
    if (up.error) throw up.error;
    const { data: row, error } = await db.from('mail_archives').insert({
      document_id: docId, kind: 'FILE', storage_path: path, file_name: name, size_bytes: buf.byteLength,
      uploaded_by: S.me.id, from_name: '메인 PDF (메일 첨부에서 저장)', from_email: S.me.email,
    }).select().single();
    if (error) { await db.storage.from('pmis').remove([path]); throw error; }
    const ok = await linkMain(docId, row.id, { auto, claim });
    if (!ok) { await db.from('mail_archives').delete().eq('id', row.id); await db.storage.from('pmis').remove([path]); }
    return ok;
  }
  async function linkMain(docId, fileId, { auto, claim = false }) {
    let q = db.from('documents').update({ main_file_id: fileId, main_file_auto: auto }).eq('id', docId);
    if (claim) q = q.is('main_file_id', null);
    const { data, error } = await q.select('id');
    if (error) throw error;
    return (data || []).length > 0;
  }

  let pdfShownKey = null; let pdfBlobUrl = null; let pdfDoc = null;
  function setViewMode(mode) {
    S.viewMode = mode;
    $('#dPdf').hidden = mode !== 'pdf'; $('#dThread').hidden = mode === 'pdf';
    $$('#dViewSeg [data-vmode]').forEach((b) => b.classList.toggle('on', b.dataset.vmode === mode));
    $('#dToolbarTitle').hidden = !$('#dViewSeg').hidden;
  }
  $('#dViewSeg').addEventListener('click', (e) => { const b = e.target.closest('[data-vmode]'); if (b) { S.viewModeTouched = true; setViewMode(b.dataset.vmode); } });

  async function renderMainPdf(doc, force = false) {
    const key = `${doc.id}|${doc.main_file_id || ''}`;
    if (!force && key === pdfShownKey) { $('#pdfFinalHint')?.toggleAttribute('hidden', !(isPosco() && isFinalStatus(doc) && doc.main_file_auto !== false)); return; }
    pdfShownKey = key;
    const pane = $('#dPdf');
    pane.innerHTML = '<div class="loading"><span class="spinner"></span>PDF를 불러오는 중</div>';
    let res;
    try { res = await resolveMainPdf(doc); } catch (e) { res = null; console.warn(e); }
    if (S.current?.id !== doc.id) return;
    if (!res) {
      $('#dViewSeg').hidden = true; setViewMode('thread'); pane.innerHTML = '';
      return;
    }
    $('#dViewSeg').hidden = false;
    if (!S.viewModeTouched) setViewMode('pdf'); else setViewMode(S.viewMode);
    // 관리자: 자동으로 찾은 PDF를 메인으로 연결 (메일 속 PDF는 한 부 저장)
    if (isPosco() && !doc.main_file_id) {
      try {
        const ok = res.needCopy ? await saveMainCopy(doc.id, res.name, res.buf, { auto: true, claim: true })
          : res.needLink ? await linkMain(doc.id, res.archiveId, { auto: true, claim: true }) : false;
        if (ok) { pdfShownKey = null; loadAll(); }
      } catch (e) { console.warn('메인 PDF 자동 연결 실패', e); }
    }
    if (pdfBlobUrl) URL.revokeObjectURL(pdfBlobUrl);
    const bytes = res.buf.slice(0);
    pdfBlobUrl = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
    pane.innerHTML = `<div class="pdf-bar"><b class="pdf-name" title="${esc(res.name)}">${esc(res.name)}</b><span class="pdf-pages"></span>
        <span class="pdf-tools"><button class="btn sm" data-pdf="out" title="축소">－</button><button class="btn sm" data-pdf="fit">폭 맞춤</button><button class="btn sm" data-pdf="in" title="확대">＋</button>
        <button class="btn sm" data-pdf="new">새 창</button><button class="btn sm" data-pdf="down">내려받기</button>${isPosco() ? '<button class="btn sm" data-pdf="pick">메인 PDF 변경</button>' : ''}</span></div>
      <div class="notice warn pdf-final" id="pdfFinalHint" ${isPosco() && isFinalStatus(doc) && doc.main_file_auto !== false ? '' : 'hidden'}>종결된 문서입니다. 회신이 반영된 최종 PDF를 메인으로 지정하세요.
        <button class="btn sm" data-pdf="pick">최종 PDF 선택</button></div>
      <div class="pdf-picker" id="pdfPicker" hidden></div>
      <div class="pdf-pages-wrap"></div>`;
    pane.dataset.name = res.name;
    S.pdfZoom = 1;
    await drawPdf(res.buf);
  }

  async function drawPdf(buf) {
    const wrap = $('#dPdf .pdf-pages-wrap'); if (!wrap) return;
    try {
      const lib = await loadPdfjs();
      if (pdfDoc) { pdfDoc.destroy(); pdfDoc = null; }
      const base = PDFJS_URL.replace(/build\/pdf\.min\.mjs$/, '');
      pdfDoc = await lib.getDocument({ data: new Uint8Array(buf.slice(0)), isEvalSupported: false,
        cMapUrl: `${base}cmaps/`, cMapPacked: true, standardFontDataUrl: `${base}standard_fonts/` }).promise;   // 한글 등 내장 안 된 글꼴용
      $('#dPdf .pdf-pages').textContent = `${pdfDoc.numPages}쪽`;
      await layoutPdf();
    } catch (e) {
      console.warn('pdf.js 실패 → 브라우저 뷰어', e);
      wrap.innerHTML = `<iframe class="pdf-frame" src="${pdfBlobUrl}" title="PDF"></iframe>
        <p class="hint pad-x">PDF를 그리지 못해 브라우저 기본 뷰어로 표시합니다. 보이지 않으면 [새 창] 또는 [내려받기]를 눌러주세요.</p>`;
    }
  }
  async function layoutPdf() {
    const wrap = $('#dPdf .pdf-pages-wrap'); if (!wrap || !pdfDoc) return;
    const docRef = pdfDoc;
    wrap.innerHTML = '';
    const width = Math.max(280, wrap.clientWidth - 28);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const io = new IntersectionObserver((ents) => ents.forEach(async (en) => {
      if (!en.isIntersecting || en.target.dataset.done) return;
      en.target.dataset.done = '1'; io.unobserve(en.target);
      const page = await docRef.getPage(Number(en.target.dataset.page));
      const vp = page.getViewport({ scale: Number(en.target.dataset.scale) * dpr });
      const c = document.createElement('canvas'); c.width = vp.width; c.height = vp.height;
      en.target.appendChild(c);
      await page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
    }), { root: wrap, rootMargin: '600px 0px' });
    for (let i = 1; i <= docRef.numPages; i += 1) {
      const page = await docRef.getPage(i);
      const base = page.getViewport({ scale: 1 });
      const scale = (width / base.width) * (S.pdfZoom || 1);
      const div = document.createElement('div'); div.className = 'pdf-page';
      div.style.width = `${base.width * scale}px`; div.style.height = `${base.height * scale}px`;
      div.dataset.page = i; div.dataset.scale = scale;
      wrap.appendChild(div); io.observe(div);
    }
  }
  $('#dPdf').addEventListener('click', (e) => {
    const b = e.target.closest('[data-pdf]'); if (!b) return;
    const a = b.dataset.pdf;
    if (a === 'in' || a === 'out' || a === 'fit') { S.pdfZoom = a === 'fit' ? 1 : Math.min(3, Math.max(0.5, (S.pdfZoom || 1) * (a === 'in' ? 1.25 : 0.8))); layoutPdf(); }
    if (a === 'new' && pdfBlobUrl) window.open(pdfBlobUrl, '_blank', 'noopener');
    if (a === 'down' && pdfBlobUrl) fetch(pdfBlobUrl).then((r) => r.blob()).then((bl) => saveBlob(bl, $('#dPdf').dataset.name || 'document.pdf'));
    if (a === 'pick') openPdfPicker();
    if (a === 'close-pick') $('#pdfPicker').hidden = true;
    if (a === 'confirm') confirmMainFinal();
    if (a === 'use-file') chooseMainFile(b.dataset.id);
    if (a === 'use-att') { b.disabled = true; const c = PICK_ATTS[Number(b.dataset.i)]; chooseMainFromMail(c.name, c.buf); }
  });
  $('#dPdf').addEventListener('change', async (e) => {
    const f = e.target.closest('input[data-pdf-up]'); if (!f || !f.files[0]) return;
    const file = f.files[0]; f.value = '';
    if (!isPdfName(file.name)) return toast('PDF 파일만 메인으로 띄울 수 있습니다.', true);
    try { await chooseMainFromMail(file.name, await file.arrayBuffer()); } catch (err) { toast(friendlyError(err), true); }
  });

  // 메인 PDF 고르기: 직접 올린 PDF + 메일에 첨부된 PDF 전부 + 새로 올리기 + 지금 것을 최종으로 확정
  let PICK_ATTS = [];
  async function openPdfPicker() {
    const box = $('#pdfPicker'); const doc = S.current?.doc; if (!box || !doc) return;
    box.hidden = false;
    box.innerHTML = '<div class="loading"><span class="spinner"></span>PDF 목록을 찾는 중</div>';
    try {
      const { data: arcs } = await db.from('mail_archives').select('*').eq('document_id', doc.id).order('received_at');
      const rows = arcs || [];
      const files = rows.filter((r) => r.kind === 'FILE' && isPdfName(r.file_name));
      PICK_ATTS = [];
      for (const r of rows.filter((x) => x.kind === 'EMAIL').slice(0, 15)) {
        try {
          const { data } = await db.storage.from('pmis').download(r.storage_path);
          const mail = await (await loadPostal()).parse(await data.arrayBuffer());
          (mail.attachments || []).filter((a) => isPdfName(a.filename) || a.mimeType === 'application/pdf')
            // 이미 파일로 저장된 것(같은 이름·크기)은 빼고
            .filter((a) => !files.some((f) => f.file_name === (a.filename || '첨부.pdf') && Number(f.size_bytes) === a.content.byteLength))
            .forEach((a) => PICK_ATTS.push({ name: a.filename || '첨부.pdf', buf: a.content, mail: r }));
        } catch (e) { console.warn(e); }
      }
      const cur = doc.main_file_id;
      box.innerHTML = `<div class="pick-head"><b>메인으로 띄울 PDF 선택</b><button class="btn sm" data-pdf="close-pick">닫기</button></div>
        ${cur && doc.main_file_auto !== false ? `<div class="pick-row cur"><span>지금 보이는 <b>${esc($('#dPdf').dataset.name || '')}</b> 가 최종본이면</span><button class="btn sm primary" data-pdf="confirm">이 PDF를 최종으로 확정</button></div>` : ''}
        ${files.map((r) => `<div class="pick-row"><span class="tag green">파일</span><span class="pick-name">${esc(r.file_name)}<small>${esc(r.from_name || '')} · ${fmt(r.received_at)} · ${fmtSize(r.size_bytes)}</small></span>
          ${r.id === cur ? '<span class="tag purple">현재 메인</span>' : `<button class="btn sm primary-line" data-pdf="use-file" data-id="${r.id}">이걸로 지정</button>`}</div>`).join('')}
        ${PICK_ATTS.map((c, i) => `<div class="pick-row"><span class="tag blue">메일 첨부</span><span class="pick-name">${esc(c.name)}<small>${esc(c.mail.from_name || c.mail.from_email || '')} · ${fmt(c.mail.received_at)} · ${esc((c.mail.subject || '').slice(0, 40))}</small></span>
          <button class="btn sm primary-line" data-pdf="use-att" data-i="${i}">이걸로 지정</button></div>`).join('')}
        ${!files.length && !PICK_ATTS.length ? '<p class="hint">첨부된 PDF가 없습니다.</p>' : ''}
        <div class="pick-row up"><span>회신이 반영된 PDF가 목록에 없으면</span><label class="btn sm">PDF 새로 올리기<input type="file" accept=".pdf,application/pdf" data-pdf-up hidden></label></div>`;
    } catch (e) { box.innerHTML = `<div class="notice warn">PDF 목록을 불러오지 못했습니다: ${esc(friendlyError(e))}</div>`; }
  }
  async function confirmMainFinal() {
    const doc = S.current?.doc; if (!doc?.main_file_id) return;
    try { await linkMain(doc.id, doc.main_file_id, { auto: false }); toast('최종 PDF로 확정했습니다.'); await loadAll(); refreshDoc(false); }
    catch (e) { toast(friendlyError(e), true); }
  }
  let pdfResizeT = null;
  window.addEventListener('resize', () => { clearTimeout(pdfResizeT); pdfResizeT = setTimeout(() => { if (!$('#dPdf').hidden && pdfDoc) layoutPdf(); }, 250); });

  // [첨부·원본]에서 메인 지정
  async function chooseMainFile(fileId) {
    try { await linkMain(S.current.id, fileId, { auto: false }); pdfShownKey = null; toast('메인 PDF로 지정했습니다.'); await loadAll(); refreshDoc(false); }
    catch (e) { toast(friendlyError(e), true); }
  }
  async function chooseMainFromMail(name, buf) {
    try {
      await saveMainCopy(S.current.id, name, buf, { auto: false, claim: false });
      pdfShownKey = null; toast('메인 PDF로 지정했습니다.'); await loadAll(); refreshDoc(false);
    } catch (e) { toast(friendlyError(e), true); }
  }

  /* ============================== 문서 이미지 (최초 발송 카드 안) ============================== */
  let imgUrls = [];
  async function renderDocImages(id) {
    const box = $('#docImgs'); if (!box) return;
    imgUrls.forEach((u) => URL.revokeObjectURL(u)); imgUrls = [];
    const { data, error } = await db.from('mail_archives').select('id,storage_path,file_name,size_bytes')
      .eq('document_id', id).eq('kind', 'FILE').order('received_at');
    if (error || S.current?.id !== id) return;
    const imgs = (data || []).filter((r) => IMG_RE.test(r.file_name || ''));
    if (!imgs.length && !isPosco()) { box.hidden = true; return; }
    box.hidden = false;
    box.innerHTML = `${imgs.map((r) => `<figure class="img-thumb" data-path="${esc(r.storage_path)}" data-name="${esc(r.file_name)}">
        <div class="img-frame"><span class="spinner"></span></div><figcaption title="${esc(r.file_name)}">${esc(r.file_name)}</figcaption>
        ${isPosco() ? `<button class="img-del" data-img-del="${r.id}" title="이미지 삭제" aria-label="삭제">×</button>` : ''}</figure>`).join('')}
      ${isPosco() ? `<label class="img-add"><input type="file" accept="image/*" multiple hidden data-img-up><b>+</b><span>이미지 추가</span><small>붙여넣기(Ctrl+V)·끌어놓기</small></label>` : ''}`;
    await Promise.all(imgs.map(async (r) => {
      const { data: blob } = await db.storage.from('pmis').download(r.storage_path);
      const fig = box.querySelector(`.img-thumb[data-path="${CSS.escape(r.storage_path)}"] .img-frame`);
      if (!fig || S.current?.id !== id) return;
      if (!blob) { fig.innerHTML = '<span class="hint">불러오기 실패</span>'; return; }
      const url = URL.createObjectURL(blob); imgUrls.push(url);
      fig.innerHTML = `<img src="${url}" alt="${esc(r.file_name)}" loading="lazy">`;
    }));
  }
  async function addDocImages(files) {
    const imgs = imagesFrom(files);
    if (!imgs.length || S.current?.kind !== 'doc' || !isPosco()) return;
    await uploadCore('document_id', S.current.id, imgs);
    renderDocImages(S.current.id); renderFilesTab('document_id', S.current.id); loadUsage();
  }
  // 확대 보기
  const lightbox = document.createElement('div'); lightbox.className = 'lightbox'; lightbox.hidden = true;
  lightbox.innerHTML = '<img alt=""><div class="lb-bar"><span class="lb-name"></span><button class="btn sm" data-lb="down">내려받기</button><button class="btn sm" data-lb="close">닫기</button></div>';
  $('#detailDialog').appendChild(lightbox);
  const closeLightbox = () => { lightbox.hidden = true; };
  lightbox.addEventListener('click', (e) => {
    const b = e.target.closest('[data-lb]');
    if (b?.dataset.lb === 'down') { fetch($('img', lightbox).src).then((r) => r.blob()).then((bl) => saveBlob(bl, $('.lb-name', lightbox).textContent)); return; }
    if (b?.dataset.lb === 'close' || e.target === lightbox) closeLightbox();
  });
  $('#detailDialog').addEventListener('cancel', (e) => { if (!lightbox.hidden) { e.preventDefault(); closeLightbox(); } });
  $('#dThread').addEventListener('click', async (e) => {
    const img = e.target.closest('.img-thumb img');
    if (img) { $('img', lightbox).src = img.src; $('.lb-name', lightbox).textContent = img.alt; lightbox.hidden = false; return; }
    const del = e.target.closest('[data-img-del]');
    if (del) {
      const fig = del.closest('.img-thumb');
      if (!confirm(`"${fig.dataset.name}" 이미지를 삭제할까요? 되돌릴 수 없습니다.`)) return;
      await db.storage.from('pmis').remove([fig.dataset.path]);
      const { error } = await db.from('mail_archives').delete().eq('id', del.dataset.imgDel);
      if (error) return toast(friendlyError(error), true);
      toast('삭제했습니다.'); renderDocImages(S.current.id); renderFilesTab('document_id', S.current.id); loadUsage();
    }
  });
  $('#dThread').addEventListener('change', (e) => { const i = e.target.closest('[data-img-up]'); if (i) { addDocImages(i.files); i.value = ''; } });
  $('#dThread').addEventListener('dragover', (e) => { if (S.current?.kind === 'doc' && isPosco() && [...(e.dataTransfer?.items || [])].some((x) => x.kind === 'file')) { e.preventDefault(); $('#docImgs')?.classList.add('drop'); } });
  $('#dThread').addEventListener('dragleave', () => $('#docImgs')?.classList.remove('drop'));
  $('#dThread').addEventListener('drop', (e) => {
    $('#docImgs')?.classList.remove('drop');
    if (S.current?.kind !== 'doc' || !isPosco()) return;
    const imgs = imagesFrom(e.dataTransfer?.files); if (!imgs.length) return;
    e.preventDefault(); addDocImages(imgs);
  });
  // 상세 화면에서 캡처 이미지 붙여넣기 (입력칸 밖)
  document.addEventListener('paste', (e) => {
    if (!$('#detailDialog').open || $('#formDialog').open || S.current?.kind !== 'doc' || !isPosco()) return;
    if (/INPUT|TEXTAREA/.test(document.activeElement?.tagName || '')) return;
    const imgs = imagesFrom(e.clipboardData?.files); if (!imgs.length) return;
    e.preventDefault(); addDocImages(imgs);
  });

  /* ============================== RFI / FCR 상세 ============================== */
  async function openDetail(id) { openShell('doc', id); await refreshDoc(true); }

  async function refreshDoc(rebuildReply) {
    const id = S.current.id;
    const [d, r] = await Promise.all([
      db.from('documents').select('*').eq('id', id).maybeSingle(),
      db.from('replies').select('*').eq('document_id', id).order('created_at'),
    ]);
    if (!d.data) { $('#dThread').innerHTML = '<div class="empty-state"><strong>열람 권한이 없거나 삭제된 문서입니다.</strong></div>'; return; }
    const doc = d.data; const replies = r.data || [];
    S.current = { kind: 'doc', id, doc, replies };

    $('#dMeta').innerHTML = `<b>${esc(doc.doc_number)}</b>${statusBadge(doc.status)}<span>${esc(doc.discipline || '')}</span><span>${(doc.zones || []).map(esc).join(' · ')}</span>`;
    $('#dTitle').textContent = doc.title;
    const flow = FLOW[doc.doc_type]; const idx = flow.indexOf(doc.status);
    $('#dFlow').innerHTML = flow.map((s, i) => `<i class="${i < idx ? 'done' : i === idx ? 'now' : ''}">${STATUS[s]}</i>`).join('<b>›</b>');

    const sel = $('#dStatus');
    sel.hidden = !isPosco();
    if (isPosco()) sel.innerHTML = flow.map((s) => `<option value="${s}" ${s === doc.status ? 'selected' : ''}>${STATUS[s]}</option>`).join('');
    $$('[data-posco]', $('#detailDialog')).forEach((el) => { if (el !== sel) el.hidden = !isPosco(); });

    const origin = `<article class="msg origin"><div class="msg-head"><span class="tag ${doc.doc_type === 'RFI' ? 'blue' : 'purple'}">최초 발송</span>
        <strong>${esc(userName(doc.created_by))}</strong>${groupTag(S.dir.get(doc.created_by)?.group_type || 'posco')}
        <span class="tag gray">${doc.source_channel === 'EMAIL' ? '메일' : '웹'}</span><span class="when">${fmt(doc.created_at)}</span></div>
        <div class="msg-body">${esc(doc.content || '(내용 없음)')}</div>
        <div class="img-gallery" id="docImgs" hidden></div>
        ${doc.drawing_refs ? `<div class="msg-foot"><span>관련도면 ${esc(doc.drawing_refs)}</span></div>` : ''}</article>`;
    $('#dThread').innerHTML = origin + replies.map((x) => `<article class="msg">
        <div class="msg-head"><span class="tag ${ACTION_COLOR[x.action_label] || ''}">${esc(x.action_label)}</span>
          <strong>${esc(userName(x.author_id))}</strong>${groupTag(x.author_group)}
          <span class="tag gray">${x.source_channel === 'EMAIL' ? '메일 회신' : '웹 회신'}</span><span class="when">${fmt(x.created_at)}</span></div>
        <div class="msg-body">${esc(x.content)}${x.source_channel === 'EMAIL' ? ' <button class="doc-link small" data-goto-files>원본 메일 보기</button>' : ''}</div>
        ${x.drawing_refs ? `<div class="msg-foot"><span>관련도면 ${esc(x.drawing_refs)}</span></div>` : ''}
      </article>`).join('');

    renderDocInfo(doc);
    renderDocImages(doc.id);
    renderMainPdf(doc);
    renderFilesTab('document_id', doc.id);
    if (isPosco()) renderLogTab('document_id', doc.id);
  }

  // 목록용: 업체별 회신 n/m
  function respBadge(d) {
    const rs = S.resp[d.id] || [];
    if (rs.length < 2 && !rs.some((r) => !r.last_reply_at)) return '';
    const done = rs.filter((r) => r.last_reply_at).length;
    return `<div class="resp-count ${done === rs.length ? 'all' : ''}" title="${esc(rs.map((r) => `${r.company_name} ${r.last_reply_at || '대기'}`).join('\n'))}">회신 ${done}/${rs.length}</div>`;
  }

  // 상세: 업체별 회신 현황
  function responsesSection(doc) {
    const rs = S.resp[doc.id] || [];
    const creatorGroup = S.dir.get(doc.created_by)?.group_type;
    const companies = [...new Set(activeUsers().filter((u) => u.group_type !== creatorGroup).map((u) => u.company_name))]
      .filter((c) => !rs.some((r) => r.company_name === c));
    const row = (r) => {
      const days = daysBetween(doc.sent_at, r.last_reply_at);
      const late = r.last_reply_at && doc.due_date && r.last_reply_at > doc.due_date;
      const dateIn = (name, v) => (isPosco() ? `<input type="date" class="resp-date" name="${name}" value="${esc(v || '')}">` : esc(v || '-'));
      return `<tr data-rid="${r.id}">
        <td><b>${esc(r.company_name)}</b><br>${r.group_type ? groupTag(r.group_type) : ''}</td>
        <td>${dateIn('first_reply_at', r.first_reply_at)}</td>
        <td>${dateIn('last_reply_at', r.last_reply_at)}${r.reply_count > 1 ? `<div class="hint">회신 ${r.reply_count}회</div>` : ''}</td>
        <td class="c">${r.last_reply_at ? `<span class="${late ? 'over' : 'ok'}">${days}일</span>` : '<span class="muted">대기</span>'}</td>
        ${isPosco() ? '<td class="c"><button class="icon-button sm" data-rdel title="삭제">×</button></td>' : ''}</tr>`;
    };
    return `<div class="info-section"><p class="info-label">업체별 회신 현황 (${rs.filter((r) => r.last_reply_at).length}/${rs.length})</p>
      ${rs.length ? `<table class="resp-table"><thead><tr><th>업체</th><th>최초 회신</th><th>최종 회신</th><th class="c">소요</th>${isPosco() ? '<th></th>' : ''}</tr></thead>
        <tbody>${rs.map(row).join('')}</tbody></table>` : '<p class="hint">회신 대상 업체가 없습니다. 메일 회신이 오면 자동으로 추가됩니다.</p>'}
      ${isPosco() ? `<div class="resp-add"><input class="text-input" list="respCo" id="respCo" placeholder="업체 추가 (예: 해안건축)"><datalist id="respCo">${companies.map((c) => `<option value="${esc(c)}">`).join('')}</datalist>
        <button class="btn sm" data-radd>추가</button></div>
        <p class="hint">메일로 회신이 오면 업체별로 자동 기록됩니다. 과거 자료는 날짜를 직접 입력하세요. 소요일은 발송일부터 최종 회신까지입니다.</p>` : ''}</div>`;
  }

  function renderDocInfo(doc) {
    const n = dday(doc.due_date);
    const assigned = (doc.assigned_users || []).map((id) => S.dir.get(id)).filter(Boolean);
    const extra = Object.entries(doc.custom_fields || {}).filter(([k]) => k !== 'email_subject');
    const relatedDwg = S.dwg.filter((t) => (t.related_docs || []).some((n) => n === doc.doc_number || n === doc.doc_key));
    $('#tab-info').innerHTML = `
      <div class="info-section"><p class="info-label">기본 정보</p><dl class="kv">
        <dt>문서구분</dt><dd>${doc.doc_type === 'RFI' ? 'RFI (기술질의서)' : 'FCR (설계변경요청서)'}</dd>
        <dt>문서번호</dt><dd>${esc(doc.doc_number)}</dd>
        <dt>처리단계</dt><dd>${statusBadge(doc.status)}</dd>
        <dt>공종</dt><dd>${esc(doc.discipline || '-')}</dd>
        <dt>작업구간</dt><dd>${esc((doc.zones || []).join(', ') || '-')}</dd>
        <dt>발송일</dt><dd>${esc(doc.sent_at || '-')}</dd>
        <dt>최종 회신일</dt><dd>${doc.replied_at ? `${esc(doc.replied_at)} <span class="tag ${doc.due_date && doc.replied_at > doc.due_date ? 'red' : 'green'}">소요 ${replyDays(doc)}일</span>` : `<span class="hint">미회신${elapsedDays(doc) !== null ? ` · 발송 후 ${elapsedDays(doc)}일 경과` : ''}</span>`}</dd>
        <dt>회신기한</dt><dd>${esc(doc.due_date || '-')}${n !== null && WAITING.includes(doc.status) ? ` <span class="tag ${n < 0 ? 'red' : n <= SOON_DAYS ? 'orange' : ''}">${n < 0 ? `D+${-n}` : `D-${n}`}</span>` : ''}</dd>
        <dt>관련도면</dt><dd>${esc(doc.drawing_refs || '-')}</dd>
        <dt>등록경로</dt><dd>${doc.source_channel === 'EMAIL' ? '이메일 자동등록' : '웹 직접등록'}</dd>
        <dt>등록 / 갱신</dt><dd>${fmt(doc.created_at)}<br>${fmt(doc.updated_at)}</dd>
        ${extra.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(typeof v === 'object' ? JSON.stringify(v) : v)}</dd>`).join('')}
      </dl></div>
      ${can('DWG') && relatedDwg.length ? `<div class="info-section"><p class="info-label">관련 도면배포 (${relatedDwg.length})</p>
        ${relatedDwg.map((t) => `<div><button class="doc-link" data-open-dwg="${t.id}">${esc(t.dist_number)}</button> ${esc(t.title)} <span class="hint">${fmt(t.distributed_at, false)}</span></div>`).join('')}</div>` : ''}
      <div class="notice" style="margin-bottom:18px">회신은 이 문서 메일에 <b>전체회신</b>(참조: ${esc(CFG.INBOUND_ADDRESS)} 유지)하면 자동으로 이력에 기록되고 원본 메일·첨부가 [첨부·원본] 탭에 보관됩니다. 참조가 빠진 메일은 ${esc(CFG.INBOUND_ADDRESS)} 로 전달(FW)하면 됩니다.</div>
      ${responsesSection(doc)}
      <div class="info-section"><p class="info-label">원문 · 첨부 (사내 SharePoint)</p>
        ${doc.sharepoint_ref ? `<div class="sp-ref"><span>${esc(doc.sharepoint_ref)}</span><button data-copy="${esc(doc.sharepoint_ref)}">경로 복사</button></div>`
          : '<p class="hint">등록된 SharePoint 경로가 없습니다.</p>'}
        <p class="hint">보안정책에 따라 첨부파일은 외부 DB에 저장하지 않습니다.</p></div>
      <div class="info-section"><p class="info-label">열람 권한</p>
        <div class="people">${(doc.assigned_groups || []).map(groupTag).join('') || '<span class="hint">지정 그룹 없음</span>'}</div>
        ${doc.doc_type === 'FCR' ? '<p class="hint">FCR은 FCR 메뉴 권한이 있는 모든 계정이 열람합니다.</p>' : ''}
        <p class="info-label" style="margin-top:12px">지정 인원 (${assigned.length})</p>
        <div class="people">${assigned.map((u) => `<span class="tag ${GROUP_COLOR[u.group_type]}">${esc(u.name)} · ${esc(u.company_name)}</span>`).join('') || '<span class="hint">-</span>'}</div></div>
      ${isPosco() ? `<div class="info-section"><p class="info-label">관리자 기능</p><div class="people">
        <button class="btn sm" data-act="edit">정보 · 권한 수정</button>
        ${isAdmin() ? '<button class="btn danger sm" data-act="delete">삭제</button>' : ''}</div></div>` : ''}`;
  }

  // 도면배포 협력사 담당자 고르기 (PMIS 계정이 아닌 연락처 목록)
  function contactPicker(selected = []) {
    const byCo = S.contacts.filter((c) => c.is_active).reduce((m, c) => ((m[c.company_name] ||= []).push(c), m), {});
    return `<div class="pick">${Object.entries(byCo).map(([co, cs]) => `<div class="pick-group">${esc(co)}</div>${
      cs.map((c) => `<label><input type="checkbox" name="dwgct" value="${c.id}" data-co="${esc(co)}" ${selected.includes(c.id) ? 'checked' : ''}>${esc(c.name || '(이름 없음)')} · ${esc(c.email)}</label>`).join('')}`).join('')
      || '<span class="hint">등록된 협력사 연락처가 없습니다. 먼저 [협력사 연락처] 메뉴에서 등록하세요.</span>'}</div>`;
  }
  function partnerPicker(selected = [], name = 'dist') {
    const partners = activeUsers().filter(receiverUser);
    const byCo = partners.reduce((m, u) => ((m[u.company_name] ||= []).push(u), m), {});
    return `<div class="pick">${Object.entries(byCo).map(([co, us]) => `<div class="pick-group">${esc(co)}</div>${
      us.map((u) => `<label><input type="checkbox" name="${name}" value="${u.id}" data-co="${esc(co)}" ${selected.includes(u.id) ? 'checked' : ''}>${esc(u.name)} · ${esc(u.email)}</label>`).join('')}`).join('')
      || '<span class="hint">도면 수령확인 권한이 있는 그룹의 사용자가 없습니다.</span>'}</div>`;
  }

  $('#dStatus').addEventListener('change', async (e) => {
    const { error } = await db.from('documents').update({ status: e.target.value }).eq('id', S.current.id);
    if (error) return toast(friendlyError(error), true);
    toast(`상태를 [${STATUS[e.target.value]}](으)로 변경했습니다.`);
    await loadAll(); await refreshDoc(false);
    const d = S.current?.doc;
    if (d && isFinalStatus(d) && d.main_file_auto !== false && $('#dPdf .pdf-bar')) { setViewMode('pdf'); openPdfPicker(); toast('종결되었습니다. 메인으로 띄울 최종 PDF를 골라주세요.'); }
  });

  $('#tab-info').addEventListener('change', async (e) => {
    const inp = e.target.closest('.resp-date'); if (!inp) return;
    const tr = inp.closest('tr');
    const patch = { [inp.name]: inp.value || null, source: 'MANUAL' };
    const other = $(`[name=${inp.name === 'first_reply_at' ? 'last_reply_at' : 'first_reply_at'}]`, tr);
    if (inp.name === 'last_reply_at' && inp.value && !other.value) patch.first_reply_at = inp.value;
    if (inp.name === 'first_reply_at' && inp.value && !other.value) patch.last_reply_at = inp.value;
    const f = patch.first_reply_at ?? other.value; const l = patch.last_reply_at ?? (inp.name === 'last_reply_at' ? inp.value : other.value);
    if (f && l && f > l) { toast('최초 회신일이 최종 회신일보다 늦습니다.', true); return refreshDoc(false); }
    const { error } = await db.from('document_responses').update(patch).eq('id', tr.dataset.rid);
    if (error) return toast(friendlyError(error), true);
    toast('회신일을 저장했습니다.'); await loadAll(); refreshDoc(false);
  });

  $('#tab-info').addEventListener('click', async (e) => {
    if (e.target.closest('[data-radd]')) {
      const name = $('#respCo').value.trim(); if (!name) return toast('업체명을 입력하세요.', true);
      const u = activeUsers().find((x) => x.company_name === name);
      const { error } = await db.from('document_responses').insert({ document_id: S.current.id, company_name: name, group_type: u?.group_type || null, source: 'MANUAL' });
      if (error) return toast(/duplicate|unique/i.test(error.message) ? '이미 있는 업체입니다.' : friendlyError(error), true);
      await loadAll(); return refreshDoc(false);
    }
    const rdel = e.target.closest('[data-rdel]');
    if (rdel) {
      const tr = rdel.closest('tr');
      if (!confirm(`${tr.querySelector('b').textContent} 을(를) 회신 대상에서 뺄까요?`)) return;
      const { error } = await db.from('document_responses').delete().eq('id', tr.dataset.rid);
      if (error) return toast(friendlyError(error), true);
      await loadAll(); return refreshDoc(false);
    }
    const c = e.target.closest('[data-copy]');
    if (c) { navigator.clipboard?.writeText(c.dataset.copy); return toast('SharePoint 경로를 복사했습니다.'); }
    const od = e.target.closest('[data-open-dwg]'); if (od) return openDwg(od.dataset.openDwg);
    const odoc = e.target.closest('[data-open-doc]'); if (odoc) return openDetail(odoc.dataset.openDoc);
    const a = e.target.closest('[data-act]'); if (!a) return;
    const cur = S.current;
    if (a.dataset.act === 'edit') return cur.kind === 'dwg' ? openDwgForm(cur.t) : openDocForm(cur.doc);
    if (a.dataset.act === 'delete') {
      const label = cur.kind === 'dwg' ? cur.t.dist_number : cur.doc.doc_number;
      if (!confirm(`${label} 을(를) 삭제할까요? 이력·수령기록까지 함께 삭제되며 되돌릴 수 없습니다.`)) return;
      const { error } = await db.from(cur.kind === 'dwg' ? 'drawing_transmittals' : 'documents').delete().eq('id', cur.id);
      if (error) return toast(friendlyError(error), true);
      $('#detailDialog').close(); toast('삭제했습니다.'); loadAll();
    }
  });

  /* ============================== 도면목록 (도면배포이력 엑셀) ============================== */
  const LIST_LABEL = { PENDING: '도면목록 정리 대기', DONE: '', NOFILE: '엑셀 첨부 없음', ERROR: '엑셀 인식 실패' };
  // SheetJS 공식 배포본 (브라우저에서만 엑셀을 읽음 · 서버 비용 없음)
  const XLSX_URL = CFG.XLSX_URL || 'https://cdn.sheetjs.com/xlsx-0.20.3/package/xlsx.mjs';
  let XLSXLib = null;
  const loadXLSX = async () => (XLSXLib ||= await import(XLSX_URL));
  const isExcelName = (n = '') => /\.xls[xm]?$/i.test(n);
  const normNo = (n = '') => String(n).replace(/\s+/g, '').toUpperCase();

  // 제목행: "도면번호" 열은 꼭 필요, 나머지(도면명·공종·비고·개정)는 있으면 읽음
  const HDR = {
    no: /^(도면\s*번호|dwg\.?\s*no\.?|drawing\s*no\.?)$/i,
    title: /^(도면\s*명|도면\s*명칭|명칭|title|drawing\s*title)$/i,
    disc: /^(공종|분야|discipline)$/i,
    note: /^(비고|변경\s*내용|변경\s*사유|remarks?)$/i,
    rev: /^(rev\.?|개정|개정\s*번호|revision)$/i,
  };
  function parseDrawingWorkbook(X, buf) {
    const wb = X.read(buf, { type: 'array' });
    const items = []; const seen = new Set(); const sheets = [];
    for (const name of wb.SheetNames) {
      if (/예시|설명|guide|sample/i.test(name)) continue;
      const rows = X.utils.sheet_to_json(wb.Sheets[name], { header: 1, raw: false, defval: '' });
      let h = -1; const col = {};
      for (let i = 0; i < Math.min(rows.length, 30) && h < 0; i += 1) {
        const r = rows[i].map((c) => String(c).replace(/\s+/g, ' ').trim());
        const n = r.findIndex((c) => HDR.no.test(c));
        if (n < 0) continue;
        h = i; col.no = n;
        ['title', 'disc', 'note', 'rev'].forEach((k) => { const j = r.findIndex((c, ix) => ix !== n && HDR[k].test(c)); if (j >= 0) col[k] = j; });
      }
      if (h < 0) continue;
      sheets.push(name);
      const sheetDisc = /^(sheet\s*\d*|시트\s*\d*|도면\s*배포\s*이력)$/i.test(name.trim()) ? '' : name.trim();
      const val = (r, k) => (col[k] === undefined ? '' : String(r[col[k]] ?? '').trim());
      for (const r of rows.slice(h + 1)) {
        const no = val(r, 'no');
        if (!no || String(r[0] ?? '').trim() === '예시' || HDR.no.test(no)) continue;
        const key = normNo(no); if (seen.has(key)) continue; seen.add(key);
        items.push({ seq: items.length + 1, drawing_no: no, drawing_title: val(r, 'title') || null,
          discipline: val(r, 'disc') || sheetDisc || null, note: val(r, 'note') || null, revision: val(r, 'rev') || null });
      }
    }
    return { items, sheets };
  }

  // 배포 메일(.eml) 안의 엑셀 첨부 → 없으면 직접 올린 엑셀 파일
  async function findDistExcel(t) {
    const { data: arcs, error } = await db.from('mail_archives').select('*').eq('transmittal_id', t.id).order('received_at');
    if (error) throw error;
    const mails = (arcs || []).filter((a) => a.kind === 'EMAIL');
    const first = mails.find((a) => t.email_message_id && a.email_message_id === t.email_message_id) || mails[0];
    if (first) {
      const { data, error: e2 } = await db.storage.from('pmis').download(first.storage_path);
      if (e2) throw e2;
      const mail = await (await loadPostal()).parse(await data.arrayBuffer());
      const xl = (mail.attachments || []).filter((a) => isExcelName(a.filename));
      const pick = xl.find((a) => /도면|배포|DWG/i.test(a.filename)) || xl[0];
      if (pick) return { name: pick.filename, buf: pick.content };
    }
    const file = (arcs || []).filter((a) => a.kind === 'FILE' && isExcelName(a.file_name)).pop();
    if (file) {
      const { data, error: e3 } = await db.storage.from('pmis').download(file.storage_path);
      if (e3) throw e3;
      return { name: file.file_name, buf: await data.arrayBuffer() };
    }
    return null;
  }

  async function readDistExcel(t, file = null) {
    const src = file ? { name: file.name, buf: await file.arrayBuffer() } : await findDistExcel(t);
    if (!src) return { status: 'NOFILE', note: '배포 메일에서 엑셀 첨부를 찾지 못했습니다. 엑셀을 직접 선택하거나 도면목록을 입력하세요.', items: [] };
    const X = await loadXLSX();
    let parsed;
    try { parsed = parseDrawingWorkbook(X, src.buf); } catch (e) { return { status: 'ERROR', source: src.name, note: `엑셀을 열 수 없습니다 (${e.message || e}). 암호·DRM이 걸린 파일인지 확인하세요.`, items: [] }; }
    if (!parsed.items.length) return { status: 'ERROR', source: src.name, note: `"${src.name}" 에서 "도면번호" 제목칸을 찾지 못했거나 도면이 없습니다. 도면배포이력 양식을 사용해 주세요.`, items: [] };
    return { status: 'DONE', source: src.name, sheets: parsed.sheets, items: parsed.items };
  }

  // 저장. claim=true 면 '대기' 상태일 때만 (여러 관리자가 동시에 열어도 한 번만 저장)
  async function saveDrawingList(t, res, { claim = false } = {}) {
    let q = db.from('drawing_transmittals').update({ list_status: res.status, list_source: res.source || null, list_note: res.status === 'DONE' ? null : res.note }).eq('id', t.id);
    if (claim) q = q.eq('list_status', 'PENDING');
    const { data, error } = await q.select('id');
    if (error) throw error;
    if (claim && !(data || []).length) return false;
    if (res.status !== 'DONE') return true;
    const del = await db.from('drawing_items').delete().eq('transmittal_id', t.id);
    if (del.error) throw del.error;
    const ins = await db.from('drawing_items').insert(res.items.map((i) => ({ ...i, transmittal_id: t.id })));
    if (ins.error) {
      await db.from('drawing_transmittals').update({ list_status: 'ERROR', list_note: `도면목록 저장 실패: ${friendlyError(ins.error)}` }).eq('id', t.id);
      throw ins.error;
    }
    return true;
  }

  // 관리자가 접속하면 '정리 대기' 배포건의 엑셀을 자동으로 읽어 정리
  const autoTried = new Set(); let autoBusy = false;
  async function autoProcessDwg() {
    if (!isPosco() || autoBusy) return;
    const todo = S.dwg.filter((t) => t.list_status === 'PENDING' && !autoTried.has(t.id)).slice(0, 5);
    if (!todo.length) return;
    autoBusy = true; let changed = 0; const done = [];
    try {
      for (const t of todo) {
        autoTried.add(t.id);
        try {
          const res = await readDistExcel(t);
          if (await saveDrawingList(t, res, { claim: true })) { changed += 1; if (res.status === 'DONE') done.push(`${t.dist_number} ${res.items.length}매`); }
        } catch (e) { console.warn('도면목록 자동 정리 실패', t.dist_number, e); }
      }
    } finally { autoBusy = false; }
    if (changed) {
      if (done.length) toast(`도면목록 자동 정리: ${done.join(', ')}`);
      await loadAll();
      if (S.current?.kind === 'dwg') refreshDwg();
    }
  }

  // 도면별 이력 (행 = 도면, 열 = 배포일, ● = 배포)
  function drawingMatrix(list) {
    const terms = S.q.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const cols = [...list].sort((a, b) => new Date(a.distributed_at) - new Date(b.distributed_at));
    const map = new Map();
    cols.forEach((t) => (t.drawing_items || []).forEach((i) => {
      const k = normNo(i.drawing_no);
      const r = map.get(k) || { no: i.drawing_no, title: '', disc: '', hits: new Map() };
      if (i.drawing_title) r.title = i.drawing_title;
      if (i.discipline) r.disc = i.discipline;
      r.hits.set(t.id, i); map.set(k, r);
    }));
    let rows = [...map.values()];
    if (S.disc) rows = rows.filter((r) => r.disc === S.disc);
    if (terms.length) {
      const hit = rows.filter((r) => terms.every((q) => `${r.no} ${r.title} ${r.disc}`.toLowerCase().includes(q)));
      if (hit.length) rows = hit;       // 도면번호·도면명으로 찾았으면 그 도면만
    }
    rows.sort((a, b) => (a.disc || '힣').localeCompare(b.disc || '힣') || a.no.localeCompare(b.no, 'ko', { numeric: true }));
    const used = new Set(rows.flatMap((r) => [...r.hits.keys()]));
    return { cols: cols.filter((t) => used.has(t.id)), rows };
  }
  const shortDate = (ts) => { const d = new Date(ts); const p = (n) => String(n).padStart(2, '0'); return `${String(d.getFullYear()).slice(2)}/${p(d.getMonth() + 1)}/${p(d.getDate())}`; };

  // 수령 상태 색: 전부 수령 / 일부 / 수령 전
  const rcptClass = (t) => { const st = rcptStat(t); return !st.total ? 'mx-na' : st.done === st.total ? 'mx-all' : st.done ? 'mx-some' : 'mx-none'; };
  const VIA_LABEL = { WEB: 'PMIS', EMAIL: '메일 회신', MAIL_LINK: '메일 버튼' };
  function rcptPopHtml(t, note) {
    const rs = [...(t.drawing_recipients || [])].sort((a, b) => (!!b.received_at - !!a.received_at) || a.company_name.localeCompare(b.company_name, 'ko'));
    const st = rcptStat(t);
    const person = (id, r) => r?.received_name || (S.dir.get(id)?.name || '');
    return `<div class="pop-head"><b>${esc(t.dist_number)}</b><span>수령 ${st.done}/${st.total}</span></div>
      <div class="pop-title">${esc(t.title)}</div>
      ${note ? `<div class="pop-note">이 도면 비고: ${esc(note)}</div>` : ''}
      <div class="pop-list">${rs.map((r) => `<div class="pop-row ${r.received_at ? 'ok' : 'wait'}">
          <span class="pop-av">${esc(r.company_name.replace(/^\(?주\)?\s*|^㈜\s*/, '').slice(0, 1))}</span>
          <span class="pop-co">${esc(r.company_name)}${r.received_at && (r.received_by || r.received_name) ? `<small>${esc(person(r.received_by, r))}${r.received_via ? ` · ${VIA_LABEL[r.received_via] || ''}` : ''}</small>` : ''}</span>
          <span class="pop-st">${r.received_at ? `✓ ${fmt(r.received_at, false).slice(5)}` : '대기'}</span></div>`).join('') || '<div class="hint">배포 협력사가 없습니다.</div>'}</div>`;
  }
  const rcptPop = document.createElement('div'); rcptPop.className = 'rcpt-pop'; rcptPop.hidden = true; document.body.appendChild(rcptPop);
  let popFor = null;
  function showRcptPop(el) {
    const t = S.dwg.find((x) => x.id === el.dataset.rcpt); if (!t) return;
    popFor = el; rcptPop.innerHTML = rcptPopHtml(t, el.dataset.note); rcptPop.hidden = false;
    const r = el.getBoundingClientRect(); const w = rcptPop.offsetWidth; const h = rcptPop.offsetHeight;
    let left = r.left + r.width / 2 - w / 2; left = Math.max(8, Math.min(left, window.innerWidth - w - 8));
    let top = r.bottom + 8; if (top + h > window.innerHeight - 8) top = Math.max(8, r.top - h - 8);
    rcptPop.style.left = `${left}px`; rcptPop.style.top = `${top}px`;
  }
  const hideRcptPop = () => { rcptPop.hidden = true; popFor = null; };
  if (window.matchMedia('(hover: hover)').matches) {
    $('#tableWrap').addEventListener('mouseover', (e) => { const el = e.target.closest('[data-rcpt]'); if (el && el !== popFor) showRcptPop(el); });
    $('#tableWrap').addEventListener('mouseout', (e) => { const el = e.target.closest('[data-rcpt]'); if (el && !el.contains(e.relatedTarget)) hideRcptPop(); });
  } else {
    // 터치 화면: 수령 배지를 누르면 목록, 한 번 더 누르면 닫힘 (●·날짜는 그대로 배포건 열기)
    $('#tableWrap').addEventListener('click', (e) => {
      const el = e.target.closest('.rcpt-hover[data-rcpt]'); if (!el) return;
      e.stopPropagation(); if (popFor === el) hideRcptPop(); else showRcptPop(el);
    }, true);
    document.addEventListener('click', (e) => { if (popFor && !e.target.closest('.rcpt-hover')) hideRcptPop(); });
  }
  window.addEventListener('scroll', hideRcptPop, true);

  function renderDwgMatrix(list) {
    const { cols, rows } = drawingMatrix(list);
    $('#resultCount').textContent = rows.length;
    if (!rows.length) { $('#tableWrap').innerHTML = '<div class="empty-state"><strong>표시할 도면이 없습니다</strong>도면목록이 정리된 배포건이 쌓이면 도면별 이력이 자동으로 만들어집니다.</div>'; return; }
    let lastDisc = null;
    const body = rows.map((r) => {
      const last = cols.filter((t) => r.hits.has(t.id)).pop();
      const grp = r.disc !== lastDisc ? `<tr class="mx-group"><td colspan="${4 + cols.length}">${esc(r.disc || '공종 미지정')}</td></tr>` : '';
      lastDisc = r.disc;
      return `${grp}<tr><td class="mx-no">${esc(r.no)}</td><td class="mx-title">${esc(r.title || '-')}</td>
        <td class="mx-cnt">${r.hits.size}</td><td class="mx-last">${last ? shortDate(last.distributed_at) : '-'}</td>
        ${cols.map((t) => (r.hits.has(t.id) ? `<td class="mx-hit"><button class="${rcptClass(t)}" data-open-dwg="${t.id}" data-rcpt="${t.id}" data-note="${esc(r.hits.get(t.id).note || '')}" aria-label="${esc(t.dist_number)}">●</button></td>` : '<td></td>')).join('')}</tr>`;
    }).join('');
    $('#tableWrap').innerHTML = `<div class="matrix-wrap"><table class="matrix"><thead><tr><th class="mx-no">도면번호</th><th class="mx-title">도면명</th><th>횟수</th><th>최근</th>
      ${cols.map((t) => { const st = rcptStat(t);
        return `<th class="mx-col"><button data-open-dwg="${t.id}" data-rcpt="${t.id}">${shortDate(t.distributed_at)}<small>${esc(t.dist_number.replace(/^DWG-/, ''))}</small><em class="${rcptClass(t)}">수령 ${st.done}/${st.total}</em></button></th>`; }).join('')}</tr></thead>
      <tbody>${body}</tbody></table></div>
      <p class="hint mx-legend"><span><b class="mx-all">●</b> 전 협력사 수령</span><span><b class="mx-some">●</b> 일부 수령</span><span><b class="mx-none">●</b> 수령 전</span>
        <span>마우스를 올리면 수령 업체가, 누르면 배포건이 열립니다.</span></p>`;
  }

  // 엑셀 내려받기 (서식 있는 엑셀: ExcelJS)
  //  1) 분출대장 (갑지·간결)  2) 배포 상세 이력 (협력사·담당자·도면별)  3) 도면별 이력 (●표)
  const EXCELJS_URL = CFG.EXCELJS_URL || 'https://cdn.jsdelivr.net/npm/exceljs@4.4.0/dist/exceljs.min.js';
  function loadExcelJS() {
    if (window.ExcelJS) return Promise.resolve(window.ExcelJS);
    return new Promise((res, rej) => {
      const sc = document.createElement('script'); sc.src = EXCELJS_URL;
      sc.onload = () => res(window.ExcelJS); sc.onerror = () => rej(new Error('엑셀 프로그램을 불러오지 못했습니다. 인터넷 연결을 확인하세요.'));
      document.head.appendChild(sc);
    });
  }
  const VIA_TEXT = { WEB: 'PMIS', EMAIL: '메일 회신', MAIL_LINK: '메일 버튼' };
  const ymd = (ts) => (ts ? kstDayOf(ts) : '');
  // 그 배포에서 회사별로 메일 받은 담당자 (기록이 없던 예전 건은 지금 연락처로)
  const rcptContacts = (r) => ((r.contacts && r.contacts.length) ? r.contacts
    : S.contacts.filter((c) => c.is_active && c.company_name === r.company_name).map((c) => ({ id: c.id, name: c.name, email: c.email })));

  async function exportDwgExcel(list) {
    toast('엑셀을 만드는 중…');
    const ExcelJS = await loadExcelJS();
    const wb = new ExcelJS.Workbook(); wb.creator = 'srp-pmis'; wb.created = new Date();
    const NAVY = 'FF203864'; const LINE = { style: 'thin', color: { argb: 'FF8EA0BC' } };
    const box = { top: LINE, left: LINE, bottom: LINE, right: LINE };
    const head = (row) => row.eachCell((c) => {
      c.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 }; c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
      c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: NAVY } }; c.border = box;
    });
    const body = (row, center = []) => row.eachCell({ includeEmpty: true }, (c, i) => {
      c.border = box; c.alignment = { vertical: 'middle', wrapText: true, horizontal: center.includes(i) ? 'center' : 'left' }; c.font = { size: 10 };
    });
    const sorted = [...list].sort((a, b) => new Date(a.distributed_at) - new Date(b.distributed_at));
    const discsOf = (t) => [...new Set((t.drawing_items || []).map((i) => i.discipline).filter(Boolean))].join(', ');
    const revsOf = (t) => [...new Set((t.drawing_items || []).map((i) => i.revision).filter(Boolean))].join(', ');

    /* ---------- 1. 분출대장 (갑지) ---------- */
    const ws = wb.addWorksheet('분출대장', { views: [{ state: 'frozen', ySplit: 6 }], pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 } });
    ws.columns = [6, 13, 16, 16, 18, 9, 34, 12, 14, 28, 12, 26].map((w) => ({ width: w }));
    ws.mergeCells('A1:L1'); const t1 = ws.getCell('A1');
    t1.value = '서리풀 북측부지 설계도서 분출대장'; t1.font = { bold: true, size: 20 }; t1.alignment = { horizontal: 'center', vertical: 'middle' }; ws.getRow(1).height = 40;
    const info = [['배포 방식', '전자메일 (출력도서 미배포)'], ['분출 담당', '설계팀']];
    info.forEach(([k, v], i) => {
      const r = 2 + i; ws.mergeCells(`A${r}:B${r}`); ws.mergeCells(`C${r}:E${r}`);
      const kc = ws.getCell(`A${r}`); kc.value = k; kc.font = { bold: true, size: 11 }; kc.alignment = { horizontal: 'center', vertical: 'middle' };
      kc.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDCE3F0' } };
      const vc = ws.getCell(`C${r}`); vc.value = v; vc.alignment = { vertical: 'middle' };
      ['A', 'B', 'C', 'D', 'E'].forEach((col) => { ws.getCell(`${col}${r}`).border = box; });
      ws.getRow(r).height = 22;
    });
    const oc = ws.getCell('L3'); oc.value = `출력일 ${kstDate()}`; oc.alignment = { horizontal: 'right' }; oc.font = { size: 9, color: { argb: 'FF7D8CA1' } };
    ws.getRow(5).height = 6;
    const H1 = ['No', '메일\n발송일', '협력사명', '배포 도서 공종', '도면', '파일\n형식', '도면명', '개정번호 Rev.', '수신 담당자', '수신 메일주소', '수령\n확인일', '비고'];
    head(ws.getRow(6)); ws.getRow(6).values = H1; head(ws.getRow(6)); ws.getRow(6).height = 34;
    let no = 0;
    sorted.forEach((t) => {
      const items = t.drawing_items || [];
      const rs = [...(t.drawing_recipients || [])].sort((a, b) => a.company_name.localeCompare(b.company_name, 'ko'));
      (rs.length ? rs : [null]).forEach((r) => {
        no += 1; const cs = r ? rcptContacts(r) : [];
        const row = ws.addRow([no, ymd(t.distributed_at), r?.company_name || '-', discsOf(t),
          items.length ? `${items[0].drawing_no}${items.length > 1 ? ` 외 ${items.length - 1}매` : ''}` : '',
          '', t.title, revsOf(t), cs.map((c) => c.name || '').filter(Boolean).join(', '), cs.map((c) => c.email).join('\n'),
          r?.received_at ? ymd(r.received_at) : (r ? '미수령' : ''),
          [t.dist_number, r?.received_at ? `${r.received_name || userName(r.received_by) || ''}${r.received_via ? `(${VIA_TEXT[r.received_via] || ''})` : ''}` : ''].filter(Boolean).join(' · ')]);
        body(row, [1, 2, 5, 6, 8, 11]); row.height = Math.max(24, 15 * Math.max(1, cs.length));
        if (r && !r.received_at) row.getCell(11).font = { size: 10, color: { argb: 'FFC0392B' }, bold: true };
      });
    });
    for (let i = no; i < 3; i += 1) body(ws.addRow([i + 1]), [1]);          // 빈 양식 줄

    /* ---------- 2. 배포 상세 이력 (협력사 · 담당자 · 도면 한 줄씩) ---------- */
    const wd = wb.addWorksheet('배포 상세 이력', { views: [{ state: 'frozen', ySplit: 1 }] });
    wd.columns = [15, 12, 16, 12, 26, 10, 14, 34, 9, 12, 12, 11, 24].map((w) => ({ width: w }));
    wd.addRow(['배포번호', '메일 발송일', '협력사명', '수신 담당자', '수신 메일주소', '공종', '도면번호', '도면명', 'Rev.', '수령 확인일', '수령자', '수령 방법', '배포 제목']);
    head(wd.getRow(1)); wd.getRow(1).height = 26;
    sorted.forEach((t) => {
      const items = (t.drawing_items || []).length ? t.drawing_items : [{}];
      (t.drawing_recipients || []).forEach((r) => {
        const cs = rcptContacts(r); (cs.length ? cs : [{}]).forEach((c) => items.forEach((i) => {
          body(wd.addRow([t.dist_number, ymd(t.distributed_at), r.company_name, c.name || '', c.email || '', i.discipline || '', i.drawing_no || '', i.drawing_title || '',
            i.revision || '', r.received_at ? ymd(r.received_at) : '미수령', r.received_at ? (r.received_name || userName(r.received_by) || '') : '',
            r.received_at ? (VIA_TEXT[r.received_via] || '') : '', t.title]), [2, 6, 9, 10, 12]);
        }));
      });
    });
    wd.autoFilter = { from: 'A1', to: 'M1' };

    /* ---------- 3. 도면별 이력 (행 = 도면, 열 = 배포일, ● = 배포) ---------- */
    const { cols, rows } = drawingMatrix(list);
    const wm = wb.addWorksheet('도면별 이력', { views: [{ state: 'frozen', xSplit: 3, ySplit: 1 }] });
    wm.columns = [{ width: 10 }, { width: 14 }, { width: 36 }, { width: 8 }, { width: 11 }, ...cols.map(() => ({ width: 12 }))];
    wm.addRow(['공종', '도면번호', '도면명', '배포 횟수', '최근 배포일', ...cols.map((t) => `${shortDate(t.distributed_at)}\n${t.dist_number}`)]);
    head(wm.getRow(1)); wm.getRow(1).height = 34;
    rows.forEach((r) => {
      const last = cols.filter((t) => r.hits.has(t.id)).pop();
      body(wm.addRow([r.disc, r.no, r.title, r.hits.size, last ? shortDate(last.distributed_at) : '', ...cols.map((t) => (r.hits.has(t.id) ? '●' : ''))]),
        [1, 4, 5, ...cols.map((_, i) => 6 + i)]);
    });

    const buf = await wb.xlsx.writeBuffer();
    saveBlob(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), `설계도서_분출대장_${kstDate()}.xlsx`);
  }


  /* ============================== 도면배포 상세 ============================== */
  async function openDwg(id) { openShell('dwg', id); await refreshDwg(true); }

  async function refreshDwg() {
    const id = S.current.id;
    const { data: t } = await db.from('drawing_transmittals').select('*, drawing_items(*), drawing_recipients(*)').eq('id', id).maybeSingle();
    if (!t) { $('#dThread').innerHTML = '<div class="empty-state"><strong>열람 권한이 없거나 삭제된 배포입니다.</strong></div>'; return; }
    t.drawing_items = (t.drawing_items || []).sort((a, b) => a.seq - b.seq);
    S.current = { kind: 'dwg', id, t };
    const st = rcptStat(t);
    const ls = t.list_status || 'DONE';

    $('#dMeta').innerHTML = `<b>${esc(t.dist_number)}</b><span class="status ${st.total && st.done === st.total ? 'st-Closed' : 'st-Issued'}">수령 ${st.done}/${st.total}</span>
      <span>배포일 ${fmt(t.distributed_at, false)}</span>`;
    $('#dTitle').textContent = t.title;
    $('#dFlow').innerHTML = `<i class="now">도면 ${t.drawing_items.length}매</i>`;
    $('#dStatus').hidden = true;
    $$('[data-posco]', $('#detailDialog')).forEach((el) => { if (el.id !== 'dStatus') el.hidden = !isPosco(); });

    // 이 배포 이전까지 같은 도면이 몇 번 배포됐는지 (n회차)
    const before = S.dwg.filter((x) => x.id !== t.id && new Date(x.distributed_at) <= new Date(t.distributed_at));
    const nth = (no) => 1 + before.filter((x) => (x.drawing_items || []).some((i) => normNo(i.drawing_no) === normNo(no))).length;
    const tools = isPosco() ? `<div class="list-tools">
        <button class="btn sm" data-list="reread">첨부 엑셀 다시 읽기</button>
        <label class="btn sm">엑셀 파일 선택<input type="file" accept=".xlsx,.xlsm,.xls" data-list="file" hidden></label>
        <button class="btn sm" data-act="edit">직접 입력·수정</button></div>` : '';
    const banner = ls === 'DONE'
      ? (t.list_source ? `<div class="hint list-src">도면목록 출처: ${esc(t.list_source)}</div>` : '')
      : `<div class="notice ${ls === 'PENDING' ? '' : 'warn'}"><b>${esc(LIST_LABEL[ls])}</b>${ls === 'PENDING'
          ? (isPosco() ? ' · 첨부 엑셀을 읽는 중입니다. 잠시 후 자동으로 정리됩니다.' : ' · 관리자가 도면목록을 정리하면 표시됩니다.')
          : (t.list_note ? ` · ${esc(t.list_note)}` : '')}</div>`;
    $('#dThread').innerHTML = `${banner}${tools}<div id="listPreview"></div>
      ${t.drawing_items.length ? `<table class="dwg-table"><thead><tr><th>도면번호</th><th>도면명</th><th>공종</th><th>비고</th></tr></thead><tbody>
        ${t.drawing_items.map((i) => { const n = nth(i.drawing_no);
          return `<tr><td>${esc(i.drawing_no)}${n > 1 ? ` <span class="nth" title="이 도면의 ${n}번째 배포">${n}회차</span>` : ''}</td><td>${esc(i.drawing_title || '-')}</td><td>${esc(i.discipline || '-')}</td><td>${esc(i.note || '')}</td></tr>`; }).join('')}</tbody></table>`
      : ''}
      ${t.note ? `<div class="note-box"><b>메일 본문 · 비고</b>\n${esc(t.note)}</div>` : ''}`;

    // 배포 정보 탭
    $('#tab-info').innerHTML = `
      <div class="info-section"><p class="info-label">배포 정보</p><dl class="kv">
        <dt>배포번호</dt><dd>${esc(t.dist_number)}</dd>
        <dt>배포일</dt><dd>${fmt(t.distributed_at)}</dd>
        <dt>배포자</dt><dd>${esc(userName(t.created_by))}</dd>
        <dt>도면목록</dt><dd>${t.drawing_items.length}매${t.list_source ? ` · ${esc(t.list_source)}` : ''}${ls !== 'DONE' ? ` · ${esc(LIST_LABEL[ls])}` : ''}</dd>
        <dt>관련 문서</dt><dd>${(t.related_docs || []).map((n) => {
          const d = S.docs.find((x) => x.doc_number === n || x.doc_key === n);
          return d ? `<button class="doc-link" data-open-doc="${d.id}">${esc(n)}</button>` : esc(n);
        }).join(', ') || '-'}</dd>
        <dt>등록경로</dt><dd>${t.source_channel === 'EMAIL' ? '이메일 자동등록' : '웹 직접등록'}</dd>
      </dl></div>
      <div class="info-section"><p class="info-label">원본 도면 (사내 SharePoint)</p>
        ${t.sharepoint_ref ? `<div class="sp-ref"><span>${esc(t.sharepoint_ref)}</span><button data-copy="${esc(t.sharepoint_ref)}">경로 복사</button></div>` : '<p class="hint">등록된 SharePoint 경로가 없습니다. (대용량첨부 링크는 기간이 지나면 만료됩니다)</p>'}</div>
      ${isPosco() ? `<div class="info-section"><p class="info-label">관리자 기능</p><div class="people">
        <button class="btn sm" data-act="edit">정보 · 도면 · 협력사 수정</button>
        ${isAdmin() ? '<button class="btn danger sm" data-act="delete">삭제</button>' : ''}</div></div>` : ''}`;

    // 수령 현황 탭
    const mine = myRcpt(t);
    $('#tab-reply').innerHTML = `${(t.drawing_recipients || []).map((r) => `<div class="rcpt-row">
        ${r.received_at ? '<span class="status st-Closed">수령</span>' : '<span class="status st-Issued">대기</span>'}
        <b>${esc(r.company_name)}</b>${r.received_name || r.received_by ? `<span class="hint">${esc(r.received_name || userName(r.received_by))}</span>` : ''}
        <span class="hint">받은 사람: ${esc(rcptContacts(r).map((c) => c.name || c.email).join(', ') || '연락처 없음')}</span>
        <small>${r.received_at ? `${fmt(r.received_at)}${r.received_via ? ` · ${{ WEB: 'PMIS 버튼', EMAIL: '메일 회신', MAIL_LINK: '메일 속 수령확인 버튼' }[r.received_via] || ''}` : ''}` : ''}</small>
        ${r.note ? `<div class="rcpt-note">${esc(r.note)}</div>` : ''}</div>`).join('') || '<p class="hint">배포 협력사가 없습니다.</p>'}
      ${canReceive() && mine && !mine.received_at ? `<form id="rcptForm" class="form-grid one" style="margin-top:18px">
        <label>수령 의견 (선택)<textarea name="note" placeholder="예: 수령했습니다. 현장 반영 예정"></textarea></label>
        <button class="btn primary" type="submit">수령확인</button>
        <p class="hint">배포 메일에 회신(전체회신)해도 자동으로 수령확인됩니다.</p></form>` : ''}
      ${isSuper() && (t.drawing_recipients || []).some((r) => !r.received_at) ? `<div class="remind-box"><button class="btn sm primary-line" id="remindBtn" type="button">미수령 ${(t.drawing_recipients || []).filter((r) => !r.received_at).length}곳에 수령확인 메일 다시 보내기</button>
        <p class="hint">[협력사 연락처]에 등록된 해당 회사 담당자 전원에게 [수령확인] 버튼 메일이 갑니다.</p></div>` : ''}`;
    $('#remindBtn')?.addEventListener('click', async (e) => {
      if (!confirm('수령하지 않은 협력사 담당자에게 수령확인 요청 메일을 다시 보낼까요?')) return;
      e.target.disabled = true;
      const j = await notifyServer({ transmittal_id: t.id, event: 'remind' });
      if (j) toast(`수령확인 요청 메일 ${j.recipients ?? 0}통을 보냈습니다.`);
      e.target.disabled = false;
    });
    $('#rcptForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const { error } = await db.rpc('confirm_drawing_receipt', { p_transmittal: t.id, p_note: e.target.note.value });
      if (error) return toast(friendlyError(error), true);
      toast('수령확인되었습니다.');
      notifyServer({ transmittal_id: t.id, event: 'receipt' });
      await loadAll(); refreshDwg();
    });

    renderFilesTab('transmittal_id', t.id);
    if (isPosco()) renderLogTab('transmittal_id', t.id);
  }

  /* ============================== 등록 / 수정 폼 ============================== */
  function nextNumber(prefix, list, field) {
    const y = new Date().getFullYear();
    const nums = list.map((d) => d[field]).filter((n) => n && n.startsWith(`${prefix}-${y}-`)).map((n) => +n.split('-')[2]);
    return `${prefix}-${y}-${String((nums.length ? Math.max(...nums) : 0) + 1).padStart(3, '0')}`;
  }

  function recipientPicker(doc) {
    const sel = new Set(doc?.assigned_users || []);
    return `<div class="full"><p class="info-label">열람 그룹 (수신·참조)</p><div class="checks">
      ${Object.keys(GROUPS).map((g) => `<label class="check-label big"><input type="checkbox" name="grp" value="${g}" ${(doc?.assigned_groups || manageCodes()).includes(g) ? 'checked' : ''} ${g === S.me.group_type ? 'disabled checked' : ''}>${GROUPS[g]}</label>`).join('')}</div></div>
      <div class="full"><p class="info-label">지정 인원 (알림 수신)</p><div class="pick">
      ${Object.keys(GROUPS).map((g) => {
        const us = activeUsers().filter((u) => u.group_type === g);
        return us.length ? `<div class="pick-group">${GROUPS[g]}</div>${us.map((u) => `<label><input type="checkbox" name="usr" value="${u.id}" data-g="${g}" ${sel.has(u.id) ? 'checked' : ''}>${esc(u.name)} · ${esc(u.company_name)}</label>`).join('')}` : '';
      }).join('')}</div></div>`;
  }

  const discOptions = () => [...new Set([...CFG.DISCIPLINES, ...S.docs.map((d) => d.discipline).filter(Boolean)])]
    .map((d) => `<option value="${esc(d)}">`).join('');

  function openDocForm(doc = null) {
    S.editing = { kind: 'doc', doc, images: [] };
    const types = ['RFI', 'FCR'].filter(can);
    const type = doc?.doc_type || types[0];
    $('#formTitle').textContent = doc ? '문서 정보 수정' : 'RFI / FCR 신규 등록';
    $('#formSubmit').textContent = doc ? '저장' : '등록';
    $('#formBody').innerHTML = `<div class="form-grid">
      <label>문서구분<select name="doc_type" ${doc ? 'disabled' : ''}>${types.map((t) => `<option value="${t}" ${t === type ? 'selected' : ''}>${t === 'RFI' ? 'RFI (기술질의서)' : 'FCR (설계변경요청서)'}</option>`).join('')}</select></label>
      <label>문서번호 <span class="hint" id="keyHint"></span><input name="doc_number" class="text-input" required value="${esc(doc?.doc_number || `서리풀북-${type}-공종-${kstDate().replace(/-/g, '').slice(2)}`)}" placeholder="서리풀북-RFI-건축-260625-01"></label>
      <label class="full">제목<input name="title" class="text-input" required value="${esc(doc?.title || '')}" placeholder="예: C1구간 지하층 코어 벽체 개구부 변경 요청"></label>
      <label>공종<input name="discipline" class="text-input" list="discList" value="${esc(doc?.discipline || '')}"><datalist id="discList">${discOptions()}</datalist></label>
      <label>작업구간 (쉼표 구분)<input name="zones" class="text-input" value="${esc((doc?.zones || []).join(', '))}" placeholder="C1, C2"></label>
      <label>발송일<input name="sent_at" type="date" class="text-input" value="${esc(doc?.sent_at || kstDate())}"></label>
      <label>회신기한 (기본: 발송일+${DUE_DAYS}일)<input name="due_date" type="date" class="text-input" value="${esc(doc?.due_date || kstDate(DUE_DAYS))}"></label>
      <label>최종 회신일 <span class="hint">${doc && (S.resp[doc.id] || []).length ? '업체별 회신 현황에서 자동 계산' : '과거 자료 입력용 · 메일 회신 시 자동 갱신'}</span><input name="replied_at" type="date" class="text-input" value="${esc(doc?.replied_at || '')}" ${doc && (S.resp[doc.id] || []).length ? 'disabled' : ''}></label>
      <div class="hint" id="daysHint" style="align-self:end;padding-bottom:10px"></div>
      <label>관련도면<input name="drawing_refs" class="text-input" value="${esc(doc?.drawing_refs || '')}" placeholder="S-102, S-105"></label>
      <label class="full">사내 SharePoint 경로<input name="sharepoint_ref" class="text-input" value="${esc(doc?.sharepoint_ref || '')}" placeholder="BIM주간회의자료/FCR_008"></label>
      <label class="full">내용요약<textarea name="content" required>${esc(doc?.content || '')}</textarea></label>
      <div class="full"><p class="info-label">이미지 첨부 <span class="hint">사진·캡처 선택, 또는 내용요약 칸에 붙여넣기(Ctrl+V)${doc ? ' · 기존 이미지는 상세 화면에서 관리' : ''}</span></p>
        <div class="img-pend" id="imgPend"></div>
        <label class="btn sm">이미지 선택<input type="file" id="formImgs" accept="image/*" multiple hidden></label></div>
      ${recipientPicker(doc)}
      <p class="hint full">웹 등록은 사내 결재 완료 건만 진행하세요. 일반적으로는 결재 후 메일 발송(참조: ${esc(CFG.INBOUND_ADDRESS)})으로 자동 등록됩니다.</p></div>`;
    const typeSel = $('#formBody [name=doc_type]'); const numIn = $('#formBody [name=doc_number]');
    const sentIn = $('#formBody [name=sent_at]'); const dueIn = $('#formBody [name=due_date]'); const repIn = $('#formBody [name=replied_at]');
    const addDays = (d, n) => new Date(new Date(`${d}T00:00:00+09:00`).getTime() + n * 86400000 + 9 * 3600e3).toISOString().slice(0, 10);
    let prevSent = sentIn.value;
    const showDays = () => { const n = daysBetween(sentIn.value, repIn.value); $('#daysHint').textContent = n === null ? '' : `회신 소요 ${n}일${dueIn.value && repIn.value > dueIn.value ? ' (기한초과)' : ''}`; };
    sentIn.addEventListener('change', () => {
      if (!dueIn.value || dueIn.value === addDays(prevSent, DUE_DAYS)) dueIn.value = addDays(sentIn.value, DUE_DAYS);   // 기본 기한이면 함께 이동
      prevSent = sentIn.value; showDays();
    });
    [dueIn, repIn].forEach((x) => x.addEventListener('change', showDays)); showDays();
    const showKey = () => { const r = parseDocRef(numIn.value); $('#keyHint').textContent = r ? `→ ${r.key}${r.type !== typeSel.value ? ' (구분 불일치)' : ''}` : '→ 인식 불가'; };
    numIn.addEventListener('input', showKey); showKey();
    typeSel.addEventListener('change', () => { if (!doc) numIn.value = numIn.value.replace(/(RFI|FCR)/i, typeSel.value); showKey(); });
    // 이미지: 선택 / 내용칸에 붙여넣기 → 저장할 때 함께 업로드
    const pendUrls = [];
    const showPend = () => {
      pendUrls.splice(0).forEach((u) => URL.revokeObjectURL(u));
      $('#imgPend').innerHTML = S.editing.images.map((f, i) => { const u = URL.createObjectURL(f); pendUrls.push(u);
        return `<figure class="img-thumb small"><div class="img-frame"><img src="${u}" alt=""></div><figcaption>${esc(f.name)}</figcaption><button type="button" class="img-del" data-pend="${i}">×</button></figure>`; }).join('');
    };
    const addPend = (list) => { const imgs = imagesFrom(list).map((f, i) => pastedName(f, S.editing.images.length + i)); if (imgs.length) { S.editing.images.push(...imgs); showPend(); } return imgs.length; };
    $('#formImgs').addEventListener('change', (e) => { addPend(e.target.files); e.target.value = ''; });
    $('#formBody [name=content]').addEventListener('paste', (e) => {
      const n = addPend(e.clipboardData?.files);
      if (n && !(e.clipboardData.getData('text/plain') || '').trim()) e.preventDefault();
      if (n) toast(`이미지 ${n}장을 첨부 목록에 넣었습니다.`);
    });
    $('#imgPend').addEventListener('click', (e) => { const b = e.target.closest('[data-pend]'); if (b) { S.editing.images.splice(Number(b.dataset.pend), 1); showPend(); } });
    $('#formDialog').showModal();
  }

  // 배포번호 자동: DWG-YYMMDD-NN (배포일 기준)
  function nextDistNumber(dateStr) {
    const d = dateStr.replace(/-/g, '').slice(2);
    const max = S.dwg.map((x) => String(x.dist_number)).filter((n) => n.startsWith(`DWG-${d}-`))
      .reduce((m, n) => Math.max(m, Number(n.split('-')[2]) || 0), 0);
    return `DWG-${d}-${String(max + 1).padStart(2, '0')}`;
  }
  const kstDayOf = (ts) => new Date(new Date(ts).getTime() + 9 * 3600e3).toISOString().slice(0, 10);

  function openDwgForm(t = null) {
    S.editing = { kind: 'dwg', t };
    $('#formTitle').textContent = t ? '도면배포 수정' : '도면배포 등록 (메일로 못 보낸 건)';
    $('#formSubmit').textContent = t ? '저장' : '배포 등록';
    const lines = (t?.drawing_items || []).map((i) => [i.drawing_no, i.drawing_title || '', i.discipline || '', i.note || ''].join(' | ')).join('\n');
    const companies = (t?.drawing_recipients || []).map((r) => r.company_name);
    const selected = S.contacts.filter((c) => c.is_active && companies.includes(c.company_name)).map((c) => c.id);
    const day = t ? kstDayOf(t.distributed_at) : kstDate();
    $('#formBody').innerHTML = `<div class="form-grid">
      <label>배포일 (메일 발송일)<input name="distributed_at" type="date" class="text-input" required value="${esc(day)}"></label>
      <label>배포번호 <span class="hint">자동</span><input name="dist_number" class="text-input" readonly value="${esc(t?.dist_number || nextDistNumber(day))}"></label>
      <label class="full">제목<input name="title" class="text-input" required value="${esc(t?.title || '')}" placeholder="예: 지하층 구조도면 개정 배포"></label>
      <label class="full">관련 문서 (쉼표 구분)<input name="related_docs" class="text-input" value="${esc((t?.related_docs || []).join(', '))}" placeholder="FCR-260825, RFI-260831-01"></label>
      <div class="full"><p class="info-label">도면 목록 <span class="hint">한 줄에 한 장: 도면번호 | 도면명 | 공종 | 비고 · 엑셀에서 복사해 붙여넣어도 됩니다</span></p>
        <label class="btn sm" style="margin-bottom:8px">도면배포이력 엑셀로 채우기<input type="file" id="dwgFormXlsx" accept=".xlsx,.xlsm,.xls" hidden></label>
        <textarea name="drawings" placeholder="S21-006 | 1층 구조평면도 | 구조 | 슬래브 개구부 변경&#10;S21-007 | 2층 구조평면도 | 구조">${esc(lines)}</textarea></div>
      <label class="full">사내 SharePoint 경로 (도면 원본 보관 위치)<input name="sharepoint_ref" class="text-input" value="${esc(t?.sharepoint_ref || '')}"></label>
      <label class="full">비고<textarea name="note">${esc(t?.note || '')}</textarea></label>
      <div class="full"><p class="info-label">배포 협력사 <span class="hint">선택한 담당자의 회사가 수령 대상 · 목록은 [협력사 연락처] 메뉴에서 관리</span></p>${contactPicker(selected)}
        <label class="check-label" style="margin-top:8px"><input type="checkbox" id="dwgMailChk" checked>새로 추가된 협력사 담당자에게 [수령확인] 요청 메일 보내기</label></div>
      ${t ? '<p class="hint full">이미 수령확인된 협력사 기록은 유지됩니다. 협력사를 해제하면 해당 회사 수령 기록이 삭제됩니다.</p>' : '<p class="hint full">평소에는 제목에 [DWG] 를 넣은 메일(참조: ' + esc(CFG.INBOUND_ADDRESS) + ')로 자동 등록됩니다.</p>'}</div>`;
    const dayIn = $('#formBody [name=distributed_at]'); const noIn = $('#formBody [name=dist_number]');
    if (!t) dayIn.addEventListener('change', () => { if (dayIn.value) noIn.value = nextDistNumber(dayIn.value); });
    $('#dwgFormXlsx').addEventListener('change', async (e) => {
      const f = e.target.files[0]; if (!f) return;
      try {
        const res = await readDistExcel(null, f);
        if (res.status !== 'DONE') return toast(res.note, true);
        $('#formBody [name=drawings]').value = res.items.map((i) => [i.drawing_no, i.drawing_title || '', i.discipline || '', i.note || ''].join(' | ')).join('\n');
        S.editing.listSource = res.source;
        toast(`${res.source}: 도면 ${res.items.length}매를 채웠습니다.`);
      } catch (err) { toast(friendlyError(err), true); }
      e.target.value = '';
    });
    $('#formDialog').showModal();
  }

  // "도면번호 | 도면명 | 공종 | 비고" (구분: | 또는 탭 — 엑셀 복사·붙여넣기)
  function parseDrawingLines(text = '') {
    const seen = new Set();
    return text.split('\n').map((l) => l.replace(/\r/g, '')).filter((l) => l.trim()).map((l) => {
      let parts = l.split(/\s*[|\t]\s*/); if (parts.length === 1) parts = l.split(/\s{2,}/);
      const [no = '', title = '', disc = '', note = ''] = parts.map((x) => x.trim());
      return { drawing_no: no, drawing_title: title || null, discipline: disc || null, note: note || null };
    }).filter((d) => d.drawing_no && !seen.has(normNo(d.drawing_no)) && seen.add(normNo(d.drawing_no)))
      .map((d, i) => ({ seq: i + 1, ...d }));
  }

  $('#newDocBtn').addEventListener('click', () => (isDwgView() ? openDwgForm() : openDocForm()));
  $$('[data-close]').forEach((b) => b.addEventListener('click', () => b.closest('dialog').close()));

  $('#docForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = $('#formSubmit'); btn.disabled = true;
    try {
      if (S.editing.kind === 'dwg') await saveDwg(); else await saveDoc();
    } catch (err) { toast(friendlyError(err), true); } finally { btn.disabled = false; }
  });

  const fv = (n) => $(`#formBody [name=${n}]`)?.value.trim();
  const splitList = (v) => (v || '').split(/[,\s/]+/).map((z) => z.trim()).filter(Boolean);

  async function saveDoc() {
    const { doc } = S.editing; const f = $('#formBody');
    const type = doc?.doc_type || fv('doc_type');
    const groups = new Set([...manageCodes(), S.me.group_type, ...$$('input[name=grp]:checked', f).map((i) => i.value)]);
    $$('input[name=usr]:checked', f).forEach((i) => groups.add(i.dataset.g));
    const row = {
      doc_number: fv('doc_number'), title: fv('title'), discipline: fv('discipline') || null,
      zones: splitList(fv('zones')), due_date: fv('due_date') || null, drawing_refs: fv('drawing_refs') || null,
      sent_at: fv('sent_at') || null,
      ...($('#formBody [name=replied_at]').disabled ? {} : { replied_at: fv('replied_at') || null }),
      sharepoint_ref: fv('sharepoint_ref') || null, content: fv('content'),
      assigned_users: [...new Set([doc ? doc.created_by : S.me.id, ...$$('input[name=usr]:checked', f).map((i) => i.value)].filter(Boolean))],
      assigned_groups: [...groups],
    };
    if (row.replied_at && row.sent_at && row.replied_at < row.sent_at) throw new Error('최종 회신일이 발송일보다 빠릅니다.');
    if (doc && row.doc_number === doc.doc_number) {
      delete row.doc_key;                       // 번호를 안 바꿨으면 기존 기준 유지 (예전 형식 번호 포함)
    } else {
      const ref = parseDocRef(row.doc_number);
      if (!ref) throw new Error('문서번호를 인식할 수 없습니다. 예: 서리풀북-RFI-건축-260625-01');
      if (ref.type !== type) throw new Error(`문서번호의 구분(${ref.type})과 문서구분(${type})이 다릅니다.`);
      row.doc_key = ref.key;
      if (!row.discipline && ref.disc) row.discipline = ref.disc;
    }
    let saved;
    if (doc) {
      const { data, error } = await db.from('documents').update(row).eq('id', doc.id).select().single();
      if (error) throw error; saved = data;
    } else {
      Object.assign(row, { doc_type: type, created_by: S.me.id, source_channel: 'WEB', status: type === 'RFI' ? 'Issued' : 'CM_Review' });
      const { data, error } = await db.from('documents').insert(row).select().single();
      if (error) throw error; saved = data;
      notifyServer({ document_id: saved.id });
    }
    const imgs = S.editing.images || [];
    $('#formDialog').close(); toast(doc ? '저장되었습니다.' : '등록되었습니다.');
    if (imgs.length) await uploadCore('document_id', saved.id, imgs);
    await loadAll(); openDetail(saved.id); if (imgs.length) loadUsage();
  }

  async function saveDwg() {
    const { t } = S.editing; const f = $('#formBody');
    const items = parseDrawingLines(fv('drawings'));
    const picked = $$('input[name=dwgct]:checked', f);
    const companies = [...new Set(picked.map((i) => i.dataset.co))];
    const pickedContacts = (co) => picked.filter((i) => i.dataset.co === co).map((i) => S.contacts.find((c) => c.id === i.value))
      .filter(Boolean).map((c) => ({ id: c.id, name: c.name || '', email: c.email }));
    const day = fv('distributed_at');
    if (!day) throw new Error('배포일을 입력하세요.');
    const keepTime = t && kstDayOf(t.distributed_at) === day;
    const row = {
      title: fv('title'),
      distributed_at: keepTime ? t.distributed_at : new Date(`${day}T09:00:00+09:00`).toISOString(),
      related_docs: [...new Set((fv('related_docs') || '').split(/[,\s]+/).map((x) => x.trim()).filter(Boolean))],
      sharepoint_ref: fv('sharepoint_ref') || null, note: fv('note') || null,
      assigned_users: [...new Set([t ? t.created_by : S.me.id, ...(t?.assigned_users || [])].filter(Boolean))],
      ...(items.length
        ? { list_status: 'DONE', list_note: null, list_source: S.editing.listSource || (t && t.list_status === 'DONE' && t.list_source) || '직접 입력' }
        : { list_status: t && t.list_status === 'PENDING' ? 'PENDING' : 'NOFILE', list_note: '도면목록이 비어 있습니다.' }),
    };
    let id = t?.id; let newCompanies = companies;
    if (t) {
      const { error } = await db.from('drawing_transmittals').update(row).eq('id', t.id);
      if (error) throw error;
      const del = await db.from('drawing_items').delete().eq('transmittal_id', t.id);
      if (del.error) throw del.error;
      const had = (t.drawing_recipients || []).map((r) => r.company_name);
      const removed = had.filter((c) => !companies.includes(c));
      newCompanies = companies.filter((c) => !had.includes(c));
      if (removed.length) await db.from('drawing_recipients').delete().eq('transmittal_id', t.id).in('company_name', removed);
      // 기존 회사: 새로 고른 담당자를 받은 사람 목록에 추가
      for (const r0 of (t.drawing_recipients || []).filter((x) => companies.includes(x.company_name))) {
        const have = new Set((r0.contacts || []).map((c) => c.email));
        const more = pickedContacts(r0.company_name).filter((c) => !have.has(c.email));
        if (more.length) await db.from('drawing_recipients').update({ contacts: [...(r0.contacts || []), ...more] }).eq('id', r0.id);
      }
    } else {
      const { data, error } = await db.from('drawing_transmittals').insert({
        ...row, dist_number: nextDistNumber(day), created_by: S.me.id, source_channel: 'WEB',
      }).select().single();
      if (error) throw (/duplicate|23505/.test(error.message || '') ? new Error('같은 배포번호가 이미 있습니다. 새로고침 후 다시 등록하세요.') : error);
      id = data.id;
    }
    let r;
    if (items.length) {
      r = await db.from('drawing_items').insert(items.map((i) => ({ ...i, transmittal_id: id })));
      if (r.error) throw r.error;
    }
    if (newCompanies.length) {
      r = await db.from('drawing_recipients').insert(newCompanies.map((c) => ({ transmittal_id: id, company_name: c, contacts: pickedContacts(c) })));
      if (r.error) throw r.error;
    }
    if (newCompanies.length) {
      const ids = picked.filter((i) => newCompanies.includes(i.dataset.co)).map((i) => i.value);
      if ($('#dwgMailChk')?.checked) notifyServer({ transmittal_id: id, event: t ? 'redistribute' : 'distribute', contact_ids: ids })
        .then((j) => { if (j) toast(`수령확인 요청 메일 ${j.recipients ?? 0}통을 보냈습니다.`); });
    }
    $('#formDialog').close(); toast(t ? '저장되었습니다.' : '배포 등록되었습니다.');
    await loadAll(); openDwg(id);
  }

  /* ============================== 사용자 관리 (표에서 바로 편집) ============================== */
  let USERS = [];
  let AUTH_STATUS = {};   // user_id → 마지막 로그인
  const MENU_SHORT = { RFI: 'RFI', FCR: 'FCR', DWG: '도면배포' };
  async function loadUsers() {
    const { data, error } = await db.from('users').select('*').is('deleted_at', null)
      .order('group_type').order('company_name').order('name');
    if (error) return toast(friendlyError(error), true);
    USERS = data;
    const st = await db.rpc('admin_auth_status');
    AUTH_STATUS = Object.fromEntries((st.data || []).filter((r) => r.last_sign_in_at).map((r) => [r.user_id, r.last_sign_in_at]));
    renderUsers();
  }

  // 이 행을 내가 수정할 수 있는지: 최고관리자는 전부(본인 등급·활성 제외), 관리자는 일반사용자 + 본인
  const canEditRow = (u) => isSuper() || u.role === 'user' || u.id === S.me.id;
  const canDeleteRow = (u) => isAdmin() && u.role !== 'super' && u.id !== S.me.id && (isSuper() || u.role === 'user');

  function userRow(u) {
    const ed = canEditRow(u); const dis = ed ? '' : 'disabled';
    const menus = u.role === 'super' ? ['RFI', 'FCR', 'DWG'] : (u.menu_perms || []);
    const roleCell = u.role === 'super' ? '<span class="tag blue">최고관리자</span>'
      : `<select name="role" ${isSuper() ? '' : 'disabled'} title="${isSuper() ? '' : '관리자 지정은 최고관리자만 가능합니다'}">
          <option value="user" ${u.role === 'user' ? 'selected' : ''}>일반사용자</option>
          <option value="admin" ${u.role === 'admin' ? 'selected' : ''}>관리자</option></select>`;
    const self = u.id === S.me.id;
    return `<tr data-uid="${u.id}" class="${u.is_active ? '' : 'inactive'}">
      <td><input class="cell" name="name" value="${esc(u.name)}" ${dis} required></td>
      <td><input class="cell" name="email" type="email" value="${esc(u.email)}" ${dis} required></td>
      <td><input class="cell" name="company_name" value="${esc(u.company_name)}" ${dis} required></td>
      <td><select name="group_type" ${dis}>${Object.entries(GROUPS).map(([k, v]) => `<option value="${k}" ${k === u.group_type ? 'selected' : ''}>${v}</option>`).join('')}</select></td>
      <td>${roleCell}</td>
      <td><input class="cell" name="phone_number" value="${esc(u.phone_number || '')}" ${dis} placeholder="010-"></td>
      ${['RFI', 'FCR'].map((m) => `<td class="c"><input type="checkbox" name="menu" value="${m}" ${menus.includes(m) ? 'checked' : ''} ${ed && u.role !== 'super' ? '' : 'disabled'}></td>`).join('')}
      <td class="c"><input type="checkbox" name="notify_email" ${u.notify_email ? 'checked' : ''} ${dis}></td>
      <td class="c"><input type="checkbox" name="is_active" ${u.is_active ? 'checked' : ''} ${ed && !self && u.role !== 'super' ? '' : 'disabled'}></td>
      <td class="status-cell">${AUTH_STATUS[u.id] ? `<span class="tag green" title="마지막 로그인 ${fmt(AUTH_STATUS[u.id])}">사용중</span>`
        : u.invited_at ? `<span class="tag orange" title="초대 ${fmt(u.invited_at)}">초대됨</span>` : '<span class="tag">미초대</span>'}
        ${ed && u.is_active ? `<button class="btn sm" data-invite>${AUTH_STATUS[u.id] ? '재설정 메일' : '초대 메일'}</button>` : ''}</td>
      <td class="c">${canDeleteRow(u) ? '<button class="btn danger sm" data-del>삭제</button>' : ''}</td></tr>`;
  }

  function newRow() {
    const g = Object.keys(GROUPS).slice(-1)[0];
    return `<tr class="new-row" id="newUserRow">
      <td><input class="cell" name="name" placeholder="이름"></td>
      <td><input class="cell" name="email" type="email" placeholder="이메일"></td>
      <td><input class="cell" name="company_name" placeholder="회사명 (협력사는 정확히 동일하게)"></td>
      <td><select name="group_type">${Object.entries(GROUPS).map(([k, v]) => `<option value="${k}" ${k === g ? 'selected' : ''}>${v}</option>`).join('')}</select></td>
      <td><select name="role" ${isSuper() ? '' : 'disabled'}><option value="user">일반사용자</option><option value="admin">관리자</option></select></td>
      <td><input class="cell" name="phone_number" placeholder="010-"></td>
      ${['RFI', 'FCR'].map((m) => `<td class="c"><input type="checkbox" name="menu" value="${m}" ${(DEFAULT_MENUS[g] || []).includes(m) ? 'checked' : ''}></td>`).join('')}
      <td class="c"><input type="checkbox" name="notify_email" checked></td>
      <td class="c"><input type="checkbox" name="is_active" checked></td>
      <td colspan="2"><button class="btn primary sm" data-add>추가</button></td></tr>`;
  }

  function renderUsers() {
    const g = $('#uGroup').value; const q = $('#uSearch').value.trim().toLowerCase();
    const list = USERS.filter((u) => (!g || u.group_type === g) && (!q || `${u.name} ${u.company_name} ${u.email}`.toLowerCase().includes(q)));
    $('#usersTable').innerHTML = `<div class="user-grid-wrap"><table class="user-grid"><thead><tr>
      <th>이름</th><th>이메일</th><th>회사</th><th>그룹</th><th>권한등급</th><th>휴대전화</th>
      ${['RFI', 'FCR'].map((m) => `<th class="c">${MENU_SHORT[m]}</th>`).join('')}
      <th class="c">메일알림</th><th class="c">활성</th><th>초대·사용</th><th class="c">삭제</th></tr></thead>
      <tbody>${list.map(userRow).join('')}${newRow()}</tbody></table></div>
      <p class="hint pad-x">칸을 고치면 바로 저장됩니다. 그룹을 바꾸면 메뉴 권한이 그룹 기본값으로 바뀝니다. 그룹별 권한은 [그룹·권한 관리]에서 정합니다. 관리자 지정은 최고관리자만 할 수 있습니다.</p>`;
  }
  $('#uGroup').addEventListener('change', renderUsers);
  $('#uSearch').addEventListener('input', debounce(renderUsers, 150));
  $('#addUserBtn').addEventListener('click', () => { const r = $('#newUserRow'); r?.scrollIntoView({ behavior: 'smooth', block: 'center' }); r?.querySelector('[name=name]').focus(); });

  function flash(tr, ok) { tr.classList.remove('saved', 'failed'); void tr.offsetWidth; tr.classList.add(ok ? 'saved' : 'failed'); }
  const rowMenus = (tr) => $$('input[name=menu]:checked', tr).map((i) => i.value);

  // 칸 하나 바뀔 때마다 저장
  $('#usersTable').addEventListener('change', async (e) => {
    const el = e.target; const tr = el.closest('tr');
    if (!tr) return;
    if (tr.id === 'newUserRow') {
      if (el.name === 'group_type') $$('input[name=menu]', tr).forEach((i) => { i.checked = (DEFAULT_MENUS[el.value] || []).includes(i.value); });
      return;
    }
    const u = USERS.find((x) => x.id === tr.dataset.uid); if (!u) return;
    let patch = {};
    if (el.name === 'menu') patch.menu_perms = rowMenus(tr);
    else if (el.type === 'checkbox') patch[el.name] = el.checked;
    else if (el.name === 'group_type') {
      patch = { group_type: el.value, menu_perms: DEFAULT_MENUS[el.value] };
    } else {
      const v = el.value.trim();
      if (['name', 'email', 'company_name'].includes(el.name) && !v) { el.value = u[el.name]; return toast('비울 수 없는 칸입니다.', true); }
      if (el.name === 'email' && u.auth_user_id && !confirm('이미 가입한 사용자의 이메일을 바꾸면 메일 자동등록 기준 주소가 바뀝니다. 로그인 이메일은 그대로입니다. 계속할까요?')) { el.value = u.email; return; }
      patch[el.name] = el.name === 'email' ? v.toLowerCase() : (v || null);
    }
    if (el.name === 'role' && el.value === 'admin' && !confirm(`${u.name} 님을 관리자로 지정할까요?\n관리자는 RFI·FCR·도면배포 등록·상태변경·삭제와 사용자 추가·수정·삭제를 할 수 있습니다.`)) { el.value = u.role; return; }
    const { data, error } = await db.from('users').update(patch).eq('id', u.id).select().single();
    if (error) { toast(friendlyError(error), true); flash(tr, false); tr.outerHTML = userRow(u); return; }
    Object.assign(u, data);
    if (patch.group_type || patch.role || 'is_active' in patch) tr.outerHTML = userRow(u);
    else flash(tr, true);
    if (u.id === S.me.id) { const { data: me } = await db.rpc('my_profile'); if (me?.[0]) applyProfile(me[0]); }
    loadAll();
  });

  $('#usersTable').addEventListener('click', async (e) => {
    const tr = e.target.closest('tr'); if (!tr) return;
    if (e.target.closest('[data-add]')) {
      const v = (n) => tr.querySelector(`[name=${n}]`);
      const row = {
        name: v('name').value.trim(), email: v('email').value.trim().toLowerCase(), company_name: v('company_name').value.trim(),
        group_type: v('group_type').value, role: v('role').value, phone_number: v('phone_number').value.trim() || null,
        menu_perms: rowMenus(tr), notify_email: v('notify_email').checked, is_active: v('is_active').checked,
      };
      if (!row.name || !row.email || !row.company_name) return toast('이름·이메일·회사명을 입력하세요.', true);
      const btn = e.target.closest('[data-add]'); btn.disabled = true;
      const { data: added, error } = await db.from('users').insert(row).select().single();
      if (error) { btn.disabled = false; return toast(/duplicate/i.test(error.message) ? '이미 등록된 이메일입니다.' : friendlyError(error), true); }
      if (row.is_active) {
        try { await inviteServer(added.id); toast(`${row.name} 님을 추가하고 초대 메일을 보냈습니다.`); }
        catch (err) { toast(`추가는 됐지만 초대 메일 발송 실패: ${err.message} — [초대 메일] 버튼으로 다시 보내세요.`, true); }
      } else toast(`${row.name} 님을 추가했습니다. (비활성이라 초대 메일은 보내지 않았습니다)`);
      await loadUsers(); loadAll();
      return;
    }
    const inv = e.target.closest('[data-invite]');
    if (inv) {
      const u = USERS.find((x) => x.id === tr.dataset.uid); if (!u) return;
      const signed = !!AUTH_STATUS[u.id];
      if (!confirm(`${u.name} 님(${u.email})에게 ${signed ? '비밀번호 재설정' : '초대'} 메일을 보낼까요?`)) return;
      inv.disabled = true;
      try { await inviteServer(u.id); toast(`${u.name} 님에게 ${signed ? '비밀번호 재설정' : '초대'} 메일을 보냈습니다.`); await loadUsers(); }
      catch (err) { toast(`발송 실패: ${err.message}`, true); inv.disabled = false; }
      return;
    }
    if (e.target.closest('[data-del]')) {
      const u = USERS.find((x) => x.id === tr.dataset.uid); if (!u) return;
      if (!confirm(`${u.name} (${u.company_name}) 사용자를 삭제할까요?\n\n· 로그인 계정이 삭제되고 목록에서 사라집니다.\n· 과거 RFI/FCR 이력의 작성자 이름은 남습니다.\n· 되돌릴 수 없습니다. 다시 쓰려면 새로 추가해야 합니다.`)) return;
      const { error } = await db.rpc('admin_delete_user', { p_id: u.id });
      if (error) return toast(friendlyError(error), true);
      toast(`${u.name} 님을 삭제했습니다.`);
      await loadUsers(); loadAll();
    }
  });

  /* ============================== 그룹·권한 관리 ============================== */
  let GCOUNT = {};
  async function loadGroupsView() {
    await loadGroups();
    const { data } = await db.from('users').select('group_type').is('deleted_at', null);
    GCOUNT = {}; (data || []).forEach((u) => { GCOUNT[u.group_type] = (GCOUNT[u.group_type] || 0) + 1; });
    renderGroups();
  }

  const chk = (name, value, on, dis = '') => `<td class="c"><input type="checkbox" name="${name}" ${value ? `value="${value}"` : ''} ${on ? 'checked' : ''} ${dis}></td>`;
  const opt = (map, cur) => Object.entries(map).map(([k, v]) => `<option value="${k}" ${k === cur ? 'selected' : ''}>${v}</option>`).join('');

  function groupRow(g) {
    const n = GCOUNT[g.code] || 0;
    return `<tr data-code="${g.code}">
      <td><input class="cell num" name="sort" type="number" value="${g.sort}"></td>
      <td><input class="cell" name="name" value="${esc(g.name)}" required></td>
      <td><select name="color" class="color-${g.color}">${opt(COLORS, g.color)}</select></td>
      ${['RFI', 'FCR'].map((m) => chk('menu', m, (g.default_menus || []).includes(m))).join('')}
      <td><select name="rfi_scope">${opt(RFI_SCOPE, g.rfi_scope)}</select></td>
      <td hidden><select name="dwg_scope">${opt(DWG_SCOPE, g.dwg_scope)}</select></td>
      <td hidden><input type="checkbox" name="can_receive_dwg" ${g.can_receive_dwg ? 'checked' : ''}></td>
      <td class="c">${n}명</td>
      <td class="c"><button class="btn sm" data-apply ${n ? '' : 'disabled'} title="이 그룹 사용자들의 메뉴 권한을 기본 메뉴로 덮어씀">적용</button></td>
      <td class="c"><button class="btn danger sm" data-gdel ${n ? 'disabled title="소속 사용자가 있어 삭제할 수 없습니다"' : ''}>삭제</button></td></tr>`;
  }

  function newGroupRow() {
    return `<tr class="new-row" id="newGroupRow">
      <td><input class="cell num" name="sort" type="number" value="${(Object.values(GRP).reduce((m, g) => Math.max(m, g.sort), 0) || 0) + 10}"></td>
      <td><input class="cell" name="name" placeholder="새 그룹명 (예: BIM 수행사)"></td>
      <td><select name="color">${opt(COLORS, 'gray')}</select></td>
      ${['RFI', 'FCR'].map((m) => chk('menu', m, m === 'FCR')).join('')}
      <td><select name="rfi_scope">${opt(RFI_SCOPE, 'assigned')}</select></td>
      <td hidden><select name="dwg_scope">${opt(DWG_SCOPE, 'company')}</select></td>
      <td hidden><input type="checkbox" name="can_receive_dwg"></td>
      <td colspan="3" class="c"><button class="btn primary sm" data-gadd>그룹 추가</button></td></tr>`;
  }

  function renderGroups() {
    $('#groupsTable').innerHTML = `<div class="user-grid-wrap"><table class="user-grid group-grid"><thead>
      <tr><th rowspan="2">순서</th><th rowspan="2">그룹명</th><th rowspan="2">색상</th><th colspan="2" class="c grp-h">기본 메뉴</th>
        <th rowspan="2">RFI 열람</th>
        <th rowspan="2" class="c">인원</th><th rowspan="2" class="c">메뉴<br>일괄적용</th><th rowspan="2" class="c">삭제</th></tr>
      <tr><th class="c">RFI</th><th class="c">FCR</th></tr>
      </thead><tbody>${Object.values(GRP).map(groupRow).join('')}${newGroupRow()}</tbody></table></div>`;
  }

  const groupPatch = (tr, el) => {
    if (el.name === 'menu') return { default_menus: $$('input[name=menu]:checked', tr).map((i) => i.value) };
    if (el.type === 'checkbox') return { [el.name]: el.checked };
    if (el.name === 'sort') return { sort: parseInt(el.value, 10) || 0 };
    return { [el.name]: el.value.trim() };
  };

  $('#groupsTable').addEventListener('change', async (e) => {
    const el = e.target; const tr = el.closest('tr'); if (!tr || tr.id === 'newGroupRow') return;
    const g = GRP[tr.dataset.code]; if (!g) return;
    const patch = groupPatch(tr, el);
    if (el.name === 'name' && !patch.name) { el.value = g.name; return toast('그룹명을 입력하세요.', true); }
    const { data, error } = await db.from('groups').update(patch).eq('code', g.code).select().single();
    if (error) { toast(friendlyError(error), true); flash(tr, false); tr.outerHTML = groupRow(g); return; }
    GRP[g.code] = data; GROUPS[g.code] = data.name; GROUP_COLOR[g.code] = data.color; DEFAULT_MENUS[g.code] = data.default_menus;
    const row = $(`tr[data-code="${g.code}"]`); row.outerHTML = groupRow(data); flash($(`tr[data-code="${g.code}"]`), true);
    if (g.code === S.me.group_type) loadAll();
  });

  $('#groupsTable').addEventListener('click', async (e) => {
    const tr = e.target.closest('tr'); if (!tr) return;
    if (e.target.closest('[data-gadd]')) {
      const v = (n) => tr.querySelector(`[name=${n}]`);
      const row = {
        code: `g_${Date.now().toString(36)}`, name: v('name').value.trim(), color: v('color').value, sort: parseInt(v('sort').value, 10) || 100,
        default_menus: $$('input[name=menu]:checked', tr).map((i) => i.value), rfi_scope: v('rfi_scope').value, dwg_scope: v('dwg_scope').value,
        can_receive_dwg: v('can_receive_dwg').checked,
      };
      if (!row.name) return toast('그룹명을 입력하세요.', true);
      const { error } = await db.from('groups').insert(row);
      if (error) return toast(/duplicate|unique/i.test(error.message) ? '같은 이름의 그룹이 있습니다.' : friendlyError(error), true);
      toast(`[${row.name}] 그룹을 추가했습니다. 사용자 관리에서 이 그룹을 고를 수 있습니다.`);
      return loadGroupsView();
    }
    const g = GRP[tr.dataset.code]; if (!g) return;
    if (e.target.closest('[data-apply]')) {
      if (!confirm(`[${g.name}] 소속 사용자들의 메뉴 권한을 기본 메뉴(${(g.default_menus || []).map((m) => MENUS[m]).join(', ') || '없음'})로 바꿀까요?\n개별로 조정한 메뉴 권한은 덮어씌워집니다.`)) return;
      const { data, error } = await db.rpc('apply_group_defaults', { p_code: g.code });
      if (error) return toast(friendlyError(error), true);
      toast(`${data}명에게 적용했습니다.`); return;
    }
    if (e.target.closest('[data-gdel]')) {
      if (!confirm(`[${g.name}] 그룹을 삭제할까요?`)) return;
      const { error } = await db.from('groups').delete().eq('code', g.code);
      if (error) return toast(/foreign key/i.test(error.message) ? '소속 사용자가 있어 삭제할 수 없습니다.' : friendlyError(error), true);
      toast('삭제했습니다.'); loadGroupsView();
    }
  });

  /* ============================== 협력사 연락처 (도면배포용 · 최고관리자 전용) ============================== */
  const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
  async function loadContacts() {
    const { data, error } = await db.from('dwg_contacts').select('*').order('company_name').order('name');
    if (error) return toast(friendlyError(error), true);
    S.contacts = data || [];
    if (S.view === 'contacts') renderContacts();
  }
  function contactRow(c) {
    return `<tr data-id="${c.id}" class="${c.is_active ? '' : 'inactive'}">
      <td><input class="cell" name="company_name" value="${esc(c.company_name)}" list="coList" required></td>
      <td><input class="cell" name="name" value="${esc(c.name || '')}"></td>
      <td><input class="cell" name="email" type="email" value="${esc(c.email)}" required></td>
      <td><input class="cell" name="phone" value="${esc(c.phone || '')}"></td>
      <td><input class="cell" name="note" value="${esc(c.note || '')}"></td>
      <td class="c"><input type="checkbox" name="is_active" ${c.is_active ? 'checked' : ''}></td>
      <td class="c"><button class="btn danger sm" data-cdel>삭제</button></td></tr>`;
  }
  function renderContacts() {
    const q = ($('#cSearch').value || '').trim().toLowerCase(); const co = $('#cCompany').value;
    const cos = [...new Set(S.contacts.map((c) => c.company_name))].sort((a, b) => a.localeCompare(b, 'ko'));
    $('#cCompany').innerHTML = `<option value="">회사 전체</option>${cos.map((x) => `<option ${x === co ? 'selected' : ''}>${esc(x)}</option>`).join('')}`;
    const list = S.contacts.filter((c) => (!co || c.company_name === co) && (!q || `${c.company_name} ${c.name} ${c.email} ${c.phone || ''} ${c.note || ''}`.toLowerCase().includes(q)));
    $('#cSummary').textContent = `회사 ${cos.length}곳 · 담당자 ${S.contacts.filter((c) => c.is_active).length}명${S.contacts.some((c) => !c.is_active) ? ` (사용 안 함 ${S.contacts.filter((c) => !c.is_active).length}명)` : ''}`;
    $('#contactsTable').innerHTML = `<datalist id="coList">${cos.map((x) => `<option value="${esc(x)}">`).join('')}</datalist>
      <div class="user-grid-wrap"><table class="user-grid contact-grid"><thead><tr><th>회사 <span class="hint">(정확히 같게)</span></th><th>이름</th><th>이메일</th><th>전화</th><th>비고</th><th class="c">사용</th><th class="c">삭제</th></tr></thead>
      <tbody>${list.map(contactRow).join('')}
      <tr class="new-row" id="newContactRow"><td><input class="cell" name="company_name" list="coList" placeholder="회사명"></td><td><input class="cell" name="name" placeholder="이름"></td>
        <td><input class="cell" name="email" type="email" placeholder="이메일"></td><td><input class="cell" name="phone" placeholder="전화"></td><td><input class="cell" name="note" placeholder="비고"></td>
        <td colspan="2" class="c"><button class="btn primary sm" data-cadd>추가</button></td></tr></tbody></table></div>
      <p class="hint pad-x">칸을 고치면 바로 저장됩니다. 퇴사·교체된 담당자는 삭제 대신 [사용]을 끄면 기록은 남고 메일은 가지 않습니다.</p>`;
  }
  const contactVals = (tr) => {
    const v = (n) => tr.querySelector(`[name=${n}]`);
    return { company_name: v('company_name').value.trim(), name: v('name').value.trim(), email: v('email').value.trim().toLowerCase(),
      phone: v('phone').value.trim() || null, note: v('note').value.trim() || null, ...(v('is_active') ? { is_active: v('is_active').checked } : {}) };
  };
  const contactErr = (e) => (/duplicate|unique|23505/i.test(e?.message || '') ? '이미 등록된 이메일입니다.' : friendlyError(e));
  $('#contactsTable').addEventListener('change', async (e) => {
    const tr = e.target.closest('tr[data-id]'); if (!tr) return;
    const row = contactVals(tr);
    if (!row.company_name || !EMAIL_RE.test(row.email)) { toast('회사명과 올바른 이메일을 입력하세요.', true); return loadContacts(); }
    const { error } = await db.from('dwg_contacts').update(row).eq('id', tr.dataset.id);
    if (error) { toast(contactErr(error), true); return loadContacts(); }
    toast('저장했습니다.'); loadContacts();
  });
  $('#contactsTable').addEventListener('click', async (e) => {
    if (e.target.closest('[data-cadd]')) {
      const row = contactVals($('#newContactRow'));
      if (!row.company_name || !EMAIL_RE.test(row.email)) return toast('회사명과 올바른 이메일을 입력하세요.', true);
      const { error } = await db.from('dwg_contacts').insert(row);
      if (error) return toast(contactErr(error), true);
      toast(`${row.company_name} ${row.name} 추가했습니다.`); return loadContacts();
    }
    const d = e.target.closest('[data-cdel]');
    if (d) {
      const tr = d.closest('tr'); const c = S.contacts.find((x) => x.id === tr.dataset.id);
      if (!confirm(`${c.company_name} ${c.name || c.email} 연락처를 삭제할까요?\n지난 수령 기록의 이름은 남습니다. 되돌릴 수 없습니다.`)) return;
      const { error } = await db.from('dwg_contacts').delete().eq('id', c.id);
      if (error) return toast(friendlyError(error), true);
      toast('삭제했습니다.'); loadContacts();
    }
  });
  $('#cSearch').addEventListener('input', debounce(renderContacts, 200));
  $('#cCompany').addEventListener('change', renderContacts);
  // 엑셀 붙여넣기 일괄 추가 (회사 · 이름 · 이메일 · 전화 · 비고)
  let bulkRows = [];
  $('#cBulkBtn').addEventListener('click', () => {
    const lines = $('#cBulk').value.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const seen = new Set();
    bulkRows = lines.map((l) => { const [company_name = '', name = '', email = '', phone = '', note = ''] = l.split(/\t|\s*\|\s*/).map((x) => x.trim());
      return { company_name, name, email: email.toLowerCase(), phone: phone || null, note: note || null }; })
      .map((r) => ({ ...r, ok: !!r.company_name && EMAIL_RE.test(r.email) && !seen.has(r.email) && seen.add(r.email),
        exists: S.contacts.some((c) => c.email === r.email) }));
    const good = bulkRows.filter((r) => r.ok);
    $('#cBulkPreview').innerHTML = !bulkRows.length ? '' : `<table class="user-grid" style="margin-top:10px"><thead><tr><th>회사</th><th>이름</th><th>이메일</th><th>전화</th><th>비고</th><th>처리</th></tr></thead><tbody>
      ${bulkRows.map((r) => `<tr class="${r.ok ? '' : 'inactive'}"><td>${esc(r.company_name)}</td><td>${esc(r.name)}</td><td>${esc(r.email)}</td><td>${esc(r.phone || '')}</td><td>${esc(r.note || '')}</td>
        <td>${!r.ok ? '<span class="tag red">제외 (회사·이메일 확인)</span>' : r.exists ? '<span class="tag orange">기존 수정</span>' : '<span class="tag green">새로 추가</span>'}</td></tr>`).join('')}</tbody></table>
      <button class="btn primary sm" id="cBulkSave" type="button" ${good.length ? '' : 'disabled'} style="margin-top:8px">${good.length}명 저장</button>`;
  });
  $('#cBulkPreview').addEventListener('click', async (e) => {
    if (!e.target.closest('#cBulkSave')) return;
    e.target.disabled = true; let ok = 0; let fail = 0;
    for (const r of bulkRows.filter((x) => x.ok)) {
      const { ok: _o, exists, ...row } = r;
      const old = S.contacts.find((c) => c.email === row.email);
      const { error } = old ? await db.from('dwg_contacts').update(row).eq('id', old.id) : await db.from('dwg_contacts').insert(row);
      if (error) fail += 1; else ok += 1;
    }
    toast(`${ok}명 저장${fail ? `, ${fail}명 실패` : ''}했습니다.`, !!fail);
    $('#cBulk').value = ''; $('#cBulkPreview').innerHTML = ''; bulkRows = []; loadContacts();
  });

  /* ============================== 사용법 (권한별로 보이는 내용이 다름) ============================== */
  function renderHelp() {
    const IN = esc(CFG.INBOUND_ADDRESS);
    const adm = isPosco();
    const sec = (title, body, open = false) => `<details class="help-sec" ${open ? 'open' : ''}><summary>${title}</summary><div class="help-body">${body}</div></details>`;
    const who = (t) => `<span class="help-who">${t}</span>`;
    const parts = [];

    parts.push(sec('처음 시작하기', `<ol>
      <li>관리자가 사용자를 추가하면 <b>초대 메일</b>이 갑니다. 메일의 링크를 눌러 비밀번호를 정하면 로그인할 수 있습니다.</li>
      <li>비밀번호를 잊었으면 관리자에게 <b>재설정 메일</b>을 요청하세요. 메일의 링크로 새 비밀번호를 정할 수 있습니다.</li>
      <li>새 문서·회신·배포 알림은 <b>noreply@srp-pmis.kr</b> 에서 메일로 옵니다. 받고 싶지 않으면 [설정]에서 끌 수 있습니다.</li>
      <li>비밀번호는 [설정] → <b>비밀번호 변경</b>에서 바꿀 수 있습니다.</li>
      <li>왼쪽 메뉴는 내 권한에 따라 다르게 보입니다. 더 필요한 메뉴가 있으면 관리자에게 요청하세요.</li></ol>`, true));

    const viewDoc = `<ul>
      <li>목록은 <b>최근 발송순</b>이 기본입니다. 위쪽 탭(회신 대기·종결 등)과 공종·구간·정렬로 걸러 볼 수 있습니다.</li>
      <li><b>회신기한</b>: 발송일+7일이 기본입니다. 기한이 7일 이내면 "D-3"처럼, 지나면 빨간색으로 표시됩니다.</li>
      <li>문서를 누르면 왼쪽에 <b>PDF</b>가 크게 보입니다. 위쪽 [진행 이력]을 누르면 주고받은 메일 내용이 순서대로 보입니다.</li>
      <li>[문서 정보] 탭의 <b>업체별 회신 현황</b>에서 회사마다 언제 회신했는지, 회신까지 며칠 걸렸는지 볼 수 있습니다.</li>
      <li>[첨부·원본] 탭에서 원본 메일을 열거나 첨부파일(엑셀 등)을 내려받을 수 있습니다.</li></ul>`;
    const replyHow = `<ol>
      <li>받은 메일에서 <b>[전체회신]</b>을 눌러 회신합니다. 참조의 <b>${IN}</b> 주소를 지우지 마세요.</li>
      <li>회신서(엑셀·PDF)는 그대로 첨부하면 PMIS에 자동 보관됩니다.</li>
      <li>다시 회신(재회신)해도 됩니다. <b>가장 마지막 회신 날짜</b>가 최종 회신일로 기록됩니다.</li>
      <li>실수로 참조를 빼고 보냈다면, 보낸 메일을 <b>${IN}</b> 로 전달(FW)하면 됩니다.</li></ol>`;
    const sendHow = (T) => `<ol>
      <li>메일 제목 아무 곳에 <b>[${T}]</b> 를 넣습니다. 예: <code>[${T}] 지하2층 직원식당 주방 그리스트랩 위치 확정 요청</code>
        <br>→ 번호가 없으면 <b>서리풀북-${T}-YYMMDD-01</b> 처럼 발송일 기준으로 자동으로 붙습니다.</li>
      <li>문서번호를 쓰고 싶으면 제목이나 본문 첫머리에 넣으면 됩니다. 예: <code>서리풀북-${T}-건축-261128-01</code>, <code>261015_서리풀북_${T}_건축</code>, 본문의 <code>문서번호: …</code> 줄
        <br>같은 날 여러 건이면 날짜 뒤에 <b>-01, -02</b> 를 꼭 붙이세요. (안 붙이면 두 번째 메일이 첫 번째의 회신으로 들어갑니다)</li>
      <li>받는 사람에 관계사, <b>참조에 ${IN}</b> 를 넣습니다.</li>
      <li>첨부: <b>PDF</b>(상세 화면에 크게 보임) + 회신용 <b>엑셀</b>. 메일이 커도 본문·첨부가 모두 보관됩니다.</li>
      <li>등록 후 공종·내용 등은 상세 화면 [문서 정보] 탭의 [정보 · 권한 수정]으로 고칠 수 있습니다.</li></ol>`;
    const adminDoc = (T) => `<ul>
      <li><b>상태 변경</b>: 상세 화면 오른쪽 위 목록에서 바꿉니다. <b>종결</b>로 바꾸면 메인으로 띄울 <b>최종 PDF</b>를 고르는 창이 열립니다.
        <br>지금 PDF가 최종본이면 [이 PDF를 최종으로 확정], 아니면 회신 PDF를 [이걸로 지정]하거나 [PDF 새로 올리기]를 누르세요.</li>
      <li><b>과거 자료 입력</b>: [신규 등록]에서 발송일·최종 회신일을 직접 넣고, [첨부·원본] 탭의 [파일 직접 올리기]로 PDF·엑셀을 올립니다. 업체별 회신일은 [문서 정보] 탭에서 입력합니다.</li>
      <li><b>이미지</b>: [진행 이력]의 최초 발송 카드에 캡처를 붙여넣기(Ctrl+V)하거나 끌어다 놓으면 첨부됩니다.</li>
      <li>신규 등록 메일은 <b>관리자 이상</b>이 보낸 경우에만 만들어집니다.${T === 'FCR' ? '' : ''}</li></ul>`;

    if (can('RFI')) {
      parts.push(sec('RFI 기술질의서', `
        <h4>${who('모두')} 보는 방법</h4>${viewDoc}
        ${adm ? '' : `<h4>${who('회신하는 분')} 회신 방법</h4>${replyHow}`}
        ${adm ? `<h4>${who('관리자')} 발송 방법</h4>${sendHow('RFI')}<h4>${who('관리자')} 관리</h4>${adminDoc('RFI')}
          <h4>${who('관리자')} 회신 받는 쪽 안내</h4>${replyHow}` : ''}`));
    }
    if (can('FCR')) {
      parts.push(sec('FCR 설계변경요청서', `
        <p>진행 순서: <b>감리검토중 → 감리승인완료 → 협력사배포완료 → 종결</b></p>
        <h4>${who('모두')} 보는 방법</h4>${viewDoc}
        ${!adm && !isPartner() ? `<h4>${who('검토·승인하는 분')} 회신 방법</h4>${replyHow}` : ''}
        ${isPartner() ? `<h4>${who('협력사')} 확인 방법</h4><ul><li>승인되어 배포된 설계변경 내용을 확인하는 메뉴입니다. PDF와 첨부를 내려받아 현장에 반영하세요.</li>
          <li>문의가 있으면 받은 FCR 메일에 전체회신(참조 ${IN} 유지)하면 기록됩니다.</li></ul>` : ''}
        ${adm ? `<h4>${who('관리자')} 발송 방법</h4>${sendHow('FCR')}
          <h4>${who('관리자')} 협력사 배포</h4><ul><li>감리 승인 후 같은 FCR 메일을 협력사에게 보내면(참조 ${IN} 유지) 진행 이력에 <b>협력사배포</b>로 기록됩니다.</li></ul>
          <h4>${who('관리자')} 관리</h4>${adminDoc('FCR')}` : ''}`));
    }
    if (can('DWG')) {
      parts.push(sec('도면배포현황 (최고관리자 전용)', `
        <p>도면배포현황과 협력사 연락처 메뉴는 <b>최고관리자에게만</b> 보입니다. 협력사는 PMIS에 가입하지 않고, 메일만으로 수령확인합니다.</p>
        <h4>${who('준비')} 협력사 연락처 등록</h4><ul>
          <li>[협력사 연락처] 메뉴에 도면 받을 담당자의 <b>회사 · 이름 · 이메일</b>을 등록합니다. 엑셀에서 여러 명을 한 번에 붙여넣을 수도 있습니다.</li>
          <li>수령확인은 <b>회사 단위</b>입니다. 같은 회사 담당자는 회사명을 정확히 같게 적어주세요.</li>
          <li>퇴사·교체된 담당자는 [사용]을 끄면 메일이 가지 않습니다.</li></ul>
        <h4>${who('배포')} 메일로 배포하기</h4><ol>
          <li>메일 제목 아무 곳에 <b>[DWG]</b> 를 넣습니다. 예: <code>[DWG] 지하층 구조도면 개정 배포</code> → 배포번호 <b>DWG-YYMMDD-01</b> 자동</li>
          <li>받는 사람에 협력사 담당자(연락처에 등록된 주소), <b>참조에 ${IN}</b> 를 넣습니다.</li>
          <li><b>"도면배포이력" 엑셀</b>(이번에 보내는 도면만)을 일반첨부, 도면 파일은 대용량첨부로 보냅니다.
            <button class="btn sm" id="helpTplBtn" type="button">도면배포이력 양식 내려받기</button></li>
          <li>PMIS가 배포건을 만들고, 받는 사람 중 연락처에 있는 회사를 수령 대상으로 넣은 뒤, 담당자마다 <b>[수령확인] 버튼 메일</b>을 보냅니다.</li>
          <li>PMIS에 접속하면 엑셀을 읽어 도면목록이 자동 정리됩니다. 못 읽으면 [도면목록 확인 필요] 탭에 모입니다.</li>
          <li><b>추가 배포</b>: 같은 메일을 다른 협력사에 전달(FW, 참조 ${IN} 유지)하면 그 회사가 수령 대상에 추가됩니다.</li>
          <li>메일로 못 보낸 건은 [배포 등록]으로 직접 등록하고 협력사를 고르면 됩니다.</li></ol>
        <h4>${who('수령확인')} 협력사 쪽</h4><ul>
          <li>받은 메일의 초록색 <b>[수령확인]</b> → 열린 화면에서 한 번 더 [수령확인]. 로그인 없이 됩니다.</li>
          <li>또는 배포 메일에 회신해도 수령으로 기록됩니다. (보낸 사람이 연락처에 등록된 주소여야 합니다)</li>
          <li>회사에서 한 명만 하면 회사 전체가 수령한 것으로 기록됩니다.</li></ul>
        <h4>${who('확인')} 수령 현황 보기</h4><ul>
          <li>[배포 목록]의 "수령 2/3"에 마우스를 올리면 어느 회사가 받았는지 보입니다.</li>
          <li>배포건 상세 [수령 현황] 탭에서 <b>미수령 업체에 수령확인 메일 다시 보내기</b>를 할 수 있습니다.</li>
          <li>[도면별 이력]에서 도면마다 언제 몇 번 배포됐는지 볼 수 있습니다.</li>
          <li><b>[엑셀로 내려받기]</b>: ① 분출대장(갑지) ② 배포 상세 이력(협력사·담당자·도면별 한 줄씩, 필터 가능) ③ 도면별 이력, 3개 시트로 받습니다. 지금 걸러 놓은 목록 기준입니다.</li></ul>`));
    }
    if (adm) {
      parts.push(sec('관리자 메뉴', `<ul>
        <li><b>사용자 관리</b>: 맨 아래 줄에 입력하고 [추가]를 누르면 초대 메일이 갑니다. 칸을 고치면 바로 저장됩니다.
</li>
        <li><b>그룹·권한 관리</b>: 그룹마다 기본으로 보이는 메뉴(RFI·FCR)를 정합니다. 도면배포는 최고관리자 전용이라 여기서 주지 않습니다.</li>
        <li><b>관리자 지정</b>은 최고관리자만, <b>사용자 삭제</b>는 관리자 이상이 할 수 있습니다.</li>
        <li>메일로 등록되지 않았다면: 보낸 사람이 등록 사용자인지, 참조에 ${IN} 가 있었는지, 제목에 [RFI]/[FCR]/[DWG] 또는 문서번호가 있었는지 확인하세요.</li>
        ${isSuper() ? '<li><b>저장공간</b>: 왼쪽 아래 막대를 누르면 사용량(무료 1GB 중)과 큰 문서 순위를 볼 수 있습니다.</li>' : ''}</ul>`));
    }
    $('#helpBody').innerHTML = parts.join('');
    $('#helpTplBtn')?.addEventListener('click', () => downloadDwgTemplate().catch((e) => toast(friendlyError(e), true)));
  }

  async function downloadDwgTemplate() {
    const X = await loadXLSX();
    const ws = X.utils.aoa_to_sheet([['도면배포이력'],
      ['작성법: 이번에 보내는 도면만 4행 아래에 한 줄씩 적으세요. 배포일은 메일 발송일로 자동 기록됩니다. 도면번호는 꼭 적어주세요.'],
      ['"예시" 행은 PMIS가 읽지 않습니다. 제목행(4행)의 글자는 바꾸지 마세요.'],
      ['No', '공종', '도면번호', '도면명', '비고'], ['예시', '구조', 'S21-006', '1층 구조평면도', '슬래브 개구부 위치 변경'],
      ...Array.from({ length: 50 }, (_, i) => [i + 1, '', '', '', ''])]);
    ws['!cols'] = [{ wch: 6 }, { wch: 12 }, { wch: 16 }, { wch: 44 }, { wch: 34 }];
    const wb = X.utils.book_new(); X.utils.book_append_sheet(wb, ws, '도면배포이력');
    X.writeFile(wb, '도면배포이력_양식.xlsx');
  }

  /* ============================== 알림 설정 ============================== */
  function renderSettings() {
    const me = S.me;
    $('#profileBox').innerHTML = `<b>${esc(me.name)}</b> · ${esc(me.email)}<br>${esc(me.company_name)} · ${GROUPS[me.group_type]} · ${ROLES[me.role] || '일반사용자'}
      <br>메뉴: ${S.menus.map((m) => MENUS[m]).join(', ') || '없음'}`;
    $('#sEmail').checked = me.notify_email; $('#sPhone').value = me.phone_number || '';
    $('#pwForm').reset(); $('#pwUser').value = me.email;
  }
  // 비밀번호 변경: 현재 비밀번호를 한 번 더 확인한 뒤 변경
  $('#pwForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const cur = $('#pwCur').value; const pw = $('#pwNew').value;
    if (pw.length < 8) return toast('새 비밀번호는 8자 이상이어야 합니다.', true);
    if (pw !== $('#pwNew2').value) return toast('새 비밀번호가 서로 다릅니다.', true);
    if (pw === cur) return toast('지금과 다른 비밀번호를 입력하세요.', true);
    const btn = $('#pwBtn'); btn.disabled = true;
    try {
      const chk = await db.auth.signInWithPassword({ email: S.me.email, password: cur });
      if (chk.error) return toast('현재 비밀번호가 맞지 않습니다.', true);
      const { error } = await db.auth.updateUser({ password: pw });
      if (error) return toast(friendlyError(error), true);
      $('#pwForm').reset(); toast('비밀번호를 변경했습니다. 다음 로그인부터 새 비밀번호를 쓰세요.');
    } finally { btn.disabled = false; }
  });
  $('#settingsForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const { error } = await db.rpc('update_my_notify', { p_email: $('#sEmail').checked, p_kakao: false, p_phone: $('#sPhone').value });
    if (error) return toast(friendlyError(error), true);
    const { data } = await db.rpc('my_profile'); applyProfile(data[0]);
    toast('알림 설정을 저장했습니다.');
  });

  /* ============================== 시작 ============================== */
  paintIcons();
  if (LINK_TYPE === 'invite' || LINK_TYPE === 'recovery') S.pwSetup = true;
  db.auth.getSession().then(({ data: { session } }) => {
    if (LINK_ERROR) {
      history.replaceState(null, '', location.pathname);
      toast(/expired/.test(LINK_ERROR) ? '링크가 만료되었거나 이미 사용되었습니다. 관리자에게 초대 메일 재발송을 요청하세요.' : '링크를 확인할 수 없습니다. 관리자에게 재발송을 요청하세요.', true);
      return showAuth('login');
    }
    if (S.pwSetup && session) return showPwSetup(LINK_TYPE);
    if (session) boot(session); else showAuth('login');
  });
})();
