import { Chapter, UthmaniVerse } from '../backend.service';

export interface ExamQuestion {
  surah: Chapter;
  verseNumber: number;
  verseText: string;
  correctText: string;
  options: string[];
}

export function generateExam(
  count: number,
  chapters: readonly Chapter[],
  verses: readonly UthmaniVerse[],
): ExamQuestion[] {
  const byChapter = new Map<number, UthmaniVerse[]>();
  for (const v of verses) {
    const list = byChapter.get(v.chapterId);
    if (list) list.push(v);
    else byChapter.set(v.chapterId, [v]);
  }
  for (const list of byChapter.values()) {
    list.sort((a, b) => a.verseNumber - b.verseNumber);
  }

  const chapterById = new Map(chapters.map(c => [c.id, c] as const));

  const seeds: UthmaniVerse[] = [];
  for (const list of byChapter.values()) {
    for (let i = 0; i < list.length - 1; i++) seeds.push(list[i]);
  }

  const picked = sample(seeds, count);
  return picked.map(seed => buildQuestion(seed, byChapter, chapterById, verses));
}

function buildQuestion(
  seed: UthmaniVerse,
  byChapter: Map<number, UthmaniVerse[]>,
  chapterById: Map<number, Chapter>,
  allVerses: readonly UthmaniVerse[],
): ExamQuestion {
  const chList = byChapter.get(seed.chapterId)!;
  const seedIdx = chList.findIndex(v => v.verseNumber === seed.verseNumber);
  const correct = chList[seedIdx + 1].text;

  const sameChapterCandidates = chList
    .filter((_, i) => Math.abs(i - seedIdx) > 1)
    .map(v => v.text)
    .filter(t => t !== correct);

  const distractors: string[] = [];
  for (const t of shuffle(sameChapterCandidates).slice(0, 2)) distractors.push(t);

  let guard = 0;
  while (distractors.length < 3 && guard++ < 40) {
    const pick = allVerses[(Math.random() * allVerses.length) | 0];
    if (
      pick.chapterId !== seed.chapterId &&
      pick.text !== seed.text &&
      pick.text !== correct &&
      !distractors.includes(pick.text)
    ) {
      distractors.push(pick.text);
    }
  }

  return {
    surah: chapterById.get(seed.chapterId)!,
    verseNumber: seed.verseNumber,
    verseText: seed.text,
    correctText: correct,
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
