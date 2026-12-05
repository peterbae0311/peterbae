/* 제목·가사: Suno Style Builder의 스타일에 맞춰 영어 제목·가사(줄별 한글 뜻 포함)를 만든다.
 * 곡 길이·BPM으로 섹션과 마디 수를 정하고(planSong), 겹치지 않는 섹션만 hub /api/music/lyrics(Morfac)에 요청한다.
 * 후렴·프리코러스처럼 반복되는 섹션은 한 번만 쓰고 배치할 때 되풀이한다 — 그래서 후렴을 고치면 모든 후렴이 같이 바뀐다.
 * 생성한 버전은 이 브라우저에 저장하고 ◀ ▶로 비교한다. 확정하면 Suno 작곡(보관함) 추가 창을 채워 연다.
 * [직접 입력] 모드: 이미 써 둔 제목·영어 가사·한글 가사를 그대로 붙여 넣는다. 아래 세 버튼(복사·저장)은 두 모드가 함께 쓴다. */

const LY_KEY = 'music.lyrics.v1';
const LY_MAX_VERSIONS = 10;
const ly = {
  style: $('#ly-style'), stylePull: $('#ly-style-pull'), styleSrc: $('#ly-style-src'),
  len: $('#ly-len'), bpm: $('#ly-bpm'), plan: $('#ly-plan'), theme: $('#ly-theme'),
  styleKo: $('#ly-style-ko'), themeKo: $('#ly-theme-ko'),
  gen: $('#ly-gen'), status: $('#ly-status'), verBox: $('#ly-ver-box'), ver: $('#ly-ver'),
  result: $('#ly-result'), titleChips: $('#ly-title-chips'), title: $('#ly-title'),
  structure: $('#ly-structure'), aiEn: $('#ly-ai-en'), aiKo: $('#ly-ai-ko'), length: $('#ly-length'),
  panel: $('#panel-lyrics'), mode: $('#ly-mode'), manual: $('#ly-manual'), foot: $('#ly-foot'),
  mTitle: $('#ly-m-title'), mEn: $('#ly-m-en'), mKo: $('#ly-m-ko'), sing: $('#ly-sing'),
};

// 저장 상태: 입력값 + 버전 목록 + 보고 있는 버전 + 모드(ai | manual)와 직접 입력한 내용
// sing: Suno가 부를 언어(en | ko, 기본 ko). 이 언어로 먼저 쓰고 다른 언어는 뜻풀이
let lyState = { style: '', len: 175, bpm: 0, theme: '', sing: 'ko', versions: [], cur: -1, mode: 'ai', manual: { title: '', en: '', ko: '' } };
try { Object.assign(lyState, JSON.parse(localStorage.getItem(LY_KEY) || '{}')); } catch {}
lyState.manual = { title: '', en: '', ko: '', ...lyState.manual };
// 탭을 열 때는 늘 [AI 생성]부터(직접 입력 내용은 그대로 남아 있어 [직접 입력]을 누르면 보인다)
lyState.mode = 'ai';
// 주제·메모가 EN·KO 두 칸으로 나뉘기 전 저장값: 한글 줄은 KO 칸으로 옮긴다
if (lyState.themeKo == null) {
  const lines = (lyState.theme ?? '').split('\n');
  lyState.themeKo = lines.filter((l) => /[\uAC00-\uD7A3]/.test(l)).join('\n');
  lyState.theme = lines.filter((l) => !/[\uAC00-\uD7A3]/.test(l)).join('\n');
}
lyState.styleKo ??= '';
// 참고 가사(기본 켬) · 표현 스타일(최대 2개, 기본 담백한 대화체) · 화자 · 핵심 메시지
lyState.refOn ??= true;
if (!Array.isArray(lyState.expr)) lyState.expr = ['plain'];
lyState.speaker ??= 'auto';
// 노래 이야기(선택): 화자와 순간 · 구체적 사건 · 숨긴 감정 · 후렴에서 하고 싶은 말 · 마지막 여운
lyState.story = { moment: '', event: '', hidden: '', say: '', end: '', ...lyState.story };
const STORY = [['moment', '화자와 순간', 'speaker and moment'], ['event', '구체적 사건', 'one concrete event'], ['hidden', '숨긴 감정', 'hidden feeling'],
  ['say', '후렴에서 하고 싶은 말', 'what the chorus really wants to say'], ['end', '마지막 여운', 'feeling to leave at the end']];
// 주제: 원곡 분석의 리듬·분위기 설명은 작사에 잡음이라 빼고, 한글이 있으면 한글만(영어 중복 방지). '주제:' 이름표도 뗀다
const themeForLyrics = () => {
  const pick = (t) => t.split('\n').map((l) => l.trim()).filter((l) => l && !/^(리듬|분위기|Rhythm|Mood)\s*:/i.test(l))
    .map((l) => l.replace(/^(주제|Theme)\s*:\s*/i, '')).join(' / ');
  return pick(ly.themeKo.value) || pick(ly.theme.value);
};
// 품질 검증 항목(기본 8개, 더하고 뺄 수 있음)
const CHECKS_DEFAULT = ['진부하거나 상투적인 표현이 포함되어 있는가?', '제목과 핵심 메시지가 일치하는가?', '화자의 시점과 등장인물의 관계가 일관되는가?',
  '구간별 감정 전개가 자연스러운가?', '후렴이 간결하고 기억하기 쉬운가?', '문장의 길이와 음절 수가 가창에 적합한가?',
  '의미 없이 반복되는 표현이 있는가?', '사용자가 지정한 금지 표현이 포함되어 있는가?'];
if (!Array.isArray(lyState.checks)) lyState.checks = CHECKS_DEFAULT.slice();
lyState.message ??= '';
// 가사 언어 기본값은 한국어. 직접 고른 적이 없으면(예전 저장값의 기본 'en' 포함) 한국어로
if (!lyState.singSet) lyState.sing = 'ko';
const isManual = () => lyState.mode === 'manual';
const saveLy = () => { try { localStorage.setItem(LY_KEY, JSON.stringify(lyState)); } catch {} };
const curVer = () => lyState.versions[lyState.cur] ?? null;

/* ---------------- 금지 표현 ----------------
 * 트렌디하지 않은 단어·올드 팝 클리셰·가사에 들어가면 안 되는 악기 이름. 생성 요청에 함께 보내 AI가 피하게 하고,
 * 만든(또는 직접 입력한) 영어 가사에 들어가 있으면 결과 아래에 줄과 함께 표시한다. 목록은 화면에서 더하고 뺀다 */
const BANNED_KEY = 'music.lyrics.banned';
const BANNED_DEFAULT = [
  'dearest', 'forever and ever', 'my lonely heart', 'destiny', 'shine like a star', 'bright and true', 'turn the page',
  'haters', 'perfectly imperfect', 'dancing in the rain', 'heart of gold', 'touch the sky', 'set my soul on fire',
  'till the end of time', 'dance the night away', 'evermore', 'thee', 'thou', 'yonder', 'sorrow', 'heavenly',
  'bass drop', 'synth', 'playlist', 'remix',
];
// 한국어 가사용: 옛 발라드식 상투어
const BANNED_KO = ['그대여', '영원히 함께', '운명처럼', '눈물이 흘러', '내 맘속에', '별처럼 빛나', '가슴이 아파', '하늘을 날아', '심장이 뛰어', '꿈같은 사랑'];
BANNED_DEFAULT.push(...BANNED_KO);
let banned = BANNED_DEFAULT.slice();
try { const v = JSON.parse(localStorage.getItem(BANNED_KEY) || 'null'); if (Array.isArray(v)) banned = v.filter((x) => typeof x === 'string' && x.trim()); } catch {}
const saveBanned = () => { try { localStorage.setItem(BANNED_KEY, JSON.stringify(banned)); } catch {} };
// 한글 기본값이 생기기 전에 저장한 목록에는 한 번만 더해 준다
try {
  if (!localStorage.getItem('music.lyrics.bannedKo')) {
    BANNED_KO.forEach((b) => { if (!banned.includes(b)) banned.push(b); });
    saveBanned();
    localStorage.setItem('music.lyrics.bannedKo', '1');
  }
} catch {}
const escRe = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// 단어 경계로 찾는다(예: 'thou'가 'thought'에 걸리지 않게). 대소문자·곧은/굽은 따옴표는 구분하지 않는다
const bannedRe = () => (banned.length
  ? new RegExp(`(?<![\\w'’])(${banned.map((b) => escRe(b.toLowerCase()).replace(/'/g, "['’]")).join('|')})(?![\\w'’])`, 'gi')
  : null);

/* ---------------- 곡 길이 → 섹션 구성 ----------------
 * 기본 88마디 팝 구성(2마디에 가사 한 줄)에서 목표 마디 수에 가까워질 때까지 줄이거나 늘린다.
 * key: 가사를 공유하는 섹션 이름(null이면 악기만) */
