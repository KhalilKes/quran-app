import { Injectable, computed, signal } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class AudioPlayerService {
  private audio?: HTMLAudioElement;
  private queue: string[] = [];
  private readonly _playingIndex = signal(-1);

  readonly playingIndex = this._playingIndex.asReadonly();
  readonly isPlaying = computed(() => this._playingIndex() >= 0);

  playSequence(urls: readonly string[]): void {
    this.stop();
    if (urls.length === 0) return;
    this.queue = [...urls];
    this.playAt(0);
  }

  playOne(url: string, markIndex: number): void {
    this.stop();
    if (!url) return;
    const a = new Audio(url);
    this.audio = a;
    this._playingIndex.set(markIndex);
    a.onended = () => this.stop();
    a.onerror = () => this.stop();
    void a.play().catch(() => this.stop());
  }

  stop(): void {
    if (this.audio) {
      this.audio.onended = null;
      this.audio.onerror = null;
      this.audio.pause();
      this.audio.src = '';
      this.audio = undefined;
    }
    this._playingIndex.set(-1);
  }

  private playAt(index: number): void {
    if (index >= this.queue.length) {
      this.stop();
      return;
    }
    const a = new Audio(this.queue[index]);
    this.audio = a;
    this._playingIndex.set(index);
    a.onended = () => this.playAt(index + 1);
    a.onerror = () => this.stop();
    void a.play().catch(() => this.stop());
  }
}
