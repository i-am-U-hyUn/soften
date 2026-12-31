/* Soften — UI wiring · KO/EN · BYOK settings · copy · AI polish */
(function () {
  'use strict';

  var SETTINGS_KEY = 'soften.settings.v1';
  var STRENGTH_KEY = 'soften.strength.v1';
  var LANG_KEY = 'soften.lang.v1';
  var DEFAULT_MODEL = { gemini: 'gemini-2.5-flash', openai: 'gpt-4o-mini' };

  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  /* ───────── interface strings ───────── */

  var I18N = {
    ko: {
      docTitle: 'Soften — 비즈니스 완충 에디터',
      metaDesc: '거칠게 던진 말을 그럴듯한 비즈니스 문장으로. 임원·동료·고객사·1:1 피드백 네 가지 톤으로 부드럽게 바꿔 드립니다.',
      settingsBtn: '설정',
      settingsTitleHtml: 'AI로 한 번 더 다듬기 <span class="opt">선택</span>',
      settingsClose: '닫기',
      settingsLede: '기본 변환은 브라우저 안에서 바로 동작합니다. 내 Gemini·OpenAI 키를 연결하면, 어려운 문장이나 복잡한 상황도 AI가 한 번 더 다듬어 줍니다.',
      providerLabel: 'AI 제공자',
      modelLabel: '모델',
      keyLabel: 'API 키',
      saveKey: '저장',
      deleteKey: '키 삭제',
      settingsNoteHtml: '키는 이 브라우저(<code>localStorage</code>)에만 저장되고 서버로 보내지 않아요. <strong>‘AI로 더 다듬기’</strong>를 누를 때만 입력한 문장과 함께 선택한 AI 제공자에게 전송됩니다. 공용 기기에서는 키를 저장하지 마세요.',
      heroH1Html: '거칠게 던지고,<br>보내도 되는 말로.',
      lede: '어순이 뒤섞여도, 반말이어도 괜찮아요. 머릿속에 떠오른 그대로 적으면 네 가지 톤으로 완충해 드립니다.',
      rawAria: '거친 문장 입력',
      placeholder: '예: A가 늦게 줘서 다 망함',
      hint: '떠오른 그대로 · Ctrl/⌘ + Enter로 정리',
      clear: '지우기',
      samplesAria: '예시 문장',
      hlAria: '직격탄 감지',
      strengthLabel: '완충 강도',
      seg0: '담백', seg1: '표준', seg2: '완충',
      resultsH2: '보낼 수 있는 문장',
      resultsAria: '변환 결과',
      emptyHtml: '위에 거친 문장을 적으면<br>여기에 네 가지 톤의 문장이 나타납니다.',
      resultsFoot: '룰 기반 변환은 이 브라우저 안에서만 이뤄지고, 적은 내용은 어디에도 저장·전송되지 않아요.',
      footText: '거친 말은 놔두고, 사실은 남기고, 관계는 지키는 비즈니스 문장 편집기.',
      aiBtn: 'AI로 더 다듬기',
      aiBusy: 'AI가 다듬는 중…',
      aiRevert: '룰 결과로 되돌리기',
      aiThinking: function (p) { return p + '가 문장을 다듬고 있어요…'; },
      aiOk: 'AI가 다듬은 문장이에요. 사실은 그대로 두고 표현만 부드럽게 바꿨습니다.',
      aiErr: function (msg) { return 'AI 변환에 실패했어요: ' + msg + ' 아래 룰 결과를 그대로 보내도 괜찮아요.'; },
      savedKey: '저장된 키가 이 브라우저에 있습니다.',
      saved: '저장됨 — 이 브라우저에만 보관합니다.',
      needKey: 'API 키를 입력해 주세요.',
      deleted: '삭제됨 — 이제 룰 엔진만 사용합니다.',
      memo: { blame: '대상 대신 상황으로', judgment: '사실과 영향만', command: '부탁으로' },
      memoCalm: '직격탄 표현이 눈에 띄지 않아요. 그대로 보내도 괜찮은 담백한 문장이에요.',
      langNoteEn: '영어 입력을 감지해 영어 톤으로 변환했어요.',
      langNoteEnBtn: 'EN 화면으로',
      langNoteKo: '한국어 입력을 감지했어요.',
      langNoteKoBtn: 'KO 화면으로',
      copy: '복사', copied: '복사됨', copyFail: '복사 실패',
      copyAria: function (name) { return name + ' 문장 복사'; }
    },
    en: {
      docTitle: 'Soften — Business Tone Editor',
      metaDesc: 'Rough thoughts in, send-ready lines out. Soften blunt messages into four business tones — executive, peer, client, and 1:1 feedback.',
      settingsBtn: 'Settings',
      settingsTitleHtml: 'AI polish <span class="opt">optional</span>',
      settingsClose: 'Close',
      settingsLede: 'The basic conversion runs right in your browser. Connect your own Gemini or OpenAI key and AI will polish difficult or complex messages one more time.',
      providerLabel: 'AI provider',
      modelLabel: 'Model',
      keyLabel: 'API key',
      saveKey: 'Save',
      deleteKey: 'Delete key',
      settingsNoteHtml: 'Your key is stored only in this browser (<code>localStorage</code>) and never sent to a server. It goes to the AI provider you choose, together with your message, only when you press <strong>“Refine with AI.”</strong> Don’t save a key on a shared device.',
      heroH1Html: 'Say it raw.<br>Send it right.',
      lede: 'Messy word order or a blunt tone is fine. Type what’s on your mind and we’ll turn it into four business-ready tones.',
      rawAria: 'Raw message',
      placeholder: 'e.g. A sent it late and ruined everything',
      hint: 'Type it as it comes · Ctrl/⌘ + Enter to soften',
      clear: 'Clear',
      samplesAria: 'Example lines',
      hlAria: 'Sharp-edge check',
      strengthLabel: 'Softening level',
      seg0: 'Direct', seg1: 'Standard', seg2: 'Diplomatic',
      resultsH2: 'Ready-to-send lines',
      resultsAria: 'Results',
      emptyHtml: 'Type a rough line above and<br>four tones will appear here.',
      resultsFoot: 'The rule-based conversion runs entirely in this browser — nothing you type is stored or sent.',
      footText: 'Drop the edge, keep the facts, protect the relationship — a business tone editor.',
      aiBtn: 'Refine with AI',
      aiBusy: 'AI is polishing…',
      aiRevert: 'Back to rule version',
      aiThinking: function (p) { return p + ' is polishing the message…'; },
      aiOk: 'AI-polished versions. The facts are unchanged — only the phrasing is softer.',
      aiErr: function (msg) { return 'AI refinement failed: ' + msg + ' You can still send the rule version below.'; },
      savedKey: 'A saved key is stored in this browser.',
      saved: 'Saved — kept only in this browser.',
      needKey: 'Please enter an API key.',
      deleted: 'Deleted — now using the rule engine only.',
      memo: { blame: 'talk about the work, not the person', judgment: 'stick to facts and impact', command: 'rephrase as a request' },
      memoCalm: 'Nothing sharp stands out — this reads plainly enough to send as is.',
      langNoteEn: 'English input detected — softened into English tones.',
      langNoteEnBtn: 'Switch to EN',
      langNoteKo: 'Korean input detected — softened into English.',
      langNoteKoBtn: 'View in Korean',
      copy: 'Copy', copied: 'Copied', copyFail: 'Copy failed',
      copyAria: function (name) { return 'Copy: ' + name; }
    }
  };

  var els = {
    input: $('rawInput'), clearBtn: $('clearBtn'),
    chips: Array.prototype.slice.call(document.querySelectorAll('.chip')),
    langBtns: Array.prototype.slice.call(document.querySelectorAll('.lang-btn')),
    langNote: $('langNote'),
    hlCard: $('hlCard'), hlText: $('hlText'), hlMemo: $('hlMemo'), hlAnalysis: $('hlAnalysis'),
    segs: Array.prototype.slice.call(document.querySelectorAll('.seg')),
    strengthLabel: $('strengthLabel'), strengthNote: $('strengthNote'),
    emptyState: $('emptyState'), cards: $('toneCards'), aiBtn: $('aiBtn'), aiStatus: $('aiStatus'),
    settingsBtn: $('settingsBtn'), settingsPanel: $('settingsPanel'), settingsClose: $('settingsClose'),
    aiDot: $('aiDot'), providerBtns: Array.prototype.slice.call(document.querySelectorAll('.provider-btn')),
    modelInput: $('modelInput'), keyInput: $('keyInput'), saveKeyBtn: $('saveKeyBtn'),
    deleteKeyBtn: $('deleteKeyBtn'), settingsStatus: $('settingsStatus')
  };

  var state = {
    lang: 'ko',
    outLang: 'ko',
    provider: 'gemini',
    key: '',
    model: '',
    strength: 1,
    res: null,
    currentTones: {},
    aiTones: null,
    busy: false,
    inputTimer: null
  };

  /* ───────── storage ───────── */

  function loadState() {
    try {
      var raw = localStorage.getItem(SETTINGS_KEY);
      if (raw) {
        var s = JSON.parse(raw);
        if (s && typeof s === 'object') {
          if (s.provider === 'gemini' || s.provider === 'openai') state.provider = s.provider;
          if (typeof s.key === 'string') state.key = s.key;
          if (typeof s.model === 'string') state.model = s.model;
        }
      }
      var st = localStorage.getItem(STRENGTH_KEY);
      if (st === '0' || st === '1' || st === '2') state.strength = parseInt(st, 10);
      var lg = localStorage.getItem(LANG_KEY);
      if (lg === 'ko' || lg === 'en') state.lang = lg;
    } catch (e) { /* storage blocked → defaults */ }
  }
  function saveSettings() {
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify({ provider: state.provider, key: state.key, model: state.model })); } catch (e) {}
  }
  function saveStrength() {
    try { localStorage.setItem(STRENGTH_KEY, String(state.strength)); } catch (e) {}
  }
  function saveLang() {
    try { localStorage.setItem(LANG_KEY, state.lang); } catch (e) {}
  }

  function hasKey() { return !!(state.key && state.key.trim()); }
  function modelFor(provider) { return (state.model && state.model.trim()) || DEFAULT_MODEL[provider]; }
  function sampleList() { return state.lang === 'en' ? SOFTEN.EN.SAMPLES : SOFTEN.SAMPLES; }
  function strengthList() { return state.lang === 'en' ? SOFTEN.EN.STRENGTHS : SOFTEN.STRENGTHS; }
  function toneList(lang) { return lang === 'en' ? SOFTEN.EN.TONES : SOFTEN.TONES; }

  /* ───────── highlight + editor's memo ───────── */

  function renderHighlight(res) {
    var raw = res.analysis.raw;
    var hl = res.highlights;
    var html = '';
    var pos = 0;
    hl.forEach(function (h) {
      html += esc(raw.slice(pos, h.start));
      html += '<mark class="hl hl-' + h.type + '">' + esc(raw.slice(h.start, h.end)) + '</mark>';
      pos = h.end;
    });
    html += esc(raw.slice(pos));
    els.hlText.innerHTML = html;

    var N = I18N[state.lang];
    var items = [];
    var groups = {};
    var order = [];
    var seen = {};
    function quote(t) { return '<span class="memo-from">“' + esc(t) + '”</span>'; }
    hl.forEach(function (h) {
      var txt = raw.slice(h.start, h.end).replace(/\s+/g, ' ');
      var key = h.type + '|' + txt.toLowerCase();
      if (seen[key]) return;
      seen[key] = 1;
      if (h.type === 'nuance') {
        var n = null;
        (res.nuances || []).forEach(function (x) {
          if (x.start === h.start && x.end === h.end) n = x;
        });
        if (!n) return;
        var why = n.why && n.why[state.lang] ? ' (' + n.why[state.lang] + ')' : '';
        items.push(quote(txt) + ' → ' + esc(n.to.slice(0, 2).join(' / ')) + esc(why));
      } else if (N.memo[h.type]) {
        if (!groups[h.type]) { groups[h.type] = []; order.push(h.type); }
        groups[h.type].push(txt);
      }
    });
    order.forEach(function (type) {
      items.push(groups[type].map(quote).join(', ') + ' → ' + esc(N.memo[type]));
    });
    if (items.length > 5) items = items.slice(0, 5);
    if (items.length) {
      els.hlMemo.className = 'hl-memo';
      els.hlMemo.innerHTML = items.join('<span class="memo-sep"> · </span>');
    } else {
      els.hlMemo.className = 'hl-memo calm';
      els.hlMemo.textContent = N.memoCalm;
    }

    var a = res.analysis;
    var isEn = res.lang === 'en';
    var catLabel = isEn ? SOFTEN.EN.CAT_LABEL : SOFTEN.CAT_LABEL;
    var T = isEn ? SOFTEN.EN.TEXT : SOFTEN.KO_TEXT;
    var parts = [];
    if (a.target || a.who) parts.push(T.aWho + (a.target || a.who));
    if (a.issues.length) parts.push(T.aIssue + a.issues.map(function (i) { return catLabel[i] || i; }).join(' · '));
    if (a.impactExplicit) parts.push(T.aImpact + a.impact);
    if (a.urgent) parts.push(T.aUrgent);
    els.hlAnalysis.textContent = T.aPrefix + (parts.length ? parts.join(' · ') : T.aNone);
  }

  /* ───────── tone rows ───────── */

  function copyWord(lang, kind) {
    var M = I18N[lang === 'en' ? 'en' : 'ko'];
    return kind === 'copied' ? M.copied : (kind === 'fail' ? M.copyFail : M.copy);
  }

  function renderCards(tones, isAi, lang) {
    var M = I18N[lang === 'en' ? 'en' : 'ko'];
    state.currentTones = {};
    var html = '';
    tones.forEach(function (t) {
      state.currentTones[t.id] = t.text;
      html += '<article class="tone-row' + (isAi ? ' is-ai' : '') + '" data-tone="' + t.id + '">' +
        '<h3 class="tone-name">' + esc(t.name) + '</h3>' +
        '<button class="copy-link" type="button" data-copy="' + t.id + '" aria-label="' + esc(M.copyAria(t.name)) + '">' + esc(M.copy) + '</button>' +
        '<p class="tone-desc">' + esc(t.desc) + '</p>' +
        '<p class="tone-text">' + esc(t.text) + '</p>' +
        '</article>';
    });
    els.cards.innerHTML = html;
  }

  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text).then(function () { return true; }, function () { return legacyCopy(text); });
    }
    return Promise.resolve(legacyCopy(text));
  }
  function legacyCopy(text) {
    try {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed'; ta.style.top = '-1000px'; ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select(); ta.setSelectionRange(0, ta.value.length);
      var ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch (e) { return false; }
  }

  els.cards.addEventListener('click', function (ev) {
    var btn = ev.target.closest ? ev.target.closest('[data-copy]') : null;
    if (!btn) return;
    var id = btn.getAttribute('data-copy');
    var text = state.currentTones[id] || '';
    if (!text) return;
    var lang = state.outLang === 'en' ? 'en' : 'ko';
    copyText(text).then(function (ok) {
      if (ok) {
        btn.classList.add('copied');
        btn.textContent = copyWord(lang, 'copied');
      } else {
        btn.textContent = copyWord(lang, 'fail');
      }
      setTimeout(function () {
        btn.classList.remove('copied');
        btn.textContent = copyWord(lang, 'copy');
      }, 1600);
    });
  });

  /* ───────── render ───────── */

  function hideAiStatus() {
    els.aiStatus.hidden = true;
    els.aiStatus.className = 'ai-status';
    els.aiStatus.innerHTML = '';
  }
  function showAiStatus(kind, msg, withRevert) {
    els.aiStatus.hidden = false;
    els.aiStatus.className = 'ai-status' + (kind ? (' ' + kind) : '');
    els.aiStatus.innerHTML = esc(msg) + (withRevert ? ' <button class="quiet-link" type="button" id="aiRevert">' + esc(I18N[state.lang].aiRevert) + '</button>' : '');
  }
  els.aiStatus.addEventListener('click', function (ev) {
    if (ev.target && ev.target.id === 'aiRevert') {
      state.aiTones = null;
      hideAiStatus();
      if (state.res) renderCards(state.res.tones, false, state.res.lang);
    }
  });

  function updateAiBtn() {
    var N = I18N[state.lang];
    var show = hasKey() && !!els.input.value.trim();
    els.aiBtn.hidden = !show;
    els.aiBtn.disabled = state.busy;
    els.aiBtn.textContent = state.busy ? N.aiBusy : N.aiBtn;
  }
  function updateAiDot() { els.aiDot.hidden = !hasKey(); }

  function detectInputLang(raw) {
    if (/[가-힣]/.test(raw)) return 'ko';
    if (/[A-Za-z]/.test(raw)) return 'en';
    return state.lang;
  }

  function computeResult(raw) {
    var inLang = detectInputLang(raw);
    if (state.lang === 'en') {
      return inLang === 'ko' ? SOFTEN.reframeKoToEn(raw, state.strength) : SOFTEN.reframeEn(raw, state.strength);
    }
    return inLang === 'en' ? SOFTEN.reframeEn(raw, state.strength) : SOFTEN.reframe(raw, state.strength);
  }

  function renderLangNote(raw) {
    var N = I18N[state.lang];
    var inLang = detectInputLang(raw);
    if (state.lang === 'ko' && inLang === 'en') {
      els.langNote.hidden = false;
      els.langNote.innerHTML = esc(N.langNoteEn) + ' <button class="quiet-link" type="button" id="langNoteBtn">' + esc(N.langNoteEnBtn) + '</button>';
    } else if (state.lang === 'en' && inLang === 'ko') {
      els.langNote.hidden = false;
      els.langNote.innerHTML = esc(N.langNoteKo) + ' <button class="quiet-link" type="button" id="langNoteBtn">' + esc(N.langNoteKoBtn) + '</button>';
    } else {
      els.langNote.hidden = true;
      els.langNote.innerHTML = '';
    }
  }

  function render() {
    var raw = els.input.value;
    state.aiTones = null;
    hideAiStatus();

    if (!raw.trim()) {
      state.res = null;
      state.currentTones = {};
      state.outLang = state.lang;
      els.cards.innerHTML = '';
      els.cards.hidden = true;
      els.hlCard.hidden = true;
      els.langNote.hidden = true;
      els.emptyState.hidden = false;
      updateAiBtn();
      return;
    }

    var res = computeResult(raw);
    state.res = res;
    state.outLang = res.lang;
    renderHighlight(res);
    renderCards(res.tones, false, res.lang);
    els.emptyState.hidden = true;
    els.cards.hidden = false;
    els.hlCard.hidden = false;
    renderLangNote(raw);
    updateAiBtn();
  }

  /* ───────── strength ───────── */

  function applyStrengthUi() {
    var s = strengthList()[state.strength];
    els.strengthNote.textContent = s.note;
    els.segs.forEach(function (seg) {
      var lvl = parseInt(seg.getAttribute('data-level'), 10);
      seg.setAttribute('aria-checked', lvl === state.strength ? 'true' : 'false');
    });
  }
  function selectStrength(level) {
    if (level < 0 || level > 2 || level === state.strength) return;
    state.strength = level;
    saveStrength();
    applyStrengthUi();
    render();
  }
  els.segs.forEach(function (seg) {
    seg.addEventListener('click', function () {
      selectStrength(parseInt(seg.getAttribute('data-level'), 10));
    });
    seg.addEventListener('keydown', function (ev) {
      if (ev.key !== 'ArrowLeft' && ev.key !== 'ArrowRight') return;
      ev.preventDefault();
      var cur = parseInt(seg.getAttribute('data-level'), 10);
      var next = ev.key === 'ArrowRight' ? Math.min(2, cur + 1) : Math.max(0, cur - 1);
      selectStrength(next);
      els.segs[next].focus();
    });
  });

  /* ───────── input & samples ───────── */

  function onInput() {
    if (state.inputTimer) clearTimeout(state.inputTimer);
    state.inputTimer = setTimeout(function () { state.inputTimer = null; render(); }, 110);
  }
  els.input.addEventListener('input', onInput);
  els.input.addEventListener('keydown', function (ev) {
    if ((ev.metaKey || ev.ctrlKey) && ev.key === 'Enter') {
      ev.preventDefault();
      if (state.inputTimer) { clearTimeout(state.inputTimer); state.inputTimer = null; }
      render();
    }
  });

  els.chips.forEach(function (chip) {
    chip.addEventListener('click', function () {
      var idx = parseInt(chip.getAttribute('data-sample'), 10);
      var sample = sampleList()[idx];
      if (!sample) return;
      els.input.value = sample.text;
      render();
    });
  });

  els.clearBtn.addEventListener('click', function () {
    els.input.value = '';
    render();
    els.input.focus();
  });

  /* ───────── language toggle ───────── */

  function applyUiLang() {
    var L = state.lang;
    var N = I18N[L];
    document.documentElement.lang = L;
    document.title = N.docTitle;
    var md = document.querySelector('meta[name="description"]');
    if (md) md.setAttribute('content', N.metaDesc);
    Array.prototype.forEach.call(document.querySelectorAll('[data-i18n]'), function (el) {
      el.textContent = N[el.getAttribute('data-i18n')];
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-i18n-html]'), function (el) {
      el.innerHTML = N[el.getAttribute('data-i18n-html')];
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-i18n-placeholder]'), function (el) {
      el.setAttribute('placeholder', N[el.getAttribute('data-i18n-placeholder')]);
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-i18n-aria]'), function (el) {
      el.setAttribute('aria-label', N[el.getAttribute('data-i18n-aria')]);
    });
    els.langBtns.forEach(function (b) {
      b.setAttribute('aria-checked', b.getAttribute('data-lang') === L ? 'true' : 'false');
    });
    var samples = sampleList();
    els.chips.forEach(function (chip, i) {
      if (samples[i]) chip.textContent = samples[i].text;
    });
    applyStrengthUi();
    updateAiDot();
    render();
  }

  function setLang(L) {
    if (L !== 'ko' && L !== 'en') return;
    if (L === state.lang) return;
    var cur = els.input.value.trim();
    var wasSample = sampleList().some(function (s) { return s.text.trim() === cur; });
    state.lang = L;
    saveLang();
    var nextSamples = sampleList();
    if (!cur || wasSample) els.input.value = nextSamples[0].text;
    applyUiLang();
    updateAiBtn();
  }

  els.langBtns.forEach(function (btn) {
    btn.addEventListener('click', function () { setLang(btn.getAttribute('data-lang')); });
    btn.addEventListener('keydown', function (ev) {
      if (ev.key !== 'ArrowLeft' && ev.key !== 'ArrowRight') return;
      ev.preventDefault();
      setLang(state.lang === 'ko' ? 'en' : 'ko');
    });
  });

  els.langNote.addEventListener('click', function (ev) {
    if (ev.target && ev.target.id === 'langNoteBtn') setLang(state.lang === 'ko' ? 'en' : 'ko');
  });

  /* ───────── settings (BYOK) ───────── */

  function activeProvider() {
    var btn = els.providerBtns.filter(function (b) { return b.getAttribute('aria-checked') === 'true'; })[0];
    return btn ? btn.getAttribute('data-provider') : state.provider;
  }
  function setProviderUi(p) {
    els.providerBtns.forEach(function (b) {
      b.setAttribute('aria-checked', b.getAttribute('data-provider') === p ? 'true' : 'false');
    });
  }
  function openSettings() {
    var N = I18N[state.lang];
    els.settingsPanel.hidden = false;
    els.settingsBtn.setAttribute('aria-expanded', 'true');
    setProviderUi(state.provider);
    els.modelInput.value = modelFor(state.provider);
    els.keyInput.value = state.key || '';
    els.modelInput.placeholder = DEFAULT_MODEL[state.provider];
    els.settingsStatus.textContent = hasKey() ? N.savedKey : '';
    els.settingsStatus.className = 'settings-status';
  }
  function closeSettings() {
    els.settingsPanel.hidden = true;
    els.settingsBtn.setAttribute('aria-expanded', 'false');
    els.settingsBtn.focus();
  }
  els.settingsBtn.addEventListener('click', function () {
    if (els.settingsPanel.hidden) openSettings(); else closeSettings();
  });
  els.settingsClose.addEventListener('click', closeSettings);

  els.providerBtns.forEach(function (btn) {
    btn.addEventListener('click', function () {
      var p = btn.getAttribute('data-provider');
      var prevDefault = DEFAULT_MODEL[activeProvider()];
      var nextDefault = DEFAULT_MODEL[p];
      setProviderUi(p);
      els.modelInput.placeholder = nextDefault;
      var cur = els.modelInput.value.trim();
      if (!cur || cur === prevDefault || cur === DEFAULT_MODEL.gemini || cur === DEFAULT_MODEL.openai) {
        els.modelInput.value = nextDefault;
      }
    });
  });

  els.saveKeyBtn.addEventListener('click', function () {
    var N = I18N[state.lang];
    var provider = activeProvider();
    var key = els.keyInput.value.trim();
    var model = els.modelInput.value.trim() || DEFAULT_MODEL[provider];
    if (!key) {
      els.settingsStatus.textContent = N.needKey;
      els.settingsStatus.className = 'settings-status err';
      els.keyInput.focus();
      return;
    }
    state.provider = provider;
    state.key = key;
    state.model = model;
    saveSettings();
    updateAiDot();
    updateAiBtn();
    els.settingsStatus.textContent = N.saved;
    els.settingsStatus.className = 'settings-status';
  });

  els.deleteKeyBtn.addEventListener('click', function () {
    var N = I18N[state.lang];
    state.key = '';
    state.model = '';
    saveSettings();
    els.keyInput.value = '';
    els.modelInput.value = DEFAULT_MODEL[state.provider];
    updateAiDot();
    updateAiBtn();
    state.aiTones = null;
    hideAiStatus();
    if (state.res) renderCards(state.res.tones, false, state.res.lang);
    els.settingsStatus.textContent = N.deleted;
    els.settingsStatus.className = 'settings-status';
  });

  document.addEventListener('keydown', function (ev) {
    if (ev.key === 'Escape' && !els.settingsPanel.hidden) closeSettings();
  });

  /* ───────── AI polish (BYOK) ───────── */

  function buildPromptKo(raw, strength) {
    var guide = [
      '담백 직설: 짧고 간결하게. 사실과 할 일만 1~2문장.',
      '표준 비즈니스: 사실·영향·다음 행동을 균형 있게 2문장.',
      '초완충 외교: 상대의 부담을 덜고 함께 풀어가는 표현으로 2~3문장.'
    ][strength];
    return [
      '당신은 한국 기업 환경의 비즈니스 커뮤니케이션 코치입니다.',
      '아래 <원문>은 화자가 머릿속에 떠오른 대로 거칠게 적은 메모입니다. 어순이 뒤섞여 있거나 반말·비난·명령조여도 그대로 읽어 주세요.',
      '원문의 사실(누가/무엇이/무엇을/왜)은 유지하되, 관계가 상하지 않도록 4가지 톤으로 다시 씁니다.',
      '규칙:',
      '1) 원문에 없는 구체적인 숫자·날짜·이름·약속을 지어내지 마세요.',
      '2) 원문의 인물이나 팀을 탓하는 표현을 쓰지 마세요. 필요하면 담당·과정·기준 중심으로만 표현하세요.',
      '3) 마크다운, 따옴표, 이모지 없이 보낼 수 있는 자연스러운 한국어 비즈니스 문장(습니다체)으로 쓰세요.',
      '4) 각 톤은 서로 문장이 겹치지 않게, 그 톤을 받는 사람에게 어울리게 쓰세요.',
      '',
      '완충 강도: ' + SOFTEN.STRENGTHS[strength].name + ' — ' + guide,
      '톤 정의:',
      '- exec: 임원/상사 보고용. 사실·영향·대안 중심. 누구 탓도 하지 않음. 2~3문장.',
      '- peer: 타부서/동료 협업용. 협조 요청과 다음 액션 중심. 상대 이름이 있으면 호칭으로 부름. 2~3문장.',
      '- client: 고객사/외부 메일용. 정중하고 책임감 있는 공식 표현. 내부 사람 이름은 밝히지 않음. 2~3문장.',
      '- feedback: 1:1 피드백용. 사람이 아니라 과정·기준 중심. 상대 이름이 있으면 호칭으로 부름. 2~3문장.',
      '',
      '<원문>',
      raw,
      '</원문>',
      '',
      '아래 JSON 형식으로만 답하세요: {"exec":"...","peer":"...","client":"...","feedback":"..."}'
    ].join('\n');
  }

  function buildPromptEn(raw, strength) {
    var guide = [
      'Direct: short and crisp — just the facts and the ask, 1–2 sentences.',
      'Standard: balance the facts, the impact, and the next step in 2 sentences.',
      'Diplomatic: ease the other person’s load and frame it as solving it together, 2–3 sentences.'
    ][strength];
    return [
      'You are a business communication coach for senior operators at top global tech companies.',
      'The <raw> below is a rough note written exactly as it came to mind — it may have messy word order, slang, blame, commands, or cultural and inclusive-language pitfalls (e.g. "Merry Christmas", "guys", "manpower", "ASAP", "you must").',
      'Keep the facts from the original (who / what happened / what was affected / why). Do NOT invent numbers, dates, names, or commitments. Rewrite the message in four tones.',
      'Rules:',
      '1) Do NOT produce literal translations or stiff phrasing. Write natural, idiomatic, blameless business English as used by senior operators at top tech companies.',
      '2) Never blame a person or team. Focus on the work, the process, and the next step.',
      "3) Check for subtle cultural, inclusive, and tone nuances (e.g., 'Merry Christmas' → 'Happy Holidays', 'guys' → 'team/everyone', 'manpower' → 'bandwidth/headcount', overly apologetic or pushy idioms). Use the neutral, inclusive equivalent.",
      '4) No markdown, quotes, or emoji — plain text that can be sent as is.',
      '5) Each tone should be distinct and fit the audience it is written for.',
      '6) If the raw note is in Korean, keep the facts and write the output in English.',
      '',
      'Softening level: ' + SOFTEN.EN.STRENGTHS[strength].name + ' — ' + guide,
      'Tone definitions:',
      '- exec: Executive / Manager update. Facts, impact, next step, blameless. 2–3 sentences.',
      '- peer: Cross-team / peer collaboration. Collaborative ask and a clear next action; greet a named person by name. 2–3 sentences.',
      '- client: Client / external email. Polite, accountable, formal; never name internal people. 2–3 sentences.',
      '- feedback: 1:1 feedback. Process-focused, not person-focused; greet a named person by name. 2–3 sentences.',
      '',
      '<raw>',
      raw,
      '</raw>',
      '',
      'Reply with JSON only: {"exec":"...","peer":"...","client":"...","feedback":"..."}'
    ].join('\n');
  }

  function buildPrompt(raw, strength, lang) {
    return lang === 'en' ? buildPromptEn(raw, strength) : buildPromptKo(raw, strength);
  }

  function parseAiJson(txt, lang) {
    var M = lang === 'en'
      ? { empty: 'The AI response came back empty.', format: "Couldn't read the AI response format.", missing: "The AI didn't return all four tones. Please try again." }
      : { empty: 'AI 응답이 비어 있어요.', format: 'AI 응답 형식을 읽지 못했어요.', missing: '네 가지 톤이 모두 오지 않았어요. 다시 시도해 주세요.' };
    if (!txt || !txt.trim()) throw new Error(M.empty);
    var s = txt.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
    var a = s.indexOf('{'), b = s.lastIndexOf('}');
    if (a < 0 || b < 0 || b <= a) throw new Error(M.format);
    var obj;
    try { obj = JSON.parse(s.slice(a, b + 1)); } catch (e) { throw new Error(M.format); }
    var out = {};
    for (var i = 0; i < SOFTEN.TONES.length; i++) {
      var id = SOFTEN.TONES[i].id;
      var v = obj[id];
      if (typeof v !== 'string' || !v.trim()) throw new Error(M.missing);
      out[id] = v.trim();
    }
    return out;
  }

  function statusMessage(status, lang) {
    if (lang === 'en') {
      if (status === 401 || status === 403) return "That API key doesn't seem right. Please check it in Settings.";
      if (status === 404) return "We couldn't find that model name. Please check the model in Settings.";
      if (status === 429) return 'AI usage limit reached. Please try again in a moment.';
      if (status >= 500) return 'The AI provider had a server issue. Please try again in a moment.';
      return 'The request was rejected (HTTP ' + status + '). Check the key and model in Settings.';
    }
    if (status === 401 || status === 403) return 'API 키가 올바르지 않은 것 같아요. 설정에서 키를 확인해 주세요.';
    if (status === 404) return '모델 이름을 찾을 수 없어요. 설정에서 모델을 확인해 주세요.';
    if (status === 429) return 'AI 사용 한도에 도달했어요. 잠시 후 다시 시도해 주세요.';
    if (status >= 500) return 'AI 제공자 서버에 문제가 있어요. 잠시 후 다시 시도해 주세요.';
    return '요청이 거부됐어요 (HTTP ' + status + '). 설정에서 키와 모델을 확인해 주세요.';
  }

  function callGemini(raw, strength, key, model, lang) {
    var url = 'https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(model) + ':generateContent?key=' + encodeURIComponent(key);
    var body = {
      contents: [{ role: 'user', parts: [{ text: buildPrompt(raw, strength, lang) }] }],
      generationConfig: { temperature: 0.4, responseMimeType: 'application/json' }
    };
    return fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    }).then(function (resp) {
      if (!resp.ok) {
        var err = new Error(statusMessage(resp.status, lang));
        err.status = resp.status;
        throw err;
      }
      return resp.json();
    }).then(function (data) {
      var cand = data && data.candidates && data.candidates[0];
      var parts = cand && cand.content && cand.content.parts;
      var text = parts ? parts.map(function (p) { return p.text || ''; }).join('') : '';
      return parseAiJson(text, lang);
    });
  }

  function callOpenAI(raw, strength, key, model, lang) {
    var sys = lang === 'en'
      ? 'You are a business communication coach for global tech companies. Reply only in the requested JSON format.'
      : '당신은 한국 기업 환경의 비즈니스 커뮤니케이션 코치입니다. 요청된 JSON 형식으로만 답합니다.';
    return fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + key },
      body: JSON.stringify({
        model: model,
        temperature: 0.4,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: sys },
          { role: 'user', content: buildPrompt(raw, strength, lang) }
        ]
      })
    }).then(function (resp) {
      if (!resp.ok) {
        var err = new Error(statusMessage(resp.status, lang));
        err.status = resp.status;
        throw err;
      }
      return resp.json();
    }).then(function (data) {
      var text = data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
      return parseAiJson(text, lang);
    });
  }

  function callAi(raw, strength, lang) {
    var key = state.key.trim();
    var provider = state.provider;
    var model = modelFor(provider);
    var p;
    if (provider === 'gemini') {
      p = callGemini(raw, strength, key, model, lang).catch(function (err) {
        // 모델이 사라졌으면 널리 쓰이는 기본 모델로 한 번만 다시 시도
        if (err && err.status === 404 && model !== 'gemini-2.0-flash') {
          return callGemini(raw, strength, key, 'gemini-2.0-flash', lang);
        }
        throw err;
      });
    } else {
      p = callOpenAI(raw, strength, key, model, lang);
    }
    return p.catch(function (err) {
      if (err && err.status) throw err;
      throw new Error(lang === 'en' ? "Couldn't send the request — a network error or browser block got in the way." : '네트워크 오류 또는 브라우저 차단으로 요청을 보내지 못했어요.');
    });
  }

  els.aiBtn.addEventListener('click', function () {
    var raw = els.input.value.trim();
    if (!raw || !hasKey() || state.busy) return;
    var promptLang = state.outLang === 'en' ? 'en' : 'ko';
    var N = I18N[state.lang];
    state.busy = true;
    updateAiBtn();
    showAiStatus('', N.aiThinking(state.provider === 'gemini' ? 'Gemini' : 'OpenAI'));
    callAi(raw, state.strength, promptLang).then(function (out) {
      state.aiTones = out;
      var lang = state.outLang === 'en' ? 'en' : 'ko';
      var tones = toneList(lang).map(function (t) {
        return { id: t.id, no: t.no, name: t.name, tag: t.tag, desc: t.desc, text: out[t.id] };
      });
      renderCards(tones, true, lang);
      showAiStatus('ok', N.aiOk, true);
    }).catch(function (err) {
      var msg = err && err.message ? err.message : (state.lang === 'en' ? 'Unknown error.' : '알 수 없는 오류');
      showAiStatus('err', N.aiErr(msg));
      if (state.res) renderCards(state.res.tones, false, state.res.lang);
    }).then(function () {
      state.busy = false;
      updateAiBtn();
    });
  });

  /* ───────── init ───────── */

  loadState();
  els.input.value = sampleList()[0].text;
  applyUiLang();
})();
