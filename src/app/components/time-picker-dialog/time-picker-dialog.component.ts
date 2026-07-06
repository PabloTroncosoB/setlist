import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatDialogModule, MatDialogRef, MAT_DIALOG_DATA } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatListModule } from '@angular/material/list';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatDividerModule } from '@angular/material/divider';
import { ITunesService } from '../../services/itunes.service';
import { formatDuration, parseManualDuration } from '../../utils/duration';

export type TimePickerData = { initialQuery?: string };
export type TimePickerResult =
  | { kind: 'recording'; id: string; title: string; artist?: string; durationMs: number }
  | { kind: 'manual'; durationMs: number }
  | undefined;

type ResultRow = {
  id: string;
  title: string;
  artistName?: string;
  albumTitle?: string;
  releaseYear?: number;
  durationMs: number;
};

@Component({
  selector: 'app-time-picker-dialog',
  imports: [
    FormsModule,
    MatButtonModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    MatListModule,
    MatIconModule,
    MatProgressSpinnerModule,
    MatDividerModule,
  ],
  template: `
    <h2 mat-dialog-title>Set time</h2>
    <mat-dialog-content class="dialog-content">
      <div class="search-row">
        <mat-form-field appearance="outline" class="grow">
          <mat-label>Song title</mat-label>
          <input
            matInput
            [(ngModel)]="query"
            (keyup.enter)="search()"
            placeholder="Bark at the Moon"
          />
        </mat-form-field>
        <button mat-flat-button color="primary" (click)="search()" [disabled]="loading() || !query.trim()">
          Search
        </button>
      </div>

      @if (loading()) {
        <div class="loading">
          <mat-spinner diameter="24"></mat-spinner>
          <span>Searching iTunes…</span>
        </div>
      }

      @if (errorMessage()) {
        <p class="error">{{ errorMessage() }}</p>
      }

      @if (results().length > 0) {
        <mat-divider></mat-divider>
        <p class="hint">Pick a version ({{ results().length }} {{ results().length === 1 ? 'result' : 'results' }}):</p>
        <mat-action-list class="results-list">
          @for (r of results(); track r.id) {
            <button mat-list-item (click)="pickRecording(r)">
              <span matListItemTitle>{{ r.title }} <span class="muted">— {{ albumOf(r) }}</span></span>
              <span matListItemLine>{{ artistOf(r) }} · {{ format(r.durationMs) }}{{ r.releaseYear ? ' · ' + r.releaseYear : '' }}</span>
            </button>
          }
        </mat-action-list>
      }

      <mat-divider></mat-divider>

      <p class="hint">Or enter the time manually (mm:ss or h:mm:ss):</p>
      <div class="manual-row">
        <mat-form-field appearance="outline" class="grow">
          <mat-label>Manual time</mat-label>
          <input matInput [(ngModel)]="manual" placeholder="3:45" />
        </mat-form-field>
        <button mat-stroked-button (click)="pickManual()" [disabled]="!manual.trim()">
          Use
        </button>
      </div>
    </mat-dialog-content>

    <mat-dialog-actions align="end">
      <button mat-button (click)="cancel()">Cancel</button>
    </mat-dialog-actions>
  `,
  styles: [
    `
      .dialog-content {
        min-width: 360px;
      }
      .results-list {
        max-height: 50vh;
        overflow-y: auto;
      }
      .muted {
        color: rgba(0, 0, 0, 0.55);
        font-weight: 400;
      }
      .search-row,
      .manual-row {
        display: flex;
        gap: 8px;
        align-items: center;
        margin-bottom: 8px;
      }
      .grow {
        flex: 1;
      }
      .loading {
        display: flex;
        align-items: center;
        gap: 8px;
        margin: 12px 0;
        color: rgba(0, 0, 0, 0.6);
      }
      .hint {
        font-size: 0.85rem;
        color: rgba(0, 0, 0, 0.6);
        margin: 12px 0 4px;
      }
      .error {
        color: #b00020;
        font-size: 0.9rem;
        margin: 8px 0;
      }
      mat-divider {
        margin: 12px 0;
      }
    `,
  ],
})
export class TimePickerDialogComponent {
  data = inject<TimePickerData>(MAT_DIALOG_DATA);
  private ref = inject<MatDialogRef<TimePickerDialogComponent, TimePickerResult>>(MatDialogRef);
  private it = inject(ITunesService);

  query = this.data?.initialQuery ?? '';
  manual = '';

  loading = signal(false);
  errorMessage = signal<string | null>(null);
  results = signal<ResultRow[]>([]);

  async search(): Promise<void> {
    const q = this.query.trim();
    if (!q) return;
    this.loading.set(true);
    this.errorMessage.set(null);
    this.results.set([]);
    try {
      const items = await this.it.search(q, 30);
      this.results.set(items);
      if (items.length === 0) {
        this.errorMessage.set('No results. Try another title or enter the time manually.');
      }
    } catch (err: any) {
      this.errorMessage.set(err?.message ?? 'Error querying iTunes');
      this.results.set([]);
    } finally {
      this.loading.set(false);
    }
  }

  pickRecording(r: ResultRow): void {
    if (!r.durationMs) return;
    this.ref.close({
      kind: 'recording',
      id: r.id,
      title: r.title,
      artist: r.artistName,
      durationMs: r.durationMs,
    });
  }

  pickManual(): void {
    const ms = parseManualDuration(this.manual);
    if (ms == null) {
      this.errorMessage.set('Invalid format. Use mm:ss or h:mm:ss.');
      return;
    }
    this.ref.close({ kind: 'manual', durationMs: ms });
  }

  cancel(): void {
    this.ref.close(undefined);
  }

  format = formatDuration;
  artistOf = (r: ResultRow) => r.artistName ?? '—';
  albumOf = (r: ResultRow) => r.albumTitle ?? '—';
}