declare const google: any;

type GapiOnload = () => void;
type GsiOnload = () => void;

let gapiLoaded = false;
let gisLoaded = false;

export function loadGapi(): Promise<void> {
  if (gapiLoaded) return Promise.resolve();
  return new Promise<void>((resolve, reject) => {
    const w = window as any;
    const prev: GapiOnload | undefined = w.onGapiLoaded;
    w.onGapiLoaded = () => {
      gapiLoaded = true;
      if (prev) prev();
      resolve();
    };
    const existing = document.querySelector<HTMLScriptElement>('script[data-gapi-loader]');
    if (existing) {
      const tick = () => {
        if (w.gapi?.load) {
          gapiLoaded = true;
          resolve();
        } else {
          setTimeout(tick, 50);
        }
      };
      tick();
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://apis.google.com/js/api.js';
    script.async = true;
    script.defer = true;
    script.dataset['gapiLoader'] = 'true';
    script.onerror = () => reject(new Error('Failed to load gapi'));
    script.onload = () => {
      const tick = () => {
        if (w.gapi?.load) {
          gapiLoaded = true;
          resolve();
        } else {
          setTimeout(tick, 50);
        }
      };
      tick();
    };
    document.head.appendChild(script);
  });
}

export function loadGis(): Promise<void> {
  if (gisLoaded) return Promise.resolve();
  return new Promise<void>((resolve, reject) => {
    const w = window as any;
    const prev: GsiOnload | undefined = w.onGisLoaded;
    w.onGisLoaded = () => {
      gisLoaded = true;
      if (prev) prev();
      resolve();
    };
    const existing = document.querySelector<HTMLScriptElement>('script[data-gis-loader]');
    if (existing) {
      const tick = () => {
        if (w.google?.accounts?.oauth2) {
          gisLoaded = true;
          resolve();
        } else {
          setTimeout(tick, 50);
        }
      };
      tick();
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.dataset['gisLoader'] = 'true';
    script.onerror = () => reject(new Error('Failed to load gsi'));
    script.onload = () => {
      const tick = () => {
        if (w.google?.accounts?.oauth2) {
          gisLoaded = true;
          resolve();
        } else {
          setTimeout(tick, 50);
        }
      };
      tick();
    };
    document.head.appendChild(script);
  });
}

export function gapi(): any {
  return (window as any).gapi;
}
export function googleNs(): any {
  return (window as any).google;
}
