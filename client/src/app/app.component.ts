import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';

// The root: just the router. Login and the shell (sidebar + pages) are routes (app.routes.ts).
@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet],
  template: '<router-outlet />',
})
export class AppComponent {}
