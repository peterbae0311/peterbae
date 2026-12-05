/* Suno Style Builder: 11개 항목을 고르면 Suno에 붙여 넣을 Style of Music을 만든다([생성] 버튼).
 * 제외 항목(11번)은 별도 칸 없이 Style of Music 마지막 줄에 'no …'로 들어간다.
 * 화면 표시는 한글, 출력은 Suno가 잘 알아듣는 영어 키워드. 스타일 칸은 앞쪽 단어일수록 영향이 커서
 * 장르 → 주 악기 → 리듬 → 반주 → 분위기 순으로 쓴다. */

// 믹서 악기 → Suno에서 통하는 표현
const SUNO_TERM = {
  sample: 'chopped soul samples', turntable: 'turntable scratches', vinyl: 'vinyl crackle',
  brass: 'brass section', sax: 'saxophone', orchestra: 'orchestral strings and brass',
  'ambient-guitar': 'ambient reverb guitar', 'electric-guitar': 'electric guitar', 'funk-guitar': 'funky rhythm guitar',
  guitar: 'acoustic guitar', 'nylon-guitar': 'nylon string guitar',
  boombap: 'boom bap drums', brushes: 'brushed jazz drums', 'drum-machine': 'drum machine', drums: 'live drums',
  'electronic-drums': 'electronic drums', 'soft-drums': 'soft drums', trap: 'trap drums, 808 bass',
  bass: 'bass guitar', 'synth-bass': 'synth bass', 'upright-bass': 'upright bass',
  synth: 'synth lead', 'synth-pad': 'synth pads', percussion: 'percussion',
  'electric-piano': 'electric piano', piano: 'piano', rhodes: 'rhodes piano',
  cello: 'cello', strings: 'string ensemble',
};

const GENRE_EN = {
  '재즈 발라드': 'jazz ballad', '스윙 재즈': 'swing jazz', '보사노바 재즈': 'bossa nova jazz', '컨템포러리 재즈': 'contemporary jazz', '재즈 팝': 'jazz pop',
  '팝 발라드': 'pop ballad', '어쿠스틱 발라드': 'acoustic ballad', 'R&B 발라드': 'r&b ballad', '록 발라드': 'rock ballad', '시네마틱 발라드': 'cinematic ballad',
  '어쿠스틱 팝': 'acoustic pop', '신스 팝': 'synth pop', '인디 팝': 'indie pop', '드림 팝': 'dream pop', '시티 팝': 'city pop',
  '로파이 힙합': 'lo-fi hip hop', '재즈 힙합': 'jazz hip hop', '붐뱁 힙합': 'boom bap hip hop', '멜로딕 힙합': 'melodic hip hop', '칠 힙합': 'chill hip hop',
  '트랩': 'trap', '하우스·EDM': 'house, edm', '펑크': 'funk', '록': 'rock',
};

// tip: 마우스를 올리면 보이는 설명, shown: 말풍선의 '출력'에 보여 줄 값(en이 내부 코드일 때)
const o = (ko, en, tip, shown) => ({ ko, en, tip, shown });

// 세부 장르의 소리 특징(영어). 장르 이름만 줄 때보다 Suno가 의도를 더 정확히 따른다
// 시대(80s·90s·retro 등) 표현은 넣지 않는다: 장르는 현재 기준으로 해석하고, 레트로 느낌은 분위기·사운드 항목에서 고른다
const GENRE_TRAITS = {
  '재즈 발라드': 'slow tempo, intimate piano, soft saxophone, brushed drums',
  '스윙 재즈': 'swinging ride cymbal, walking bass, big band horns',
  '보사노바 재즈': 'nylon guitar, gentle bossa rhythm, soft percussion',
  '컨템포러리 재즈': 'sophisticated jazz harmony, rhodes, smooth electric textures',
  '재즈 팝': 'jazzy chords, catchy pop melody, warm horns',
  '팝 발라드': 'emotional piano, sweeping strings, big chorus',
  '어쿠스틱 발라드': 'acoustic guitar, intimate piano, stripped-back',
  'R&B 발라드': 'slow r&b groove, soulful chords, smooth bass',
  '록 발라드': 'power ballad, building band sound, emotional guitar',
  '시네마틱 발라드': 'orchestral strings, dramatic build, film score feel',
  '어쿠스틱 팝': 'bright acoustic guitar, light percussion, warm and breezy',
  '신스 팝': 'synth-driven, drum machine, electronic pop',
  '인디 팝': 'jangly guitars, quirky synths, lo-fi charm',
  '드림 팝': 'reverb-drenched guitars, hazy pads, ethereal',
  '시티 팝': 'urban pop, funky bass, lush chords, glossy production',
  '로파이 힙합': 'dusty drums, mellow keys, vinyl texture, relaxed',
  '재즈 힙합': 'jazzy samples, upright bass, boom bap groove',
  '붐뱁 힙합': 'hard-hitting kick and snare, sampled loops, head-nodding groove',
  '멜로딕 힙합': 'melodic hooks, atmospheric pads, trap-influenced beat',
  '칠 힙합': 'laid-back beat, soft keys, mellow atmosphere',
  '트랩': 'rolling hi-hats, heavy 808 bass, dark atmosphere',
  '하우스·EDM': 'four-on-the-floor kick, synth leads, festival energy',
  '펑크': 'syncopated rhythm guitar, tight bass groove, punchy horns',
  '록': 'distorted electric guitars, live drums, driving energy',
};
/* ---------------- 곡 분석 장르 → 4번 세부 장르 ----------------
 * 분석 장르(Discogs '상위---하위', 예: Electronic---Euro House)가 4번의 기존 세부 장르와 같은 음악이면 그 칩을 고르고,
 * 없으면 새 세부 장르를 만들어 어울리는 장르 탭에 추가한다(이 브라우저에 저장, 칩 옆 ×로 삭제). */
const GENRE_MATCH = [
  ['하우스·EDM', /^(House|Deep House|Tech House|Electro House|Progressive House|Big Room|Future House|Bass House)$/i],
  ['신스 팝', /^Synth-?pop$/i], ['드림 팝', /^Dream Pop$/i], ['시티 팝', /^City Pop$/i], ['인디 팝', /^Indie Pop$/i],
  ['로파이 힙합', /^Lo-?Fi$/i], ['재즈 힙합', /^Jazzy Hip-?Hop$/i], ['붐뱁 힙합', /^Boom Bap$/i], ['트랩', /^Trap$/i],
  ['펑크', /^(Funk|P\.Funk)$/i], ['록', /^(Rock|Hard Rock|Classic Rock|Alternative Rock|Indie Rock|Pop Rock|Arena Rock)$/i],
  ['스윙 재즈', /^(Swing|Big Band)$/i], ['보사노바 재즈', /^Bossa ?nova$/i], ['컨템포러리 재즈', /^(Contemporary Jazz|Smooth Jazz|Fusion)$/i],
  ['팝 발라드', /^Ballad$/i],
];
// 새 장르를 넣을 탭: Discogs 상위 장르 기준(R&B·소울은 팝 쪽)
const GENRE_TAB_BY_TOP = {
  Electronic: '일렉트로닉·밴드', Rock: '일렉트로닉·밴드', Reggae: '일렉트로닉·밴드', Blues: '일렉트로닉·밴드', 'Funk / Soul': '일렉트로닉·밴드',
  'Hip Hop': '힙합', Jazz: '재즈', Latin: '재즈', Classical: '발라드', 'Stage & Screen': '발라드',
};
const GENRE_KO = {
  'Euro House': '유로 하우스', 'Nu-Disco': '뉴 디스코', Disco: '디스코', 'Euro-Disco': '유로 디스코', Eurodance: '유로댄스', 'Italo-Disco': '이탈로 디스코',
  'Tropical House': '트로피컬 하우스', Techno: '테크노', Trance: '트랜스', 'Drum n Bass': '드럼 앤 베이스', Dubstep: '덥스텝', 'Future Bass': '퓨처 베이스',
  Downtempo: '다운템포', Ambient: '앰비언트', Chillwave: '칠웨이브', Synthwave: '신스웨이브', 'Electro': '일렉트로', Breakbeat: '브레이크비트', 'UK Garage': 'UK 개러지',
  'Neo Soul': '네오 소울', Soul: '소울', 'Contemporary R&B': '컨템포러리 R&B', 'Rhythm & Blues': '리듬 앤 블루스', Boogie: '부기', 'New Jack Swing': '뉴 잭 스윙',
  'K-pop': 'K-팝', 'J-pop': 'J-팝', 'Dance-pop': '댄스 팝', 'Europop': '유로팝', 'Bubblegum': '버블검 팝', Vocal: '보컬 팝',
  'Pop Rap': '팝 랩', 'Conscious': '컨셔스 힙합', 'Instrumental': '인스트루멘털 힙합', 'Trip Hop': '트립합', Grime: '그라임', 'Cloud Rap': '클라우드 랩',
  Folk: '포크', 'Folk Rock': '포크 록', Country: '컨트리', Blues: '블루스', 'Blues Rock': '블루스 록', Reggae: '레게', Gospel: '가스펠',
  'Punk': '펑크 록', 'Pop Punk': '팝 펑크', Grunge: '그런지', Shoegaze: '슈게이즈', 'Post Rock': '포스트 록', Metal: '메탈', 'Heavy Metal': '헤비메탈',
  'Soul-Jazz': '소울 재즈', 'Jazz-Funk': '재즈 펑크', 'Latin Jazz': '라틴 재즈', Salsa: '살사', Samba: '삼바', Reggaeton: '레게톤',
  Score: '영화 음악', Soundtrack: '사운드트랙', Neoclassical: '네오클래식', 'Modern Classical': '모던 클래식',
};
// 자동으로 추가한 세부 장르 목록(customGenres·customGenre·addCustomGenre)은 app.js에 있다 — 추천 조합 탭과 함께 쓴다
const genreEn = (name) => GENRE_EN[name] ?? customGenre(name)?.en ?? name;
const genreLine = (name) => (GENRE_TRAITS[name] ? `${GENRE_EN[name]} (${GENRE_TRAITS[name]})` : genreEn(name));

// 분석 장르 한 개('Electronic---Euro House') → { name, en, cat, existing, src }
function genreFromLabel(label) {
  const [top, leaf = top] = label.split('---');
  const hit = GENRE_MATCH.find(([, re]) => re.test(leaf));
  if (hit) return { name: hit[0], en: GENRE_EN[hit[0]], existing: true, src: label };
  // R&B·소울 계열은 상위 장르(Funk / Soul)가 아니라 팝 탭에 넣는다
  const cat = top === 'Funk / Soul' && /R&B|Soul|Rhythm & Blues/i.test(leaf) ? '팝' : GENRE_TAB_BY_TOP[top] ?? '팝';
  return { name: GENRE_KO[leaf] ?? leaf, en: leaf.toLowerCase(), cat, existing: false, src: label };
}
// 분석 결과 → 4번 장르(가장 확률 높은 장르) + 두 번째 장르(분석 칩으로 덧붙임)
function analysisGenre(res) {
  const [g1, g2] = res.genres.slice(0, 2).map(([label]) => genreFromLabel(label));
  const second = g2 && g2.name !== g1?.name ? g2.en : '';
  return { main: g1, second };
}
// 분석 결과로 새 세부 장르를 만든다: 장르 이름 + 추천 조합으로 재생할 악기·BPM·키(분석값). 이미 있으면 false
function genreFromAnalysis(an) {
  const g = analysisGenre(an.res).main;
  // 켜진 악기가 없으면 추천 조합 카드를 만들 수 없어 장르도 만들지 않는다(칩만 생기는 반쪽 장르 방지)
  if (!g || g.existing || !an.mix.picks.length) return null;
  return { name: g.name, en: g.en, cat: g.cat, src: g.src, from: an.res.name,
    bpm: an.res.bpm, ids: an.mix.picks.map((p) => p.id), prog: [...DEFAULT_PROG], semis: an.semis ?? 0 };
}

// 코드 진행은 스타일에 넣지 않는다: 곡과 무관한 장르 기본 진행이 Suno의 화성을 엉뚱하게 끌고 갈 수 있다

const GENRE_DESC = {
  '재즈 발라드': '느린 템포에 피아노·색소폰이 감성적으로 노래하는 재즈입니다.',
  '스윙 재즈': '통통 튀는 스윙 리듬과 브라스가 어우러진 빅밴드풍 재즈입니다.',
  '보사노바 재즈': '브라질풍 나일론 기타와 부드럽게 흔들리는 리듬의 재즈입니다.',
  '컨템포러리 재즈': '세련된 화성과 전자 사운드를 섞은 재즈입니다.',
  '재즈 팝': '재즈 화성에 팝의 친근한 멜로디를 더한 장르입니다.',
  '팝 발라드': '피아노·스트링스 위에 감정을 쌓아 올리는 대중 발라드입니다.',
  '어쿠스틱 발라드': '어쿠스틱 기타·피아노 중심의 담백한 발라드입니다.',
  'R&B 발라드': '그루브 있는 드럼과 소울풀한 화성의 느린 R&B입니다.',
  '록 발라드': '밴드 사운드로 점점 커지며 웅장해지는 발라드입니다.',
  '시네마틱 발라드': '오케스트라로 영화음악처럼 극적으로 펼쳐지는 발라드입니다.',
  '어쿠스틱 팝': '어쿠스틱 악기로 가볍고 따뜻하게 만든 팝입니다.',
  '신스 팝': '신시사이저와 드럼 머신 중심의 전자 팝입니다.',
  '인디 팝': '기타와 신스가 섞인 감각적이고 자유로운 분위기의 팝입니다.',
  '드림 팝': '리버브 가득한 기타·패드로 몽환적으로 퍼지는 팝입니다.',
  '시티 팝': '세련된 코드와 펑키한 베이스의 도시적인 팝입니다.',
  '로파이 힙합': '느슨한 비트와 따뜻한 잡음의, 공부·휴식할 때 듣기 좋은 힙합입니다.',
  '재즈 힙합': '재즈 샘플과 업라이트 베이스를 쓴 여유 있는 힙합입니다.',
  '붐뱁 힙합': '묵직한 킥과 강한 스네어, 샘플 루프 중심의 힙합입니다.',
  '멜로딕 힙합': '랩보다 노래하듯 멜로디가 강한 힙합입니다.',
  '칠 힙합': '여유롭고 편안한 분위기의 힙합입니다.',
  '트랩': '빠른 하이햇 롤과 묵직한 808 저음의 힙합입니다.',
  '하우스·EDM': '4박 킥이 계속 이어지는 클럽 댄스 음악입니다.',
  '펑크': '끊어 치는 기타와 탄력 있는 베이스의 그루브 음악입니다.',
  '록': '일렉 기타와 라이브 드럼 중심의 밴드 음악입니다.',
};

