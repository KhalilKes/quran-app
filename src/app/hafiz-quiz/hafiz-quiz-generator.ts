import { AyahAudio, Chapter } from '../backend.service';

export interface HafizQuizQuestion {
  audioUrl: string;
  verseNumber: number;
  correctSurah: Chapter;
  options: Chapter[];
}

const OPTION_COUNT = 4;

export function generateHafizQuiz(
  count: number,
  chapters: readonly Chapter[],
  audio: readonly AyahAudio[],
): HafizQuizQuestion[] {
  const chapterById = new Map(chapters.map(c => [c.id, c] as const));
  const pool = audio.filter(a => chapterById.has(a.chapterId));
  return sample(pool, count).map(a => buildQuestion(a, chapterById.get(a.chapterId)!, chapters));
}

function buildQuestion(
  ayah: AyahAudio,
  correct: Chapter,
  chapters: readonly Chapter[],
): HafizQuizQuestion {
  const distractors: Chapter[] = [];
  const used = new Set<number>([correct.id]);
  let guard = 0;
  while (distractors.length < OPTION_COUNT - 1 && guard++ < 200) {
    const pick = chapters[(Math.random() * chapters.length) | 0];
    if (!used.has(pick.id)) {
      used.add(pick.id);
      distractors.push(pick);
    }
  }
  return {
    audioUrl: ayah.url,
    verseNumber: ayah.verseNumber,
    correctSurah: correct,
    options: shuffle([correct, ...distractors]),
  };
}

function shuffle<T>(arr: readonly T[]): T[] {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function sample<T>(arr: readonly T[], n: number): T[] {
  return shuffle(arr).slice(0, Math.min(n, arr.length));
}
