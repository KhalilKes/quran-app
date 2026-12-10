import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  numberAttribute,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { map, shareReplay, switchMap } from 'rxjs';
import { BackendService, Chapter, Reciter, VerseWithAudio } from '../backend.service';
import { AudioPlayerService } from '../shared/audio-player.service';
import { environment } from '../../environments/environment';

type Phase = 'loading' | 'setup' | 'playing';
type Outcome = 'success' | 'failure';

const AUTO_START_MAX = 10;
const RECITER_STORAGE_KEY = 'reciterId';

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

  readonly reciterId = signal(readStoredReciter());
  readonly reciters = toSignal(this.backend.getReciters(), { initialValue: [] as Reciter[] });

  private readonly loadParams = computed(() => ({ id: this.id(), reciterId: this.reciterId() }));

  private readonly chapter$ = toObservable(this.id).pipe(
    switchMap(id => this.backend.getChapterByID(id).pipe(map(r => r.chapter))),
    shareReplay({ bufferSize: 1, refCount: true }),
  );

  private readonly verses$ = toObservable(this.loadParams).pipe(
    switchMap(({ id, reciterId }) => this.backend.getVersesWithAudio(id, reciterId)),
    shareReplay({ bufferSize: 1, refCount: true }),
  );

  readonly chapter = toSignal<Chapter | null>(this.chapter$, { initialValue: null });
  readonly allVerses = toSignal(this.verses$, { initialValue: [] as VerseWithAudio[] });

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

  readonly correctTexts = computed(() => this.selectedVerses().map(v => v.text), {
    equal: arrayEquals,
  });

  readonly pool = linkedSignal<readonly string[], string[]>({
    source: () => this.correctTexts(),
    computation: texts => shuffle(texts),
  });

  readonly answers = linkedSignal<readonly string[], string[]>({
    source: () => this.correctTexts(),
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

  private lastResetId = -1;

  constructor() {
    effect(() => {
      try {
        localStorage.setItem(RECITER_STORAGE_KEY, String(this.reciterId()));
      } catch {
        // storage unavailable (private mode, quota) — reciter still applies this session
      }
    });

    this.verses$.pipe(takeUntilDestroyed()).subscribe(verses => {
      const cid = this.id();
      if (cid === this.lastResetId) return;
      this.lastResetId = cid;
      const total = verses.length;
      this.rangeFrom.set(1);
      this.rangeTo.set(total <= AUTO_START_MAX ? total : AUTO_START_MAX);
      this.outcome.set(null);
      this.audio.stop();
      this.phase.set(total <= AUTO_START_MAX ? 'playing' : 'setup');
    });

    inject(DestroyRef).onDestroy(() => this.audio.stop());
  }

  setReciter(raw: string | number): void {
    const n = Math.floor(Number(raw));
    if (!Number.isFinite(n) || n <= 0 || n === this.reciterId()) return;
    this.audio.stop();
    this.reciterId.set(n);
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
    const verse = this.selectedVerses().find(v => v.text === text);
    this.pool.update(p => {
      const i = p.indexOf(text);
      return i < 0 ? p : [...p.slice(0, i), ...p.slice(i + 1)];
    });
    this.answers.update(a => [...a, text]);
    if (verse) this.audio.playOne(verse.audioUrl, this.answers().length - 1);
  }

  readonly pickAnnouncement = computed(() => {
    const picked = this.answers().length;
    const total = this.selectedVerses().length;
    return picked === 0 ? '' : `تم اختيار ${picked} من ${total}`;
  });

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

function readStoredReciter(): number {
  try {
    const raw = localStorage.getItem(RECITER_STORAGE_KEY);
    const n = raw ? Number(raw) : NaN;
    return Number.isFinite(n) && n > 0 ? n : environment.defaultReciterId;
  } catch {
    return environment.defaultReciterId;
  }
}