// 항목 정의. groups 안의 각 그룹이 하나의 선택값(single/multi/select/number)을 가진다.
const SB_STEPS = [
  { n: 1, title: 'Intro/Outro', ko: '인트로/아웃트로', groups: [
    { key: 'intro', type: 'single', label: '인트로', options: [
      // fits: 3번과 같이 대표 장르부터(일반적인 장르 관행 기준)
      { ...o('인트로 없음', '', '인트로 없이 곧바로 본 곡(벌스나 메인 테마)으로 시작합니다.', ''),
        fits: { 힙합: ['붐뱁 힙합', '멜로딕 힙합'], 팝: ['신스 팝', '인디 팝'], '일렉트로닉·밴드': ['펑크'] } },
      { ...o('피아노 인트로', 'soft piano', '잔잔한 피아노 연주로 조용히 시작합니다.', 'soft piano intro'),
        fits: { 발라드: ['팝 발라드', '시네마틱 발라드'], 재즈: ['재즈 발라드'], 힙합: ['칠 힙합'] } },
      { ...o('패드 인트로', 'ambient pads', '길게 깔리는 신스 패드로 공간감 있게 시작합니다. 앰비언트에서도 많이 씁니다.', 'ambient pads intro'),
        fits: { 팝: ['드림 팝', '신스 팝'], '일렉트로닉·밴드': ['하우스·EDM'], 발라드: ['R&B 발라드'] } },
      { ...o('드럼 필', 'drum fill', '짧은 드럼 연타로 힘 있게 곡을 엽니다.', 'drum fill intro'),
        fits: { '일렉트로닉·밴드': ['록', '펑크'], 팝: ['인디 팝'], 재즈: ['스윙 재즈'] } },
      { ...o('드럼 필 + 신스 베이스', 'drum fill and synth bass', '드럼 연타로 열고 신스 베이스가 바로 그루브를 받쳐 주며 시작합니다. 곡 분석에서 도입부 드럼·베이스가 함께 두드러지면 자동으로 골라집니다.', 'drum fill and synth bass intro'),
        fits: { '일렉트로닉·밴드': ['하우스·EDM'], 팝: ['신스 팝'] } },
      { ...o('기타 리프', 'guitar riff', '귀에 남는 짧은 기타 프레이즈로 시작합니다.', 'guitar riff intro'),
        fits: { '일렉트로닉·밴드': ['록', '펑크'], 팝: ['인디 팝', '시티 팝'], 발라드: ['록 발라드'] } },
      { ...o('아카펠라', 'a cappella vocals', '반주 없이 목소리만으로 시작합니다. 10번에서 보컬을 고를 때 어울립니다.', 'a cappella vocals intro'),
        fits: { 발라드: ['팝 발라드', 'R&B 발라드'], 팝: ['어쿠스틱 팝'] } },
      { ...o('시네마틱 빌드업', 'cinematic build-up', '현악기와 효과음으로 영화처럼 점점 고조시키며 시작합니다.', 'cinematic build-up intro'),
        fits: { 발라드: ['시네마틱 발라드', '록 발라드'], '일렉트로닉·밴드': ['하우스·EDM'] } },
      { ...o('바이닐 노이즈', 'vinyl crackle', '레코드판 잡음으로 복고 분위기를 깔고 시작합니다.', 'vinyl crackle intro'),
        fits: { 힙합: ['로파이 힙합', '재즈 힙합', '칠 힙합'], 재즈: ['재즈 발라드'] } },
    ] },
    // 끝맺는 방식. 값은 OUTRO_EN으로 스타일 문장이 된다
    { key: 'outro', type: 'single', label: '아웃트로', options: [
      o('선택 안 함', '', 'Suno가 알아서 끝맺습니다.', ''),
      { ...o('깔끔한 엔딩', 'clean', '마지막 화음과 드럼 한 방으로 딱 끊어 끝냅니다. 곡이 흐지부지 끝나지 않게 할 때 좋습니다.', 'clean, decisive ending on a final hit'),
        fits: { 팝: ['신스 팝', '어쿠스틱 팝'], '일렉트로닉·밴드': ['록', '하우스·EDM', '펑크'] } },
      { ...o('페이드아웃', 'fade-out', '곡 끝에서 소리가 점점 작아지며 사라지게 끝냅니다.', 'gradual fade-out ending'),
        fits: { 팝: ['시티 팝', '드림 팝'], 힙합: ['로파이 힙합', '칠 힙합'], '일렉트로닉·밴드': ['펑크'] } },
      { ...o('후렴 반복', 'chorus', '마지막에 후렴 훅을 몇 번 더 반복하며 신나게 끝냅니다.', 'outro repeating the chorus hook'),
        fits: { 팝: ['신스 팝', '인디 팝'], '일렉트로닉·밴드': ['하우스·EDM'], 힙합: ['멜로딕 힙합'] } },
      { ...o('악기 아웃트로', 'instrumental', '노래가 끝난 뒤 메인 악기 멜로디로 짧게 마무리합니다.', 'instrumental outro with the main hook'),
        fits: { '일렉트로닉·밴드': ['록', '펑크'], 재즈: ['컨템포러리 재즈'], 팝: ['시티 팝'] } },
      { ...o('잔잔한 마무리', 'soft', '악기를 덜어 내고 피아노나 기타로 조용히 끝냅니다.', 'soft, gentle outro'),
        fits: { 발라드: ['팝 발라드', '어쿠스틱 발라드', '시네마틱 발라드'], 재즈: ['재즈 발라드'] } },
    ] },
  ] },
  { n: 2, title: 'Main Instrument', ko: '주 악기', groups: [{ key: 'main', type: 'instrument' }] },
  { n: 3, title: 'Rhythm & BPM', ko: '리듬·BPM', groups: [
    { key: 'bpm', type: 'number', min: 60, max: 180, unit: 'BPM',
      tip: '곡의 빠르기(1분에 들어가는 박 수). 대략 발라드 60~80 · 힙합 80~100 · 팝 100~130 · 하우스·댄스 120~130 · 펑크 록 160 이상' },
    { key: 'feel', type: 'multi', max: 2, options: [
      // fits: 어울리는 장르/세부 장르(추천 조합의 GENRES 이름과 같게) — 말풍선에 설명 아래 줄로 표시.
      // 순서는 그 리듬이 가장 잘 드러나는(대표하는) 장르부터. 사용 통계가 아니라 일반적인 장르 관행 기준이다.
      { ...o('스트레이트', 'straight beat', '박을 고르게 나누는 가장 기본적인 리듬입니다.'),
        fits: { '일렉트로닉·밴드': ['록'], 팝: ['인디 팝', '어쿠스틱 팝'], 발라드: ['록 발라드', '팝 발라드'] } },
      { ...o('스윙', 'swing feel', '8분음표를 "길게-짧게" 튕겨 치는 재즈식 리듬입니다.'),
        fits: { 재즈: ['스윙 재즈', '재즈 발라드'], 힙합: ['재즈 힙합'] } },
      { ...o('셔플', 'shuffle groove', '셋잇단음표처럼 통통 튀는 리듬입니다. 블루스·로큰롤의 기본 리듬이기도 합니다.'),
        fits: { '일렉트로닉·밴드': ['록'], 재즈: ['스윙 재즈', '재즈 팝'] } },
      { ...o('하프타임', 'half-time', '스네어를 한 마디에 한 번만 쳐서 BPM보다 절반 느리게 느껴지는 리듬입니다.'),
        fits: { '일렉트로닉·밴드': ['트랩'], 힙합: ['멜로딕 힙합'], 발라드: ['R&B 발라드', '시네마틱 발라드'] } },
      { ...o('포온더플로어', 'four-on-the-floor', '킥 드럼이 매 박마다 "쿵 쿵 쿵 쿵" 들어가는 리듬입니다. 디스코의 기본 리듬이기도 합니다.'),
        fits: { '일렉트로닉·밴드': ['하우스·EDM'], 팝: ['신스 팝'] } },
      { ...o('싱코페이션', 'syncopated groove', '강박을 일부러 엇박으로 밀어서 그루브를 만드는 리듬입니다.'),
        fits: { '일렉트로닉·밴드': ['펑크'], 발라드: ['R&B 발라드'], 팝: ['시티 팝'], 재즈: ['보사노바 재즈', '컨템포러리 재즈'] } },
      { ...o('레이드백', 'laid-back groove', '박보다 살짝 늦게 치듯 여유 있게 늘어지는 느낌입니다.'),
        fits: { 힙합: ['로파이 힙합', '칠 힙합', '붐뱁 힙합'], 재즈: ['컨템포러리 재즈'] } },
      { ...o('드라이빙', 'driving beat', '쉬지 않고 앞으로 밀고 나가는 힘 있는 리듬입니다.'),
        fits: { '일렉트로닉·밴드': ['록', '하우스·EDM'], 팝: ['인디 팝'] } },
    ] },
  ] },
  { n: 4, title: 'Genre', ko: '장르', groups: [{ key: 'genre', type: 'genre' }] },
  { n: 5, title: 'Supporting Instruments', ko: '반주 악기', groups: [{ key: 'support', type: 'instruments' }] }, // 개수 제한 없음
  { n: 6, title: 'Mood & Energy', ko: '분위기·에너지', groups: [
    { key: 'mood', type: 'multi', max: 3, options: [
      { ...o('감성적', 'emotional', '마음을 울리는, 감정이 풍부한 분위기입니다.'),
        fits: { 발라드: ['팝 발라드', 'R&B 발라드', '어쿠스틱 발라드'], 힙합: ['멜로딕 힙합'] } },
      { ...o('우울한', 'melancholic', '슬프고 가라앉은 분위기입니다.'),
        fits: { 발라드: ['시네마틱 발라드', '어쿠스틱 발라드'], 힙합: ['로파이 힙합'], 팝: ['드림 팝'] } },
      { ...o('희망찬', 'uplifting', '기운을 북돋우는 밝고 긍정적인 분위기입니다.'),
        fits: { 팝: ['어쿠스틱 팝', '인디 팝'], 발라드: ['록 발라드'], '일렉트로닉·밴드': ['하우스·EDM'] } },
      { ...o('몽환적', 'dreamy', '꿈속처럼 흐릿하게 떠다니는 분위기입니다.'),
        fits: { 팝: ['드림 팝'], 힙합: ['칠 힙합'], 재즈: ['컨템포러리 재즈'] } },
      { ...o('로맨틱', 'romantic', '사랑스럽고 달콤한 분위기입니다.'),
        fits: { 재즈: ['재즈 발라드', '보사노바 재즈'], 발라드: ['R&B 발라드', '팝 발라드'] } },
      { ...o('향수', 'nostalgic', '옛 추억을 떠올리게 하는 그리운 분위기입니다.'),
        fits: { 팝: ['시티 팝'], 힙합: ['로파이 힙합', '붐뱁 힙합'], 재즈: ['스윙 재즈'] } },
      { ...o('레트로', 'retro', '지난 시대의 사운드를 되살린 복고풍 분위기입니다. 장르를 옛 스타일로 해석하게 할 때 고릅니다.'),
        fits: { 팝: ['신스 팝', '시티 팝'], '일렉트로닉·밴드': ['펑크'], 재즈: ['스윙 재즈'] } },
      { ...o('어두운', 'dark', '무겁고 긴장감 있는 분위기입니다.'),
        fits: { '일렉트로닉·밴드': ['트랩'], 힙합: ['붐뱁 힙합'], 발라드: ['시네마틱 발라드'] } },
      { ...o('편안한', 'chill', '긴장을 풀어 주는 느긋한 분위기입니다.'),
        fits: { 힙합: ['칠 힙합', '로파이 힙합'], 재즈: ['보사노바 재즈'], 팝: ['어쿠스틱 팝'] } },
      { ...o('웅장한', 'epic', '크고 장엄하게 몰아치는 분위기입니다.'),
        fits: { 발라드: ['시네마틱 발라드', '록 발라드'], '일렉트로닉·밴드': ['록'] } },
      { ...o('경쾌한', 'playful', '가볍고 장난스럽게 통통 튀는 분위기입니다. 장난스러운(Playful)도 이것을 고르세요.'),
        fits: { 재즈: ['스윙 재즈', '재즈 팝'], 팝: ['어쿠스틱 팝', '시티 팝'], '일렉트로닉·밴드': ['펑크'] } },
      { ...o('애절함', 'yearning', '닿지 않는 사람을 그리워하듯 가슴이 저미는 분위기입니다.'),
        fits: { 발라드: ['팝 발라드', 'R&B 발라드', '록 발라드'], 힙합: ['멜로딕 힙합'] } },
      { ...o('따뜻함', 'warm', '포근하고 다정하게 감싸 주는 분위기입니다.'),
        fits: { 팝: ['어쿠스틱 팝', '시티 팝'], 발라드: ['어쿠스틱 발라드'], 재즈: ['재즈 발라드', '보사노바 재즈'] } },
      { ...o('쓸쓸함', 'lonely', '혼자 남은 듯 허전하고 쓸쓸한 분위기입니다.'),
        fits: { 발라드: ['어쿠스틱 발라드'], 힙합: ['로파이 힙합'], 팝: ['드림 팝'] } },
      { ...o('우아함', 'elegant', '고급스럽고 품위 있는 세련된 분위기입니다.'),
        fits: { 재즈: ['재즈 발라드', '보사노바 재즈', '컨템포러리 재즈'], 발라드: ['시네마틱 발라드'] } },
      { ...o('아련한', 'wistful', '지나간 사랑이나 기억을 떠올리는 아련한 분위기입니다.'),
        fits: { 발라드: ['팝 발라드', '어쿠스틱 발라드'], 팝: ['드림 팝', '시티 팝'], 힙합: ['로파이 힙합'] } },
      { ...o('서정적인', 'lyrical', '아름다운 멜로디와 섬세한 감정이 흐르는 분위기입니다.'),
        fits: { 발라드: ['팝 발라드', '어쿠스틱 발라드', '시네마틱 발라드'], 재즈: ['재즈 발라드'] } },
      { ...o('애틋한', 'tender', '사랑과 그리움이 섞인 부드러운 감정입니다.'),
        fits: { 발라드: ['R&B 발라드', '팝 발라드', '어쿠스틱 발라드'], 재즈: ['재즈 발라드'] } },
      { ...o('먹먹한', 'poignant', '깊은 슬픔과 긴 여운을 남기는 분위기입니다.'),
        fits: { 발라드: ['시네마틱 발라드', '팝 발라드', '록 발라드'] } },
      { ...o('씁쓸한', 'bittersweet', '슬픔과 따뜻함이 함께 있는 분위기입니다.'),
        fits: { 팝: ['인디 팝', '시티 팝', '드림 팝'], 발라드: ['어쿠스틱 발라드'], 힙합: ['멜로딕 힙합'] } },
      { ...o('고독한', 'solitary', '혼자만의 시간과 외로움을 담은 분위기입니다. 쓸쓸함(lonely)과 영어가 같아 solitary로 넣습니다.'),
        fits: { 힙합: ['로파이 힙합', '칠 힙합'], 재즈: ['재즈 발라드'], 발라드: ['어쿠스틱 발라드'] } },
      { ...o('담담한', 'understated', '감정을 과장하지 않고 차분하게 표현하는 분위기입니다.'),
        fits: { 발라드: ['어쿠스틱 발라드'], 팝: ['인디 팝', '어쿠스틱 팝'], 힙합: ['칠 힙합'] } },
      { ...o('사색적인', 'reflective', '생각에 잠기거나 자신을 돌아보는 분위기입니다.'),
        fits: { 힙합: ['로파이 힙합', '칠 힙합', '재즈 힙합'], 재즈: ['컨템포러리 재즈'], 발라드: ['어쿠스틱 발라드'] } },
      { ...o('차분한', 'calm', '자극적이지 않고 안정적인 분위기입니다.'),
        fits: { 재즈: ['보사노바 재즈', '재즈 발라드'], 힙합: ['칠 힙합', '로파이 힙합'], 팝: ['어쿠스틱 팝'] } },
      { ...o('잔잔한', 'gentle', '조용하고 부드럽게 흐르는 감정입니다.'),
        fits: { 발라드: ['어쿠스틱 발라드', '팝 발라드'], 팝: ['어쿠스틱 팝'], 재즈: ['재즈 발라드'] } },
      { ...o('신비로운', 'mysterious', '알 수 없는 매력과 호기심을 일으키는 분위기입니다.'),
        fits: { 팝: ['드림 팝'], 재즈: ['컨템포러리 재즈'], '일렉트로닉·밴드': ['트랩'] } },
      { ...o('신성한', 'ethereal', '현실을 초월한 듯 맑고 신비로운 느낌입니다.'),
        fits: { 팝: ['드림 팝'], 발라드: ['시네마틱 발라드'], '일렉트로닉·밴드': ['하우스·EDM'] } },
      { ...o('청량한', 'refreshing', '맑고 시원하며 상쾌한 느낌입니다.'),
        fits: { 팝: ['신스 팝', '시티 팝', '인디 팝'], '일렉트로닉·밴드': ['하우스·EDM'] } },
      { ...o('밝은', 'bright', '긍정적이고 화사한 분위기입니다.'),
        fits: { 팝: ['어쿠스틱 팝', '신스 팝', '시티 팝'], 재즈: ['재즈 팝'] } },
      { ...o('활기찬', 'lively', '생동감 있고 에너지가 넘치는 분위기입니다.'),
        fits: { 재즈: ['스윙 재즈'], '일렉트로닉·밴드': ['펑크', '록'], 팝: ['인디 팝'] } },
      { ...o('신나는', 'upbeat', '흥겹고 기분을 끌어올리는 분위기입니다.'),
        fits: { '일렉트로닉·밴드': ['하우스·EDM', '펑크'], 팝: ['신스 팝', '시티 팝'] } },
      { ...o('펑키한', 'funky', '리듬감 있고 개성 있는 분위기입니다.'),
        fits: { '일렉트로닉·밴드': ['펑크'], 팝: ['시티 팝'], 힙합: ['붐뱁 힙합'] } },
      { ...o('자유로운', 'free-spirited', '얽매이지 않고 개방적인 분위기입니다.'),
        fits: { 팝: ['인디 팝', '어쿠스틱 팝'], '일렉트로닉·밴드': ['록'] } },
      { ...o('세련된', 'sophisticated', '현대적이고 감각적인 분위기입니다.'),
        fits: { 재즈: ['컨템포러리 재즈', '재즈 팝'], 팝: ['시티 팝'], 발라드: ['R&B 발라드'] } },
      { ...o('관능적인', 'sensual', '감각적이고 매혹적인 분위기입니다.'),
        fits: { 발라드: ['R&B 발라드'], 재즈: ['보사노바 재즈', '재즈 발라드'] } },
      { ...o('강렬한', 'intense', '감정이나 에너지가 강하게 전달되는 분위기입니다.'),
        fits: { '일렉트로닉·밴드': ['록', '트랩'], 발라드: ['록 발라드'] } },
      { ...o('극적인', 'dramatic', '감정 변화와 긴장감이 큰 분위기입니다.'),
        fits: { 발라드: ['시네마틱 발라드', '록 발라드'], '일렉트로닉·밴드': ['록'] } },
      { ...o('긴장감 있는', 'tense', '불안과 기대가 함께 있는 분위기입니다.'),
        fits: { '일렉트로닉·밴드': ['트랩'], 발라드: ['시네마틱 발라드'], 힙합: ['붐뱁 힙합'] } },
    ] },
    { key: 'energy', type: 'single', options: [
      { ...o('낮음', 'low energy', '조용하고 잔잔하게, 배경음악처럼 흘러갑니다.'),
        fits: { 힙합: ['로파이 힙합', '칠 힙합'], 재즈: ['재즈 발라드', '보사노바 재즈'], 발라드: ['어쿠스틱 발라드'] } },
      { ...o('중간', 'medium energy', '적당히 움직임이 있는 일상적인 에너지입니다.'),
        fits: { 팝: ['시티 팝', '인디 팝'], 재즈: ['재즈 팝'], 힙합: ['붐뱁 힙합'] } },
      { ...o('높음', 'high energy', '처음부터 힘 있고 신나게 몰아칩니다.'),
        fits: { '일렉트로닉·밴드': ['하우스·EDM', '록', '펑크'], 팝: ['신스 팝'] } },
      { ...o('점점 고조', 'building energy', '조용히 시작해서 뒤로 갈수록 커지고 강해집니다.'),
        fits: { 발라드: ['록 발라드', '시네마틱 발라드'], '일렉트로닉·밴드': ['하우스·EDM'] } },
    ] },
  ] },
  { n: 7, title: 'Melody & Harmony', ko: '멜로디·화성', groups: [
    // 분위기를 정하는 건 장조/단조뿐이고 키 이름(C·A…)은 노래 높이만 바꿔서 세 가지로만 고른다.
    // 직접 고르기 전에는 6번 분위기에 맞춰 자동으로 골라진다(autoKey)
    { key: 'key', type: 'single', options: [
      o('선택 안 함', '', 'Suno가 장르와 분위기를 보고 알아서 정합니다. 잘 모르겠으면 이걸 고르세요.', ''),
      o('밝게 (Major)', 'major', '장조. 밝고 경쾌하고 희망찬 느낌입니다. 희망찬·경쾌한·로맨틱·편안한·따뜻함 분위기와 어울립니다.', 'major key'),
      o('감성 (Minor)', 'minor', '단조. 감성적이고 애틋하거나 쓸쓸한 느낌입니다. 우울한·감성적·어두운·웅장한·몽환적·애절함·쓸쓸함 분위기와 어울립니다. 신나지만 살짝 애틋한 댄스곡에도 많이 씁니다.', 'minor key'),
    ] },
    { key: 'harmony', type: 'multi', max: 2, options: [
      // fits: 3번과 같이 대표 장르부터(일반적인 장르 관행 기준)
      { ...o('중독성 훅', 'catchy hook', '한 번 들으면 귀에 맴도는 짧고 반복되는 멜로디를 강조합니다. K-pop의 핵심 요소이기도 합니다.'),
        fits: { 팝: ['신스 팝', '시티 팝', '인디 팝'], '일렉트로닉·밴드': ['하우스·EDM'], 힙합: ['멜로딕 힙합'] } },
      { ...o('서정적 멜로디', 'lyrical melody', '노래하듯 길고 부드럽게 흐르는 멜로디입니다.'),
        fits: { 발라드: ['팝 발라드', '어쿠스틱 발라드', '시네마틱 발라드'], 재즈: ['재즈 발라드'] } },
      { ...o('재즈 7th 코드', 'jazzy seventh chords', '7음을 더한 코드로 세련되고 따뜻한 화성을 냅니다. 네오소울에서도 즐겨 씁니다.'),
        fits: { 재즈: ['재즈 발라드', '컨템포러리 재즈', '스윙 재즈'], 힙합: ['로파이 힙합', '재즈 힙합', '칠 힙합'], 팝: ['시티 팝'], 발라드: ['R&B 발라드'] } },
      { ...o('단순한 팝 진행', 'simple pop chord progression', '기본 코드 3~4개를 반복하는 익숙하고 따라 부르기 쉬운 진행입니다.'),
        fits: { 팝: ['어쿠스틱 팝', '인디 팝'], 발라드: ['팝 발라드'], '일렉트로닉·밴드': ['하우스·EDM', '록'] } },
      { ...o('풍성한 화성', 'lush harmonies', '여러 음과 화음을 겹쳐 풍부하고 꽉 찬 화성을 만듭니다. 코러스·스트링스가 있을 때 효과적입니다.'),
        fits: { 발라드: ['시네마틱 발라드', 'R&B 발라드'], 재즈: ['컨템포러리 재즈'], 팝: ['시티 팝', '드림 팝'] } },
      { ...o('모달', 'modal harmony', '일반 장조·단조 대신 도리안 같은 선법을 써서 독특하고 몽환적인 분위기를 냅니다.'),
        fits: { 재즈: ['컨템포러리 재즈'], '일렉트로닉·밴드': ['펑크'], 팝: ['드림 팝'] } },
    ] },
  ] },
  { n: 8, title: 'Arrangement', ko: '편곡·구성', groups: [
    { key: 'arr', type: 'multi', max: 3, options: [
      { ...o('미니멀', 'minimal', '악기 수를 줄이고 빈 공간을 살린 담백한 편곡입니다.', 'minimal arrangement'),
        fits: { 힙합: ['칠 힙합', '로파이 힙합'], 발라드: ['어쿠스틱 발라드'], 재즈: ['재즈 발라드'] } },
      { ...o('층층이 쌓기', 'layered', '악기와 소리를 겹겹이 쌓아 풍성하고 꽉 찬 편곡입니다.', 'layered arrangement'),
        fits: { 발라드: ['시네마틱 발라드', '록 발라드'], 팝: ['드림 팝', '신스 팝'], '일렉트로닉·밴드': ['하우스·EDM'] } },
      { ...o('벌스-코러스', 'verse-chorus', '절(벌스)과 후렴(코러스)이 번갈아 나오는 대중가요 기본 구성입니다.', 'verse-chorus structure'),
        fits: { 팝: ['어쿠스틱 팝', '인디 팝', '신스 팝'], 발라드: ['팝 발라드', '록 발라드'], '일렉트로닉·밴드': ['록'] } },
      { ...o('빌드업 → 드롭', 'build-up-drop', '긴장감을 점점 끌어올린 뒤 한 번에 터뜨리는 구간을 넣습니다.', 'build-up and drop'),
        fits: { '일렉트로닉·밴드': ['하우스·EDM', '트랩'], 팝: ['신스 팝'] } },
      { ...o('브레이크다운', 'breakdown', '마지막 후렴 앞에서 악기를 덜어 내 잠시 숨을 고르는 구간을 넣습니다.', 'breakdown'),
        fits: { '일렉트로닉·밴드': ['하우스·EDM', '펑크'], 팝: ['시티 팝'], 발라드: ['록 발라드'] } },
      { ...o('후렴 강조', 'chorus-emphasis', '후렴을 가장 크고 꽉 차게 만들어 곡의 중심으로 세웁니다.', 'big, emphasized chorus'),
        fits: { 팝: ['신스 팝', '인디 팝'], 발라드: ['팝 발라드', '록 발라드'], '일렉트로닉·밴드': ['록'] } },
      { ...o('다이내믹 대비', 'dynamic-contrast', '조용한 구간과 큰 구간의 차이를 크게 두어 극적으로 만듭니다.', 'strong dynamic contrast'),
        fits: { 발라드: ['시네마틱 발라드', '록 발라드'], '일렉트로닉·밴드': ['록', '하우스·EDM'] } },
      // 페이드아웃 엔딩은 1번 아웃트로로 옮겼다
    ] },
  ] },
  { n: 9, title: 'Sound & Mixing', ko: '사운드·믹싱', groups: [
    { key: 'mix', type: 'multi', max: 3, options: [
      { ...o('로파이 따뜻함', 'warm lo-fi mix', '고음을 살짝 깎고 잡음을 더해 오래된 녹음처럼 포근하게 들리게 합니다.'),
        fits: { 힙합: ['로파이 힙합', '칠 힙합', '재즈 힙합'] } },
      { ...o('빈티지 아날로그', 'vintage analog warmth', '70~80년대 아날로그 장비로 녹음한 듯 따뜻하고 두툼한 소리입니다.'),
        fits: { 팝: ['시티 팝'], '일렉트로닉·밴드': ['펑크', '록'], 재즈: ['스윙 재즈', '재즈 발라드'] } },
      { ...o('깔끔한 모던', 'polished modern production', '요즘 차트 곡처럼 선명하고 깨끗하게 다듬은 소리입니다. K-pop의 기본 사운드이기도 합니다.'),
        fits: { 팝: ['신스 팝', '어쿠스틱 팝'], '일렉트로닉·밴드': ['하우스·EDM', '트랩'], 발라드: ['팝 발라드'] } },
      { ...o('넓은 스테레오', 'wide stereo', '소리를 좌우로 넓게 펼쳐 공간이 넓게 느껴지게 합니다.'),
        fits: { '일렉트로닉·밴드': ['하우스·EDM'], 팝: ['드림 팝', '신스 팝'], 발라드: ['시네마틱 발라드'] } },
      { ...o('리버브 풍부', 'lush reverb', '넓은 공간에서 울리는 듯한 잔향을 넉넉하게 줍니다. 앰비언트에서도 많이 씁니다.'),
        fits: { 발라드: ['시네마틱 발라드', '팝 발라드'], 팝: ['드림 팝'], 재즈: ['재즈 발라드'] } },
      { ...o('펀치감 드럼', 'punchy drums', '킥과 스네어가 또렷하고 세게 때리는 드럼 소리입니다.'),
        fits: { 힙합: ['붐뱁 힙합', '멜로딕 힙합'], '일렉트로닉·밴드': ['트랩', '록', '하우스·EDM'], 팝: ['인디 팝'] } },
      { ...o('테이프 질감', 'tape saturation', '카세트·릴 테이프 특유의 살짝 찌그러진 따뜻한 질감을 더합니다.'),
        fits: { 힙합: ['로파이 힙합', '붐뱁 힙합'], 팝: ['시티 팝', '인디 팝'], '일렉트로닉·밴드': ['펑크'] } },
      { ...o('은은한 리버브', 'subtle reverb', '잔향을 살짝만 줘서 소리가 또렷하면서도 자연스럽게 퍼지게 합니다. 리버브 풍부와는 반대입니다.'),
        fits: { 팝: ['어쿠스틱 팝', '인디 팝'], 발라드: ['어쿠스틱 발라드'], 재즈: ['보사노바 재즈'] } },
      { ...o('자연스러운 강약', 'natural dynamics', '소리를 너무 눌러 평평하게 만들지 않고 연주의 세고 여린 차이를 살립니다.'),
        fits: { 재즈: ['재즈 발라드', '스윙 재즈'], 발라드: ['어쿠스틱 발라드', '시네마틱 발라드'] } },
      { ...o('전면 보컬', 'upfront vocals', '보컬을 반주보다 앞에 또렷하게 세워 가사가 잘 들리게 합니다. 연주곡이면 고르지 마세요.'),
        fits: { 발라드: ['팝 발라드', 'R&B 발라드'], 팝: ['어쿠스틱 팝', '시티 팝'], 힙합: ['멜로딕 힙합'] } },
    ] },
  ] },
  { n: 10, title: 'Vocal Style', ko: '보컬', groups: [
    { key: 'vocal', type: 'single', options: [
      // 남성·여성, 한국어·영어는 장르와 관계가 없어(성별을 장르에 묶으면 근거 없는 고정관념이 됨) 장르 줄을 넣지 않는다
      { ...o('연주곡', 'instrumental', '노래 없이 악기로만 만듭니다. 보컬 톤·언어 선택이 꺼지고, 제외 항목에 vocals가 자동으로 들어갑니다.'),
        fits: { 힙합: ['로파이 힙합', '칠 힙합'], 재즈: ['스윙 재즈', '컨템포러리 재즈'], '일렉트로닉·밴드': ['하우스·EDM'] } },
      o('남성', 'male vocals', '남성 보컬이 부릅니다.'),
      o('여성', 'female vocals', '여성 보컬이 부릅니다.'),
      { ...o('듀엣', 'male and female duet', '남녀가 주고받거나 함께 부르는 듀엣입니다.'),
        fits: { 발라드: ['팝 발라드', 'R&B 발라드'], 팝: ['시티 팝'] } },
      { ...o('합창', 'choir', '여러 명이 함께 부르는 합창입니다.'),
        fits: { 발라드: ['시네마틱 발라드'], '일렉트로닉·밴드': ['록'] } },
    ] },
    { key: 'tone', type: 'multi', max: 2, needsVocal: true, options: [
      { ...o('숨소리 섞인', 'breathy', '숨이 섞여 가볍고 속삭이는 듯한 음색입니다.'),
        fits: { 팝: ['드림 팝', '인디 팝'], 재즈: ['보사노바 재즈'], 발라드: ['어쿠스틱 발라드'] } },
      { ...o('소울풀', 'soulful', '감정을 깊게 담아 굴리듯 부르는 소울 창법입니다.'),
        fits: { 발라드: ['R&B 발라드'], 재즈: ['재즈 팝'], '일렉트로닉·밴드': ['펑크'] } },
      { ...o('파워풀', 'powerful', '성량이 크고 고음이 시원하게 뻗는 목소리입니다.'),
        fits: { 발라드: ['록 발라드', '팝 발라드'], '일렉트로닉·밴드': ['록'] } },
      { ...o('허스키', 'raspy', '거칠고 살짝 갈라지는 매력적인 목소리입니다.'),
        fits: { '일렉트로닉·밴드': ['록'], 발라드: ['록 발라드'], 재즈: ['재즈 발라드'] } },
      { ...o('속삭이듯', 'whispery', '귓속말하듯 아주 작고 가깝게 부릅니다.'),
        fits: { 팝: ['드림 팝'], 재즈: ['보사노바 재즈'], 힙합: ['칠 힙합'] } },
      { ...o('부드러운', 'smooth', '매끄럽고 편안하게 흐르는 음색입니다.'),
        fits: { 재즈: ['재즈 발라드', '재즈 팝'], 발라드: ['R&B 발라드'], 팝: ['시티 팝'] } },
      { ...o('감성적인', 'emotional', '감정을 듬뿍 실어 부르는 목소리입니다.'),
        fits: { 발라드: ['팝 발라드', 'R&B 발라드', '록 발라드'], 힙합: ['멜로딕 힙합'] } },
      { ...o('담담한', 'understated', '감정을 과장하지 않고 차분하게 부르는 목소리입니다.'),
        fits: { 발라드: ['어쿠스틱 발라드'], 팝: ['인디 팝', '어쿠스틱 팝'], 힙합: ['칠 힙합'] } },
      { ...o('청아한', 'clear', '맑고 깨끗하게 울리는 목소리입니다.'),
        fits: { 발라드: ['팝 발라드', '어쿠스틱 발라드'], 팝: ['어쿠스틱 팝', '드림 팝'] } },
    ] },
    { key: 'lang', type: 'single', needsVocal: true, options: [
      o('한국어', 'korean lyrics', '한국어로 부르게 합니다. 가사 칸에 한국어 가사를 넣으면 더 정확합니다.'),
      o('영어', 'english lyrics', '영어로 부르게 합니다. 가사 칸에 영어 가사를 넣으면 더 정확합니다.'),
    ] },
  ] },
  { n: 11, title: 'Exclusions', ko: '제외', groups: [
    { key: 'excl', type: 'multi', max: 11, options: [
      o('보컬', 'vocals', '노래 없이 연주곡으로 만들 때 고릅니다. 10번에서 "연주곡"을 고르면 자동으로 들어갑니다.'),
      o('오토튠', 'autotune', '음정을 기계적으로 보정해서 로봇처럼 들리는 보컬 효과를 뺍니다.'),
      o('EDM 드롭', 'edm drop', '빌드업 뒤에 전자음이 한꺼번에 터지는 "드롭" 구간을 뺍니다.'),
      o('강한 디스토션', 'heavy distortion', '메탈 기타처럼 지글거리며 강하게 찌그러지는 소리를 뺍니다.'),
      o('랩', 'rap', '노래 대신 랩 파트가 들어가지 않게 합니다.'),
      o('기타 솔로', 'guitar solo', '곡 중간에 길게 나오는 일렉 기타 솔로를 뺍니다.'),
      o('과한 리버브', 'excessive reverb', '소리가 멀고 뭉개지게 만드는 과한 잔향을 줄입니다.'),
      o('808', '808 bass', '트랩에서 쓰는, 묵직하게 길게 울리는 808 저음을 뺍니다.'),
      o('긴 인트로', 'long intro', '도입부가 길게 늘어지지 않고 바로 본 곡으로 들어가게 합니다.'),
      o('페이드아웃', 'fade-out', '소리가 점점 작아지며 흐지부지 끝나지 않게 합니다. 1번 아웃트로에서 페이드아웃을 고르면 선택할 수 없습니다.'),
      o('보컬 애드리브', 'vocal ad-libs', '"yeah", "oh" 같은 즉흥 추임새를 넣지 않게 합니다.'),
    ] },
  ] },
];

