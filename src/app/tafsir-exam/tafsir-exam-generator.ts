import { AyahTafsir, Chapter, UthmaniVerse } from '../backend.service';

export interface TafsirQuestion {
  surah: Chapter;
  verseNumber: number;
  verseText: string;
  correctText: string;
  options: string[];
}

export interface TafsirSeed {
  chapterId: number;
  verseNumber: number;
}

export function pickSeeds(count: number, verses: readonly UthmaniVerse[]): TafsirSeed[] {
  return sample(verses, count).map(v => ({ chapterId: v.chapterId, verseNumber: v.verseNumber }));
}

export function generateTafsirExam(
  count: number,
  chapters: readonly Chapter[],
  versesByKey: Map<string, UthmaniVerse>,
  tafsirs: readonly AyahTafsir[],
): TafsirQuestion[] {
  const chapterById = new Map(chapters.map(c => [c.id, c] as const));
  const usable = tafsirs.filter(t => t.text.length > 0);
  if (usable.length < count + 3) return [];

  const shuffled = shuffle(usable);
  const correct = shuffled.slice(0, count);
  const distractorPool = shuffled.slice(count);

  return correct.map(c => {
    const distractors = sample(
      distractorPool.filter(t => !(t.chapterId === c.chapterId && t.verseNumber === c.verseNumber)),
      3,
    ).map(t => t.text);
    const key = `${c.chapterId}:${c.verseNumber}`;
    const verse = versesByKey.get(key);
    const surah = chapterById.get(c.chapterId);
    return {
      surah: surah!,
      verseNumber: c.verseNumber,
      verseText: verse?.text ?? '',
      correctText: c.text,
      options: shuffle([c.text, ...distractors]),
    };
  });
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
