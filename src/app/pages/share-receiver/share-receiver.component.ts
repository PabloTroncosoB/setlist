import { Component, inject, OnInit, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { SetlistService } from '../../services/setlist.service';
import { decodeSharePayload } from '../../utils/share';

type Status = 'pending' | 'ok' | 'error';

@Component({
  selector: 'app-share-receiver',
  imports: [MatButtonModule, MatIconModule],
  template: `
    <div class="container share">
      @if (status() === 'ok') {
        <mat-icon class="ok-icon" color="primary">check_circle</mat-icon>
        <h1>Setlist received</h1>
        <p>Importing "{{ importedTitle() }}"…</p>
      } @else if (status() === 'error') {
        <mat-icon class="err-icon" color="warn">error</mat-icon>
        <h1>Invalid link</h1>
        <p>The shared link doesn't contain valid data or is corrupted.</p>
        <button mat-flat-button color="primary" (click)="goHome()">Back to start</button>
      } @else {
        <mat-icon class="pending-icon">hourglass_empty</mat-icon>
        <h1>Receiving setlist…</h1>
      }
    </div>
  `,
  styles: [
    `
      .share {
        display: flex;
        flex-direction: column;
        align-items: center;
        text-align: center;
        padding: 64px 24px;
        gap: 12px;
      }
      .share h1 {
        margin: 8px 0 0;
      }
      .share p {
        color: rgba(0, 0, 0, 0.6);
        margin: 0 0 16px;
      }
      .ok-icon,
      .err-icon,
      .pending-icon {
        font-size: 64px;
        width: 64px;
        height: 64px;
      }
      .pending-icon {
        color: rgba(0, 0, 0, 0.4);
      }
    `,
  ],
})
export class ShareReceiverComponent implements OnInit {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private setlists = inject(SetlistService);

  status = signal<Status>('pending');
  importedTitle = signal<string>('');

  ngOnInit(): void {
    const d = this.route.snapshot.queryParamMap.get('d');
    if (!d) {
      this.status.set('error');
      return;
    }
    const payload = decodeSharePayload(d);
    if (!payload) {
      this.status.set('error');
      return;
    }
    try {
      const created = this.setlists.importFromShare(payload);
      this.importedTitle.set(created.title);
      this.status.set('ok');
      this.router.navigate(['/setlist', created.id]);
    } catch {
      this.status.set('error');
    }
  }

  goHome(): void {
    this.router.navigate(['/']);
  }
}