// 선택지 en → 한글, 항목별(곡 분석 결과 칸에서 씀). 예: OPTION_KO.feel['driving beat'] → '드라이빙'
const OPTION_KO = Object.fromEntries(SB_STEPS.flatMap((st) => st.groups).filter((g) => g.options)
  .map((g) => [g.key, Object.fromEntries(g.options.map((x) => [x.en, x.ko]))]));

const SB_KEY = 'music.suno.v1';
// 11번 제외 항목은 보컬만 빼고 모두 켜 둔다(보컬은 10번에서 연주곡을 고를 때만 자동으로 들어감)
// 11번 제외 항목은 기본으로 아무것도 고르지 않는다(2026-11-08 사용자 요청). 예전 기본값(보컬 외 전체)은 아래에서 한 번 비운다
const EXCL_OLD_DEFAULT = () => SB_STEPS.find((st) => st.n === 11).groups[0].options.map((x) => x.en).filter((en) => en !== 'vocals');
const SB_DEFAULT = () => ({
  intro: '', outro: '', main: '', bpm: 120, feel: [], genre: '', genreCustom: '', support: [], mood: [], energy: '',
  key: '', keyManual: false, harmony: [], arr: [], mix: [], vocal: '', tone: [], lang: '', excl: [],
  custom: {}, // 1~11번 직접 추가: { '3': [{ en: 'bouncy groove', ko: '통통 튀는 그루브' }], ... }
});
let sb = SB_DEFAULT();
try {
  const saved = JSON.parse(localStorage.getItem(SB_KEY) || '{}');
  for (const [k, v] of Object.entries(sb)) {
    if (k in saved && Array.isArray(v) === Array.isArray(saved[k]) && typeof v === typeof saved[k]) sb[k] = saved[k];
  }
  // 예전 기본값(보컬 외 전체)이 그대로 남아 있으면 한 번만 비운다. 직접 골라 바꾼 제외 항목은 그대로 둔다
  if (!localStorage.getItem('music.suno.exclNoDefault')) {
    const old = EXCL_OLD_DEFAULT();
    if (sb.excl.length === old.length && old.every((x) => sb.excl.includes(x))) sb.excl = [];
    localStorage.setItem('music.suno.exclNoDefault', '1');
  }
} catch {}
// 직접 추가 값의 모양이 깨졌으면(예전 버전·손상) 버린다
sb.custom = Object.fromEntries(Object.entries(sb.custom ?? {})
  .filter(([n, v]) => /^(?:[1-9]|1[01])$/.test(n) && Array.isArray(v))
  .map(([n, v]) => [n, v.filter((x) => typeof x?.en === 'string' && x.en.trim()).slice(0, 10)]));
