/* Soften v3 — input → four tones · output language toggle · copy · BYOK AI */
(function () {
  'use strict';

  var SETTINGS_KEY = 'soften.settings.v1';
  var STRENGTH_KEY = 'soften.strength.v1';
  var LANG_KEY = 'soften.lang.v1';
  var DEFAULT_MODEL = { gemini: 'gemini-2.5-flash', openai: 'gpt-4o-mini' };
  var TONE_IDS = ['exec', 'peer', 'client', 'feedback'];

  var SAMPLES = {
    ko: ['A가 늦게 줘서 다 망함', '숫자 틀림 다시 해와', 'Merry Christmas, guys please finish ASAP', '이거 너무 비싸 돈아까움'],
    en: ['A sent it late and ruined everything', 'Wrong numbers, redo this', 'Merry Christmas, guys please finish ASAP', 'This is way too expensive']
  };

  /* short, replacement-only notes for Korean sharp edges */
  var JUDGMENT_KO = {
    delay: '일정 차질', notsent: '전달 지연', error: '오류', missing: '누락', cost: '예산 부담',
    reject: '우선순위 검토', quality: '품질 기준', change: '수정', deadline: '일정', request: '요청',
    praise: '감사', general: '사실'
  };

  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  var I18N = {
    ko: {
      settings: '설정',
      settingsTitleHtml: 'AI로 다듬기 <span class="opt">선택</span>',
      close: '닫기',
      providerLabel: 'AI 제공자',
      modelLabel: '모델',
      keyLabel: 'API 키',
      saveKey: '저장',
      deleteKey: '키 삭제',
      settingsNote: '키는 이 브라우저에만 저장됩니다. ‘AI로 다듬기’를 누를 때만 입력한 문장과 키가 선택한 제공자에게 전송됩니다.',
      rawAria: '문장이나 메모 입력',
      placeholder: '문장이나 메모 입력',
      langAria: '출력 언어',
      strengthAria: '강도',
      samplesAria: '예시',
      resultAria: '결과',
      seg0: '담백', seg1: '표준', seg2: '완충',
      clear: '지우기',
      footer: '입력 내용은 브라우저에만 처리됩니다.',
      tones: { exec: '임원 보고', peer: '동료 협업', client: '고객 메일', feedback: '1:1 피드백' },
      copy: '복사', copied: '복사됨', copyFail: '복사 실패',
      copyAria: function (name) { return name + ' 복사'; },
      aiBtn: 'AI로 다듬기',
      aiBusy: '다듬는 중…',
      aiRevert: '되돌리기',
      aiThinking: function (p) { return p + '가 다듬는 중…'; },
      aiOk: 'AI가 다듬은 결과입니다.',
      aiErr: function (msg) { return 'AI 변환 실패: ' + msg; },
      savedKey: '저장된 키가 있습니다.',
      saved: '저장됨',
      needKey: 'API 키를 입력해 주세요.',
      deleted: '삭제됨'
    },
    en: {
      settings: 'Settings',
      settingsTitleHtml: 'Refine with AI <span class="opt">optional</span>',
      close: 'Close',
      providerLabel: 'Provider',
      modelLabel: 'Model',
      keyLabel: 'API key',
      saveKey: 'Save',
      deleteKey: 'Delete key',
      settingsNote: 'The key is stored only in this browser. It goes to your chosen provider together with the message only when you press “Refine with AI”.',
      rawAria: 'Message or note',
      placeholder: 'Type a message or note',
      langAria: 'Output language',
      strengthAria: 'Strength',
      samplesAria: 'Examples',
      resultAria: 'Results',
      seg0: 'Direct', seg1: 'Standard', seg2: 'Diplomatic',
      clear: 'Clear',
      footer: 'Your text is processed only in your browser.',
      tones: { exec: 'Executive', peer: 'Peer', client: 'Client', feedback: '1:1' },
      copy: 'Copy', copied: 'Copied', copyFail: 'Copy failed',
      copyAria: function (name) { return 'Copy: ' + name; },
      aiBtn: 'Refine with AI',
      aiBusy: 'Refining…',
      aiRevert: 'Undo',
      aiThinking: function (p) { return p + ' is refining…'; },
      aiOk: 'Refined with AI.',
      aiErr: function (msg) { return 'AI failed: ' + msg; },
      savedKey: 'A key is saved in this browser.',
      saved: 'Saved',
      needKey: 'Enter an API key.',
      deleted: 'Deleted'
    }
  };

  var els = {
    input: $('rawInput'),
    clearBtn: $('clearBtn'),
    chips: Array.prototype.slice.call(document.querySelectorAll('.chip')),
    langBtns: Array.prototype.slice.call(document.querySelectorAll('#langSeg .seg-btn')),
    strengthBtns: Array.prototype.slice.call(document.querySelectorAll('#strengthSeg .seg-btn')),
    changes: $('changes'),
    aiStatus: $('aiStatus'),
    tones: $('tones'),
    resultPane: $('resultPane'),
    settingsBtn: $('settingsBtn'),
    settingsPanel: $('settingsPanel'),
    settingsClose: $('settingsClose'),
    providerBtns: Array.prototype.slice.call(document.querySelectorAll('.provider-btn')),
    modelInput: $('modelInput'),
    keyInput: $('keyInput'),
    saveKeyBtn: $('saveKeyBtn'),
    deleteKeyBtn: $('deleteKeyBtn'),
    settingsStatus: $('settingsStatus'),
    aiBtn: $('aiBtn')
  };

  var state = {
    lang: 'ko',       // output language = interface language
    autoOut: true,    // follow the input language until the user picks one
    provider: 'gemini',
    key: '',
    model: '',
    strength: 1,
    res: null,
    currentTones: {},
    busy: false,
    inputTimer: null
  };

  function N() { return I18N[state.lang]; }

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

  /* ───────── result computation ───────── */

  function detectInputLang(raw) {
    if (/[가-힣]/.test(raw)) return 'ko';
    if (/[A-Za-z]/.test(raw)) return 'en';
    return null;
  }

  function computeResult(raw) {
    var inLang = detectInputLang(raw) || state.lang;
    if (state.lang === 'en') {
      return inLang === 'ko' ? SOFTEN.reframeKoToEn(raw, state.strength) : SOFTEN.reframeEn(raw, state.strength);
    }
    return inLang === 'ko' ? SOFTEN.reframe(raw, state.strength) : SOFTEN.reframeEnToKo(raw, state.strength);
  }

  /* ───────── one-line replacement note ───────── */

  function buildChangeItems(res, raw) {
    var hl = res.highlights || [];
    var outEn = res.lang === 'en';
    var nuByPos = {};
    (res.nuances || []).forEach(function (n) { nuByPos[n.start + ':' + n.end] = n; });
    var tonesText = (res.tones || []).map(function (t) { return t.text; }).join(' ');
    var seenType = {};
    var items = [];

    hl.forEach(function (h) {
      var txt = raw.slice(h.start, h.end).replace(/\s+/g, ' ').trim();
      if (!txt) return;
      if (h.type === 'nuance') {
        var n = nuByPos[h.start + ':' + h.end];
        if (!n) return;
        var to = n.ruleId === 'asap' && n.to.length > 1 ? n.to[1] : n.to[0];
        for (var i = 0; i < n.to.length; i++) {
          if (tonesText.indexOf(n.to[i]) >= 0) { to = n.to[i]; break; }
        }
        items.push({ from: txt, to: to });
        return;
      }
      if (seenType[h.type]) return;
      seenType[h.type] = 1;
      var toTxt;
      if (h.type === 'blame') toTxt = outEn ? 'role / process' : '담당·과정';
      else if (h.type === 'command') toTxt = outEn ? 'request' : '부탁';
      else toTxt = outEn ? (res.analysis.impact || 'facts') : (JUDGMENT_KO[(res.analysis && res.analysis.primary) || 'general'] || '사실');
      items.push({ from: txt, to: toTxt });
    });
    return items.slice(0, 4);
  }

  function renderChanges(res, raw) {
    var items = buildChangeItems(res, raw);
    if (!items.length) {
      els.changes.hidden = true;
      els.changes.innerHTML = '';
      return;
    }
    els.changes.hidden = false;
    els.changes.innerHTML = items.map(function (it) {
      return '<span class="chg"><mark>' + esc(it.from) + '</mark><span class="arr">→</span> ' + esc(it.to) + '</span>';
    }).join('<span class="dot">·</span>');
  }

  /* ───────── tone rows ───────── */

  function renderTones(tones, isAi) {
    var T = N();
    state.currentTones = {};
    var html = '';
    TONE_IDS.forEach(function (id) {
      var t = tones.filter(function (x) { return x.id === id; })[0];
      if (!t) return;
      var label = T.tones[id] || t.name;
      state.currentTones[id] = t.text;
      html += '<article class="tone' + (isAi ? ' is-ai' : '') + '" data-tone="' + id + '">' +
        '<div class="tone-head"><h2 class="tone-label">' + esc(label) + '</h2>' +
        '<button class="copy" type="button" data-copy="' + id + '" aria-label="' + esc(T.copyAria(label)) + '">' + esc(T.copy) + '</button></div>' +
        '<p class="tone-text">' + esc(t.text) + '</p>' +
        '</article>';
    });
    els.tones.innerHTML = html;
  }

  els.tones.addEventListener('click', function (ev) {
    var btn = ev.target.closest ? ev.target.closest('[data-copy]') : null;
    if (!btn) return;
    var id = btn.getAttribute('data-copy');
    var text = state.currentTones[id] || '';
    if (!text) return;
    var T = N();
    copyText(text).then(function (ok) {
      btn.textContent = ok ? T.copied : T.copyFail;
      if (ok) btn.classList.add('copied');
      setTimeout(function () {
        btn.classList.remove('copied');
        btn.textContent = T.copy;
      }, 1600);
    });
  });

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

  /* ───────── AI status + button ───────── */

  function hideAiStatus() {
    els.aiStatus.hidden = true;
    els.aiStatus.className = 'ai-status';
    els.aiStatus.innerHTML = '';
  }
  function showAiStatus(kind, msg, withRevert) {
    els.aiStatus.hidden = false;
    els.aiStatus.className = 'ai-status' + (kind ? (' ' + kind) : '');
    els.aiStatus.innerHTML = esc(msg) + (withRevert
      ? ' <button class="text-btn" type="button" id="aiRevert">' + esc(N().aiRevert) + '</button>' : '');
  }
  els.aiStatus.addEventListener('click', function (ev) {
    if (ev.target && ev.target.id === 'aiRevert') {
      hideAiStatus();
      if (state.res) renderTones(state.res.tones, false);
    }
  });

  function updateAiBtn() {
    var show = hasKey() && !!els.input.value.trim();
    els.aiBtn.hidden = !show;
    els.aiBtn.disabled = state.busy;
    els.aiBtn.textContent = state.busy ? N().aiBusy : N().aiBtn;
  }

  /* ───────── render ───────── */

  function render() {
    var raw = els.input.value;
    hideAiStatus();

    if (!raw.trim()) {
      state.res = null;
      state.currentTones = {};
      els.tones.innerHTML = '';
      els.changes.hidden = true;
      els.changes.innerHTML = '';
      els.resultPane.classList.add('empty');
      updateAiBtn();
      return;
    }

    if (state.autoOut) {
      var d = detectInputLang(raw);
      if (d && d !== state.lang) {
        state.lang = d;
        saveLang();
        applyStaticTexts();
      }
    }

    var res = computeResult(raw);
    state.res = res;
    renderChanges(res, raw);
    renderTones(res.tones, false);
    els.resultPane.classList.remove('empty');
    updateAiBtn();
  }

  /* ───────── strength ───────── */

  function applyStrengthUi() {
    els.strengthBtns.forEach(function (btn) {
      var lvl = parseInt(btn.getAttribute('data-level'), 10);
      btn.setAttribute('aria-checked', lvl === state.strength ? 'true' : 'false');
    });
  }
  function selectStrength(level) {
    if (level < 0 || level > 2 || level === state.strength) return;
    state.strength = level;
    saveStrength();
    applyStrengthUi();
    render();
  }
  els.strengthBtns.forEach(function (btn) {
    btn.addEventListener('click', function () {
      selectStrength(parseInt(btn.getAttribute('data-level'), 10));
    });
    btn.addEventListener('keydown', function (ev) {
      if (ev.key !== 'ArrowLeft' && ev.key !== 'ArrowRight') return;
      ev.preventDefault();
      var cur = parseInt(btn.getAttribute('data-level'), 10);
      var next = ev.key === 'ArrowRight' ? Math.min(2, cur + 1) : Math.max(0, cur - 1);
      selectStrength(next);
      els.strengthBtns[next].focus();
    });
  });

  /* ───────── output language toggle ───────── */

  function applyLangUi() {
    els.langBtns.forEach(function (b) {
      b.setAttribute('aria-checked', b.getAttribute('data-out') === state.lang ? 'true' : 'false');
    });
  }

  function setOutLang(L) {
    if (L !== 'ko' && L !== 'en') return;
    state.autoOut = false;
    if (L === state.lang) return;
    state.lang = L;
    saveLang();
    applyStaticTexts();
    render();
  }

  els.langBtns.forEach(function (btn) {
    btn.addEventListener('click', function () { setOutLang(btn.getAttribute('data-out')); });
    btn.addEventListener('keydown', function (ev) {
      if (ev.key !== 'ArrowLeft' && ev.key !== 'ArrowRight') return;
      ev.preventDefault();
      setOutLang(state.lang === 'ko' ? 'en' : 'ko');
    });
  });

  /* ───────── input · samples · clear ───────── */

  function onInput() {
    if (state.inputTimer) clearTimeout(state.inputTimer);
    state.inputTimer = setTimeout(function () { state.inputTimer = null; render(); }, 90);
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
      var text = SAMPLES[state.lang][idx];
      if (!text) return;
      els.input.value = text;
      state.autoOut = true;
      render();
    });
  });

  els.clearBtn.addEventListener('click', function () {
    els.input.value = '';
    state.autoOut = true;
    render();
    els.input.focus();
  });

  var wordmarkLink = $('wordmarkLink');
  if (wordmarkLink) {
    wordmarkLink.addEventListener('click', function (ev) {
      ev.preventDefault();
      els.input.value = '';
      state.autoOut = true;
      render();
      window.scrollTo({ top: 0, behavior: 'smooth' });
      els.input.focus();
    });
  }

  /* ───────── static texts ───────── */

  function applyStaticTexts() {
    var T = N();
    document.documentElement.lang = state.lang;
    document.title = 'Soften';
    Array.prototype.forEach.call(document.querySelectorAll('[data-i18n]'), function (el) {
      el.textContent = T[el.getAttribute('data-i18n')] || '';
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-i18n-html]'), function (el) {
      el.innerHTML = T[el.getAttribute('data-i18n-html')] || '';
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-i18n-placeholder]'), function (el) {
      el.setAttribute('placeholder', T[el.getAttribute('data-i18n-placeholder')] || '');
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-i18n-aria]'), function (el) {
      el.setAttribute('aria-label', T[el.getAttribute('data-i18n-aria')] || '');
    });
    els.chips.forEach(function (chip, i) {
      chip.textContent = SAMPLES[state.lang][i] || '';
    });
    applyLangUi();
    applyStrengthUi();
    updateAiBtn();
  }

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
    els.settingsPanel.hidden = false;
    els.settingsBtn.setAttribute('aria-expanded', 'true');
    setProviderUi(state.provider);
    els.modelInput.value = modelFor(state.provider);
    els.keyInput.value = state.key || '';
    els.modelInput.placeholder = DEFAULT_MODEL[state.provider];
    els.settingsStatus.textContent = hasKey() ? N().savedKey : '';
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
    var T = N();
    var provider = activeProvider();
    var key = els.keyInput.value.trim();
    var model = els.modelInput.value.trim() || DEFAULT_MODEL[provider];
    if (!key) {
      els.settingsStatus.textContent = T.needKey;
      els.settingsStatus.className = 'settings-status err';
      els.keyInput.focus();
      return;
    }
    state.provider = provider;
    state.key = key;
    state.model = model;
    saveSettings();
    updateAiBtn();
    els.settingsStatus.textContent = T.saved;
    els.settingsStatus.className = 'settings-status';
  });

  els.deleteKeyBtn.addEventListener('click', function () {
    var T = N();
    state.key = '';
    state.model = '';
    saveSettings();
    els.keyInput.value = '';
    els.modelInput.value = DEFAULT_MODEL[state.provider];
    updateAiBtn();
    hideAiStatus();
    if (state.res) renderTones(state.res.tones, false);
    els.settingsStatus.textContent = T.deleted;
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
      '완충 외교: 상대의 부담을 덜고 함께 풀어가는 표현으로 2~3문장.'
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
      '5) 원문이 영어여도 한국어로 쓰세요.',
      '',
      '강도: ' + SOFTEN.STRENGTHS[strength].name + ' — ' + guide,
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
    for (var i = 0; i < TONE_IDS.length; i++) {
      var id = TONE_IDS[i];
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
    var outLang = state.lang;
    var T = I18N[outLang];
    state.busy = true;
    updateAiBtn();
    showAiStatus('', T.aiThinking(state.provider === 'gemini' ? 'Gemini' : 'OpenAI'));
    callAi(raw, state.strength, outLang).then(function (out) {
      var tones = TONE_IDS.map(function (id) {
        return { id: id, name: T.tones[id], text: out[id] };
      });
      renderTones(tones, true);
      showAiStatus('ok', T.aiOk, true);
    }).catch(function (err) {
      var msg = err && err.message ? err.message : (outLang === 'en' ? 'Unknown error.' : '알 수 없는 오류');
      showAiStatus('err', T.aiErr(msg));
      if (state.res) renderTones(state.res.tones, false);
    }).then(function () {
      state.busy = false;
      updateAiBtn();
    });
  });

  /* ───────── init ───────── */

  loadState();
  els.resultPane.classList.add('empty');
  applyStaticTexts();
  render();
})();
