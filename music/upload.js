/* 곡 업로드 → 분석 → 믹서에 조합 적용 */

const ANALYSIS_SCRIPTS = [
  'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.19.2/dist/ort.min.js',
  'https://cdn.jsdelivr.net/npm/essentia.js@0.1.3/dist/essentia-wasm.web.js',
  'https://cdn.jsdelivr.net/npm/essentia.js@0.1.3/dist/essentia.js-core.umd.js',
  'analyzer.js?v=20261118a',
];

const up = {
  panel: $('#panel-upload'), drop: $('#drop'), file: $('#file'), progress: $('#progress'), result: $('#result'),
};
let libsP, busy = false, lastAudioUrl = null, last = null;

// 분석 라이브러리는 3MB 가까이 되므로 곡을 처음 올릴 때만 불러온다
function loadLibs() {
  return (libsP ??= ANALYSIS_SCRIPTS.reduce(
    (p, src) => p.then(() => new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = src;
      s.onload = resolve;
      s.onerror = () => reject(new Error(`스크립트를 불러오지 못했습니다: ${src}`));
      document.body.append(s);
    })),
    Promise.resolve()
  ).catch((e) => { libsP = null; throw e; }));
}

function showProgress(ratio, label) {
  up.progress.hidden = false;
  $('.bar i', up.progress).style.transform = `scaleX(${ratio})`;
  $('span', up.progress).textContent = `${label}… ${Math.round(ratio * 100)}%`;
}

// partial: 곡 일부(90초 녹음)라 곡 전체 흐름을 보는 항목은 판단하지 않는다. source: 결과 칸에 보여 줄 출처(링크·녹음)
async function handleFile(file, { partial = false, source = '' } = {}) {
  if (!file) return;
  if (busy) return flash('지금 곡을 분석하고 있습니다. 끝난 뒤에 다시 올려 주세요.', 'warn');
  if (!/^audio\//.test(file.type) && !/\.(mp3|wav|m4a|flac|ogg|aac)$/i.test(file.name)) {
    flash('오디오 파일만 올릴 수 있습니다.', 'warn');
    return;
  }
  busy = true;
  up.drop.classList.add('busy');
  up.result.hidden = true;
  // 분석에 실패하면 되돌릴 수 있게 지금 조합을 기억해 둔다
  const prev = {
    ids: INSTRUMENTS.filter((d) => state[d.id] && isOn(state[d.id])).map((d) => d.id),
    bpm: +el.bpm.value, prog: HARMONY.prog, shift: HARMONY.shift, preset: currentPreset,
  };
  // 새 곡을 고르면 이전 곡으로 만든 조합·원곡 재생·코드 진행을 초기화한다.
  // 분석이 10초 넘게 메인 스레드를 쓰므로, 그동안 이전 조합이 계속 돌면 이전 곡 비트가 끊기며 남아 들린다.
  clearAll();
  document.querySelectorAll('audio').forEach((a) => a.pause());
  if (started) applyHarmony(DEFAULT_PROG, 0);
  try {
    // 브라우저 자동재생 정책 때문에 사용자 동작(파일 선택) 직후에 오디오를 깨워 둔다
    await initAudio();
    showProgress(0.01, '분석 도구 불러오는 중');
    await loadLibs();
    const res = await Analyzer.analyze(file, showProgress);
    Object.assign(res, { partial, source, bpmBase: res.bpm, bpmFix: '' });
    // 느린 곡을 두 배 템포로 잡은 것 같으면 절반으로(결과 화면의 [½]·[×2]로 되돌릴 수 있음)
    if (Analyzer.slowTempoFix(res)) Object.assign(res, { bpm: Math.round(res.bpm / 2), bpmFix: 'auto' });
    const mix = Analyzer.toMixer(res, MAX_ACTIVE);
    const semis = Analyzer.keyShift(res.key, res.scale);
    last = { res, mix, semis, intro: Analyzer.introPick(res), file }; // file: 원곡 멜로디 추출에 다시 쓴다
    deriveFromBpm();
    // 분석 장르가 기존 세부 장르에 없으면 추천 조합·Style Builder에 새 장르로 추가한다
    const newGenre = genreFromAnalysis(last);
    if (addCustomGenre(newGenre)) flash(`새 장르 '${newGenre.name}'을(를) 추천 조합·Style Builder의 ${newGenre.cat} 탭에 추가했습니다.`, 'ok');
    if (lastAudioUrl) URL.revokeObjectURL(lastAudioUrl);
    lastAudioUrl = URL.createObjectURL(file);
    renderResult();
    if (webInfo) { webInfo.kept = false; renderWeb(); } // ②의 원곡 정보는 유지하고, ③은 새 분석 기준으로 다시 고르게
    up.progress.hidden = true;
    markPreset(null);
    if (mix.picks.length) await applyCombo(mix.picks.map((p) => p.id), res.bpm, semis);
    else flash('곡에서 믹서에 있는 악기와 비슷한 소리를 찾지 못했습니다. 다른 곡으로 다시 시도해 보세요.', 'warn');
  } catch (err) {
    console.error(err);
    up.progress.hidden = true;
    // 실패하면 이전 화면과 조합으로 되돌린다(이전 분석 결과가 있으면 그 결과를 다시 보여 줌)
    if (last) renderResult();
    else up.panel.classList.remove('has-result');
    if (prev.ids.length) {
      applyCombo(prev.ids, prev.bpm, prev.shift, prev.prog);
      markPreset(prev.preset);
    }
    flash(/decode|Unable to decode|EncodingError/i.test(String(err))
      ? '이 파일 형식은 브라우저에서 읽을 수 없습니다. MP3나 WAV로 바꿔서 올려 주세요.'
      : '분석하지 못했습니다. 네트워크 연결을 확인하고 다시 시도해 주세요.', 'error');
  } finally {
    busy = false;
    up.drop.classList.remove('busy');
    up.file.value = '';
  }
}

const pct = (v) => `${Math.round(v * 100)}%`;
const fmtTime = (sec) => { const t = Math.round(sec); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; }; // 119.6초 → 2:00 (1:60 아님)
const genreLabel = (g) => g.replace('---', ' · ');
const esc = (t) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// 가사 구조(추정): 곡의 반복·소리 변화로 나눈 구간을 Intro → Verse 1 → … 칩으로. 칩에 마우스를 올리면 시간과 마디 수
const fmtT = (t) => `${Math.floor(t / 60)}:${String(Math.round(t % 60)).padStart(2, '0')}`;
function structHtml(res) {
  if (res.partial) return '<span class="muted">곡 일부를 녹음해서 판단하지 않았습니다</span>';
  const secs = Analyzer.songStructure(res);
  if (!secs.length) return '<span class="muted">구간을 나눌 만큼 뚜렷한 변화를 찾지 못했습니다</span>';
  return `<div class="ly-struct" id="r-struct">${secs.map((s, i) => `${i ? '<span class="arr">→</span>' : ''}<span class="sec${/Chorus/.test(s.name) && !/Pre/.test(s.name) ? ' chorus' : ''}${/Intro|Outro|Interlude/.test(s.name) ? ' inst' : ''}" title="${s.name} · ${fmtT(s.start)}–${fmtT(s.end)} · ${s.bars}마디">${structShort(s.name)}</span>`).join('')}</div>`;
}

