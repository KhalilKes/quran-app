import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { forkJoin, map } from 'rxjs';
import { BackendService } from '../backend.service';
import { AudioPlayerService } from '../shared/audio-player.service';
import { HafizQuizQuestion, generateHafizQuiz } from './hafiz-quiz-generator';

type Phase = 'setup' | 'loading' | 'playing' | 'finished';
export type QuestionCount = 5 | 10 | 20;

interface AnswerRecord {
  selectedChapterId: number;
  isCorrect: boolean;
}

const COUNT_OPTIONS: readonly QuestionCount[] = [5, 10, 20];

@Component({
  selector: 'app-hafiz-quiz',
  imports: [RouterLink],
  templateUrl: './hafiz-quiz.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HafizQuizComponent {
  private readonly backend = inject(BackendService);
  readonly audio = inject(AudioPlayerService);

  readonly phase = signal<Phase>('setup');
  readonly count = signal<QuestionCount>(10);
  readonly questions = signal<HafizQuizQuestion[]>([]);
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
    if (p >= 90) return 'ممتاز! أذنك مدربة';
    if (p >= 70) return 'أحسنت، أداء جيد';
    if (p >= 50) return 'يمكنك المزيد، واصل الاستماع';
    return 'لا بأس، الاستماع المتكرر مفتاح التمييز';
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => this.audio.stop());
  }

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
      audio: this.backend.getAllAudio(),
    }).subscribe({
      next: ({ chapters, audio }) => {
        this.questions.set(generateHafizQuiz(this.count(), chapters, audio));
        this.phase.set('playing');
        this.playCurrent();
      },
      error: () => {
        this.loadError.set('تعذر تحميل بيانات القرآن. تحقق من الاتصال.');
        this.phase.set('setup');
      },
    });
  }

  answer(chapterId: number): void {
    if (this.hasAnswered()) return;
    const q = this.currentQuestion();
    if (!q) return;
    const isCorrect = q.correctSurah.id === chapterId;
    this.answers.update(a => [...a, { selectedChapterId: chapterId, isCorrect }]);
  }

  next(): void {
    this.audio.stop();
    if (this.isLast()) {
      this.phase.set('finished');
    } else {
      this.currentIndex.update(i => i + 1);
      this.playCurrent();
    }
  }

  restart(): void {
    this.audio.stop();
    this.phase.set('setup');
    this.questions.set([]);
    this.answers.set([]);
    this.currentIndex.set(0);
    this.loadError.set(null);
  }

  replay(): void {
    const q = this.currentQuestion();
    if (q) this.audio.playSequence([q.audioUrl]);
  }

  private playCurrent(): void {
    const q = this.currentQuestion();
    if (q) this.audio.playSequence([q.audioUrl]);
  }

  optionState(chapterId: number): 'idle' | 'correct' | 'wrong' | 'muted' {
    if (!this.hasAnswered()) return 'idle';
    const q = this.currentQuestion();
    if (!q) return 'idle';
    const isCorrect = q.correctSurah.id === chapterId;
    const isSelected = this.currentAnswer()!.selectedChapterId === chapterId;
    if (isCorrect) return 'correct';
    if (isSelected) return 'wrong';
    return 'muted';
  }
}
