/* SOFTEN — UI wiring · 설정(BYOK) · 복사 · AI 심화 변환 */
(function () {
  'use strict';

  var SETTINGS_KEY = 'soften.settings.v1';
  var STRENGTH_KEY = 'soften.strength.v1';
  var DEFAULT_MODEL = { gemini: 'gemini-2.5-flash', openai: 'gpt-4o-mini' };

  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  var els = {
    input: $('rawInput'), charCount: $('charCount'), clearBtn: $('clearBtn'),
    chips: Array.prototype.slice.call(document.querySelectorAll('.chip')),
    hlCard: $('hlCard'), hlCount: $('hlCount'), hlText: $('hlText'), hlLegend: $('hlLegend'),
    hlMsg: $('hlMsg'), hlAnalysis: $('hlAnalysis'),
    segs: Array.prototype.slice.call(document.querySelectorAll('.seg')),
    strengthNow: $('strengthNow'), strengthNote: $('strengthNote'),
    emptyState: $('emptyState'), cards: $('toneCards'), aiBtn: $('aiBtn'), aiStatus: $('aiStatus'),
    settingsBtn: $('settingsBtn'), settingsPanel: $('settingsPanel'), settingsClose: $('settingsClose'),
    aiDot: $('aiDot'), providerBtns: Array.prototype.slice.call(document.querySelectorAll('.provider-btn')),
    modelInput: $('modelInput'), keyInput: $('keyInput'), saveKeyBtn: $('saveKeyBtn'),
    deleteKeyBtn: $('deleteKeyBtn'), settingsStatus: $('settingsStatus')
  };

  var state = {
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
    } catch (e) { /* storage blocked → defaults */ }
  }
  function saveSettings() {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify({ provider: state.provider, key: state.key, model: state.model }));
    } catch (e) {}
  }
  function saveStrength() {
    try { localStorage.setItem(STRENGTH_KEY, String(state.strength)); } catch (e) {}
  }

  function hasKey() { return !!(state.key && state.key.trim()); }
  function modelFor(provider) { return (state.model && state.model.trim()) || DEFAULT_MODEL[provider]; }

  /* ───────── highlight ───────── */

  function renderHighlight(res) {
    var text = res.analysis.raw;
    var hl = res.highlights;
    var html = '';
    var pos = 0;
    hl.forEach(function (h) {
      html += esc(text.slice(pos, h.start));
      html += '<mark class="hl hl-' + h.type + '" title="' + esc(SOFTEN.HL_TYPES[h.type].note) + '">' +
        esc(text.slice(h.start, h.end)) + '</mark>';
      pos = h.end;
    });
    html += esc(text.slice(pos));
    els.hlText.innerHTML = html;

    var total = hl.length;
    els.hlCount.textContent = total ? (total + '개 표현') : '없음';

    var legend = '';
    ['blame', 'judgment', 'command'].forEach(function (k) {
      if (res.counts[k] > 0) {
        legend += '<span class="lg lg-' + k + '"><i></i>' + SOFTEN.HL_TYPES[k].label + ' ' + res.counts[k] + '</span>';
      }
    });
    els.hlLegend.innerHTML = legend;
    els.hlLegend.hidden = !legend;

    if (total) {
      els.hlMsg.className = 'hl-msg';
      els.hlMsg.textContent = '표시한 부분이 상대를 방어적으로 만들 수 있어요. 아래 문장에서는 사실만 남기고 표현을 부드럽게 바꿨어요.';
    } else {
      els.hlMsg.className = 'hl-msg calm';
      els.hlMsg.textContent = '직격탄 표현은 눈에 띄지 않아요. 그대로 보내도 괜찮은 담백한 문장이에요.';
    }

    var a = res.analysis;
    var parts = [];
    if (a.who) parts.push('대상 ' + a.who);
    if (a.issues.length) parts.push('이슈 ' + a.issues.map(function (i) { return SOFTEN.CAT_LABEL[i] || i; }).join(' · '));
    if (a.impactExplicit) parts.push('영향 ' + a.impact);
    if (a.urgent) parts.push('급한 일정');
    els.hlAnalysis.textContent = '읽어낸 것 — ' + (parts.length ? parts.join(' · ') : '핵심 키워드 없음');
  }

  /* ───────── cards ───────── */

  function renderCards(tones, isAi) {
    state.currentTones = {};
    var html = '';
    tones.forEach(function (t) {
      state.currentTones[t.id] = t.text;
      html += '<article class="tone-card' + (isAi ? ' is-ai' : '') + '" data-tone="' + t.id + '">' +
        '<header class="tone-head">' +
          '<div class="tone-title">' +
            '<span class="tone-no">' + esc(t.no) + '</span>' +
            '<div><h3>' + esc(t.name) + '</h3><p class="tone-desc">' + esc(t.desc) + '</p></div>' +
          '</div>' +
          '<button class="copy-btn" type="button" data-copy="' + t.id + '" aria-label="' + esc(t.name) + ' 문장 복사">복사</button>' +
        '</header>' +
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
    copyText(text).then(function (ok) {
      if (ok) {
        btn.classList.add('copied');
        btn.textContent = '복사됨';
      } else {
        btn.textContent = '복사 실패';
      }
      setTimeout(function () {
        btn.classList.remove('copied');
        btn.textContent = '복사';
      }, 1500);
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
    els.aiStatus.className = 'ai-status ' + kind;
    els.aiStatus.innerHTML = esc(msg) + (withRevert ? ' <button class="text-btn" type="button" id="aiRevert">룰 엔진 결과로</button>' : '');
  }
  els.aiStatus.addEventListener('click', function (ev) {
    if (ev.target && ev.target.id === 'aiRevert') {
      state.aiTones = null;
      hideAiStatus();
      if (state.res) renderCards(state.res.tones, false);
    }
  });

  function updateAiBtn() {
    var raw = els.input.value.trim();
    var show = hasKey() && !!raw;
    els.aiBtn.hidden = !show;
    els.aiBtn.disabled = state.busy;
    els.aiBtn.textContent = state.busy ? 'AI가 다듬는 중…' : 'AI로 더 다듬기';
  }
  function updateAiDot() { els.aiDot.hidden = !hasKey(); }

  function render() {
    var raw = els.input.value;
    els.charCount.textContent = raw.trim().length + '자';
    state.aiTones = null;
    hideAiStatus();

    if (!raw.trim()) {
      state.res = null;
      state.currentTones = {};
      els.cards.innerHTML = '';
      els.cards.hidden = true;
      els.hlCard.hidden = true;
      els.emptyState.hidden = false;
      updateAiBtn();
      return;
    }

    var res = SOFTEN.reframe(raw, state.strength);
    state.res = res;
    renderHighlight(res);
    renderCards(res.tones, false);
    els.emptyState.hidden = true;
    els.cards.hidden = false;
    els.hlCard.hidden = false;
    updateAiBtn();
  }

  /* ───────── strength ───────── */

  function applyStrengthUi() {
    var s = SOFTEN.STRENGTHS[state.strength];
    els.strengthNow.textContent = s.name;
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
    els.charCount.textContent = els.input.value.trim().length + '자';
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
      var sample = SOFTEN.SAMPLES[idx];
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
    els.settingsStatus.textContent = hasKey() ? '저장된 키가 이 브라우저에 있습니다.' : '';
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
    var provider = activeProvider();
    var key = els.keyInput.value.trim();
    var model = els.modelInput.value.trim() || DEFAULT_MODEL[provider];
    if (!key) {
      els.settingsStatus.textContent = 'API 키를 입력해 주세요.';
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
    els.settingsStatus.textContent = '저장됨 — 이 브라우저에만 보관합니다.';
    els.settingsStatus.className = 'settings-status';
  });

  els.deleteKeyBtn.addEventListener('click', function () {
    state.key = '';
    state.model = '';
    saveSettings();
    els.keyInput.value = '';
    els.modelInput.value = DEFAULT_MODEL[state.provider];
    updateAiDot();
    updateAiBtn();
    state.aiTones = null;
    hideAiStatus();
    if (state.res) renderCards(state.res.tones, false);
    els.settingsStatus.textContent = '삭제됨 — 이제 룰 엔진만 사용합니다.';
    els.settingsStatus.className = 'settings-status';
  });

  document.addEventListener('keydown', function (ev) {
    if (ev.key === 'Escape' && !els.settingsPanel.hidden) closeSettings();
  });

  /* ───────── AI 심화 변환 (BYOK) ───────── */

  function buildPrompt(raw, strength) {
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

  function parseAiJson(txt) {
    if (!txt || !txt.trim()) throw new Error('AI 응답이 비어 있어요.');
    var s = txt.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
    var a = s.indexOf('{'), b = s.lastIndexOf('}');
    if (a < 0 || b < 0 || b <= a) throw new Error('AI 응답 형식을 읽지 못했어요.');
    var obj;
    try { obj = JSON.parse(s.slice(a, b + 1)); } catch (e) { throw new Error('AI 응답 형식을 읽지 못했어요.'); }
    var out = {};
    for (var i = 0; i < SOFTEN.TONES.length; i++) {
      var id = SOFTEN.TONES[i].id;
      var v = obj[id];
      if (typeof v !== 'string' || !v.trim()) throw new Error('네 가지 톤이 모두 오지 않았어요. 다시 시도해 주세요.');
      out[id] = v.trim();
    }
    return out;
  }

  function statusMessage(status) {
    if (status === 401 || status === 403) return 'API 키가 올바르지 않은 것 같아요. 설정에서 키를 확인해 주세요.';
    if (status === 404) return '모델 이름을 찾을 수 없어요. 설정에서 모델을 확인해 주세요.';
    if (status === 429) return 'AI 사용 한도에 도달했어요. 잠시 후 다시 시도해 주세요.';
    if (status >= 500) return 'AI 제공자 서버에 문제가 있어요. 잠시 후 다시 시도해 주세요.';
    return '요청이 거부됐어요 (HTTP ' + status + '). 설정에서 키와 모델을 확인해 주세요.';
  }

  function callGemini(raw, strength, key, model) {
    var url = 'https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(model) + ':generateContent?key=' + encodeURIComponent(key);
    var body = {
      contents: [{ role: 'user', parts: [{ text: buildPrompt(raw, strength) }] }],
      generationConfig: { temperature: 0.4, responseMimeType: 'application/json' }
    };
    return fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    }).then(function (resp) {
      if (!resp.ok) {
        var err = new Error(statusMessage(resp.status));
        err.status = resp.status;
        throw err;
      }
      return resp.json();
    }).then(function (data) {
      var cand = data && data.candidates && data.candidates[0];
      var parts = cand && cand.content && cand.content.parts;
      var text = parts ? parts.map(function (p) { return p.text || ''; }).join('') : '';
      return parseAiJson(text);
    });
  }

  function callOpenAI(raw, strength, key, model) {
    return fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + key },
      body: JSON.stringify({
        model: model,
        temperature: 0.4,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: '당신은 한국 기업 환경의 비즈니스 커뮤니케이션 코치입니다. 요청된 JSON 형식으로만 답합니다.' },
          { role: 'user', content: buildPrompt(raw, strength) }
        ]
      })
    }).then(function (resp) {
      if (!resp.ok) {
        var err = new Error(statusMessage(resp.status));
        err.status = resp.status;
        throw err;
      }
      return resp.json();
    }).then(function (data) {
      var text = data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
      return parseAiJson(text);
    });
  }

  function callAi(raw, strength) {
    var key = state.key.trim();
    var provider = state.provider;
    var model = modelFor(provider);
    var p;
    if (provider === 'gemini') {
      p = callGemini(raw, strength, key, model).catch(function (err) {
        // 모델이 사라졌으면 널리 쓰이는 기본 모델로 한 번만 다시 시도
        if (err && err.status === 404 && model !== 'gemini-2.0-flash') {
          return callGemini(raw, strength, key, 'gemini-2.0-flash');
        }
        throw err;
      });
    } else {
      p = callOpenAI(raw, strength, key, model);
    }
    return p.catch(function (err) {
      if (err && err.status) throw err;
      throw new Error('네트워크 오류 또는 브라우저 차단으로 요청을 보내지 못했어요.');
    });
  }

  els.aiBtn.addEventListener('click', function () {
    var raw = els.input.value.trim();
    if (!raw || !hasKey() || state.busy) return;
    state.busy = true;
    updateAiBtn();
    showAiStatus('', (state.provider === 'gemini' ? 'Gemini' : 'OpenAI') + '가 문장을 다듬고 있어요…');
    callAi(raw, state.strength).then(function (out) {
      state.aiTones = out;
      var tones = SOFTEN.TONES.map(function (t) {
        return { id: t.id, no: t.no, name: t.name, tag: t.tag, desc: t.desc, text: out[t.id] };
      });
      renderCards(tones, true);
      showAiStatus('ok', 'AI가 다듬은 문장이에요. 사실은 그대로 두고 표현만 부드럽게 바꿨습니다.', true);
    }).catch(function (err) {
      showAiStatus('err', 'AI 변환에 실패했어요: ' + (err && err.message ? err.message : '알 수 없는 오류') + ' 아래 룰 엔진 결과를 그대로 보내도 괜찮아요.');
      if (state.res) renderCards(state.res.tones, false);
    }).then(function () {
      state.busy = false;
      updateAiBtn();
    });
  });

  /* ───────── init ───────── */

  loadState();
  applyStrengthUi();
  updateAiDot();
  els.input.value = SOFTEN.SAMPLES[0].text;
  render();
})();