// 지웠거나 다른 브라우저에서 만든 자동 추가 장르를 가리키는 저장값은 비운다(스타일에 한글 장르 이름이 들어가지 않게)
if (sb.genre && !GENRE_EN[sb.genre] && !customGenre(sb.genre)) sb.genre = '';
// 예전에는 페이드아웃이 8번 편곡에 있었다 → 1번 아웃트로로 옮긴다
if (sb.arr.includes('fade-out')) {
  sb.arr = sb.arr.filter((a) => a !== 'fade-out');
  sb.outro ||= 'fade-out';
}

// 예전에는 'E major'처럼 키 이름까지 골랐다 → 장조/단조만 남기고, 직접 고른 값으로 본다
if (sb.key && sb.key !== 'major' && sb.key !== 'minor') {
  sb.key = sb.key.endsWith('minor') ? 'minor' : 'major';
  sb.keyManual = true;
}

// 7번 자동 선택: 6번 분위기가 한쪽으로만 모이면 그쪽, 섞였거나 없으면 '선택 안 함'
const BRIGHT_MOODS = ['uplifting', 'playful', 'romantic', 'chill', 'warm', 'refreshing', 'bright', 'lively', 'upbeat', 'free-spirited'];
const DARK_MOODS = ['melancholic', 'emotional', 'dark', 'epic', 'dreamy', 'yearning', 'lonely', 'wistful', 'poignant', 'solitary', 'mysterious', 'tense'];
function autoKey(mood) {
  const bright = mood.some((m) => BRIGHT_MOODS.includes(m));
  const dark = mood.some((m) => DARK_MOODS.includes(m));
  return bright === dark ? '' : bright ? 'major' : 'minor';
}
const saveSb = () => { try { localStorage.setItem(SB_KEY, JSON.stringify(sb)); } catch {} };

const sbEl = { form: $('#sb-form') };
const hasVocal = () => sb.vocal && sb.vocal !== 'instrumental';

/* ---------------- 제외 항목 ---------------- */
// 11번에서 고른 값 + 연주곡이면 vocals. Style of Music 11번 줄에 'no …'로 들어간다
// 직접 추가 값 중 켜 둔 것(off가 아닌 것)만 스타일에 넣는다
const customOf = (n, s = sb) => (s.custom?.[n] ?? []).filter((x) => !x.off).map((x) => x.en);
const excludeWords = (s = sb) => [...new Set([...s.excl, ...customOf(11, s), ...(s.vocal === 'instrumental' ? ['vocals'] : [])])];

const usesTrap = () => sb.main === 'trap' || sb.support.includes('trap');
// 제외 항목 중 지금 고른 다른 값과 부딪치는 것: [제외 값, 이유]
const EXCL_CONFLICTS = [
  ['vocals', () => hasVocal(), '10번에서 보컬을 골라서 보컬은 제외할 수 없습니다'],
  ['808 bass', usesTrap, '트랩 드럼(808 포함)을 골라서 808은 제외할 수 없습니다'],
  ['edm drop', () => sb.arr.includes('build-up-drop'), '8번에서 빌드업 → 드롭을 골라서 EDM 드롭은 제외할 수 없습니다'],
  ['excessive reverb', () => sb.mix.includes('lush reverb'), '9번에서 리버브 풍부를 골라서 과한 리버브는 제외할 수 없습니다'],
  ['fade-out', () => sb.outro === 'fade-out', '1번에서 페이드아웃 아웃트로를 골라서 페이드아웃은 제외할 수 없습니다'],
];
const exclConflict = (en) => EXCL_CONFLICTS.find(([v, on]) => v === en && on());

// 나중에 고른 값과 부딪치는 제외 항목은 자동으로 해제하고 알려 준다
// 해제한 이유 목록을 돌려준다. quiet면 알림 없이 정리만(페이지를 열 때, 다른 알림과 합쳐 보여 줄 때)
function resolveConflicts(quiet = false) {
  const removed = EXCL_CONFLICTS.filter(([v, on]) => on() && sb.excl.includes(v));
  if (!removed.length) return [];
  sb.excl = sb.excl.filter((x) => !removed.some(([v]) => v === x));
  const why = removed.map(([, , w]) => w);
  if (!quiet) flash(`제외 항목에서 해제했습니다: ${why.join(' · ')}`, 'warn');
  return why;
}

/* ---------------- 화면 ---------------- */
// 마우스를 올리면 보이는 말풍선(악기 카드와 같은 .desc 스타일). 설명과 실제로 들어가는 영어 키워드를 함께 보여 줌
function tipEl(tip, en) {
  const t = document.createElement('span');
  t.className = 'desc';
  t.innerHTML = `${tip}${en ? `<em>출력: ${en}</em>` : ''}`;
  return t;
}

function chip(label, on, onClick, disabled = false, tip = '', en = '') {
  const b = document.createElement('button');
  b.className = 'sb-chip';
  b.append(Object.assign(document.createElement('span'), { className: 'lbl', textContent: label }));
  if (tip) b.append(tipEl(tip, en));
  b.setAttribute('aria-pressed', String(on));
  b.disabled = disabled;
  b.onclick = onClick;
  return b;
}

const MULTI_NAME = { feel: '리듬 느낌', support: '반주 악기', mood: '분위기', harmony: '멜로디·화성', arr: '편곡·구성', mix: '사운드·믹싱', tone: '보컬 톤', excl: '제외 항목' };

// 개수 제한은 두지 않는다(2026-11-10 사용자 요청). 권장 개수(max)를 넘기는 순간에만 안내한다
function toggleMulti(key, value, max) {
  const arr = sb[key];
  if (arr.includes(value)) sb[key] = arr.filter((x) => x !== value);
  else sb[key] = [...arr, value];
  commit();
  if (max && sb[key].length === max + 1) {
    flash(`${MULTI_NAME[key]}을(를) ${max}개보다 많이 골랐습니다. 많이 고르면 Suno가 어느 쪽으로도 뚜렷하게 가지 못하고, 스타일이 1,000자를 넘으면 일부가 빠질 수 있어요.`, 'warn');
  }
}

/* 1~11번 직접 추가: 선택지에 없는 값을 적어 넣는다. 영어는 그대로, 한글은 허브 번역(/api/music/translate)으로 영어로 바꿔 넣는다.
 * 추가한 값은 칩으로 보이고(×로 지움) 그 번호 줄의 목록형·문장형 스타일에 들어간다. 11번은 제외(Exclude Styles)로 들어간다 */
