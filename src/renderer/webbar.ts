// Browser column: web links open here instead of the system browser (Settings → General → Links).
// The page runs in a <webview> the main process hardens (no Node, sandbox, own session).

let webView: Electron.WebviewTag | null = null;

function paintWebNav(): void {
  el<HTMLButtonElement>('#web-back').disabled = !webView?.canGoBack();
  el<HTMLButtonElement>('#web-fwd').disabled = !webView?.canGoForward();
  const url = webView?.getURL() ?? '';
  el('#web-url').textContent = url.replace(/^https?:\/\//, '');
  el('#web-title').textContent = webView?.getTitle() || url.replace(/^https?:\/\//, '').split('/')[0];
}

function openWeb(url: string): void {
  document.body.classList.add('web-on');
  if (!webView) {
    webView = document.createElement('webview');
    webView.setAttribute('partition', 'agenoras-web');
    webView.setAttribute('src', url);
    const loading = (on: boolean) => el('#webbar').classList.toggle('loading', on);
    webView.addEventListener('did-start-loading', () => loading(true));
    webView.addEventListener('did-stop-loading', () => {
      loading(false);
      paintWebNav();
    });
    for (const ev of ['did-navigate', 'did-navigate-in-page', 'page-title-updated']) webView.addEventListener(ev, paintWebNav);
    el('#web-host').appendChild(webView);
  } else void webView.loadURL(url).catch(() => {});
  el('#web-url').textContent = url.replace(/^https?:\/\//, '');
}

function closeWeb(): void {
  document.body.classList.remove('web-on');
  // gone completely: no page keeps running (sound, video) in the background
  webView?.remove();
  webView = null;
}

el('#web-back').addEventListener('click', () => webView?.goBack());
el('#web-fwd').addEventListener('click', () => webView?.goForward());
el('#web-reload').addEventListener('click', () => webView?.reload());
el('#web-ext').addEventListener('click', () => {
  const url = webView?.getURL();
  if (url) void window.api.web.external(url);
});
el('#web-close').addEventListener('click', closeWeb);
window.api.web.onOpen(openWeb);

// Downloads: progress under the address line (also while the column is closed, then a note in the status line)
const webDownloads = new Map<string, WebDownload>();
const DL_ICO = {
  pause: '<svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>',
  resume: '<svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 5v14l12-7Z"/></svg>',
  folder: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/></svg>',
};

function dlText(d: WebDownload): string {
  if (d.state === 'completed') return t('web.dlDone', { size: fmtSize(d.received) });
  if (d.state === 'cancelled') return t('web.dlCancelled');
  if (d.state === 'interrupted') return t('web.dlFailed');
  if (d.paused) return t('web.dlPaused', { got: fmtSize(d.received) });
  const pct = d.total ? Math.floor((d.received / d.total) * 100) : 0;
  const speed = d.speed ? ` · ${fmtSize(d.speed)}/s` : '';
  return d.total ? t('web.dlOf', { got: fmtSize(d.received), total: fmtSize(d.total), pct }) + speed : t('web.dlGot', { got: fmtSize(d.received) }) + speed;
}

function renderDownloads(): void {
  const box = el('#web-downloads');
  box.hidden = !webDownloads.size;
  box.innerHTML = [...webDownloads.values()]
    .reverse()
    .map((d) => {
      const running = d.state === 'progressing';
      const pct = d.total ? Math.min(100, (d.received / d.total) * 100) : 0;
      const btn = (act: string, label: string, ico: string) => `<button type="button" class="icon-btn sm" data-dl="${act}" data-id="${esc(d.id)}" title="${esc(label)}" aria-label="${esc(label)}">${ico}</button>`;
      return `<div class="dl-row ${d.state}${d.paused ? ' paused' : ''}">
        <div class="dl-main">
          <b title="${esc(d.name)}">${esc(d.name)}</b>
          <div class="dl-bar${running && !d.total ? ' busy' : ''}"><span style="width:${d.state === 'completed' ? 100 : pct}%"></span></div>
          <span class="dl-text">${esc(dlText(d))}</span>
        </div>
        ${running ? btn(d.paused ? 'resume' : 'pause', t(d.paused ? 'web.dlResume' : 'web.dlPause'), d.paused ? DL_ICO.resume : DL_ICO.pause) + btn('cancel', t('web.dlCancel'), '✕') : ''}
        ${d.state === 'completed' ? `<button type="button" class="btn ghost sm" data-dl="open" data-id="${esc(d.id)}">${esc(t('web.dlOpen'))}</button>` + btn('show', t('web.dlShow'), DL_ICO.folder) : ''}
        ${running ? '' : btn('forget', t('web.dlForget'), '×')}
      </div>`;
    })
    .join('');
}

window.api.web.onDownload((d) => {
  const before = webDownloads.get(d.id);
  webDownloads.set(d.id, d);
  renderDownloads();
  // finished while the column is closed: a note in the status line
  if (before?.state === 'progressing' && d.state !== 'progressing' && !document.body.classList.contains('web-on')) {
    setStatus(d.state === 'completed' ? t('web.dlDoneNote', { name: d.name }) : `${d.name}: ${dlText(d)}`);
  }
});

el('#web-downloads').addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('[data-dl]');
  if (!b?.dataset.id) return;
  const act = b.dataset.dl as 'pause' | 'resume' | 'cancel' | 'open' | 'show' | 'forget';
  if (act === 'forget') {
    webDownloads.delete(b.dataset.id);
    renderDownloads();
  }
  window.api.web.download(b.dataset.id, act).catch((err) => setStatus(errMsg(err)));
});

// Offline sign in the title bar
const paintOnline = () => (el('#tb-offline').hidden = navigator.onLine);
window.addEventListener('online', paintOnline);
window.addEventListener('offline', paintOnline);
paintOnline();
