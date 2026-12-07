import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  input,
  linkedSignal,
  numberAttribute,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { forkJoin, map, shareReplay, switchMap } from 'rxjs';
import { BackendService, Chapter, VerseWithAudio } from '../backend.service';
import { AudioPlayerService } from '../shared/audio-player.service';

type Phase = 'loading' | 'setup' | 'playing';
type Outcome = 'success' | 'failure';

const AUTO_START_MAX = 10;

@Component({
  selector: 'app-chapter',
  imports: [RouterLink],
  templateUrl: './chapter.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChapterComponent {
  private readonly backend = inject(BackendService);
  readonly audio = inject(AudioPlayerService);

  readonly id = input.required<number, string | number>({ transform: numberAttribute });

  private readonly load$ = toObservable(this.id).pipe(
    switchMap(id =>
      forkJoin({
        chapter: this.backend.getChapterByID(id).pipe(map(r => r.chapter)),
        verses: this.backend.getVersesWithAudio(id),
      }),
    ),
    shareReplay({ bufferSize: 1, refCount: true }),
  );

  readonly chapter = toSignal(
    this.load$.pipe(map((r): Chapter | null => r.chapter)),
    { initialValue: null },
  );

  readonly allVerses = toSignal(
    this.load$.pipe(map(r => r.verses)),
    { initialValue: [] as VerseWithAudio[] },
  );

  readonly rangeFrom = signal(1);
  readonly rangeTo = signal(1);
  readonly phase = signal<Phase>('loading');
  readonly outcome = signal<Outcome | null>(null);

  readonly selectedVerses = computed(() => {
    const all = this.allVerses();
    const from = Math.max(1, Math.min(all.length, this.rangeFrom()));
    const to = Math.max(from, Math.min(all.length, this.rangeTo()));
    return all.slice(from - 1, to);
  });

  readonly correctTexts = computed(() => this.selectedVerses().map(v => v.text));

  readonly pool = linkedSignal<VerseWithAudio[], string[]>({
    source: () => this.selectedVerses(),
    computation: verses => shuffle(verses.map(v => v.text)),
  });

  readonly answers = linkedSignal<VerseWithAudio[], string[]>({
    source: () => this.selectedVerses(),
    computation: () => [],
  });

  readonly progressPct = computed(() => {
    const total = this.selectedVerses().length;
    return total === 0 ? 0 : Math.round((this.answers().length / total) * 100);
  });

  readonly showBasmala = computed(() => {
    const cid = this.id();
    return cid !== 1 && cid !== 9 && this.rangeFrom() === 1;
  });

  readonly canCheck = computed(() => this.pool().length === 0 && this.answers().length > 0);
  readonly canUndo = computed(() => this.answers().length > 0);
  readonly needsSetup = computed(() => this.allVerses().length > AUTO_START_MAX);

  constructor() {
    this.load$.pipe(takeUntilDestroyed()).subscribe(({ verses }) => {
      const total = verses.length;
      this.rangeFrom.set(1);
      this.rangeTo.set(total <= AUTO_START_MAX ? total : AUTO_START_MAX);
      this.outcome.set(null);
      this.audio.stop();
      this.phase.set(total <= AUTO_START_MAX ? 'playing' : 'setup');
    });

    inject(DestroyRef).onDestroy(() => this.audio.stop());
  }

  presetFirst(count: number): void {
    const max = this.allVerses().length;
    if (max === 0) return;
    this.rangeFrom.set(1);
    this.rangeTo.set(Math.min(count, max));
  }

  presetAll(): void {
    this.rangeFrom.set(1);
    this.rangeTo.set(this.allVerses().length);
  }

  updateFrom(raw: string | number): void {
    const max = this.allVerses().length;
    const v = Math.max(1, Math.min(max, Math.floor(Number(raw) || 1)));
    this.rangeFrom.set(v);
    if (this.rangeTo() < v) this.rangeTo.set(v);
  }

  updateTo(raw: string | number): void {
    const max = this.allVerses().length;
    const v = Math.max(this.rangeFrom(), Math.min(max, Math.floor(Number(raw) || 1)));
    this.rangeTo.set(v);
  }

  start(): void {
    this.audio.stop();
    this.outcome.set(null);
    this.pool.set(shuffle(this.correctTexts()));
    this.answers.set([]);
    this.phase.set('playing');
  }

  pick(text: string): void {
    this.pool.update(p => {
      const i = p.indexOf(text);
      return i < 0 ? p : [...p.slice(0, i), ...p.slice(i + 1)];
    });
    this.answers.update(a => [...a, text]);
  }

  undo(): void {
    const a = this.answers();
    if (a.length === 0) return;
    this.answers.set(a.slice(0, -1));
    this.pool.update(p => [...p, a[a.length - 1]]);
  }

  check(): void {
    this.audio.stop();
    this.outcome.set(arrayEquals(this.correctTexts(), this.answers()) ? 'success' : 'failure');
  }

  retry(): void {
    this.outcome.set(null);
    this.pool.set(shuffle(this.correctTexts()));
    this.answers.set([]);
  }

  reveal(): void {
    this.outcome.set(null);
    this.answers.set([...this.correctTexts()]);
    this.pool.set([]);
  }

  backToSetup(): void {
    this.audio.stop();
    this.outcome.set(null);
    if (this.needsSetup()) {
      this.phase.set('setup');
    } else {
      this.pool.set(shuffle(this.correctTexts()));
      this.answers.set([]);
    }
  }

  toggleAudio(): void {
    if (this.audio.isPlaying()) {
      this.audio.stop();
    } else {
      this.audio.playSequence(this.selectedVerses().map(v => v.audioUrl));
    }
  }
}

function shuffle<T>(arr: readonly T[]): T[] {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function arrayEquals(a: readonly string[], b: readonly string[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}