function renderResult() {
  const { res, mix, semis, intro, feel, hints } = last;
  // 추정한 선택값 칩(한글 이름, 말풍선에 출력 영어)
  const optChips = (key, vals) => vals.map((v) => `<span class="chip" title="추정 · 출력: ${v}">${OPTION_KO[key][v] ?? v}</span>`).join('')
    || '<span class="muted">추정할 근거가 없습니다</span>';
  const bpmNote = res.bpmFix ? `<small>(분석값 ${res.bpmBase} → ${res.bpmFix === 'auto' ? '느린 곡으로 보고 ½ 자동 보정' : '직접 보정'})</small>`
    : Math.round(res.bpmRaw) !== res.bpm ? `<small>(분석값 ${Math.round(res.bpmRaw)} → 범위에 맞춤)</small>` : '';
  const canScale = (f) => res.bpm * f >= 60 && res.bpm * f <= 180; // 믹서 BPM 범위
  const bpmBtns = `<span class="bpm-fix"><button class="ghost" id="r-half" title="두 배로 잡혔을 때(느린 곡): 절반으로" ${canScale(0.5) ? '' : 'disabled'}>½</button><button class="ghost" id="r-double" title="절반으로 잡혔을 때(빠른 곡): 두 배로" ${canScale(2) ? '' : 'disabled'}>×2</button></span>`;
  const keyNote = semis === 0 ? '(기본 키 그대로)' : `(기본 키에서 ${semis > 0 ? '+' : ''}${semis}반음)`;
  const genres = res.genres.slice(0, 3).map(([g, v]) => `<span class="chip">${esc(genreLabel(g))} <em>${pct(v)}</em></span>`).join('');
  const detected = mix.detected.map((d) => `<span class="chip ${d.unsupported ? 'off' : ''}" title="${d.unsupported ? '믹서에 없는 악기' : ''}">${d.ko} <em>${pct(d.score)}</em></span>`).join('')
    || '<span class="muted">뚜렷하게 인식된 악기가 없습니다</span>';
  const picked = mix.picks.map((p) => {
    const d = byId[p.id];
    return `<span class="chip on" style="--c:${catById[d.cat].color}">${d.ko}</span>`;
  }).join('') || '<span class="muted">없음</span>';
  const unsupported = mix.detected.filter((d) => d.unsupported).map((d) => d.ko);

  up.result.innerHTML = `
    <div class="r-left">
      <div class="r-name">
        <div><b>${esc(res.name)}</b><small>${fmtTime(res.duration)} · ${res.source ? `${esc(res.source)} · ` : ''}${res.partial ? '녹음한 부분 분석' : '가운데 구간 분석'}</small></div>
        <button class="ghost" id="r-pick">다른 곡 선택</button>
      </div>
      <audio controls src="${lastAudioUrl}" title="원곡을 재생하면 믹서는 멈춥니다"></audio>
      <div class="r-stats"><b>${res.bpm}</b> BPM ${bpmBtns} ${bpmNote} · <b>${res.key} ${res.scale === 'minor' ? 'minor' : 'major'}</b> <small>${keyNote}</small></div>
      <button class="primary" id="r-apply" title="분석한 악기·BPM·코드 진행으로 되돌려 다시 재생">이 조합 다시 켜기</button>
    </div>
    <div class="r-mid">
      <section class="r-grp"><h4 class="r-grp-h">곡 성격</h4>
      <div class="r-row"><span class="r-label">장르</span><div class="chips">${genres}</div></div>
      <div class="r-row"><span class="r-label">리듬</span><div class="chips">${optChips('feel', feel)}${last.web?.rhythm?.length ? webMark : ''}</div></div>
      <div class="r-row"><span class="r-label">분위기</span><div class="chips">${optChips('mood', hints.mood)}${optChips('energy', [hints.energy])}${last.web?.mood?.length || last.web?.energy ? webMark : ''}</div></div>
      <div class="r-row"><span class="r-label">편곡</span><div class="chips">${optChips('arr', hints.arr)}${hints.outro ? optChips('outro', [hints.outro]) : ''}</div></div>
      <div class="r-row"><span class="r-label">사운드</span><div class="chips">${optChips('mix', hints.mix)}</div></div>
      </section>
      <section class="r-grp"><h4 class="r-grp-h">곡 구조 <small class="muted">추정</small>${!res.partial && Analyzer.songStructure(res).length ? '<button class="ghost sd-mini" id="r-lyr-btn" title="원곡 가사를 붙여넣으면 가사 구조에 맞춰 구간별로 나눠 보여 줍니다">가사</button>' : ''}</h4>
      <div class="r-row"><span class="r-label">가사 구조</span>${structHtml(res)}</div>
      <div class="r-row"><span class="r-label">노래 흐름</span><div class="r-deliv" id="r-deliv"></div></div>
      </section>
      <section class="r-grp"><h4 class="r-grp-h">원곡 멜로디</h4>
      <div class="r-row"><span class="r-label">구간 멜로디</span><div class="r-mel" id="r-mel"></div></div>
      </section>
      <section class="r-grp"><h4 class="r-grp-h">악기</h4>
      <div class="r-row"><span class="r-label">인식된 악기</span><div class="chips">${detected}</div></div>
      <div class="r-row"><span class="r-label">켜진 악기</span><div class="chips">${picked}</div></div>
      <div class="r-row"><span class="r-label">도입부 악기</span><div class="chips">${
        intro?.drumFill ? `<span class="chip on" style="--c:${catById.drums.color}" title="앞 6초의 드럼 점수가 높아 드럼 필로 시작하는 곡으로 봤습니다">드럼 필</span>${
          intro.bass ? `<span class="chip on" style="--c:${catById[byId[intro.bass].cat].color}" title="앞 6초에 베이스도 두드러집니다">${byId[intro.bass].ko}</span>` : ''}`
        : intro ? `<span class="chip on" style="--c:${catById[byId[intro.id].cat].color}" title="앞 6초에서 가장 두드러진 악기">${byId[intro.id].ko}</span>`
        : '<span class="muted">뚜렷한 악기가 없습니다</span>'}</div></div>
      ${unsupported.length ? `<p class="muted r-note">${unsupported.join(', ')}은(는) 믹서에 없는 악기라 제외했습니다.</p>` : ''}
      </section>
      <p class="muted r-note">분석으로 추정한 값입니다.${res.partial ? ' 곡 일부를 녹음해서 페이드아웃·브레이크다운·점점 고조는 판단하지 않았습니다.' : ''} Suno 스타일은 Suno Style Builder 탭의 [곡 분석 불러오기]로 이 값을 가져와 보컬·Theme과 함께 만듭니다(가사 구조는 8번, 노래 흐름은 가사 태그에 들어갑니다).</p>
    </div>`;
  up.result.hidden = false;
  // ② 원곡 정보는 처음부터 ①과 함께 보인다. 이미 찾은 웹 결과가 있으면 ③ 선택 상태를 새 결과에 맞춰 다시 그린다
  if (webInfo && !si.out.hidden) renderWeb();
  // 결과가 있으면 큰 파일 선택 칸은 숨기고 '다른 곡 선택' 버튼으로 대신한다(세로 공간 확보)
  up.panel.classList.add('has-result');
  // 결과가 나오면 가져오기 칸(탭·링크·녹음)은 접고 [다른 곡 분석]으로 다시 연다 — 결과가 화면 위쪽에 오게
  up.panel.classList.remove('src-open');
  $('#r-pick').onclick = () => up.file.click();
  $('#r-apply').onclick = () => markPreset(null) || applyCombo(mix.picks.map((p) => p.id), res.bpm, semis);
  $('#r-half').onclick = () => scaleBpm(0.5);
  $('#r-double').onclick = () => scaleBpm(2);
  // 원곡과 믹서가 겹쳐 들리지 않게 한쪽만 재생
  $('audio', up.result).onplay = () => { stopTransport(); melPreviewStop(); };
  renderMelodyRow();
  renderDelivery();
  const lb = $('#r-lyr-btn');
  if (lb) lb.onclick = openLyrDialog;
  renderStructFromLyrics(); // 원곡 가사를 넣어 두었으면 가사 구조도 그 기준으로
}

/* ---------------- 가사 구조별 가사 (팝업) ----------------
 * 곡 분석은 노랫말을 알아낼 수 없어, 원곡 가사를 붙여넣으면 분석한 가사 구조(노래 흐름이 있으면 그 설명도)에 맞춰
 * [Verse 1 – 8 Bars: …] 태그 아래로 나눠 보여 준다. 붙여넣은 가사는 곡 파일 이름별로 이 브라우저에 기억한다 */
const LYR_INST = /^(Intro|Outro|Interlude|Instrumental)/i;
const lyrKey = () => `music.origLyrics.${last.file?.name ?? 'song'}`;
const lyrOutKey = () => `music.origLyricsOut.${last.file?.name ?? 'song'}`;
const lsGet = (k) => { try { return localStorage.getItem(k) ?? ''; } catch { return ''; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch { /* 저장소를 못 쓰면 이번 화면에서만 */ } };

// 노래로 부르는 음절 수(대략): 한글은 글자 수, 영어는 단어마다 모음 묶음 수
const sylCount = (l) => (l.match(/[\uAC00-\uD7A3]/g) ?? []).length
  + (l.match(/[A-Za-z]+/g) ?? []).reduce((n, w) => n + Math.max(1, (w.toLowerCase().replace(/e$/, '').match(/[aeiouy]+/g) ?? []).length), 0);

// 구조별 가사 글 → [{ name, lines }] ([Instrumental]·[End]는 건너뛴다)
// 구조별 가사 글 → [{ name, bars, lines }] — 태그 순서 그대로(가사 없는 태그는 연주 구간). [Instrumental]·[End]는 지시라 건너뛴다
function parseLyrOut(text) {
  const out = [];
  let cur = null;
  text.split(/\r?\n/).forEach((raw) => {
    const l = raw.trim();
    const m = l.match(/^\[([^\]–:]+?)(?:\s*[–-]\s*(\d+)\s*Bars?)?(?:\s*:[^\]]*)?\]$/i);
    if (m) {
      const name = m[1].trim();
      if (/^(Instrumental|End)$/i.test(name)) { if (/^End$/i.test(name)) cur = null; return; }
      cur = { name, bars: m[2] ? +m[2] : 0, lines: [] };
      out.push(cur);
    } else if (l && cur) cur.lines.push(l);
  });
  return out;
}

// 구간 역할(벌스·프리코러스·후렴·브리지…). 이름이 달라도(Chorus 1, Final Chorus A) 역할로 짝을 맞춘다
const secRole = (n) => (/pre-?chorus/i.test(n) ? 'pre' : /chorus|hook|refrain/i.test(n) ? 'chorus' : /verse/i.test(n) ? 'verse'
  : /bridge/i.test(n) ? 'bridge' : /outro/i.test(n) ? 'outro' : /intro/i.test(n) ? 'intro' : /interlude|instrumental|break|solo/i.test(n) ? 'inter' : 'other');
// targets 각 구간에 src(곡 분석 구간)의 같은 역할 구간을 순서대로 짝짓는다. 'Final·Last'는 그 역할의 마지막, 남으면 마지막 것을 되풀이
function alignByRole(targets, src) {
  const pools = {};
  src.forEach((s) => (pools[secRole(s.name)] ??= []).push(s));
  const used = {};
  return targets.map((t) => {
    const p = pools[secRole(t.name)];
    if (!p?.length) return null;
    if (/final|last/i.test(t.name)) return p.at(-1);
    const i = (used[secRole(t.name)] = (used[secRole(t.name)] ?? -1) + 1);
    return p[Math.min(i, p.length - 1)];
  });
}

// 원곡 가사로 정한 가사 구조: 구조별 가사 글의 태그 순서·이름·마디 그대로, 가사 구간엔 줄 수·줄별 음절 수·글을 붙인다.
// 곡 분석과 구간 수·이름이 달라도(예: 후렴이 두 종류) 원곡 가사 태그를 따른다. 원곡 가사를 넣지 않았으면 null
function origLyricSecs() {
  if (!last?.res || last.res.partial) return null;
  const text = lsGet(lyrOutKey());
  if (!text.trim()) return null;
  const parsed = parseLyrOut(text);
  if (!parsed.some((p) => p.lines.length)) return null;
  const analysis = lyrSections();
  const bpl = last.res.bpm < 90 ? 1 : 2;
  const pair = alignByRole(parsed, analysis); // 노래 흐름 설명은 역할이 같은 곡 분석 구간에서 이어받는다
  return parsed.map((p, pi) => {
    const a = analysis.find((s) => s.name === p.name) ?? pair[pi];
    // 마디 수: 태그에 적힌 값 → 없으면 가사 줄 수로(한 줄 = 느린 곡 1마디·그 밖 2마디) → 연주 구간은 곡 분석 값
    return { name: p.name, bars: p.bars || (p.lines.length ? p.lines.length * bpl : a?.bars || 4), ...(a?.en ? { ko: a.ko, en: a.en } : {}),
      ...(p.lines.length ? { lines: p.lines.length, syl: p.lines.map(sylCount), text: p.lines.join('\n') } : {}) };
  });
}

// 팝업에서 가사가 바뀌면 Style Builder 8번 곡 분석 구조(있을 때)에 바로 반영해 가사 생성이 같은 형태를 따르게 한다
function syncOrigLyrics() {
  if (typeof attachOrigLyrics === 'function') attachOrigLyrics();
  renderStructFromLyrics();
  renderDelivery();
}

// 곡 구조의 '가사 구조'와 팝업 위쪽 구조: 원곡 가사(구조별 가사)를 넣었으면 그 구조, 없으면 곡 분석 구조
function renderStructFromLyrics() {
  const orig = origLyricSecs();
  const secs = orig ?? lyrSections();
  const box = $('#r-struct');
  if (box) {
    box.innerHTML = secs.map((s, i) => `${i ? '<span class="arr">→</span>' : ''}<span class="sec${/Chorus/.test(s.name) && !/Pre/.test(s.name) ? ' chorus' : ''}${(orig ? !s.lines : LYR_INST.test(s.name)) ? ' inst' : ''}" title="${esc(s.name)} · ${s.bars}마디${s.lines ? ` · ${s.lines}줄` : ''}${!orig && s.start != null ? ` · ${fmtT(s.start)}–${fmtT(s.end)}` : ''}">${esc(structShort(s.name))}</span>`).join('')
      + (orig ? ' <small class="muted">(원곡 가사 기준)</small>' : '');
  }
  const head = $('#lyr-struct');
  if (head) head.textContent = secs.map((s) => `${s.name} ${s.bars}마디`).join(' → ') + (orig ? ' (원곡 가사 기준)' : '');
}

