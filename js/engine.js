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

  /* ══════════════════════════════════════════════════════════════════
   * ENGLISH — idiomatic global business English engine
   * + inclusive / cultural nuance detection
   * ══════════════════════════════════════════════════════════════════ */

  var EN_TONES = [
    { id: 'exec',     no: '01', name: 'Executive / Manager Update', tag: 'EXEC',   desc: 'Facts · impact · next step, blameless' },
    { id: 'peer',     no: '02', name: 'Cross-Team / Peer Collab',   tag: 'PEER',   desc: 'Collaborative ask · clear action' },
    { id: 'client',   no: '03', name: 'Client / External Email',    tag: 'CLIENT', desc: 'Polite · accountable · formal' },
    { id: 'feedback', no: '04', name: '1:1 Feedback',               tag: '1:1',    desc: 'Process-focused, not person-focused' }
  ];

  var EN_STRENGTHS = [
    { id: 0, name: 'Direct',     note: 'Straight to the point — just the facts and the ask, kept short.' },
    { id: 1, name: 'Standard',   note: 'Balances the facts and the next step in plain business English.' },
    { id: 2, name: 'Diplomatic', note: 'Eases the other side’s load and frames it as solving it together.' }
  ];

  var EN_SAMPLES = [
    { text: 'A sent it late and ruined everything', hint: 'Blame shifting / delay' },
    { text: 'Wrong numbers, redo this', hint: 'Revision / error' },
    { text: 'This is way too expensive, waste of money', hint: 'Pricing / budget pushback' },
    { text: "Bad idea, let's just scrap it", hint: 'Rejection / disagreement' }
  ];

  var EN_CAT_LABEL = {
    delay: 'Delay', notsent: 'Not delivered', error: 'Error', missing: 'Missing items', cost: 'Cost',
    reject: 'Pushing back', quality: 'Quality', change: 'Revision', deadline: 'Deadline',
    request: 'Request', praise: 'Positive feedback', general: 'General'
  };

  var EN_HL_TYPES = {
    blame:    { label: 'Calling out',        note: 'Names or points at a person or team' },
    judgment: { label: 'Judgment / emotion', note: 'Absolute or emotionally charged wording' },
    command:  { label: 'Command tone',       note: 'Reads like an order' },
    nuance:   { label: 'Nuance',             note: 'Wording that can feel dated or non-inclusive in a global setting' }
  };

  var EN_TEXT = {
    hlCount: function (n) { return n ? (n + (n === 1 ? ' phrase' : ' phrases')) : 'none'; },
    hlNone: 'none',
    hlMsg: 'Highlighted wording can land as blame, pressure, or a dated idiom. The versions below keep the facts and switch to neutral, inclusive phrasing.',
    hlNuanceOnly: 'No blame or pressure here — just a few global-nuance tweaks worth making below.',
    hlCalm: 'Nothing sharp stands out. This reads plainly enough to send as is.',
    aPrefix: 'Read as — ',
    aWho: 'Target ',
    aIssue: 'Issue ',
    aImpact: 'Impact ',
    aUrgent: 'Urgent timeline',
    aNone: 'No key signals found'
  };

  var KO_TEXT = {
    hlCount: function (n) { return n ? (n + '개 표현') : '없음'; },
    hlNone: '없음',
    hlMsg: '표시한 부분이 상대를 방어적으로 만들 수 있어요. 아래 문장에서는 사실만 남기고 표현을 부드럽게 바꿨어요.',
    hlNuanceOnly: '직격탄 표현은 눈에 띄지 않아요.',
    hlCalm: '직격탄 표현은 눈에 띄지 않아요. 그대로 보내도 괜찮은 담백한 문장이에요.',
    aPrefix: '읽어낸 것 — ',
    aWho: '대상 ',
    aIssue: '이슈 ',
    aImpact: '영향 ',
    aUrgent: '급한 일정',
    aNone: '핵심 키워드 없음'
  };

  /* ───────────── English nouns / names / nuance dictionary ───────────── */

  var EN_NAMES = ['john','sarah','mike','michael','david','emily','alex','chris','kevin','jane','tom','emma','daniel','rachel','james','jason','amy','lisa','paul','anna','hannah','sam','ben','nick','kate','jake','lucy','ryan','eric','brian','tim','steve','karen','maria','robert','jessica','ashley','sophie','mia','noah','liam','olivia','ethan','grace','henry','leo','chloe','zoe','yuna','minjun','minji','jiho','seojin','haeun','doyun','jennifer','matthew','andrew','josh','joshua','megan','nina','oliver','lucas','kai','bob','dan','eva'];

  var EN_NOT_NAMES = ['he','she','they','we','you','it','this','that','these','those','the','a','an','i','but','and','so','if','when','my','our','your','their','his','her','please','why','what','how','who','where','has','have','had','was','were','is','are','do','does','did','can','could','will','would','should','not','no','yes','also','still','just','last','next','one','every','some','all','most','more','less','then','there','here','now','today','yesterday','tomorrow','ok','okay','hi','hello','hey','dear','thanks','thank','best','regards','moreover','however','finally','first','second','after','before','since','while','because','although','though','unfortunately','basically','actually','honestly','seriously','again','another','other','each','any','many','much','few','both','either','neither','such','own','same','only','very','too','really','quite','pretty','rather','almost','enough','already','always','never','often','sometimes','usually','maybe','perhaps','probably','possibly','certainly','definitely','absolutely','totally','completely','wrong','bad','late','this','that','everyone','team','guys','merry','happy','sorry','quick','quickly'];

  var EN_OBJ_MAP = {
    report: 'report', reports: 'report', number: 'numbers', numbers: 'numbers', data: 'data', file: 'file', files: 'file',
    doc: 'doc', docs: 'doc', document: 'document', documents: 'document', deck: 'deck', decks: 'deck', slide: 'slide', slides: 'slides',
    spreadsheet: 'spreadsheet', excel: 'spreadsheet', email: 'email', emails: 'email', mail: 'email', draft: 'draft', design: 'design', designs: 'design',
    mockup: 'mockup', mockups: 'mockup', code: 'code', page: 'page', pages: 'page', proposal: 'proposal', proposals: 'proposal',
    pitch: 'pitch', idea: 'idea', quote: 'quote', quotes: 'quote', estimate: 'estimate', invoice: 'invoice', schedule: 'schedule', timeline: 'timeline',
    presentation: 'presentation', meeting: 'meeting', contract: 'contract', receipt: 'receipt', spec: 'spec', specs: 'spec',
    translation: 'translation', image: 'image', images: 'image', video: 'video', logo: 'logo', chart: 'chart', graph: 'graph', plan: 'plan',
    roadmap: 'roadmap', summary: 'summary', notes: 'notes', brief: 'brief', content: 'content', banner: 'banner', thumbnail: 'thumbnail',
    forecast: 'forecast', script: 'script', attachment: 'attachment', attachments: 'attachment', form: 'form', survey: 'survey', listing: 'listing',
    checklist: 'checklist', playbook: 'playbook', briefs: 'brief', mockups: 'mockup', build: 'build', builds: 'build',
    deploy: 'deploy', deployments: 'deployment', deployment: 'deployment', release: 'release', migration: 'migration', campaign: 'campaign', rollout: 'rollout'
  };
  var EN_OBJ_RE = new RegExp('\\b(' + Object.keys(EN_OBJ_MAP).sort(function (a, b) { return b.length - a.length; }).join('|') + ')\\b', 'gi');

  var KO_OBJ_EN = {
    '보고서': 'report', '숫자': 'numbers', '수치': 'numbers', '자료': 'file', '데이터': 'data', '기획서': 'proposal', '기획안': 'proposal',
    '결과물': 'deliverable', '결과': 'results', '아이디어': 'idea', '예산': 'proposal', '견적': 'quote', '일정': 'schedule', '스케줄': 'schedule',
    '발표': 'presentation', '초안': 'draft', '메일': 'email', '문서': 'document', '코드': 'code', '디자인': 'design', '시안': 'mockup',
    'ppt': 'deck', '피피티': 'deck', '엑셀': 'spreadsheet', '이미지': 'image', '사진': 'photo', '영상': 'video', '로고': 'logo',
    '계약서': 'contract', '페이지': 'page', '상세페이지': 'product page', '상세 페이지': 'product page', '차트': 'chart', '그래프': 'graph',
    '파일': 'file', '회의실': 'meeting room', '예약': 'booking', '회의': 'meeting', '미팅': 'meeting', '발송': 'send-out',
    '제출': 'submission', '승인': 'approval', '결재': 'approval', '정산': 'settlement', '청구': 'invoice', '계약': 'contract',
    '안내문': 'notice', '공지': 'notice', '슬라이드': 'slides', '리포트': 'report', '자료집': 'handbook', '번역': 'translation',
    '리뷰': 'review', '기획': 'plan', '명세서': 'spec', '증빙': 'supporting documents', '영수증': 'receipt'
  };

  var KO_WHO_TEAM = {
    '영업팀': 'the Sales team', '개발팀': 'the Engineering team', '마케팅팀': 'the Marketing team', '디자인팀': 'the Design team',
    '기획팀': 'the Planning team', '재무팀': 'the Finance team', '인사팀': 'the HR team', '운영팀': 'the Operations team',
    '고객사': 'the client', '클라이언트': 'the client', '바이어': 'the buyer', '고객': 'the client'
  };
  var KO_WHO_ROLE = {
    '팀장': 'the team lead', '과장': 'the manager', '대리': 'the associate', '부장': 'the director', '차장': 'the deputy manager',
    '매니저': 'the manager', '리더': 'the team lead', '선임': 'the senior lead', '실장': 'the head of the team',
    '본부장': 'the division head', '사장': 'the CEO', '대표': 'the CEO'
  };
  var KO_IMPACT_EN = {
    '일정 차질': 'a timeline slip', '일정 지연': 'a delay', '고객 대응 이슈': 'a customer-facing issue',
    '재작업': 'rework', '비용 손실': 'a financial loss', '운영 이슈': 'an operational issue',
    '업무 지연': 'a delay', '예산 부담': 'budget pressure', '일정 부담': 'extra planning',
    '품질 저하': 'a quality gap', '추가 작업': 'follow-up work'
  };

  /* ───────────── Inclusive / cultural nuance rules ───────────── */

  var NUANCE_RULES = [
    { id: 'holiday', re: /\b(?:merry|happy)\s+(?:christmas|xmas)\b/gi,
      to: ['Happy Holidays', "Season's Greetings"],
      why: { ko: '특정 종교를 가정하지 않는 인사말', en: 'Religion-neutral greeting for a global audience' },
      tag: { ko: '종교 중립 인사', en: 'religion-neutral greeting' } },
    { id: 'guys', re: /\b(?:(?:hey|hi|hello|ok(?:ay)?|alright)[,\s]+)?(?:you\s+)?guys\b/gi,
      to: ['everyone', 'team', 'folks'],
      why: { ko: '성별을 가정하지 않는 호칭', en: 'Gender-neutral way to address a group' },
      tag: { ko: '성별 중립 호칭', en: 'gender-neutral wording' } },
    { id: 'manpower', re: /\bmanpower\b/gi,
      to: ['headcount', 'staffing', 'bandwidth'],
      why: { ko: '성별 중립적인 인력 표현', en: 'Gender-neutral term for people and capacity' },
      tag: { ko: '성별 중립 표현', en: 'gender-neutral wording' } },
    { id: 'chair', re: /\b(?:chairman|chairwoman)\b/gi,
      to: ['chair', 'chairperson'],
      why: { ko: '성별 중립 직함', en: 'Gender-neutral title' },
      tag: { ko: '성별 중립 직함', en: 'gender-neutral title' } },
    { id: 'blocklist', re: /\b(black|white)list(?:ed|ing|s)?\b/gi,
      to: function (m) { return /^black/i.test(m) ? ['blocklist'] : ['allowlist']; },
      why: { ko: '포용적인 기술 용어', en: 'Inclusive terminology widely adopted in tech' },
      tag: { ko: '포용 용어', en: 'inclusive terminology' } },
    { id: 'masterbranch', re: /\bmaster\s+branch\b/gi,
      to: ['main branch'],
      why: { ko: '포용적인 브랜치 이름', en: 'Inclusive branch name' },
      tag: { ko: '포용 용어', en: 'inclusive terminology' } },
    { id: 'masterslave', re: /\bmaster\s*[-\/]\s*slave\b|\bslave\b|\bmaster\b/gi,
      to: function (m) {
        if (/master\s*[-\/]\s*slave/i.test(m)) return ['primary / replica'];
        if (/slave/i.test(m)) return ['replica'];
        return ['primary'];
      },
      why: { ko: '포용적인 기술 용어 (시스템·DB에서 권장)', en: 'Inclusive tech terminology recommended for systems and databases' },
      tag: { ko: '포용 용어', en: 'inclusive terminology' } },
    { id: 'sanity', re: /\bsanity[\s-]?check(?:s|ing)?\b/gi,
      to: ['quick review', 'gut check'],
      why: { ko: '정신건강 관련 표현을 피한 용어', en: 'Avoids mental-health-related language' },
      tag: { ko: '정신건강 배려 표현', en: 'mental-health-friendly wording' } },
    { id: 'blindspot', re: /\bblind[\s-]?spots?\b/gi,
      to: ['gap', 'missed area'],
      why: { ko: '장애 관련 표현을 피한 용어', en: 'Avoids disability-related language' },
      tag: { ko: '장애 배려 표현', en: 'disability-friendly wording' } },
    { id: 'asap', re: /\b(?:asap|as soon as possible|urgently|immediately|right now|right away)\b/gi,
      to: ['when you have a moment', 'by EOD if feasible'],
      why: { ko: '압박을 낮추면서 기한은 분명하게 남기는 표현', en: 'Keeps the deadline clear without the pressure' },
      tag: { ko: '부드러운 기한 표현', en: 'softer deadline phrasing' } },
    { id: 'must', re: /\byou\s+(?:must|need to|have to|should|got to)\b/gi,
      to: ['could we', 'please consider'],
      why: { ko: '지시를 협업 요청으로 바꾸는 표현', en: 'Turns a directive into a collaborative ask' },
      tag: { ko: '부드러운 요청 표현', en: 'softer directive' } },
    { id: 'bother', re: /\b(?:sorry to bother you|sorry to bother|apologies for bothering you|sorry for bothering you|just checking in|sorry for the trouble)\b/gi,
      to: ['following up on this', 'a quick follow-up'],
      why: { ko: '저자세 표현을 덜어낸 프로페셔널한 후속 연락', en: 'Drops the over-apologetic framing for a confident follow-up' },
      tag: { ko: '자신감 있는 후속 표현', en: 'confident follow-up' } },
    { id: 'noproblem', re: /\bno problem\b/gi,
      to: ['happy to help', 'glad to support'],
      why: { ko: '고객·임원에게 더 프로페셔널한 응답', en: 'Reads more professional with clients and executives' },
      tag: { ko: '프로페셔널 응대 표현', en: 'professional service phrasing' } },
    { id: 'heshe', re: /\b(?:he or she|his or her|him or her|s\/he)\b/gi,
      to: ['they', 'their'],
      why: { ko: '단수 they는 표준 포용 영어', en: 'Singular “they” is standard inclusive English' },
      tag: { ko: '성별 중립 표현', en: 'gender-neutral wording' } },
    { id: 'crazy', re: /\b(?:crazy|insane|nuts|psycho)\b/gi,
      to: ['unexpected', 'intense', 'a lot'],
      why: { ko: '정신건강 관련 낙인을 피한 표현', en: 'Avoids stigmatizing mental-health language' },
      tag: { ko: '정신건강 배려 표현', en: 'mental-health-friendly wording' } },
    { id: 'tonedeaf', re: /\btone[\s-]?deaf\b/gi,
      to: ['out of step', 'off the mark'],
      why: { ko: '장애 관련 표현을 피한 용어', en: 'Avoids disability-related language' },
      tag: { ko: '장애 배려 표현', en: 'disability-friendly wording' } },
    { id: 'deafears', re: /\b(?:fall(?:s|ing)?|fell)\s+on\s+deaf\s+ears\b/gi,
      to: ["isn't landing", "isn't connecting"],
      why: { ko: '장애 관련 표현을 피한 용어', en: 'Avoids disability-related language' },
      tag: { ko: '장애 배려 표현', en: 'disability-friendly wording' } },
    { id: 'aggressive', re: /\b(?:aggressive|unrealistic)\s+(?:deadline|timeline|schedule|target)\b/gi,
      to: ['ambitious timeline', 'stretch timeline'],
      why: { ko: '압박 대신 건설적으로 표현', en: 'Frames an ambitious target constructively' },
      tag: { ko: '건설적 표현', en: 'constructive framing' } },
    { id: 'grandfathered', re: /\bgrandfathered\b/gi,
      to: ['legacy', 'existing'],
      why: { ko: '역사적으로 배제적 뉘앙스가 있는 용어', en: 'Historic term with exclusionary roots' },
      tag: { ko: '포용 용어', en: 'inclusive terminology' } }
  ];

  function collectNuances(text) {
    var all = [];
    NUANCE_RULES.forEach(function (rule) {
      var re = new RegExp(rule.re.source, rule.re.flags);
      var m;
      while ((m = re.exec(text)) !== null) {
        if (m[0].length === 0) { re.lastIndex++; continue; }
        var to = typeof rule.to === 'function' ? rule.to(m[0]) : rule.to;
        all.push({ start: m.index, end: m.index + m[0].length, type: 'nuance', text: m[0], ruleId: rule.id, to: to, why: rule.why, tag: rule.tag });
      }
    });
    all.sort(function (a, b) {
      if (a.start !== b.start) return a.start - b.start;
      var la = a.end - a.start, lb = b.end - b.start;
      if (la !== lb) return lb - la;
      return 0;
    });
    var out = [], lastEnd = -1;
    for (var i = 0; i < all.length; i++) {
      if (all[i].start < lastEnd) continue;
      out.push(all[i]);
      lastEnd = all[i].end;
    }
    return out;
  }

  /* ───────────── English highlight rules ───────────── */

  var EN_BLAME_VERBS = '(?:sent|gave|said|told|did|made|is|was|has|had|forgot|missed|ruined|messed|dropped|lost|broke|delayed|screwed|failed|hasn\'?t|haven\'?t|didn\'?t|won\'?t|keeps?|always|never|still|should|needs?|forgets?|sends?|gives?|makes?|breaks?)';

  var EN_JUDGMENT = ['ruined','ruin','ruins','wrong','bad','worse','worst','terrible','awful','horrible','useless','pointless','wasted','waste','hate','hated','stupid','dumb','ridiculous','insane','crazy','late','failed','fail','fails','failure','mess','messy','messed','garbage','trash','sloppy','lazy','careless','incompetent','pathetic','joke','disaster','nightmare','sucks','crap','embarrassing','unacceptable','amateur','mediocre','poor','broken','never','always','totally','completely','obviously','expensive','overpriced','ripoff','scam','nonsense','absurd','annoying','frustrating','disappointed','disappointing','underwhelming','weak','chaos','way too','too expensive','waste of money','waste of time','messed up','not worth','no point','rip-off','rip off','a joke','not good','not great'];  

  var EN_COMMAND = ['redo this','redo it','redo','fix it','fix this','fix now','do it again','do it now','do this again','change it','change this','scrap it','scrap this','scrap that','drop it','kill it','send it now','send it again','resend it','resend','rewrite','remake','start over','stop','hurry up','hurry','just do it','get it done','make it quick',"don't",'do not',"why haven't you","why didn't you",'i need you to','i want you to','give me','tell me'];

  function altRe(words, flags) {
    var sorted = words.slice().sort(function (a, b) { return b.length - a.length; });
    return new RegExp('\\b(?:' + sorted.map(function (w) { return escapeReg(w); }).join('|') + ')\\b', flags);
  }

  var EN_HL_RES = [];
  (function buildEnHlRes() {
    // blame
    EN_HL_RES.push({ type: 'blame', re: new RegExp('(?:^|[^A-Za-z0-9\'’])([A-HJ-Z])(?:\'s)?(?=\\s+' + EN_BLAME_VERBS + '\\b)', 'g'), group: 1 });
    EN_HL_RES.push({ type: 'blame', re: /(?:^|[^A-Za-z0-9'’])([A-HJ-Z])'s\b/g, group: 1 });
    EN_HL_RES.push({ type: 'blame', re: new RegExp('\\b(?:' + EN_NAMES.join('|') + ')(?:\'s)?\\b', 'gi') });
    EN_HL_RES.push({ type: 'blame', re: /\b(?:Mr|Ms|Mrs|Dr)\.?\s+[A-Z][a-z]+\b/g });
    EN_HL_RES.push({ type: 'blame', re: /\b[A-Za-z]+\s+team\b/gi });
    EN_HL_RES.push({ type: 'blame', re: /\byour\s+(?:side|end)\b/gi });
    EN_HL_RES.push({ type: 'blame', re: /\b(?:my|the)\s+(?:boss|manager|lead|team lead|client|customer|vendor|supplier|designer|developer|devs?|intern|new hire)\b/gi });
    EN_HL_RES.push({ type: 'blame', re: /\b(?:they|them|their|theirs)\b/gi });
    EN_HL_RES.push({ type: 'blame', re: /\b(?:he|him|his|she|her|hers)\b/gi });
    EN_HL_RES.push({ type: 'blame', re: /\byou\s+(?:never|always|still|didn'?t|did not|won'?t|haven'?t|keep|kept|forgot|ruined|messed|broke|lost|dropped|failed)\b/gi });
    EN_HL_RES.push({ type: 'blame', re: /\byour\s+(?:team|fault|mistake|mess|delay|error|work|report|file|design|code|numbers|deck|draft|deliverable|deadline|job)\b/gi });
    // command
    EN_COMMAND.forEach(function (w) { EN_HL_RES.push({ type: 'command', re: new RegExp('\\b' + escapeReg(w) + '\\b', 'gi') }); });
    // judgment
    EN_HL_RES.push({ type: 'judgment', re: altRe(EN_JUDGMENT, 'gi') });
  })();

  var TYPE_PRIORITY_EN = { blame: 0, command: 1, nuance: 2, judgment: 3 };

  function findHighlightsEn(text) {
    if (!text) return [];
    var all = [];
    EN_HL_RES.forEach(function (rule) {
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
    collectNuances(text).forEach(function (n) {
      all.push({ start: n.start, end: n.end, type: 'nuance' });
    });
    all.sort(function (a, b) {
      if (a.start !== b.start) return a.start - b.start;
      var la = a.end - a.start, lb = b.end - b.start;
      if (la !== lb) return lb - la;
      return TYPE_PRIORITY_EN[a.type] - TYPE_PRIORITY_EN[b.type];
    });
    var picked = [], lastEnd = -1;
    for (var i = 0; i < all.length; i++) {
      var h = all[i];
      if (h.start < lastEnd) continue;
      picked.push(h);
      lastEnd = h.end;
    }
    return picked;
  }

  /* ───────────── English analysis ───────────── */

  function extractWhoEn(text) {
    var m;
    // 1) single-letter name ("A sent it late", "A's report")
    m = text.match(new RegExp('(?:^|[^A-Za-z0-9\'’])([A-HJ-Z])(?:\'s)?\\s+' + EN_BLAME_VERBS + '\\b'));
    if (m) return { who: m[1], whoKind: 'person', target: m[1] };
    m = text.match(/(?:^|[^A-Za-z0-9'’])([A-HJ-Z])'s\b/);
    if (m) return { who: m[1], whoKind: 'person', target: m[1] };
    // 2) known first names (any case)
    m = text.match(new RegExp('\\b(' + EN_NAMES.join('|') + ')\\b', 'i'));
    if (m) {
      var nm = m[1].charAt(0).toUpperCase() + m[1].slice(1).toLowerCase();
      return { who: nm, whoKind: 'person', target: nm };
    }
    // 3) Mr./Ms. + Name
    m = text.match(/\b((?:Mr|Ms|Mrs|Dr)\.?\s+[A-Z][a-z]+)\b/);
    if (m) return { who: m[1], whoKind: 'person', target: m[1] };
    // 4) sentence-start capitalised name + blame verb
    m = text.match(new RegExp('^([A-Z][a-z]{1,14})\\s+' + EN_BLAME_VERBS + '\\b'));
    if (m && EN_NOT_NAMES.indexOf(m[1].toLowerCase()) < 0) return { who: m[1], whoKind: 'person', target: m[1] };
    // 5) team
    m = text.match(/\byour team\b/i);
    if (m) return { who: 'your team', whoKind: 'team', target: 'your team' };
    m = text.match(/\bthe\s+([A-Za-z]+)\s+team\b/i);
    if (m) { var t1 = 'the ' + m[1].charAt(0).toUpperCase() + m[1].slice(1).toLowerCase() + ' team'; return { who: t1, whoKind: 'team', target: t1 }; }
    m = text.match(/\b([A-Za-z]+)\s+team\b/i);
    if (m) { var t2 = 'the ' + m[1].charAt(0).toUpperCase() + m[1].slice(1).toLowerCase() + ' team'; return { who: t2, whoKind: 'team', target: t2 }; }
    // 6) roles
    m = text.match(/\b(my boss|my manager|my lead|the team lead|the manager|the client|the customer|the vendor|the supplier|the designer|the developer|the devs?|the intern|the new hire|management|leadership)\b/i);
    if (m) { var role = m[1].toLowerCase().replace(/^the devs?$/, 'the developer'); return { who: role, whoKind: 'role', target: role }; }
    // 7) pronouns in blame context
    m = text.match(/\b(they|he|she)\b\s+(?:never|always|still|didn'?t|did not|won'?t|haven'?t|keep|kept|forgot|ruined|messed|broke|lost|dropped|failed|sent|gave|said|made|are|were|is|was|can'?t|should)\b/i);
    if (m) return { who: null, whoKind: 'pronoun', target: m[1].toLowerCase() };
    if (/\byou\s+(?:never|always|still|didn'?t|did not|won'?t|haven'?t|keep|kept|forgot|ruined|messed|broke|lost|dropped|failed)\b/i.test(text) ||
        /\byour\s+(?:team|fault|mistake|mess|delay|error|work|report|file|design|code|numbers|deck|draft|deliverable|deadline|job)\b/i.test(text)) {
      return { who: null, whoKind: 'pronoun', target: 'you' };
    }
    return null;
  }

  function extractObjEn(text) {
    var re = new RegExp(EN_OBJ_RE.source, 'gi');
    var hits = [], m;
    while ((m = re.exec(text)) !== null) {
      var w = EN_OBJ_MAP[m[0].toLowerCase()];
      if (w && hits.indexOf(w) < 0) hits.push(w);
    }
    return hits.slice(0, 2).join(' and ');
  }

  var EN_ISSUE_RULES = [
    ['error',   /\b(wrong|incorrect|inaccurate|inaccuracy|error|errors|mistake|mistakes|typo|typos|bug|bugs|miscalculat\w*|misread|mismatch\w*|messed up|messed|muck(?:ed)? up|broke|broken)\b|\bnumbers?\s+(is|are|was|were)\s+(wrong|off)\b|\boff by\b/],
    ['notsent', /\b(didn'?t|did not|never|haven'?t|hasn'?t|not|wasn'?t|weren'?t)\s+(?:yet\s+)?(?:send|sent|receive|received|get|got|arrive|arrived|come|came|share|shared|deliver|delivered|show up|showed up|reply|replied|respond|responded)\b|\bno sign of\b|\bnothing yet\b|\bstill waiting\b|\bnot yet (?:here|arrived|received|come)\b|\bnever got\b|\bdidn'?t get\b/],
    ['missing', /\b(missing|forgot|forgotten|forget|left out|left off|omitted|omit|skipped|skip|incomplete|forgot to include|didn'?t include|not included|leave out)\b/],
    ['delay',   /\b(late|delayed|delay|delays|overdue|behind schedule|behind|postponed|pushed back|too slow|slow|took forever|dragging|dragged|waiting (?:on|for)|waited|still not here)\b|\bmissed (?:the )?(?:deadline|due date|launch|release|window)\b/],
    ['reject',  /\b(scrap|scrap it|drop it|drop this|let'?s not|let us not|don'?t do|do not proceed|don'?t proceed|forget it|no need|not worth|no point|kill it|cancel|pull the plug|abandon|bin it|skip it)\b/],
    ['cost',    /\b(expensive|costly|overpriced|pricey|cost|costs|price|pricing|budget|quote|quotes|cheaper|afford|money|over budget|rip[- ]?off)\b|\bwaste of money\b/],
    ['quality', /\b(bad|terrible|awful|horrible|poor|sloppy|messy|mess|garbage|trash|unusable|amateur|mediocre|low quality|bad quality|poor quality|not great|not good|not impressed|disappoint\w*|weak|underwhelming|cheap[- ]looking|disaster|joke)\b/],
    ['change',  /\b(redo|fix|revise|rewrite|remake|rework|change|adjust|amend|update|start over|do it again)\b/],
    ['deadline', /\b(?:finish|finishing|wrap up|wrapping up|complete|completing|submit|submitting|turn in|hand in|close out|closing out|deliver|delivering|send over)\b[^.?!]{0,40}\b(?:asap|as soon as possible|today|tonight|tomorrow|by eod|eod|by eow|eow|right now|immediately|by (?:mon|tues?|wed(?:nes)?|thu(?:rs)?|fri|sat(?:ur)?|sun)(?:day)?|this week|by the end of|before the weekend)\b|\b(?:deadline|due date)\b[^.?!]{0,25}\b(?:today|tonight|tomorrow|eod|eow|this week|friday|monday)\b|\b(?:eod|eow|cob)\b/],
    ['praise',  /\b(great|good job|well done|nice work|nicely|love it|amazing|awesome|perfect|fantastic|impressive|thanks|thank you|kudos|solid work)\b/],
    ['request', /\b(please|send|share|check|confirm|review|look at|follow up|let me know|tell me|give me|need you to|can you|could you|resend|forward|update me|get back to me)\b/]
  ];

  var EN_IMPACT_RULES = [
    [/\b(ruin\w*|destroy\w*|catastroph\w*)\b/, 'a significant setback'],
    [/\b(screwed|messed up|disaster|nightmare|blew up|blown up)\b/, 'a major disruption'],
    [/\b(missed|miss|blew|blown)\s+(the\s+)?(deadline|due date|launch|release|window)\b/, 'a missed deadline'],
    [/\b(complaint|complain\w*|escalat\w*|angry (?:client|customer)|client is (?:angry|upset))\b/, 'a customer-facing issue'],
    [/\b(lost|lose|losing)\s+(?:a\s+|the\s+)?(?:client|customer|account|sale|deal)\b|\bfinancial loss\b/, 'a lost opportunity'],
    [/\b(outage|downtime|broke(?:n)? (?:prod|production|the site)|site is down|server is down)\b/, 'an operational issue']
  ];

  var EN_IMPACT_DEFAULT = {
    delay: 'a timeline slip', notsent: 'a timeline slip', error: 'rework', missing: 'rework', change: 'rework',
    request: 'a delay', cost: 'budget pressure', reject: 'extra planning', quality: 'rework', deadline: 'a tight turnaround',
    praise: 'a win', general: 'follow-up work'
  };

  var EN_URGENT_RE = /\b(asap|as soon as possible|right now|immediately|urgent(?:ly)?|hurry|today|tomorrow|by eod|eod|eow|by end of (?:day|week)|by (?:mon|tue|wed|thu|fri|sat|sun)[a-z]*|tonight)\b/;

  function analyzeEn(raw) {
    var text = (raw || '').replace(/\r\n/g, '\n').trim();
    var norm = text.toLowerCase().replace(/\s+/g, ' ');
    var whoInfo = extractWhoEn(text);
    var bare = extractObjEn(text);
    var issues = [];
    EN_ISSUE_RULES.forEach(function (rule) {
      if (rule[1].test(norm)) issues.push(rule[0]);
    });
    var impact = null, impactExplicit = false;
    for (var i = 0; i < EN_IMPACT_RULES.length; i++) {
      if (EN_IMPACT_RULES[i][0].test(norm)) { impact = EN_IMPACT_RULES[i][1]; impactExplicit = true; break; }
    }
    var primary = issues[0] || null;
    if (!impact) impact = EN_IMPACT_DEFAULT[primary || 'general'];
    var urgent = EN_URGENT_RE.test(norm);
    var greeting = null;
    if (/\b(?:merry|happy)\s+(?:christmas|xmas)\b|\bxmas\b/.test(norm)) greeting = 'holiday';
    else if (/\bhappy new year\b|\bnew year'?s? greetings?\b/.test(norm)) greeting = 'newyear';
    else if (/\bhappy holidays?\b|\bseason'?s greetings\b|\bholiday season\b/.test(norm)) greeting = 'holiday';
    return {
      raw: text, lang: 'en',
      who: whoInfo ? whoInfo.who : null,
      whoKind: whoInfo ? whoInfo.whoKind : null,
      target: whoInfo ? whoInfo.target : null,
      objBare: bare || '',
      obj: bare ? ('the ' + bare) : '',
      objWords: bare ? bare.split(' and ') : [],
      issues: issues, primary: primary,
      impact: impact, impactExplicit: impactExplicit,
      urgent: urgent, greeting: greeting
    };
  }

  function koWhoToEn(who, kind) {
    if (!who) return { who: null, whoKind: null, target: null };
    if (kind === 'person' && /^[A-Za-z]$/.test(who)) return { who: who.toUpperCase(), whoKind: 'person', target: who.toUpperCase() };
    if (kind === 'team') {
      if (/^[A-Za-z]\s?팀$/.test(who)) { var t = 'Team ' + who.charAt(0).toUpperCase(); return { who: t, whoKind: 'team', target: t }; }
      if (KO_WHO_TEAM[who]) {
        var mapped = KO_WHO_TEAM[who];
        return { who: mapped, whoKind: /client|buyer/.test(mapped) ? 'role' : 'team', target: mapped };
      }
      if (/팀$/.test(who)) return { who: 'the team', whoKind: 'team', target: 'the team' };
      return { who: null, whoKind: null, target: null };
    }
    if (kind === 'title' || kind === 'role') {
      for (var k in KO_WHO_ROLE) {
        if (who.indexOf(k) >= 0) return { who: KO_WHO_ROLE[k], whoKind: 'role', target: KO_WHO_ROLE[k] };
      }
      return { who: null, whoKind: null, target: null };
    }
    return { who: null, whoKind: null, target: null };
  }

  function koObjToEnBare(objWords) {
    if (!objWords || !objWords.length) return null;
    var out = [];
    objWords.forEach(function (term) {
      term.split(/\s+/).forEach(function (tok) {
        var key = tok.toLowerCase();
        var v = KO_OBJ_EN[key] || KO_OBJ_EN[tok];
        if (v && out.indexOf(v) < 0) out.push(v);
      });
    });
    if (!out.length) return null;
    return out.slice(0, 2).join(' and ');
  }

  function toEnAnalysis(aKo) {
    var w = koWhoToEn(aKo.who, aKo.whoKind);
    var bare = koObjToEnBare(aKo.objWords);
    var issues = aKo.issues.slice();
    var primary = issues[0] || null;
    var impact = aKo.impactExplicit ? (KO_IMPACT_EN[aKo.impact] || 'a notable impact') : EN_IMPACT_DEFAULT[primary || 'general'];
    return {
      raw: aKo.raw, lang: 'en',
      who: w.who, whoKind: w.whoKind, target: w.target,
      objBare: bare || '',
      obj: bare ? ('the ' + bare) : '',
      objWords: bare ? bare.split(' and ') : [],
      issues: issues, primary: primary,
      impact: impact, impactExplicit: aKo.impactExplicit,
      urgent: aKo.urgent, greeting: null
    };
  }

  /* ───────────── English templates · idiomatic corporate English ───────────── */

  var EN_TPL = {
    delay: {
      exec: [
        "{Own} came in late, which put a small dent in the timeline. I'm checking the impact and will share next steps.",
        "The delayed {oN}{fromWho} created a timeline slip. We're assessing the impact and will share a revised plan shortly.",
        "We've hit a short delay on {o}, and it's put some pressure on the timeline. We're working through the knock-on effects now and will come back shortly with options to keep things on track — more to follow."
      ],
      peer: [
        "{hi}{O} came in late, which shifted our schedule a bit. Could you share what's ready so far so we can keep things moving?",
        "{hi}The delay shifted our schedule a bit. Could you share what's ready so far so we can keep things moving?",
        "{hi}Things are busy on your side, I know, and the delay has made our timeline a little tight. If anything is blocking it, just let me know — and whenever you can send it over, I'll pick it up from there. Thanks so much."
      ],
      client: [
        "We hit a brief delay on our end. We'll send over an updated timeline shortly.",
        "We ran into a brief delay on our end and appreciate your patience. We'll send over an updated timeline as soon as it's locked.",
        "We ran into a brief delay on our end and appreciate your patience. We're double-checking the knock-on effects now and will send over a revised timeline as soon as it's locked. Thank you for bearing with us."
      ],
      feedback: [
        "{hi}{O} came in late, which put some pressure on the timeline. Moving forward, let's align on timing up front.",
        "{hi}This one came in a little late, which put some pressure on the timeline. Moving forward, let's add a quick mid-point check-in so we can catch blockers early.",
        "{hi}This one came in a little later than planned, which put some pressure on the timeline. If something was getting in the way, I'd love to hear it — and moving forward, let's add a quick mid-point check-in so we can catch blockers early."
      ]
    },
    notsent: {
      exec: [
        "{Own} still hasn't come in. I'll check where it stands and confirm the delivery date.",
        "{Own} still hasn't come through, so I'm checking where things stand. I'll confirm the delivery date and share a plan to keep the timeline on track.",
        "We're still waiting on {o} to come through. I'm checking in with the team on where it stands and will follow up with a clear handover plan so the timeline stays intact."
      ],
      peer: [
        "{hi}{O} hasn't come through yet. Could you send it over when you get a chance?",
        "{hi}{O} hasn't landed yet — could you check on your side whether anything slipped through the cracks? I'll pick it up the moment it arrives.",
        "{hi}Sorry to nudge while things are busy, but {o} hasn't come through yet. Whenever you get a moment, could you take a quick look? I really appreciate it."
      ],
      client: [
        "We're still waiting on {o}. We'll confirm the status and get back to you shortly.",
        "{O} we were expecting hasn't come through yet. We're checking on our side as well and will follow up as soon as it's confirmed. Thank you for your patience.",
        "{O} we were expecting hasn't landed just yet, so I wanted to reach out. We're double-checking things on our end too and will share an update as soon as it's confirmed. Thank you for your patience."
      ],
      feedback: [
        "{hi}{O} hasn't come through yet. Going forward, sharing the expected timing up front would help.",
        "{hi}This one hasn't come through yet. Moving forward, agreeing on a mid-point delivery time together would help.",
        "{hi}This round's {o} hasn't come through yet. If something made it hard to send, feel free to share it — and going forward, let's agree on a delivery timing that works for both of us."
      ]
    },
    error: {
      exec: [
        "An error came up in {o}. I'll review the corrected version once it's in.",
        "We found an error in {o}. We're checking the accuracy now and will review the corrected version as soon as it's in.",
        "In reviewing {o}, we found a few spots that don't match the reference data. We're working with the owner to confirm the cause and will re-verify the corrected version — more to follow shortly."
      ],
      peer: [
        "{hi}{O} has a mistake in it. Could you check that part and share an update?",
        "{hi}I spotted a few errors in {o}. I'll send over the list — once you've had a look, could you reshare the corrected version? Thanks.",
        "{hi}Thanks for putting {o} together. On review, a few spots looked different from the reference, so whenever you have a moment, could you take another look? I'll send over what I found separately so it's easy to work through."
      ],
      client: [
        "We found an error in {o}. We'll send over the corrected version shortly.",
        "We found a few spots in {o} that differ from the reference. Apologies for the back-and-forth — we'll send over a corrected version shortly.",
        "Thank you for reviewing {o} so carefully. During our check, a few spots looked different from the reference data, so we're reviewing them on our side as well and will share a corrected version promptly. Thank you for your patience."
      ],
      feedback: [
        "{hi}An error came up in {o}. Going forward, a quick cross-check against the reference before sending would help.",
        "{hi}This round, {o} had a few errors. Adding a quick cross-check against the reference before it goes out would help catch these early.",
        "{hi}While reviewing {o} this time, a few spots looked different from the reference. If something was easy to miss, let's look at it together — and going forward, a quick cross-check before sending would catch these early."
      ]
    },
    missing: {
      exec: [
        "Part of {o} was missing. I'll confirm what's missing and get it completed.",
        "Some items were missing from {o}. I'll confirm the scope and review the completed version once it's in.",
        "In reviewing {o}, we found a few gaps. I'll list what's missing, work with the owner to close them, and re-verify the final version."
      ],
      peer: [
        "{hi}{O} is missing a few items. Could you send those over?",
        "{hi}I noticed a few items are missing from {o}. I'll list them out — could you send those over and I'll fold them in right away?",
        "{hi}Thanks for sending {o} over. On review, a few items seem to be missing — whenever you get a chance, could you send just those additions? Much appreciated."
      ],
      client: [
        "A few items were missing from {o}. We'll complete them and follow up.",
        "A few items in {o} appear to be missing. We're filling the gaps and will share an updated version shortly.",
        "Thank you for putting {o} together so carefully. In our review, a few items seem to have been left out, so we're checking on our side as well and will share a completed version shortly."
      ],
      feedback: [
        "{hi}A few items were missing from {o}. Running through a checklist before sending would help.",
        "{hi}This time {o} was missing a few items. Doing a checklist pass before sending would help catch these.",
        "{hi}This time a few items were missing from {o}. If something made it hard to catch, let's talk it through — and next time, let's do a checklist pass together before it goes out."
      ]
    },
    cost: {
      exec: [
        "{Own} is coming in higher than expected. I'll compare it against alternative quotes.",
        "{Own} is coming in above the expected range, so we should revisit the value against the budget. I'll pull together alternative quotes for comparison.",
        "{Own} is priced a bit above where we expected, so we're taking another look at whether there's a better fit within the budget. I'll put together a short comparison and share it shortly."
      ],
      peer: [
        "{hi}{O} is pricier than I expected. Could we look at alternatives together?",
        "{hi}{O} came in higher than expected, so it may need another look within the budget. Could you help compare a few alternatives?",
        "{hi}Thanks for putting {o} together. The cost feels higher than expected, so it would be great to look together at where we might be able to adjust within the budget."
      ],
      client: [
        "{O} is above our budget range. We'd like to revisit the options.",
        "{O} is slightly above our internal budget, so we'd like to revisit the terms. Could you let us know what alternatives might be available?",
        "Thank you for the detailed information on {o}. Compared with our budget range, the cost is a little heavy on our side, so we'd welcome a quick conversation about what flexibility might be possible."
      ],
      feedback: [
        "{hi}{O} looks higher than expected. Going through the pricing basis together would help.",
        "{hi}{O} feels higher than the expected range. Next time, checking the pricing basis together before we decide would help.",
        "{hi}I wanted to raise the cost side of {o}, which feels worth a bit more discussion. Let's go through the pricing basis together and see if there's a better option within the budget."
      ]
    },
    reject: {
      exec: [
        "I'd suggest holding off on {o} for now. The return looks low relative to its priority.",
        "I'd recommend holding {o} for now — it looks lower in priority relative to the expected impact. I'll put together alternatives to share.",
        "Having looked at {o}, I think other priorities would move the needle more at this stage. I'll pull together alternatives so we can revisit it in a future cycle."
      ],
      peer: [
        "{hi}Maybe we pause {o} for now? It might be worth realigning priorities first.",
        "{hi}How about holding {o} for this cycle and focusing on other priorities first? Share your thoughts and we can sort it out together.",
        "{hi}Thanks for suggesting {o}. Given the schedule and priorities this time, it might be better to pick it up together next round. If you have other thoughts, I'd love to hear them."
      ],
      client: [
        "We won't be able to move forward with {o} this time. Thank you for understanding.",
        "Given our internal schedule and priorities, we won't be able to proceed with {o} this time. We appreciate your understanding.",
        "Thank you sincerely for the proposal. Given our internal priorities and schedule, we're unable to move forward with {o} this time, and we appreciate your understanding. I hope we can find a way to work together in the future."
      ],
      feedback: [
        "{hi}{O} looks like it needs another look against our criteria. Let's check the priority criteria together.",
        "{hi}{O} doesn't seem to fit the current priority criteria, so it needs another look. Let's talk through what criteria we should weigh together.",
        "{hi}Thank you for thinking through {o}. Let's look at the current criteria and priorities together and see how to take it forward in a better direction next time."
      ]
    },
    quality: {
      exec: [
        "{Own} is falling short of expectations. I'll set clear criteria and review it again.",
        "{Own} doesn't quite meet our internal standard in a few areas. I'll align on the criteria and share what needs to change.",
        "Having reviewed {o}, a few areas are below the quality bar we were expecting. I'll align on the criteria with the team and put together a plan to close the gaps."
      ],
      peer: [
        "{hi}{O} isn't quite at the level we expected. Could we look at what to refine together?",
        "{hi}Looking at {o}, a few parts are below what we expected. Could you take another pass against the criteria?",
        "{hi}Thanks for your work on {o}. A few parts could use a bit more polish, so I'll share the criteria and it would be great to look at them together."
      ],
      client: [
        "A few parts of {o} don't meet the standard and need revision. We'll share the direction shortly.",
        "A few parts of {o} you sent don't quite meet the standard, so we'd like to request a revision. We'll share the criteria shortly.",
        "We reviewed {o} you sent in detail. A few parts differ somewhat from the standard, so we'll align the criteria on our side and follow up. We'll get there together with a little more fine-tuning."
      ],
      feedback: [
        "{hi}{O} this time fell short of the standard we expected. Let's go over what criteria need to be met.",
        "{hi}This time {o} fell short of the quality bar we expected. Agreeing on the criteria up front next time would help.",
        "{hi}Thank you for your work on {o} this time. Let's look together at the parts that fell short of what we expected and set things up so the next round lands closer to the mark."
      ]
    },
    change: {
      exec: [
        "{Own} needs a revision. I'll send over the requested changes.",
        "{Own} needs a few changes. I'll put the requests together, send them over, and review the revised version.",
        "We spotted a few areas in {o} that need adjustment. I'll align with the owner on the direction and review the revised version once it's in."
      ],
      peer: [
        "{hi}Could you revise {o}? Just let me know once it's updated.",
        "{hi}{O} needs a few changes. I'll put the requests together — once they're in, could you reshare?",
        "{hi}Thanks for sending {o} over. A few parts could use a tweak, so I'll put the requests together for you. Whenever you can, a revision would be much appreciated."
      ],
      client: [
        "We'd like to request a few changes to {o}. We'll share the details shortly.",
        "We'd like to request a few revisions to {o} you sent. We'll put the details together and follow up.",
        "Thank you for sending {o} — we've reviewed it. We'd like to ask if a few parts could be adjusted, and we'll put the specifics together and follow up."
      ],
      feedback: [
        "{hi}{O} needs one more pass. Let's check the revision criteria together.",
        "{hi}{O} needs one more round of revision. I'll send over the requests — working them in would be great.",
        "{hi}It feels like {o} just needs a little more polish. I'll put the direction together and share it with you."
      ]
    },
    deadline: {
      exec: [
        "To keep things on track, could we close out {o} by EOD if feasible? I'll flag any risks as they come up.",
        "We're working toward closing out {o} by EOD if feasible. I'll flag any blockers early so we can adjust the plan if needed.",
        "As we head into the break, it would help to wrap up {o} where possible. If EOD isn't realistic, let's agree on a date that works so nothing gets rushed."
      ],
      peer: [
        "{hi}Could you wrap up {o} by EOD if feasible? Thanks in advance.",
        "{hi}Could you wrap up {o} by EOD if feasible? If the timing is tight, just let me know what's realistic.",
        "{hi}When you get a chance, could you wrap up {o}? If EOD is tight, a realistic date works just as well — I'd rather we get it right than rush. Thanks so much."
      ],
      client: [
        "We're working to close out {o} by EOD if feasible and will keep you posted.",
        "We're aiming to close out {o} by EOD if feasible and will share an update as soon as it's confirmed.",
        "We're hoping to wrap up {o} in the coming days and will keep you posted along the way. If anything is easier on your side, just let us know."
      ],
      feedback: [
        "{hi}Let's wrap up {o} by EOD if feasible, and flag early if something is in the way.",
        "{hi}Could we wrap up {o} by EOD if feasible? If the timing is tight, tell me early so we can plan around it.",
        "{hi}If {o} can be wrapped up in the next day or so, that would give us room to breathe. If time is tight, let's agree on a date that feels realistic."
      ]
    },
    request: {
      exec: [
        "Could we get a check on {o}? I'll share the result as soon as I have it.",
        "We need a confirmation on {o}. I've pinged the owner and will share the result as soon as it comes in.",
        "A quick confirmation on {o} would help move things forward. I'll check in with the owner and put the results together for you."
      ],
      peer: [
        "{hi}Could you check {o}? Just reply once it's confirmed.",
        "{hi}Could you take a look at {o} and let me know? I'll move to the next step as soon as it's confirmed.",
        "{hi}When you have a moment, could you take another look at {o}? I'll move straight to the next step once it's confirmed. Thank you."
      ],
      client: [
        "Could you confirm {o}? We'll update you as soon as it's confirmed.",
        "Apologies for the extra step, but could you confirm {o} once more? We'll update you right away once it's confirmed.",
        "Sorry to trouble you, but would you be able to confirm {o} once more? We'll share the next step as soon as it's confirmed."
      ],
      feedback: [
        "{hi}Could you check {o} and share what you find?",
        "{hi}Could you check {o} and share what you find? We can review it together.",
        "{hi}It would be great if you could take another look at {o}. If anything is difficult, let's sort it out together."
      ]
    },
    praise: {
      exec: [
        "{Own} came out better than expected. I'll share the highlights with the team.",
        "{Own} came out better than expected. I'll pull together the key points and share them.",
        "{Own} was wrapped up really well, beyond what we expected. I'll put together the highlights so the rest of the team can learn from it."
      ],
      peer: [
        "{hi}Thanks for putting {o} together so well — it made the schedule much easier.",
        "{hi}Thanks for such a clean job on {o}. We can move to the next step much more smoothly because of it.",
        "{hi}Thank you so much for pulling {o} together so well while things were busy. It really helped a lot."
      ],
      client: [
        "We received {o} — thank you for putting it together so neatly.",
        "We've reviewed {o} — thank you for the careful write-up. We look forward to the next step.",
        "Thank you for taking such care with {o}. We truly appreciate it, and we look forward to continuing the next steps together."
      ],
      feedback: [
        "{hi}Thanks for pulling {o} together so cleanly. Keep up the same flow.",
        "{hi}{O} was put together really well this time. Keep working to the same standard.",
        "{hi}Thank you for the great work on {o}. This kind of work has a real impact on the team — please keep it up."
      ]
    },
    general: {
      exec: [
        "I'll take a look at {o} and share next steps.",
        "I'd like to align on {o}. I'll review the details and share a plan for next steps.",
        "This one deserves a closer look. I'll go through {o} with the owner and put together next steps for you."
      ],
      peer: [
        "{hi}Could you take a look at {o} and share your thoughts?",
        "{hi}It would be good to look at {o} together. I'll set up the next step as soon as I hear back.",
        "{hi}When you have a moment, I'd really appreciate taking a look at {o} together. I'll build on what we find and move the next step forward."
      ],
      client: [
        "Could you share your thoughts on {o}? We'll follow up as soon as we hear back.",
        "We're looking into {o} on our side and will share the details as soon as possible. Thank you for waiting.",
        "We're looking carefully into {o} you asked about. We'll share accurate details as soon as they're confirmed. Thank you for your patience."
      ],
      feedback: [
        "{hi}It would be good to go over {o} together.",
        "{hi}Let's go over {o} together and confirm the next step.",
        "{hi}Feel free to share what you think about {o} — let's look at it together and sort out the next step."
      ]
    }
  };

  var CONNECT_EN = { exec: 'In addition,', peer: 'Also,', client: 'In addition,', feedback: 'Also,' };
  var URGENT_EN = {
    exec: " I'm treating this as a priority given the timeline.",
    peer: ' Since the timeline is tight, a quick reply when you can would be much appreciated.',
    client: " Given the tight timeline, we'll share an update as soon as we can.",
    feedback: ' Given how tight the timeline was, sharing progress a bit earlier next time would help.'
  };
  var SECOND_CLAUSE_EN = {
    delay: 'the delivery timing ran later than planned',
    notsent: 'the material is still pending delivery',
    error: 'a few errors came up',
    missing: 'a few items were missing',
    cost: 'the cost side needs a closer look',
    quality: 'the quality bar needs a closer look',
    reject: 'how to proceed needs a closer look',
    change: 'a revision is needed',
    request: 'a quick confirmation would help',
    praise: ''
  };
  var SECOND_OK_EN = {
    delay: ['error', 'missing', 'cost', 'quality'],
    notsent: ['error', 'missing', 'cost'],
    error: ['missing', 'cost', 'quality'],
    missing: ['error', 'cost'],
    cost: ['delay', 'quality'],
    quality: ['error', 'delay', 'missing'],
    reject: ['cost'],
    change: ['error', 'delay'],
    deadline: ['delay', 'error', 'missing', 'quality', 'change', 'cost'],
    request: ['delay', 'error', 'missing'],
    praise: [],
    general: []
  };
  var EN_OBJ_DEFAULT = {
    delay: 'handoff', notsent: 'file', error: 'data', missing: 'file', cost: 'proposal', reject: 'idea',
    quality: 'deliverable', change: 'draft', deadline: 'remaining items', request: 'details', praise: 'work', general: 'details'
  };
  var GREET_EN = {
    holiday: {
      exec: "With the holidays coming up, here's a quick update. ",
      client: 'Warm holiday wishes to you and your team. ',
      feedback: "Hope you're having a good holiday season. ",
      peer: 'Happy Holidays'
    },
    newyear: {
      exec: "With the new year getting started, here's a quick update. ",
      client: 'Warm wishes for the new year to you and your team. ',
      feedback: 'Hope the new year is off to a good start. ',
      peer: 'Happy New Year'
    }
  };

  function resolveObjEnBare(cat, a) {
    if (a.objBare) return a.objBare;
    return EN_OBJ_DEFAULT[cat] || 'details';
  }

  function makeCtxEn(a, cat, tone) {
    var bare = resolveObjEnBare(cat, a);
    var o = bare.split(' and ').map(function (w) { return /^(this|these|those)$/.test(w) ? w : ('the ' + w); }).join(' and ');
    var named = !!(a.who && (a.whoKind === 'person' || a.whoKind === 'team' || a.whoKind === 'role'));
    var whoOf = named ? (a.who + "'s ") : '';
    var own = named ? (whoOf + bare) : o;
    own = own.charAt(0).toUpperCase() + own.slice(1);
    var fromWho = named ? (' from ' + a.who) : '';
    var hiName = '';
    if (named) {
      if (a.whoKind === 'person') hiName = a.who;
      else if (a.whoKind === 'team') {
        hiName = a.who === 'your team' ? 'team' : a.who.replace(/^the\s+/i, '');
        hiName = hiName.charAt(0).toUpperCase() + hiName.slice(1);
      }
    }
    var ctx = {
      who: a.who || '', whoOf: whoOf, own: own, Own: own, o: o, O: o.charAt(0).toUpperCase() + o.slice(1),
      oN: bare, imp: a.impact || '', fromWho: fromWho,
      hi: hiName ? ('Hi ' + hiName + ', ') : '', hiName: hiName, greet: ''
    };
    if (a.greeting && GREET_EN[a.greeting]) {
      var G = GREET_EN[a.greeting];
      if (tone === 'peer') {
        if (hiName) { ctx.greet = 'Hi ' + hiName + ' — ' + G.peer + '! '; ctx.hi = ''; }
        else ctx.greet = G.peer + ', everyone! ';
      } else if (tone === 'exec') ctx.greet = G.exec;
      else if (tone === 'client') ctx.greet = G.client;
      else if (tone === 'feedback') ctx.greet = G.feedback;
    }
    return ctx;
  }

  function fillEn(tpl, ctx) {
    var s = (ctx.greet || '') + tpl;
    var hiIdx = s.indexOf('{hi}');
    if (hiIdx >= 0) s = s.replace('{hi}', ctx.hi || '');
    s = s.replace(/\{(\w+)\}/g, function (m, k) { return ctx[k] != null ? ctx[k] : m; });
    if (ctx.hi && hiIdx >= 0) {
      var i = hiIdx + ctx.hi.length;
      var ch = s.charAt(i), nx = s.charAt(i + 1);
      if (/[A-Z]/.test(ch) && !(ch === 'I' && !/[a-z]/.test(nx))) {
        s = s.slice(0, i) + ch.toLowerCase() + s.slice(i + 1);
      }
    }
    return s;
  }

  function buildTextEn(a, tone, strength) {
    var level = Math.max(0, Math.min(2, strength | 0));
    var cat = a.primary || 'general';
    if (!EN_TPL[cat]) cat = 'general';
    var ctx = makeCtxEn(a, cat, tone);
    var text = fillEn(EN_TPL[cat][tone][level], ctx);
    var secs = SECOND_OK_EN[cat] || [];
    for (var i = 0; i < a.issues.length; i++) {
      var s = a.issues[i];
      if (s !== cat && secs.indexOf(s) >= 0) {
        text += ' ' + CONNECT_EN[tone] + ' ' + SECOND_CLAUSE_EN[s] + '.';
        break;
      }
    }
    if (a.urgent && cat !== 'praise' && cat !== 'deadline') text += URGENT_EN[tone];
    return text;
  }

  function buildEnResult(a, hl, strength) {
    var nu = collectNuances(a.raw).filter(function (n) {
      return hl.some(function (h) { return h.start === n.start && h.end === n.end && h.type === 'nuance'; });
    });
    var counts = { blame: 0, judgment: 0, command: 0, nuance: 0 };
    hl.forEach(function (h) { counts[h.type]++; });
    var tones = EN_TONES.map(function (t) {
      return { id: t.id, no: t.no, name: t.name, tag: t.tag, desc: t.desc, text: buildTextEn(a, t.id, strength) };
    });
    return { empty: false, lang: 'en', analysis: a, highlights: hl, counts: counts, nuances: nu, tones: tones };
  }

  function reframeEn(raw, strength) {
    var text = (raw || '').trim();
    if (!text) {
      return { empty: true, lang: 'en', analysis: null, highlights: [], counts: { blame: 0, judgment: 0, command: 0, nuance: 0 }, nuances: [], tones: [] };
    }
    var a = analyzeEn(text);
    var hl = findHighlightsEn(text);
    return buildEnResult(a, hl, strength);
  }

  function reframeKoToEn(raw, strength) {
    var text = (raw || '').trim();
    if (!text) {
      return { empty: true, lang: 'en', analysis: null, highlights: [], counts: { blame: 0, judgment: 0, command: 0, nuance: 0 }, nuances: [], tones: [] };
    }
    var aKo = analyze(text);
    var a = toEnAnalysis(aKo);
    var hl = findHighlights(text);
    return buildEnResult(a, hl, strength);
  }

  /* ───────────── English → Korean (reverse lookup) ───────────── */

  var EN_OBJ_KO = (function () {
    var o = {};
    for (var k in KO_OBJ_EN) { if (!(KO_OBJ_EN[k] in o)) o[KO_OBJ_EN[k]] = k; }
    return o;
  })();
  var EN_WHO_KO = (function () {
    var o = { 'your team': '담당팀' };
    for (var k in KO_WHO_TEAM) { if (!(KO_WHO_TEAM[k] in o)) o[KO_WHO_TEAM[k]] = k; }
    for (var r in KO_WHO_ROLE) { if (!(KO_WHO_ROLE[r] in o)) o[KO_WHO_ROLE[r]] = r; }
    return o;
  })();
  var EN_IMPACT_KO = {
    'a timeline slip': '일정 차질', 'a delay': '일정 지연', 'a customer-facing issue': '고객 대응 이슈',
    'rework': '재작업', 'a financial loss': '비용 손실', 'an operational issue': '운영 이슈',
    'budget pressure': '예산 부담', 'extra planning': '일정 부담', 'a quality gap': '품질 저하',
    'follow-up work': '추가 작업', 'a significant setback': '큰 차질', 'a major disruption': '운영 이슈',
    'a missed deadline': '일정 차질', 'a lost opportunity': '기회 손실', 'a tight turnaround': '일정 촉박', 'a win': '성과'
  };

  function reframeEnToKo(raw, strength) {
    var text = (raw || '').trim();
    if (!text) {
      return { empty: true, lang: 'ko', analysis: null, highlights: [], counts: { blame: 0, judgment: 0, command: 0, nuance: 0 }, nuances: [], tones: [] };
    }
    var e = analyzeEn(text);
    var who = null;
    if (e.who) who = (e.whoKind === 'team' || e.whoKind === 'role') ? (EN_WHO_KO[e.who] || e.who) : e.who;
    var objWords = [];
    if (e.objBare) {
      e.objBare.split(' and ').forEach(function (w) { var k = EN_OBJ_KO[w]; if (k && objWords.indexOf(k) < 0) objWords.push(k); });
    }
    var issues = [];
    e.issues.forEach(function (i) { var k = i === 'deadline' ? 'request' : i; if (issues.indexOf(k) < 0) issues.push(k); });
    var a = {
      raw: text, who: who, whoKind: e.whoKind, obj: objWords.join(' '), objWords: objWords, pronounObj: false,
      issues: issues, primary: issues[0] || null,
      impact: EN_IMPACT_KO[e.impact] || '추가 작업', impactExplicit: !!e.impactExplicit, urgent: e.urgent
    };
    var hl = findHighlightsEn(text);
    var counts = { blame: 0, judgment: 0, command: 0, nuance: 0 };
    hl.forEach(function (h) { counts[h.type]++; });
    var nu = collectNuances(text).filter(function (n) {
      return hl.some(function (h) { return h.start === n.start && h.end === n.end && h.type === 'nuance'; });
    });
    var tones = TONES.map(function (t) {
      return { id: t.id, no: t.no, name: t.name, tag: t.tag, desc: t.desc, text: buildText(a, t.id, strength) };
    });
    return { empty: false, lang: 'ko', analysis: a, highlights: hl, counts: counts, nuances: nu, tones: tones };
  }

  global.SOFTEN = {
    TONES: TONES,
    STRENGTHS: STRENGTHS,
    SAMPLES: SAMPLES,
    CAT_LABEL: CAT_LABEL,
    HL_TYPES: HL_TYPES,
    KO_TEXT: KO_TEXT,
    EN: {
      TONES: EN_TONES,
      STRENGTHS: EN_STRENGTHS,
      SAMPLES: EN_SAMPLES,
      CAT_LABEL: EN_CAT_LABEL,
      HL_TYPES: EN_HL_TYPES,
      TEXT: EN_TEXT
    },
    analyze: analyze,
    analyzeEn: analyzeEn,
    findHighlights: findHighlights,
    findHighlightsEn: findHighlightsEn,
    collectNuances: collectNuances,
    reframe: reframe,
    reframeEn: reframeEn,
    reframeKoToEn: reframeKoToEn,
    reframeEnToKo: reframeEnToKo
  };
})(typeof window !== 'undefined' ? window : globalThis);
