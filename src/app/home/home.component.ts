import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { BackendService, Chapter } from '../backend.service';

type LengthFilter = 'all' | 'short' | 'medium' | 'long';

const MEDIUM_MAX = 50;
const SHORT_MAX = 11;

@Component({
  selector: 'app-home',
  imports: [RouterLink],
  templateUrl: './home.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HomeComponent {
  private readonly backend = inject(BackendService);

  readonly chapters = toSignal(
    this.backend.getAllChapters().pipe(map(r => r.chapters)),
    { initialValue: [] as Chapter[] },
  );

  readonly search = signal('');
  readonly filter = signal<LengthFilter>('all');

  readonly filteredChapters = computed(() => {
    const q = this.search().trim().toLocaleLowerCase();
    const f = this.filter();
    return this.chapters().filter(c => {
      const bySearch =
        !q ||
        c.name_arabic.toLocaleLowerCase().includes(q) ||
        c.name_simple.toLocaleLowerCase().includes(q) ||
        String(c.id).includes(q);
      const byLength =
        f === 'all' ||
        (f === 'short' && c.verses_count <= SHORT_MAX) ||
        (f === 'medium' && c.verses_count > SHORT_MAX && c.verses_count <= MEDIUM_MAX) ||
        (f === 'long' && c.verses_count > MEDIUM_MAX);
      return bySearch && byLength;
    });
  });

  onSearchInput(e: Event): void {
    this.search.set((e.target as HTMLInputElement).value);
  }

  setFilter(f: LengthFilter): void {
    this.filter.set(f);
  }
}
