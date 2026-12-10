import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { forkJoin, map } from 'rxjs';
import {
  AyahTafsir,
  BackendService,
  TAFSIR_MUYASSAR_ID,
  UthmaniVerse,
} from '../backend.service';
import {
  TafsirQuestion,
  generateTafsirExam,
  pickSeeds,
} from './tafsir-exam-generator';

type Phase = 'setup' | 'loading' | 'playing' | 'finished';
export type QuestionCount = 5 | 10 | 20 | 50;

interface AnswerRecord {
  selectedIndex: number;
  isCorrect: boolean;
}

const COUNT_OPTIONS: readonly QuestionCount[] = [5, 10, 20, 50];
const EXTRA_SEEDS = 3;

@Component({
  selector: 'app-tafsir-exam',
  imports: [RouterLink],
  templateUrl: './tafsir-exam.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TafsirExamComponent {
  private readonly backend = inject(BackendService);

  readonly phase = signal<Phase>('setup');
  readonly count = signal<QuestionCount>(10);
  readonly questions = signal<TafsirQuestion[]>([]);
  readonly currentIndex = signal(0);
  readonly answers = signal<AnswerRecord[]>([]);
  readonly loadError = signal<string | null>(null);

  readonly countOptions = COUNT_OPTIONS;

  readonly currentQuestion = computed(() => this.questions()[this.currentIndex()]);
  readonly currentAnswer = computed<AnswerRecord | undefined>(
    () => this.answers()[this.currentIndex()],
  );
  readonly hasAnswered = computed(() => this.currentAnswer() !== undefined);
  readonly isLast = computed(() => this.currentIndex() === this.count() - 1);

  readonly score = computed(() => this.answers().filter(a => a.isCorrect).length);
  readonly percent = computed(() => Math.round((this.score() / this.count()) * 100));
  readonly progressPct = computed(() =>
    Math.round((this.answers().length / this.count()) * 100),
  );

  readonly gradeTone = computed<'gold' | 'green' | 'blue' | 'rose'>(() => {
    const p = this.percent();
    if (p >= 90) return 'gold';
    if (p >= 70) return 'green';
    if (p >= 50) return 'blue';
    return 'rose';
  });

  readonly gradeMessage = computed(() => {
    const p = this.percent();
    if (p >= 90) return 'ممتاز! فهمك للتفسير قوي';
    if (p >= 70) return 'أحسنت، أداء جيد';
    if (p >= 50) return 'يمكنك المزيد، واصل القراءة';
    return 'لا بأس، التفسير يحتاج مراجعة';
  });

  selectCount(n: QuestionCount): void {
    this.count.set(n);
  }

  start(): void {
    this.phase.set('loading');
    this.loadError.set(null);
    this.currentIndex.set(0);
    this.answers.set([]);

    forkJoin({
      chapters: this.backend.getAllChapters().pipe(map(r => r.chapters)),
      verses: this.backend.getAllUthmani(),
    }).subscribe({
      next: ({ chapters, verses }) => {
        const seeds = pickSeeds(this.count() + EXTRA_SEEDS, verses);
        const fetches = seeds.map(s =>
          this.backend.getTafsirByAyah(TAFSIR_MUYASSAR_ID, s.chapterId, s.verseNumber),
        );
        forkJoin(fetches).subscribe({
          next: tafsirs => {
            const versesByKey = new Map<string, UthmaniVerse>();
            for (const v of verses) versesByKey.set(`${v.chapterId}:${v.verseNumber}`, v);
            const qs = generateTafsirExam(this.count(), chapters, versesByKey, tafsirs);
            if (qs.length < this.count()) {
              this.loadError.set('تعذر تحضير الأسئلة، حاول مرة أخرى.');
              this.phase.set('setup');
              return;
            }
            this.questions.set(qs);
            this.phase.set('playing');
          },
          error: () => {
            this.loadError.set('تعذر تحميل التفاسير. تحقق من الاتصال.');
            this.phase.set('setup');
          },
        });
      },
      error: () => {
        this.loadError.set('تعذر تحميل بيانات القرآن. تحقق من الاتصال.');
        this.phase.set('setup');
      },
    });
  }

  answer(optionIndex: number): void {
    if (this.hasAnswered()) return;
    const q = this.currentQuestion();
    if (!q) return;
    const isCorrect = q.options[optionIndex] === q.correctText;
    this.answers.update(a => [...a, { selectedIndex: optionIndex, isCorrect }]);
  }

  next(): void {
    if (this.isLast()) {
      this.phase.set('finished');
    } else {
      this.currentIndex.update(i => i + 1);
    }
  }

  restart(): void {
    this.phase.set('setup');
    this.questions.set([]);
    this.answers.set([]);
    this.currentIndex.set(0);
    this.loadError.set(null);
  }

  optionState(i: number): 'idle' | 'correct' | 'wrong' | 'muted' {
    if (!this.hasAnswered()) return 'idle';
    const q = this.currentQuestion();
    if (!q) return 'idle';
    const isCorrect = q.options[i] === q.correctText;
    const isSelected = this.currentAnswer()!.selectedIndex === i;
    if (isCorrect) return 'correct';
    if (isSelected) return 'wrong';
    return 'muted';
  }
}
