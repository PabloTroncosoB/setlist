import { Component, inject, OnInit } from '@angular/core';
import { MatToolbarModule } from '@angular/material/toolbar';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { GoogleAuthService } from '../../services/google-auth.service';
import { environment } from '../../../environments/environment';

@Component({
  selector: 'app-sign-in-button',
  imports: [MatToolbarModule, MatButtonModule, MatIconModule],
  template: `
    <mat-toolbar class="topbar">
      <span class="brand">SetlistApp</span>
      <span class="spacer"></span>
      @if (auth.user()) {
        <span class="user">{{ auth.user()?.email || 'Sesión activa' }}</span>
        <button mat-stroked-button color="primary" (click)="onSignOut()">
          <mat-icon>logout</mat-icon>
          Salir
        </button>
      } @else {
        <button mat-flat-button color="primary" [disabled]="!auth.initialized()" (click)="onSignIn()">
          <mat-icon>login</mat-icon>
          Conectar Google Drive
        </button>
      }
    </mat-toolbar>
  `,
  styles: [
    `
      .topbar {
        position: sticky;
        top: 0;
        z-index: 10;
      }
      .brand {
        font-weight: 600;
      }
      .spacer {
        flex: 1;
      }
      .user {
        margin-right: 12px;
        font-size: 0.85rem;
        opacity: 0.85;
      }
    `,
  ],
})
export class SignInButtonComponent implements OnInit {
  auth = inject(GoogleAuthService);

  ngOnInit(): void {
    this.auth.init(environment.googleClientId).catch(() => undefined);
  }

  async onSignIn(): Promise<void> {
    try {
      await this.auth.signIn();
    } catch (err) {
      console.error('sign-in failed', err);
    }
  }

  onSignOut(): void {
    this.auth.signOut();
  }
}
