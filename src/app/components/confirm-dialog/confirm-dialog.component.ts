import { Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import {
  MatDialogModule,
  MatDialogRef,
  MAT_DIALOG_DATA,
} from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';

export type ConfirmDialogData = {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
};

@Component({
  selector: 'app-confirm-dialog',
  imports: [MatButtonModule, MatDialogModule, MatIconModule],
  template: `
    <mat-dialog-content class="dialog-content">
      <div class="confirm">
        <mat-icon class="warn-icon" color="warn">warning</mat-icon>
        <div class="content">
          <h2 mat-dialog-title>{{ data.title }}</h2>
          <p>{{ data.message }}</p>
        </div>
      </div>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button (click)="cancel()">{{ data.cancelLabel || 'Cancel' }}</button>
      <button mat-flat-button color="warn" (click)="confirm()">
        {{ data.confirmLabel || 'Delete' }}
      </button>
    </mat-dialog-actions>
  `,
  styles: [
    `
      .dialog-content {
        padding: 0;
      }
      .confirm {
        display: flex;
        gap: 16px;
        align-items: center;
        padding: 8px 24px;
        margin: 0;
      }
      .warn-icon {
        font-size: 32px;
        height: 32px;
        width: 32px;
        flex-shrink: 0;
        line-height: 32px;
        margin: 0;
      }
      .content {
        flex: 1;
        display: flex;
        flex-direction: column;
        justify-content: center;
        padding: 0;
      }
      h2 {
        margin: 0 0 8px;
        line-height: 1.3;
        padding: 0;
      }
      p {
        margin: 0;
        padding: 0;
      }
    `,
  ],
})
export class ConfirmDialogComponent {
  data = inject<ConfirmDialogData>(MAT_DIALOG_DATA);
  private ref = inject<MatDialogRef<ConfirmDialogComponent, boolean>>(MatDialogRef);

  confirm(): void {
    this.ref.close(true);
  }

  cancel(): void {
    this.ref.close(false);
  }
}