const BASE_PLAN = () => [
  { name: 'Intro', bars: 4, key: null }, { name: 'Verse 1', bars: 8, key: 'Verse 1' }, { name: 'Pre-Chorus', bars: 4, key: 'Pre-Chorus' },
  { name: 'Chorus', bars: 16, key: 'Chorus' }, { name: 'Verse 2', bars: 8, key: 'Verse 2' }, { name: 'Pre-Chorus', bars: 4, key: 'Pre-Chorus' },
  { name: 'Chorus', bars: 16, key: 'Chorus' }, { name: 'Bridge', bars: 8, key: 'Bridge' }, { name: 'Final Chorus', bars: 16, key: 'Chorus' },
  { name: 'Outro', bars: 4, key: 'Outro' },
];
const idxOf = (p, name, nth = 0) => p.map((s, i) => (s.name === name ? i : -1)).filter((i) => i >= 0)[nth] ?? -1;
// 줄이기·늘리기 단계(앞에서부터 적용). 적용할 수 없으면 건너뛴다
const SHRINK = [
  (p) => { const i = idxOf(p, 'Outro'); if (i >= 0) p.splice(i, 1); },
  (p) => { const i = idxOf(p, 'Chorus'); if (i >= 0 && p[i].bars > 8) p[i].bars = 8; },
  (p) => { const i = idxOf(p, 'Bridge'); if (i >= 0 && p[i].bars > 4) p[i].bars = 4; },
  (p) => { const i = idxOf(p, 'Pre-Chorus', 1); if (i >= 0) p.splice(i, 1); },
  (p) => { const i = idxOf(p, 'Final Chorus'); if (i >= 0 && p[i].bars > 8) p[i].bars = 8; },
  // 느린 곡(예: 70 BPM은 1마디 3.4초)은 위 단계로는 60마디에서 멈춰 목표보다 30초쯤 길어진다 → 더 줄이는 단계
  (p) => { const i = idxOf(p, 'Chorus', 1); if (i >= 0 && p[i].bars > 8) p[i].bars = 8; },
  (p) => { const i = idxOf(p, 'Verse 2'); if (i >= 0 && p[i].bars > 4) p[i].bars = 4; },
  (p) => { const i = idxOf(p, 'Intro'); if (i >= 0 && p[i].bars > 2) p[i].bars = 2; },
  (p) => { const i = idxOf(p, 'Bridge'); if (i >= 0) p.splice(i, 1); },
  (p) => { const i = idxOf(p, 'Verse 2'); if (i >= 0) p.splice(i, 1); },
];
const GROW = [
  (p) => { const i = idxOf(p, 'Verse 2'); if (i >= 0 && p[i].bars < 16) p[i].bars = 16; },
  (p) => { const i = idxOf(p, 'Chorus'); if (i >= 0 && !p.some((s) => s.name === 'Instrumental')) p.splice(i + 1, 0, { name: 'Instrumental', bars: 8, key: null }); },
  (p) => { const i = idxOf(p, 'Outro'); if (i >= 0 && p[i].bars < 8) p[i].bars = 8; },
  (p) => { const i = idxOf(p, 'Intro'); if (i >= 0 && p[i].bars < 8) p[i].bars = 8; },
  (p) => { const i = idxOf(p, 'Bridge'); if (i >= 0 && p[i].bars < 16) p[i].bars = 16; },
];
const totalBars = (p) => p.reduce((s, x) => s + x.bars, 0);

function planSong(sec, bpm) {
  const target = Math.round(sec / (240 / bpm));
  const plan = BASE_PLAN();
  for (const step of totalBars(plan) > target ? SHRINK : GROW) {
    const before = Math.abs(totalBars(plan) - target);
    if (before <= 2) break;
    const trial = plan.map((s) => ({ ...s }));
    step(trial);
    if (Math.abs(totalBars(trial) - target) < before) plan.splice(0, plan.length, ...trial);
  }
  return plan;
}
// 곡 분석 가사 구조: Suno Style Builder 8번에 [곡 분석 불러오기]로 들어간 구조(칩이 켜져 있을 때)를 그대로 가사 구성으로 쓴다.
// 반복되는 후렴(Chorus·Final Chorus)·프리코러스는 같은 가사, 인트로·간주는 가사 없음. 가사 구간은 2마디에 한 줄이라 짝수 마디로 맞춘다
function analyzedPlan() {
  const it = (typeof sb !== 'undefined' ? sb.custom?.['8'] ?? [] : []).find((x) => x.auto === 'structure' && !x.off && x.secs?.length);
  if (!it) return null;
  // 원곡 가사(곡 분석 › 가사 팝업)가 붙어 있으면: 그 줄 수·음절 수를 쓰고, 반복 구간이라도 원곡 가사가 다르면 따로 쓴다
  const seen = new Map(); // key → 원곡 가사 글
  const byText = new Map(); // 원곡 가사 글 → key (글이 같으면 이름이 달라도 같은 가사)
  const hasText = it.secs.some((s) => s.text != null);
  return it.secs.map((s) => {
    // 원곡 가사가 붙어 있으면 가사 없는 구간이 연주 구간, 없으면 이름으로(인트로·간주는 연주)
    const norm = /Chorus$/i.test(s.name) && !/Pre/i.test(s.name) ? 'Chorus' : /Pre-?Chorus/i.test(s.name) ? 'Pre-Chorus' : s.name;
    let key = hasText ? (s.text == null ? null : norm) : /^(Intro|Interlude|Instrumental|Post-Chorus)/i.test(s.name) ? null : norm;
    if (key && s.text != null && byText.has(s.text)) key = byText.get(s.text);
    else if (key && s.text != null) {
      byText.set(s.text, key);
      if (seen.has(key) && seen.get(key) !== s.text) {
        let k = s.name, n = 2;
        while (seen.has(k)) k = `${s.name} ${n++}`;
        key = k;
        byText.set(s.text, key);
      }
      if (!seen.has(key)) seen.set(key, s.text);
    }
    return { name: s.name, bars: key ? Math.max(2, s.bars) : Math.max(1, s.bars), key,
      ...(s.en ? { ko: s.ko, en: s.en } : {}), ...(s.lines ? { lines: Math.min(16, s.lines), syl: s.syl } : {}) };
  });
}
// 가사 구성: 곡 분석 구조가 있으면 그것, 없으면 곡 길이·BPM으로 정한 기본 구성
const basePlan = (bpm) => analyzedPlan() ?? planSong(lenSec(), bpm);
// 직접 고친 구조(구간 추가·삭제·순서): 바탕 구조(곡 분석 또는 곡 길이·BPM)가 그대로일 때만 쓴다. 바탕이 바뀌면 자동 구조로 돌아간다
const planSig = (p) => p.map((s) => `${s.name}:${s.bars}`).join('|');
const lyricsPlan = (bpm) => {
  const base = basePlan(bpm);
  const e = lyState.planEdit;
  return e && e.src === planSig(base) ? e.plan.map((s) => ({ ...s })) : base;
};
const planEdited = (bpm) => !!lyState.planEdit && lyState.planEdit.src === planSig(basePlan(bpm));
const curBpm = () => Math.max(60, Math.min(180, Math.round(+ly.bpm.value) || 120));
function editPlan(fn) {
  const bpm = curBpm();
  const plan = lyricsPlan(bpm);
  if (fn(plan) === false) return;
  lyState.planEdit = { src: planSig(basePlan(bpm)), plan };
  saveLy();
  renderPlan();
}
const SEC_TYPES = [['Intro', 4], ['Verse', 8], ['Pre-Chorus', 4], ['Chorus', 8], ['Post-Chorus', 4], ['Bridge', 8], ['Interlude', 4], ['Final Chorus', 8], ['Outro', 4]];
// 새 구간: 후렴·프리코러스는 앞의 같은 구간과 같은 가사(원곡 형태가 있으면 그 줄 수·음절도), 벌스는 다음 번호, 인트로·간주는 연주
function newSection(type, bars, plan) {
  if (type === 'Verse') { let n = 1; while (plan.some((s) => s.name === `Verse ${n}`)) n++; return { name: `Verse ${n}`, bars, key: `Verse ${n}` }; }
  const key = /^(Intro|Interlude)$/.test(type) ? null : /^(Chorus|Final Chorus)$/.test(type) ? 'Chorus' : type;
  const twin = key && plan.find((s) => s.key === key && s.lines);
  return { name: type, bars, key, ...(twin ? { lines: twin.lines, syl: twin.syl } : {}) };
}
// 가사 구조 칩: × 빼기 · 끌어서 순서 바꾸기 · [+ 구간] 끝에 추가 · [되돌리기]
function renderPlanEditor(el, plan, label, edited) {
  const parts = [Object.assign(document.createElement('b'), { textContent: edited ? `${label} · 수정함` : label })];
  plan.forEach((s, i) => {
    if (i) parts.push(Object.assign(document.createElement('span'), { className: 'arr', textContent: '→' }));
    const c = Object.assign(document.createElement('span'), { className: 'sec edit', draggable: true,
      title: `${s.name} · ${s.bars}마디${s.lines ? ` · ${s.lines}줄` : ''}${s.ko ? ` · ${s.ko}` : ''} — 끌어서 순서를 바꿀 수 있어요` });
    c.append(structShort(s.name), Object.assign(document.createElement('sub'), { textContent: s.bars }));
    if (/chorus|hook/i.test(s.name) && !/pre/i.test(s.name)) c.classList.add('chorus');
    if (!s.key) c.classList.add('inst');
    const del = Object.assign(document.createElement('button'), { type: 'button', className: 'sec-del', textContent: '×', title: `${s.name} 빼기` });
    del.onclick = () => editPlan((p) => {
      p.splice(i, 1);
      if (!p.some((x) => x.key)) { flash('가사가 들어가는 구간이 하나는 있어야 해요.', 'warn'); return false; }
    });
    c.append(del);
    c.ondragstart = (e) => { e.dataTransfer.setData('text/plain', String(i)); e.dataTransfer.effectAllowed = 'move'; };
    c.ondragover = (e) => { e.preventDefault(); c.classList.add('drag-over'); };
    c.ondragleave = () => c.classList.remove('drag-over');
    c.ondrop = (e) => {
      e.preventDefault();
      const from = +e.dataTransfer.getData('text/plain');
      if (Number.isNaN(from) || from === i) return;
      editPlan((p) => { const [m] = p.splice(from, 1); p.splice(i, 0, m); });
    };
    parts.push(c);
  });
  const add = Object.assign(document.createElement('select'), { className: 'ly-sec-add', title: '구간을 끝에 더합니다(끌어서 위치를 옮길 수 있어요)' });
  add.setAttribute('aria-label', '구간 추가');
  add.append(new Option('+ 구간', ''), ...SEC_TYPES.map(([t, b]) => new Option(`${t} (${b}마디)`, t)));
  add.onchange = () => {
    const t = SEC_TYPES.find(([x]) => x === add.value);
    if (t) editPlan((p) => { p.push(newSection(t[0], t[1], p)); });
  };
  parts.push(add);
  if (edited) {
    const rs = Object.assign(document.createElement('button'), { type: 'button', className: 'ghost ly-sec-reset', textContent: '되돌리기', title: '직접 고친 구조를 버리고 자동 구조로 돌아갑니다' });
    rs.onclick = () => { lyState.planEdit = null; saveLy(); renderPlan(); };
    parts.push(rs);
  }
  el.replaceChildren(...parts);
}

