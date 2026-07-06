import { Component, inject, OnInit } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { SignInButtonComponent } from './components/sign-in-button/sign-in-button.component';
import { SetlistService } from './services/setlist.service';
import { GoogleAuthService } from './services/google-auth.service';
import { effect } from '@angular/core';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, SignInButtonComponent, MatSnackBarModule],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App implements OnInit {
  private snack = inject(MatSnackBar);
  private setlists = inject(SetlistService);
  private auth = inject(GoogleAuthService);

  constructor() {
    let lastError: string | null = null;
    effect(() => {
      const err = this.setlists.lastSyncError();
      if (err && err !== lastError) {
        this.snack.open(`Drive: ${err}`, 'OK', { duration: 4000 });
      }
      lastError = err;
    });
    effect(() => {
      if (this.auth.user()) {
        this.setlists.hydrateFromDriveIfSignedIn().catch(() => undefined);
      }
    });
  }

  ngOnInit(): void {}
}
