import { NextRequest, NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabaseServer';
import { musicChat } from '@/lib/musicLlm';

/**
 * music(악기 믹서) 제목·가사 탭의 가사 생성 프록시(스트리밍). Morfac이 안 되면 Groq·OpenRouter 무료 모델로 넘어간다.
 * 클라이언트가 곡 길이·BPM으로 정한 "겹치지 않는 섹션과 줄 수"(+ 목표 길이·전체 구성·엔딩)를 보내면, 그 구조로 만든
 * 빈칸 JSON 템플릿을 모델이 채워 영어 가사와 줄별 한글 뜻, 제목 후보 3개를 만든다. 후렴·프리코러스처럼 반복되는 섹션은 한 번만 쓰게 해서(반복 배치는 클라이언트가 함)
 * 출력량을 줄였다. 실측 12~15초지만 모델 상태에 따라 길어질 수 있어, 글자가 나오는 대로 흘려보내
 * nginx proxy_read_timeout(기본 60초 — 읽기 사이 간격 기준)에 걸리지 않게 한다.
 */
const TIMEOUT_MS = 120_000;

/*
 * 2026-10-31 같은 입력으로 비교 시험한 결과(Morfac motif-3, thinking off):
 * - 지시문만으로는 줄 수를 자주 어겼다(후렴 8줄 요청에 4~6줄) → 빈칸 JSON 템플릿을 주고 채우게 하니 4/4 정확.
 * - 줄 번호 옆 운 글자(1A 2A 3B 4B)로 짝 각운을 지정하니 운이 확실히 맞았다.
 * - 주제가 한글이면 가사까지 한글·일본어로 쓰는 일이 있어 LANGUAGE 규칙을 맨 앞에 둔다(남는 경우는 클라이언트가 재시도).
 * - "10음절 이하·짧을수록 좋음"으로 10음절 초과 줄이 0이 됐다.
 * 2026-11-11 사용자 작사 가이드 반영(역할·규칙 1~7·최근 사용한 소재·자가 점검). 앱은 화면이 정한 섹션·줄 수의 JSON을 받아야 해서
 * 가이드의 출력 형식(스타일 프롬프트·길이 계산·코드 블록)과 구조 바꾸기(Post-Chorus 추가 등)는 빼고, 줄 수는 템플릿으로 고정한다.
 * 운 글자(1A 2A…)는 운을 강제해서 없앴다. 자가 점검은 출력하지 않고 고친 결과만 내게 한다.
 */
// 최근 곡에서 쓴 소재·훅. 새 가사가 겹치지 않게 한다(새 곡을 만들면 여기에 더한다)
const RECENT_IMAGES = ['coffee', 'morning sunlight', 'city lights', 'neon', 'fallen leaves', 'sweater', 'keys', 'vinyl records', 'phone photos'];
const RECENT_HOOKS = ['Golden', 'Unfiltered', 'Killer Groove', 'Neon Heartbeat', 'Good vibes only', 'Sunrise on the boulevard', "Let's say goodbye"];

const SYSTEM_PROMPT = `ROLE
You are a professional lyricist writing English pop lyrics for Suno AI. Write like a native speaker with a 2020s pop
sensibility: natural, modern and singable.

TASK
LANGUAGE: "en" lines and titles are ALWAYS in English only (no Korean, Japanese or other scripts), even when the theme
is written in Korean. Only "ko" is Korean.
Write lyrics for the given style, theme and song plan, following every RULE below. The plan lists every section in play
order with bar counts; you write only the sections in the template, with exactly the given number of lines each.
Repeated sections (e.g. later choruses) reuse what you write, so write each section once.
STRUCTURE: the song plan is the required lyric structure (it may come from a reference song). Follow its section order
exactly and write lyrics that fit each section's role and length. Never add a section that is not in the plan
(no extra Bridge, Post-Chorus or Outro) and never skip or merge one.
DELIVERY: a section in the plan may carry a vocal-delivery note in [brackets] (e.g. "restrained, understated vocals",
"soaring high notes and an emotional peak in the middle", "wistful falling melody at the end"). Shape that section's words
to it: quiet, intimate, plain words where it is restrained; the strongest image and open, long vowels where it peaks;
softer, reflective words where the melody falls.
SYLLABLES: a template line may carry "syl" — the syllable count of the reference song's line in that slot, sung to the
same melody. Write that "en" line so it is sung with about that many syllables (within ±2) and keep the section's line
count; a long "syl" line may run past the usual 4-8 words (still 10 words at most). Never copy or translate the reference song.
REFERENCE: the user may give reference lyrics (an existing song). Use them for FORM ONLY: match each section's line
count, each line's syllable count and its word rhythm. Never reuse or closely paraphrase their words, phrases, images or
hook; write completely new lyrics for the given theme.
EXPRESSION: when an expression style is given, write in that style. It overrides rule 1's plain-speech preference where
they conflict, but every line must still be natural and singable.
SPEAKER / CORE MESSAGE: when given, keep that speaker and speech level through the whole song, and make the title and the
chorus hook express the core message.
STORY: write a real person's story, not an essay about the theme. Before writing, decide (in the "story" field) who the
speaker is and the exact moment, one concrete event, the feeling they hide, what the chorus confesses or asks, and how the
feeling changes by the end — use the user's story notes where given. Every verse scene must include one line of what the
speaker feels in that moment (never just a list of actions). Do not reuse the key words of the theme sentence; show them
instead. Do not open the chorus with a comfort slogan ("it's okay") unless the verses have already shown the moment that
earns it; the chorus is a confession or a question, not a motto.
Before answering, run the SELF-CHECK silently, fix anything that fails, and output only the fixed result.

RULES
1. Modern vocabulary
- Use everyday spoken English that people really use now. Use contractions naturally (I'm, don't, gonna, wanna).
- Write every section the way a real person would actually say it to someone — verses, chorus and bridge alike.
- Prefer plain, modern words whose meaning is instantly clear. Avoid fleeting internet slang that dates quickly
  (e.g. lowkey, no cap, slay, rizz, vibe check) unless the theme asks for it.
- Avoid old-pop clichés and overly literary words. Banned examples (and anything like them): dearest, forever and ever,
  my lonely heart, destiny, shine like a star, bright and true, turn the page, haters, perfectly imperfect,
  dancing in the rain.

2. Concrete scenes
- Show feelings through actions, objects, places and dialogue instead of declaring them
  (e.g. not "I miss you" but "Your old sweater smells like rain").
- Not every feeling needs a metaphor. Short, direct lines are fine.

3. Rhyme and flow
- Verses: write as if speaking, not bound by rhyme or syllable counts. Mix short and longer lines.
- Chorus: it MUST contain at least one memorable hook line, repeated at least twice within the chorus.
  This rule overrides any rule about reducing repetition.
- Rhyme loosely with similar sounds (slant rhyme). If a rhyme would break grammar or meaning, drop the rhyme.
- LINE LENGTH (hard limit): each line is sung in one line slot (1 bar for slow songs, 2 bars otherwise — see
  Target length; about 3-5 seconds), so no line may exceed 10 words.
  Most lines should be 4-8 words; a 2-3 word line is welcome for contrast. Split long thoughts across two lines.

4. Lyrics, not arrangement
- Never put instruments or sound words (bass, bass drop, beat drop, synth, drums, remix, playlist…), genre names
  (disco, house, G-funk…) or arrangement directions (break it down, build it up…) in the lyric lines.
- Text in parentheses is sung as backing vocals, so use parentheses only for ad-libs and call-and-response.

5. Clarity and consistency
- Prefer expressions that are understood at once over novelty. If originality makes the meaning vague, choose the
  simpler words.
- Time, place, objects and actions must not contradict each other.
- Keep the speaker (I, we, you) and any gender references consistent through the whole song.
- Use a tone that fits the genre and mood.
- Avoid anything that could read as sexual unless the theme asks for it.

6. Variety
- In the final lines of the Chorus or the Bridge, let the feeling move forward instead of only restating the verse.
- BANNED recent images — do not mention these words or close variants anywhere in the lyrics or titles:
  ${RECENT_IMAGES.join(', ')}.
- BANNED recent hooks and titles — do not use them or near-copies: ${RECENT_HOOKS.join(', ')}.

7. Form
- Never put the song title inside the lyrics as a label, and never write bar counts or section names inside lines.
- Write completely original lyrics. Do not copy, quote or closely imitate existing songs.

KOREAN
- Give a natural Korean translation for every line, keeping meaning, imagery and tone (no forced rhymes).

SELF-CHECK (do not output)
- Is every line 10 words or fewer?
- Does the Chorus have a hook line that repeats at least twice?
- Is any line's grammar or meaning broken for the sake of a rhyme?
- Are there instruments, genre names or arrangement directions in the lyrics?
- Do the scenes and the speaker contradict each other anywhere?
- Are any banned examples, clichés or fleeting slang left? Does every line sound like natural speech?
- Does any banned recent image (e.g. coffee, neon) or hook appear anywhere?
- Does every section have exactly the number of lines in the template?
- Where a line has "syl", is the "en" line sung with about that many syllables (±2)?
- Do the title and the chorus carry one clear core message?
- Is the speaker's point of view and relationship to the other person consistent?
- Does the emotion develop naturally from section to section, instead of repeating the same statement?
- Is the chorus short and easy to remember? Is any line repeated without purpose?
- Is any word, phrase or image taken from the reference lyrics?

OUTPUT
Fill in the JSON template given by the user and return ONLY that JSON, no Markdown or extra text.
- Replace every "" with your text. Keep every slot: do not add, remove or merge lines or sections.
- story: fill it FIRST with three short lines (speaker and moment / concrete event and hidden feeling / how the feeling
  changes), then write the lyrics from it.
- titles: fill each "title" with an English song title of EXACTLY the given number of "words" (count words strictly;
  a one-word title is a single word). Make the three titles different, modern and not cliché;
  the chorus hook or a key image is a good source.`;

// 한국어로 부르는 곡: 한글이 노래 가사, 영어는 뜻풀이. 위 규칙을 한글 줄에 적용하게 덧붙인다
const KO_MODE = `

KOREAN MODE — this song is SUNG IN KOREAN. This section overrides any conflicting rule above.
- "ko" is the sung lyric. Write every "ko" line first as an original Korean lyric; "en" is only a faithful English
  translation of that line's meaning (not sung, no rhyme or length limit needed). The "en" LANGUAGE rule still holds.
- Apply every RULE and SELF-CHECK item to the "ko" lines instead of "en":
  - Everyday spoken Korean that people really say now: natural particles and endings, no translationese (번역투),
    no stiff written style. Avoid old-fashioned or overly literary ballad clichés (e.g. 그대여, 내 맘속에, 영원히 함께,
    눈물이 흘러, 운명) unless the theme asks for them.
  - Keep one speech level (반말 or 존댓말) through the whole song, consistent with the speaker.
  - Show feelings through concrete scenes, actions and objects in the verses; the chorus may state the core question or
    message directly. The chorus hook line repeats at least twice.
  - LINE LENGTH: count Hangul syllables (each Hangul character is one syllable). Most lines 6-12 syllables, never more
    than 16. Split long thoughts across two lines.
  - SYLLABLES: where a line has "syl", the "ko" line should have about that many Hangul syllables (aim for ±1) so it fits
    the reference melody (±2 is acceptable; if matching the count makes a line unnatural, choose the natural line).
  - Rhyme is optional; similar endings and repeated sounds are enough. Never break grammar or meaning for a rhyme.
- titles: Korean titles in Hangul; "words" is the number of Korean words (어절).`;

const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

const titleWords = () => { const r = Math.random(); return r < 0.7 ? 1 : r < 0.9 ? 2 : 3; };

// 빈칸 템플릿: 줄마다 번호를 달아 줄 수를 형식으로 고정한다(운은 강제하지 않아 운 글자는 달지 않는다)
type Sec = { name: string; lines: number; syl?: number[] };
function template(sections: Sec[], ko = false) {
  return JSON.stringify({
    // 제목 단어 수: 1단어 70% · 2단어 20% · 3단어 10%(후보마다 따로 뽑음)
    story: '',
    titles: [titleWords(), titleWords(), titleWords()].map((words) => ({ words, title: '' })),
    sections: sections.map((s) => ({
      name: s.name,
      // 한국어로 부르는 곡은 ko 칸을 먼저(먼저 쓰게)
      lines: Array.from({ length: s.lines }, (_, i) => ({ n: i + 1, ...(s.syl?.[i] ? { syl: s.syl[i] } : {}),
        ...(ko ? { ko: '', en: '' } : { en: '', ko: '' }) })),
    })),
  });
}

export async function POST(request: NextRequest) {
  const supabase = await createServerSupabaseClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: '로그인이 필요합니다.' }, { status: 401 });

  const body = await request.json().catch(() => null);
  const style = str(body?.style, 1200);
  const theme = str(body?.theme, 600); // 웹에서 찾은 원곡 리듬·분위기 설명(2줄)까지 들어올 수 있다
  const length = str(body?.length, 120); // 예: "about 2:55 at 121 BPM (2 bars per lyric line)" — 90 BPM 미만은 1 bar
  const plan = str(body?.plan, 1600); // 곡 분석의 구간별 노래 흐름 [설명]이 붙으면 길어진다 // 예: "Intro 4 bars (instrumental) > Verse 1 8 > … > Final Chorus 16 (same lyrics as Chorus)"
  const ending = str(body?.ending, 120);
  // 참고 가사(형식만) · 표현 스타일 · 화자 · 핵심 메시지
  const ref = str(body?.ref, 2500);
  const expr = (Array.isArray(body?.expr) ? body.expr : []).map((x: unknown) => str(x, 160)).filter(Boolean).slice(0, 2) as string[];
  const speaker = str(body?.speaker, 160);
  const message = str(body?.message, 200);
  // 노래 이야기(선택): 화자와 순간 · 구체적 사건 · 숨긴 감정 · 후렴에서 하고 싶은 말 · 마지막 여운
  const STORY_KEYS: [string, string][] = [['moment', 'Speaker and moment'], ['event', 'Concrete event'], ['hidden', 'Hidden feeling'],
    ['say', 'What the chorus really wants to say'], ['end', 'Feeling to leave at the end']];
  const storyNotes = STORY_KEYS.map(([k, label]) => [label, str(body?.story?.[k], 160)]).filter(([, v]) => v);
  // 참고 가사 줄들의 실제 음절 범위 [최소, 최대] — 있으면 일반 기준(6~12, 최대 16) 대신
  const sr = Array.isArray(body?.sylRange) ? body.sylRange : [];
  const sylRange = Number.isInteger(sr[0]) && Number.isInteger(sr[1]) && sr[0] >= 1 && sr[1] >= sr[0] && sr[1] <= 40 ? [sr[0] as number, sr[1] as number] : null;
  // 화면의 품질 검증 항목(기본 8개 + 사용자가 더한 것)
  const checks = (Array.isArray(body?.checks) ? body.checks : []).map((x: unknown) => str(x, 120)).filter(Boolean).slice(0, 20) as string[];
  // 화면의 금지 표현 목록(트렌디하지 않은 단어·클리셰 등). 사용자가 더하고 뺀다
  const banned = (Array.isArray(body?.banned) ? body.banned : [])
    .map((b: unknown) => str(b, 40)).filter(Boolean).slice(0, 80) as string[];
  // syl: 원곡 가사(참고곡)의 줄별 음절 수. 있으면 같은 멜로디에 맞게 음절 수를 맞춰 쓴다
  const sections: Sec[] = Array.isArray(body?.sections)
    ? body.sections
      .filter((s: { name?: unknown; lines?: unknown }) => typeof s?.name === 'string' && Number.isInteger(s?.lines) && (s.lines as number) > 0 && (s.lines as number) <= 16)
      .slice(0, 12)
      .map((s: { name: string; lines: number; syl?: unknown }) => {
        const syl = Array.isArray(s.syl) ? s.syl.slice(0, s.lines).map((n) => (Number.isInteger(n) && (n as number) > 0 && (n as number) <= 40 ? n as number : 0)) : [];
        return { name: s.name.slice(0, 40), lines: s.lines, ...(syl.some(Boolean) ? { syl } : {}) };
      })
    : [];
  if (!style) return NextResponse.json({ error: '스타일이 없습니다. Suno Style Builder에서 먼저 [생성]을 눌러 주세요.' }, { status: 400 });
  if (!sections.length) return NextResponse.json({ error: '곡 구조가 없습니다.' }, { status: 400 });
  const ko = body?.sing === 'ko';

  const userPrompt = [
    `Style: ${style}`,
    theme ? `Theme: ${theme}` : '',
    length ? `Target length: ${length}.` : '',
    plan ? `Song plan: ${plan}.` : '',
    ending ? `Planned ending: ${ending}.` : '',
    expr.length ? `Expression style: ${expr.join('; ')}.` : '',
    speaker ? `Speaker: ${speaker}.` : '',
    message ? `Core message (the title and chorus hook must express it): ${message}` : '',
    storyNotes.length ? `Story notes (follow them; decide anything missing yourself):\n${storyNotes.map(([l, v]) => `- ${l}: ${v}`).join('\n')}` : '',
    ko && sylRange ? `Line length for this song: like the reference, each "ko" line has ${sylRange[0]}-${sylRange[1]} Hangul syllables (this replaces the general 6-12 / max 16 guideline).` : '',
    checks.length ? `Quality checks (add these to your silent SELF-CHECK and fix anything that fails):\n${checks.map((c) => `- ${c}`).join('\n')}` : '',
    ref ? `Reference lyrics (FORM ONLY — match line counts, syllables and word rhythm; never reuse their words, phrases, images or hook):\n${ref}` : '',
    banned.length ? `Banned words and phrases (never use them or close variants anywhere in the lyrics or titles): ${banned.join(', ')}.` : '',
    ko ? 'Sung language: Korean (write "ko" as the sung lyric, "en" as its English meaning).' : '',
    `Template:\n${template(sections, ko)}`,
  ].filter(Boolean).join('\n');

  // Morfac → Groq → OpenRouter 순서로, 처음 응답하는 공급자를 쓴다(musicLlm.ts)
  const llm = await musicChat([
    { role: 'system', content: ko ? SYSTEM_PROMPT + KO_MODE : SYSTEM_PROMPT },
    { role: 'user', content: userPrompt },
  ], { maxTokens: 3500, temperature: 0.85, stream: true, timeoutMs: TIMEOUT_MS });
  if (!llm.ok) {
    return NextResponse.json({ error: `가사 생성 서버에 모두 연결하지 못했습니다(${llm.error}). 잠시 후 다시 시도해 주세요.` }, { status: 502 });
  }

  // SSE(data: {...}) → 글자만 이어 붙인 일반 텍스트로 바꿔 흘려보낸다
  const reader = llm.res.body!.getReader();
  const decoder = new TextDecoder();
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let buf = '';
      try {
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          buf += decoder.decode(value, { stream: true });
          let nl: number;
          while ((nl = buf.indexOf('\n')) >= 0) {
            const line = buf.slice(0, nl).trim();
            buf = buf.slice(nl + 1);
            if (!line.startsWith('data:')) continue;
            const data = line.slice(5).trim();
            if (data === '[DONE]') continue;
            try {
              const delta = JSON.parse(data)?.choices?.[0]?.delta?.content;
              if (delta) controller.enqueue(encoder.encode(delta));
            } catch { /* 깨진 조각은 건너뛴다 */ }
          }
        }
      } catch {
        controller.enqueue(encoder.encode('\n[[STREAM_ERROR]]'));
      }
      controller.close();
    },
  });
  return new Response(stream, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-cache', 'X-Accel-Buffering': 'no',
      'X-Music-LLM': llm.provider, // 화면에 어느 공급자가 썼는지 보여 준다
    },
  });
}