// 가사 한 줄을 부르는 마디 수: 느린 곡(90 BPM 미만)은 1마디가 길어(71 BPM이면 3.4초) 1마디에 한 줄, 그 밖은 2마디에 한 줄
const barsPerLine = (bpm) => (bpm < 90 ? 1 : 2);
// 구간별 가사 줄 수 상한. 곡 분석 구간이 길게 잡혀도(후렴 뒤 간주까지 포함 등) 가사가 지나치게 늘지 않게 하고, 남는 마디는 연주로 둔다
const LINE_CAP = (key) => (/^Verse/i.test(key) ? 8 : /Pre-?Chorus/i.test(key) ? 6 : /^Chorus/i.test(key) ? 8 : /^Bridge/i.test(key) ? 6 : /^Outro/i.test(key) ? 4 : 8);
const sectionLines = (bars, bpm, key) => Math.min(LINE_CAP(key), Math.max(1, Math.round(bars / barsPerLine(bpm))));
// 가사를 공유하는 섹션별 줄 수(가장 긴 자리 기준)
// 원곡 가사 형태가 있으면 그 줄 수와 줄별 음절 수(syl)를 그대로 보낸다
function uniqueSections(plan, bpm) {
  const map = new Map();
  plan.forEach((s) => {
    if (!s.key) return;
    const lines = s.lines ?? sectionLines(s.bars, bpm, s.key);
    const prev = map.get(s.key);
    if (!prev || lines > prev.lines) map.set(s.key, { lines, ...(s.syl ? { syl: s.syl.slice(0, lines) } : {}) });
  });
  return [...map].map(([name, v]) => ({ name, ...v }));
}
const fmtLen = (sec) => `${Math.floor(sec / 60)}:${String(Math.round(sec % 60)).padStart(2, '0')}`;

/* ---------------- 입력 ---------------- */
// 곡 길이를 고르지 않으면(초기화 후) 기본 2:55로 계산한다
const LEN_DEFAULT = 175;
const lenSec = () => +ly.len.value || LEN_DEFAULT;
function fillLengths() {
  ly.len.append(new Option('선택 안 함', '', false, !lyState.len));
  for (let s = 120; s <= 240; s += 5) ly.len.append(new Option(fmtLen(s), String(s), false, s === lyState.len));
}
// 스타일 문장에 적힌 곡 길이(초). "about 2:55" → 175, "2:50–3:00" → 가운데 175, "3 minutes" → 180.
// 목록(2:00~4:00, 5초 단위)에 맞춰 반올림한다. 길이가 없으면 null
function lengthFromStyle(text) {
  const t = (m, s) => +m * 60 + +s;
  const range = text.match(/(\d):([0-5]\d)\s*(?:[-–~]|to)\s*(\d):([0-5]\d)/);
  const one = text.match(/(\d):([0-5]\d)/);
  const mins = text.match(/(\d(?:\.\d)?)[\s-]*(?:minutes?|mins?)\b/i);
  const sec = range ? (t(range[1], range[2]) + t(range[3], range[4])) / 2 : one ? t(one[1], one[2]) : mins ? +mins[1] * 60 : null;
  return sec ? Math.min(240, Math.max(120, Math.round(sec / 5) * 5)) : null;
}

// 스타일: Style Builder 출력(문장형이 가사 쓰기에 더 자연스러워 우선). BPM은 Style Builder 값을, 곡 길이는 스타일에
// 적힌 길이(예: "Short song about 2:55")를 함께 가져온다 — 길이가 안 적혀 있으면 지금 고른 길이를 그대로 둔다
function pullStyle(quiet = false) {
  const text = (styleOut.prose || styleOut.list || '').trim();
  if (!text) return quiet || flash('Suno Style Builder에서 먼저 [생성]을 눌러 스타일을 만들어 주세요.', 'warn');
  lyState.cleared = false;
  ly.style.value = text;
  lyState.style = text;
  // 한글 스타일: 가져온 영어와 같은 형식(문장형이 있으면 문장형)
  const ko = styleOut.ko;
  ly.styleKo.value = lyState.styleKo = typeof ko === 'string' ? ko : (styleOut.prose ? ko?.prose : ko?.list) ?? '';
  ly.bpm.value = lyState.bpm = sb.bpm;
  const sec = lengthFromStyle(text);
  if (sec) { lyState.len = sec; ly.len.value = String(sec); }
  ly.styleSrc.textContent = `Style Builder ${styleFmt === 'prose' ? '문장형' : '목록형'} · ${text.length}자 · ${sb.bpm} BPM${sec ? ` · ${fmtLen(sec)}` : ''}`;
  saveLy();
  renderPlan();
  if (!quiet) flash(`스타일과 BPM ${sb.bpm}${sec ? `, 곡 길이 ${fmtLen(sec)}` : ''}을 가져왔습니다.${sec ? '' : ' 스타일에 곡 길이가 없어 곡 길이는 그대로 두었습니다.'}`, 'ok');
}
/* 가사 구조 표시: [{ name, bars? }] → 'Intro(4) → Verse 1(8) → Chorus(16) …' 칩. 후렴은 강조, 가사 없는 구간은 흐리게 */
const STRUCT_INST = /^(Intro|Outro|Instrumental|Break|Interlude|Solo|End)/i;
const structShort = (name) => name.replace(/^Pre-?Chorus/i, 'Pre').replace(/^Final Chorus/i, 'Final').replace(/^Instrumental/i, 'Inst.');
function renderStruct(el, secs, label = '가사 구조') {
  if (!secs.length) { el.replaceChildren(); return; }
  const parts = [Object.assign(document.createElement('b'), { textContent: label })];
  secs.forEach((s, i) => {
    if (i) parts.push(Object.assign(document.createElement('span'), { className: 'arr', textContent: '→' }));
    // 한 줄에 들어가게 긴 이름은 줄여 쓰고(마우스를 올리면 전체 이름), 마디 수는 작은 숫자로
    const c = Object.assign(document.createElement('span'), { className: 'sec', textContent: structShort(s.name), title: `${s.name}${s.bars ? ` · ${s.bars}마디` : ''}${s.ko ? ` · ${s.ko}` : ''}` });
    if (s.bars) c.append(Object.assign(document.createElement('sub'), { textContent: s.bars }));
    if (/chorus|hook|drop/i.test(s.name) && !/pre/i.test(s.name)) c.classList.add('chorus');
    if (STRUCT_INST.test(s.name) || s.inst) c.classList.add('inst');
    parts.push(c);
  });
  el.replaceChildren(...parts);
}
// 가사 글의 [Verse 1 – 8 Bars] · [Chorus: …] 같은 태그에서 구조를 읽는다([End]·[Instrumental] 같은 지시 태그는 앞 구간에 딸린 것으로 본다)
function structFromText(text) {
  const secs = [];
  for (const line of text.split('\n')) {
    // 이름에 '-'가 들어갈 수 있다(Pre-Chorus). 뒤의 '– 8 Bars'·': 설명'은 떼어 낸다
    const m = line.trim().match(/^\[([^\]:–]+?)(?:\s*[–-]\s*(\d+)\s*Bars?)?(?:\s*:[^\]]*)?\]$/i);
    if (!m) continue;
    const name = m[1].trim();
    if (/^(End|Instrumental|Fade|Strong final|Final hit)/i.test(name)) continue;
    secs.push({ name, bars: m[2] ? +m[2] : 0 });
  }
  return secs;
}

function renderPlan() {
  const bpm = +ly.bpm.value || 120;
  const sync = $('#ly-bpm-sync');
  sync.hidden = !sb.bpm || +sb.bpm === bpm;
  sync.textContent = `Style Builder BPM(${sb.bpm})과 달라요 · 맞추기`;
  const fromSong = !!analyzedPlan();
  const plan = lyricsPlan(bpm);
  const bars = totalBars(plan);
  ly.plan.textContent = `${bars}마디 · 예상 ${fmtLen(bars * 240 / bpm)} (${fromSong ? '곡 분석 구조 기준 — 곡 길이는 쓰지 않아요 · '
    : ly.len.value ? '' : `곡 길이 기본 ${fmtLen(LEN_DEFAULT)} 기준 · `}Suno는 ±15초 정도 달라질 수 있어요)`;
  renderPlanEditor($('#ly-plan-struct'), plan,
    fromSong ? (plan.some((s) => s.lines) ? '가사 구조 (곡 분석 · 원곡 가사 형태)' : '가사 구조 (곡 분석)') : '가사 구조', planEdited(bpm));
  ly.len.disabled = fromSong;
  // 곡 분석 구조(Style Builder 8번) 끄기·다시 쓰기: 끄면 곡 길이로 구조를 정한다
  const it = (typeof sb !== 'undefined' ? sb.custom?.['8'] ?? [] : []).find((x) => x.auto === 'structure' && x.secs?.length);
  const tg = $('#ly-struct-toggle');
  tg.hidden = !it;
  if (it) {
    tg.textContent = it.off ? '곡 분석 구조 다시 쓰기' : '곡 분석 구조 사용 중 · 끄기';
    tg.title = it.off ? '원곡 구간·마디(·원곡 가사 형태)대로 가사를 만듭니다. 곡 길이는 쓰지 않아요'
      : '끄면 곡 길이·BPM으로 가사 구조를 정합니다(Style Builder 8번의 곡 분석 구조 칩도 꺼져요)';
    tg.onclick = () => {
      it.off = !it.off;
      commit(); // Style Builder 저장·표시(8번 칩)·곡 흐름까지
      renderPlan();
      renderLyForm(); // 참고 가사도 곡 분석 구조를 따른다
      flash(it.off ? '곡 분석 구조를 껐습니다. 이제 곡 길이를 고를 수 있어요.' : '곡 분석 구조를 다시 씁니다. 곡 길이는 쓰지 않아요.', 'ok');
    };
  }
  ly.len.title = fromSong ? 'Suno Style Builder 8번의 곡 분석 가사 구조를 쓰는 중이라 곡 길이는 쓰지 않습니다(8번 구조 칩을 끄면 다시 씁니다)' : '';
}

