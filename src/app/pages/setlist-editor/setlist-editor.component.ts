import { CdkDragDrop, CdkDragHandle, CdkDropList } from '@angular/cdk/drag-drop';
import { CommonModule } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Setlist, SetlistItem } from '../../models/setlist.model';
import { GoogleAuthService } from '../../services/google-auth.service';
import { SetlistService } from '../../services/setlist.service';
import {
  TimePickerDialogComponent,
  TimePickerResult,
} from '../../components/time-picker-dialog/time-picker-dialog.component';
import { formatDuration, formatTotal } from '../../utils/duration';

@Component({
  selector: 'app-setlist-editor',
  imports: [
    CommonModule,
    FormsModule,
    RouterLink,
    CdkDropList,
    CdkDragHandle,
    MatButtonModule,
    MatDialogModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatSnackBarModule,
    MatTooltipModule,
  ],
  template: `
    @if (setlist(); as list) {
      <div class="toolbar">
        <a mat-icon-button routerLink="/" aria-label="Volver">
          <mat-icon>arrow_back</mat-icon>
        </a>
        <mat-form-field appearance="outline" class="title-field">
          <input matInput [ngModel]="list.title" (ngModelChange)="onRename(list, $event)" />
        </mat-form-field>
        <button mat-stroked-button (click)="addSong(list)">
          <mat-icon>add</mat-icon> Canción
        </button>
        <button mat-stroked-button (click)="addPause(list)">
          <mat-icon>pause</mat-icon> Pausa
        </button>
        <button mat-flat-button color="primary" (click)="print(list)">
          <mat-icon>print</mat-icon> Imprimir
        </button>
      </div>

      <div
        cdkDropList
        class="items"
        (cdkDropListDropped)="onDrop($event, list)"
      >
        @for (item of list.items; track item.id; let i = $index) {
          <div class="row" [class.pause]="item.type === 'pause'" cdkDrag cdkDragHandle>
            <div class="row-main">
              <button
                mat-icon-button
                class="handle"
                matTooltip="Arrastrar para reordenar"
                aria-label="Mover"
              >
                <mat-icon>drag_indicator</mat-icon>
              </button>

              @if (item.type === 'song') {
                <div class="content">
                  <mat-form-field appearance="outline" class="title-input">
                    <input
                      matInput
                      [ngModel]="item.title"
                      (ngModelChange)="onUpdateTitle(list, item, $event)"
                      placeholder="Título de la canción"
                    />
                  </mat-form-field>
                  @if (item.artist) {
                    <span class="muted">{{ item.artist }}</span>
                  }
                </div>
                <div class="time-slot">
                  @if (item.durationMs != null) {
                    <span class="time">{{ format(item.durationMs) }}</span>
                  }
                  <button
                    mat-stroked-button
                    (click)="pickTime(list, item)"
                    [matTooltip]="'Buscar en MusicBrainz'"
                  >
                    <mat-icon>schedule</mat-icon>
                    Tiempo
                  </button>
                </div>
              } @else {
                <div class="content">
                  <mat-form-field appearance="outline" class="title-input">
                    <input
                      matInput
                      [ngModel]="item.title"
                      (ngModelChange)="onUpdateTitle(list, item, $event)"
                      placeholder="Interludio"
                    />
                  </mat-form-field>
                </div>
                <span class="pause-badge">INTERLUDIO</span>
              }

              <button mat-icon-button color="warn" (click)="remove(list, item)" aria-label="Quitar">
                <mat-icon>close</mat-icon>
              </button>
            </div>
          </div>
        }

        @if (list.items.length === 0) {
          <div class="empty-list">
            <p>Lista vacía. Agrega una canción o una pausa para empezar.</p>
          </div>
        }
      </div>

      <div class="footer">
        @if (totalMs(list) > 0) {
          <span>Tiempo total: <strong>{{ formatTotal(totalMs(list)) }}</strong></span>
        } @else {
          <span class="muted">Total: — (sin tiempos asignados)</span>
        }
        @if (auth.user()) {
          <span class="muted small">Sincronizado con Google Drive</span>
        } @else {
          <span class="muted small">Modo local — conéctate para guardar en Drive</span>
        }
      </div>
    } @else {
      <p class="muted">Setlist no encontrado.</p>
      <a mat-flat-button color="primary" routerLink="/">Volver al inicio</a>
    }
  `,
  styles: [
    `
      .toolbar {
        display: flex;
        align-items: center;
        gap: 8px;
        margin-bottom: 16px;
        flex-wrap: wrap;
      }
      .title-field {
        flex: 1;
        min-width: 220px;
      }
      .items {
        display: flex;
        flex-direction: column;
        gap: 8px;
      }
      .row {
        background: #fff;
        border-radius: 8px;
        box-shadow: 0 1px 3px rgba(0, 0, 0, 0.08);
        padding: 8px 8px 8px 0;
        cursor: grab;
        touch-action: none;
        user-select: none;
        transition: box-shadow 120ms ease, transform 120ms ease;
      }
      .row:hover {
        box-shadow: 0 2px 6px rgba(0, 0, 0, 0.12);
      }
      .row.cdk-drag-dragging {
        cursor: grabbing;
      }
      .row.pause {
        background: #fafafa;
      }
      .row-main {
        display: flex;
        align-items: center;
        gap: 8px;
      }
      .handle {
        cursor: grab;
        touch-action: none;
      }
      .content {
        flex: 1;
        display: flex;
        flex-direction: column;
      }
      .title-input {
        width: 100%;
      }
      .muted {
        color: rgba(0, 0, 0, 0.55);
        font-size: 0.85rem;
      }
      .time-slot {
        display: flex;
        align-items: center;
        gap: 8px;
        margin-right: 8px;
      }
      .time {
        font-variant-numeric: tabular-nums;
        font-weight: 500;
      }
      .pause-badge {
        background: #eceff1;
        color: rgba(0, 0, 0, 0.65);
        font-size: 0.7rem;
        letter-spacing: 0.05em;
        padding: 4px 8px;
        border-radius: 4px;
        margin-right: 8px;
      }
      .empty-list {
        text-align: center;
        padding: 32px;
        color: rgba(0, 0, 0, 0.55);
      }
      .footer {
        display: flex;
        justify-content: space-between;
        align-items: center;
        margin-top: 24px;
        padding: 12px 16px;
        background: #fff;
        border-radius: 8px;
        box-shadow: 0 1px 3px rgba(0, 0, 0, 0.08);
      }
      .small {
        font-size: 0.8rem;
      }
    `,
  ],
})
export class SetlistEditorComponent implements OnInit {
  private route = inject(ActivatedRoute);
  private dialog = inject(MatDialog);
  private snack = inject(MatSnackBar);
  private setlists = inject(SetlistService);
  auth = inject(GoogleAuthService);

