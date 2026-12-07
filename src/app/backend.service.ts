import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map, shareReplay } from 'rxjs';
import { environment } from '../environments/environment';

export interface Chapter {
  id: number;
  name_arabic: string;
  name_simple: string;
  verses_count: number;
}

export interface VerseWithAudio {
  number: number;
  text: string;
  audioUrl: string;
}

export interface UthmaniVerse {
  chapterId: number;
  verseNumber: number;
  text: string;
}

interface VersesWithAudioResponse {
  verses: Array<{
    verse_number: number;
    text_uthmani: string;
    audio: { url: string };
  }>;
}

interface UthmaniAllResponse {
  verses: Array<{ verse_key: string; text_uthmani: string }>;
}

@Injectable({ providedIn: 'root' })
export class BackendService {
  private readonly http = inject(HttpClient);

  private chapters$?: Observable<{ chapters: Chapter[] }>;
  private allUthmani$?: Observable<UthmaniVerse[]>;

  getAllChapters(): Observable<{ chapters: Chapter[] }> {
    if (!this.chapters$) {
      this.chapters$ = this.http
        .get<{ chapters: Chapter[] }>(`${environment.apiQDC}/chapters`)
        .pipe(shareReplay({ bufferSize: 1, refCount: false }));
    }
    return this.chapters$;
  }

  getChapterByID(id: number): Observable<{ chapter: Chapter }> {
    return this.http.get<{ chapter: Chapter }>(`${environment.apiQDC}/chapters/${id}`);
  }

  getVersesWithAudio(
    chapterId: number,
    reciterId: number = environment.defaultReciterId,
  ): Observable<VerseWithAudio[]> {
    const url =
      `${environment.apiQuran}/verses/by_chapter/${chapterId}` +
      `?audio=${reciterId}&fields=text_uthmani&per_page=300&words=false`;
    return this.http.get<VersesWithAudioResponse>(url).pipe(
      map(r =>
        r.verses.map(v => ({
          number: v.verse_number,
          text: v.text_uthmani,
          audioUrl: `${environment.audioHost}/${v.audio.url}`,
        })),
      ),
    );
  }

  getAllUthmani(): Observable<UthmaniVerse[]> {
    if (!this.allUthmani$) {
      this.allUthmani$ = this.http
        .get<UthmaniAllResponse>(`${environment.apiQuran}/quran/verses/uthmani`)
        .pipe(
          map(r =>
            r.verses.map(v => {
              const [ch, vn] = v.verse_key.split(':');
              return { chapterId: +ch, verseNumber: +vn, text: v.text_uthmani };
            }),
          ),
          shareReplay({ bufferSize: 1, refCount: false }),
        );
    }
    return this.allUthmani$;
  }
}
