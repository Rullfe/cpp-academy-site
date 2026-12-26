/* =========================================================================
   Academy 前端：路由 / 渲染 / 高亮 / 测验 / 进度同步 / 账号与两步验证
   无构建框架，原生 ES 模块，所有数据来自 /api/*（由 _worker.js 提供）
   ========================================================================= */
(() => {
  'use strict';

  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
    del(k) { try { localStorage.removeItem(k); } catch {} }
  };

  const state = { course: null, user: null, progress: { done: {}, quiz: {}, sub: {}, wrong: {} }, theme: 'light' };
  const PKEY = () => 'acad.progress.' + (state.course?.id || 'x');
  const TKEY = 'acad.theme';

  /* ---------------- 颜色工具 ---------------- */
  function hexToRgba(hex, a) {
    const h = String(hex || '#3b6ef6').replace('#', '');
    const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
    const n = parseInt(full, 16);
    if (Number.isNaN(n)) return `rgba(59,110,246,${a})`;
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
  }

  /* ---------------- 图标 ---------------- */
  const ICON = {
    moon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20.5 14.3A8.6 8.6 0 1 1 9.7 3.5a7 7 0 0 0 10.8 10.8z"/></svg>',
    sun: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="4.2"/><path d="M12 2.6v2.2M12 19.2v2.2M2.6 12h2.2M19.2 12h2.2M5.4 5.4l1.6 1.6M17 17l1.6 1.6M18.6 5.4L17 7M7 17l-1.6 1.6"/></svg>',
  };

  /* ---------------- 主题 ---------------- */
  function initTheme() {
    const saved = store.get(TKEY, null);
    const dark = saved ? saved === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
    setTheme(dark ? 'dark' : 'light', false);
  }
  function setTheme(name, persist = true) {
    state.theme = name;
    document.documentElement.dataset.theme = name;
    const b = $('#themeBtn');
    if (b) {
      b.innerHTML = name === 'dark' ? ICON.sun : ICON.moon;
      b.title = name === 'dark' ? '切换到浅色' : '切换到深色';
      b.setAttribute('aria-label', b.title);
    }
    if (persist) store.set(TKEY, name);
  }

  /* ---------------- API ---------------- */
  async function api(path, { method = 'GET', body } = {}) {
    try {
      const res = await fetch(path, {
        method,
        credentials: 'same-origin',
        headers: body ? { 'content-type': 'application/json' } : undefined,
        body: body ? JSON.stringify(body) : undefined
      });
      let data = {};
      try { data = await res.json(); } catch {}
      return { status: res.status, ok: res.ok && data.ok !== false, data };
    } catch (err) {
      return { status: 0, ok: false, data: { error: 'network', message: '网络异常，请稍后重试' } };
    }
  }

  /* ---------------- 进度 ---------------- */
  function loadLocalProgress() {
    const p = store.get(PKEY(), {});
    state.progress = { done: p.done || {}, quiz: p.quiz || {}, sub: p.sub || {}, wrong: p.wrong || {} };
  }
  function saveProgress() {
    store.set(PKEY(), state.progress);
    if (state.user) pushProgress();
  }
  let pushTimer = null;
  function pushProgress() {
    if (!state.user) return;
    clearTimeout(pushTimer);
    pushTimer = setTimeout(() => { api('/api/progress', { method: 'PUT', body: { progress: state.progress } }); }, 500);
  }
  function mergeProgress(a, b) {
    const done = { ...(a?.done || {}), ...(b?.done || {}) };
    const quiz = {};
    const keys = new Set([...Object.keys(a?.quiz || {}), ...Object.keys(b?.quiz || {})]);
    for (const k of keys) {
      const x = a?.quiz?.[k] || [], y = b?.quiz?.[k] || [];
      quiz[k] = (y.filter((v) => v != null).length >= x.filter((v) => v != null).length ? y : x);
    }
    const sub = {};
    const skeys = new Set([...Object.keys(a?.sub || {}), ...Object.keys(b?.sub || {})]);
    for (const k of skeys) {
      const x = a?.sub?.[k] || [], y = b?.sub?.[k] || [];
      const tx = x.filter(Boolean).length, ty = y.filter(Boolean).length;
      sub[k] = ty >= tx ? y : x;
    }
    return { done, quiz, sub, wrong: { ...(a?.wrong || {}), ...(b?.wrong || {}) } };
  }
  async function syncProgressFromServer() {
    if (!state.user) return;
    const r = await api('/api/progress');
    if (r.ok && r.data.progress) {
      state.progress = mergeProgress(state.progress, r.data.progress);
      store.set(PKEY(), state.progress);
      pushProgress();
    }
  }
  const doneCount = () => Object.keys(state.progress.done || {}).length;
  const isDone = (id) => !!state.progress.done?.[id];

  /* ---------------- 代码高亮 ---------------- */
  const KW = {
    python: 'False|None|True|and|as|assert|async|await|break|class|continue|def|del|elif|else|except|finally|for|from|global|if|import|in|is|lambda|nonlocal|not|or|pass|raise|return|try|while|with|yield|self|print|len|range|int|str|float|list|dict|set|tuple|bool|enumerate|zip|sum|min|max|abs|sorted|open|isinstance|super|type|input|map|filter|any|all|round',
    cpp: 'alignas|alignof|and|asm|auto|bool|break|case|catch|char|class|const|constexpr|continue|decltype|default|delete|do|double|else|enum|explicit|export|extern|false|float|for|friend|goto|if|inline|int|long|mutable|namespace|new|noexcept|nullptr|operator|private|protected|public|register|return|short|signed|sizeof|static|static_cast|struct|switch|template|this|throw|true|try|typedef|typename|union|unsigned|using|virtual|void|volatile|while|std|cout|cin|endl|string|vector|push_back|size|begin|end|printf|include|define|ifndef|endif|pragma'
  };
  const RULES = {
    python: [['com', '#[^\\n]*'], ['str', '"""[\\s\\S]*?"""|\'\'\'[\\s\\S]*?\'\'\'|"(?:\\\\.|[^"\\\\\\n])*"|\'(?:\\\\.|[^\'\\\\\\n])*\'']],
    cpp: [['pre', '^[ \\t]*#[ \\t]*\\w+[^\\n]*'], ['com', '\\/\\/[^\\n]*|\\/\\*[\\s\\S]*?\\*\\/'], ['str', '"(?:\\\\.|[^"\\\\\\n])*"|\'(?:\\\\.|[^\'\\\\\\n])*\'']]
  };
  function highlight(code, lang) {
    const text = esc(code);
    if (!RULES[lang]) return text.replace(/(#[^\n]*)/g, '<span class="tok-com">$1</span>');
    const kw = new RegExp('\\b(' + (KW[lang] || KW.python) + ')\\b', 'g');
    const rules = [...RULES[lang], ['num', '\\b\\d[\\d_.\']*\\b']];
    const re = new RegExp(rules.map((r) => '(' + r[1] + ')').join('|'), 'gm');
    const kinds = rules.map((r) => r[0]);
    const plain = (chunk) => chunk
      .replace(kw, '<span class="tok-kw">$1</span>')
      .replace(/([A-Za-z_]\w*)(?=\()/g, '<span class="tok-fn">$1</span>');
    const out = [];
    let last = 0, m;
    while ((m = re.exec(text)) !== null) {
      out.push(plain(text.slice(last, m.index)));
      const hit = kinds.findIndex((_, i) => m[i + 1] !== undefined);
      out.push('<span class="tok-' + kinds[hit] + '">' + m[0] + '</span>');
      last = m.index + m[0].length;
      if (m[0] === '') re.lastIndex++;
    }
    out.push(plain(text.slice(last)));
    return out.join('');
  }

  /* ---------------- 文本渲染 ---------------- */
  function inline(t) {
    if (!t) return '';
    return esc(t)
      .replace(/`([^`]+)`/g, '<code class="inline">$1</code>')
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  }
  const slug = (s, i) => 'h-' + i + '-' + String(s).toLowerCase().replace(/[^\w\u4e00-\u9fa5]+/g, '-').replace(/^-|-$/g, '').slice(0, 30);

  function renderBlock(b, ctx) {
    switch (b.type) {
      case 'h2': return `<h2 id="${ctx.headIds.get(b) || ''}">${esc(b.text)}</h2>`;
      case 'h3': return `<h3>${esc(b.text)}</h3>`;
      case 'p': return `<p>${inline(b.text)}</p>`;
      case 'list': return `<${b.ordered ? 'ol' : 'ul'}>${b.items.map((x) => `<li>${inline(x)}</li>`).join('')}</${b.ordered ? 'ol' : 'ul'}>`;
      case 'code': return `<div class="code">
          <div class="code-head"><span class="dots"><i></i><i></i><i></i></span>
          <span class="file">${esc(b.name || b.lang || '')}</span>
          <button class="copy" data-copy type="button">复制</button></div>
          <pre><code>${highlight(b.code, b.lang || 'python')}</code></pre></div>`;
      case 'note': return `<div class="callout ${esc(b.kind || 'tip')}"><span class="ic">${b.kind === 'danger' ? '⛔' : b.kind === 'warn' ? '⚠️' : '💡'}</span>
          <div><b>${esc(b.title || '提示')}</b><p>${inline(b.text)}</p></div></div>`;
      case 'table': return `<div class="table-wrap"><table><thead><tr>${b.head.map((h) => `<th>${inline(h)}</th>`).join('')}</tr></thead>
          <tbody>${b.rows.map((r) => `<tr>${r.map((c) => `<td>${inline(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
      case 'quiz': return renderQuiz(b, ctx.chapterId);
      default: return '';
    }
  }

  const wrongKey = (cid, qi) => cid + '#' + qi;
  const wrongList = () => Object.entries(state.progress.wrong || {});

  function quizHTML(b, cid) {
    const picked = state.progress.quiz?.[cid] || [];
    const sub = state.progress.sub?.[cid] || [];
    const n = b.questions.length;
    const submitted = b.questions.filter((_, i) => sub[i]).length;
    const ready = b.questions.some((_, i) => picked[i] != null && !sub[i]);
    const pct = n ? Math.round((submitted / n) * 100) : 0;
    const doneAll = n > 0 && submitted === n;
    return `<div class="quiz-head">
        <span class="qh-badge">🧠</span>
        <div class="qh-title">
          <b>本章自测</b>
          <small>${doneAll ? '全部题目已提交，答案已锁定' : '先选答案，提交后才显示对错'}</small>
        </div>
        <div class="qh-right">
          <span class="qh-meter" aria-hidden="true"><i style="width:${pct}%"></i></span>
          <span class="qh-count">${submitted}<i>/${n}</i></span>
          <button class="btn sm primary" type="button" data-submit-all ${ready ? '' : 'disabled'}>提交全部</button>
        </div>
      </div>
      ${b.questions.map((q, qi) => {
        const p = picked[qi];
        const locked = !!sub[qi];
        const ok = locked && p === q.answer;
        const opts = q.options.map((o, oi) => {
          let cls = '';
          let mark = '';
          if (locked) {
            if (oi === q.answer) { cls = 'right'; mark = '<span class="mk ok" data-g="✓">正确答案</span>'; }
            else if (oi === p) { cls = 'wrong'; mark = '<span class="mk bad" data-g="✕">你的选择</span>'; }
          } else if (oi === p) cls = 'picked';
          return `<button class="opt ${cls}" data-opt="${oi}" type="button" ${locked ? 'disabled aria-disabled="true"' : ''}><span class="k">${'ABCD'[oi]}</span><span class="v">${inline(o)}</span>${mark}</button>`;
        }).join('');
        const foot = locked
          ? `<div class="q-foot"><span class="verdict ${ok ? 'ok' : 'bad'}">${ok ? '✓ 回答正确' : '✕ 回答错误，已存入错题本'}</span><span class="lock-pill">🔒 已锁定</span></div>`
          : `<div class="q-foot"><button class="btn sm primary" type="button" data-submit="${qi}" ${p == null ? 'disabled' : ''}>提交本题</button><span class="lock-note-inline">${p == null ? '先选择一个选项，提交后才会显示对错' : '确认后再提交，提交后不可更改'}</span></div>`;
        return `<div class="q ${locked ? 'locked ' + (ok ? 'is-ok' : 'is-bad') : ''}" data-q="${qi}">
          <div class="qt"><span class="qno">${String(qi + 1).padStart(2, '0')}</span><span class="qtext">${esc(q.q)}</span></div>
          <div class="opts">${opts}</div>
          ${foot}
          <div class="explain ${locked ? 'show' : ''}"><b>解析</b><span>${inline(q.explain || '')}</span></div>
        </div>`;
      }).join('')}`;
  }

  function renderQuiz(b, cid) {
    return `<div class="quiz" data-quiz="${esc(cid)}">${quizHTML(b, cid)}</div>`;
  }

  /* ---------------- 首页 ---------------- */
  function viewHome() {
    const ch = state.course.chapters;
    const total = ch.length;
    const minutes = ch.reduce((a, c) => a + (c.minutes || 0), 0);
    const done = doneCount();
    const pct = total ? Math.round((done / total) * 100) : 0;
    const next = ch.find((c) => !isDone(c.id)) || ch[0];
    const groups = {};
    ch.forEach((c) => { (groups[c.part || '全部章节'] ||= []).push(c); });

    return `
    <section class="hero">
      <span class="eyebrow">● ${esc(state.course.badge || '系统课程')}</span>
      <h1>${state.course.headline}</h1>
      <p class="lead">${state.course.intro}</p>
      <div class="btn-row">
        <a class="btn primary" href="/ch/${next.id}">${done ? '继续学习' : '从第 1 章开始'} →</a>
        <a class="btn" href="/chapters">查看全部目录</a>
        ${state.user ? `<a class="btn ghost" href="/me">我的学习</a>` : `<a class="btn ghost" href="/login">登录 / 注册</a>`}
      </div>

      <div class="stats">
        <div class="stat"><b>${total}</b><span>章节</span></div>
        <div class="stat"><b>${minutes}</b><span>预计分钟</span></div>
        <div class="stat"><b>${done}<span style="font-size:14px;color:var(--muted)">/${total}</span></b><span>已完成</span></div>
        <div class="stat"><b>${pct}%</b><span>学习进度</span></div>
      </div>
      <div class="bar" style="margin-top:14px"><i style="width:${pct}%"></i></div>
      <div class="btn-row" style="margin-top:18px">
        <a class="btn primary" href="/chapters">继续学习</a>
        <a class="btn ${wrongN ? '' : 'ghost'}" href="/wrong">错题本${wrongN ? ` · ${wrongN} 道` : '（暂无）'}</a>
      </div>
      ${state.user
        ? ''
        : `<div class="lock-note" style="margin-top:18px">
             <span>🔐 账号已启用 TOTP 两步验证，登录后可跨设备同步进度</span>
             <a class="btn sm primary" href="/login">去登录</a>
           </div>`}
    </section>

    <section class="section">
      <div class="section-head"><h2>学习路径</h2><span>按顺序推进，每章末尾都有自测</span></div>
      <div class="timeline">
        ${ch.map((c) => `<div class="tl-item ${isDone(c.id) ? 'done' : ''}">
            <a href="/ch/${c.id}">${esc(c.title)}</a>
            <p>${esc(c.summary || '')}</p>
          </div>`).join('')}
      </div>
    </section>

    <section class="section">
      <div class="section-head"><h2>章节卡片</h2><span>${Object.keys(groups).length} 个阶段</span></div>
      <div class="grid">${ch.map((c, i) => card(c, i)).join('')}</div>
    </section>

    <div class="foot">
      <span class="status"><i></i><span id="edgeInfo">边缘节点检测中…</span></span>
      <span class="sep">·</span>
      <span>${esc(state.course.title)} v${esc(state.course.version || '1.0')}</span>
      <span class="sep">·</span>
      <a href="/login">账号与 2FA</a>
    </div>`;
  }

  function card(c, i) {
    const done = isDone(c.id);
    const blocks = c.blocks || [];
    const lines = blocks.filter((b) => b.type === 'code').reduce((a, b) => a + b.code.split('\n').length, 0);
    const qs = blocks.filter((b) => b.type === 'quiz').reduce((a, b) => a + b.questions.length, 0);
    return `<a class="card" href="/ch/${c.id}">
      <div class="top"><span class="pill">${esc(c.tag || '基础')}</span>${done ? '<span class="pill ok">✓ 已完成</span>' : ''}</div>
      <h3>${String(i + 1).padStart(2, '0')} · ${esc(c.title)}</h3>
      <p>${esc(c.summary || '')}</p>
      <div class="meta"><span>⏱ ${c.minutes || 10} 分钟</span><span>${lines} 行示例</span><span>${qs} 题</span></div>
    </a>`;
  }

  /* ---------------- 目录页 ---------------- */
  function viewChapters() {
    const groups = {};
    state.course.chapters.forEach((c) => { (groups[c.part || '全部章节'] ||= []).push(c); });
    const minutes = state.course.chapters.reduce((a, c) => a + (c.minutes || 0), 0);
    return `<div class="crumb">目录</div>
      <h1 class="chapter-title">全部章节</h1>
      <div class="chapter-meta">
        <span class="chip">📚 ${state.course.chapters.length} 章</span>
        <span class="chip">⏱ 共 ${minutes} 分钟</span>
        <span class="chip">✅ 已完成 ${doneCount()} 章</span>
      </div>
      ${Object.entries(groups).map(([g, list]) => `
        <section class="section">
          <div class="section-head"><h2>${esc(g)}</h2><span>${list.length} 章</span></div>
          <div class="grid">${list.map((c) => card(c, state.course.chapters.indexOf(c))).join('')}</div>
        </section>`).join('')}`;
  }

  /* ---------------- 章节页 ---------------- */
  function viewChapter(id) {
    const list = state.course.chapters;
    const idx = list.findIndex((c) => c.id === id);
    if (idx < 0) {
      return `<h1 class="chapter-title">没有找到这一章</h1><p style="color:var(--muted)">可能链接有误，去<a href="/chapters">目录</a>看看。</p>`;
    }
    const c = list[idx];
    const prev = list[idx - 1];
    const next = list[idx + 1];
    const done = isDone(c.id);
    const headIds = new Map();
    (c.blocks || []).filter((b) => b.type === 'h2').forEach((b, i) => headIds.set(b, slug(b.text, i)));

    const html = (c.blocks || []).map((b) => renderBlock(b, { headIds, chapterId: c.id })).join('');
    const toc = (c.blocks || []).filter((b) => b.type === 'h2')
      .map((b) => `<a href="#${headIds.get(b)}" data-toc>${esc(b.text)}</a>`).join('');

    const action = state.user
      ? `<button class="btn ${done ? '' : 'primary'}" data-done="${esc(c.id)}" type="button">${done ? '取消完成标记' : '标记本章完成'}</button>`
      : `<a class="btn primary" href="/login?next=${encodeURIComponent('/ch/' + c.id)}">登录后记录进度</a>`;

    return `<div class="crumb"><a href="/chapters">目录</a> / ${esc(c.part || '章节')} / 第 ${idx + 1} 章</div>
      <h1 class="chapter-title">${esc(c.title)}</h1>
      <div class="chapter-meta">
        <span class="chip">⏱ ${c.minutes || 10} 分钟</span>
        <span class="chip">🏷 ${esc(c.tag || '基础')}</span>
        <span class="chip">🎯 ${esc(c.goal || '掌握本章核心')}</span>
        ${done ? '<span class="chip" style="color:var(--ok)">✅ 已完成</span>' : ''}
      </div>
      <div class="prose">${html}</div>
      <div class="done-bar">
        <span>${state.user ? (done ? '本章已记为完成' : '学完了？标记一下，进度会同步到你的账号') : '登录后可以保存并跨设备同步学习进度'}</span>
        ${action}
      </div>
      <nav class="pager">
        ${prev ? `<a href="/ch/${prev.id}"><span class="lbl">← 上一章</span><span>${esc(prev.title)}</span></a>` : '<span class="off"><span class="lbl">← 上一章</span><span>已经是第一章</span></span>'}
        ${next ? `<a class="next" href="/ch/${next.id}"><span class="lbl">下一章 →</span><span>${esc(next.title)}</span></a>` : '<span class="off next"><span class="lbl">下一章 →</span><span>全部学完了 🎉</span></span>'}
      </nav>`;
    // TOC 通过单独返回值传递
  }

  function viewChapterToc(id) {
    const c = state.course.chapters.find((x) => x.id === id);
    if (!c) return '';
    const heads = (c.blocks || []).filter((b) => b.type === 'h2');
    if (!heads.length) return '';
    return `<aside class="toc" id="toc"><h5>本页目录</h5>${heads.map((b, i) => `<a href="#${slug(b.text, i)}" data-toc>${esc(b.text)}</a>`).join('')}</aside>`;
  }

  /* ---------------- 登录 / 注册 ---------------- */
  let authTab = 'login';
  let authStage = 'form';     // form | bind | twofa | done
  let authCtx = {};           // { username, secret, otpauth, challenge }
  let authMsg = null;         // { type, text }

  function viewLogin() {
    const headline = authTab === 'register' ? '创建账号' : '登录';
    const steps = authTab === 'register'
      ? `<div class="steps">
           <span class="s ${authStage === 'form' ? 'on' : ''}"><i>1</i>填写资料</span><span class="dash"></span>
           <span class="s ${authStage === 'bind' ? 'on' : ''}"><i>2</i>绑定 2FA</span><span class="dash"></span>
           <span class="s ${authStage === 'done' ? 'on' : ''}"><i>3</i>完成</span>
         </div>`
      : `<div class="steps">
           <span class="s ${authStage === 'form' ? 'on' : ''}"><i>1</i>账号密码</span><span class="dash"></span>
           <span class="s ${authStage === 'twofa' || authStage === 'bind' ? 'on' : ''}"><i>2</i>${authStage === 'bind' ? '绑定 2FA' : '动态验证码'}</span><span class="dash"></span>
           <span class="s ${authStage === 'done' ? 'on' : ''}"><i>3</i>进入</span>
         </div>`;

    let body = '';
    if (authStage === 'form') {
      body = `
        <div class="tabs">
          <button type="button" class="${authTab === 'login' ? 'on' : ''}" data-tab="login">登录</button>
          <button type="button" class="${authTab === 'register' ? 'on' : ''}" data-tab="register">注册</button>
        </div>
        <form id="authForm" autocomplete="on">
          <div class="field"><label for="username">用户名</label>
            <input id="username" name="username" type="text" inputmode="text" autocomplete="username"
              placeholder="3–24 位字母、数字或下划线" value="${esc(authCtx.username || '')}" required />
          </div>
          <div class="field"><label for="password">密码</label>
            <input id="password" name="password" type="password" autocomplete="${authTab === 'login' ? 'current-password' : 'new-password'}"
              placeholder="${authTab === 'login' ? '输入密码' : '至少 8 位，含字母和数字'}" required />
          </div>
          <button class="btn primary block" type="submit" id="authSubmit">${headline}</button>
        </form>
        <div class="divider">${authTab === 'login' ? '还没有账号？' : '已有账号？'}</div>
        <button class="btn block" type="button" data-tab="${authTab === 'login' ? 'register' : 'login'}">
          ${authTab === 'login' ? '去注册并绑定 2FA' : '返回登录'}
        </button>`;
    } else if (authStage === 'bind') {
      const otpauth = authCtx.otpauth || '';
      const qr = `https://quickchart.io/qr?size=340&margin=1&text=${encodeURIComponent(otpauth)}`;
      body = `
        <p class="hint">用任意验证器 App（Google Authenticator / 1Password / Microsoft Authenticator）扫描下方二维码，或手动输入密钥。</p>
        <img class="qr" src="${qr}" alt="2FA 绑定二维码" onerror="this.style.display='none'" />
        <div class="secret-box"><code>${esc(authCtx.secret || '')}</code>
          <button class="btn sm" type="button" data-copy-secret>复制</button></div>
        <div class="field"><label for="code">输入 App 上的 6 位验证码</label>
          <input id="code" class="code-input" name="code" type="text" inputmode="numeric" maxlength="6"
            pattern="[0-9]{6}" placeholder="000000" autocomplete="one-time-code" required />
          <div class="tip">验证码每 30 秒刷新。绑定成功后，以后每次登录都需要输入动态码。</div>
        </div>
        <button class="btn primary block" type="button" id="bindSubmit">绑定并进入</button>
        <div class="divider">绑不上？</div>
        <button class="btn block" type="button" data-retry-bind>重新生成密钥</button>`;
    } else if (authStage === 'twofa') {
      body = `
        <p class="hint">账号 <b>${esc(authCtx.username || '')}</b> 已开启两步验证，请输入验证器 App 中当前的 6 位动态码。</p>
        <div class="field"><label for="code">动态验证码</label>
          <input id="code" class="code-input" name="code" type="text" inputmode="numeric" maxlength="6"
            pattern="[0-9]{6}" placeholder="000000" autocomplete="one-time-code" required />
        </div>
        <button class="btn primary block" type="button" id="twofaSubmit">验证并登录</button>
        <div class="divider">或</div>
        <button class="btn block" type="button" data-reset-auth>换个账号</button>`;
    } else {
      body = `
        <div class="alert ok show">✅ 登录成功，正在跳转…</div>
        <a class="btn primary block" href="/me">进入我的学习</a>`;
    }

    return `<div class="auth-wrap">
      <div class="auth-side">
        <h2>${esc(state.course.title)}<br/>学习进度，跟着账号走</h2>
        <p>账号体系运行在 Cloudflare 边缘节点上：密码用 PBKDF2 加盐哈希，登录必须通过 TOTP 两步验证，进度按用户隔离存放。</p>
        <ul>
          <li>注册即绑定验证器，之后每次登录都要动态码</li>
          <li>密码只存哈希，服务器不保存明文</li>
          <li>会话使用 HttpOnly Cookie，7 天有效</li>
          <li>进度同步：换设备打开，接着上次学</li>
        </ul>
        <ol class="auth-steps">
          <li><span>1</span><div><b>注册账号</b><small>3–24 位用户名 + 8 位以上密码</small></div></li>
          <li><span>2</span><div><b>绑定验证器</b><small>扫码或用密钥加入 TOTP 应用</small></div></li>
          <li><span>3</span><div><b>以后每次登录</b><small>输入 6 位动态码，30 秒刷新</small></div></li>
        </ol>
        <div class="tagline">Powered by Cloudflare Workers + KV</div>
      </div>
      <div class="auth-main">
        <h1>${headline}</h1>
        <p class="hint">${authTab === 'register' ? '两步验证是强制项，注册时就要绑定。' : '两步验证是硬性要求：先输入账号密码，再输入验证器上的 6 位动态码。'}</p>
        ${steps}
        <div class="alert ${authMsg?.type === 'ok' ? 'ok' : 'err'} ${authMsg ? 'show' : ''}">${esc(authMsg?.text || '')}</div>
        ${body}
        <p style="margin-top:18px;font-size:12px;color:var(--muted)">继续即表示你了解：学习数据仅与用户名关联，不会用于其它用途。</p>
      </div>
    </div>`;
  }

  async function submitAuth() {
    const username = ($('#username')?.value || '').trim();
    const password = $('#password')?.value || '';
    if (!username || !password) return setAuthMsg('err', '请填写用户名和密码');
    const btn = $('#authSubmit');
    if (btn) { btn.disabled = true; btn.textContent = '处理中…'; }
    const path = authTab === 'login' ? '/api/auth/login' : '/api/auth/register';
    const r = await api(path, { method: 'POST', body: { username, password } });
    if (btn) { btn.disabled = false; btn.textContent = authTab === 'login' ? '登录' : '创建账号'; }

    if (!r.ok && r.data.error === 'not_bound') {
      const rr = await api('/api/auth/resume', { method: 'POST', body: { username, password } });
      if (rr.ok) {
        authCtx = { username, secret: rr.data.secret, otpauth: rr.data.otpauth };
        authStage = 'bind';
        authMsg = { type: 'err', text: '这个账号还没绑定两步验证，扫码绑定后即可登录。' };
        render();
        return setTimeout(() => $('#code')?.focus(), 80);
      }
    }
    if (!r.ok) {
      const map = {
        not_bound: '这个账号还没完成两步验证绑定',
        already_bound: '该账号已绑定，请直接输入动态码',
        invalid_credentials: '用户名或密码不正确',
        user_exists: '这个用户名已经被注册了',
        weak_password: '密码至少 8 位，且需要同时包含字母和数字',
        invalid_username: '用户名需为 3–24 位字母、数字或下划线',
        rate_limited: '尝试过于频繁，请稍后再试'
      };
      return setAuthMsg('err', map[r.data.error] || r.data.message || '操作失败，请重试');
    }
    authCtx = { username };
    if (authTab === 'register') {
      authCtx.secret = r.data.secret;
      authCtx.otpauth = r.data.otpauth;
      authStage = 'bind';
      authMsg = null;
      render();
    } else {
      authCtx.challenge = r.data.challenge;
      authStage = 'twofa';
      authMsg = null;
      render();
      setTimeout(() => $('#code')?.focus(), 60);
    }
  }

  async function submitBind() {
    const code = ($('#code')?.value || '').replace(/\D/g, '');
    if (code.length !== 6) return setAuthMsg('err', '请输入 6 位数字验证码');
    const btn = $('#bindSubmit');
    if (btn) { btn.disabled = true; btn.textContent = '验证中…'; }
    const r = await api('/api/auth/bind', { method: 'POST', body: { username: authCtx.username, code } });
    if (btn) { btn.disabled = false; btn.textContent = '绑定并进入'; }
    if (!r.ok) {
      const map = { bad_code: '验证码不正确，请核对 App 上的最新 6 位数字', expired: '绑定会话已过期，请重新生成密钥' };
      return setAuthMsg('err', map[r.data.error] || r.data.message || '绑定失败');
    }
    state.user = r.data.user;
    await syncProgressFromServer();
    authStage = 'done';
    authMsg = { type: 'ok', text: '两步验证绑定成功' };
    renderTopbar();
    render();
    setTimeout(() => { location.href = '/me'; }, 900);
  }

  async function submitTwofa() {
    const code = ($('#code')?.value || '').replace(/\D/g, '');
    if (code.length !== 6) return setAuthMsg('err', '请输入 6 位数字验证码');
    const btn = $('#twofaSubmit');
    if (btn) { btn.disabled = true; btn.textContent = '验证中…'; }
    const r = await api('/api/auth/2fa', { method: 'POST', body: { challenge: authCtx.challenge, code } });
    if (btn) { btn.disabled = false; btn.textContent = '验证并登录'; }
    if (!r.ok) {
      const map = { bad_code: '验证码不正确或已过期', expired: '登录会话已过期，请返回重新输入密码' };
      return setAuthMsg('err', map[r.data.error] || r.data.message || '验证失败');
    }
    state.user = r.data.user;
    await syncProgressFromServer();
    authStage = 'done';
    authMsg = { type: 'ok', text: '登录成功' };
    renderTopbar();
    render();
    const next = new URLSearchParams(location.search).get('next');
    setTimeout(() => { location.href = next && next.startsWith('/') ? next : '/me'; }, 800);
  }

  function setAuthMsg(type, text) {
    authMsg = { type, text };
    const el = $('.auth-main .alert');
    if (el) { el.className = 'alert ' + type + ' show'; el.textContent = text; }
  }

  /* ---------------- 我的学习 ---------------- */
  function viewMe() {
    if (!state.user) {
      return `<div class="auth-wrap" style="grid-template-columns:1fr;max-width:520px">
        <div class="auth-main">
          <h1>需要登录</h1>
          <p class="hint">「我的学习」会展示你账号下的进度，需要先登录（含两步验证）。</p>
          <a class="btn primary block" href="/login?next=/me">去登录</a>
        </div></div>`;
    }
    const u = state.user;
    const list = state.course.chapters;
    const done = doneCount();
    const pct = Math.round((done / list.length) * 100);
    const totalQuiz = list.reduce((a, c) => a + (c.blocks || []).filter((b) => b.type === 'quiz').reduce((x, b) => x + b.questions.length, 0), 0);
    const submitted = Object.values(state.progress.sub || {}).reduce((a, arr) => a + (arr || []).filter(Boolean).length, 0);
    const wrongN = wrongList().length;

    return `<div class="crumb">账号</div>
      <h1 class="chapter-title">我的学习</h1>
      <div class="profile-head">
        <span class="avatar">${esc((u.username || '?').slice(0, 2))}</span>
        <div class="who">
          <h1>${esc(u.username)}</h1>
          <div class="sub">注册于 ${esc((u.createdAt || '').slice(0, 10))} · <span class="badge-2fa">2FA 已启用</span></div>
        </div>
        <button class="btn" type="button" id="logoutBtn">退出登录</button>
      </div>
      <div class="kv">
        <div><b>${pct}%</b><span>课程完成度</span></div>
        <div><b>${done}/${list.length}</b><span>已完成章节</span></div>
        <div><b>${submitted}/${totalQuiz}</b><span>自测题已提交</span></div>
        <div><b>${u.sessionExpiresIn ? Math.max(1, Math.floor(u.sessionExpiresIn / 86400)) + ' 天' : '7 天'}</b><span>登录保持</span></div>
      </div>
      <div class="bar" style="margin-top:14px"><i style="width:${pct}%"></i></div>
      <div class="btn-row" style="margin-top:18px">
        <a class="btn primary" href="/chapters">继续学习</a>
        <a class="btn ${wrongN ? '' : 'ghost'}" href="/wrong">错题本${wrongN ? ` · ${wrongN} 道` : '（暂无）'}</a>
      </div>

      <section class="section">
        <div class="section-head"><h2>章节进度</h2><span>点击继续学习</span></div>
        <div class="row-list">
          ${list.map((c, i) => `<div class="row">
            <span class="pill ${isDone(c.id) ? 'ok' : ''}">${isDone(c.id) ? '✓' : String(i + 1).padStart(2, '0')}</span>
            <span class="t"><a href="/ch/${c.id}">${esc(c.title)}</a></span>
            <span class="s" style="font-size:12px;color:var(--muted)">${c.minutes || 10} 分钟</span>
            <a class="btn sm" href="/ch/${c.id}">${isDone(c.id) ? '复习' : '继续'}</a>
          </div>`).join('')}
        </div>
      </section>

      <section class="section">
        <div class="section-head"><h2>账号安全</h2><span>基于 TOTP</span></div>
        <div class="row-list">
          <div class="row"><span class="t">两步验证（TOTP）</span><span class="pill ok">已绑定</span></div>
          <div class="row"><span class="t">密码存储</span><span class="s" style="font-size:12px;color:var(--muted)">PBKDF2-SHA256 · 加盐哈希 · 只存哈希</span></div>
          <div class="row"><span class="t">会话</span><span class="s" style="font-size:12px;color:var(--muted)">HttpOnly Cookie · 7 天</span></div>
          <div class="row"><span class="t">清除本机缓存进度</span><button class="btn sm" type="button" id="clearLocal">清除</button></div>
        </div>
      </section>`;
  }

  /* ---------------- 错题本 ---------------- */
  function wrongEntries() {
    const out = [];
    wrongList().forEach(([key, v]) => {
      const [cid, qs] = key.split('#');
      const qi = Number(qs);
      const chapter = state.course.chapters.find((c) => c.id === cid);
      if (!chapter) return;
      const block = (chapter.blocks || []).find((b) => b.type === 'quiz');
      const q = block?.questions?.[qi];
      if (!q) return;
      out.push({ key, cid, qi, chapter, q, picked: v.p, at: v.at });
    });
    const order = new Map(state.course.chapters.map((c, i) => [c.id, i]));
    return out.sort((x, y) => (order.get(x.cid) - order.get(y.cid)) || (x.qi - y.qi));
  }

  function viewWrong() {
    const items = wrongEntries();
    const groups = {};
    items.forEach((it) => { (groups[it.chapter.id] ||= { chapter: it.chapter, items: [] }).items.push(it); });
    const chapterCount = Object.keys(groups).length;
    const lastAt = items.map((it) => it.at).filter(Boolean).sort().pop();
    const lastLabel = lastAt ? new Date(lastAt).toLocaleDateString('zh-CN', { month: '2-digit', day: '2-digit' }) : '—';
    const LETTER = 'ABCD';

    const stats = `<div class="wrong-stats">
        <div class="ws"><b>${items.length}</b><span>错题总数</span></div>
        <div class="ws"><b>${chapterCount}</b><span>涉及章节</span></div>
        <div class="ws"><b>${lastLabel}</b><span>最近收录</span></div>
      </div>`;

    const body = items.length
      ? Object.values(groups).map(({ chapter, items: list }) => `
          <section class="section">
            <div class="section-head"><h2>${esc(chapter.title)}</h2><span class="count-pill">${list.length} 道</span></div>
            <div class="wrong-grid">
              ${list.map((it) => {
                const pText = it.q.options[it.picked] ?? '—';
                const aText = it.q.options[it.q.answer] ?? '—';
                const at = it.at ? new Date(it.at).toLocaleDateString('zh-CN') : '';
                return `<article class="wrong-card" data-wrong="${esc(it.key)}">
                  <div class="wc-top">
                    <span class="tag-bad">错题</span>
                    <span class="wc-no">第 ${it.qi + 1} 题</span>
                    ${at ? `<span class="wc-date">${at}</span>` : ''}
                  </div>
                  <div class="wrong-q">${esc(it.q.q)}</div>
                  <div class="wrong-opts">
                    <div class="wo bad"><span class="k">你选</span><span class="v"><i>${LETTER[it.picked] || '?'}</i>${esc(pText)}</span></div>
                    <div class="wo ok"><span class="k">正确</span><span class="v"><i>${LETTER[it.q.answer] || '?'}</i>${esc(aText)}</span></div>
                  </div>
                  ${it.q.explain ? `<details class="wc-explain"><summary>看解析</summary><div class="explain show"><b>解析</b><span>${inline(it.q.explain)}</span></div></details>` : ''}
                  <div class="wc-foot">
                    <a class="btn sm" href="/ch/${it.cid}">回到本章</a>
                    <button class="btn sm ghost" type="button" data-drop="${esc(it.key)}">移出错题本</button>
                  </div>
                </article>`;
              }).join('')}
            </div>
          </section>`).join('')
      : `<div class="empty-state">
          <div class="emoji">🎉</div>
          <h3>错题本是空的</h3>
          <p>提交自测后，答错的题会自动收集到这里；答对的题不会进来。</p>
          <div class="btn-row" style="justify-content:center"><a class="btn primary" href="/chapters">去做自测 →</a></div>
        </div>`;

    return `<div class="crumb">账号</div>
      <h1 class="chapter-title">错题本</h1>
      <p class="lead" style="margin:0 0 20px;color:var(--text-soft)">提交答案后自动收录，答对不会再加入；每题都保留你的选择、正确答案与解析。</p>
      ${stats}
      <div class="btn-row" style="margin:22px 0 26px">
        <a class="btn" href="/me">返回我的学习</a>
        ${items.length ? `<button class="btn ghost" type="button" id="clearWrong">清空错题本</button>` : ''}
      </div>
      ${body}`;
  }

  /* ---------------- 顶栏 ---------------- */
  function renderTopbar() {
    const box = $('#userBox');
    if (!box) return;
    if (state.user) {
      const name = state.user.username || '';
      box.innerHTML = `<a class="user-chip" href="/me" title="我的学习">
          <span class="avatar">${esc(name.slice(0, 2))}</span>
          <span class="name">${esc(name)}</span>
        </a>`;
    } else {
      box.innerHTML = `<a class="btn sm primary" href="/login">登录 / 注册</a>`;
    }
  }

  /* ---------------- 侧栏 ---------------- */
  function renderSidebar(active) {
    const groups = {};
    state.course.chapters.forEach((c) => { (groups[c.part || '全部章节'] ||= []).push(c); });
    $('#sidebar').innerHTML = `
      <div class="side-group">
        <a class="side-link ${active === 'home' ? 'active' : ''}" href="/"><span class="n">⌂</span><span class="t">首页与进度</span></a>
        <a class="side-link ${active === 'chapters' ? 'active' : ''}" href="/chapters"><span class="n">≡</span><span class="t">全部章节</span></a>
      </div>
      ${Object.entries(groups).map(([g, list]) => `<div class="side-group"><h4>${esc(g)}</h4>
        ${list.map((c) => `<a class="side-link ${c.id === active ? 'active' : ''} ${isDone(c.id) ? 'done' : ''}" href="/ch/${c.id}">
            <span class="n">${isDone(c.id) ? '✓' : state.course.chapters.indexOf(c) + 1}</span><span class="t">${esc(c.title)}</span>
          </a>`).join('')}
      </div>`).join('')}
      <div class="side-group"><h4>账号</h4>
        <a class="side-link ${active === 'me' ? 'active' : ''}" href="/me"><span class="n">☺</span><span class="t">${state.user ? '我的学习' : '登录 / 注册'}</span></a>
        <a class="side-link ${active === 'wrong' ? 'active' : ''}" href="/wrong"><span class="n">✗</span><span class="t">错题本${wrongList().length ? ' · ' + wrongList().length : ''}</span></a>
        <a class="side-link" href="/api/health" target="_blank" rel="noopener"><span class="n">⚡</span><span class="t">边缘 API 状态</span></a>
      </div>`;
  }

  /* ---------------- 搜索 ---------------- */
  function bindSearch() {
    const input = $('#search');
    const panel = $('#results');
    if (!input) return;
    const toggle = $('#searchToggle');
    const openSearch = (on) => {
      document.body.classList.toggle('search-open', on);
      if (on) setTimeout(() => input.focus(), 30);
      else { panel.hidden = true; }
    };
    if (toggle) toggle.onclick = () => openSearch(!document.body.classList.contains('search-open'));
    let timer = null;
    const index = state.course.chapters.map((c) => {
      const parts = [c.title, c.summary, c.goal];
      (c.blocks || []).forEach((b) => {
        if (b.text) parts.push(b.text);
        if (b.code) parts.push(b.code);
        if (b.items) parts.push(b.items.join(' '));
        if (b.questions) b.questions.forEach((q) => parts.push(q.q));
      });
      return { id: c.id, title: c.title, text: parts.filter(Boolean).join(' ').toLowerCase() };
    });
    const run = () => {
      const q = input.value.trim().toLowerCase();
      if (!q) { panel.hidden = true; panel.innerHTML = ''; return; }
      const hits = [];
      index.forEach((it) => {
        const pos = it.text.indexOf(q);
        if (pos >= 0 || it.title.toLowerCase().includes(q)) {
          hits.push({ id: it.id, title: it.title, s: pos >= 0 ? it.text.slice(Math.max(0, pos - 26), pos + 54).replace(/\s+/g, ' ') : '' });
        }
      });
      panel.hidden = false;
      panel.innerHTML = hits.length
        ? hits.slice(0, 8).map((h) => `<a href="/ch/${h.id}"><b>${esc(h.title)}</b><span class="sub">…${esc(h.s)}…</span></a>`).join('')
        : `<div class="none">没有找到「${esc(input.value)}」</div>`;
    };
    input.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(run, 110); });
    input.addEventListener('focus', run);
    document.addEventListener('click', (e) => {
      if (!e.target.closest('.search')) {
        panel.hidden = true;
        if (!e.target.closest('#searchToggle')) document.body.classList.remove('search-open');
      }
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === '/' && document.activeElement !== input && !/input|textarea/i.test(document.activeElement.tagName)) {
        e.preventDefault(); input.focus();
      }
      if (e.key === 'Escape') { panel.hidden = true; document.body.classList.remove('search-open'); }
    });
  }

  /* ---------------- 交互绑定 ---------------- */
  function afterRender(route) {
    // 复制代码
    $$('[data-copy]').forEach((btn) => {
      btn.onclick = () => {
        const code = btn.closest('.code').querySelector('code').textContent;
        navigator.clipboard?.writeText(code).then(() => {
          btn.textContent = '已复制';
          setTimeout(() => (btn.textContent = '复制'), 1200);
        }).catch(() => toast('复制失败，请手动选择'));
      };
    });
    // 测验：选择不判对错，提交后判分并锁定，错题自动进入错题本
    $$('.quiz').forEach((quiz) => {
      const cid = quiz.dataset.quiz;
      const chapter = state.course.chapters.find((c) => c.id === cid);
      const block = (chapter?.blocks || []).find((b) => b.type === 'quiz');
      if (!block) return;
      const questions = block.questions;
      const refresh = () => { quiz.innerHTML = quizHTML(block, cid); };

      const submitOne = (qi) => {
        const picked = (state.progress.quiz?.[cid] || [])[qi];
        if (picked == null) return false;
        state.progress.sub = state.progress.sub || {};
        const sub = state.progress.sub[cid] || new Array(questions.length).fill(false);
        if (sub[qi]) return false;
        sub[qi] = true;
        state.progress.sub[cid] = sub;
        if (picked !== questions[qi].answer) {
          state.progress.wrong = state.progress.wrong || {};
          state.progress.wrong[wrongKey(cid, qi)] = { p: picked, a: questions[qi].answer, at: new Date().toISOString() };
        }
        return true;
      };

      const afterSubmit = (count) => {
        saveProgress();
        refresh();
        renderSidebar(cid);
        const sub = state.progress.sub[cid] || [];
        if (sub.filter(Boolean).length === questions.length && !isDone(cid)) {
          if (state.user) {
            state.progress.done[cid] = true;
            saveProgress();
            renderSidebar(cid);
            toast('全部题目已提交，已记为完成本章');
          } else {
            toast('答题记录已保存到本机，登录后可同步');
          }
        } else if (count) {
          toast(count > 1 ? `已提交 ${count} 道题` : '已提交，对错与解析见下方');
        }
      };

      quiz.onclick = (e) => {
        const allBtn = e.target.closest('[data-submit-all]');
        const oneBtn = e.target.closest('[data-submit]');
        const optBtn = e.target.closest('[data-opt]');

        if (allBtn) {
          const picked = state.progress.quiz?.[cid] || [];
          const sub = state.progress.sub?.[cid] || [];
          const pending = questions.map((_, i) => i).filter((i) => picked[i] != null && !sub[i]);
          const unselected = questions.map((_, i) => i).filter((i) => picked[i] == null);
          if (unselected.length) return toast(`还有 ${unselected.length} 道题没选，先选完再一起提交`);
          let n = 0;
          pending.forEach((i) => { if (submitOne(i)) n += 1; });
          if (n) afterSubmit(n);
          return;
        }

        if (oneBtn) {
          const qi = +oneBtn.dataset.submit;
          if (submitOne(qi)) afterSubmit(1);
          return;
        }

        if (optBtn) {
          const qEl = optBtn.closest('.q');
          const qi = +qEl.dataset.q;
          if ((state.progress.sub?.[cid] || [])[qi]) { toast('本题已提交，答案不可更改'); return; }
          const picked = +optBtn.dataset.opt;
          state.progress.quiz = state.progress.quiz || {};
          const arr = state.progress.quiz[cid] || new Array(questions.length).fill(null);
          arr[qi] = picked;
          state.progress.quiz[cid] = arr;
          saveProgress();
          refresh();
          const btn = $(`[data-submit="${qi}"]`, quiz);
          if (btn) btn.disabled = false;
        }
      };
    });
    // 完成标记
    $$('[data-done]').forEach((btn) => {
      btn.onclick = () => {
        if (!state.user) { location.href = '/login?next=' + encodeURIComponent(location.pathname); return; }
        const id = btn.dataset.done;
        const now = !isDone(id);
        if (now) state.progress.done[id] = true; else delete state.progress.done[id];
        saveProgress();
        btn.textContent = now ? '取消完成标记' : '标记本章完成';
        btn.classList.toggle('primary', !now);
        renderSidebar(id);
        toast(now ? '已标记完成，进度已同步' : '已取消完成标记');
      };
    });
    // 认证页事件
    $$('[data-tab]').forEach((b) => {
      b.onclick = () => { authTab = b.dataset.tab; authStage = 'form'; authMsg = null; authCtx = {}; render(); };
    });
    const form = $('#authForm');
    if (form) form.onsubmit = (e) => { e.preventDefault(); submitAuth(); };
    const bindBtn = $('#bindSubmit'); if (bindBtn) bindBtn.onclick = submitBind;
    const twoBtn = $('#twofaSubmit'); if (twoBtn) twoBtn.onclick = submitTwofa;
    const retry = $('[data-retry-bind]');
    if (retry) retry.onclick = async () => {
      authStage = 'form'; authMsg = { type: 'ok', text: '请用同一个用户名重新注册以生成新密钥' }; render();
    };
    const reset = $('[data-reset-auth]');
    if (reset) reset.onclick = () => { authStage = 'form'; authCtx = {}; authMsg = null; render(); };
    const copySecret = $('[data-copy-secret]');
    if (copySecret) copySecret.onclick = () => {
      navigator.clipboard?.writeText(authCtx.secret || '').then(() => { copySecret.textContent = '已复制'; });
    };
    $$('#code, #username, #password').forEach((el) => {
      el.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          if ($('#bindSubmit')) submitBind();
          else if ($('#twofaSubmit')) submitTwofa();
          else if ($('#authSubmit')) submitAuth();
        }
      });
    });
    // 错题本：移除 / 清空
    $$('[data-drop]').forEach((btn) => {
      btn.onclick = () => {
        const key = btn.dataset.drop;
        if (state.progress.wrong) delete state.progress.wrong[key];
        saveProgress();
        renderSidebar('wrong');
        render();
        toast('已从错题本移除');
      };
    });
    const cw = $('#clearWrong');
    if (cw) cw.onclick = () => {
      state.progress.wrong = {};
      saveProgress();
      renderSidebar('wrong');
      render();
      toast('错题本已清空');
    };
    // 我的学习
    const lb = $('#logoutBtn');
    if (lb) lb.onclick = async () => {
      await api('/api/auth/logout', { method: 'POST' });
      state.user = null;
      renderTopbar();
      toast('已退出登录');
      navigate('/');
    };
    const cl = $('#clearLocal');
    if (cl) cl.onclick = () => {
      store.del(PKEY());
      state.progress = { done: {}, quiz: {}, sub: {}, wrong: {} };
      render();
      toast('本机缓存已清除（账号内进度未受影响）');
    };
    // 顶栏 & 侧栏
    renderTopbar();
    const active = route.view === 'chapter' ? route.id
      : route.view === 'me' ? 'me'
      : route.view === 'wrong' ? 'wrong'
      : route.view === 'chapters' ? 'chapters' : 'home';
    renderSidebar(active);

    // 页脚边缘信息
    const ei = $('#edgeInfo');
    if (ei) {
      fetch('/api/health').then((r) => r.json()).then((j) => {
        if (j && j.colo) ei.textContent = `Edge · ${j.colo} · ${j.region || 'auto'}`;
      }).catch(() => {});
    }
    // 阅读进度 & TOC 高亮
    bindReading(route);
  }

  let scrollHandler = null;
  function bindReading(route) {
    if (scrollHandler) { window.removeEventListener('scroll', scrollHandler); scrollHandler = null; }
    const bar = $('#readbar');
    if (route.view !== 'chapter') { if (bar) bar.style.width = '0'; return; }
    const tocLinks = $$('[data-toc]');
    scrollHandler = () => {
      const doc = document.documentElement;
      const max = doc.scrollHeight - window.innerHeight;
      const p = max > 0 ? Math.min(100, (window.scrollY / max) * 100) : 0;
      if (bar) bar.style.width = p + '%';
      let current = null;
      $$('.prose h2').forEach((h) => {
        if (h.getBoundingClientRect().top <= 120) current = h.id;
      });
      tocLinks.forEach((a) => a.classList.toggle('on', a.getAttribute('href') === '#' + current));
    };
    scrollHandler();
    window.addEventListener('scroll', scrollHandler, { passive: true });
  }

  /* ---------------- 路由 ---------------- */
  function parseRoute() {
    const p = location.pathname.replace(/\/+$/, '') || '/';
    if (p === '/') return { view: 'home' };
    if (p === '/chapters') return { view: 'chapters' };
    if (p.startsWith('/ch/')) return { view: 'chapter', id: decodeURIComponent(p.slice(4)) };
    if (p === '/login') return { view: 'login' };
    if (p === '/me') return { view: 'me' };
    if (p === '/wrong') return { view: 'wrong' };
    return { view: 'notfound' };
  }

  function render() {
    const route = parseRoute();
    const host = $('#view');
    const toc = $('#tocHost');
    if (toc) toc.innerHTML = '';
    $('#sidebar')?.classList.remove('open');

    if (route.view === 'chapter') {
      host.className = 'article';
      host.innerHTML = viewChapter(route.id);
      if (toc) toc.innerHTML = viewChapterToc(route.id);
      const c = state.course.chapters.find((x) => x.id === route.id);
      document.title = (c ? c.title + ' · ' : '') + state.course.title;
    } else if (route.view === 'chapters') {
      host.className = 'wide';
      host.innerHTML = viewChapters();
      document.title = '全部章节 · ' + state.course.title;
    } else if (route.view === 'login') {
      host.className = 'wide';
      host.innerHTML = viewLogin();
      document.title = '登录 · ' + state.course.title;
    } else if (route.view === 'me') {
      host.className = 'wide';
      host.innerHTML = viewMe();
      document.title = '我的学习 · ' + state.course.title;
    } else if (route.view === 'wrong') {
      host.className = 'wide';
      host.innerHTML = viewWrong();
      document.title = '错题本 · ' + state.course.title;
    } else if (route.view === 'notfound') {
      host.className = 'article';
      host.innerHTML = `<h1 class="chapter-title">页面不存在</h1><p style="color:var(--muted)">返回<a href="/">首页</a>继续学习。</p>`;
    } else {
      host.className = 'wide';
      host.innerHTML = viewHome();
      document.title = state.course.title;
    }
    afterRender(route);
    window.scrollTo({ top: 0, behavior: 'instant' });
    if (route.view === 'login' && authStage === 'twofa') setTimeout(() => $('#code')?.focus(), 80);
  }

  function navigate(href) {
    history.pushState({}, '', href);
    render();
  }

  let toastTimer = null;
  function toast(msg) {
    let el = $('.toast');
    if (!el) { el = document.createElement('div'); el.className = 'toast'; document.body.appendChild(el); }
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2400);
  }

  /* ---------------- 启动 ---------------- */
  async function boot() {
    initTheme();
    $('#themeBtn').onclick = () => setTheme(state.theme === 'dark' ? 'light' : 'dark');
    $('#menuBtn').onclick = () => $('#sidebar').classList.toggle('open');

    document.addEventListener('click', (e) => {
      const a = e.target.closest('a');
      if (!a) return;
      const href = a.getAttribute('href');
      if (!href || !href.startsWith('/') || href.startsWith('/api/') || a.target === '_blank' || e.metaKey || e.ctrlKey || e.shiftKey) return;
      e.preventDefault();
      navigate(href);
    });
    window.addEventListener('popstate', render);

    // 数据：先课程，再会话（并行更快）
    const [courseRes, meRes] = await Promise.all([api('/api/course'), api('/api/auth/me')]);
    if (!courseRes.ok || !courseRes.data.course) {
      $('#view').innerHTML = `<div class="article"><h1 class="chapter-title">课程数据加载失败</h1>
        <p style="color:var(--muted)">请刷新重试；若持续失败，检查 <code class="inline">/api/course</code> 是否可用。</p></div>`;
      return;
    }
    state.course = courseRes.data.course;
    if (state.course.accent) {
      document.documentElement.style.setProperty('--accent', state.course.accent);
      document.documentElement.style.setProperty('--accent-soft', hexToRgba(state.course.accent, 0.10));
      document.documentElement.style.setProperty('--accent-line', hexToRgba(state.course.accent, 0.32));
    }
    if (state.course.accent2) document.documentElement.style.setProperty('--accent-2', state.course.accent2);
    $('#brandTitle').textContent = state.course.title;
    $('#brandSub').textContent = state.course.subtitle || '';

    state.user = meRes.ok ? meRes.data.user : null;
    loadLocalProgress();
    if (state.user) await syncProgressFromServer();

    render();
    bindSearch();
    renderTopbar();
  }

  document.addEventListener('DOMContentLoaded', boot);
})();