  setlistId = signal<string | null>(null);
  setlist = computed<Setlist | undefined>(() => {
    const id = this.setlistId();
    if (!id) return undefined;
    return this.setlists.setlists().find((s) => s.id === id);
  });

  ngOnInit(): void {
    this.route.paramMap.subscribe((params) => {
      const id = params.get('id');
      this.setlistId.set(id);
    });
  }

  addSong(list: Setlist): void {
    this.setlists.addSong(list);
  }

  addPause(list: Setlist): void {
    this.setlists.addPause(list);
  }

  remove(list: Setlist, item: SetlistItem): void {
    this.setlists.removeItem(list, item.id);
  }

  onRename(list: Setlist, title: string): void {
    this.setlists.rename(list.id, title);
  }

  onUpdateTitle(list: Setlist, item: SetlistItem, title: string): void {
    this.setlists.updateItem(list, item.id, { title } as any);
  }

  onDrop(event: CdkDragDrop<SetlistItem[]>, list: Setlist): void {
    this.setlists.reorder(list, event.previousIndex, event.currentIndex);
  }

  async pickTime(list: Setlist, item: SetlistItem): Promise<void> {
    if (item.type !== 'song') return;
    const ref = this.dialog.open<TimePickerDialogComponent, any, TimePickerResult>(
      TimePickerDialogComponent,
      { data: { initialQuery: item.title }, width: '500px' },
    );
    const result = await ref.afterClosed().toPromise();
    if (!result) return;
    if (result.kind === 'recording') {
      this.setlists.setSongDuration(
        list,
        item.id,
        result.durationMs,
        result.artist,
        result.id,
      );
      if (result.title) {
        this.setlists.updateItem(list, item.id, { title: result.title });
      }
      this.snack.open(`Tiempo asignado: ${formatDuration(result.durationMs)}`, 'OK', {
        duration: 1800,
      });
    } else if (result.kind === 'manual') {
      this.setlists.setSongDuration(list, item.id, result.durationMs);
      this.snack.open(`Tiempo manual: ${formatDuration(result.durationMs)}`, 'OK', {
        duration: 1800,
      });
    }
  }

