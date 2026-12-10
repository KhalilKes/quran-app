import { Routes } from '@angular/router';

export const routes: Routes = [
  { path: '', redirectTo: 'home', pathMatch: 'full' },
  {
    path: 'home',
    loadComponent: () => import('./home/home.component').then(m => m.HomeComponent),
  },
  {
    path: 'chapter/:id',
    loadComponent: () => import('./chapter/chapter.component').then(m => m.ChapterComponent),
  },
  {
    path: 'exam',
    loadComponent: () => import('./exam/exam.component').then(m => m.ExamComponent),
  },
  {
    path: 'hafiz-quiz',
    loadComponent: () =>
      import('./hafiz-quiz/hafiz-quiz.component').then(m => m.HafizQuizComponent),
  },
  {
    path: 'tafsir-exam',
    loadComponent: () =>
      import('./tafsir-exam/tafsir-exam.component').then(m => m.TafsirExamComponent),
  },
];
