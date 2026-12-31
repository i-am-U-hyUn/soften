/* SOFTEN — 한국어 비즈니스 완충(돌려 말하기) 룰 엔진
 * 외부 전송 없음. 브라우저에서만 동작.
 * 거친 자유 입력(어순 무관 · 반말 · 메모)에서 대상/이슈/영향을 읽어
 * 4가지 톤 × 3단계 완충 강도로 다시 씁니다.
 */
(function (global) {
  'use strict';

  var TONES = [
    { id: 'exec',     no: '01', name: '임원·상사 보고',   tag: 'EXEC',   desc: '사실 · 영향 · 대안 중심' },
    { id: 'peer',     no: '02', name: '타부서·동료 협업', tag: 'PEER',   desc: '협조 요청 · 다음 액션 중심' },
    { id: 'client',   no: '03', name: '고객사·외부 메일', tag: 'CLIENT', desc: '정중 · 책임감 있는 공식 표현' },
    { id: 'feedback', no: '04', name: '1:1 피드백',       tag: '1:1',    desc: '사람 대신 과정 · 기준 중심' }
  ];

  var STRENGTHS = [
    { id: 0, name: '담백 직설',     note: '돌려 말하지 않고, 사실과 할 일만 짧게 전합니다.' },
    { id: 1, name: '표준 비즈니스', note: '사실과 다음 행동을 균형 있게 담습니다.' },
    { id: 2, name: '초완충 외교',   note: '상대의 부담을 덜고 함께 풀어가는 표현으로 감쌉니다.' }
  ];

  var SAMPLES = [
    { text: 'A가 늦게 줘서 다 망함',           hint: '책임 전가 완화' },
    { text: '숫자 틀림 다시 해와',             hint: '수정 요청' },
    { text: '이거 너무 비싸 돈아까움',          hint: '가격·예산 이견' },
    { text: '아이디어 별론데 그냥 하지 말자',   hint: '거절·반대' }
  ];

  var CAT_LABEL = {
    delay: '전달 지연', notsent: '전달 누락', error: '오류', missing: '누락', cost: '비용 부담',
    reject: '진행 반대', quality: '품질 기준', change: '수정 요청',
    request: '확인 요청', praise: '긍정 피드백', general: '일반 요청'
  };

  var HL_TYPES = {
    blame:    { label: '대상 지목', note: '사람·팀을 직접 가리키는 표현' },
    judgment: { label: '단정·감정', note: '단정하거나 감정이 실린 표현' },
    command:  { label: '명령조',   note: '지시하는 말투' }
  };

  /* ────────────────────────── helpers ────────────────────────── */

  function escapeReg(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

  function hasBatchim(word) {
    if (!word) return false;
    var c = word.charCodeAt(word.length - 1);
    if (c >= 0xAC00 && c <= 0xD7A3) return (c - 0xAC00) % 28 !== 0;
    return false;
  }
  function josa(word, withB, withoutB) {
    return word + (hasBatchim(word) ? withB : withoutB);
  }

  /* ────────────────────────── 직격탄 감지 ────────────────────────── */

  var BLAME_WORDS = ['때문', '탓'];
  var JUDGMENT_WORDS = [
    '잘못', '틀림', '틀렸어', '틀렸', '틀리', '망함', '망침', '망했다', '망했', '별론', '별로',
    '최악', '엉망', '구림', '구려', '너무', '진짜', '완전', '레알', '아까움', '아깝', '아까',
    '비싸', '비쌈', '황당', '어이없', '짜증', '빡침', '답답', '수준', '조잡', '대충', '어설',
    '허접', '노답', '쓰레기', '굳이', '필요없', '불필요', '그냥', '반대', '그만', '취소', '버려', '낭비'
  ];
  var COMMAND_WORDS = [
    '다시 해와', '다시해와', '다시 해줘', '다시해줘', '하지 말자', '하지말자', '하지 마', '하지마',
    '해와', '해 줘', '해줘', '보내줘', '보내 줘', '보내와', '고쳐와', '고쳐', '바꿔와', '바꿔',
    '확인해', '체크해', '처리해', '회신해', '뽑아', '만들어', '당장', '빨리', 'ASAP', '해라', '하셈', '하삼'
  ];

  var HL_RES = [];
  (function buildHlRes() {
    // blame
    HL_RES.push({ type: 'blame', re: /(?:^|[^A-Za-z0-9])([A-Za-z]\s?(?:가|이|님|씨|팀장|과장|대리|매니저|리더))(?=$|[\s,.]|[^A-Za-z0-9])/g, group: 1 });
    HL_RES.push({ type: 'blame', re: /[가-힣A-Za-z]{1,6}(?:팀|부서|파트|본부|그룹|센터)(?:\s?(?:이|가|에서|은|는|도|의|한테|에게))?/g });
    HL_RES.push({ type: 'blame', re: /(?:^|\s)([가-힣]{1,2}\s?(?:팀장|과장|대리|부장|차장|매니저|리더|선임|실장|본부장|사장|대표)(?:님|씨)?)/g, group: 1 });
    HL_RES.push({ type: 'blame', re: /(?:^|\s)((?:팀장|과장|대리|부장|차장|매니저|리더|사장|대표)(?:님|씨)?)/g, group: 1 });
    HL_RES.push({ type: 'blame', re: /(?:그\s?사람|걔|그분|저분|상사|상급자|선배|후배|사수|팀원|클라이언트|바이어|고객사|고객)(?:\s?(?:가|는|이|도|한테|에게|들이))?/g });
    BLAME_WORDS.forEach(function (w) { HL_RES.push({ type: 'blame', re: new RegExp(escapeReg(w), 'g') }); });
    // command
    COMMAND_WORDS.forEach(function (w) { HL_RES.push({ type: 'command', re: new RegExp(escapeReg(w), 'gi') }); });
    // judgment
    JUDGMENT_WORDS.forEach(function (w) { HL_RES.push({ type: 'judgment', re: new RegExp(escapeReg(w), 'g') }); });
  })();

  var TYPE_PRIORITY = { blame: 0, command: 1, judgment: 2 };

  function findHighlights(text) {
    if (!text) return [];
    var all = [];
    HL_RES.forEach(function (rule) {
      var re = new RegExp(rule.re.source, rule.re.flags);
      var m;
      while ((m = re.exec(text)) !== null) {
        if (m[0].length === 0) { re.lastIndex++; continue; }
        var start = m.index;
        var full = m[0];
        if (rule.group) {
          var g = m[rule.group];
          var off = full.indexOf(g);
          if (off < 0) continue;
          start = m.index + off;
          full = g;
        }
        all.push({ start: start, end: start + full.length, type: rule.type });
      }
    });
    all.sort(function (a, b) {
      if (a.start !== b.start) return a.start - b.start;
      var la = a.end - a.start, lb = b.end - b.start;
      if (la !== lb) return lb - la;
      return TYPE_PRIORITY[a.type] - TYPE_PRIORITY[b.type];
    });
    var picked = [];
    var lastEnd = -1;
    for (var i = 0; i < all.length; i++) {
      var h = all[i];
      if (h.start < lastEnd) continue;
      picked.push(h);
      lastEnd = h.end;
    }
    return picked;
  }

  /* ────────────────────────── 의미 추출 ────────────────────────── */

  var ROLE_WORDS = ['본부장', '실장', '팀장', '과장', '대리', '부장', '차장', '매니저', '리더', '선임', '사장', '대표'];

  var GENERIC_WHO = [
    { re: /그\s?사람/, who: '해당 담당자', kind: 'role' },
    { re: /걔/, who: '해당 담당자', kind: 'role' },
    { re: /그분/, who: '담당자', kind: 'role' },
    { re: /저분/, who: '담당자', kind: 'role' },
    { re: /상급자/, who: '상급자', kind: 'role' },
    { re: /상사/, who: '상사', kind: 'role' },
    { re: /선배/, who: '선배', kind: 'role' },
    { re: /후배/, who: '후배', kind: 'role' },
    { re: /사수/, who: '선임 담당자', kind: 'role' },
    { re: /팀원/, who: '팀원', kind: 'role' },
    { re: /부하/, who: '팀원', kind: 'role' },
    { re: /고객사/, who: '고객사', kind: 'team' },
    { re: /클라이언트/, who: '고객사', kind: 'team' },
    { re: /바이어/, who: '고객사', kind: 'team' },
    { re: /고객/, who: '고객사', kind: 'team' }
  ];

  var TEAM_EXCLUDE = ['우리팀', '이팀', '그팀', '저팀', '해당팀', '전체팀', '같은팀', '다른팀', '요팀', '한팀'];

  var STOP_WHO = ['문제', '상황', '이유', '결과', '시간', '일정', '마감', '날짜', '돈', '비용', '가격', '품질', '속도', '느낌', '기분', '태도', '방법', '방식', '방향', '기준', '내용', '부분', '것', '거', '게', '데', '수', '말', '회의', '발표', '자료', '숫자', '수치', '보고서', '아이디어', '예산', '견적', '결과물', '이거', '그거', '저거', '이게', '그게', '저게', '여기', '거기', '제가', '내가', '우리가', '회사가', '누가', '뭐가', '이것', '그것', '사람', '분', '때', '점', '건', '일', '때문', '기획', '기획서', '문서', '데이터', '코드', '디자인', '시안', '초안', '메일', '파일', '이미지', '영상', '사진', '로그', '표', '차트', '그래프', '계약', '승인', '결재', '예약', '미팅', '제출', '발송', '안', '쪽', '측'];

  var OBJECT_WORDS = [
    '상세페이지', '상세 페이지', '보고서', '숫자', '수치', '자료', '데이터', '기획서', '기획안',
    '결과물', '결과', '아이디어', '예산', '견적', '일정', '스케줄', '발표', '초안', '메일', '문서',
    '코드', '디자인', '시안', 'PPT', 'ppt', '피피티', '엑셀', '이미지', '사진', '영상', '로고',
    '계약서', '페이지', '차트', '그래프', '파일', '회의실', '예약', '회의', '미팅', '발송', '제출', '승인',
    '결재', '정산', '청구', '계약', '안내문', '공지', '슬라이드', '리포트', '자료집', '번역', '리뷰', '기획', '명세서', '증빙', '영수증'
  ];
  var OBJECT_RE = new RegExp(
    OBJECT_WORDS.slice().sort(function (a, b) { return b.length - a.length; })
      .map(function (w) { return escapeReg(w).replace(/ /g, '\\s?'); }).join('|'), 'gi');

  function extractWho(text) {
    var m;
    // 1) 라틴 약칭 + 직함/조사 (A가, B님 …)
    m = text.match(/(?:^|[^A-Za-z0-9])([A-Za-z])\s?(?=가|이|님|씨|팀장|과장|대리|부장|차장|매니저|리더|쪽)/);
    if (m) return { who: m[1].toUpperCase(), kind: 'person' };
    // 2) 라틴 팀 (A팀)
    m = text.match(/([A-Za-z]{1,3})\s?팀(?=\s|이|가|에서|은|는|의|도|$)/);
    if (m) return { who: m[1].toUpperCase() + '팀', kind: 'team' };
    // 3) 이름 + 직함 (김팀장님, 박 대리)
    var titleRe = new RegExp('(?:^|\\s)([가-힣]{1,2})\\s?(' + ROLE_WORDS.join('|') + ')(님|씨)?');
    m = text.match(titleRe);
    if (m) return { who: m[1] + m[2] + (m[3] || ''), kind: 'title' };
    // 4) 한국어 팀/부서
    var teamRe = /([가-힣]{1,6}(?:팀|부서|파트|본부|그룹|센터))/;
    m = text.match(teamRe);
    if (m && TEAM_EXCLUDE.indexOf(m[1]) < 0) return { who: m[1], kind: 'team' };
    // 5) 직함만 (팀장님이)
    var roleOnlyRe = new RegExp('(?:^|\\s)(' + ROLE_WORDS.join('|') + ')(님|씨)?(?=\\s|이|가|께서|은|는|도|$|[^가-힣])');
    m = text.match(roleOnlyRe);
    if (m) return { who: m[1] + (m[2] || ''), kind: 'role' };
    // 6) 대명사/일반 호칭
    for (var i = 0; i < GENERIC_WHO.length; i++) {
      if (GENERIC_WHO[i].re.test(text)) return { who: GENERIC_WHO[i].who, kind: GENERIC_WHO[i].kind };
    }
    // 7) 이름 + 주격 조사 (철수가 …)
    var nameRe = /(?:^|\s)([가-힣]{2,4})(?:가|이|께서)(?=\s|$|[^가-힣])/g;
    while ((m = nameRe.exec(text)) !== null) {
      var tok = m[1];
      if (STOP_WHO.indexOf(tok) >= 0) continue;
      if (OBJECT_WORDS.indexOf(tok) >= 0) continue;
      var rest = text.slice(m.index + m[0].length);
      if (/^[\s\S]{0,14}?(?:늦|안\s?[와옴줌]|틀|잘못|망|누락|빠|실수|못|까먹|지연|엉망|별로|구림|비싸|해|줘|와)/.test(rest)) {
        return { who: tok, kind: 'person' };
      }
    }
    return null;
  }

  function extractObj(text) {
    var re = new RegExp(OBJECT_RE.source, 'gi');
    var hits = [];
    var m;
    while ((m = re.exec(text)) !== null) {
      hits.push({ i: m.index, e: m.index + m[0].length, w: m[0].replace(/\s+/g, ' ') });
    }
    if (!hits.length) return { phrase: '', terms: [] };
    hits.sort(function (a, b) { return a.i - b.i; });
    var groups = [];
    hits.forEach(function (h) {
      var w = h.w.replace(/^ppt$/i, 'PPT').replace(/숫자/g, '수치');
      var prev = groups[groups.length - 1];
      if (prev && h.i - prev.e <= 1) {           // 바로 붙어 있거나 한 칸 띄어 쓴 복합어
        if (prev.words.indexOf(w) < 0) prev.words.push(w);
        prev.e = h.e;
      } else {
        groups.push({ words: [w], e: h.e });
      }
    });
    var terms = groups.map(function (g) { return g.words.join(' '); });
    terms = terms.filter(function (t, i) { return terms.indexOf(t) === i; });
    return { phrase: terms.slice(0, 2).join(' '), terms: terms.slice(0, 3) };
  }

  var ISSUE_RULES = [
    ['error',   /틀림|틀렸|틀려|틀리|잘못|오류|에러|버그|실수|안\s?맞|오기|오타|계산\s?안|엉뚱/],
    ['notsent', /안\s?보냈|안\s?보냄|안\s?보내|안\s?줬|안\s?줌|안\s?줘|안\s?왔|안\s?옴|안\s?와|아직\s?안|못\s?보냈|못\s?줬|못\s?줘/],
    ['missing', /누락|빠짐|빠져|빠졌|빼먹|깜빡|빠트|빠뜨|안\s?넣|안\s?적/],
    ['delay',   /늦|지연|미루|미뤘|안\s?옴|안\s?와|안\s?오|기다|마감\s?넘|언제\s?와|언제\s?오|지체|늑장/],
    ['reject',  /하지\s?말|하지마|그만|반대|굳이|필요\s?없|필요없|불필요|버리|접자|접는\s?게|접어|취소|말자|안\s?하는\s?게|안하는게/],
    ['cost',    /비싸|비쌈|비용|가격|돈\s?아까|아까움|아깝|예산|견적|과하|부담|비효율|효율\s?떨어|가성비|낭비/],
    ['quality', /별로|별론|엉망|구림|구려|퀄리티|품질|대충|어설|허접|부족|아쉽|나쁨|최악|수준\s?급|이상하|이상함|조잡|노답/],
    ['change',  /바꿔|바꾸|변경|수정|고쳐|달리|다르게|다시\s?해|다시\s?보내|다시\s?뽑|다시\s?만들|재작성|재작업/],
    ['praise',  /잘했|잘\s?했|좋아|좋은데|최고|고생|감사|훌륭|멋지|굿|깔끔/],
    ['request', /보내\s?줘|보내주|보내\s?와|보내봐|해\s?줘|해줘|해\s?와|해와|확인해|체크해|처리해|회신|뽑아|만들어|알려줘|공유해|잡아|예약해|정리해|올려|등록해|신청해|봐\s?줘|봐줘|검토해|챙겨|부탁해/]
  ];

  var IMPACT_RULES = [
    [/망|망함|망침|망했|끝장|큰일/, '일정 차질'],
    [/밀리|밀림|밀렸|밀려|촉박/, '일정 지연'],
    [/차질/, '일정 차질'],
    [/클레임|항의/, '고객 대응 이슈'],
    [/재작업/, '재작업'],
    [/손해|손실/, '비용 손실'],
    [/난리|터짐|터졌|사고/, '운영 이슈']
  ];
  var IMPACT_DEFAULT = {
    delay: '일정 차질', error: '일정 차질', missing: '일정 차질', change: '일정 차질',
    request: '업무 지연', cost: '예산 부담', reject: '일정 부담', quality: '품질 저하', notsent: '일정 차질',
    praise: '추가 작업', general: '추가 작업'
  };

  var SECOND_OK = {
    delay: ['error', 'missing', 'cost', 'quality'],
    notsent: ['error', 'missing', 'cost'],
    error: ['missing', 'cost', 'quality'],
    missing: ['error', 'cost'],
    cost: ['delay', 'quality'],
    quality: ['error', 'delay', 'missing'],
    reject: ['cost'],
    change: ['error', 'delay'],
    request: ['delay', 'error', 'missing'],
    praise: [],
    general: []
  };
  var SECOND_CLAUSE = {
    delay: '전달 시점이 예정보다 늦어진 점도 함께 확인되었습니다',
    notsent: '자료 전달이 아직 확인되지 않은 점도 함께 확인되었습니다',
    error: '일부 오류도 함께 확인되었습니다',
    missing: '일부 항목 누락도 함께 확인되었습니다',
    cost: '비용 측면의 검토도 함께 필요합니다',
    quality: '완성도 기준도 함께 맞춰볼 필요가 있습니다',
    reject: '진행 여부에 대한 검토도 함께 필요합니다',
    change: '수정도 함께 필요합니다',
    request: '추가 확인도 함께 부탁드립니다',
    praise: ''
  };

  function analyze(raw) {
    var text = (raw || '').replace(/\r\n/g, '\n').trim();
    var norm = text.toLowerCase().replace(/\s+/g, ' ');
    var whoInfo = extractWho(text);
    var objInfo = extractObj(text);
    var obj = objInfo.phrase;
    var objWords = objInfo.terms;
    var pronounObj = /이거|그거|이것|저것|이런|그런|이\s?건|그\s?건|이\s?안|그\s?안/.test(text);

    var issues = [];
    ISSUE_RULES.forEach(function (rule) {
      if (rule[1].test(norm)) issues.push(rule[0]);
    });

    var impact = null, impactExplicit = false;
    for (var i = 0; i < IMPACT_RULES.length; i++) {
      if (IMPACT_RULES[i][0].test(norm)) { impact = IMPACT_RULES[i][1]; impactExplicit = true; break; }
    }
    var primary = issues[0] || null;
    if (!impact) impact = IMPACT_DEFAULT[primary || 'general'];

    var urgent = /빨리|급해|급한|급히|\b급\b|당장|오늘|내일|asap|바로/.test(norm);

    return {
      raw: text,
      who: whoInfo ? whoInfo.who : null,
      whoKind: whoInfo ? whoInfo.kind : null,
      obj: obj,
      objWords: objWords,
      pronounObj: pronounObj,
      issues: issues,
      primary: primary,
      impact: impact,
      impactExplicit: impactExplicit,
      urgent: urgent
    };
  }

  /* ────────────────────────── 문맥(placeholder) 만들기 ────────────────────────── */

  function resolveObj(cat, a) {
    var base = a.obj;
    var has = !!base;
    var first = (a.objWords && a.objWords[0]) || base;
    switch (cat) {
      case 'delay':
      case 'notsent':
        return has ? first : '자료';
      case 'error':
      case 'missing':
        return has ? base : '자료';
      case 'cost':
        if (has && !/^(예산|비용|돈|가격)$/.test(base)) {
          return /견적/.test(base) ? '해당 견적' : base;
        }
        return '해당 안';
      case 'reject':
        if (has && !/^(예산|비용|돈|가격)$/.test(base)) return base;
        return '해당 안';
      case 'quality':
        return has ? base : '결과물';
      case 'change':
        return has ? base : '해당 부분';
      case 'request':
        return has ? base : '관련 자료';
      case 'praise':
        return has ? base : '결과물';
      default:
        return has ? base : '관련 내용';
    }
  }

  function whoOf(a) {
    if (!a.who) return '';
    if (a.whoKind === 'team' || a.whoKind === 'role') return a.who + '의 ';
    if (/(님|씨)$/.test(a.who)) return a.who + '의 ';
    if (new RegExp('(' + ROLE_WORDS.join('|') + ')$').test(a.who)) return a.who + '님의 ';
    return a.who + ' 담당의 ';
  }
  function vocative(a) {
    if (!a.who) return '';
    if (a.whoKind === 'team') return a.who + ' 담당자님';
    if (/(님|씨)$/.test(a.who)) return a.who;
    return a.who + '님';
  }

  function makeCtx(a, cat) {
    var o = resolveObj(cat, a);
    var voc = vocative(a);
    var schedule = /일정|스케줄|마감/.test(o);
    var dSubj = schedule ? josa(o, '이', '가') : (o + ' 전달이');
    return {
      who: a.who || '',
      whoOf: whoOf(a),
      v: voc ? voc + ', ' : '',
      o: o,
      oT: josa(o, '은', '는'),
      oS: josa(o, '이', '가'),
      oO: josa(o, '을', '를'),
      imp: a.impact,
      impS: josa(a.impact, '이', '가'),
      dSubj: dSubj
    };
  }

  function fill(tpl, ctx) {
    return tpl.replace(/\{(\w+)\}/g, function (m, k) { return ctx[k] != null ? ctx[k] : m; });
  }

  /* ────────────────────────── 톤·강도별 문장 템플릿 ────────────────────────── */

  var TPL = {
    delay: {
      exec: [
        '{whoOf}{dSubj} 늦어졌습니다. 영향 범위를 확인해 대응 방안을 정리하겠습니다.',
        '{whoOf}{dSubj} 예정보다 지연되면서 {impS} 발생했습니다. 영향 범위를 확인한 뒤 대응 방안을 보고드리겠습니다.',
        '일정 조율 과정에서 {dSubj} 예정보다 다소 늦어졌습니다. 현재 영향 범위를 확인 중이며, 일정에 무리가 없도록 대안을 정리해 보고드리겠습니다.'
      ],
      peer: [
        '{v}{dSubj} 조금 늦어져 {impS} 생겼습니다. 확인 후 다음 단계 진행 부탁드립니다.',
        '{v}{dSubj} 예정보다 조금 늦어져 {impS} 생겼습니다. 지금 진행 중인 부분까지 전달해 주시면 바로 반영하겠습니다. 협조 부탁드립니다.',
        '{v}일정이 바쁘실 텐데 {dSubj} 조금 늦어지면서 저희 쪽 일정도 다소 촉박해졌습니다. 어려운 부분이 있으시면 편하게 말씀해 주시고, 가능한 범위에서 전달을 도와주시면 감사하겠습니다.'
      ],
      client: [
        '전달 과정에서 일부 지연이 발생해 {impS} 있었습니다. 현재 일정을 다시 정리해 안내드리겠습니다.',
        '내부 전달 과정에서 일부 지연이 발생하여 {impS} 있었습니다. 일정을 다시 정리해 빠르게 안내드리겠습니다. 기다려 주셔서 감사합니다.',
        '기다려 주심에도 일정이 다소 지연된 점 송구합니다. 현재 전달 과정을 다시 점검하고 있으며, 확정된 일정은 즉시 안내드리겠습니다. 너그럽게 양해해 주시면 감사하겠습니다.'
      ],
      feedback: [
        '{v}{dSubj} 예정보다 늦어 {impS} 생겼습니다. 다음부터는 기준 일정을 함께 확인하면 좋겠습니다.',
        '{v}이번 건은 {dSubj} 예정보다 늦어지면서 {impS} 생겼습니다. 다음에는 중간 점검 시점을 함께 정해 두면 일정 관리가 수월할 것 같습니다.',
        '{v}이번에는 {dSubj} 계획보다 조금 늦어져 일정이 다소 촉박해진 부분이 있었습니다. 진행 중에 어려움이 있었다면 편하게 공유해 주시고, 다음에는 중간 점검 자리를 함께 만들어 보면 좋겠습니다.'
      ]
    },
    notsent: {
      exec: [
        '{whoOf}{oS} 아직 전달되지 않았습니다. 확인 후 전달 일정을 정리하겠습니다.',
        '{whoOf}{oS} 아직 전달되지 않았습니다. 전달 일정을 확인한 뒤 대응 방안을 보고드리겠습니다.',
        '{o} 전달 시점을 조율하고 있는 상황입니다. 현재 일정을 확인 중이며, 차질이 없도록 전달 계획을 정리해 보고드리겠습니다.'
      ],
      peer: [
        '{v}{oS} 아직 도착하지 않았습니다. 확인 가능하실 때 전달 부탁드립니다.',
        '{v}{o} 전달이 아직 확인되지 않았습니다. 혹시 누락된 부분이 있는지 확인해 주시면 바로 반영하겠습니다.',
        '{v}바쁘신 중에 죄송하지만 {o} 전달이 아직 확인되지 않아 연락드립니다. 가능하실 때 한 번 확인해 주시면 감사하겠습니다.'
      ],
      client: [
        '자료 전달이 아직 확인되지 않았습니다. 확인 후 바로 안내드리겠습니다.',
        '전달 예정이었던 자료가 아직 확인되지 않았습니다. 확인되는 대로 바로 안내드리겠습니다. 기다려 주셔서 감사합니다.',
        '전달 예정이었던 자료가 아직 도착하지 않아 연락드립니다. 저희 쪽에서도 다시 확인하고 있으며, 확인되는 대로 즉시 안내드리겠습니다. 기다려 주셔서 감사합니다.'
      ],
      feedback: [
        '{v}{o} 전달이 아직 확인되지 않았습니다. 다음에는 전달 시점을 미리 공유해 주시면 좋겠습니다.',
        '{v}이번 {o} 전달이 아직 확인되지 않았습니다. 다음에는 중간 전달 시점을 함께 정해 두면 좋을 것 같습니다.',
        '{v}이번 {o} 전달이 조금 늦어지고 있는 부분이 있습니다. 혹시 어려움이 있었다면 편하게 공유해 주시고, 다음에는 전달 시점을 함께 정해 보면 좋겠습니다.'
      ]
    },
    error: {
      exec: [
        '{whoOf}{o}에서 오류가 확인됐습니다. 수정본을 받아 다시 검토하겠습니다.',
        '{whoOf}{o}에서 일부 오류가 확인되었습니다. 정확도를 점검한 뒤 수정본을 다시 받아 검토하겠습니다.',
        '{o} 검토 과정에서 기준 자료와 다르게 반영된 부분을 확인했습니다. 담당자와 함께 원인을 확인하고, 수정본을 받아 다시 검증하겠습니다.'
      ],
      peer: [
        '{v}{o}에서 오류가 확인됐습니다. 해당 부분 다시 확인해서 공유 부탁드립니다.',
        '{v}{o}에서 일부 오류가 확인됐습니다. 오류 항목을 정리해 전달드리면, 확인 후 수정본 다시 공유 부탁드립니다.',
        '{v}바쁘신 중에 {o} 작업해 주셔서 감사합니다. 검토 중에 기준과 다르게 보이는 부분이 있어, 확인 가능하실 때 한 번 더 봐 주시면 좋겠습니다. 제가 찾은 항목은 정리해서 따로 전달드리겠습니다.'
      ],
      client: [
        '제공된 자료에서 일부 오류가 확인되었습니다. 수정본을 다시 정리해 안내드리겠습니다.',
        '제공해 주신 자료에서 기준과 다르게 확인된 부분이 있습니다. 불편을 드려 죄송하며, 수정본을 다시 정리해 안내드리겠습니다.',
        '먼저 자료를 꼼꼼히 검토해 주셔서 감사합니다. 확인 과정에서 기준 자료와 다르게 보이는 부분이 있어, 저희 쪽에서도 다시 점검한 뒤 수정본을 신속히 안내드리겠습니다. 잠시만 기다려 주시면 감사하겠습니다.'
      ],
      feedback: [
        '{v}{o}에서 오류가 확인됐습니다. 다음에는 제출 전에 기준 자료와 한 번 더 대조해 주시면 좋겠습니다.',
        '{v}이번 {o}에서 일부 오류가 확인됐습니다. 제출 전에 기준 자료와 대조하는 단계를 하나 두면 이런 부분을 줄일 수 있을 것 같습니다.',
        '{v}이번 {o} 검토 과정에서 기준 자료와 다르게 보이는 부분이 있었습니다. 확인 과정에서 놓치기 쉬운 부분이 있었다면 함께 짚어 보고, 다음에는 제출 전 대조 단계를 한 번 더 거쳐 보면 좋겠습니다.'
      ]
    },
    missing: {
      exec: [
        '{whoOf}{o} 일부가 누락되어 있었습니다. 누락분을 확인해 보완하겠습니다.',
        '{whoOf}{o}에서 일부 항목이 누락된 것이 확인되었습니다. 누락 범위를 확인한 뒤 보완본을 받아 보고드리겠습니다.',
        '{o} 검토 과정에서 일부 항목이 빠져 있는 것을 확인했습니다. 빠진 범위를 정리해 담당자와 함께 보완하고, 완성본을 다시 확인하겠습니다.'
      ],
      peer: [
        '{v}{o}에 빠진 항목이 있습니다. 누락분 확인해서 보내 주시면 좋겠습니다.',
        '{v}{o}에서 일부 항목이 빠져 있는 것을 확인했습니다. 누락된 부분을 정리해 다시 보내 주시면 바로 반영하겠습니다.',
        '{v}{o} 잘 받았습니다. 확인 중에 일부 항목이 빠져 있는 것 같아서, 시간 되실 때 누락분만 추가로 보내 주시면 감사하겠습니다.'
      ],
      client: [
        '전달받은 자료에서 일부 항목이 누락되어 있었습니다. 누락분을 보완해 다시 안내드리겠습니다.',
        '전달해 주신 자료 중 일부 항목이 누락된 것으로 확인되었습니다. 번거로우시겠지만 누락분을 보완하여 다시 안내드리겠습니다.',
        '자료를 자세히 챙겨 주셔서 감사합니다. 확인 과정에서 일부 항목이 빠져 있는 것으로 보여, 저희 쪽에서도 다시 점검한 뒤 보완본을 정리해 안내드리겠습니다.'
      ],
      feedback: [
        '{v}{o}에서 일부 항목이 빠져 있었습니다. 제출 전에 항목 체크리스트와 비교해 주시면 좋겠습니다.',
        '{v}이번 {o}에서 일부 항목이 누락된 부분이 있었습니다. 다음에는 제출 전에 체크리스트와 한 번 더 비교하는 단계를 두면 좋을 것 같습니다.',
        '{v}이번 {o}에서 일부 항목이 빠진 부분이 있었습니다. 확인이 어려웠던 부분이 있었다면 함께 이유를 짚어 보고, 다음에는 체크리스트로 한 번 더 확인해 보면 좋겠습니다.'
      ]
    },
    cost: {
      exec: [
        '{o}의 비용이 예상보다 높습니다. 대안 견적과 비교해 다시 검토하겠습니다.',
        '{o}의 비용이 예상 범위보다 높아 예산 대비 효과를 다시 검토할 필요가 있습니다. 대안 견적을 받아 비교해 보고드리겠습니다.',
        '{o}의 비용이 당초 예상보다 다소 높게 책정되어, 예산 안에서 더 나은 선택지가 있을지 다시 살펴보고 있습니다. 몇 가지 대안을 비교해 정리한 뒤 보고드리겠습니다.'
      ],
      peer: [
        '{v}{o}의 비용이 생각보다 높아서요. 대안 견적을 한 번 같이 비교해 보면 좋겠습니다.',
        '{v}{o}의 비용이 예상보다 높게 나와 예산 범위에서 다시 검토가 필요할 것 같습니다. 대안이 있을지 함께 비교해 주시면 감사하겠습니다.',
        '{v}{o} 정리해 주셔서 감사합니다. 비용이 예상보다 높게 느껴져서, 예산 안에서 조정 가능한 부분이 있을지 함께 한 번 봐 주시면 좋겠습니다.'
      ],
      client: [
        '{o}의 비용이 저희 예산 범위를 넘어섭니다. 대안 조건을 다시 논의드리고 싶습니다.',
        '{o}의 비용이 저희 내부 예산 범위를 다소 넘어서, 조건을 다시 조율해 보고 싶습니다. 가능한 대안이 있으실지 검토 부탁드립니다.',
        '{o}에 대해 자세히 안내해 주셔서 감사합니다. 저희 예산 범위와 비교했을 때 다소 부담이 있어, 조정 가능한 범위가 있을지 편하게 논의드리고 싶습니다.'
      ],
      feedback: [
        '{v}{o}의 비용이 예상보다 높아 보입니다. 산정 기준을 함께 확인해 보면 좋겠습니다.',
        '{v}{o}의 비용이 예상 범위보다 높게 느껴집니다. 다음에는 산정 기준을 함께 확인한 뒤 결정하면 좋을 것 같습니다.',
        '{v}{o}의 비용 부분에서 조금 더 논의가 필요해 보여 말씀드립니다. 산정 기준을 함께 확인해 보고, 더 나은 선택지가 있다면 같이 찾아보면 좋겠습니다.'
      ]
    },
    reject: {
      exec: [
        '{oT} 이번에는 진행하지 않는 편이 좋겠습니다. 우선순위 대비 효과가 낮아 보입니다.',
        '{oT} 이번에는 진행을 보류하는 것을 제안드립니다. 기대 효과 대비 우선순위가 낮다고 판단됩니다. 대안을 정리해 다시 보고드리겠습니다.',
        '{o}에 대해 검토해 보았는데, 현재 우선순위에서는 다른 과제를 먼저 진행하는 것이 더 효과적일 것 같습니다. 다음 사이클에 다시 검토할 수 있도록 대안을 정리해 보고드리겠습니다.'
      ],
      peer: [
        '{v}{oT} 이번에는 잠시 보류하면 어떨까요? 우선순위를 다시 맞춰 보면 좋을 것 같습니다.',
        '{v}{oT} 이번 사이클에서는 보류하고 다른 우선순위부터 진행하는 것이 어떨까요? 의견 주시면 함께 정리해 보겠습니다.',
        '{v}제안해 주신 {o}, 감사합니다. 이번에는 일정과 우선순위를 고려했을 때 다음에 함께 진행해 보면 더 좋을 것 같습니다. 다른 의견 있으시면 편하게 말씀해 주세요.'
      ],
      client: [
        '{oT} 이번에는 진행이 어려울 것 같습니다. 양해 부탁드립니다.',
        '{oT} 저희 내부 일정과 우선순위를 고려했을 때 이번에는 진행이 어렵습니다. 너그러운 양해 부탁드립니다.',
        '좋은 제안 주셔서 진심으로 감사합니다. {oT} 이번에는 저희 내부 우선순위와 일정을 고려했을 때 진행이 어려운 점 양해 부탁드립니다. 다음 기회에 함께할 수 있으면 좋겠습니다.'
      ],
      feedback: [
        '{v}{oT} 기준에 맞춰 다시 검토가 필요할 것 같습니다. 우선순위 기준을 함께 확인해 보면 좋겠습니다.',
        '{v}{oT} 현재 우선순위 기준과 맞지 않아 보여 다시 검토가 필요합니다. 어떤 기준을 두고 평가하면 좋을지 함께 정리해 보면 좋겠습니다.',
        '{v}{o}에 대해 고민해 주셔서 감사합니다. 현재 기준과 우선순위를 함께 짚어 보고, 다음에 더 나은 방향으로 이어가면 좋겠습니다.'
      ]
    },
    quality: {
      exec: [
        '{o}의 완성도가 기대에 못 미칩니다. 기준을 정리해 다시 검토하겠습니다.',
        '{o}의 완성도가 내부 기준에 못 미치는 부분이 있습니다. 기준을 다시 정리해 보완 방향을 보고드리겠습니다.',
        '{oO} 검토해 보았는데, 일부 영역에서 기대한 완성도와 차이가 있었습니다. 기준을 함께 맞춰 보고, 보완 방안을 정리해 보고드리겠습니다.'
      ],
      peer: [
        '{v}{oS} 기대했던 수준과 조금 차이가 있습니다. 어느 부분을 더 다듬으면 좋을지 같이 봐 주시면 좋겠습니다.',
        '{v}{oO} 검토해 보았는데 일부 부분에서 기대한 기준과 차이가 있었습니다. 기준을 맞춰 한 번 더 다듬어 주시면 좋겠습니다.',
        '{v}{o} 작업해 주셔서 감사합니다. 몇몇 부분에서 조금 더 다듬으면 좋을 것 같아서, 관련 기준을 정리해 함께 봐 주시면 좋겠습니다.'
      ],
      client: [
        '{o}의 일부 부분이 기준에 맞지 않아 보완이 필요합니다. 수정 방향을 정리해 안내드리겠습니다.',
        '전달해 주신 {o} 중 일부가 기준에 맞지 않는 부분이 있어 보완을 요청드립니다. 기준을 정리해 다시 안내드리겠습니다.',
        '전달해 주신 {oO} 자세히 검토해 보았습니다. 일부 부분이 기준과 다소 차이가 있어, 저희 쪽에서 기준을 정리해 다시 안내드리겠습니다. 조금만 더 함께 맞춰 보면 좋겠습니다.'
      ],
      feedback: [
        '{v}이번 {oT} 기대한 기준과 차이가 있었습니다. 어떤 기준을 채워야 하는지 함께 정리해 보면 좋겠습니다.',
        '{v}이번 {oT} 기대한 완성도 기준과 차이가 있었습니다. 다음에는 어떤 기준을 맞춰야 하는지 함께 정리해 두면 좋을 것 같습니다.',
        '{v}이번 {o}에 대해 고민해 주셔서 감사합니다. 기대했던 기준과 차이가 있던 부분을 함께 짚어 보고, 다음에는 더 나은 결과로 이어질 수 있게 같이 정리해 보면 좋겠습니다.'
      ]
    },
    change: {
      exec: [
        '{oO} 수정해 다시 받아야 합니다. 수정 요청 사항을 정리해 전달하겠습니다.',
        '{o}에 대한 수정이 필요합니다. 수정 요청 사항을 정리해 전달하고, 반영본을 다시 확인하겠습니다.',
        '{o}에서 일부 조정이 필요한 부분을 확인했습니다. 담당자와 수정 방향을 맞춘 뒤 반영본을 다시 확인하겠습니다.'
      ],
      peer: [
        '{v}{oO} 수정 부탁드립니다. 반영되면 다시 공유해 주세요.',
        '{v}{o} 부분 수정이 필요합니다. 수정 요청 사항을 정리해 전달드리면, 반영 후 다시 공유해 주시면 감사하겠습니다.',
        '{v}{o} 잘 받았습니다. 몇 가지 부분만 조정하면 좋을 것 같아서 요청 사항을 정리해 전달드리겠습니다. 가능하실 때 반영해 주시면 감사하겠습니다.'
      ],
      client: [
        '{o}에 대한 수정을 요청드립니다. 수정 사항을 정리해 안내드리겠습니다.',
        '전달해 주신 {o}에 대해 일부 수정을 요청드립니다. 요청 사항을 정리해 다시 안내드리겠습니다.',
        '전달해 주신 {o} 잘 확인했습니다. 몇 가지 부분에서 조정이 가능할지 정중히 요청드립니다. 구체적인 사항은 정리해서 다시 안내드리겠습니다.'
      ],
      feedback: [
        '{v}{oT} 수정이 한 번 더 필요합니다. 수정 기준을 함께 확인해 주시면 좋겠습니다.',
        '{v}{oT} 수정이 한 번 더 필요한 상태입니다. 수정 요청 사항을 정리해 전달드리면 반영해 주시면 좋겠습니다.',
        '{v}{oT} 조금만 더 다듬으면 좋을 것 같습니다. 수정 방향을 함께 정리해 전달드리겠습니다.'
      ]
    },
    request: {
      exec: [
        '{o} 확인을 요청드립니다. 결과를 받으면 바로 공유하겠습니다.',
        '{o}에 대한 확인이 필요합니다. 담당자에게 요청해 결과를 받는 대로 공유하겠습니다.',
        '{o}에 대해 한 번 더 확인이 필요할 것 같습니다. 담당자와 확인한 뒤 결과를 정리해 공유드리겠습니다.'
      ],
      peer: [
        '{v}{o} 확인 부탁드립니다. 확인되면 회신 주세요.',
        '{v}{o} 한 번 확인해서 회신 부탁드립니다. 확인되는 대로 바로 진행하겠습니다.',
        '{v}바쁘시겠지만 {o} 한 번 더 확인해 주시면 감사하겠습니다. 확인되면 바로 다음 단계로 진행하겠습니다.'
      ],
      client: [
        '{o}에 대해 확인을 부탁드립니다. 확인되는 대로 안내드리겠습니다.',
        '번거로우시겠지만 {o}에 대해 한 번 더 확인을 부탁드립니다. 확인되는 대로 바로 안내드리겠습니다.',
        '바쁘신 중에 죄송하지만, {o}에 대해 한 번 더 확인해 주실 수 있을까요? 확인되는 대로 바로 다음 단계를 안내드리겠습니다.'
      ],
      feedback: [
        '{v}{o} 확인해서 공유해 주시면 좋겠습니다.',
        '{v}{o} 확인해서 공유해 주시면 좋겠습니다. 확인 후 함께 정리해 보겠습니다.',
        '{v}{o} 한 번 더 확인해 주시면 좋겠습니다. 어려운 부분이 있으면 함께 정리해 보겠습니다.'
      ]
    },
    praise: {
      exec: [
        '{oS} 기대 이상으로 잘 정리되었습니다. 관련 내용을 공유드립니다.',
        '{oS} 기대 이상으로 완성되었습니다. 주요 내용을 정리해 공유드리겠습니다.',
        '{oS} 기대 이상으로 잘 마무리되었습니다. 팀에 공유할 수 있도록 핵심 내용을 정리해 보고드리겠습니다.'
      ],
      peer: [
        '{v}{o} 정말 잘 정리해 주셔서 감사합니다. 덕분에 일정이 수월했습니다.',
        '{v}{o} 깔끔하게 정리해 주셔서 감사합니다. 덕분에 다음 단계도 수월하게 진행할 수 있을 것 같습니다.',
        '{v}바쁘신 중에 {o} 이렇게 잘 정리해 주셔서 정말 감사합니다. 덕분에 많은 도움이 되었습니다.'
      ],
      client: [
        '{o} 잘 받았습니다. 꼼꼼하게 정리해 주셔서 감사합니다.',
        '{o} 잘 확인했습니다. 꼼꼼하게 정리해 주셔서 감사합니다. 다음 단계도 잘 부탁드립니다.',
        '{o} 잘 받아 보았습니다. 세심하게 정리해 주셔서 진심으로 감사합니다. 다음 단계도 함께 잘 이어가겠습니다.'
      ],
      feedback: [
        '{v}{o} 깔끔하게 잘 정리해 주셔서 감사합니다. 이 흐름대로 계속 진행해 주시면 좋겠습니다.',
        '{v}이번 {oT} 깔끔하게 잘 정리해 주셨습니다. 이 기준대로 계속 진행해 주시면 좋겠습니다.',
        '{v}이번 {o} 정말 잘 정리해 주셔서 감사합니다. 이런 부분이 팀에 좋은 영향을 주고 있습니다. 앞으로도 지금 흐름대로 이어가 주시면 좋겠습니다.'
      ]
    },
    general: {
      exec: [
        '{o} 확인 후 대응 방안을 정리하겠습니다.',
        '{o}에 대해 확인이 필요합니다. 세부 내용을 정리한 뒤 대응 방안을 보고드리겠습니다.',
        '{o}에 대해 검토가 필요한 상황입니다. 담당자와 함께 세부 내용을 확인한 뒤 대응 방안을 정리해 보고드리겠습니다.'
      ],
      peer: [
        '{v}{o} 확인 부탁드립니다. 확인되면 회신 주세요.',
        '{v}{o}에 대해 함께 확인해 보면 좋겠습니다. 확인되는 대로 다음 단계를 정리하겠습니다.',
        '{v}바쁘시겠지만 {o}에 대해 한 번 함께 봐 주시면 감사하겠습니다. 제가 정리한 내용을 바탕으로 다음 단계를 진행하겠습니다.'
      ],
      client: [
        '{o}에 대해 확인을 부탁드립니다. 확인되는 대로 안내드리겠습니다.',
        '{o}에 대해 확인한 뒤 자세히 안내드리겠습니다. 조금만 기다려 주시면 감사하겠습니다.',
        '문의 주신 {o}에 대해 자세히 확인하고 있습니다. 확인되는 대로 정확하게 안내드리겠습니다. 기다려 주셔서 감사합니다.'
      ],
      feedback: [
        '{v}{o}에 대해 함께 확인해 보면 좋겠습니다.',
        '{v}{o}에 대해 함께 정리해 보면 좋겠습니다. 확인 후 다음 단계를 정리해 보겠습니다.',
        '{v}{o}에 대해 편하게 이야기해 주시면 좋겠습니다. 함께 확인해 보고 다음 단계를 정리해 보겠습니다.'
      ]
    }
  };

  var CONNECT = { exec: '아울러', peer: '또한', client: '또한', feedback: '또한' };
  var URGENT = {
    exec: ' 일정이 촉박한 만큼 우선순위로 두고 처리하겠습니다.',
    peer: ' 일정이 촉박한 만큼 가능한 한 빠르게 회신 주시면 감사하겠습니다.',
    client: ' 일정이 촉박한 점 감안해 최대한 신속히 안내드리겠습니다.',
    feedback: ' 일정이 촉박했던 점을 감안해, 다음에는 진행 상황을 먼저 공유해 주시면 좋겠습니다.'
  };

  function buildText(a, tone, strength) {
    var level = Math.max(0, Math.min(2, strength | 0));
    var cat = a.primary || 'general';
    if (!TPL[cat]) cat = 'general';
    var ctx = makeCtx(a, cat);
    var text = fill(TPL[cat][tone][level], ctx);

    var secs = SECOND_OK[cat] || [];
    for (var i = 0; i < a.issues.length; i++) {
      var s = a.issues[i];
      if (s !== cat && secs.indexOf(s) >= 0) {
        text += ' ' + CONNECT[tone] + ' ' + SECOND_CLAUSE[s] + '.';
        break;
      }
    }
    if (a.urgent && cat !== 'praise') text += URGENT[tone];
    return text;
  }

  function reframe(raw, strength) {
    var text = (raw || '').trim();
    if (!text) {
      return { empty: true, analysis: null, highlights: [], counts: { blame: 0, judgment: 0, command: 0 }, tones: [] };
    }
    var a = analyze(text);
    var hl = findHighlights(text);
    var counts = { blame: 0, judgment: 0, command: 0 };
    hl.forEach(function (h) { counts[h.type]++; });
    var tones = TONES.map(function (t) {
      return { id: t.id, no: t.no, name: t.name, tag: t.tag, desc: t.desc, text: buildText(a, t.id, strength) };
    });
    return { empty: false, analysis: a, highlights: hl, counts: counts, tones: tones };
  }

  global.SOFTEN = {
    TONES: TONES,
    STRENGTHS: STRENGTHS,
    SAMPLES: SAMPLES,
    CAT_LABEL: CAT_LABEL,
    HL_TYPES: HL_TYPES,
    analyze: analyze,
    findHighlights: findHighlights,
    reframe: reframe
  };
})(typeof window !== 'undefined' ? window : globalThis);