// 붙여넣은 가사 → 노래 구간별 줄 묶음. 문단 수가 노래 구간 수와 같으면 문단 그대로, 다르면 마디 수 비율로 줄을 나눈다
function splitLyrics(raw, secs, bpm) {
  const vocal0 = secs.filter((s) => !LYR_INST.test(s.name));
  const tagged = splitByTags(raw);
  if (tagged && vocal0.length) {
    // 원곡 가사에 [Verse 1]·[Pre Chorus] 같은 태그가 있으면 태그 이름으로 곡 분석 구간과 짝을 맞춘다(한 태그 안의 여러 문단은 한 구간)
    const norm = (n) => n.toLowerCase().replace(/[^a-z]/g, '').replace(/^(final|last)/, '');
    let ti = 0, miss = 0;
    let groups = vocal0.map((s) => {
      let j = ti;
      while (j < tagged.length && norm(tagged[j].name) !== norm(s.name)) j++;
      if (j >= tagged.length) { miss++; return []; }
      ti = j + 1;
      return tagged[j].lines;
    });
    // 이름이 안 맞아도 개수가 같으면 순서대로
    if (miss && tagged.length === vocal0.length) { groups = tagged.map((t) => t.lines); miss = 0; }
    return { groups, how: `원곡 가사의 구간 태그 ${tagged.length}개를 곡 분석 구간 ${vocal0.length}개에 이름으로 맞췄어요.${miss ? ` 짝을 못 찾은 구간 ${miss}개는 비워 두었어요.` : ''}` };
  }
  // [Verse]·(후렴) 같은 태그 줄과 # 제목 줄은 문단 구분으로만 쓴다
  const text = raw.split(/\r?\n/).map((l) => l.trim()).map((l) => (/^\[.*\]$|^\(.*\)$|^#/.test(l) ? '' : l)).join('\n');
  const paras = text.split(/\n\s*\n+/).map((p) => p.split('\n').filter(Boolean)).filter((p) => p.length);
  const vocal = secs.filter((s) => !LYR_INST.test(s.name));
  if (!paras.length || !vocal.length) return { groups: [], how: '' };
  if (paras.length === vocal.length) return { groups: paras, how: `문단 ${paras.length}개가 노래 구간 ${vocal.length}개와 같아 문단 그대로 나눴어요.` };
  const rep = splitByRepeats(paras, vocal);
  if (rep) return { groups: rep, how: `태그가 없어 똑같이 반복되는 문단을 후렴·프리코러스로 보고 나눴어요(문단 ${paras.length}개 → 구간 ${vocal.length}개). 오른쪽에서 확인해 주세요.` };
  const flat = paras.flat();
  const bpl = bpm < 90 ? 1 : 2;
  const want = vocal.map((s) => Math.max(1, s.bars / bpl));
  const total = want.reduce((a, b) => a + b, 0);
  let acc = 0, prev = 0;
  const groups = want.map((w) => {
    acc += w;
    const end = Math.round((acc / total) * flat.length);
    const g = flat.slice(prev, end);
    prev = end;
    return g;
  });
  return { groups, how: `문단 수(${paras.length})가 노래 구간 수(${vocal.length})와 달라 마디 수 비율로 줄을 나눴어요. 오른쪽에서 직접 고칠 수 있어요.` };
}

// 태그 없는 가사(멜론 등): 똑같이 반복되는 문단을 후렴·프리코러스로 본다.
// 벌스·브리지는 반복되지 않는 문단을 이어서 모두, 후렴·프리코러스는 문단 하나, 마지막 구간은 남은 문단 전부.
// 구간이 비거나 문단이 모자라면 null(마디 비율로 나눈다)
function splitByRepeats(paras, vocal) {
  const key = (p) => p.join('\n');
  const cnt = new Map();
  paras.forEach((p) => cnt.set(key(p), (cnt.get(key(p)) ?? 0) + 1));
  const rep = paras.map((p) => cnt.get(key(p)) > 1);
  if (!rep.some(Boolean)) return null;
  const groups = [];
  let i = 0;
  for (let k = 0; k < vocal.length; k++) {
    if (k === vocal.length - 1) { groups.push(paras.slice(i).flat()); i = paras.length; break; }
    if (/Chorus/i.test(vocal[k].name)) { groups.push(paras[i] ? paras[i++] : []); continue; }
    const g = [];
    while (i < paras.length && !rep[i]) g.push(...paras[i++]);
    if (!g.length && i < paras.length) g.push(...paras[i++]);
    groups.push(g);
  }
  return groups.every((g) => g.length) ? groups : null;
}

// [태그]로 나뉜 가사 → [{ name, lines }]. 태그가 없으면 null. 인트로·간주 태그 아래 줄은 버린다
function splitByTags(raw) {
  const tagRe = /^\[([^\]]+)\]$/;
  const lines = raw.split(/\r?\n/).map((l) => l.trim());
  if (!lines.some((l) => tagRe.test(l))) return null;
  const out = [];
  let cur = null;
  lines.forEach((l) => {
    const m = l.match(tagRe);
    if (m) {
      const name = m[1].split(/[:–]/)[0].trim();
      if (LYR_INST.test(name) || /^End$/i.test(name)) { cur = null; return; }
      cur = { name, lines: [] };
      out.push(cur);
    } else if (l && cur && !/^#/.test(l)) cur.lines.push(l);
  });
  return out.length ? out : null;
}

function lyrSections() {
  return last.res.partial ? [] : (last.delivery ?? Analyzer.songStructure(last.res));
}

function renderLyrOut() {
  const secs = lyrSections();
  const raw = $('#lyr-src').value;
  // 원곡 가사에 [Verse 1] 같은 태그가 있으면 그 태그를 가사 구조로 쓴다(곡 분석과 구간 수가 달라도). 연주 구간 태그가 없으면 곡 분석의 앞뒤 연주 구간을 붙인다
  const tagged = parseLyrOut(raw.split(/\r?\n/).filter((l) => !/^\s*#/.test(l)).join('\n'));
  if (tagged.some((t) => t.lines.length)) {
    const bpl = last.res.bpm < 90 ? 1 : 2;
    const vi = secs.map((s) => !LYR_INST.test(s.name));
    const lead = tagged[0].lines.length ? secs.slice(0, Math.max(0, vi.indexOf(true))) : [];
    const trail = tagged.at(-1).lines.length && vi.lastIndexOf(true) >= 0 ? secs.slice(vi.lastIndexOf(true) + 1) : [];
    const out = [];
    const put = (name, bars, lines, en) => {
      out.push(`[${name} – ${bars} Bars${en ? `: ${en}` : ''}]`, ...(lines.length ? lines : ['[Instrumental]']), '');
    };
    lead.forEach((s) => put(s.name, s.bars, [], s.en));
    tagged.forEach((t) => {
      const a = secs.find((s) => s.name === t.name);
      put(t.name, t.bars || (t.lines.length ? Math.max(1, t.lines.length * bpl) : a?.bars || 4), t.lines, a?.en);
    });
    trail.forEach((s) => put(s.name, s.bars, [], s.en));
    out.push('[End]');
    $('#lyr-out').value = out.join('\n');
    lsSet(lyrOutKey(), $('#lyr-out').value);
    const n = tagged.filter((t) => t.lines.length).length;
    const na = secs.filter((s) => !LYR_INST.test(s.name)).length;
    $('#lyr-how').textContent = `원곡 가사의 태그대로 가사 구조를 정했어요(가사 구간 ${n}개${n !== na ? ` · 곡 분석은 ${na}개` : ''}). 마디 수는 가사 한 줄 = ${bpl}마디로 계산했어요.`;
    return;
  }
  const { groups, how } = splitLyrics(raw, secs, last.res.bpm);
  let vi = 0;
  const out = [];
  secs.forEach((s) => {
    out.push(`[${s.name} – ${s.bars} Bars${s.en ? `: ${s.en}` : ''}]`);
    if (LYR_INST.test(s.name)) out.push('[Instrumental]');
    else {
      const g = groups[vi++] ?? [];
      out.push(...(g.length ? g : ['']));
    }
    out.push('');
  });
  out.push('[End]');
  $('#lyr-out').value = out.join('\n');
  lsSet(lyrOutKey(), raw.trim() ? $('#lyr-out').value : '');
  $('#lyr-how').textContent = raw.trim() ? how : '왼쪽에 원곡 가사를 붙여넣으면 구간별로 나눠 줍니다. 빈 줄로 문단을 나눠 두면 더 정확해요.';
}

/* 멜론에서 원곡 가사 가져오기(허브 /api/music/melon). 팝업을 열 때 가사가 비어 있으면 자동으로 찾는다 */
async function melonApi(body) {
  const r = await fetch('/api/music/melon', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const d = await r.json().catch(() => null);
  if (!r.ok || !d) throw new Error(d?.error || ([404, 405, 501].includes(r.status) ? 'NO_SERVER' : `HTTP ${r.status}`));
  return d;
}
// 검색어: ② 원곡 정보에 적은 제목·가수, 없으면 파일 이름(확장자·앞 번호 뺀 것)
const lyrQuery = () => {
  const t = si.title.value.trim();
  if (t) return `${t} ${si.artist.value.trim()}`.trim();
  return (last.file?.name ?? '').replace(/\.[^.]+$/, '').replace(/^\d+[.\s_-]*/, '').trim();
};
const lyrStatus = (t) => { $('#lyr-find-status').textContent = t; };
function fillMelon(pick) {
  if (!pick) return lyrStatus('멜론에서 곡을 찾지 못했어요. 검색어(제목 가수)를 바꿔 보세요.');
  if (!pick.lyrics) return lyrStatus(`"${pick.title}"은(는) 멜론에 가사가 없어요(성인 인증 곡 등).`);
  $('#lyr-src').value = pick.lyrics;
  $('#lyr-src').dispatchEvent(new Event('input'));
  lyrStatus(`멜론: ${pick.title} – ${pick.artist} 가사를 넣었어요.`);
}
async function findMelon(body) {
  const btn = $('#lyr-melon');
  btn.disabled = true;
  lyrStatus('멜론에서 찾는 중…');
  try {
    const d = await melonApi(body);
    if (d.songs) {
      const sel = $('#lyr-pick');
      sel.innerHTML = d.songs.map((s) => `<option value="${s.id}">${esc(s.title)} – ${esc(s.artist)}</option>`).join('');
      sel.hidden = d.songs.length < 2;
    }
    fillMelon(d.pick);
  } catch (e) {
    lyrStatus(e.message === 'NO_SERVER' ? '멜론 검색은 허브가 있는 배포 사이트에서만 돼요. 가사를 직접 붙여넣어 주세요.' : e.message);
  } finally {
    btn.disabled = false;
  }
}
$('#lyr-melon').onclick = () => {
  const q = $('#lyr-q').value.trim();
  if (!q) { $('#lyr-q').focus(); return lyrStatus('제목(과 가수)을 입력해 주세요.'); }
  findMelon({ q });
};
$('#lyr-q').onkeydown = (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); $('#lyr-melon').click(); } };
$('#lyr-pick').onchange = () => findMelon({ songId: $('#lyr-pick').value });

function openLyrDialog() {
  const dlg = $('#lyr-dialog');
  $('#lyr-src').value = lsGet(lyrKey());
  $('#lyr-q').value = lyrQuery();
  $('#lyr-pick').hidden = true;
  lyrStatus('');
  renderStructFromLyrics();
  // 저장된 구조별 가사(직접 붙여넣거나 고친 것 포함)가 있으면 그대로 보여 준다.
  // 왼쪽 원곡 가사로 다시 만들면 직접 고친 내용을 덮어쓰므로, 다시 만드는 건 왼쪽을 고칠 때만
  const saved = lsGet(lyrOutKey());
  if (saved.trim()) {
    $('#lyr-out').value = saved;
    $('#lyr-how').textContent = '저장된 구조별 가사예요. 오른쪽을 고치면 바로 반영되고, 왼쪽 원곡 가사를 고치면 다시 나눠요.';
  } else renderLyrOut();
  dlg.showModal();
  // 넣어 둔 가사가 없으면(왼쪽·오른쪽 모두) 멜론에서 자동으로 찾는다
  if (!$('#lyr-src').value.trim() && !saved.trim() && $('#lyr-q').value) $('#lyr-melon').click();
}

$('#lyr-src').oninput = () => {
  lsSet(lyrKey(), $('#lyr-src').value);
  renderLyrOut();
  syncOrigLyrics();
};
$('#lyr-out').oninput = () => {
  lsSet(lyrOutKey(), $('#lyr-out').value);
  syncOrigLyrics();
};
$('#lyr-close').onclick = () => $('#lyr-dialog').close();
$('#lyr-copy').onclick = async () => {
  const text = $('#lyr-out').value;
  if (!text.trim()) return;
  if (await copyText(text)) {
    flash('구조별 가사를 복사했습니다.', 'ok');
    $('#lyr-copy').classList.add('done');
    setTimeout(() => $('#lyr-copy').classList.remove('done'), 1200);
  }
};

/* ---------------- 구간별 노래 흐름 ----------------
 * 곡 전체 음높이를 따라가(약 30~40초) 구간마다 어떻게 부르는지(담담하게·서서히 상승·고음 폭발·하강 멜로디 등)를 보여 준다.
 * 결과(last.delivery)는 [곡 분석 불러오기] 때 8번 구조와 함께 넘어가 가사 태그 [Verse 1 – 8 Bars: …]와 가사 생성 지시에 쓰인다 */
function renderDelivery() {
  const box = $('#r-deliv');
  if (!box) return;
  if (last.res.partial) { box.innerHTML = '<span class="muted">곡 일부를 녹음해서 판단하지 않았습니다</span>'; return; }
  const d = last.delivery;
  if (!d) {
    box.innerHTML = `<div class="r-mel-bar"><button class="ghost" id="r-deliv-go">구간별 노래 흐름 분석</button>
      <small class="muted" id="r-deliv-status">곡 전체 멜로디를 따라가 구간마다 어떻게 부르는지 정리합니다(약 30~40초)</small></div>`;
    $('#r-deliv-go').onclick = async () => {
      const btn = $('#r-deliv-go');
      btn.disabled = true;
      $('#r-deliv-status').textContent = '곡 전체 멜로디를 따라가는 중… (약 30~40초)';
      try {
        const secs = Analyzer.songStructure(last.res);
        if (!secs.length) throw new Error('가사 구조를 찾지 못했습니다');
        // 곡 전체 음높이: 원곡 멜로디 '곡 전체'에서 이미 땄으면 그대로(서로 다시 쓴다)
        const track = last.track ?? (last.track = await Analyzer.pitchTrack(last.file, 0, last.res.duration));
        const sad = last.res.scale === 'minor' || (last.hints?.mood ?? []).some((m) => ['melancholic', 'emotional', 'yearning', 'lonely', 'wistful', 'poignant', 'bittersweet', 'dreamy'].includes(m));
        last.delivery = Analyzer.sectionDelivery(last.res, secs, track, sad);
        syncOrigLyrics(); // 가사 구조(Style Builder 8번)의 노래 흐름 설명도 채우고 목록을 다시 그린다
      } catch (e) {
        console.error(e);
        btn.disabled = false;
        $('#r-deliv-status').textContent = `분석하지 못했습니다: ${e.message}`;
      }
    };
    return;
  }
  // 원곡 가사로 정한 구조가 있으면 그 가사 구간 이름으로 보여 준다(설명은 역할이 같은 곡 분석 구간에서)
  // 가사 구조와 같은 구간·순서(연주 구간 포함)로 보여 준다
  const orig = origLyricSecs();
  if (orig?.some((s) => s.lines)) {
    const pair = alignByRole(orig, d);
    const rows = orig.map((s, i) => ({ name: s.name, inst: !s.lines, ko: pair[i]?.ko ?? (s.lines ? '—' : '연주'), en: pair[i]?.en ?? '' }));
    box.innerHTML = `<ol class="r-deliv-list">${rows.map((x) => `<li><span class="sec${/Chorus/.test(x.name) && !/Pre/.test(x.name) ? ' chorus' : ''}${x.inst ? ' inst' : ''}">${esc(x.name)}</span>
      <span class="r-deliv-ko">${x.ko}</span><small class="muted" title="Suno 가사 태그에 들어가는 영어 설명">${x.en}</small></li>`).join('')}</ol>
      <small class="muted">원곡 가사 구조 기준 — 설명은 역할(벌스·후렴 등)이 같은 곡 분석 구간에서 가져왔어요</small>`;
    return;
  }
  box.innerHTML = `<ol class="r-deliv-list">${d.map((x) => `<li><span class="sec${/Chorus/.test(x.name) && !/Pre/.test(x.name) ? ' chorus' : ''}${/^(Intro|Outro|Interlude)/.test(x.name) ? ' inst' : ''}">${x.name}</span>
      <span class="r-deliv-ko">${x.ko}</span><small class="muted" title="Suno 가사 태그에 들어가는 영어 설명">${x.en}</small></li>`).join('')}</ol>`;
}

/* ---------------- 원곡 멜로디 추출 ----------------
 * 구간(가사 구조 추정에서 고름, 기본은 곡 전체)의 가장 두드러진 선율(보통 보컬)을 Analyzer.extractMelody로 음표로 뽑는다.
 * 음표 그림(가로: 16분음표 칸, 세로: 음높이)으로 보여 주고, [▶ 추출 멜로디]·[▶ 원곡 같은 구간]으로 귀로 비교한다.
 * 추출 멜로디는 믹서 반주 없이 혼자 재생한다(믹서의 기본 코드 진행은 원곡 코드와 달라 부딪친다) */
const MEL_MAX_SEC = 30; // 한 번에 뽑는 길이(길면 오래 걸림: 30초에 약 7초)
let melPrev = null; // 재생 중인 추출 멜로디 { synth, timer }
function melPreviewStop() {
  if (!melPrev) return;
  clearTimeout(melPrev.timer);
  try { melPrev.synth.releaseAll(); melPrev.synth.dispose(); } catch {}
  melPrev = null;
  const b = $('#r-mel-play');
  if (b) b.textContent = '▶ 추출 멜로디';
}
function melSections() {
  const secs = last.res.partial ? [] : Analyzer.songStructure(last.res);
  const sing = secs.filter((s) => !/^(Intro|Outro|Interlude|Instrumental|Post-Chorus)/.test(s.name));
  // 구조를 못 찾았으면 곡 가운데 30초
  if (!sing.length) {
    const mid = Math.max(0, last.res.duration / 2 - MEL_MAX_SEC / 2);
    return [{ name: '곡 가운데', start: mid, end: Math.min(last.res.duration, mid + MEL_MAX_SEC) }];
  }
  // 곡 전체: 맨 앞에 둔다(길어서 약 40~50초. 노래 흐름 분석을 해 두었으면 그 결과를 써서 바로)
  return [{ name: '곡 전체', start: 0, end: last.res.duration, full: true }, ...sing];
}
// 음표 그림(SVG): 가장 낮은 음~높은 음을 세로로, 16분음표 칸을 가로로
function melRollSvg(m) {
  const notes = m.notes;
  if (!notes.length) return '<span class="muted">뚜렷한 선율을 찾지 못했습니다</span>';
  const lo = Math.min(...notes.map((n) => n.midi)) - 1, hi = Math.max(...notes.map((n) => n.midi)) + 1;
  const steps = Math.max(...notes.map((n) => n.s0 + n.len)) + 1;
  // 길면(곡 전체) 16분음표 한 칸에 3px로 넓게 그리고 옆으로 밀어 본다
  const W = Math.max(760, steps * 3), H = Math.min(150, Math.max(70, (hi - lo + 1) * 6)), cw = W / steps, rh = H / (hi - lo + 1);
  const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  const bars = [];
  for (let s = 0; s <= steps; s += 16) bars.push(`<line x1="${s * cw}" y1="0" x2="${s * cw}" y2="${H}" class="bar"/>`);
  const rects = notes.map((n) => `<rect x="${n.s0 * cw}" y="${(hi - n.midi) * rh}" width="${Math.max(2, n.len * cw - 1)}" height="${Math.max(3, rh - 1)}" rx="1.5"><title>${NAMES[n.midi % 12]}${Math.floor(n.midi / 12) - 1}</title></rect>`);
  return `<div class="mel-roll-wrap"><svg class="mel-roll" viewBox="0 0 ${W} ${H}" style="${W > 760 ? `width:${W}px;max-width:none` : ''}" preserveAspectRatio="none" role="img" aria-label="추출한 멜로디 음표">${bars.join('')}${rects.join('')}</svg></div>`
    + `<small class="muted">${notes.length}음 · ${NAMES[lo % 12]}${Math.floor(lo / 12) - 1}~${NAMES[hi % 12]}${Math.floor(hi / 12) - 1} · 세로줄은 마디</small>`;
}
function renderMelodyRow() {
  const box = $('#r-mel');
  if (!box) return;
  const secs = melSections();
  const pick = last.melSec ?? 0; // 기본은 곡 전체(맨 앞 항목)
  const opts = secs.map((s, i) => `<option value="${i}"${i === pick ? ' selected' : ''}>${s.name} (${fmtT(s.start)}–${fmtT(s.full ? s.end : Math.min(s.end, s.start + MEL_MAX_SEC))})</option>`).join('');
  const m = last.melody;
  box.innerHTML = `<div class="r-mel-bar">
      <select id="r-mel-sec" aria-label="멜로디를 뽑을 구간">${opts}</select>
      <button class="ghost" id="r-mel-go">${m ? '다시 추출' : '원곡 멜로디 추출'}</button>
      ${m ? `<button class="ghost" id="r-mel-play">▶ 추출 멜로디</button><button class="ghost" id="r-mel-orig">▶ 원곡 ${m.name}</button>
        <button class="ghost" id="r-mel-wav" title="추출 멜로디를 피아노 비슷한 소리로 녹음한 WAV(Suno Upload Audio → Cover용)">WAV 저장</button>
        <label class="r-mel-opt" title="첫 음 바로 앞부터 마지막 음 뒤까지만 저장합니다(앞쪽 인트로·끝의 무음을 뺌)"><input type="checkbox" id="r-mel-trim"${wavOpt.trim ? ' checked' : ''}> 앞뒤 무음 자르기</label>
        <label class="r-mel-opt" title="멜로디 아래에 작은 4박 클릭을 깔아 Suno가 템포를 잡게 합니다(마디 첫 박은 조금 크게)"><input type="checkbox" id="r-mel-click"${wavOpt.click ? ' checked' : ''}> 박자 클릭 넣기</label>
        <button class="ghost" id="r-mel-mid" title="음표 데이터(MIDI) — GarageBand·FL Studio 등에서 고치거나 악기를 바꿀 때">MIDI 저장</button>` : ''}
      <small class="muted" id="r-mel-status">${m ? `${m.name} ${fmtT(m.start)}–${fmtT(m.start + m.dur)}에서 뽑은 멜로디` : '구간을 고르면 그 구간의 보컬 등 가장 두드러진 선율을 음표로 뽑습니다(30초에 약 7초)'}</small>
    </div>${m ? `${melRollSvg(m)}<small class="r-mel-note">⚠ 다른 사람 곡에서 뽑은 멜로디로 새 곡을 만들면 가사·편곡이 달라도 멜로디 표절이 되고, Suno 약관도 권리가 없는 오디오 업로드를 금지합니다. Suno 업로드는 직접 만든 곡에만 쓰세요.</small>` : ''}`;
  $('#r-mel-sec').onchange = (e) => { last.melSec = +e.target.value; melPreviewStop(); $('audio', up.result)?.pause(); $('#r-mel-go').click(); };
  $('#r-mel-go').onclick = async () => {
    const sec = secs[+$('#r-mel-sec').value];
    last.melSec = +$('#r-mel-sec').value;
    const btn = $('#r-mel-go');
    btn.disabled = true;
    // 추출하는 동안에는 이전 구간 멜로디를 재생하지 못하게 한다
    ['#r-mel-play', '#r-mel-orig'].forEach((id) => { const b = $(id); if (b) b.disabled = true; });
    $('#r-mel-status').textContent = `${sec.name} 멜로디 추출 중…`;
    try {
      if (sec.full && !last.track) {
        $('#r-mel-status').textContent = '곡 전체 멜로디 추출 중… (약 40~50초)';
        last.track = await Analyzer.pitchTrack(last.file, 0, last.res.duration); // 노래 흐름 분석도 이걸 다시 쓴다
      }
      last.melody = await Analyzer.extractMelody(last.file, sec.start, sec.full ? sec.end - sec.start : Math.min(MEL_MAX_SEC, sec.end - sec.start), last.res.bpm, last.track);
      last.melody.name = sec.name;
      renderMelodyRow();
    } catch (e) {
      console.error(e);
      btn.disabled = false;
      $('#r-mel-status').textContent = `추출하지 못했습니다: ${e.message}`;
    }
  };
  if (!m) return;
  // ▶ 추출 멜로디: 믹서를 멈추고 부드러운 소리로 한 번 재생
  $('#r-mel-play').onclick = async () => {
    if (melPrev) return melPreviewStop();
    await initAudio();
    stopTransport();
    $('audio', up.result)?.pause();
    const synth = new Tone.PolySynth(Tone.Synth, { oscillator: { type: 'triangle' }, envelope: { attack: 0.02, decay: 0.2, sustain: 0.6, release: 0.3 } }).connect(master);
    synth.volume.value = -4;
    const t0 = Tone.now() + 0.1;
    m.notes.forEach((n) => synth.triggerAttackRelease(Tone.Frequency(n.midi, 'midi').toFrequency(), n.len * m.step * 0.95, t0 + n.s0 * m.step, 0.8));
    const total = Math.max(...m.notes.map((n) => n.s0 + n.len)) * m.step;
    melPrev = { synth, timer: setTimeout(melPreviewStop, (total + 0.6) * 1000) };
    $('#r-mel-play').textContent = '■ 멈춤';
  };
  $('#r-mel-wav').onclick = () => saveMelodyWav(m);
  $('#r-mel-trim').onchange = (e) => { wavOpt.trim = e.target.checked; saveWavOpt(); };
  $('#r-mel-click').onchange = (e) => { wavOpt.click = e.target.checked; saveWavOpt(); };
  $('#r-mel-mid').onclick = () => saveMelodyMidi(m);
  // ▶ 원곡 같은 구간: 원곡 플레이어를 그 구간 시작으로 옮겨 재생하고 구간이 끝나면 멈춘다
  $('#r-mel-orig').onclick = () => {
    melPreviewStop();
    const audio = $('audio', up.result);
    audio.currentTime = m.start;
    audio.play();
    const end = m.start + m.dur;
    const stopAt = () => { if (audio.currentTime >= end) { audio.pause(); audio.removeEventListener('timeupdate', stopAt); } };
    audio.addEventListener('timeupdate', stopAt);
  };
}

// BPM에 따라 달라지는 추정(리듬의 '드라이빙', 에너지)을 다시 계산한다
function deriveFromBpm() {
  last.feel = Analyzer.rhythmFeels(last.res);
  last.hints = Analyzer.styleHints(last.res, last.mix);
  applyWebOverride();
}

// 분석 BPM이 두 배·절반으로 잡혔을 때 고친다: 결과 화면·믹서 속도·Suno Style이 함께 바뀐다
function scaleBpm(f) {
  const { res } = last;
  const bpm = Math.round(res.bpm * f);
  if (bpm < 60 || bpm > 180) return flash('믹서가 지원하는 60~180 BPM을 벗어나 바꿀 수 없습니다.', 'warn');
  res.bpm = bpm;
  res.bpmFix = bpm === res.bpmBase ? '' : 'manual';
  deriveFromBpm();
  renderResult();
  setBpm(bpm);
  flash(`BPM을 ${bpm}으로 바꿨습니다.`, 'ok');
}

up.file.onchange = () => { const f = up.file.files[0]; if (f) songInfoFromFile(f); handleFile(f); };
$('#panel-upload').addEventListener('dragenter', () => {
  const btn = $('#panel-upload .pdesc');
  if (btn.getAttribute('aria-expanded') !== 'true') setPanelOpen(btn, true);
});
// 끌어다 놓기는 패널 전체에서 받는다(결과가 있어 큰 칸이 숨겨져도 동작)
['dragenter', 'dragover'].forEach((t) => up.panel.addEventListener(t, (e) => { e.preventDefault(); up.panel.classList.add('over'); }));
['dragleave', 'drop'].forEach((t) => up.panel.addEventListener(t, (e) => {
  e.preventDefault();
  if (t === 'drop' || !up.panel.contains(e.relatedTarget)) up.panel.classList.remove('over');
}));
up.panel.addEventListener('drop', (e) => { const f = e.dataTransfer.files[0]; if (f) { showSrc('file'); songInfoFromFile(f); } handleFile(f); });

/* ---------------- 링크로 분석 ----------------
 * 링크 하나로 두 가지를 처리한다:
 *  - 음원 파일(받아 보니 audio)이면 받아서 파일과 똑같이 분석
 *  - 유튜브·스트리밍·웹페이지처럼 음원을 받을 수 없으면(받기는 각 서비스 약관이 금지) 제목만 가져오고,
 *    그 곡을 새 탭에서 재생하며 녹음(90초 / 곡 끝까지)해서 분석하도록 녹음 칸을 펼친다 */
const STREAM_SITE = /(^|\.)(youtube\.com|youtu\.be|spotify\.com|soundcloud\.com|music\.apple\.com|melon\.com|genie\.co\.kr|vibe\.naver\.com)$/i;
const streamBox = $('#stream-box');

function showStream(url) {
  streamBox.hidden = false;
  $('#stream-open').href = url.href;
  const can = !!(navigator.mediaDevices?.getDisplayMedia && window.MediaRecorder);
  $('#stream-unsupported').hidden = can;
  $('#rec-start').disabled = !can;
  songInfoFromLink(url.href);
  $('#stream-open').focus();
}

async function analyzeUrl(raw) {
  let url;
  try { url = new URL(raw.trim()); } catch { return flash('링크 형식이 올바르지 않습니다. https://로 시작하는 주소를 넣어 주세요.', 'warn'); }
  if (busy || rec) return flash('지금 다른 곡을 분석하거나 녹음하고 있습니다. 끝난 뒤에 다시 시도해 주세요.', 'warn');
  streamBox.hidden = true;
  if (STREAM_SITE.test(url.hostname)) {
    flash('스트리밍 링크는 음원을 받을 수 없어 곡을 재생하며 녹음해서 분석합니다. [새 탭에서 열기] 후 녹음 버튼을 눌러 주세요.', 'warn');
    return showStream(url);
  }
  initAudio().catch(() => {}); // 받는 동안 클릭(사용자 동작)이 만료되기 전에 오디오를 깨워 둔다
  showProgress(0.01, '링크에서 받는 중');
  let blob = null;
  try {
    const r = await fetch(url);
    if (r.ok) blob = await r.blob();
  } catch (err) {
    console.warn(err); // 사이트가 막아 둔 경우(CORS 등) — 녹음으로 넘긴다
  }
  up.progress.hidden = true;
  if (!blob || /^text\//.test(blob.type) || /json|xml/.test(blob.type)) {
    flash('이 링크에서 음원 파일을 받을 수 없어 재생하며 녹음해서 분석합니다. [새 탭에서 열기] 후 녹음 버튼을 눌러 주세요.', 'warn');
    return showStream(url);
  }
  const name = decodeURIComponent(url.pathname.split('/').pop() || '') || url.hostname;
  songInfoFromFile(new File([blob], name));
  // 서버가 형식을 알려 주지 않으면(octet-stream 등) 디코딩 단계에서 실제 형식을 판단한다
  await handleFile(new File([blob], name, { type: /^audio\//.test(blob.type) ? blob.type : 'audio/mpeg' }), { source: '링크' });
}

// ① 곡 분석 초기화: 분석 결과·원곡·링크 입력·녹음 칸을 지우고 파일 선택 화면과 믹서를 처음 상태로.
// ② 원곡 정보(제목·가수·웹 정보)는 따로 [초기화]가 있어 여기서는 그대로 둔다
$('#upload-reset').onclick = () => {
  if (busy || rec) return flash('지금 분석하거나 녹음하는 중입니다. 끝난 뒤(또는 녹음 [취소] 후)에 초기화해 주세요.', 'warn');
  if (last && !confirm('분석 결과와 켜 둔 악기를 지울까요?')) return;
  up.panel.classList.remove('src-open');
  resetMixer();
  last = null;
  if (lastAudioUrl) URL.revokeObjectURL(lastAudioUrl);
  lastAudioUrl = null;
  up.result.replaceChildren();
  up.result.hidden = true;
  up.progress.hidden = true;
  up.panel.classList.remove('has-result');
  $('#url-input').value = '';
  streamBox.hidden = true;
  // ②는 그대로 두되, 반영할 분석 결과가 없어졌으니 ③ 선택 칸을 새 상태로 다시 그린다
  if (webInfo && !si.out.hidden) renderWeb();
  flash('곡 분석을 초기화했습니다. 새 곡을 선택해 주세요.', 'ok');
};

// ② 원곡 정보 초기화: 제목·가수·웹에서 찾은 정보를 지운다. ③에서 웹 정보로 바꿔 둔 분석값은 소리 분석 값으로 되돌린다
$('#song-reset').onclick = () => {
  const has = si.title.value || si.artist.value || webInfo;
  if (has && !confirm('제목·가수와 웹에서 찾은 정보를 지울까요?')) return;
  if (last?.web) {
    delete last.web;
    deriveFromBpm();
    renderResult();
  }
  songInfoSeq++; // 진행 중이던 링크 제목 조회가 다시 채우지 않게
  setSongInfo('', '', '');
  flash('원곡 정보를 초기화했습니다.', 'ok');
};

$('#url-form').onsubmit = (e) => { e.preventDefault(); analyzeUrl($('#url-input').value); };

/* ---------------- 재생 중인 소리 녹음 ----------------
 * 다른 탭에서 재생하는 곡의 소리를 녹음해서 분석한다(화면 공유의 '탭 오디오 공유'). 녹음은 분석에만 쓰고 저장·전송하지 않는다.
 * 90초 녹음은 곡 일부라 곡 전체 흐름(페이드아웃·브레이크다운·점점 고조)은 판단하지 않는다. */
const REC_SECONDS = 90;
const REC_MAX = 360;      // '곡 끝까지'도 6분이면 멈춘다
const REC_QUIET_DB = -50; // 이보다 작으면 소리가 없는 것으로 본다
let rec = null;

async function startRecording(full) {
  if (busy || rec) return flash('지금 다른 곡을 분석하거나 녹음하고 있습니다. 끝난 뒤에 다시 시도해 주세요.', 'warn');
  if (!navigator.mediaDevices?.getDisplayMedia || !window.MediaRecorder) {
    return flash('이 브라우저는 소리 녹음을 지원하지 않습니다. 데스크톱 Chrome이나 Edge에서 이용해 주세요.', 'warn');
  }
  initAudio().catch(() => {});
  let stream;
  try {
    // 크롬은 소리만 공유할 수 없어 화면도 함께 받지만, 녹음에는 소리만 쓴다
    stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true, selfBrowserSurface: 'exclude', systemAudio: 'include' });
  } catch (e) {
    // 공유 창에서 [취소]한 경우도 NotAllowedError라 구분이 어렵다 → 이유와 함께 안내해 '눌러도 아무 일 없음'처럼 보이지 않게
    console.warn('getDisplayMedia', e);
    return flash(e?.name === 'NotAllowedError'
      ? '녹음을 시작하지 못했습니다. 공유 창에서 [취소]했거나 브라우저가 화면 공유를 막았습니다. 다시 눌러 곡이 재생되는 탭을 고르고 "탭 오디오도 공유"를 켜 주세요.'
      : `녹음을 시작하지 못했습니다(${e?.name || e}). 데스크톱 Chrome·Edge 최신 버전에서 시도해 주세요.`, 'warn');
  }
  const tracks = stream.getAudioTracks();
  if (!tracks.length) {
    stream.getTracks().forEach((t) => t.stop());
    return flash('소리가 공유되지 않았습니다. 공유 창에서 곡이 재생되는 탭을 고르고 "탭 오디오도 공유"를 켜 주세요.', 'warn');
  }
  const audio = new MediaStream(tracks);
  const ctx = new AudioContext();
  const meter = ctx.createAnalyser();
  meter.fftSize = 2048;
  ctx.createMediaStreamSource(audio).connect(meter);
  const recorder = new MediaRecorder(audio);
  rec = { stream, recorder, ctx, meter, full, chunks: [], t0: performance.now(), heard: 0, quietSince: 0, cancel: false };
  recorder.ondataavailable = (e) => { if (e.data.size) rec?.chunks.push(e.data); };
  recorder.onstop = finishRecording;
  tracks[0].onended = () => stopRecording(); // 브라우저의 [공유 중지]
  recorder.start(1000);
  rec.timer = setInterval(tickRecording, 250);
  setRecButtons(full);
  tickRecording();
}

// 녹음 방식 토글(곡 끝까지 / 앞부분 90초): 누르면 바로 선택이 바뀌고 기억한다. 녹음은 [● 녹음 시작]으로 한다
let recFull = true;
try { recFull = localStorage.getItem('music.rec.mode') !== 'part'; } catch {}
function renderRecMode() {
  document.querySelectorAll('#rec-mode [data-rec]').forEach((b) => b.setAttribute('aria-checked', String((b.dataset.rec === 'full') === recFull)));
}
// 녹음 중에는 시작 버튼을 빨간 '● 녹음 중'으로 바꾸고 방식 토글을 잠근다. 끝나면 원래대로
function setRecButtons(recording) {
  const b = $('#rec-start');
  b.textContent = recording !== undefined ? '● 녹음 중' : '● 녹음 시작';
  b.classList.toggle('recording', recording !== undefined);
  b.disabled = recording !== undefined;
  document.querySelectorAll('#rec-mode [data-rec]').forEach((x) => { x.disabled = recording !== undefined; });
}

function tickRecording() {
  const sec = (performance.now() - rec.t0) / 1000;
  const buf = new Float32Array(rec.meter.fftSize);
  rec.meter.getFloatTimeDomainData(buf);
  const db = 10 * Math.log10(buf.reduce((s, v) => s + v * v, 0) / buf.length + 1e-12);
  if (db > REC_QUIET_DB) { rec.heard += 0.25; rec.quietSince = 0; } else if (!rec.quietSince) rec.quietSince = sec;
  const limit = rec.full ? REC_MAX : REC_SECONDS;
  // 끝까지 녹음: 소리가 60초 넘게 난 뒤 8초 동안 조용하면 곡이 끝난 것으로 본다.
  // 예전 기준(30초 뒤 4초)은 곡 중간의 조용한 구간·유튜브 버퍼링·일시정지에서도 멈춰 90초쯤에 끝나 버렸다
  const ended = rec.full && rec.heard >= 60 && rec.quietSince && sec - rec.quietSince >= 8;
  if (ended) rec.endedBySilence = true;
  if (sec >= limit || ended) return stopRecording();
  const box = $('#rec-status');
  box.hidden = false;
  $('.bar i', box).style.transform = `scaleX(${rec.full ? 0 : sec / limit})`;
  $('.bar', box).hidden = rec.full; // 곡 길이를 모르면 진행 바 대신 경과 시간만
  $('span', box).textContent = sec >= 5 && rec.heard < 1 ? `녹음 중 ${fmtTime(sec)} · 소리가 들리지 않습니다. 다른 탭에서 곡을 재생해 주세요`
    : rec.full ? `녹음 중 ${fmtTime(sec)} · 곡이 끝나면 자동으로 멈춥니다` : `녹음 중 ${fmtTime(sec)} / ${fmtTime(limit)}`;
}

function stopRecording(cancel = false) {
  if (!rec || rec.recorder.state === 'inactive') return;
  rec.cancel = cancel;
  clearInterval(rec.timer);
  rec.recorder.stop(); // 마지막 조각을 넘긴 뒤 onstop → finishRecording
  rec.stream.getTracks().forEach((t) => t.stop());
  rec.ctx.close();
}

function finishRecording() {
  const { chunks, recorder, full, cancel, heard, endedBySilence } = rec;
  rec = null;
  $('#rec-status').hidden = true;
  setRecButtons();
  if (cancel) return;
  if (endedBySilence) flash('8초 동안 소리가 없어 곡이 끝난 것으로 보고 녹음을 멈췄습니다. 곡 중간이었다면 다시 녹음해 주세요.', 'ok');
  if (heard < 10) return flash('녹음된 소리가 10초도 되지 않아 분석하지 않았습니다. 곡을 재생하면서 다시 녹음해 주세요.', 'warn');
  const type = recorder.mimeType || 'audio/webm';
  const now = new Date();
  const name = `녹음 ${now.getHours()}:${String(now.getMinutes()).padStart(2, '0')}.webm`;
  handleFile(new File(chunks, name, { type }), { partial: !full, source: full ? '녹음(곡 전체)' : '녹음(앞부분)' });
}

$('#rec-mode').onclick = (e) => {
  const b = e.target.closest('[data-rec]');
  if (!b || b.disabled) return;
  recFull = b.dataset.rec === 'full';
  try { localStorage.setItem('music.rec.mode', recFull ? 'full' : 'part'); } catch {}
  renderRecMode();
};
renderRecMode();
$('#rec-start').onclick = () => startRecording(recFull);
$('#rec-stop').onclick = () => stopRecording();
$('#rec-cancel').onclick = () => stopRecording(true);

/* ---------------- 분석 방법 탭: [파일][링크] (녹음은 링크 탭 안에서) ---------------- */
function showSrc(src) {
  document.querySelectorAll('#src-tabs [data-src]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.src === src)));
  document.querySelectorAll('#panel-upload .src-pane').forEach((p) => { p.hidden = p.dataset.pane !== src; });
  try { localStorage.setItem('music.upload.src', src); } catch {}
}
$('#src-tabs').onclick = (e) => { const b = e.target.closest('[data-src]'); if (b) showSrc(b.dataset.src); };
try { const s = localStorage.getItem('music.upload.src'); if (['file', 'link'].includes(s)) showSrc(s); } catch {}

/* ---------------- 곡 정보(제목·가수) ----------------
 * 웹 검색에 쓴다. 파일 → MP3 태그(ID3)나 파일 이름, 유튜브 링크 → 영상 제목에서 자동으로 채우고 직접 고칠 수 있다 */
const si = { title: $('#song-title'), artist: $('#song-artist'), src: $('#song-info-src'), find: $('#web-find'), out: $('#web-result') };
const webMark = '<small class="muted" title="웹에서 찾은 원곡 정보로 바꾼 값">· 웹 정보</small>';
let webInfo = null;

function setSongInfo(title, artist, src) {
  webInfo = null; // 다른 곡이 되면 이전 곡의 웹 정보는 쓰지 않는다
  si.title.value = title;
  si.artist.value = artist;
  si.src.textContent = src;
  si.out.hidden = true;
  si.out.replaceChildren();
}
// "가수 - 제목" 꼴이면 나눈다. 대괄호 꼬리표(방송·공식 MV 등)와 " | " 뒤는 뺀다
function splitTitle(raw) {
  let t = raw.replace(/\.[a-z0-9]{2,4}$/i, '').replace(/_+/g, ' ').split(/\s[|｜]\s/)[0];
  t = t.replace(/\[[^\]]*\]|【[^】]*】/g, '')
    .replace(/\((?:official|mv|m\/v|lyrics?|audio|live|band ver|narr\.?|feat\.?|ft\.|prod\.?|[^)]*방송|[^)]*ver\.?)[^)]*\)/gi, '')
    .replace(/\s+/g, ' ').trim();
  const m = t.match(/^(.+?)\s[-–]\s(.+)$/);
  return m ? { artist: m[1].trim(), title: m[2].trim() } : { artist: '', title: t };
}
// 곡 정보 채우기 요청 번호: 늦게 끝난 이전 요청(예: 유튜브 제목 조회)이 새 곡 정보를 덮어쓰지 않게 한다
let songInfoSeq = 0;
// ②에서 이미 웹 정보를 찾았으면(예: 인기곡 → 원곡 정보 찾기 후 ①에 링크·파일을 넣음) 제목·가수·웹 정보를 그대로 둔다.
// 다른 곡이면 ②의 [초기화]로 지우면 된다
function keepWebInfo() {
  if (!webInfo) return false;
  si.src.textContent = '②에서 찾은 원곡 정보를 그대로 둡니다. 다른 곡이면 ② [초기화] 후 다시 찾아 주세요.';
  return true;
}
async function songInfoFromFile(file) {
  if (keepWebInfo()) return;
  const seq = ++songInfoSeq;
  const tag = await readId3(file).catch(() => null);
  if (seq !== songInfoSeq || keepWebInfo()) return;
  // Suno로 만든 곡은 태그의 가수가 Suno 아이디라 웹 검색을 방해한다 → 가수는 비우고 ②를 건너뛰어도 된다고 알린다
  if (tag?.title && tag.suno) return setSongInfo(tag.title, '', 'Suno로 만든 곡이에요(파일 태그). 웹에는 정보가 없을 수 있어 ②는 건너뛰어도 돼요.');
  if (tag?.title) return setSongInfo(tag.title, tag.artist || '', '파일의 곡 정보 태그에서 가져왔습니다. 다르면 고쳐 주세요.');
  const g = splitTitle(file.name);
  setSongInfo(g.title, g.artist, '파일 이름에서 가져왔습니다. 다르면 고쳐 주세요.');
}
async function songInfoFromLink(href) {
  if (keepWebInfo()) return;
  const seq = ++songInfoSeq;
  si.src.textContent = '링크에서 곡 제목을 가져오는 중…';
  try {
    const d = await describeApi({ resolve: href });
    if (seq !== songInfoSeq || keepWebInfo()) return;
    const g = splitTitle(d.title || '');
    setSongInfo(g.title, g.artist, `영상 제목 "${d.title}"에서 가져왔습니다. 다르면 고쳐 주세요.`);
  } catch (e) {
    if (seq !== songInfoSeq || webInfo) return;
    si.src.textContent = e.message === 'NO_SERVER'
      ? '링크 제목 가져오기는 배포 사이트에서만 됩니다. 제목을 직접 입력해 주세요.'
      : `제목을 가져오지 못했습니다(${e.message}). 직접 입력해 주세요.`;
  }
}

// MP3 앞부분의 ID3v2 태그에서 제목(TIT2/TT2)·가수(TPE1/TP1)만 읽는다
async function readId3(file) {
  const buf = new Uint8Array(await file.slice(0, 512 * 1024).arrayBuffer());
  if (buf[0] !== 0x49 || buf[1] !== 0x44 || buf[2] !== 0x33) return null; // "ID3"
  const ver = buf[3];
  const syncsafe = (i) => (buf[i] << 21) | (buf[i + 1] << 14) | (buf[i + 2] << 7) | buf[i + 3];
  const end = Math.min(buf.length, 10 + syncsafe(6));
  let p = 10;
  if ((buf[5] & 0x40) && ver >= 3) p += ver === 4 ? syncsafe(10) : ((buf[10] << 24) | (buf[11] << 16) | (buf[12] << 8) | buf[13]) + 4;
  const text = (b) => {
    const label = ['latin1', 'utf-16', 'utf-16be', 'utf-8'][b[0]] ?? 'utf-8';
    return new TextDecoder(label).decode(b.subarray(1)).split('\0')[0].trim();
  };
  const head = ver === 2 ? 6 : 10;
  const out = {};
  while (p + head <= end) {
    const id = String.fromCharCode(...buf.subarray(p, p + (ver === 2 ? 3 : 4)));
    if (!/^[A-Z0-9]{3,4}$/.test(id)) break;
    const size = ver === 2 ? (buf[p + 3] << 16) | (buf[p + 4] << 8) | buf[p + 5]
      : ver === 4 ? syncsafe(p + 4)
      : (buf[p + 4] << 24) | (buf[p + 5] << 16) | (buf[p + 6] << 8) | buf[p + 7];
    if (size <= 0) break;
    const body = buf.subarray(p + head, p + head + size);
    if (id === 'TIT2' || id === 'TT2') out.title = text(body);
    if (id === 'TPE1' || id === 'TP1') out.artist = text(body);
    // Suno 다운로드 파일: 주석에 'made with suno', 주소 태그에 suno.com/song/…
    if (['WOAS', 'COMM', 'TXXX', 'COM', 'WAS'].includes(id) && /suno\.com|made with suno/i.test(new TextDecoder('latin1').decode(body).replace(/\0/g, ''))) out.suno = true;
    p += head + size;
  }
  return out.title ? out : null;
}

/* ---------------- 웹에서 원곡 정보 찾기 ----------------
 * hub /api/music/describe: Last.fm 태그 + Tavily 웹 검색 결과를 LLM이 정리해 리듬·분위기를 Style Builder 값으로 돌려준다.
 * 근거(출처)가 없으면 found=false. [분석값 대신 이 값 쓰기]를 누르면 소리 분석으로 추정한 리듬·분위기 대신 쓴다 */
async function describeApi(body) {
  const r = await fetch('/api/music/describe', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const d = await r.json().catch(() => null);
  if (!r.ok || !d) throw new Error(d?.error || ([404, 405, 501].includes(r.status) ? 'NO_SERVER' : `HTTP ${r.status}`));
  return d;
}

function applyWebOverride() {
  if (!last?.web) return;
  const w = last.web;
  if (w.rhythm.length) last.feel = [...w.rhythm];
  if (w.mood.length) last.hints.mood = [...w.mood];
  if (w.energy) last.hints.energy = w.energy;
}

function renderWeb() {
  const w = webInfo;
  const box = si.out;
  box.hidden = false;
  // Last.fm 태그(청취자들이 붙인 꼬리표)는 분위기 단서로 함께 보여 준다. 출처 링크는 보이지 않는다
  const tagRow = w.tags.length ? `<div class="chips"><span class="w-label">Last.fm 태그</span>${w.tags.map((t) => `<span class="chip">${esc(t)}</span>`).join('')}</div>` : '';
  if (!w.found) {
    box.innerHTML = `<p>웹에서 <b>${esc(w.query)}</b>의 주제·리듬·분위기 정보를 찾지 못했습니다. 제목·가수를 정확히 적었는지 확인해 주세요. 직접 만든 곡(Suno 등)은 웹에 정보가 없으니 소리 분석 결과를 쓰면 됩니다.</p>${tagRow}`;
    return;
  }
  const chips = (key, vals) => vals.map((v) => `<span class="chip on">${OPTION_KO[key]?.[v] ?? esc(v)}</span>`).join('') || '<span class="muted">근거 없음</span>';
  // ③ 반영할 항목(기본 모두 체크). 주제는 Style Builder [곡 분석 불러오기] 때 Theme·주제 메모에, 나머지는 위 분석 결과에 들어간다
  w.use ??= { theme: true, rhythm: true, mood: true, energy: true };
  const USE = [['theme', '주제', !!(w.themeKo || w.themeEn)], ['rhythm', '리듬', !!(w.rhythm.length || w.rhythmKo)],
    ['mood', '분위기', !!(w.mood.length || w.moodKo)], ['energy', '에너지', !!w.energy]].filter(([, , has]) => has);
  const useRow = USE.length ? `<div class="w-use"><span class="w-label">반영할 항목</span>${USE.map(([k, label]) =>
    `<label class="w-chk"><input type="checkbox" data-use="${k}"${w.use[k] ? ' checked' : ''}> ${label}</label>`).join('')}</div>` : '';
  box.innerHTML = `
    <h4>웹에서 찾은 원곡 정보: ${esc(w.song)}${w.artist ? ` — ${esc(w.artist)}` : ''}</h4>
    <div class="w-edit">
      ${[['theme', '주제'], ['rhythm', '리듬'], ['mood', '분위기']].map(([k, label]) => `<label class="w-edit-row"><b>${label}</b>
        <textarea data-wf="${k}" rows="2" spellcheck="false" aria-label="원곡 ${label} 설명">${esc(w[`${k}Ko`] ?? '')}</textarea></label>`).join('')}
      <small class="muted">고칠 수 있어요. 고친 항목은 영어 설명을 지우고, Suno Style Builder [생성] 때 한글을 다시 영어로 번역해요(배포 사이트).</small>
    </div>
    <div class="chips"><span class="w-label">리듬</span>${chips('feel', w.rhythm)}</div>
    <div class="chips"><span class="w-label">분위기</span>${chips('mood', w.mood)}${w.energy ? chips('energy', [w.energy]) : ''}</div>
    ${tagRow}
    <div class="w-step">
      <h3 class="step-h"><span class="step-n">3</span>반영 여부 선택</h3>
      ${useRow}
      <div class="w-foot">${last?.web
        ? `<b class="w-state">✓ 웹 정보로 바꿨습니다</b><button class="ghost" id="web-undo">소리 분석 값으로 되돌리기</button>`
        : `<button class="primary" id="web-apply">웹 정보로 바꾸기</button><button class="ghost" id="web-keep">소리 분석 값 유지</button>${w.kept ? '<b class="w-state">✓ 소리 분석 값을 유지합니다</b>' : ''}`}
        <small class="muted">바꾸면 위 분석 결과의 고른 항목(리듬·분위기·에너지)과 Suno Style이 함께 바뀝니다. 주제는 Suno Style Builder [곡 분석 불러오기] 때 Theme에 들어갑니다.</small>
      </div>
    </div>`;
  // 주제·리듬·분위기 설명 고치기
  w.orig ??= { themeKo: w.themeKo, themeEn: w.themeEn, rhythmKo: w.rhythmKo, rhythmEn: w.rhythmEn, moodKo: w.moodKo, moodEn: w.moodEn };
  box.querySelectorAll('[data-wf]').forEach((ta) => {
    ta.oninput = () => {
      const k = ta.dataset.wf;
      const v = ta.value.trim();
      w[`${k}Ko`] = v;
      w[`${k}En`] = v === (w.orig[`${k}Ko`] ?? '').trim() ? w.orig[`${k}En`] : '';
    };
  });
  // 고른 항목만 웹 값으로(고르지 않은 항목은 소리 분석 값 그대로)
  const webSel = () => ({ rhythm: w.use.rhythm ? w.rhythm : [], mood: w.use.mood ? w.mood : [], energy: w.use.energy ? w.energy : '' });
  const hasSel = (x) => x.rhythm.length || x.mood.length || x.energy;
  box.querySelectorAll('[data-use]').forEach((c) => {
    c.onchange = () => {
      w.use[c.dataset.use] = c.checked;
      if (!last?.web) return;
      // 이미 바꿨으면 고른 항목으로 바로 다시 반영
      const sel = webSel();
      if (hasSel(sel)) last.web = sel; else delete last.web;
      deriveFromBpm(); // 소리 분석 값으로 다시 구하고 고른 웹 값만 덮는다
      renderResult();
      renderWeb();
    };
  });
  const apply = $('#web-apply', box);
  if (apply) apply.onclick = () => {
    if (!last) return flash('먼저 곡을 분석해 주세요. 분석이 끝나면 이 값으로 바꿀 수 있습니다.', 'warn');
    const sel = webSel();
    if (!hasSel(sel)) return flash(w.use.theme ? '주제는 Suno Style Builder [곡 분석 불러오기] 때 Theme에 들어갑니다. 분석 결과를 바꾸려면 리듬·분위기·에너지 중 하나를 체크해 주세요.' : '반영할 항목을 하나 이상 체크해 주세요.', 'warn');
    w.kept = false;
    last.web = sel;
    applyWebOverride();
    renderResult();
    renderWeb();
    flash(`웹에서 찾은 ${[sel.rhythm.length && '리듬', sel.mood.length && '분위기', sel.energy && '에너지'].filter(Boolean).join('·')}(으)로 바꿨습니다.`, 'ok');
  };
  const keep = $('#web-keep', box);
  if (keep) keep.onclick = () => { w.kept = true; renderWeb(); };
  const undo = $('#web-undo', box);
  if (undo) undo.onclick = () => { delete last.web; deriveFromBpm(); renderResult(); renderWeb(); flash('소리 분석으로 추정한 값으로 되돌렸습니다.', 'ok'); };
}

si.find.onclick = async () => {
  const title = si.title.value.trim(), artist = si.artist.value.trim();
  if (!title) { si.title.focus(); return flash('곡 제목을 입력해 주세요. 제목을 알아야 웹에서 원곡을 찾을 수 있습니다.', 'warn'); }
  si.find.disabled = true;
  const label = si.find.textContent;
  si.find.textContent = '찾는 중…';
  try {
    webInfo = await describeApi({ title, artist });
    webInfo.query = artist ? `${artist} - ${title}` : title;
    renderWeb();
  } catch (e) {
    flash(e.message === 'NO_SERVER' ? '웹 검색은 허브가 있는 배포 사이트에서만 됩니다.' : `원곡 정보를 찾지 못했습니다: ${e.message}`, 'error');
  } finally {
    si.find.disabled = false;
    si.find.textContent = label;
  }
};
[si.title, si.artist].forEach((x) => x.addEventListener('keydown', (e) => { if (e.key === 'Enter') si.find.click(); }));

// 결과가 있을 때 접어 둔 가져오기 칸(파일·링크)을 다시 연다
$('#src-again').onclick = () => up.panel.classList.add('src-open');

/* ---------------- 추출 멜로디 저장(WAV·MIDI) ---------------- */
const melFileBase = (m) => `${(last?.res.name ?? 'melody').replace(/\.[a-z0-9]{2,4}$/i, '')} - ${m.name} melody`;
function downloadBlob(blob, name) {
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

// WAV: 오프라인으로 렌더링(실시간 재생 없이 바로 만듦). 44.1kHz 모노 16비트, 음 사이 여운이 남는 부드러운 건반 소리
// WAV 옵션(기억함): 앞뒤 무음 자르기(기본 켬) · 박자 클릭 넣기(기본 끔)
const WAV_OPT_KEY = 'music.melody.wavOpt';
let wavOpt = { trim: true, click: false };
try { Object.assign(wavOpt, JSON.parse(localStorage.getItem(WAV_OPT_KEY) || '{}')); } catch {}
const saveWavOpt = () => { try { localStorage.setItem(WAV_OPT_KEY, JSON.stringify(wavOpt)); } catch {} };

async function saveMelodyWav(m) {
  const btn = $('#r-mel-wav');
  btn.disabled = true;
  btn.textContent = '만드는 중…';
  try {
    const lastStep = Math.max(...m.notes.map((n) => n.s0 + n.len));
    const firstStep = Math.min(...m.notes.map((n) => n.s0));
    // 자르기: 클릭을 넣으면 첫 음이 든 마디의 첫 박부터(박자가 맞게), 아니면 첫 음 바로 앞부터. 끝은 마지막 음 + 여운 1초
    const from = !wavOpt.trim ? 0 : wavOpt.click ? Math.floor(firstStep / 16) * 16 : firstStep;
    const lead = wavOpt.trim && !wavOpt.click ? 0.2 : 0;
    const total = (lastStep - from) * m.step + lead + (wavOpt.trim ? 1.0 : 1.5);
    const t = (step) => lead + (step - from) * m.step;
    const buf = await Tone.Offline(() => {
      const rev = new Tone.Reverb({ decay: 1.6, wet: 0.18 }).toDestination();
      const synth = new Tone.PolySynth(Tone.FMSynth, {
        harmonicity: 2, modulationIndex: 3, oscillator: { type: 'sine' },
        envelope: { attack: 0.005, decay: 0.9, sustain: 0.25, release: 0.8 },
        modulationEnvelope: { attack: 0.005, decay: 0.4, sustain: 0.1, release: 0.5 },
      }).connect(rev);
      synth.volume.value = -6;
      m.notes.forEach((n) => synth.triggerAttackRelease(Tone.Frequency(n.midi, 'midi').toFrequency(), n.len * m.step * 0.95, (wavOpt.trim ? t(n.s0) : 0.2 + n.s0 * m.step), 0.8));
      // 박자 클릭: 4분음표마다 짧은 '똑' 소리. 마디 첫 박(16칸마다)은 높고 조금 크게
      if (wavOpt.click) {
        const click = new Tone.Synth({ oscillator: { type: 'sine' }, envelope: { attack: 0.001, decay: 0.04, sustain: 0, release: 0.02 } }).toDestination();
        click.volume.value = -20;
        const startStep = wavOpt.trim ? from : 0;
        for (let st = startStep; st <= lastStep; st += 4) {
          const accent = st % 16 === 0;
          click.triggerAttackRelease(accent ? 1760 : 1320, 0.03, wavOpt.trim ? t(st) : 0.2 + st * m.step, accent ? 1 : 0.6);
        }
      }
    }, total, 1, 44100);
    const ch = buf.getChannelData(0);
    const pcm = new DataView(new ArrayBuffer(44 + ch.length * 2));
    const str = (o, t) => [...t].forEach((c, i) => pcm.setUint8(o + i, c.charCodeAt(0)));
    str(0, 'RIFF'); pcm.setUint32(4, 36 + ch.length * 2, true); str(8, 'WAVE');
    str(12, 'fmt '); pcm.setUint32(16, 16, true); pcm.setUint16(20, 1, true); pcm.setUint16(22, 1, true);
    pcm.setUint32(24, 44100, true); pcm.setUint32(28, 88200, true); pcm.setUint16(32, 2, true); pcm.setUint16(34, 16, true);
    str(36, 'data'); pcm.setUint32(40, ch.length * 2, true);
    let peak = 1e-6; // 수십만 개라 Math.max(...배열)은 쓰지 않는다(호출 스택 초과)
    for (let i = 0; i < ch.length; i++) peak = Math.max(peak, Math.abs(ch[i]));
    const g = Math.min(1, 0.89 / peak); // -1dB 정도로 맞춘다
    ch.forEach((x, i) => pcm.setInt16(44 + i * 2, Math.max(-32768, Math.min(32767, Math.round(x * g * 32767))), true));
    downloadBlob(new Blob([pcm], { type: 'audio/wav' }), `${melFileBase(m)}.wav`);
    flash(`멜로디 WAV를 저장했습니다(${fmtT(total)}${wavOpt.trim ? ' · 앞뒤 무음 자름' : ''}${wavOpt.click ? ' · 박자 클릭' : ''}). Suno에서 Create → Upload Audio로 올린 뒤 Cover하면 됩니다.`, 'ok');
  } catch (e) {
    console.error(e);
    flash(`WAV를 만들지 못했습니다: ${e.message}`, 'error');
  } finally {
    btn.disabled = false;
    btn.textContent = 'WAV 저장';
  }
}

// MIDI: 표준 MIDI 파일(형식 0) — 템포·4/4 박자표·음표(16분음표 = 120틱, 4분음표 480틱)
function saveMelodyMidi(m) {
  const PPQ = 480, T16 = PPQ / 4;
  const bpm = Math.round(60 / (m.step * 4));
  const vlq = (n) => { const out = [n & 0x7f]; while ((n >>= 7)) out.unshift((n & 0x7f) | 0x80); return out; };
  const ev = [];
  m.notes.forEach((n) => { ev.push({ t: n.s0 * T16, on: true, k: n.midi }); ev.push({ t: (n.s0 + n.len) * T16 - 1, on: false, k: n.midi }); });
  ev.sort((a, b) => a.t - b.t || (a.on ? 1 : -1)); // 같은 시각이면 끄기를 먼저
  const name = [...new TextEncoder().encode(melFileBase(m))].slice(0, 120);
  const usPerQ = Math.round(60000000 / bpm);
  const trk = [
    0x00, 0xff, 0x03, ...vlq(name.length), ...name,
    0x00, 0xff, 0x51, 0x03, (usPerQ >> 16) & 0xff, (usPerQ >> 8) & 0xff, usPerQ & 0xff,
    0x00, 0xff, 0x58, 0x04, 4, 2, 24, 8,
    0x00, 0xc0, 0x00, // 악기: 어쿠스틱 그랜드 피아노
  ];
  let prev = 0;
  for (const e of ev) {
    trk.push(...vlq(Math.max(0, e.t - prev)), e.on ? 0x90 : 0x80, e.k, e.on ? 96 : 0);
    prev = e.t;
  }
  trk.push(0x00, 0xff, 0x2f, 0x00);
  const u32 = (n) => [(n >>> 24) & 0xff, (n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff];
  const bytes = new Uint8Array([
    0x4d, 0x54, 0x68, 0x64, ...u32(6), 0, 0, 0, 1, (PPQ >> 8) & 0xff, PPQ & 0xff,
    0x4d, 0x54, 0x72, 0x6b, ...u32(trk.length), ...trk,
  ]);
  downloadBlob(new Blob([bytes], { type: 'audio/midi' }), `${melFileBase(m)}.mid`);
  flash(`멜로디 MIDI를 저장했습니다(${bpm} BPM, 4/4).`, 'ok');
}