/* ---------------- 생성 ---------------- */
// 한글·한자·가나: 영어 가사·제목에 섞이면 안 되는 글자(주제가 한글이면 모델이 가끔 그대로 쓴다)
const NON_EN = /[\u1100-\u11FF\u3040-\u30FF\u3130-\u318F\u3400-\u9FFF\uAC00-\uD7AF\uF900-\uFAFF]/;
// 모델에 넘기는 전체 구성: "Intro 4 bars (instrumental) > Verse 1 8 bars > … > Final Chorus 16 bars (same lyrics as Chorus)"
// 구간별 노래 흐름(곡 분석)이 있으면 [대괄호] 안에 부르는 방식을 붙인다(예: Chorus 18 bars [low and yearning start, …])
const planText = (plan) => plan.map((s) => `${s.name} ${s.bars} bars${!s.key ? ' (instrumental)'
  : s.key === s.name ? '' : s.key.startsWith(`${s.name} `) ? ` (its own lyrics: template section "${s.key}")` : ` (same lyrics as ${s.key})`}${s.lines ? `, ${s.lines} lines` : ''}${s.en ? ` [${s.en}]` : ''}`).join(' > ');
// Style Builder에서 고른 끝맺음(영어 문장). '선택 안 함'이면 비워 둔다
const plannedEnding = () => (typeof OUTRO_EN !== 'undefined' && sb.outro ? OUTRO_EN[sb.outro] ?? '' : '');

async function generateLyrics() {
  const style = ly.style.value.trim();
  if (!style) return flash('스타일이 비어 있습니다. [Style Builder에서 가져오기]를 누르거나 직접 붙여 넣어 주세요.', 'warn');
  const bpm = Math.max(60, Math.min(180, Math.round(+ly.bpm.value) || 120));
  const plan = lyricsPlan(bpm);
  const sections = uniqueSections(plan, bpm);
  // 주제·메모: 영어와 한글을 함께 보낸다(AI 지시는 한글 메모도 읽는다)
  const theme = themeForLyrics().slice(0, 600);
  const payload = {
    style, theme, sections,
    length: `about ${fmtLen(totalBars(plan) * 240 / bpm)} at ${bpm} BPM (${barsPerLine(bpm) === 1 ? '1 bar' : '2 bars'} per lyric line)`,
    plan: planText(plan),
    ending: plannedEnding(),
    banned: banned.slice(0, 80),
    sing: lyState.sing,
    // 참고 가사(형식만) · 표현 스타일 · 화자 · 핵심 메시지
    ref: lyState.refOn ? refText().slice(0, 2500) : '',
    expr: exprPicked().map((x) => x.en),
    speaker: speakerOf()?.en ?? '',
    message: lyState.message.trim(),
    checks: lyState.checks.slice(0, 20),
    sylRange: refSylRange(),
    story: Object.fromEntries(STORY.map(([k]) => [k, (lyState.story[k] ?? '').trim()]).filter(([, v]) => v)),
  };
  ly.gen.disabled = true;
  const t0 = performance.now();
  try {
    // 가사에 영어가 아닌 글자가 섞이면 한 번 더 만든다(제목은 걸러 내기만 한다)
    let v;
    for (let attempt = 1; attempt <= 2; attempt++) {
      const got = await requestLyrics(payload, t0, attempt);
      // 형식이 깨진 응답(무료 모델에서 가끔)도 한 번은 자동으로 다시 만든다
      try { v = parseLyrics(got.text, sections, lyState.sing); } catch (e) { if (attempt === 2) throw e; continue; }
      v.provider = got.provider;
      if (!Object.values(v.lyrics).flat().some((l) => NON_EN.test(l.en))) break;
      if (attempt === 2) flash('영어가 아닌 글자가 섞인 줄이 있습니다. 해당 줄을 고치거나 다시 생성해 주세요.', 'warn');
    }
    Object.assign(v, { plan, bpm, style, theme, sing: lyState.sing, createdAt: Date.now() });
    lyState.versions.push(v);
    if (lyState.versions.length > LY_MAX_VERSIONS) lyState.versions.shift();
    lyState.cur = lyState.versions.length - 1;
    saveLy();
    renderLyrics();
    ly.status.textContent = `완료 · ${Math.round((performance.now() - t0) / 1000)}초${v.provider ? ` · ${v.provider}` : ''}`;
    if (v.provider && v.provider !== 'Morfac') flash(`Morfac을 쓸 수 없어 ${v.provider} 무료 모델로 가사를 만들었습니다.`, 'warn');
  } catch (e) {
    ly.status.textContent = '';
    flash(e.message === 'NO_SERVER'
      ? '가사 생성 서버를 찾지 못했습니다. 가사 생성은 허브가 있는 배포 사이트에서만 됩니다.'
      : `가사를 만들지 못했습니다: ${e.message}`, 'error');
  } finally {
    ly.gen.disabled = false;
  }
}

// 허브 호출 1회: 스트리밍으로 받은 모델 출력 전체(텍스트)와 실제로 쓴 공급자(Morfac·Groq·OpenRouter)를 돌려준다
async function requestLyrics(payload, t0, attempt) {
  const label = attempt > 1 ? '결과가 올바르지 않아 다시 쓰는 중…' : '가사를 쓰는 중…';
  ly.status.textContent = label;
  const r = await fetch('/api/music/lyrics', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
  });
  if (!r.ok) {
    const d = await r.json().catch(() => null);
    throw new Error(d?.error || ([404, 405, 501].includes(r.status) ? 'NO_SERVER' : `HTTP ${r.status}`));
  }
  // 로그인이 풀리면 nginx가 로그인 페이지(HTML)로 보낸다
  if (!/text\/plain/.test(r.headers.get('content-type') || '')) throw new Error('로그인이 풀렸을 수 있습니다. 새로고침해서 다시 로그인해 주세요.');
  const reader = r.body.getReader();
  const dec = new TextDecoder();
  let text = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    text += dec.decode(value, { stream: true });
    ly.status.textContent = `${label} ${text.length}자 · ${Math.round((performance.now() - t0) / 1000)}초`;
  }
  if (text.includes('[[STREAM_ERROR]]')) throw new Error('생성 도중 연결이 끊겼습니다. 다시 시도해 주세요.');
  return { text, provider: r.headers.get('X-Music-LLM') || '' };
}

// 모델 출력(JSON) → { titles, title, lyrics: { 섹션: [{ en, ko, koSrc }] } }. 요청한 섹션이 빠지면 실패로 본다.
// 같은 섹션을 두 번 쓰는 경우가 있어 처음 나온 것을 쓰고, 영어가 아닌 제목은 버린다
// 첫 번째로 완결된 JSON 객체만 잘라 낸다(문자열 안의 괄호·따옴표는 건너뜀). 모델이 JSON 뒤에 설명이나
// 두 번째 JSON을 덧붙여도 앞의 답만 쓴다
function firstJson(text) {
  const a = text.indexOf('{');
  if (a < 0) return '';
  let depth = 0, inStr = false, esc = false;
  for (let i = a; i < text.length; i++) {
    const c = text[i];
    if (inStr) { if (esc) esc = false; else if (c === '\\') esc = true; else if (c === '"') inStr = false; continue; }
    if (c === '"') inStr = true;
    else if (c === '{') depth++;
    else if (c === '}' && --depth === 0) return text.slice(a, i + 1);
  }
  return text.slice(a);
}

function parseLyrics(text, sections, sing = 'en') {
  let j;
  try { j = JSON.parse(firstJson(text)); } catch { throw new Error('응답 형식이 올바르지 않습니다. [가사 생성]을 다시 눌러 주세요.'); }
  const norm = (n) => String(n).toLowerCase().replace(/[^a-z0-9]/g, '');
  const got = new Map();
  for (const s of j.sections ?? []) if (!got.has(norm(s.name))) got.set(norm(s.name), s.lines ?? []);
  const lyrics = {};
  for (const { name, lines } of sections) {
    const arr = got.get(norm(name));
    if (!arr?.length) throw new Error(`'${name}' 섹션이 빠졌습니다. 다시 생성해 주세요.`);
    lyrics[name] = arr.slice(0, lines).map((l) => ({ en: String(l.en ?? '').trim(), ko: String(l.ko ?? '').trim(), koSrc: String(l.ko ?? '').trim() }));
  }
  // 제목은 템플릿에서 { words, title } 꼴로 온다(예전 응답은 문자열)
  // 영어로 부르는 곡은 영어 제목만, 한국어로 부르는 곡은 한글 제목도 받는다
  const titles = (j.titles ?? []).map((t) => String(typeof t === 'object' && t ? t.title ?? '' : t).trim()).filter((t) => t && (sing === 'ko' || !NON_EN.test(t))).slice(0, 5);
  return { titles, title: titles[0] ?? '', lyrics };
}

