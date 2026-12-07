import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { ChapterComponent } from './chapter.component';

describe('ChapterComponent', () => {
  beforeEach(() =>
    TestBed.configureTestingModule({
      imports: [ChapterComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }),
  );

  it('should create', () => {
    const fixture = TestBed.createComponent(ChapterComponent);
    fixture.componentRef.setInput('id', 1);
    expect(fixture.componentInstance).toBeTruthy();
  });
});
