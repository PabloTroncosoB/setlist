import { CdkDrag, CdkDragDrop, CdkDragHandle, CdkDropList } from '@angular/cdk/drag-drop';
import { CommonModule } from '@angular/common';
import { Component, computed, effect, inject, OnInit, signal } from '@angular/core';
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
import { ConfirmDialogComponent } from '../../components/confirm-dialog/confirm-dialog.component';
import {
  TimePickerDialogComponent,
  TimePickerResult,
} from '../../components/time-picker-dialog/time-picker-dialog.component';
import { formatDuration, formatEstimated, formatTotal, parseManualDuration } from '../../utils/duration';
import { encodeSharePayload } from '../../utils/share';

@Component({
  selector: 'app-setlist-editor',
  imports: [
    CommonModule,
    FormsModule,
    RouterLink,
    CdkDropList,
    CdkDrag,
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
        <a mat-icon-button routerLink="/" aria-label="Back">
          <mat-icon>arrow_back</mat-icon>
        </a>
        <button
          mat-icon-button
          (click)="toggleDragMode()"
          [class.active]="dragEnabled()"
          [matTooltip]="dragEnabled() ? 'Drag & drop is on — click to lock' : 'Drag & drop is locked — click to unlock'"
          [attr.aria-label]="dragEnabled() ? 'Disable drag and drop' : 'Enable drag and drop'"
          [attr.aria-pressed]="dragEnabled()"
        >
          <mat-icon>{{ dragEnabled() ? 'lock_open' : 'lock' }}</mat-icon>
        </button>
        @if (!dragEnabled()) {
          <span class="title-static">{{ list.title }}</span>
        } @else if (editingTitle()) {
          <input
            #titleInput
            class="title-edit"
            [value]="list.title"
            (keydown.enter)="commitTitle(list, titleInput.value); stopEditTitle()"
            (keydown.escape)="stopEditTitle()"
            (blur)="commitTitle(list, titleInput.value); stopEditTitle()"
          />
        } @else {
          <button
            type="button"
            class="title-display"
            (click)="startEditTitle()"
            matTooltip="Click to rename"
            aria-label="Rename setlist"
          >
            {{ list.title }}
            <mat-icon class="edit-icon">edit</mat-icon>
          </button>
        }
        <button
          mat-stroked-button
          (click)="copyPlainText(list)"
          matTooltip="Copy song names as plain text"
        >
          <mat-icon>content_copy</mat-icon> Copy
        </button>
        <button mat-stroked-button (click)="share(list)" matTooltip="Copy share link">
          <mat-icon>share</mat-icon> Share
        </button>
        <button mat-flat-button color="primary" (click)="print(list)">
          <mat-icon>print</mat-icon> Print
        </button>
      </div>

      <div
        cdkDropList
        [cdkDropListDisabled]="!dragEnabled()"
        class="items"
        (cdkDropListDropped)="onDrop($event, list)"
      >
        @for (item of list.items; track item.id; let i = $index) {
          <div class="row" [class.pause]="item.type === 'pause'" [class.editing]="editingItemId() === item.id" [class.drag-disabled]="!dragEnabled()" cdkDrag>
            @if (dragEnabled()) {
              <button
                cdkDragHandle
                type="button"
                class="handle"
                matTooltip="Drag to reorder"
                aria-label="Move"
              >
                <mat-icon>drag_indicator</mat-icon>
              </button>
            }

            <div class="row-main">
              @if (editingItemId() === item.id) {
                <div class="edit-body">
                  <mat-form-field appearance="outline" class="title-input edit-input">
                    <input
                      #editInput
                      matInput
                      [ngModel]="item.title"
                      (ngModelChange)="onUpdateTitle(list, item, $event)"
                      (keydown.enter)="finishEdit()"
                      (keydown.escape)="cancelEdit()"
                      placeholder="Song title"
                    />
                  </mat-form-field>

                  <div class="edit-actions">
                    @if (item.type === 'song') {
                      <div class="time-slot">
                        @if (item.durationMs != null) {
                          <span class="time">{{ format(item.durationMs) }}</span>
                        }
                        <button
                          mat-stroked-button
                          class="time-btn"
                          (click)="pickTime(list, item); finishEdit()"
                          matTooltip="Search iTunes"
                        >
                          <mat-icon>schedule</mat-icon>
                          <span class="time-btn-label">Time</span>
                        </button>
                      </div>
                    } @else {
                      <div class="time-slot">
                        @if (item.durationMs != null) {
                          <span class="time">~{{ format(item.durationMs) }}</span>
                        }
                        <input
                          matInput
                          class="pause-time-input"
                          placeholder="M:SS"
                          [ngModel]="pauseTimeDraft(item)"
                          (ngModelChange)="onPauseTimeChange(list, item, $event)"
                          (keydown.enter)="finishEdit()"
                          aria-label="Estimated pause time"
                          matTooltip="Estimated time (e.g. 2:30 or 1m)"
                        />
                      </div>
                    }

                    <button
                      mat-icon-button
                      color="warn"
                      class="action-btn"
                      (click)="remove(list, item); cancelEdit()"
                      aria-label="Delete"
                      matTooltip="Delete"
                    >
                      <mat-icon>delete</mat-icon>
                    </button>

                    <button
                      mat-flat-button
                      color="primary"
                      class="done-btn"
                      (click)="finishEdit()"
                      aria-label="Done editing"
                    >
                      <mat-icon>check</mat-icon>
                      Done
                    </button>
                  </div>
                </div>
              } @else {
                <div class="content">
                  <div class="title-text">{{ item.title || 'Untitled' }}</div>
                  @if (item.type === 'song' && (item.artist || item.durationMs != null)) {
                    <div class="meta-row">
                      <div class="meta-left">
                        @if (item.artist) {
                          <span class="artist">{{ item.artist }}</span>
                        }
                      </div>
                      @if (item.durationMs != null) {
                        <span class="time">{{ format(item.durationMs) }}</span>
                      }
                    </div>
                  }
                  @if (item.type === 'pause' && item.durationMs != null) {
                    <div class="meta-row">
                      <span class="muted small">Interlude</span>
                      <span class="time">~{{ format(item.durationMs) }}</span>
                    </div>
                  }
                </div>

                @if (dragEnabled()) {
                  <button
                    mat-icon-button
                    class="edit-btn"
                    (click)="startEdit(item)"
                    aria-label="Edit"
                    matTooltip="Edit"
                  >
                    <mat-icon>edit</mat-icon>
                  </button>
                }
              }
            </div>
          </div>
        }

        @if (list.items.length === 0) {
          <div class="empty-list">
            <p>Empty list. Add a song or a pause to start.</p>
          </div>
        }
      </div>

      <div class="list-footer">
        <button
          mat-icon-button
          class="lock-toggle"
          (click)="toggleDragMode()"
          [matTooltip]="dragEnabled() ? 'Drag & drop is on — click to lock' : 'Drag & drop is locked — click to unlock'"
          [attr.aria-label]="dragEnabled() ? 'Disable drag and drop' : 'Enable drag and drop'"
          [attr.aria-pressed]="dragEnabled()"
        >
          <mat-icon>{{ dragEnabled() ? 'lock_open' : 'lock' }}</mat-icon>
        </button>
        <button
          mat-stroked-button
          (click)="addSong(list)"
          [disabled]="!dragEnabled()"
          matTooltip="Add song"
        >
          <mat-icon>add</mat-icon> Song
        </button>
        <button
          mat-stroked-button
          (click)="addPause(list)"
          [disabled]="!dragEnabled()"
          matTooltip="Add pause"
        >
          <mat-icon>add</mat-icon> Pause
        </button>
      </div>

      <div class="footer">
        <div class="footer-times">
          <div class="footer-row">
            <span class="muted">Playing time:</span>
            <span>{{ totalMs(list) > 0 ? formatTotal(totalMs(list)) : '—' }}</span>
          </div>
          <div class="footer-row">
            <span class="muted">Interludes (~):</span>
            <span>{{ pauseMs(list) > 0 ? '~' + formatTotal(pauseMs(list)) : '—' }}</span>
          </div>
          <div class="footer-row total">
            <span>Total time:</span>
            <strong>{{ formatTotal(totalMs(list) + pauseMs(list)) }}</strong>
          </div>
        </div>
        @if (auth.user()) {
          <span class="muted small">Synced with Google Drive</span>
        } @else {
          <span class="muted small">Local mode — sign in to save to Drive</span>
        }
      </div>
    } @else {
      <p class="muted">Setlist not found.</p>
      <a mat-flat-button color="primary" routerLink="/">Back to start</a>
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
      .title-display,
      .title-edit,
      .title-static {
        flex: 1;
        min-width: 200px;
        box-sizing: border-box;
        height: 40px;
        padding: 0 12px;
        margin: 0;
        background: transparent;
        border: 1px solid transparent;
        border-radius: 4px;
        color: rgba(0, 0, 0, 0.87);
        font-family: Roboto, "Helvetica Neue", Arial, sans-serif;
        font-size: 1.1rem;
        font-weight: 500;
        line-height: 1;
        text-align: left;
        display: inline-flex;
        align-items: center;
        gap: 8px;
        cursor: text;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        transition: background-color 120ms ease, border-color 120ms ease;
      }
      .title-static {
        cursor: default;
        opacity: 0.95;
      }
      .title-display:hover {
        background: rgba(0, 0, 0, 0.04);
        border-color: rgba(0, 0, 0, 0.12);
      }
      .title-display:focus-visible {
        outline: 2px solid #1976d2;
        outline-offset: 2px;
      }
      .title-display .edit-icon {
        font-size: 18px;
        height: 18px;
        width: 18px;
        opacity: 0.4;
        flex-shrink: 0;
      }
      .title-edit {
        cursor: text;
        outline: none;
        border-color: rgba(0, 0, 0, 0.32);
        background: #fff;
      }
      .title-edit:focus {
        border-color: #1976d2;
      }
      .items {
        display: flex;
        flex-direction: column;
        gap: 8px;
      }
      .row {
        display: flex;
        align-items: stretch;
        gap: 4px;
        background: #fff;
        border-radius: 8px;
        box-shadow: 0 1px 3px rgba(0, 0, 0, 0.08);
        padding: 8px;
        user-select: none;
        transition: box-shadow 120ms ease, transform 120ms ease;
      }
      .row:hover {
        box-shadow: 0 2px 6px rgba(0, 0, 0, 0.12);
      }
      .row.pause {
        background: #fafafa;
      }
      .row-main {
        display: flex;
        align-items: center;
        gap: 8px;
        min-height: 56px;
        flex: 1;
        min-width: 0;
      }
      .handle {
        flex-shrink: 0;
        align-self: stretch;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 32px;
        min-height: 56px;
        padding: 0;
        margin: 0;
        background: transparent;
        border: none;
        cursor: grab;
        touch-action: none;
        color: rgba(0, 0, 0, 0.45);
        border-radius: 4px;
      }
      .handle:active {
        cursor: grabbing;
      }
      .handle .mat-icon {
        font-size: 20px;
        height: 20px;
        width: 20px;
      }
      .row.drag-disabled {
        cursor: default;
      }
      .toolbar button.active {
        background: rgba(25, 118, 210, 0.12);
        color: #1976d2;
      }
      .content {
        flex: 1;
        min-width: 0;
        display: flex;
        flex-direction: column;
        justify-content: center;
        align-self: stretch;
        padding: 8px 12px;
        border-radius: 4px;
        overflow: hidden;
      }
      .content:hover {
        background: rgba(0, 0, 0, 0.02);
      }
      .title-text {
        font-size: 1rem;
        font-weight: 500;
        line-height: 1.4;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        min-width: 0;
      }
      .meta-row {
        display: flex;
        align-items: center;
        gap: 8px;
        font-size: 0.8rem;
        color: rgba(0, 0, 0, 0.55);
        line-height: 1.3;
        margin-top: 2px;
        min-width: 0;
      }
      .meta-row .meta-left {
        flex: 1 1 auto;
        min-width: 0;
        display: flex;
        align-items: center;
        gap: 6px;
      }
      .meta-row .artist {
        font-style: italic;
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .meta-row .time {
        font-variant-numeric: tabular-nums;
        font-weight: 500;
        flex-shrink: 0;
        margin-left: auto;
      }
      .edit-btn {
        flex-shrink: 0;
        color: rgba(0, 0, 0, 0.55);
      }
      .edit-input {
        width: 100%;
      }
      .edit-body {
        flex: 1;
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: 12px;
        padding: 4px 0;
      }
      .edit-actions {
        display: flex;
        align-items: center;
        gap: 8px;
        flex-wrap: wrap;
      }
      .edit-actions .time-slot {
        flex: 1;
        min-width: 0;
      }
      .edit-actions .time-btn {
        flex-shrink: 0;
      }
      .edit-actions .action-btn {
        flex-shrink: 0;
      }
      .edit-actions .done-btn {
        flex-shrink: 0;
        margin-left: auto;
      }
      .edit-actions .done-btn .mat-icon {
        margin-right: 4px;
        font-size: 18px;
        height: 18px;
        width: 18px;
        vertical-align: middle;
      }
      .row.editing {
        padding: 16px;
        background: #f5f5f5;
        align-items: flex-start;
      }
      .row.editing .handle {
        align-self: flex-start;
        min-height: 40px;
        height: auto;
      }
      .title-input {
        width: 100%;
      }
      .title-input ::ng-deep .mat-mdc-form-field-subscript-wrapper {
        display: none;
      }
      .title-input ::ng-deep .mat-mdc-text-field-wrapper {
        padding: 0 12px;
      }
      .muted {
        color: rgba(0, 0, 0, 0.55);
        font-size: 0.85rem;
      }
      .time-slot {
        display: flex;
        align-items: center;
        gap: 8px;
        flex-shrink: 0;
      }
      .time {
        font-variant-numeric: tabular-nums;
        font-weight: 500;
      }
      .time-btn {
        flex-shrink: 0;
      }
      .time-btn .mat-icon {
        margin-right: 4px;
        font-size: 18px;
        height: 18px;
        width: 18px;
        vertical-align: middle;
      }
      .time-btn-label {
        vertical-align: middle;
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
      @media (max-width: 600px) {
        .row {
          flex-wrap: wrap;
        }
        .handle {
          width: 40px;
          min-height: 40px;
        }
        .row-main {
          flex: 1 1 calc(100% - 44px);
          min-width: 0;
        }
        .time-btn-label {
          display: none;
        }
        .time-btn .mat-icon {
          margin-right: 0;
        }
      }
      .empty-list {
        text-align: center;
        padding: 32px;
        color: rgba(0, 0, 0, 0.55);
      }
      .list-footer {
        display: flex;
        gap: 8px;
        justify-content: center;
        align-items: center;
        margin-top: 16px;
        padding: 12px;
        background: #fff;
        border-radius: 8px;
        box-shadow: 0 1px 3px rgba(0, 0, 0, 0.08);
        position: sticky;
        bottom: 12px;
        z-index: 5;
      }
      .footer {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 16px;
        margin-top: 24px;
        padding: 12px 16px;
        background: #fff;
        border-radius: 8px;
        box-shadow: 0 1px 3px rgba(0, 0, 0, 0.08);
        flex-wrap: wrap;
      }
      .footer-times {
        display: flex;
        flex-direction: column;
        gap: 2px;
      }
      .footer-row {
        display: flex;
        justify-content: flex-end;
        gap: 12px;
        font-size: 0.9rem;
      }
      .footer-row.total {
        margin-top: 4px;
        padding-top: 4px;
        border-top: 1px solid rgba(0, 0, 0, 0.08);
        font-size: 1rem;
      }
      .footer-row.total strong {
        font-size: 1.15rem;
      }
      .small {
        font-size: 0.8rem;
      }
      .pause-time-input {
        width: 72px;
        padding: 4px 8px;
        border: 1px solid rgba(0, 0, 0, 0.23);
        border-radius: 4px;
        font: inherit;
        font-variant-numeric: tabular-nums;
      }
      .pause-time-input:focus {
        outline: none;
        border-color: #1976d2;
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

  editingTitle = signal(false);
  dragEnabled = signal(false);
  private dragInitializedFor: string | null = null;

  constructor() {
    effect(() => {
      const list = this.setlist();
      if (!list || list.id === this.dragInitializedFor) return;
      this.dragInitializedFor = list.id;
      this.dragEnabled.set(list.items.length > 0 && list.items.length <= 3);
    });
  }

  toggleDragMode(): void {
    this.dragEnabled.update((v) => !v);
    if (!this.dragEnabled()) {
      this.editingItemId.set(null);
    }
  }
  editingItemId = signal<string | null>(null);

  startEditTitle(): void {
    this.editingTitle.set(true);
    queueMicrotask(() => {
      const el = document.querySelector<HTMLInputElement>('.title-edit');
      if (el) {
        el.focus();
        el.select();
      }
    });
  }

  startEdit(item: SetlistItem): void {
    this.editingItemId.set(item.id);
    queueMicrotask(() => {
      const el = document.querySelector<HTMLInputElement>('.edit-input input');
      if (el) {
        el.focus();
        const v = el.value;
        el.setSelectionRange(v.length, v.length);
      }
    });
  }

  finishEdit(): void {
    this.editingItemId.set(null);
  }

  cancelEdit(): void {
    this.editingItemId.set(null);
  }

  stopEditTitle(): void {
    this.editingTitle.set(false);
  }

  commitTitle(list: Setlist, value: string): void {
    const next = (value ?? '').trim();
    if (next && next !== list.title) {
      this.setlists.rename(list.id, next);
    }
  }

  ngOnInit(): void {
    this.route.paramMap.subscribe((params) => {
      const id = params.get('id');
      this.setlistId.set(id);
    });
  }

  addSong(list: Setlist): void {
    this.setlists.addSong(list);
    this.dragEnabled.set(true);
  }

  addPause(list: Setlist): void {
    this.setlists.addPause(list);
    this.dragEnabled.set(true);
  }

  async remove(list: Setlist, item: SetlistItem): Promise<void> {
    const isPause = item.type === 'pause';
    const title = (item as { title?: string }).title?.trim() || (isPause ? 'esta pausa' : 'esta canción');
    const ref = this.dialog.open<ConfirmDialogComponent, any, boolean>(ConfirmDialogComponent, {
      data: {
        title: isPause ? 'Delete pause' : 'Delete song',
        message: `Delete "${title}" from the setlist?`,
        confirmLabel: 'Delete',
        cancelLabel: 'Cancel',
      },
      width: '420px',
    });
    const ok = await ref.afterClosed().toPromise();
    if (!ok) return;
    this.setlists.removeItem(list, item.id);
    this.snack.open(isPause ? 'Pause deleted' : 'Song deleted', 'OK', { duration: 1500 });
  }

  onUpdateTitle(list: Setlist, item: SetlistItem, title: string): void {
    if (item.type === 'song') {
      this.setlists.updateSong(list, item.id, { title });
    } else if (item.type === 'pause') {
      this.setlists.updatePauseTitle(list, item.id, title);
    }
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
        result.title,
      );
      this.snack.open(`Time set: ${formatDuration(result.durationMs)}`, 'OK', {
        duration: 1800,
      });
    } else if (result.kind === 'manual') {
      this.setlists.setSongDuration(list, item.id, result.durationMs);
      this.snack.open(`Manual time: ${formatDuration(result.durationMs)}`, 'OK', {
        duration: 1800,
      });
    }
  }

  print(list: Setlist): void {
    const html = this.buildPrintHtml(list);
    const win = window.open('', '_blank', 'width=720,height=900');
    if (!win) {
      this.snack.open('Allow pop-ups to print', 'OK', { duration: 2500 });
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

  async copyPlainText(list: Setlist): Promise<void> {
    const lines = list.items
      .filter((it) => it.type === 'song')
      .map((it) => it.title.trim())
      .filter(Boolean);
    if (lines.length === 0) {
      this.snack.open('Add at least one song to copy.', 'OK', { duration: 2200 });
      return;
    }
    const text = lines.join('\n');
    try {
      await navigator.clipboard.writeText(text);
      this.snack.open('Song list copied to clipboard', 'OK', { duration: 1800 });
    } catch {
      window.prompt('Copy song list:', text);
    }
  }

  async share(list: Setlist): Promise<void> {
    if (list.items.length === 0) {
      this.snack.open('Add at least one song or pause to share.', 'OK', { duration: 2200 });
      return;
    }
    const encoded = encodeSharePayload(list);
    const url = `${window.location.origin}/share?d=${encoded}`;
    try {
      await navigator.clipboard.writeText(url);
      this.snack.open('Link copied to clipboard', 'OK', { duration: 1800 });
    } catch {
      window.prompt('Copy this link to share:', url);
    }
  }

  format = formatDuration;
  formatEstimated = formatEstimated;
  formatTotal = formatTotal;
  totalMs(list: Setlist): number {
    return list.items.reduce((acc, it) => {
      if (it.type === 'song' && it.durationMs) return acc + it.durationMs;
      return acc;
    }, 0);
  }
  pauseMs(list: Setlist): number {
    return list.items.reduce((acc, it) => {
      if (it.type === 'pause' && it.durationMs) return acc + it.durationMs;
      return acc;
    }, 0);
  }
  pauseTimeDraft(item: SetlistItem): string {
    if (item.type !== 'pause' || item.durationMs == null) return '';
    return formatDuration(item.durationMs);
  }
  onPauseTimeChange(list: Setlist, item: SetlistItem, value: string): void {
    if (item.type !== 'pause') return;
    const trimmed = value.trim();
    if (!trimmed) {
      this.setlists.setPauseDuration(list, item.id, null);
      return;
    }
    const ms = parseManualDuration(trimmed);
    if (ms != null) this.setlists.setPauseDuration(list, item.id, ms);
  }

  private buildPrintHtml(list: Setlist): string {
    const rows = list.items
      .map((it) => {
        if (it.type === 'pause') {
          const time =
            it.durationMs != null
              ? `<span class="time">~${formatDuration(it.durationMs)}</span>`
              : '';
          return `<li class="pause-li"><span>${escape(it.title || 'Interlude')}</span>${time}</li>`;
        }
        const time =
          it.durationMs != null
            ? `<span class="time">${formatDuration(it.durationMs)}</span>`
            : '';
        const artist = it.artist ? ` <span class="artist">— ${escape(it.artist)}</span>` : '';
        return `<li><span class="title">${escape(it.title)}${artist}</span>${time}</li>`;
      })
      .join('');
    const playing = formatTotal(this.totalMs(list));
    const interludes = this.pauseMs(list);
    const total = formatTotal(this.totalMs(list) + interludes);
    return `<!doctype html><html><head><meta charset="utf-8">
<title>${escape(list.title)}</title>
<style>
  @page { margin: 1.5cm; }
  body { font-family: 'Helvetica Neue', Arial, sans-serif; color: #111; margin: 0; font-size: 20px; }
  h1 { font-size: 2.2rem; margin: 0 0 12px; text-align: center; }
  hr { border: 0; border-top: 1px solid #888; margin: 12px auto; width: 60%; }
  ol.setlist { list-style: none; padding: 0; margin: 20px 0; }
  ol.setlist li {
    display: flex; justify-content: space-between; align-items: baseline;
    padding: 10px 6px; border-bottom: 1px dotted #ccc;
    font-size: 1.6rem;
  }
  ol.setlist .pause-li {
    color: #555;
    border-bottom: 1px dashed #bbb;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    font-size: 1.3rem;
  }
  .title { flex: 1; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .artist { color: #666; font-size: 1.1rem; font-style: italic; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .time { font-variant-numeric: tabular-nums; font-weight: 600; white-space: nowrap; }
  .totals { margin-top: 28px; font-size: 1.3rem; }
  .totals .row { display: flex; justify-content: flex-end; gap: 14px; padding: 6px 0; }
  .totals .row strong { font-size: 1.6rem; }
</style></head>
<body>
  <h1>${escape(list.title)}</h1>
  <hr/>
  <ol class="setlist">${rows}</ol>
  <div class="totals">
    <div class="row"><span>Playing time:</span><strong>${escape(playing)}</strong></div>
    <div class="row"><span>Interludes (~):</span><strong>${interludes > 0 ? '~' + escape(formatTotal(interludes)) : '—'}</strong></div>
    <div class="row"><span>Total time:</span><strong>${escape(total)}</strong></div>
  </div>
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