/* ---------------- 결과 화면 ---------------- */
// 모드 전환: AI 생성 결과와 직접 입력 칸 중 하나만 보이고, 아래 버튼 줄은 함께 쓴다
function renderMode() {
  const manual = isManual();
  ly.panel.classList.toggle('manual', manual);
  ly.mode.querySelectorAll('[data-mode]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.mode === lyState.mode)));
  ly.manual.hidden = !manual;
  renderLyrics();
  if (manual) renderManualFoot();
  checkBanned();
}
function renderManualFoot() {
  // 가사 언어: 고른 언어 칸이 Suno 가사(왼쪽), 다른 칸은 뜻풀이
  const ko = lyState.sing === 'ko';
  ly.manual.classList.toggle('sing-ko', ko);
  const SUNO = 'Suno 가사 칸에 그대로 들어갑니다. [Verse 1] 같은 태그도 함께 쓸 수 있어요.';
  $('#ly-m-en-note').textContent = ko ? '보관용 영어 뜻입니다.' : SUNO;
  $('#ly-m-ko-note').textContent = ko ? SUNO : '보관용 한글 뜻입니다.';
  $('#ly-copy-ko').textContent = ko ? '영어 뜻 복사' : '한글 뜻 복사';
  renderStruct($('#ly-m-struct'), structFromText(lyState.manual[ko ? 'ko' : 'en'] || lyState.manual.en));
  const count = (t) => t.split('\n').filter((l) => l.trim() && !/^\s*\[.*\]\s*$/.test(l)).length; // 태그 줄([Verse 1] 등)은 빼고 센다
  ly.foot.hidden = false;
  ly.length.textContent = `영어 ${count(lyState.manual.en)}줄 · 한글 ${count(lyState.manual.ko)}줄`;
}

function renderLyrics() {
  const v = curVer();
  ly.result.hidden = !v || isManual();
  ly.verBox.hidden = lyState.versions.length < 2;
  if (isManual()) return;
  ly.foot.hidden = !v;
  if (!v) return;
  ly.ver.textContent = `${lyState.cur + 1}/${lyState.versions.length}`;
  $('#ly-prev').disabled = lyState.cur <= 0;
  $('#ly-next').disabled = lyState.cur >= lyState.versions.length - 1;

  ly.titleChips.replaceChildren(...v.titles.map((t) => {
    const c = Object.assign(document.createElement('button'), { className: 'sb-chip', type: 'button' });
    c.append(Object.assign(document.createElement('span'), { className: 'lbl', textContent: t }));
    c.setAttribute('aria-pressed', String(v.title === t));
    c.onclick = () => { v.title = t; ly.title.value = t; saveLy(); renderLyrics(); };
    return c;
  }));
  ly.title.value = v.title;

  // 만든 가사의 구조(직접 고쳤으면 고친 글의 태그 기준)
  renderStruct(ly.structure, structFromText(verText(v, 'en')));
  // 생성한 가사를 [섹션 – N Bars] 형식의 글로 펼쳐 '직접 입력'과 같은 두 칸에 보여 준다. 고치면 이 버전에 저장된다
  ly.aiEn.value = verText(v, 'en');
  ly.aiKo.value = verText(v, 'ko');
  // 부를 언어: 그 언어 칸이 Suno 가사(왼쪽), 다른 칸은 뜻풀이
  const ko = verSing(v) === 'ko';
  ly.result.classList.toggle('sing-ko', ko);
  $('#ly-en-note').textContent = ko ? '보관용 영어 뜻입니다.' : 'Suno 가사 칸에 그대로 들어갑니다. 고친 내용은 이 버전에 저장돼요.';
  $('#ly-ko-note').textContent = ko ? 'Suno 가사 칸에 그대로 들어갑니다. 고친 내용은 이 버전에 저장돼요.' : '보관용 한글 뜻입니다.';
  $('#ly-copy-ko').textContent = ko ? '영어 뜻 복사' : '한글 뜻 복사';
  const bars = totalBars(v.plan);
  ly.length.textContent = `${bars}마디 · ${v.bpm} BPM · 예상 ${fmtLen(bars * 240 / v.bpm)}`;
  checkBanned();
}

/* ---------------- 품질 검증 ----------------
 * 앱이 정확히 셀 수 있는 것: 줄 수·음절 수(원곡 형태), 금지 표현, 의미 없는 반복, 원곡 가사와 겹치는 구절.
 * 진부함·제목과 메시지·시점·감정 전개·후렴은 AI가 생성하며 스스로 점검한다(지시문·Claude 요청의 점검표) */
const hangulN = (s) => (s.match(/[\uAC00-\uD7A3]/g) ?? []).length;
const enSyl = (s) => (s.match(/[A-Za-z']+/g) ?? []).reduce((n, w) => n + Math.max(1, (w.toLowerCase().replace(/e$/, '').match(/[aeiouy]+/g) ?? []).length), 0);
const TAG_LINE = /^\s*\[[^\]]+\]\s*$/;
// 가사 글 → [{ name, lines }] (지시 태그 [Instrumental]·[End] 등은 건너뛴다)
function sectionsFromText(text) {
  const out = [];
  let cur = null;
  for (const raw of text.split('\n')) {
    const l = raw.trim();
    const m = l.match(/^\[([^\]:–]+?)(?:\s*[–-]\s*\d+\s*Bars?)?(?:\s*:[^\]]*)?\]$/i);
    if (m) {
      const name = m[1].trim();
      cur = /^(End|Instrumental|Fade|Strong final|Final hit)/i.test(name) ? null : { name, lines: [] };
      if (cur) out.push(cur);
    } else if (l && cur) cur.lines.push(l);
  }
  return out;
}
const normSec = (n) => n.toLowerCase().replace(/[^a-z]/g, '').replace(/^(final|last)/, '');
function checkBanned() { // 예전 이름 그대로(여러 곳에서 부른다)
  const box = $('#ly-banned-hits');
  const manual = isManual();
  const v = curVer();
  const sing = manual ? (lyState.sing === 'ko' ? 'ko' : 'en') : verSing(v);
  const text = manual ? lyState.manual[sing] : v ? (sing === 'ko' ? ly.aiKo.value : ly.aiEn.value) : '';
  if (!text.trim()) { box.hidden = true; box.innerHTML = ''; return; }
  const secs = sectionsFromText(text);
  const items = [];
  // 1) 줄 수·음절 수: 원곡 형태(구간별 줄 수·줄별 음절 수)가 있는 계획과 이름 순서대로 맞춰 본다
  const plan = manual ? lyricsPlan(Math.max(60, Math.min(180, +ly.bpm.value || 120))) : v.plan;
  const vocal = plan.filter((s) => s.key && s.lines);
  if (vocal.length) {
    const count = sing === 'ko' ? hangulN : enSyl;
    const tol = sing === 'ko' ? 2 : 3;
    const bad = [];
    let lineDiff = 0, total = 0, ti = 0;
    vocal.forEach((p) => {
      let j = ti;
      while (j < secs.length && normSec(secs[j].name) !== normSec(p.name)) j++;
      const s = secs[j];
      if (!s) { bad.push(`[${esc(p.name)}] 구간이 없어요`); return; }
      ti = j + 1;
      if (s.lines.length !== p.lines) { lineDiff++; bad.push(`[${esc(p.name)}] 줄 수 원곡 ${p.lines} → ${s.lines.length}`); }
      s.lines.forEach((l, i) => {
        const want = p.syl?.[i];
        if (!want) return;
        total++;
        const got = count(l);
        if (Math.abs(got - want) > tol) bad.push(`[${esc(p.name)}] ${i + 1}줄 음절 원곡 ${want} → ${got} · ${esc(l)}`);
      });
    });
    const off = bad.filter((b) => b.includes('음절')).length;
    items.push(bad.length
      ? `<li class="warn">원곡 형태와 다른 곳 ${bad.length}개 <small>(음절 ±${tol} 넘음 ${off}/${total}줄${lineDiff ? ` · 줄 수 다른 구간 ${lineDiff}개` : ''})</small><ul>${bad.slice(0, 12).map((b) => `<li>${b}</li>`).join('')}${bad.length > 12 ? `<li>… 외 ${bad.length - 12}개</li>` : ''}</ul></li>`
      : `<li>줄 수·음절 수가 원곡 형태와 맞아요 <small>(${total}줄, ±${tol} 이내)</small></li>`);
  }
  // 2) 금지 표현
  const re = bannedRe();
  const hits = [];
  if (re) secs.forEach((s) => s.lines.forEach((l) => {
    re.lastIndex = 0;
    if (!re.test(l)) return;
    re.lastIndex = 0;
    const html = `[${esc(s.name)}] ${esc(l).replace(re, (m) => `<mark>${m}</mark>`)}`;
    if (!hits.includes(html)) hits.push(html);
  }));
  items.push(hits.length ? `<li class="warn">금지 표현이 들어간 줄 ${hits.length}개<ul>${hits.map((x) => `<li>${x}</li>`).join('')}</ul></li>` : '<li>금지 표현 없음</li>');
  // 3) 의미 없는 반복: 후렴이 아닌 구간에서 같은 줄이 되풀이되거나, 바로 앞 줄과 똑같은 줄
  const rep = [];
  secs.forEach((s) => {
    const chorus = /chorus|hook/i.test(s.name) && !/pre/i.test(s.name);
    s.lines.forEach((l, i) => {
      const k = l.replace(/[\s.,!?~…'"]/g, '');
      if (i && k === s.lines[i - 1].replace(/[\s.,!?~…'"]/g, '')) rep.push(`[${esc(s.name)}] ${esc(l)} <small>(바로 앞 줄과 같음)</small>`);
      else if (!chorus && s.lines.indexOf(l) !== i) rep.push(`[${esc(s.name)}] ${esc(l)}`);
    });
  });
  items.push(rep.length ? `<li class="warn">반복되는 줄 ${rep.length}개<ul>${rep.map((x) => `<li>${x}</li>`).join('')}</ul></li>` : '<li>의미 없는 반복 없음</li>');
  // 4) 원곡(참고 가사)과 겹치는 구절: 공백을 뺀 한글 6글자(영어는 세 단어)가 같으면 표시
  const ref = refSections().flatMap((s) => s.lines);
  if (ref.length) {
    const grams = (l) => {
      if (sing === 'ko') { const t = l.replace(/[^\uAC00-\uD7A3]/g, ''); return Array.from({ length: Math.max(0, t.length - 5) }, (_, i) => t.slice(i, i + 6)); }
      const w = l.toLowerCase().match(/[a-z']+/g) ?? [];
      return Array.from({ length: Math.max(0, w.length - 2) }, (_, i) => w.slice(i, i + 3).join(' '));
    };
    const refSet = new Set(ref.flatMap(grams));
    const dup = [];
    secs.forEach((s) => s.lines.forEach((l) => { const g = grams(l).find((x) => refSet.has(x)); if (g) dup.push(`[${esc(s.name)}] ${esc(l)} <small>(원곡과 같은 구절: ${esc(g)})</small>`); }));
    items.push(dup.length ? `<li class="warn">원곡 가사와 겹치는 줄 ${dup.length}개 — 바꿔 쓰는 게 좋아요<ul>${[...new Set(dup)].map((x) => `<li>${x}</li>`).join('')}</ul></li>` : '<li>원곡 가사와 겹치는 구절 없음</li>');
  }
  box.hidden = false;
  box.innerHTML = `<p class="ly-q-h"><b>품질 검증</b> <small class="muted">진부함·제목과 메시지·시점·감정 전개·후렴은 AI가 생성할 때 스스로 점검해요</small></p><ul class="ly-q">${items.join('')}</ul>`;
}

/* ---------------- 참고 가사 · 표현 스타일 · 화자 ---------------- */
const EXPR = [
  { id: 'plain', ko: '담백한 대화체', desc: '말하듯 자연스럽고 꾸밈 없는 일상어', en: 'plain and conversational: everyday spoken words with no ornament' },
  { id: 'sensory', ko: '감각적·서정적', desc: '빛·소리·온도 같은 감각 묘사로 감정을 그림', en: 'sensory and lyrical: paint feelings with light, sound, touch and temperature' },
  { id: 'poetic', ko: '시적·함축적', desc: '비유와 여백으로, 말하지 않고 암시', en: 'poetic and implicit: metaphor, understatement and space; suggest rather than state' },
  { id: 'direct', ko: '직설적·솔직한', desc: '감정을 돌려 말하지 않고 바로 고백', en: 'direct and honest: say the feeling plainly, like a confession' },
  { id: 'rhythmic', ko: '리듬감 있는', desc: '말맛·반복·각운으로 입에 붙게', en: 'rhythmic: punchy word sounds, repetition and end rhymes that roll off the tongue' },
  { id: 'dreamy', ko: '몽환적·추상적', desc: '꿈결 같은 이미지와 흐릿한 감정', en: 'dreamy and abstract: hazy, surreal images and blurred feelings' },
];
const SPEAKERS = [
  { id: 'auto', ko: '자동', en: '' },
  { id: 'you-casual', ko: '나 → 너 (반말)', en: 'I speak to "you" (너) in casual speech (반말)' },
  { id: 'you-polite', ko: '나 → 너 (존댓말)', en: 'I speak to "you" in polite speech (존댓말, -요 endings)' },
  { id: 'self', ko: '나 → 나 자신', en: 'I talk to myself (self-talk)' },
  { id: 'we', ko: '우리', en: '"we": the speaker and the listener together' },
  { id: 'third', ko: '관찰자 (3인칭)', en: 'an observer describing someone else (third person)' },
];
const exprPicked = () => EXPR.filter((x) => lyState.expr.includes(x.id));
const speakerOf = () => SPEAKERS.find((x) => x.id === lyState.speaker && x.id !== 'auto');
// 참고 가사: 곡 분석 › [가사]에 넣은 원곡 가사(Style Builder 8번 곡 분석 구조에 붙어 있다)
function refSections() {
  const it = (typeof sb !== 'undefined' ? sb.custom?.['8'] ?? [] : []).find((x) => x.auto === 'structure' && !x.off && x.secs?.length);
  return (it?.secs ?? []).filter((s) => s.text).map((s) => ({ name: s.name, lines: s.text.split('\n') }));
}
const refText = () => refSections().map((s) => `[${s.name}]\n${s.lines.join('\n')}`).join('\n\n');
// 참고 가사 줄들의 실제 음절 범위(한글). 참고 가사를 쓰는 한국어 가사일 때만 — 일반 기준(6~12, 최대 16) 대신 쓴다
function refSylRange() {
  if (!lyState.refOn || lyState.sing === 'en') return null;
  const n = refSections().flatMap((s) => s.lines).map(hangulN).filter(Boolean);
  return n.length ? [Math.min(...n), Math.max(...n)] : null;
}
function renderLyForm() {
  const secs = refSections();
  const n = secs.reduce((a, s) => a + s.lines.length, 0);
  $('#ly-ref').checked = lyState.refOn;
  $('#ly-ref').disabled = !secs.length;
  $('#ly-ref-info').textContent = secs.length
    ? `곡 분석에 넣은 원곡 가사 ${secs.length}구간 · ${n}줄 — ${lyState.refOn ? '같은 형식(줄 수·음절·어절 리듬)으로, 단어·표현은 쓰지 않고 새로 써요' : '쓰지 않아요'}`
    : '곡 분석 › [가사]에 원곡 가사를 넣고 Suno Style Builder [곡 분석 불러오기]를 하면 쓸 수 있어요';
  $('#ly-ref-view').hidden = !secs.length;
  $('#ly-ref-text').textContent = refText();
  $('#ly-expr').replaceChildren(...EXPR.map((x) => {
    const b = Object.assign(document.createElement('button'), { type: 'button', className: 'sb-chip', title: x.desc });
    b.append(Object.assign(document.createElement('span'), { className: 'lbl', textContent: x.ko }));
    b.setAttribute('aria-pressed', String(lyState.expr.includes(x.id)));
    b.onclick = () => {
      const on = lyState.expr.includes(x.id);
      if (on) lyState.expr = lyState.expr.filter((y) => y !== x.id);
      else if (lyState.expr.length >= 2) return flash('표현 스타일은 최대 2개까지 고를 수 있어요.', 'warn');
      else lyState.expr.push(x.id);
      saveLy();
      renderLyForm();
    };
    return b;
  }));
  const sp = $('#ly-speaker');
  if (!sp.options.length) SPEAKERS.forEach((x) => sp.append(new Option(x.ko, x.id)));
  sp.value = lyState.speaker;
  $('#ly-message').value = lyState.message;
}

/* ---------------- Claude 웹 요청 ----------------
 * 위 항목을 정형화된 한국어 작사 요청으로 만들어 복사하고 Claude 새 대화를 연다.
 * 받은 Suno 가사를 [직접 입력]에 붙여넣으면 품질 검증(줄 수·음절·금지 표현·반복·원곡 겹침)까지 된다 */
function claudePrompt() {
  const bpm = curBpm();
  const plan = lyricsPlan(bpm);
  const ko = lyState.sing !== 'en';
  const bars = totalBars(plan);
  const ref = lyState.refOn ? refText() : '';
  const expr = exprPicked();
  const sp = speakerOf();
  const theme = themeForLyrics();
  const story = STORY.filter(([k]) => (lyState.story[k] ?? '').trim());
  const L = [];
  L.push('# 작사 요청 (Suno AI용)', '', `당신은 ${ko ? '한국 대중음악' : '영미 팝'} 작사가입니다. 아래 조건에 맞춰 새 노래 가사를 써 주세요.`, '');
  L.push('## 1. 기본 정보');
  L.push(`- 가사 언어: ${ko ? '한국어 (Suno가 부를 가사) · 줄마다 영어 뜻도 함께' : '영어 (Suno가 부를 가사) · 줄마다 한글 뜻도 함께'}`);
  L.push(`- BPM: ${bpm} · 예상 길이 ${fmtLen(bars * 240 / bpm)} · 가사 한 줄 = ${barsPerLine(bpm)}마디(약 ${(barsPerLine(bpm) * 240 / bpm).toFixed(1)}초)`);
  if (ly.style.value.trim()) L.push(`- 스타일: ${ly.style.value.trim()}`);
  if (theme) L.push(`- 주제: ${theme}`);
  if (lyState.message.trim()) L.push(`- 핵심 메시지: ${lyState.message.trim()} (제목과 후렴이 이 메시지를 담을 것)`);
  if (sp) L.push(`- 화자: ${SPEAKERS.find((x) => x.id === lyState.speaker).ko}`);
  if (expr.length) L.push(`- 표현 스타일: ${expr.map((x) => `${x.ko}(${x.desc})`).join(', ')}`);
  // 노래 이야기: 적은 칸은 그대로 따르고, 빈 칸은 먼저 설계하게 한다
  L.push('', '## 2. 노래 이야기');
  story.forEach(([k, label]) => L.push(`- ${label}: ${lyState.story[k].trim()}`));
  L.push(story.length < STORY.length
    ? `- ${story.length ? '비어 있는 항목(' + STORY.filter(([k]) => !(lyState.story[k] ?? '').trim()).map(([, l]) => l).join(', ') + ')은' : '아래 항목은'} 주제를 바탕으로 직접 정해 주세요: 누가 언제 어디서, 어떤 구체적인 일을 겪고, 무엇을 숨기고 있으며, 후렴에서 무엇을 고백하고, 끝에서 마음이 어떻게 달라지는지`
    : '- 위 이야기를 벗어나지 말고, 이 화자의 하루처럼 구체적으로 써 주세요');
  L.push('', '## 3. 가사 구조 (반드시 지킬 것)', '아래 순서와 구간별 줄 수를 그대로 지키고, 구간을 더하거나 빼거나 합치지 마세요.');
  const seen = new Set();
  plan.forEach((s) => {
    const tag = `[${s.name} – ${s.bars} Bars${s.en ? `: ${s.en}` : ''}]`;
    if (!s.key) return L.push(`${tag} 연주 (가사 없음)`);
    const lines = s.lines ?? sectionLines(s.bars, bpm, s.key);
    // 마지막 후렴은 같은 가사라도 끝 1~2줄은 바꿔 달라진 마음을 보여 줘도 된다
    const same = seen.has(s.key) ? ` · ${s.key === s.name ? '앞과' : `${s.key}와`} 같은 가사${/final|last/i.test(s.name) ? '(마지막 1~2줄은 바꿔 달라진 마음을 보여 줘도 됨)' : ''}` : '';
    seen.add(s.key);
    L.push(`${tag} ${lines}줄${s.syl ? ` · 줄별 음절 ${s.syl.slice(0, lines).join('/')}` : ''}${same}${s.ko ? ` · 부르는 방식: ${s.ko}` : ''}`);
  });
  if (ref) {
    L.push('', '## 4. 참고 가사 (형식만 참고)', '아래 원곡 가사의 구간별 줄 수, 줄마다의 음절 수, 어절 리듬만 맞춰 주세요.',
      '원곡의 단어·문장·이미지·후렴 문구는 절대 그대로 쓰거나 비슷하게 바꿔 쓰지 마세요. 내용은 위 주제로 새로 씁니다.', '```', ref, '```');
  }
  L.push('', `## ${ref ? 5 : 4}. 작성 규칙`);
  if (ko) {
    L.push('- 요즘 사람들이 실제로 말하는 자연스러운 한국어 (번역투·고어체·옛 발라드 상투어 금지)');
    L.push('- 말투(반말/존댓말)와 화자 시점을 곡 전체에서 통일');
    const rg = refSylRange();
    L.push(rg ? `- 한 줄은 원곡처럼 ${rg[0]}~${rg[1]}음절. 음절 수가 지정된 줄은 ±2 안으로 (음절을 맞추느라 말이 어색해지면 자연스러움을 우선)`
      : '- 한 줄은 대부분 6~12음절, 최대 16음절. 음절 수가 지정된 줄은 ±2 안으로 (말이 어색해지면 자연스러움을 우선)');
  } else {
    L.push('- Everyday spoken modern English; contractions are fine; no old-pop clichés or archaic words');
    L.push('- Keep the speaker (I / you / we) and tone consistent through the song');
    L.push('- Each line about 4-8 words (max 10); where a syllable count is given, stay within ±2');
  }
  L.push('- 벌스는 구체적인 장면·행동·사물로 보여 주되, 장면마다 화자가 그 순간 느낀 것을 한 줄은 꼭 넣기 (행동만 나열하지 않기)');
  L.push('- 주제를 설명하지 말고 이야기로 보여 주기: 주제 문장에 쓰인 단어(예: 주제의 핵심 낱말)를 가사에 그대로 쓰지 않기');
  L.push('- "괜찮아" 같은 위로 문구를 결론처럼 먼저 쓰지 말기. 그 말이 나올 수밖에 없는 순간(무너지는 장면, 숨긴 마음)을 먼저 보여 주기');
  L.push('- 후렴은 슬로건이 아니라 화자가 정말 하고 싶은 말(고백이나 질문)을 짧고 분명하게');
  L.push('- 후렴의 훅 문장은 후렴 안에서 2번 이상 반복');
  L.push('- 구간이 지날수록 감정이 자연스럽게 깊어지거나 바뀌게 (같은 말만 되풀이하지 않기)');
  L.push('- 운을 맞추려고 문법이나 의미를 깨뜨리지 않기');
  L.push('- 악기·장르 이름, 편곡 지시, 마디 수, 곡 제목을 가사 줄에 넣지 않기');
  if (banned.length) L.push('', `## ${ref ? 6 : 5}. 금지 표현 (비슷한 변형도 금지)`, banned.join(', '));
  const n0 = (ref ? 6 : 5) + (banned.length ? 1 : 0);
  L.push('', `## ${n0}. 출력 형식`);
  L.push('0) 이야기 설계 3줄 — 가사를 쓰기 전에 먼저: ① 화자와 순간 ② 구체적 사건과 숨긴 감정 ③ 처음과 끝에서 달라지는 마음');
  L.push(`1) 제목 후보 3개 (${ko ? '한글' : '영어'}, 짧게)`);
  L.push(`2) Suno 가사 — 코드 블록 하나에, 위 구조의 태그 줄([Verse 1 – 8 Bars] 등)을 그대로 쓰고 그 아래 가사 줄. 반복되는 후렴도 실제 순서대로 모두 적고, 연주 구간은 태그 아래 [Instrumental], 마지막에 [End]`);
  L.push(`3) 같은 형식의 ${ko ? '영어 뜻' : '한글 뜻'} (별도 코드 블록)`);
  L.push('4) 아래 품질 검증표');
  L.push('', `## ${n0 + 1}. 품질 검증 (작성 후 점검해 문제가 있으면 고친 뒤 최종본을 보여 주고, 표로 보고)`);
  L.push('| 항목 | 결과(○/△/×) | 근거 |', '|---|---|---|');
  [...lyState.checks, ...(ref ? ['참고 가사의 단어·문장을 그대로 쓰거나 비슷하게 바꾼 곳이 있는가?'] : [])]
    .forEach((q) => L.push(`| ${q}${/음절/.test(q) ? ' (구간별 줄 수·줄별 음절 수를 위 구조와 비교)' : ''} | | |`));
  return L.join('\n');
}

function renderBanned() {
  $('#ly-banned-n').textContent = `(${banned.length})`;
  $('#ly-banned-chips').replaceChildren(...banned.map((b, i) => {
    const c = Object.assign(document.createElement('span'), { className: 'sb-chip-wrap' });
    const t = Object.assign(document.createElement('span'), { className: 'sb-chip', textContent: b });
    t.setAttribute('aria-pressed', 'false');
    const del = Object.assign(document.createElement('button'), { type: 'button', className: 'sb-chip-del', textContent: '×', title: `'${b}' 빼기` });
    del.onclick = () => { banned.splice(i, 1); saveBanned(); renderBanned(); checkBanned(); };
    c.append(t, del);
    return c;
  }));
}

/* ---------------- 내보내기 ---------------- */
// Suno 가사 칸에 넣을 형식: [섹션 – N Bars] + 줄들. 반복 섹션은 같은 가사(짧은 자리는 앞쪽 줄만)
function lyricsText(v, lang) {
  const out = [];
  v.plan.forEach((s) => {
    out.push(`[${s.name} – ${s.bars} Bars${s.en ? `: ${s.en}` : ''}]`); // 노래 흐름이 있으면 Suno 태그에 함께
    if (!s.key) out.push('[Instrumental]');
    else {
      // 그 자리의 마디 수만큼(짧은 자리는 앞쪽 줄만). 줄 수 상한으로 마디가 4마디 이상 남으면 그 뒤는 연주로 표시
      const bpl = barsPerLine(v.bpm || 120);
      const lines = (v.lyrics[s.key] ?? []).slice(0, s.lines ?? Math.min(LINE_CAP(s.key), Math.max(1, Math.round(s.bars / bpl))));
      lines.forEach((l) => out.push(lang === 'ko' ? l.ko : l.en));
      if (!s.lines && s.bars - lines.length * bpl >= 4) out.push('[Instrumental]'); // 원곡 형태를 따를 때는 원곡대로
    }
    out.push('');
  });
  out.push('[End]');
  return out.join('\n');
}

// 버전의 가사 글: 직접 고쳤으면 고친 글, 아니면 생성한 줄로 만든 글
const verText = (v, lang) => v.text?.[lang] ?? lyricsText(v, lang);
// 버전이 부르는 언어(예전 버전은 영어). 직접 입력은 영어 칸이 Suno 가사
const verSing = (v) => (v?.sing === 'ko' ? 'ko' : 'en');

// role: 'sung'(Suno 가사) | 'meaning'(뜻풀이). 부를 언어에 따라 영어·한글 칸 중 하나를 고른다
async function copyLyrics(role) {
  const sing = isManual() ? (lyState.sing === 'ko' ? 'ko' : 'en') : verSing(curVer());
  const lang = role === 'sung' ? sing : sing === 'ko' ? 'en' : 'ko';
  let text;
  if (isManual()) {
    text = lyState.manual[lang].trim();
    if (!text) return flash(lang === 'ko' ? '한글 가사를 입력해 주세요.' : '영어 가사를 입력해 주세요.', 'warn');
  } else {
    const v = curVer();
    if (!v) return;
    text = verText(v, lang);
  }
  if (await copyText(text)) flash(role === 'sung' ? 'Suno용 가사를 복사했습니다.' : lang === 'ko' ? '한글 뜻을 복사했습니다.' : '영어 뜻을 복사했습니다.', 'ok');
}

function saveToSongs() {
  if (isManual()) {
    const { title, en, ko } = lyState.manual;
    if (!title.trim()) return flash('제목을 입력해 주세요.', 'warn');
    if (!(lyState.sing === 'ko' ? ko : en).trim()) return flash(lyState.sing === 'ko' ? '한글 가사를 입력해 주세요.' : '영어 가사를 입력해 주세요.', 'warn');
    // 직접 쓴 가사는 길이를 알 수 없어 재생시간은 비워 둔다(Suno에서 만든 뒤 채우면 됨)
    openSong(null, {
      titleEn: title.trim(), titleKo: title.trim(), lyricsEn: en.trim(), lyricsKo: ko.trim(),
      style: ly.style.value.trim(), bpm: ly.bpm.value ? String(ly.bpm.value) : '',
      genre: sbSongGenre(), vocalGender: sbVocalGender(), // Style Builder 4번 장르·10번 보컬
    });
    return flash('보관함 추가 창을 열었습니다. 제목(KO)·활용 유형을 확인하고 저장하세요.', 'ok');
  }
  const v = curVer();
  if (!v) return;
  const title = ly.title.value.trim();
  if (!title) return flash('제목을 정해 주세요.', 'warn');
  const bars = totalBars(v.plan);
  const sec = Math.round(bars * 240 / v.bpm);
  openSong(null, {
    titleEn: title, titleKo: title, lyricsEn: verText(v, 'en'), lyricsKo: verText(v, 'ko'),
    style: v.style, bpm: String(v.bpm), duration: `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`,
    genre: sbSongGenre(), vocalGender: sbVocalGender(), // Style Builder 4번 장르·10번 보컬
  });
  flash('보관함 추가 창을 열었습니다. 제목(KO)·활용 유형을 확인하고 저장하세요.', 'ok');
}

/* ---------------- 연결 ---------------- */
fillLengths();
ly.style.value = lyState.style;
ly.bpm.value = lyState.bpm || sb.bpm;
ly.theme.value = lyState.theme;
ly.themeKo.value = lyState.themeKo;
ly.styleKo.value = lyState.styleKo;
ly.style.oninput = () => { lyState.style = ly.style.value; ly.styleSrc.textContent = '직접 수정함'; saveLy(); };
ly.len.onchange = () => { lyState.len = +ly.len.value; saveLy(); renderPlan(); };
ly.bpm.onchange = () => { lyState.bpm = Math.max(60, Math.min(180, Math.round(+ly.bpm.value) || 120)); ly.bpm.value = lyState.bpm; saveLy(); renderPlan(); };
ly.theme.oninput = () => { lyState.theme = ly.theme.value; saveLy(); };
ly.themeKo.oninput = () => { lyState.themeKo = ly.themeKo.value; saveLy(); };
ly.styleKo.oninput = () => { lyState.styleKo = ly.styleKo.value; saveLy(); };
// Style Builder [곡 분석 불러오기]가 웹에서 찾은 원곡의 리듬·분위기 설명을 주제·메모에 넣을 때 쓴다
// 곡 분석 원곡 정보 → 주제·메모(KO)에 '주제/리듬/분위기: …', (EN)에 'Theme/Rhythm/Mood: …'.
// 직접 적어 둔 메모는 지우지 않고, 이전 곡에서 자동으로 넣은 줄만 새 설명으로 바꾼다
function setLyricsTheme(descKo, descEn = '') {
  const put = (el, desc, re) => {
    const mine = el.value.split('\n').filter((l) => !re.test(l)).join('\n').trim();
    el.value = [mine, desc].filter(Boolean).join('\n').slice(0, 600);
  };
  put(ly.themeKo, descKo, /^(주제|리듬|분위기): /);
  put(ly.theme, descEn, /^(Theme|Rhythm|Mood): /);
  lyState.themeKo = ly.themeKo.value;
  lyState.theme = ly.theme.value;
  saveLy();
}
// [Style Builder에서 가져오기]: 스타일·BPM·곡 길이와 함께 Theme의 영어 문장(':' 줄)을 주제·메모에 넣는다
ly.stylePull.onclick = () => {
  pullStyle();
  const en = conceptParts();
  const ko = concept.split('\n').map((l) => l.trim()).filter((l) => l && HANGUL.test(l));
  if ((!en.length && !ko.length) || !(styleOut.prose || styleOut.list || '').trim()) return; // 스타일이 없으면 pullStyle의 안내를 그대로 보인다
  // Theme의 영어 문장은 주제·메모(EN), 한글 줄은 (KO)로
  ly.theme.value = lyState.theme = en.map((p) => `${p}.`).join('\n').slice(0, 600);
  ly.themeKo.value = lyState.themeKo = ko.join('\n').slice(0, 600);
  saveLy();
  flash('스타일·BPM과 함께 Theme을 주제·메모(EN·KO)에 넣었습니다.', 'ok');
};
$('#ly-bpm-sync').onclick = () => { ly.bpm.value = lyState.bpm = sb.bpm; saveLy(); renderPlan(); };
ly.gen.onclick = generateLyrics;
$('#ly-prev').onclick = () => { lyState.cur--; saveLy(); renderLyrics(); };
$('#ly-next').onclick = () => { lyState.cur++; saveLy(); renderLyrics(); };
ly.title.oninput = () => { const v = curVer(); if (v) { v.title = ly.title.value; saveLy(); } };
[['aiEn', 'en'], ['aiKo', 'ko']].forEach(([el, lang]) => {
  ly[el].oninput = () => {
    const v = curVer();
    if (!v) return;
    v.text = { en: verText(v, 'en'), ko: verText(v, 'ko'), [lang]: ly[el].value };
    saveLy();
    if (lang === 'en') { checkBanned(); renderStruct(ly.structure, structFromText(ly.aiEn.value)); } // 태그를 고치면 구조도 바로
  };
});
$('#ly-copy-en').onclick = () => copyLyrics('sung');
$('#ly-copy-ko').onclick = () => copyLyrics('meaning');
ly.sing.value = lyState.sing === 'en' ? 'en' : 'ko';
ly.sing.onchange = () => { lyState.sing = ly.sing.value; lyState.singSet = true; saveLy(); if (isManual()) { renderManualFoot(); checkBanned(); } };
$('#ly-save').onclick = saveToSongs;
ly.mode.onclick = (e) => {
  const b = e.target.closest('[data-mode]');
  if (!b || b.dataset.mode === lyState.mode) return;
  lyState.mode = b.dataset.mode;
  saveLy();
  renderMode();
};
ly.mTitle.value = lyState.manual.title;
ly.mEn.value = lyState.manual.en;
ly.mKo.value = lyState.manual.ko;
[['mTitle', 'title'], ['mEn', 'en'], ['mKo', 'ko']].forEach(([el, key]) => {
  ly[el].oninput = () => { lyState.manual[key] = ly[el].value; saveLy(); if (key !== 'title') { renderManualFoot(); checkBanned(); } };
});
// 금지 표현 추가(Enter)·기본 목록으로
$('#ly-banned-input').onkeydown = (e) => {
  if (e.key !== 'Enter' || e.isComposing) return;
  e.preventDefault();
  const t = e.target.value.trim().replace(/\s+/g, ' ').toLowerCase();
  if (!t) return;
  if (banned.includes(t)) return flash('이미 있는 표현입니다.', 'warn');
  banned.push(t);
  e.target.value = '';
  saveBanned();
  renderBanned();
  checkBanned();
};
$('#ly-banned-reset').onclick = () => {
  if (!confirm('금지 표현을 처음 목록으로 되돌릴까요? 직접 더한 표현은 사라집니다.')) return;
  banned = BANNED_DEFAULT.slice();
  saveBanned();
  renderBanned();
  checkBanned();
};
renderBanned();
// 탭을 처음 열 때 스타일이 비어 있으면 Style Builder 결과를 가져온다
// 스타일 칸이 비어 있으면 탭을 열 때 Style Builder 스타일을 자동으로 가져온다. [초기화]로 비운 뒤에는 버튼을 누를 때까지 가져오지 않는다
const autoPull = () => { if (!ly.style.value.trim() && !lyState.cleared) pullStyle(true); };
$('#tab-lyrics').addEventListener('click', () => { autoPull(); renderPlan(); });
autoPull();
// [초기화]: 스타일·곡 길이·BPM·주제·메모를 처음 상태로(만든 가사 버전·직접 입력 내용은 그대로)
// [초기화]: 스타일·곡 길이·BPM·주제·메모와 제목·영어 가사·한글 가사(AI로 만든 버전 모두 + 직접 입력)를 처음 상태로
$('#ly-reset').onclick = () => {
  const m = lyState.manual;
  const n = lyState.versions.length;
  const has = ly.style.value.trim() || ly.theme.value.trim() || ly.themeKo.value.trim() || n || m.title.trim() || m.en.trim() || m.ko.trim();
  if (has && !confirm(`스타일·곡 길이·BPM·주제·메모와 제목·영어 가사·한글 가사${n ? `(AI로 만든 ${n}개 버전 포함)` : ''}를 모두 지울까요?`)) return;
  Object.assign(lyState, { style: '', len: 0, bpm: 0, theme: '', cleared: true, versions: [], cur: -1, manual: { title: '', en: '', ko: '' } });
  ly.style.value = ly.theme.value = ly.bpm.value = ly.len.value = ly.styleKo.value = ly.themeKo.value = '';
  lyState.styleKo = lyState.themeKo = '';
  lyState.story = { moment: '', event: '', hidden: '', say: '', end: '' };
  document.querySelectorAll('[data-story]').forEach((el) => { el.value = ''; });
  ly.mTitle.value = ly.mEn.value = ly.mKo.value = '';
  ly.styleSrc.textContent = '';
  saveLy();
  renderPlan();
  renderMode(); // 결과 칸·버전 표시·하단 버튼을 비운 상태로
  flash('스타일·곡 길이·BPM·주제·메모와 제목·영어 가사·한글 가사를 초기화했습니다.', 'ok');
};
// 스타일·제목·영어 가사·한글 가사 옆 복사 아이콘: 그 칸의 내용을 그대로 복사한다
document.querySelectorAll('[data-ly-copy]').forEach((b) => {
  b.onclick = async (e) => {
    e.preventDefault(); // 라벨 안에 있어 눌렀을 때 입력칸으로 초점이 옮겨 가지 않게
    const field = document.getElementById(b.dataset.lyCopy);
    const text = field.value.trim();
    const name = b.getAttribute('aria-label').replace(/ 복사$/, '');
    if (!text) return flash(`${name}이(가) 비어 있습니다.`, 'warn');
    if (await copyText(text)) flash(`${name}을(를) 복사했습니다.`, 'ok');
  };
});
$('#ly-ref').onchange = (e) => { lyState.refOn = e.target.checked; saveLy(); renderLyForm(); };
document.querySelectorAll('[data-story]').forEach((el) => {
  el.value = lyState.story[el.dataset.story] ?? '';
  el.oninput = () => { lyState.story[el.dataset.story] = el.value; saveLy(); };
});
$('#ly-speaker').onchange = (e) => { lyState.speaker = e.target.value; saveLy(); };
$('#ly-message').oninput = (e) => { lyState.message = e.target.value; saveLy(); };
// [Claude용 요청 복사]: 팝업에 요청 내용을 보여 주고(고칠 수 있음) 복사 아이콘으로 복사
$('#ly-claude').onclick = () => {
  if (!ly.style.value.trim() && !ly.themeKo.value.trim() && !ly.theme.value.trim()) return flash('스타일이나 주제를 먼저 채워 주세요.', 'warn');
  $('#ly-claude-text').value = claudePrompt();
  $('#ly-claude-dialog').showModal();
  $('#ly-claude-text').scrollTop = 0;
};
$('#ly-claude-close').onclick = () => $('#ly-claude-dialog').close();
$('#ly-claude-copy').onclick = async () => {
  if (!(await copyText($('#ly-claude-text').value))) return;
  const b = $('#ly-claude-copy');
  b.classList.add('done');
  setTimeout(() => b.classList.remove('done'), 1200);
  flash('작사 요청을 복사했어요. [Claude 열기]로 새 대화를 열어 붙여넣으세요.', 'ok');
};
// 품질 검증 항목: ×로 빼고, Enter로 더하고, 기본 목록으로
function renderChecks() {
  $('#ly-checks-n').textContent = `(${lyState.checks.length})`;
  $('#ly-checks-chips').replaceChildren(...lyState.checks.map((q, i) => {
    const c = Object.assign(document.createElement('span'), { className: 'sb-chip-wrap' });
    const t = Object.assign(document.createElement('span'), { className: 'sb-chip', textContent: q });
    t.setAttribute('aria-pressed', 'false');
    const del = Object.assign(document.createElement('button'), { type: 'button', className: 'sb-chip-del', textContent: '×', title: '이 항목 빼기' });
    del.onclick = () => { lyState.checks.splice(i, 1); saveLy(); renderChecks(); };
    c.append(t, del);
    return c;
  }));
}
$('#ly-checks-input').onkeydown = (e) => {
  if (e.key !== 'Enter' || e.isComposing) return;
  e.preventDefault();
  let t = e.target.value.trim().replace(/\s+/g, ' ');
  if (!t) return;
  if (!/[?？]$/.test(t)) t += '?';
  if (lyState.checks.includes(t)) return flash('이미 있는 항목입니다.', 'warn');
  if (lyState.checks.length >= 20) return flash('품질 검증 항목은 20개까지 넣을 수 있어요.', 'warn');
  lyState.checks.push(t);
  e.target.value = '';
  saveLy();
  renderChecks();
};
$('#ly-checks-reset').onclick = () => {
  if (!confirm('품질 검증 항목을 기본 8개로 되돌릴까요? 직접 더한 항목은 사라집니다.')) return;
  lyState.checks = CHECKS_DEFAULT.slice();
  saveLy();
  renderChecks();
};
renderChecks();
$('#tab-lyrics').addEventListener('click', renderLyForm);
renderLyForm();
renderPlan();
renderMode();
