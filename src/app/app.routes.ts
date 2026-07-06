import { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./pages/setlist-list/setlist-list.component').then((m) => m.SetlistListComponent),
  },
  {
    path: 'setlist/:id',
    loadComponent: () =>
      import('./pages/setlist-editor/setlist-editor.component').then(
        (m) => m.SetlistEditorComponent,
      ),
  },
  {
    path: 'share',
    loadComponent: () =>
      import('./pages/share-receiver/share-receiver.component').then(
        (m) => m.ShareReceiverComponent,
      ),
  },
  {
    path: '**',
    redirectTo: '',
  },
];