const CUSTOM_MAX = 10;
const HANGUL_RE = /[가-힣ㄱ-ㅎㅏ-ㅣ]/;
async function addCustom(n, raw, input) {
  const text = raw.trim().replace(/\s+/g, ' ').slice(0, 120);
  if (!text) return;
  const list = sb.custom[n] ?? [];
  if (list.length >= CUSTOM_MAX) return flash(`직접 추가는 항목마다 ${CUSTOM_MAX}개까지입니다.`, 'warn');
  let en = text;
  if (HANGUL_RE.test(text)) {
    input.readOnly = true; // 번역하는 동안 다시 Enter를 눌러도 두 번 들어가지 않게
    input.classList.add('busy');
    input.title = '번역 중…';
    try {
      const r = await fetch('/api/music/translate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text }) });
      const data = await r.json().catch(() => null);
      if (!r.ok || !Array.isArray(data?.lines)) throw new Error(data?.error || ([404, 405, 501].includes(r.status) ? 'NO_SERVER' : `HTTP ${r.status}`));
      en = data.lines.join(' ').replace(/[.\s]+$/, '').trim();
      if (!en || HANGUL_RE.test(en)) throw new Error('번역 결과가 비었습니다');
    } catch (e) {
      input.readOnly = false;
      input.classList.remove('busy');
      input.title = '';
      return flash(e.message === 'NO_SERVER'
        ? '한글 번역은 허브가 있는 배포 사이트에서만 됩니다. 로컬에서는 영어로 적어 주세요.'
        : `번역하지 못했습니다: ${e.message}`, 'error');
    }
  }
  en = en.replace(/[.\s]+$/, '');
  if (list.some((x) => x.en.toLowerCase() === en.toLowerCase())) { renderSb(); return flash('이미 추가한 값입니다.', 'warn'); }
  sb.custom = { ...sb.custom, [n]: [...list, { en, ko: en === text ? '' : text }] };
  commit();
  $(`#sb-form .sb-custom-input[data-n="${n}"]`)?.focus(); // 다시 그린 같은 칸에 커서를 두어 이어서 입력
  flash(`${n}번에 '${en}'을(를) 추가했습니다.`, 'ok');
}
// 칩을 누르면 켜기/끄기(값은 남기고 스타일에서만 뺀다), ×는 삭제
function toggleCustom(n, i) {
  sb.custom = { ...sb.custom, [n]: (sb.custom[n] ?? []).map((x, j) => (j === i ? { ...x, off: !x.off } : x)) };
  commit();
}
function removeCustom(n, i) {
  const list = (sb.custom[n] ?? []).filter((_, j) => j !== i);
  const next = { ...sb.custom };
  if (list.length) next[n] = list; else delete next[n];
  sb.custom = next;
  commit();
}
function customGroup(step) {
  const n = String(step.n);
  const box = document.createElement('div');
  box.className = 'sb-group sb-custom';
  (sb.custom[n] ?? []).forEach((x, i) => {
    // 말풍선: 내가 적은 말(한글이면 원문) · 들어가는 곳 · 켜기/끄기 안내, 아래에 출력(실제로 들어가는 말)
    const where = n === '11' ? 'Exclude Styles 칸에 들어갑니다.' : `스타일의 ${step.n}.${step.title} 줄(문장형은 해당 문장)에 들어갑니다.`;
    const tip = [
      x.ko ? `입력: ${esc(x.ko)}` : '직접 적은 값',
      x.off ? '꺼져 있어 스타일에 들어가지 않습니다. 누르면 다시 켭니다.' : `${where} 누르면 끄고, ×로 지웁니다.`,
    ].join('<br>');
    const c = chip(x.en, !x.off, () => toggleCustom(n, i), false, tip, esc(n === '11' ? `no ${x.en}` : x.en));
    c.classList.add('is-custom');
    const del = Object.assign(document.createElement('button'), { type: 'button', className: 'sb-chip-del', textContent: '×', title: `'${x.en}' 지우기` });
    del.onclick = () => removeCustom(n, i);
    const wrap = Object.assign(document.createElement('span'), { className: 'sb-chip-wrap' });
    wrap.append(c, del);
    box.append(wrap);
  });
  const input = Object.assign(document.createElement('input'), {
    type: 'text', className: 'sb-custom-input', maxLength: 120, spellcheck: false,
    placeholder: n === '11' ? '+ 뺄 것 적고 Enter (예: 휘파람)' : '+ 직접 적고 Enter (영어·한글)',
  });
  input.setAttribute('aria-label', `${step.n}번 ${step.ko} 직접 추가`);
  input.dataset.n = n;
  // Enter로 추가한다(한글 조합 중 Enter는 무시)
  input.onkeydown = (e) => { if (e.key === 'Enter' && !e.isComposing && !input.readOnly) { e.preventDefault(); addCustom(n, input.value, input); } };
  box.append(input);
  return box;
}

// 여러 개 고르는 항목: 'n개 선택 · 권장 max개 이하' 표시. 권장 개수를 넘으면 안내 색으로
function limitHint(box, key, max) {
  const n = sb[key].length;
  const over = n > max;
  const h = Object.assign(document.createElement('small'), {
    className: `sb-hint${over ? ' full' : ''}`,
    textContent: over ? `${n}개 선택 · 권장 ${max}개 이하라 스타일이 흐려질 수 있어요` : `${n}개 선택 · 권장 ${max}개 이하`,
  });
  box.append(h);
}

let sbGenreTab = 0;
// 선택된 세부 장르가 들어 있는 장르 탭을 연다(불러오기·새로고침 뒤에도 선택이 보이게)
const syncGenreTab = () => {
  const cat = customGenre(sb.genre)?.cat;
  const i = GENRES.findIndex((g) => g.name === cat || g.items.some((it) => it.name === sb.genre));
  if (i >= 0) sbGenreTab = i;
};
// 말풍선: 설명 아래에 '장르 / 세부 장르' 줄(대표 장르부터)을 붙인다
const withFits = (tip, x) => tip + (x.fits
  ? `<span class="fits">${Object.entries(x.fits).map(([gr, subs]) => `<span>${gr} / ${subs.join(', ')}</span>`).join('')}</span>`
  : '');

function renderGroup(g) {
  const box = document.createElement('div');
  box.className = 'sb-group';
  // 한 항목에 그룹이 여럿이면(예: 1번 인트로·아웃트로) 앞에 작은 이름을 붙여 구분한다
  if (g.label) box.append(Object.assign(document.createElement('span'), { className: 'sb-glabel', textContent: g.label }));
  const off = g.needsVocal && !hasVocal();
  if (g.type === 'single') {
    // 다시 누르면 해제. 값이 ''인 선택지(예: 인트로 없음)는 '아무것도 안 고름'과 같은 상태
    g.options.forEach((x) => box.append(chip(x.ko, sb[g.key] === x.en, () => {
      sb[g.key] = sb[g.key] === x.en ? '' : x.en;
      if (g.key === 'key') sb.keyManual = true; // 직접 고르면 6번 분위기에 따른 자동 선택을 끈다
      commit();
    }, off, withFits(x.tip, x), x.shown ?? x.en)));
    // 곡 분석에서 가져와 선택지에 없는 값(예: 인트로 'electronic drums')은 따로 보여 주고 누르면 지운다
    if (sb[g.key] && !g.options.some((x) => x.en === sb[g.key])) {
      const c = chip(`분석: ${sb[g.key]}`, true, () => { sb[g.key] = ''; commit(); }, off);
      c.title = '곡 분석에서 가져온 값(누르면 제거)';
      box.append(c);
    }
  } else if (g.type === 'multi') {
    g.options.forEach((x) => {
      const conflict = g.key === 'excl' && exclConflict(x.en);
      const tip = withFits(conflict ? `${x.tip}<br>(${conflict[2]})` : x.tip, x);
      box.append(chip(x.ko, sb[g.key].includes(x.en), () => toggleMulti(g.key, x.en, g.max), off || !!conflict, tip, x.shown ?? x.en));
    });
    if (g.max < g.options.length) limitHint(box, g.key, g.max);
  } else if (g.type === 'select') {
    const s = document.createElement('select');
    s.className = 'sb-select';
    g.options.forEach((x) => s.append(new Option(x.ko, x.en, false, sb[g.key] === x.en)));
    s.onchange = () => { sb[g.key] = s.value; commit(); };
    if (g.tip) {
      const wrap = Object.assign(document.createElement('span'), { className: 'sb-tipwrap' });
      wrap.append(s, tipEl(g.tip, 'Style: (선택한 키) key — 예: A minor key'));
      box.append(wrap);
    } else box.append(s);
  } else if (g.type === 'number') {
    const i = Object.assign(document.createElement('input'), { type: 'number', min: g.min, max: g.max, value: sb[g.key], className: 'sb-num' });
    i.onchange = () => {
      const v = Math.round(Number(i.value));
      if (i.value.trim() !== '' && Number.isFinite(v) && v > 0) sb[g.key] = Math.max(g.min, Math.min(g.max, v));
      commit(); // 잘못된 값이면 이전 값으로 다시 그려짐
    };
    const wrap = Object.assign(document.createElement('span'), { className: 'sb-tipwrap' });
    wrap.append(i, Object.assign(document.createElement('span'), { className: 'sb-unit', textContent: g.unit }));
    if (g.tip) wrap.append(tipEl(g.tip));
    box.append(wrap);
  } else if (g.type === 'instrument') {
    const s = document.createElement('select');
    s.className = 'sb-select';
    s.append(new Option('선택 안 함', ''));
    CATEGORIES.forEach((c) => {
      const og = document.createElement('optgroup');
      og.label = c.name;
      INSTRUMENTS.filter((d) => d.cat === c.id).forEach((d) => og.append(new Option(`${d.ko} (${d.en})`, d.id, false, sb.main === d.id)));
      s.append(og);
    });
    s.onchange = () => { sb.main = s.value; sb.support = sb.support.filter((id) => id !== s.value); commit(); };
    const wrap = Object.assign(document.createElement('span'), { className: 'sb-tipwrap' });
    const d = byId[sb.main];
    const tip = '곡을 이끄는 중심 악기입니다. 스타일에서 가장 앞쪽에 들어가 소리의 색깔을 크게 좌우합니다.'
      + (d ? `<br><b class="tip-sub">${d.ko}</b>${d.desc}` : '');
    wrap.append(s, tipEl(tip, d ? SUNO_TERM[d.id] : ''));
    box.append(wrap);
  } else if (g.type === 'instruments') {
    INSTRUMENTS.forEach((d) => {
      if (d.id !== sb.main) {
        box.append(chip(d.ko, sb.support.includes(d.id), () => toggleMulti('support', d.id, g.max), false, d.desc, SUNO_TERM[d.id]));
        return;
      }
      // 주 악기로 고른 악기는 반주에 겹쳐 넣지 않는다. 누르면 주 악기에서 빼고 반주로 옮긴다
      const c = chip(`${d.ko} · 주 악기`, false, () => {
        sb.main = '';
        sb.support = [...sb.support, d.id];
        commit();
        flash(`${d.ko}을(를) 주 악기에서 반주 악기로 옮겼습니다. 2번에서 주 악기를 다시 골라 주세요.`, 'ok');
      }, false, `${d.desc}<br>(2번 주 악기로 골라 둔 악기입니다. 누르면 주 악기에서 빼고 반주 악기로 옮깁니다)`, SUNO_TERM[d.id]);
      c.classList.add('is-main');
      box.append(c);
    });
    if (sb.support.length) box.append(Object.assign(document.createElement('small'), { className: 'sb-hint', textContent: `${sb.support.length}개 선택` }));
  } else if (g.type === 'genre') {
    const tabs = document.createElement('div');
    tabs.className = 'sb-gtabs';
    GENRES.forEach((gr, i) => {
      const t = chip(gr.name, i === sbGenreTab, () => { sbGenreTab = i; renderSb(); });
      t.classList.add('sb-gtab');
      tabs.append(t);
    });
    box.append(tabs);
    GENRES[sbGenreTab].items.forEach((it) => box.append(chip(it.name, sb.genre === it.name, () => {
      sb.genre = sb.genre === it.name ? '' : it.name;
      // BPM은 3번에서 정한 값을 그대로 둔다(장르의 BPM은 말풍선에 추천값으로만 보여 줌)
      commit();
    }, false, `${GENRE_DESC[it.name]}<br>추천 ${it.bpm} BPM · ${it.prog.join(' – ')} (믹서 추천 조합 기준)`, genreLine(it.name))));
    // 곡 분석에서 자동으로 추가한 세부 장르(✦). × 로 목록에서 지운다
    customGenres.filter((cg) => cg.cat === GENRES[sbGenreTab].name).forEach((cg) => {
      const c = chip(`${cg.name} ✦`, sb.genre === cg.name, () => { sb.genre = sb.genre === cg.name ? '' : cg.name; commit(); },
        false, `곡 분석에서 자동으로 추가한 장르입니다(분석: ${cg.src}). 오른쪽 ×로 지울 수 있어요.`, cg.en);
      c.classList.add('is-custom');
      const del = Object.assign(document.createElement('button'), { type: 'button', className: 'sb-chip-del', textContent: '×', title: `'${cg.name}' 장르를 목록에서 지우기` });
      del.onclick = () => removeCustomGenre(cg.name);
      const wrap = Object.assign(document.createElement('span'), { className: 'sb-chip-wrap' });
      wrap.append(c, del);
      box.append(wrap);
    });
    if (sb.genreCustom) {
      const c = chip(`분석: ${sb.genreCustom}`, true, () => { sb.genreCustom = ''; commit(); });
      c.title = '곡 분석에서 가져온 장르(누르면 제거)';
      box.append(c);
    }
  }
  return box;
}

/* ---------------- Theme (1번 위) ----------------
 * 곡의 주제·리듬·분위기. 직접 적거나, [곡 분석 불러오기]하면 곡 분석 ②의 원곡 정보로 채워진다.
 * '주제: …' 같은 한글 줄은 사람이 보는 메모라서 ':' 뒤의 영어 문장만 스타일 맨 앞에 들어간다
 * (':'로 시작하는 줄이 없으면 한글이 없는 줄만 쓴다). localStorage 키는 예전 Concept 것을 그대로 쓴다 */
const CONCEPT_KEY = 'music.suno.concept';
// 예전 버전의 기본 내용 — 저장된 값이 이것과 같으면 비운다
const CONCEPT_LEGACY_DEFAULT = `① 속이 뻥 뚫리는 클라이맥스
: Short breakdown and rising snare build-up, then an explosive, euphoric, cathartic final chorus with a key change up and soaring high notes
② 중독성 있는 가사와 멜로디
: Extremely catchy, addictive sing-along chorus hook with repetitive lyrics and an earworm synth lead melody, plus a post-chorus vocal chop hook
③ 청량한 여성 보컬
: Crisp, airy, refreshing female vocals with a sparkling, clear tone, no male vocals
④ 보컬 없이 신스 베이스로 경쾌한 인트로
: Start immediately with a solo bouncy, groovy synth bass riff, punchy drums enter after 2 bars, instrumental intro with no vocals, no slow intro`;
let concept = '';
try {
  const v = localStorage.getItem(CONCEPT_KEY) ?? '';
  concept = v.replace(/\n+/g, '\n') === CONCEPT_LEGACY_DEFAULT.replace(/\n+/g, '\n') ? '' : v;
  // 없어진 컨셉 도우미의 저장값은 정리한다
  localStorage.removeItem('music.suno.helper');
  localStorage.removeItem('music.suno.conceptManual');
} catch {}

const HANGUL = /[가-힣ㄱ-ㅎㅏ-ㅣ]/;
// Theme 칸 → [{ en, ko, untranslated? }] 순서대로: '한글 줄 + : 영어 줄' 짝, 영어만 쓴 줄, 영어 짝이 없는 한글 줄(untranslated)
const koThemeClean = (l) => l.replace(/^(주제|리듬|분위기)\s*[:：]\s*/, '').replace(/\(영어만\)/, '').replace(/[.\s]+$/, '').trim();
function conceptPairs(text = concept) {
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  const out = [];
  lines.forEach((l, i) => {
    // ': 한글'처럼 영어 자리에 한글을 쓴 줄도 번역할 줄로 본다(번역하면 그 줄을 ': 영어'로 바꾸고 한글은 위 줄로 남긴다)
    if (/^[:：]/.test(l) && HANGUL.test(l)) {
      const ko = koThemeClean(l.slice(1).trim());
      if (ko) out.push({ en: '', ko, untranslated: true, line: i, colon: true });
    } else if (/^[:：]/.test(l)) {
      const prev = lines[i - 1];
      out.push({ en: l.slice(1).trim().replace(/[.\s]+$/, ''), ko: prev && HANGUL.test(prev) && !/^[:：]/.test(prev) ? koThemeClean(prev) : '' });
    } else if (!HANGUL.test(l)) out.push({ en: l.replace(/[.\s]+$/, ''), ko: '' });
    else if (koThemeClean(l)) {
      // 한글 줄은 바로 아래가 ': 영어'(또는 같은 뜻의 ': 한글')일 때만 짝이 있는 것. 아니면 번역할 줄
      const next = lines[i + 1] ?? '';
      const paired = /^[:：]/.test(next) && (!HANGUL.test(next) || koThemeClean(next.slice(1).trim()) === koThemeClean(l));
      if (!paired) out.push({ en: '', ko: koThemeClean(l), untranslated: true, line: i });
    }
  });
  return out;
}
// 영어 Theme 문장(영어 스타일·가사 탭 주제(EN)에 쓰는 것): 영어 짝이 없는 한글 줄은 빼고
function conceptParts(text = concept) {
  return conceptPairs(text).map((p) => p.en).filter(Boolean);
}
// [생성] 전에: 영어 짝이 없는 한글 Theme 줄을 영어로 번역해 바로 아래에 ': 영어' 줄로 넣는다(허브 번역). 못 하면 false
async function translateThemeLines() {
  const un = conceptPairs().filter((p) => p.untranslated);
  if (!un.length) return true;
  try {
    const r = await fetch('/api/music/translate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: un.map((p) => p.ko).join('\n').slice(0, 500) }) });
    const data = await r.json().catch(() => null);
    if (!r.ok || !Array.isArray(data?.lines) || data.lines.length < un.length) throw new Error(data?.error || 'NO_SERVER');
    const lines = concept.split('\n').map((l) => l.trim()).filter(Boolean);
    // 뒤에서부터 넣어야 앞 줄 번호가 밀리지 않는다
    [...un].reverse().forEach((p) => {
      const en = String(data.lines[un.indexOf(p)] ?? '').trim().replace(/[.\s]+$/, '');
      if (!en || HANGUL.test(en)) return;
      if (!p.colon) { lines.splice(p.line + 1, 0, `: ${en}`); return; }
      // ': 한글' 줄 → 한글은 바로 위 한글 줄로 남기고(이미 한글 줄이 있으면 그대로) 그 줄은 ': 영어'로
      const prev = lines[p.line - 1];
      const hasKo = prev && HANGUL.test(prev) && !/^[:：]/.test(prev) && koThemeClean(prev) === p.ko; // 위 줄이 같은 뜻의 한글일 때만 그대로 둔다
      lines.splice(p.line, 1, ...(hasKo ? [] : [p.ko]), `: ${en}`);
    });
    setConcept(lines.join('\n'));
    return true;
  } catch {
    return false;
  }
}

// renderSb가 행을 매번 새로 그려도 입력 중인 내용이 사라지지 않게 Theme 행은 한 번만 만들어 재사용한다
const conceptRow = document.createElement('div');
conceptRow.className = 'sb-row sb-concept';
conceptRow.innerHTML = `<button type="button" class="sb-label sb-fold" aria-expanded="false" title="눌러서 Theme 펼치기/접기">
    <b><span class="chev" aria-hidden="true"></span>Theme</b><small>주제 · 스타일 맨 앞에 들어감</small></button>
  <div class="sb-body">
    <textarea id="sb-concept" rows="6" spellcheck="false" aria-label="곡 주제(Theme)"></textarea>
    <div class="sb-concept-foot">
      <small id="sb-concept-note">':' 뒤의 영어 문장만 스타일에 들어갑니다. [곡 분석 불러오기]하면 원곡의 주제·리듬·분위기로 채워집니다.</small>
      <span class="sb-btns">
        <button type="button" class="ghost danger" id="sb-concept-clear" title="Theme 내용만 지웁니다(1~11번 선택은 그대로)">Theme 초기화</button>
      </span>
    </div>
  </div>`;
const conceptBox = $('#sb-concept', conceptRow);
conceptBox.value = concept;
conceptBox.placeholder = '예)\n주제: 헤어진 연인을 떠올리는 밤\n: A late-night story of missing a former lover\n\n한글 줄은 메모, \':\'로 시작하는 영어 줄만 스타일에 들어갑니다.';
// 세로 스크롤이 생기지 않게 내용 높이에 맞춘다(입력·폭 변경·탭이 처음 보일 때)
const fitConcept = () => {
  if (!conceptBox.offsetParent) return; // 숨겨진 동안에는 높이를 잴 수 없다
  conceptBox.style.height = 'auto';
  conceptBox.style.height = `${conceptBox.scrollHeight + conceptBox.offsetHeight - conceptBox.clientHeight}px`;
};
// 폭이 바뀔 때만 다시 맞춘다(높이를 바꾼 것으로 다시 불려 반복되지 않게). 숨겨졌다 보일 때도 폭이 0 → 실제 폭으로 바뀐다
let conceptWidth = 0;
new ResizeObserver(([e]) => {
  if (e.contentRect.width === conceptWidth) return;
  conceptWidth = e.contentRect.width;
  fitConcept();
}).observe(conceptBox);
function setConcept(text) {
  concept = text;
  if (conceptBox.value !== text) conceptBox.value = text;
  try { localStorage.setItem(CONCEPT_KEY, concept); } catch {}
  fitConcept();
  renderStyleCount();
}
conceptBox.oninput = () => setConcept(conceptBox.value);

/* Theme 아코디언: 1~11번 선택이 먼저 보이게 페이지를 열 때마다 접힌 상태로 시작한다(펼친 상태는 기억하지 않음).
 */
let themeOpen = false;
try { localStorage.removeItem('music.suno.themeOpen'); } catch {} // 예전에 기억해 둔 펼침 상태는 지운다
function renderThemeFold() {
  const btn = $('.sb-fold', conceptRow);
  conceptRow.classList.toggle('folded', !themeOpen);
  btn.setAttribute('aria-expanded', String(themeOpen));
  if (themeOpen) fitConcept();
}
$('.sb-fold', conceptRow).onclick = () => {
  themeOpen = !themeOpen;
  renderThemeFold();
};
renderThemeFold();

/* 원곡 정보(웹) → Theme. 이전 곡에서 넣은 '주제/리듬/분위기:' 줄과 그 아래 ':' 영어 줄만 바꾸고 직접 적은 줄은 둔다 */
const THEME_LABEL = /^(주제|리듬|분위기): /;
// 곡 분석 ③에서 체크한 항목만(기본 모두)
const webUse = (w, k) => w.use?.[k] !== false;
function themeFromWeb(w) {
  const items = [['theme', '주제', w.themeKo, w.themeEn], ['rhythm', '리듬', w.rhythmKo, w.rhythmEn], ['mood', '분위기', w.moodKo, w.moodEn]]
    .filter(([k, , ko, en]) => webUse(w, k) && (ko || en)).map(([, ...x]) => x)
    .map(([label, ko, en]) => [`${label}: ${ko || '(영어만)'}`, en && `: ${en}`].filter(Boolean).join('\n'));
  if (!items.length) return false;
  const mine = [];
  let skipping = false;
  for (const l of concept.split('\n')) {
    if (THEME_LABEL.test(l.trim())) { skipping = true; continue; }
    if (skipping && /^[:：]/.test(l.trim())) continue;
    skipping = false;
    mine.push(l);
  }
  const keep = mine.join('\n').trim();
  setConcept([keep, ...items].filter(Boolean).join('\n'));
  return true;
}

function renderSb() {
  const focusables = () => [...sbEl.form.querySelectorAll('button, select, input')];
  const focusIdx = focusables().indexOf(document.activeElement);
  sbEl.form.replaceChildren(conceptRow, ...SB_STEPS.map((step) => {
    const row = document.createElement('div');
    row.className = 'sb-row';
    row.innerHTML = `<div class="sb-label"><b>${step.n}. ${step.title}</b><small>${step.ko}</small></div>`;
    const body = document.createElement('div');
    body.className = 'sb-body';
    step.groups.forEach((g) => body.append(renderGroup(g)));
    body.append(customGroup(step));
    row.append(body);
    return row;
  }));
  if (focusIdx >= 0) focusables()[focusIdx]?.focus();
  renderStyleCount();
}

/* ---------------- Style of Music: [생성] ---------------- */
// 8번은 값이 내부 코드라 스타일 문장에 쓸 영어 표현으로 바꾼다
const ARR_EN = {
  minimal: 'minimal arrangement', layered: 'layered arrangement', 'verse-chorus': 'verse-chorus structure',
  'build-up-drop': 'build-up and drop', breakdown: 'breakdown',
  'chorus-emphasis': 'big, emphasized chorus', 'dynamic-contrast': 'strong dynamic contrast',
};
// 1번 아웃트로: 값 → 스타일 문장(선택지의 '출력'과 같다)
const OUTRO_EN = Object.fromEntries(SB_STEPS[0].groups.find((g) => g.key === 'outro').options.filter((x) => x.en).map((x) => [x.en, x.shown]));

// 항목마다 고른 값을 영어로 모은다. 비어 있으면 그 줄은 생략
function stepValues(n, s = sb) {
  switch (n) {
    case 1: return [s.intro && `${s.intro} intro`, s.outro && OUTRO_EN[s.outro], ...customOf(1, s)];
    case 2: return [s.main && SUNO_TERM[s.main], ...customOf(2, s)];
    case 3: return [`${s.bpm} bpm`, ...s.feel, ...customOf(3, s)];
    case 4: return [s.genre && (s.genreShort ? genreEn(s.genre) : genreLine(s.genre)), s.genreCustom, ...customOf(4, s)];
    case 5: return [...s.support.map((id) => SUNO_TERM[id]), ...customOf(5, s)];
    case 6: return [...s.mood, s.energy, ...customOf(6, s)];
    case 7: return [s.key && `${s.key} key`, ...s.harmony, ...customOf(7, s)];
    case 8: return [...s.arr.map((a) => ARR_EN[a]), ...customOf(8, s)];
    case 9: return [...s.mix, ...customOf(9, s)];
    case 10: return [...(s.vocal === 'instrumental' ? ['instrumental'] : [[s.tone.join(', '), s.vocal].filter(Boolean).join(' '), s.lang]), ...customOf(10, s)];
    // 11번: 단어만 쓰면 Suno가 오히려 그 소리를 넣을 수 있어 'no'를 붙인다
    case 11: return excludeWords(s).map((x) => `no ${x}`);
    default: return [];
  }
}

// 선택값 → '번호.항목 : 값' 줄 목록(값이 없는 항목은 생략)
const styleLines = (s, steps = SB_STEPS) => steps
  .map((st) => [st, stepValues(st.n, s).filter(Boolean)])
  .filter(([, v]) => v.length)
  .map(([st, v]) => `${st.n}.${st.title} : ${v.join(', ')}`);

/* ---------------- 한글 내용 ----------------
 * 영어 스타일과 같은 항목 순서로, 고른 값의 한글 이름을 모은다(서버 번역 없이 바로). 직접 추가 값은 한글로 적은 원문이 있으면 그것,
 * Theme은 '주제: …' 같은 한글 줄, 곡 분석 장르처럼 한글 이름이 없는 값은 영어 그대로 */
const optKo = (key, en) => SB_STEPS.flatMap((st) => st.groups).find((g) => g.key === key)?.options?.find((o) => o.en === en)?.ko ?? en;
// 곡 분석에서 온 인트로(예: 'drum fill and upright bass')는 선택지에 없어서 악기 이름을 한글로 바꿔 보인다
const introKo = (v) => {
  const known = optKo('intro', v);
  if (known !== v) return known;
  const term = (t) => byId[Object.keys(SUNO_TERM).find((id) => SUNO_TERM[id] === t)]?.ko ?? t;
  return v.split(' and ').map((p) => (p === 'drum fill' ? '드럼 필' : term(p))).join(' + ');
};
// 직접 추가 항목의 한글: 곡 분석 구조는 영어(song structure: …)와 같은 구간 목록, 그 밖은 '곡 분석' 같은 내부 이름표를 뗀다
const customKo = (x) => (x.auto === 'structure' && x.secs?.length
  ? `곡 구조: ${x.secs.map((s) => s.name.replace(/\s*(\d+|[A-Z])$/, '')).join(', ')}`
  : (x.ko || x.en).replace(/^곡 분석\s*/, '').replace(/\s*·\s*원곡 가사 형태$/, ''));
function stepValuesKo(n, s = sb) {
  const ko = (key, arr) => arr.filter(Boolean).map((v) => optKo(key, v));
  const custom = (s.custom?.[n] ?? []).filter((x) => !x.off).map(customKo);
  const inst = (id) => byId[id]?.ko ?? id;
  switch (n) {
    case 1: return [s.intro && `인트로: ${introKo(s.intro)}`, s.outro && `아웃트로: ${optKo('outro', s.outro)}`, ...custom];
    case 2: return [s.main && inst(s.main), ...custom];
    case 3: return [`${s.bpm} BPM`, ...ko('feel', s.feel), ...custom];
    case 4: return [s.genre, s.genreCustom && `분석: ${s.genreCustom}`, ...custom];
    case 5: return [...s.support.map(inst), ...custom];
    case 6: return [...ko('mood', s.mood), s.energy && `에너지 ${optKo('energy', s.energy)}`, ...custom];
    case 7: return [s.key && optKo('key', s.key), ...ko('harmony', s.harmony), ...custom];
    case 8: return [...ko('arr', s.arr), ...custom];
    case 9: return [...ko('mix', s.mix), ...custom];
    case 10: return s.vocal === 'instrumental' ? ['연주곡', ...custom] : [[...ko('tone', s.tone), s.vocal && optKo('vocal', s.vocal)].filter(Boolean).join(' '), s.lang && optKo('lang', s.lang), ...custom];
    default: return [];
  }
}
// 영어 Theme 문장(conceptParts)마다 짝이 되는 한글: Theme 칸에서 ': 영어' 줄 바로 앞의 한글 줄('주제:' 같은 이름표는 뗀다).
// 짝이 없으면 영어 문장 그대로. 영어 스타일에 들어간 문장만(1,000자 맞추기로 덜어 낸 문장은 빼고) 같은 순서로
function themeKoParts(enParts) {
  const pairs = conceptPairs();
  return enParts.map((p) => (pairs.find((x) => (x.en || x.ko) === p)?.ko || p).replace(/[.\s]+$/, '')).filter(Boolean);
}
function styleKo(s = sb, parts = conceptParts()) {
  const th = themeKoParts(parts);
  const lines = th.length ? [`Theme : ${th.map((p) => `${p}.`).join(' ')}`] : [];
  SB_STEPS.filter((st) => st.n !== 11).forEach((st) => {
    const v = stepValuesKo(st.n, s).filter(Boolean);
    if (v.length) lines.push(`${st.n}.${st.ko} : ${v.join(', ')}`);
  });
  return lines.join('\n');
}
const exclKo = (s) => [...new Set([...s.excl.map((x) => optKo('excl', x)), ...(s.custom?.[11] ?? []).filter((x) => !x.off).map((x) => x.ko || x.en), ...(s.vocal === 'instrumental' ? ['보컬'] : [])])];

// 조사: 마지막 글자 받침에 맞춰 이/가, 으로/로를 고른다(한글이 아니면 '이(가)'처럼 둘 다)
function josa(word, withB, withoutB) {
  const c = word.trim().slice(-1).charCodeAt(0) - 0xac00;
  if (c < 0 || c > 11171) return `${word}${withB}(${withoutB})`.replace('으로(로)', '(으)로');
  const b = c % 28;
  if (withB === '으로' && (b === 0 || b === 8)) return `${word}로`; // 받침 없음·ㄹ받침
  return `${word}${b ? withB : withoutB}`;
}
// 문장형(한글): 영어 문장형과 같은 순서로 — 분위기·장르·빠르기 → 시작 → 악기 → 화성 → 편곡 → 사운드 → 보컬 → 끝맺음
function styleKoProse(s = sb, parts = conceptParts()) {
  const v = (n) => stepValuesKo(n, s).filter(Boolean);
  const custom = (n) => (s.custom?.[n] ?? []).filter((x) => !x.off).map(customKo);
  const out = [];
  const th = themeKoParts(parts);
  if (th.length) out.push(`${th.join('. ')}.`);
  const mood = s.mood.map((m) => optKo('mood', m));
  const genre = [s.genre, s.genreCustom, ...custom(4)].filter(Boolean).join('·');
  const head = [mood.length ? `${mood.join('·')} 분위기` : '', s.energy ? `에너지 ${optKo('energy', s.energy)}` : '', ...custom(6)].filter(Boolean).join(', ');
  const tempo = [`${s.bpm} BPM`, ...s.feel.map((f) => `${optKo('feel', f)} 리듬`), ...custom(3)].join(', ');
  out.push(`${[head, genre && `${genre} 곡`].filter(Boolean).join('의 ') || '곡'}, ${tempo}.`);
  if (s.intro) out.push(`${josa(introKo(s.intro), '으로', '로')} 바로 시작.`);
  const mains = [s.main && (byId[s.main]?.ko ?? s.main), ...custom(2)].filter(Boolean);
  const support = [...s.support.map((id) => byId[id]?.ko ?? id), ...custom(5)];
  if (mains.length) out.push(`${josa(mains.join('·'), '이', '가')} 곡을 이끌고${support.length ? ` ${josa(support.join('·'), '이', '가')} 받쳐 줌` : ''}.`);
  else if (support.length) out.push(`${support.join('·')} 편성.`);
  if (v(7).length) out.push(`${v(7).join(', ')}.`);
  if (v(8).length) out.push(`${v(8).join(', ')}.`);
  if (v(9).length) out.push(`${v(9).join(', ')}.`);
  // 보컬: 고른 음색·종류만 '… 보컬'로 묶고, 직접 추가 항목(노래 흐름 등)은 따로 한 문장씩(영어 문장형과 같은 꼴)
  const c10 = custom(10);
  const vocal10 = v(10).filter((x) => !c10.includes(x));
  if (s.vocal === 'instrumental') out.push('보컬 없는 연주곡.');
  else if (vocal10.length) out.push(`${vocal10.join(', ')} 보컬.`);
  c10.forEach((c) => out.push(`${c}.`));
  if (s.outro) out.push(`${josa(optKo('outro', s.outro), '으로', '로')} 마무리.`);
  custom(1).forEach((c) => out.push(`${c}.`));
  return out.join(' '); // 제외는 영어처럼 Exclude 칸에 따로
}

/* ---------------- 문장형 출력 ----------------
 * 같은 선택값을 Suno가 읽기 좋은 영어 문장으로 쓴다. 앞쪽 단어일수록 영향이 커서 분위기·장르·BPM·리듬을 첫 문장에 모으고,
 * 항목 이름(1.Intro 등)은 지시가 아니라 단어로 읽히므로 넣지 않는다 */
const ENERGY_ADJ = { 'low energy': 'low-energy', 'medium energy': 'mid-energy', 'high energy': 'high-energy', 'building energy': 'gradually building' };
const PUNCHY_INTRO = /drum|riff|bass/; // 바로 몰아치는 인트로는 느린 도입이 붙지 않게 막는다
const joinAnd = (xs) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}`);
const sentence = (t) => `${t[0].toUpperCase()}${t.slice(1)}.`;

// conceptLines: Concept 칸의 문장들. 목록형과 같이 맨 앞에 두고, 이후 항목 순서대로 이어 쓴다
// withExcl: Style Builder는 제외 항목을 Exclude Styles 칸으로 따로 내보내서 문장형에서 뺀다
// (스타일 칸에 'no ○○'로 쓰면 오히려 그 소리로 끌려갈 수 있다)
function styleProse(s, conceptLines = [], { withExcl = true } = {}) {
  const head = [...s.mood, ENERGY_ADJ[s.energy]].filter(Boolean).join(', ');
  const genre = [s.genre && (s.genreShort ? genreEn(s.genre) : genreLine(s.genre)), s.genreCustom, ...customOf(4, s)].filter(Boolean).join(', ');
  const out = conceptLines.map(sentence);
  out.push(sentence([[head, genre].filter(Boolean).join(' '), `${s.bpm} BPM`, ...s.feel, ...customOf(3, s), ...customOf(6, s)].filter(Boolean).join(', ')));
  if (s.intro) out.push(sentence(`begin with ${s.intro}${PUNCHY_INTRO.test(s.intro) ? ', no slow or atmospheric intro' : ''}`));
  const support = [...s.support.map((id) => SUNO_TERM[id]), ...customOf(5, s)];
  const mains = [s.main && SUNO_TERM[s.main], ...customOf(2, s)].filter(Boolean);
  if (mains.length) out.push(sentence(`${joinAnd(mains)} ${mains.length > 1 ? 'drive' : 'drives'} the song${support.length ? `, supported by ${joinAnd(support)}` : ''}`));
  else if (support.length) out.push(sentence(`featuring ${joinAnd(support)}`));
  const harmony = [s.key && `${s.key} key`, ...s.harmony, ...customOf(7, s)].filter(Boolean);
  if (harmony.length) out.push(sentence(harmony.join(', ')));
  const arr = [...s.arr.map((a) => ARR_EN[a]), ...customOf(8, s)];
  if (arr.length) out.push(sentence(joinAnd(arr)));
  const mix = [...s.mix, ...customOf(9, s)];
  if (mix.length) out.push(sentence(mix.join(', ')));
  const vocal = stepValues(10, s).filter(Boolean);
  if (vocal.length) out.push(sentence(vocal.join(', ')));
  if (s.outro) out.push(sentence(OUTRO_EN[s.outro])); // '선택 안 함'이면 끝맺음은 Suno에 맡긴다
  if (customOf(1, s).length) out.push(sentence(customOf(1, s).join(', ')));
  const excl = withExcl ? excludeWords(s) : [];
  if (excl.length) out.push(sentence(excl.map((x) => `no ${x}`).join(', ')));
  return out.join(' ');
}

// 출력 형식(목록형/문장형). Style Builder와 곡 분석 결과 칸이 같은 선택을 쓴다
const STYLE_FMTS = ['list', 'prose'];
let styleFmt = 'list';
try { const f = localStorage.getItem('music.suno.styleFmt'); if (STYLE_FMTS.includes(f)) styleFmt = f; } catch {}
const fmtTabsHtml = (id) => `<span class="fmt-tabs" role="tablist" aria-label="출력 형식" id="${id}">${
  [['list', '목록형'], ['prose', '문장형']].map(([f, ko]) => `<button type="button" role="tab" data-fmt="${f}" aria-selected="${f === styleFmt}">${ko}</button>`).join('')}</span>`;
// 탭 묶음에 클릭을 건다. 어느 쪽에서 바꾸든 모든 탭 묶음과 출력 칸(id별 onPick)이 같은 형식으로 바뀐다
const fmtViews = {};
function bindFmtTabs(box, onPick) {
  fmtViews[box.id] = onPick;
  box.onclick = (e) => {
    const b = e.target.closest('[data-fmt]');
    if (!b) return;
    styleFmt = b.dataset.fmt;
    try { localStorage.setItem('music.suno.styleFmt', styleFmt); } catch {}
    document.querySelectorAll('.fmt-tabs [data-fmt]').forEach((x) => x.setAttribute('aria-selected', String(x.dataset.fmt === styleFmt)));
    Object.entries(fmtViews).forEach(([id, f]) => document.getElementById(id) && f(styleFmt));
  };
}

let styleSnapshot = null; // 마지막 [생성] 때의 선택값·컨셉. 바뀌면 다시 생성하라고 알려 준다
const styleState = () => JSON.stringify({ sb, concept });
let styleOut = { list: '', prose: '', excl: '' };
function showStyle() {
  $('#sb-style').value = styleOut[styleFmt] ?? '';
  // 한글도 목록형·문장형 토글을 따른다(예전 저장값은 문자열 하나)
  const ko = styleOut.ko;
  $('#sb-style-ko').value = styleOut[styleFmt] ? (typeof ko === 'string' ? ko : ko?.[styleFmt] ?? '') : '';
  $('#sb-excl').value = styleOut.excl ?? '';
  $('#sb-fmt').querySelectorAll('[data-fmt]').forEach((x) => x.setAttribute('aria-selected', String(x.dataset.fmt === styleFmt)));
  renderStyleCount();
}

/* ---------------- 1,000자 맞추기 ----------------
 * Suno 스타일 칸은 1,000자까지라, 넘으면 덜 중요한 것부터 하나씩 빼서 다시 만든다.
 * Theme·장르 이름·주 악기·BPM·분위기·키·보컬·인트로/아웃트로는 끝까지 남긴다 */
const STYLE_LIMIT = 1000;
const STYLE_CUTS = [
  ['4번 장르 설명(괄호)', (s) => ({ ...s, genreShort: true })],
  ['9번 사운드', (s) => ({ ...s, mix: [] })],
  ['7번 멜로디·화성 세부', (s) => ({ ...s, harmony: [] })],
  ['5번 반주 악기 일부', (s) => ({ ...s, support: s.support.slice(0, 2) })],
  ['8번 편곡', (s) => ({ ...s, arr: [] })],
  ['3번 리듬 세부', (s) => ({ ...s, feel: s.feel.slice(0, 1) })],
];
// make(s, conceptParts) → 출력 문자열. 위 순서로 빼도 넘으면 Theme 문장을 앞에서부터 하나씩 뺀다. 그래도 넘으면 마지막으로 잘라 낸다
function fitStyle(make, s, parts) {
  let cur = s;
  let text = make(cur, parts);
  const cut = [];
  for (const [name, f] of STYLE_CUTS) {
    if (text.length <= STYLE_LIMIT) break;
    cur = f(cur);
    const next = make(cur, parts);
    if (next !== text) cut.push(name);
    text = next;
  }
  let dropped = 0;
  // Theme은 주제 → 리듬 → 분위기 순이라, 넘치면 뒤(분위기·리듬)부터 덜어 내고 주제는 끝까지 남긴다
  while (text.length > STYLE_LIMIT && dropped < parts.length) text = make(cur, parts.slice(0, parts.length - ++dropped));
  if (dropped) cut.push(`Theme 뒤 ${dropped}문장`);
  if (text.length > STYLE_LIMIT) {
    text = text.slice(0, STYLE_LIMIT);
    cut.push('끝부분');
  }
  return { text, cut, s: cur, dropped };
}

async function generateStyle() {
  // 11번(제외)은 Exclude Styles 칸으로 따로 내보내므로 스타일 목록에서 뺀다
  const steps = SB_STEPS.filter((st) => st.n !== 11);
  // Theme에 영어 짝이 없는 한글 줄(예: 주제만 한글)이 있으면 먼저 번역해 넣는다. 번역을 못 하면 영어 스타일에 한글 그대로
  const gen = $('#sb-gen');
  let untranslated = false;
  if (conceptPairs().some((p) => p.untranslated)) {
    gen.disabled = true;
    const label = gen.textContent;
    gen.textContent = 'Theme 번역 중…';
    untranslated = !(await translateThemeLines());
    gen.disabled = false;
    gen.textContent = label;
  }
  const parts = conceptPairs().map((p) => p.en || p.ko).filter(Boolean);
  const anyCustom = Object.keys(sb.custom).some((n) => customOf(n).length);
  if (styleLines(sb, steps).length <= 1 && !sb.feel.length && !parts.length && !anyCustom) return flash('항목을 하나 이상 고르거나 Theme을 적어 주세요.', 'warn');
  // 목록형은 'Theme : 문장. 문장.' 한 줄을 맨 위에
  const conceptLine = (ps) => (ps.length ? [`Theme : ${ps.map((p) => `${p}.`).join(' ')}`] : []);
  // 1,000자에 맞춰 줄이지 않고 전체 스타일을 그대로 보여 준다(넘으면 글자 수 옆에 안내만). fitStyle은 쓰지 않는다
  const whole = (make) => ({ text: make(sb, parts), cut: [], s: sb, dropped: 0 });
  const list = whole((s, ps) => [...conceptLine(ps), ...styleLines(s, steps)].join('\n'));
  const prose = whole((s, ps) => styleProse(s, ps, { withExcl: false }));
  styleOut = { list: list.text, prose: prose.text, cut: { list: list.cut, prose: prose.cut }, excl: excludeWords(sb).join(', '), ko: { list: styleKo(list.s, parts.slice(0, parts.length - list.dropped)), prose: styleKoProse(prose.s, parts.slice(0, parts.length - prose.dropped)) } };
  styleSnapshot = styleState();
  try { localStorage.setItem('music.suno.styleOut', JSON.stringify(styleOut)); localStorage.setItem('music.suno.styleSnap', styleSnapshot); } catch {}
  showStyle();
  if (untranslated) flash('Theme의 한글 줄을 영어로 번역하지 못해(번역은 배포 사이트에서만 돼요) 영어 스타일에 한글 그대로 넣었어요. Theme에 ": 영어 문장" 줄을 직접 적으면 영어로 들어가요.', 'warn');
}

function clearStyle() {
  styleOut = { list: '', prose: '', excl: '' };
  styleSnapshot = null;
  try { ['music.suno.styleOut', 'music.suno.style', 'music.suno.styleSnap'].forEach((k) => localStorage.removeItem(k)); } catch {}
  showStyle();
}

function renderStyleCount() {
  const text = $('#sb-style').value;
  const stale = text && styleSnapshot !== styleState();
  const el = $('#sb-style-count');
  const cut = styleOut.cut?.[styleFmt] ?? [];
  el.textContent = text ? `${text.length}자${text.length > STYLE_LIMIT ? ` · Suno는 ${STYLE_LIMIT.toLocaleString()}자까지 받아요(넘는 뒷부분은 잘릴 수 있어요)` : ''}${cut.length ? ` · 뺀 것: ${cut.join(', ')}` : ''}${stale ? ' · 선택이 바뀌었습니다. [생성]을 다시 누르세요' : ''}` : '';
  el.classList.toggle('warn', text.length > STYLE_LIMIT || !!stale);
}

function commit() {
  if (!hasVocal()) { sb.tone = []; sb.lang = ''; }
  if (!sb.keyManual) sb.key = autoKey(sb.mood);
  resolveConflicts();
  syncGenreTab();
  saveSb();
  renderSb();
  if (typeof refreshMelody === 'function') refreshMelody(); // 7번·2번·3번이 바뀌면 믹서 멜로디도 맞춘다(melody.js)
  if (typeof refreshFlow === 'function') refreshFlow(); // 8번·1번이 바뀌면 곡 흐름 구성도(arrange.js)
}

/* ---------------- 불러오기 ---------------- */
// 주 악기 고르는 우선순위: 멜로디·화성을 끄는 악기 → 리듬 악기
const MAIN_PRIORITY = ['keys', 'guitar', 'wind', 'strings', 'synth', 'dj', 'bass', 'perc', 'drums'];
// main을 주지 않으면(믹서처럼 소리 비중을 모를 때) 우선순위 분류로 고른다
function instrumentsFrom(ids, main) {
  main ??= [...ids].sort((a, b) => MAIN_PRIORITY.indexOf(byId[a].cat) - MAIN_PRIORITY.indexOf(byId[b].cat))[0] || '';
  // 반주는 리듬(드럼·베이스)부터 채워 곡의 뼈대가 먼저 전달되게
  const rest = ids.filter((id) => id !== main).sort((a, b) => MAIN_PRIORITY.indexOf(byId[b].cat) - MAIN_PRIORITY.indexOf(byId[a].cat));
  return { main, support: rest };
}

// 곡 분석 결과 → 선택값(인트로·악기·BPM·리듬·장르·분위기·키·편곡·사운드). 보컬은 분석으로 알 수 없어 비워 둔다
// 주 악기는 인식 점수가 가장 높은 악기(picks는 점수순), 인트로는 앞부분에서 가장 두드러진 악기
function songSb({ res, mix, intro, feel = [], hints = {} }) {
  const ids = mix.picks.map((p) => p.id);
  return {
    ...SB_DEFAULT(),
    excl: [], // 제외는 분석과 무관한 기본값이라 결과 칸에는 넣지 않는다(예: 힙합 곡에 no rap이 붙지 않게)
    ...instrumentsFrom(ids, ids[0] || ''),
    // 'drum fill'만 있으면 1번 '드럼 필' 선택지와 같은 값이라 Style Builder에서 그 칩이 켜진다
    intro: intro?.drumFill ? (intro.bass ? `drum fill and ${SUNO_TERM[intro.bass]}` : 'drum fill') : intro ? SUNO_TERM[intro.id] : '',
    bpm: res.bpm,
    feel,
    mood: hints.mood ?? [], energy: hints.energy ?? '', arr: hints.arr ?? [], mix: hints.mix ?? [],
    outro: hints.outro ?? '',
    // 실제 곡의 장조/단조가 분위기 추정보다 정확해서 분석 결과를 쓴다(키 이름은 분위기에 영향이 없어 뺀다)
    key: res.key ? (res.scale === 'minor' ? 'minor' : 'major') : '',
    keyManual: !!res.key,
    // 4번 장르: 기존 세부 장르와 같으면 그 이름, 없으면(아직 추가 전) 영어 장르명을 분석 칩으로. 두 번째 장르는 분석 칩으로 덧붙인다
    ...(() => {
      const g = analysisGenre(res);
      if (!g.main) return {};
      const known = g.main.existing || customGenre(g.main.name);
      return known ? { genre: g.main.name, genreCustom: g.second } : { genre: '', genreCustom: [g.main.en, g.second].filter(Boolean).join(', ') };
    })(),
  };
}

function fromMixer() {
  const ids = INSTRUMENTS.filter((d) => state[d.id]?.active).map((d) => d.id);
  if (!ids.length) return flash('믹서에 켜진 악기가 없습니다. 악기나 추천 조합을 먼저 골라 주세요.', 'warn');
  Object.assign(sb, instrumentsFrom(ids));
  sb.bpm = +el.bpm.value; // Transport.bpm은 rampTo 중이면 중간값일 수 있음
  if (currentPreset) { sb.genre = currentPreset; sb.genreCustom = ''; }
  commit();
  flash('지금 믹서의 악기·BPM' + (currentPreset ? '·장르' : '') + '를 불러왔습니다.', 'ok');
}

function fromSong() {
  if (!last) return flash('먼저 "곡 분석" 탭에서 곡을 분석해 주세요.', 'warn');
  const { res, mix } = last;
  const s = songSb(last);
  // 분석 장르가 4번에 없으면 새 세부 장르로 추가하고 고른다
  const g = analysisGenre(res);
  const added = addCustomGenre(genreFromAnalysis(last)); // 보통은 분석 직후 이미 추가돼 있다
  Object.assign(sb, { main: s.main, support: s.support, bpm: s.bpm, key: s.key, keyManual: s.keyManual,
    genre: g.main?.name ?? '', genreCustom: g.second });
  syncGenreTab();
  if (s.intro) sb.intro = s.intro; // 도입부를 못 잡았으면 직접 고른 인트로를 그대로 둔다
  // 리듬·분위기·편곡·사운드는 곡마다 추정하는 값이라 새 곡 기준으로 덮어쓴다(못 찾으면 비움 — 이전 곡 값이 남지 않게)
  Object.assign(sb, { feel: s.feel, mood: s.mood, energy: s.energy, arr: s.arr, mix: s.mix });
  if (s.outro) sb.outro = s.outro; // 페이드아웃을 찾았을 때만 — 못 찾으면 직접 고른 아웃트로를 그대로 둔다
  // 보컬은 있어도 성별까지는 알 수 없어 채우지 않고 안내만 한다
  const voice = mix.detected.some((d) => d.key === 'voice' && d.score > 0.2);
  // 불러온 값과 부딪치는 제외 항목은 따로 알리지 않고 아래 알림에 합친다(경고가 바로 덮여 사라지지 않게)
  const freed = resolveConflicts(true);
  commit();
  // 가사 구조(추정)를 8번 직접 추가로 넣는다(이전 곡에서 넣은 구조는 바꾼다). 칩을 눌러 끄거나 ×로 지울 수 있다
  // 구간별 노래 흐름을 분석해 두었으면 그 설명(ko·en)도 함께 넘긴다
  const secs = res.partial ? [] : (last.delivery ?? Analyzer.songStructure(res));
  const others = (sb.custom['8'] ?? []).filter((x) => x.auto !== 'structure');
  const structEn = secs.length ? `song structure: ${secs.map((x) => x.name.replace(/\s*\d+$/, '').toLowerCase()).join(', ')}` : '';
  sb.custom = { ...sb.custom, 8: structEn ? [...others, { en: structEn, ko: `곡 분석 가사 구조: ${secs.map((x) => x.name).join(' → ')}`, auto: 'structure', file: last.file?.name ?? '', secs: secs.map((x) => ({ name: x.name, bars: x.bars, ...(x.en ? { ko: x.ko, en: x.en } : {}) })) }] : others };
  if (!sb.custom['8'].length) delete sb.custom['8'];
  attachOrigLyrics(false);
  // 구간별 노래 흐름(분석해 두었을 때)을 10번 보컬에 한 줄로 넣는다: 벌스·프리코러스·후렴·브리지마다 첫 설명만(스타일 1,000자를 아끼려고)
  const ROLE = [['verse', /^Verse/], ['pre-chorus', /Pre-?Chorus/], ['chorus', /^Chorus$/], ['bridge', /^Bridge/]];
  const flows = ROLE.map(([role, re]) => [role, secs.find((x) => re.test(x.name) && x.en)]).filter(([, x]) => x);
  const flowEn = flows.length ? `vocal flow: ${flows.map(([role, x]) => `${role} ${x.en}`).join('; ')}` : '';
  const others10 = (sb.custom['10'] ?? []).filter((x) => x.auto !== 'delivery');
  sb.custom = { ...sb.custom, 10: flowEn ? [...others10, { en: flowEn, ko: `곡 분석 노래 흐름: ${flows.map(([, x]) => `${x.name} — ${x.ko}`).join(' / ')}`, auto: 'delivery' }] : others10 };
  if (!sb.custom['10'].length) delete sb.custom['10'];
  commit();
  // 웹에서 찾은 원곡의 주제·리듬·분위기가 있으면 Theme 칸과 제목·가사 탭의 주제·메모에 넣는다
  const w = typeof webInfo !== 'undefined' ? webInfo : null;
  const themed = !!w?.found && themeFromWeb(w);
  if (themed && typeof setLyricsTheme === 'function') {
    setLyricsTheme([webUse(w, 'theme') && w.themeKo && `주제: ${w.themeKo.slice(0, 190)}`, webUse(w, 'rhythm') && w.rhythmKo && `리듬: ${w.rhythmKo.slice(0, 190)}`,
      webUse(w, 'mood') && w.moodKo && `분위기: ${w.moodKo.slice(0, 190)}`].filter(Boolean).join('\n'),
    [webUse(w, 'theme') && w.themeEn && `Theme: ${w.themeEn.slice(0, 190)}`, webUse(w, 'rhythm') && w.rhythmEn && `Rhythm: ${w.rhythmEn.slice(0, 190)}`,
      webUse(w, 'mood') && w.moodEn && `Mood: ${w.moodEn.slice(0, 190)}`].filter(Boolean).join('\n'));
  }
  flash(`"${res.name}" 분석 결과를 불러왔습니다.${added ? ` 4번 장르에 없던 '${g.main.name}'을(를) ${g.main.cat} 탭에 새로 추가했습니다.` : ''}${freed.length ? ` 제외 항목에서 해제: ${freed.join(' · ')}.` : ''}${voice && !sb.vocal ? ' 보컬이 감지되었으니 10번에서 보컬 종류를 골라 주세요.' : ''}${structEn ? ' 가사 구조를 8번에 넣었습니다.' : ''}${flowEn ? ' 노래 흐름을 10번에 넣었습니다.' : structEn ? ' 노래 흐름도 넣으려면 곡 분석에서 [구간별 노래 흐름 분석] 후 다시 불러오세요.' : ''}${themed ? ` 원곡의 ${[['theme', '주제'], ['rhythm', '리듬'], ['mood', '분위기']].filter(([k]) => webUse(w, k)).map(([, l]) => l).join('·')}을(를) Theme과 제목·가사 탭의 주제·메모에 넣었습니다.` : w?.found ? ' 원곡 정보에서 Theme에 넣을 항목을 고르지 않아 Theme은 그대로 두었습니다.' : ' 원곡 정보(②)를 찾지 않아 Theme은 그대로 두었습니다.'}`, 'ok');
}

// 고른 주 악기 + 반주 악기를 믹서로 들어보기(장르를 골랐으면 그 장르의 코드 진행으로)
function previewSb() {
  const ids = [sb.main, ...sb.support].filter(Boolean);
  if (!ids.length) return flash('주 악기나 반주 악기를 먼저 골라 주세요.', 'warn');
  const preset = GENRES.flatMap((g) => g.items).find((p) => p.name === sb.genre);
  markPreset(null);
  applyCombo(ids, sb.bpm, 0, preset?.prog ?? DEFAULT_PROG);
}

// 곡 분석 › 가사 팝업에 넣은 원곡 가사의 형태(구간별 줄 수·줄별 음절 수)를 8번 곡 분석 구조에 붙인다.
// 구간 이름·개수가 지금 분석 결과와 같을 때만. 원곡 가사를 지우면 형태 정보도 뺀다
function attachOrigLyrics(save = true) {
  const it = (sb.custom?.['8'] ?? []).find((x) => x.auto === 'structure' && x.secs?.length);
  if (!it || typeof origLyricSecs !== 'function' || !last?.res) return;
  const cur = last.res.partial ? [] : (last.delivery ?? Analyzer.songStructure(last.res));
  // 지금 분석한 곡의 구조일 때만(예전 항목은 파일 이름이 없어 구간 이름으로 확인)
  if (it.file != null ? it.file !== (last.file?.name ?? '') : (cur.length !== it.secs.length || cur.some((s, i) => s.name !== it.secs[i].name))) return;
  // 원곡 가사가 있으면 그 태그대로의 구조, 없으면 곡 분석 구조로 되돌린다
  const orig = origLyricSecs();
  it.secs = orig ?? cur.map((x) => ({ name: x.name, bars: x.bars, ...(x.en ? { ko: x.ko, en: x.en } : {}) }));
  it.en = `song structure: ${it.secs.map((x) => x.name.replace(/\s*(\d+|[A-Z])$/, '').toLowerCase()).join(', ')}`;
  it.ko = `곡 분석 가사 구조: ${it.secs.map((x) => x.name).join(' → ')}${orig ? ' · 원곡 가사 형태' : ''}`;
  if (!save) return;
  saveSb();
  renderSb();
  if (typeof renderPlan === 'function') renderPlan();
}

async function copyOut(id, label) {
  const text = $(`#${id}`).value;
  if (!text) return flash(`${label}에 복사할 내용이 없습니다. 먼저 [생성]을 눌러 주세요.`, 'warn');
  if (await copyText(text)) flash(`${label}을(를) 복사했습니다.`, 'ok');
}