  print(list: Setlist): void {
    const html = this.buildPrintHtml(list);
    const win = window.open('', '_blank', 'width=720,height=900');
    if (!win) {
      this.snack.open('Permite pop-ups para imprimir', 'OK', { duration: 2500 });
      return;
    }
    win.document.open();
    win.document.write(html);
    win.document.close();
    win.focus();
    setTimeout(() => {
      try {
        win.print();
      } catch {
      }
    }, 250);
  }

  format = formatDuration;
  formatTotal = formatTotal;
  totalMs(list: Setlist): number {
    return list.items.reduce((acc, it) => {
      if (it.type === 'song' && it.durationMs) return acc + it.durationMs;
      return acc;
    }, 0);
  }

  private buildPrintHtml(list: Setlist): string {
    const rows = list.items
      .map((it) => {
        if (it.type === 'pause') {
          return `<li class="pause-li"><span>${escape(it.title || 'Interludio')}</span></li>`;
        }
        const time =
          it.durationMs != null
            ? `<span class="time">${formatDuration(it.durationMs)}</span>`
            : '';
        const artist = it.artist ? ` <span class="artist">— ${escape(it.artist)}</span>` : '';
        return `<li><span class="title">${escape(it.title)}${artist}</span>${time}</li>`;
      })
      .join('');
    const total = formatTotal(this.totalMs(list));
    return `<!doctype html><html><head><meta charset="utf-8">
<title>${escape(list.title)}</title>
<style>
  @page { margin: 1.5cm; }
  body { font-family: 'Helvetica Neue', Arial, sans-serif; color: #111; margin: 0; }
  h1 { font-size: 1.6rem; margin: 0 0 8px; text-align: center; }
  hr { border: 0; border-top: 1px solid #888; margin: 8px auto; width: 60%; }
  ol.setlist { list-style: none; padding: 0; margin: 16px 0; }
  ol.setlist li {
    display: flex; justify-content: space-between; align-items: baseline;
    padding: 8px 4px; border-bottom: 1px dotted #ccc;
    font-size: 1.05rem;
  }
  ol.setlist .pause-li {
    justify-content: center;
    font-style: italic;
    color: #555;
    border-bottom: 1px dashed #bbb;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    font-size: 0.9rem;
  }
  .title { flex: 1; }
  .artist { color: #666; font-size: 0.9rem; font-style: italic; }
  .time { font-variant-numeric: tabular-nums; font-weight: 500; }
  .total { text-align: right; margin-top: 24px; font-size: 1rem; }
  .total strong { font-size: 1.2rem; }
</style></head>
<body>
  <h1>${escape(list.title)}</h1>
  <hr/>
  <ol class="setlist">${rows}</ol>
  <div class="total">Tiempo total: <strong>${escape(total)}</strong></div>
</body></html>`;
  }
}

function escape(s: string): string {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
