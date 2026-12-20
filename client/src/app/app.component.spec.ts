import { TestBed } from '@angular/core/testing';
import { AppComponent } from './app.component';

// The generated welcome-page tests were removed with the welcome page. Real tests are in the
// Backlog (Jest + Playwright).
describe('AppComponent', () => {
  it('should create the app', async () => {
    await TestBed.configureTestingModule({ imports: [AppComponent] }).compileComponents();
    expect(TestBed.createComponent(AppComponent).componentInstance).toBeTruthy();
  });
});