$('#sb-from-mixer').onclick = fromMixer;
$('#sb-from-song').onclick = fromSong;
$('#sb-preview').onclick = previewSb;
$('#sb-concept-clear', conceptRow).onclick = () => {
  setConcept('');
  flash('Theme 내용을 지웠습니다.', 'ok');
};
// 1~11번 선택까지 모두 처음 상태로
$('#sb-reset').onclick = () => {
  sb = SB_DEFAULT();
  setConcept('');
  commit();
  clearStyle(); // 만든 스타일(Style of Music·한글·Exclude)도 함께 비운다
  flash('Theme, 모든 선택과 스타일을 초기화했습니다.', 'ok');
};
$('#sb-gen').onclick = generateStyle;
$('#sb-copy-style').onclick = () => copyOut('sb-style', 'Style of Music');
$('#sb-copy-ko').onclick = () => copyOut('sb-style-ko', '스타일(한글)');
$('#sb-copy-excl').onclick = () => copyOut('sb-excl', 'Exclude Styles');
$('#sb-clear-style').onclick = clearStyle;
try {
  // 예전 버전은 목록형 문자열 하나만 저장했다. 모양이 다르면(손상 등) 버리고 예전 값으로
  const saved = JSON.parse(localStorage.getItem('music.suno.styleOut') || 'null');
  const ok = saved && typeof saved.list === 'string' && typeof saved.prose === 'string';
  // excl은 나중에 생긴 칸이라 예전 저장값에는 없다
  styleOut = ok ? { excl: '', ...saved } : { list: localStorage.getItem('music.suno.style') || '', prose: '', excl: '' };
  styleSnapshot = localStorage.getItem('music.suno.styleSnap');
} catch {}
$('#sb-fmt').outerHTML = fmtTabsHtml('sb-fmt');
bindFmtTabs($('#sb-fmt'), showStyle);
// 저장된 선택에 제외 기본값을 채운 경우 등, 부딪치는 제외 항목을 열 때 조용히 정리한다
if (resolveConflicts(true).length) saveSb();
syncGenreTab();
renderSb();
showStyle();
if (typeof refreshMelody === 'function') refreshMelody(); // 멜로디 라벨에 7번·2번 반영 상태를 보이게
if (typeof refreshFlow === 'function') refreshFlow(); // 곡 흐름이 8번 변경을 알아차릴 기준값
