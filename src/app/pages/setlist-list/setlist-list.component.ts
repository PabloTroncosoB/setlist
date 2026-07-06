import { Component, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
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
  ],
  template: `
    <div class="header">
      <h1>My setlists</h1>
      <button mat-flat-button color="primary" (click)="promptCreate()">
        <mat-icon>add</mat-icon>
        New setlist
      </button>
    </div>

    @if (newTitle() !== null) {
      <mat-card class="new-card">
        <mat-form-field appearance="outline" class="grow">
          <mat-label>Setlist name</mat-label>
          <input matInput [(ngModel)]="newTitle" (keyup.enter)="confirmCreate()" />
        </mat-form-field>
        <button mat-flat-button color="primary" (click)="confirmCreate()">Create</button>
        <button mat-button (click)="newTitle.set(null)">Cancel</button>
      </mat-card>
    }

    @if (service.setlists().length === 0) {
      <mat-card class="empty">
        <mat-icon>library_music</mat-icon>
        <p>No setlists yet. Create one to start.</p>
      </mat-card>
    } @else {
      <ul class="list">
        @for (s of service.setlists(); track s.id) {
          <li class="row">
            <a [routerLink]="['/setlist', s.id]" class="item">
              <span class="title">{{ s.title }}</span>
              <span class="muted">{{ s.items.length }} {{ s.items.length === 1 ? 'item' : 'items' }}</span>
            </a>
            <button mat-icon-button (click)="promptRename(s.id, $event)" aria-label="Rename">
              <mat-icon>edit</mat-icon>
            </button>
            <button mat-icon-button color="warn" (click)="confirmDelete(s.id, s.title, $event)" aria-label="Delete">
              <mat-icon>delete</mat-icon>
            </button>
          </li>
        }
      </ul>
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
      .list {
        list-style: none;
        padding: 0;
        margin: 0;
        background: #fff;
        border-radius: 8px;
        box-shadow: 0 1px 3px rgba(0, 0, 0, 0.08);
        overflow: hidden;
      }
      .row {
        display: flex;
        align-items: center;
        gap: 8px;
        min-height: 64px;
        padding: 8px 8px 8px 16px;
        border-bottom: 1px solid rgba(0, 0, 0, 0.06);
      }
      .row:last-child {
        border-bottom: none;
      }
      .row:hover {
        background: rgba(0, 0, 0, 0.02);
      }
      .row .item {
        flex: 1;
        display: flex;
        flex-direction: column;
        justify-content: center;
        gap: 2px;
        min-width: 0;
        color: inherit;
        text-decoration: none;
      }
      .title {
        font-weight: 500;
        font-size: 1rem;
        line-height: 1.4;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .muted {
        color: rgba(0, 0, 0, 0.55);
        font-size: 0.85rem;
        line-height: 1.3;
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
    const next = window.prompt('New name:', current);
    if (next == null) return;
    this.service.rename(id, next);
  }

  confirmDelete(id: string, title: string, event: Event): void {
    event.stopPropagation();
    event.preventDefault();
    const ok = window.confirm(`Delete the setlist "${title}"?`);
    if (!ok) return;
    this.service.remove(id);
  }
}
