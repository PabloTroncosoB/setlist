import { Component, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatListModule } from '@angular/material/list';
import { SetlistService } from '../../services/setlist.service';

@Component({
  selector: 'app-setlist-list',
  imports: [
    FormsModule,
    RouterLink,
    MatButtonModule,
    MatCardModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatListModule,
  ],
  template: `
    <div class="header">
      <h1>Mis setlists</h1>
      <button mat-flat-button color="primary" (click)="promptCreate()">
        <mat-icon>add</mat-icon>
        Nuevo setlist
      </button>
    </div>

    @if (newTitle() !== null) {
      <mat-card class="new-card">
        <mat-form-field appearance="outline" class="grow">
          <mat-label>Nombre del setlist</mat-label>
          <input matInput [(ngModel)]="newTitle" (keyup.enter)="confirmCreate()" />
        </mat-form-field>
        <button mat-flat-button color="primary" (click)="confirmCreate()">Crear</button>
        <button mat-button (click)="newTitle.set(null)">Cancelar</button>
      </mat-card>
    }

    @if (service.setlists().length === 0) {
      <mat-card class="empty">
        <mat-icon>library_music</mat-icon>
        <p>Aún no hay setlists. Crea uno para empezar.</p>
      </mat-card>
    } @else {
      <mat-nav-list class="list">
        @for (s of service.setlists(); track s.id) {
          <mat-list-item>
            <a [routerLink]="['/setlist', s.id]" class="item">
              <span class="title">{{ s.title }}</span>
              <span class="muted">{{ s.items.length }} {{ s.items.length === 1 ? 'elemento' : 'elementos' }}</span>
            </a>
            <button mat-icon-button (click)="promptRename(s.id, $event)" aria-label="Renombrar">
              <mat-icon>edit</mat-icon>
            </button>
            <button mat-icon-button color="warn" (click)="confirmDelete(s.id, s.title, $event)" aria-label="Borrar">
              <mat-icon>delete</mat-icon>
            </button>
          </mat-list-item>
        }
      </mat-nav-list>
    }
  `,
  styles: [
    `
      .header {
        display: flex;
        align-items: center;
        gap: 12px;
        margin-bottom: 16px;
      }
      .header h1 {
        margin: 0;
        flex: 1;
      }
      .new-card,
      .empty {
        display: flex;
        align-items: center;
        gap: 12px;
        padding: 16px;
        margin-bottom: 12px;
      }
      .new-card .grow {
        flex: 1;
      }
      .empty mat-icon {
        font-size: 32px;
        height: 32px;
        width: 32px;
      }
      .list .item {
        display: flex;
        align-items: center;
        gap: 12px;
        color: inherit;
        text-decoration: none;
      }
      .title {
        font-weight: 500;
      }
      .muted {
        color: rgba(0, 0, 0, 0.55);
        font-size: 0.85rem;
      }
    `,
  ],
})
export class SetlistListComponent {
  service = inject(SetlistService);
  private router = inject(Router);

  newTitle = signal<string | null>(null);

  promptCreate(): void {
    this.newTitle.set('');
  }

  confirmCreate(): void {
    const title = (this.newTitle() ?? '').trim();
    if (!title) return;
    const list = this.service.create(title);
    this.newTitle.set(null);
    this.router.navigate(['/setlist', list.id]);
  }

  promptRename(id: string, event: Event): void {
    event.stopPropagation();
    event.preventDefault();
    const current = this.service.byId(id)?.title ?? '';
    const next = window.prompt('Nuevo nombre:', current);
    if (next == null) return;
    this.service.rename(id, next);
  }

  confirmDelete(id: string, title: string, event: Event): void {
    event.stopPropagation();
    event.preventDefault();
    const ok = window.confirm(`¿Borrar el setlist "${title}"?`);
    if (!ok) return;
    this.service.remove(id);
  }
}
