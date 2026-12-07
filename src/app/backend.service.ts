import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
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

interface VersesWithAudioResponse {
  verses: Array<{
    verse_number: number;
    text_uthmani: string;
    audio: { url: string };
  }>;
}

@Injectable({ providedIn: 'root' })
export class BackendService {
  private readonly http = inject(HttpClient);

  getAllChapters(): Observable<{ chapters: Chapter[] }> {
    return this.http.get<{ chapters: Chapter[] }>(`${environment.apiQDC}/chapters`);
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
}
