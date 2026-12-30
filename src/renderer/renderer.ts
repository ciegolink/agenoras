// Main window: runs without Node, talks to the main process only via window.api (preload).
// Shared helpers (el, esc, fmt…, fileIcon) live in common.ts.

let accounts: Account[] = [];
let mails: MailSummary[] = [];
let currentAccount: string | null = null;
let currentGroup: string | null = null; // an inbox group instead of "All inboxes" (only with currentAccount null)
let selectedKey = ''; // mail in the reading pane
let selected = new Set<string>(); // selection in the list (Ctrl/Shift+click)
let anchorKey = ''; // anchor for Shift+click
let shownKeys: string[] = []; // currently visible mails (after search)
let currentMsg: MailDetail | null = null;
let listFilter: 'all' | 'unread' | 'attach' | 'flagged' = 'all'; // filter above the list (also applies to search hits)
let searchAccount: string | null = null; // null = all accounts
let viewBeforeSearch: View = 'mail';
let searchResults: MailSummary[] | null = null; // hits of the server search (full text)
const SEARCH_STEP = 300;
let searchShown = SEARCH_STEP; // drawn rows of the hit list
let searchMore = false; // accounts with a local copy were not asked on the server
let searchSeq = 0;
type SearchKind = 'all' | 'mail' | 'event' | 'contact' | 'task' | 'feed';
let searchKind: SearchKind = 'all'; // search: which kind of hits is shown
let searchYear: number | null = null; // search: only hits of this year (tags in the sidebar)
let eventHits: CalEvent[] = []; // search hits from the calendars
let contactHits: Contact[] = []; // search hits from the address books
let taskHits: Task[] = []; // search hits from the task lists
let feedHits: RssItem[] = [];
let readDelay = 3; // seconds until an opened mail counts as read (0 = at once, -1 = only by hand); Settings → Accounts
let readTimer: number | undefined;
// typing = waiting for the first (local) hits · server = mails are still being searched on the server
let searchPhase: 'idle' | 'typing' | 'server' = 'idle';
let privacy: PrivacyState = { locked: 0, unlocked: 0 }; // private accounts (PIN), see below
const LOCK_ICO = '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>';
const UNLOCK_ICO = '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 7.5-2"/>';
// categories (local, per mail via Message-ID) – managed in labels.ts
let labels: MailLabel[] = [];
let savedSearches: SavedSearch[] = []; // search folders
let mailLabels: Record<string, string[]> = {};
let labelFilter: string | null = null;
// Collection views under "All inboxes": starred mails or a category (across all accounts/folders)
let flaggedView = false;
let outboxView = false; // the outbox (mails being sent, failed ones) instead of a folder
let outboxItems: OutboxItem[] = [];
let labelView: string | null = null;
let flaggedMails: MailSummary[] = [];
const inVirtual = () => flaggedView || outboxView || !!labelView;
const labelKey = (m: { messageId?: string; accountId: string; folder?: string; uid: number }) => m.messageId || mailKey(m);
const labelsOf = (m: { messageId?: string; accountId: string; folder?: string; uid: number }) =>
  (mailLabels[labelKey(m)] ?? []).map((id) => labels.find((l) => l.id === id)).filter(Boolean) as MailLabel[];
const labelPills = (list: MailLabel[]) => list.map((l) => `<span class="lbl" style="--lc:${readable(l.color)}">${esc(l.name)}</span>`).join('');
// Animation: fade in new mails in the same view
let listContext = '';
let listKeysBefore = new Set<string>();
const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const accountOf = (id: string) => accounts.find((a) => a.id === id);
const colorOf = (id: string) => readable(accountOf(id)?.color ?? '#969993');
// mails that can currently be in the list (folder or search hits)
const listSource = () => searchResults ?? mails;
const summaryOf = (key: string) => listSource().find((m) => mailKey(m) === key) ?? mails.find((m) => mailKey(m) === key) ?? folderHits.find((m) => mailKey(m) === key);

function setStatus(text: string): void {
  el('#status').textContent = text;
}

// Accounts and folders
let currentFolder = 'INBOX';
const folderCache = new Map<string, FolderInfo[]>();

const SPECIAL_KEYS: Record<string, string> = {
  '\\Inbox': 'folder.inbox',
  '\\Drafts': 'folder.drafts',
  '\\Sent': 'folder.sent',
  '\\Archive': 'folder.archive',
  '\\Junk': 'folder.junk',
  '\\Trash': 'folder.trash',
  '\\All': 'folder.all',
  '\\Flagged': 'folder.flagged',
};
const specialName = (use: string) => (SPECIAL_KEYS[use] ? t(SPECIAL_KEYS[use]) : '');

const ICON_PATHS: Record<string, string> = {
  '\\Inbox': '<path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.5 5h13L22 12v6a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-6Z"/>',
  '\\Drafts': '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
  '\\Sent': '<path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/>',
  '\\Archive': '<rect x="3" y="4" width="18" height="5" rx="1"/><path d="M5 9v10a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9"/><path d="M10 13h4"/>',
  '\\Junk': '<circle cx="12" cy="12" r="9"/><path d="m5.7 5.7 12.6 12.6"/>',
  '\\Trash': '<path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M6 6l1 14h10l1-14"/>',
  '': '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/>',
};
const icon = (use: string) =>
  `<svg class="ico" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON_PATHS[use] ?? ICON_PATHS['']}</svg>`;

const folderInfo = (accountId: string, path: string) => folderCache.get(accountId)?.find((f) => f.path === path);
const folderLabel = (accountId: string | null, path: string) => {
  if (path === 'INBOX') return t('folder.inbox');
  const f = accountId ? folderInfo(accountId, path) : undefined;
  return (f && specialName(f.specialUse)) || f?.name || path.split(/[/.]/).pop() || path;
};

// Unique key of a mail: account | folder | UID
const mailKey = (m: { accountId: string; folder?: string; uid: number }) => `${m.accountId}|${m.folder ?? 'INBOX'}|${m.uid}`;
function parseKey(key: string): { accountId: string; folder: string; uid: number } {
  const parts = key.split('|');
  return { accountId: parts[0], folder: parts.slice(1, -1).join('|') || 'INBOX', uid: Number(parts[parts.length - 1]) };
}

async function loadAccounts(): Promise<void> {
  accounts = await window.api.listAccounts();
  privacy = await window.api.privacy.state().catch(() => privacy);
  renderPrivacy();
  renderAccounts();
  for (const a of accounts) if (expandedAccs.has(a.id)) loadFolders(a.id);
}

// Expanded/collapsed accounts and folders are remembered
const readSet = (key: string) => {
  try {
    return new Set<string>(JSON.parse(localStorage.getItem(key) || '[]'));
  } catch {
    return new Set<string>();
  }
};
const saveSet = (key: string, set: Set<string>) => {
  try {
    localStorage.setItem(key, JSON.stringify([...set]));
  } catch {
    /* ignore */
  }
};
const expandedAccs = readSet('mail.expandedAccounts');

// Inbox groups (optional): like "All inboxes", but only for the chosen accounts, e.g. one per business
interface InboxGroup {
  id: string;
  name: string;
  accounts: string[];
}
const GROUPS_KEY = 'mail.inboxGroups';
let inboxGroups: InboxGroup[] = (() => {
  try {
    const v = JSON.parse(localStorage.getItem(GROUPS_KEY) || '[]');
    return Array.isArray(v) ? v.filter((g) => g && typeof g.id === 'string' && Array.isArray(g.accounts)) : [];
  } catch {
    return [];
  }
})();
function saveGroups(): void {
  try {
    localStorage.setItem(GROUPS_KEY, JSON.stringify(inboxGroups));
  } catch {
    /* ignore */
  }
}
const groupOf = (id: string | null) => (id ? inboxGroups.find((g) => g.id === id) : undefined);
// accounts of a group that exist and are unlocked right now
const groupAccounts = (g: InboxGroup) => g.accounts.filter((id) => accountOf(id));
// what the list shows: one account, the accounts of a group, or all of them (null)
const listScope = (): string | string[] | null => currentAccount ?? (groupOf(currentGroup) ? groupAccounts(groupOf(currentGroup)!) : null);
const emptyGroup = () => !currentAccount && !inVirtual() && !!groupOf(currentGroup) && !groupAccounts(groupOf(currentGroup)!).length;
const HIDE_ALL_KEY = 'mail.hideAllInboxes';
let hideAllPref = localStorage.getItem(HIDE_ALL_KEY) === '1';
const allHidden = () => hideAllPref && inboxGroups.length > 0;
function setHideAll(on: boolean): void {
  hideAllPref = on;
  try {
    localStorage.setItem(HIDE_ALL_KEY, on ? '1' : '0');
  } catch {
    /* ignore */
  }
}
// "All inboxes" hidden: its place is taken by the first group
function fixScope(): void {
  if (allHidden() && !currentAccount && !inVirtual() && !groupOf(currentGroup)) currentGroup = inboxGroups[0].id;
}
const scopeKey = () => currentAccount ?? (currentGroup ? `group:${currentGroup}` : '*');
const collapsedFolders = readSet('mail.collapsedFolders'); // "accountId|path"

function toggleAccountOpen(id: string, open = !expandedAccs.has(id)): void {
  if (open) expandedAccs.add(id);
  else expandedAccs.delete(id);
  saveSet('mail.expandedAccounts', expandedAccs);
  if (open && !folderCache.has(id)) loadFolders(id);
  renderAccounts();
}

async function loadFolders(accountId: string): Promise<void> {
  try {
    if (!folderCache.has(accountId)) {
      const cached = await window.api.cachedFolders(accountId);
      if (cached.length) {
        folderCache.set(accountId, cached);
        renderAccounts();
      }
    }
    folderCache.set(accountId, await window.api.listFolders(accountId));
    renderAccounts();
  } catch {
    /* folders stay from the cache */
  }
}

function renderAccounts(): void {
  el('#account-list').innerHTML = accounts
    .map((a) => {
      const open = expandedAccs.has(a.id);
      const folders = open ? folderCache.get(a.id) ?? [] : [];
      const inboxUnseen = unreadOf(a.id);
      let hideBelow = -1; // hide subfolders of a collapsed folder
      const tree = folders
        .map((f, i) => {
          if (hideBelow >= 0 && f.depth > hideBelow) return '';
          hideBelow = -1;
          const hasKids = (folders[i + 1]?.depth ?? -1) > f.depth;
          const closed = hasKids && collapsedFolders.has(`${a.id}|${f.path}`);
          if (closed) hideBelow = f.depth;
          if (!f.selectable) return '';
          const tw = hasKids ? `<span class="tw${closed ? '' : ' open'}" data-tw-folder="${esc(f.path)}" style="left:${12 + f.depth * 14}px" role="button" aria-expanded="${!closed}">›</span>` : '';
          return `<button class="folder${currentFolder === f.path && currentAccount === a.id ? ' active' : ''}" data-account="${a.id}" data-folder="${esc(f.path)}" style="padding-left:${30 + f.depth * 14}px">
            ${tw}${icon(f.specialUse)}<span class="name">${esc(specialName(f.specialUse) || f.name)}</span><span class="count">${f.unseen || ''}</span>
          </button>`;
        })
        .join('');
      return `<button class="box acc-row${open ? ' open' : ''}${currentAccount === a.id ? ' current' : ''}" data-account="${a.id}">
          <span class="tw${open ? ' open' : ''}" data-tw-acc="${a.id}" role="button" aria-expanded="${open}">›</span>
          <span class="dot" style="background:${a.color}"></span>
          <span class="name" title="${esc(a.email)}">${esc(accLabel(a))}</span>
          ${a.private ? `<span class="priv-ico" title="${esc(t('account.privateTag'))}">${svgIco(UNLOCK_ICO, 11)}</span>` : ''}
          <span class="count" data-count="${a.id}">${inboxUnseen || ''}</span>
        </button>${tree}`;
    })
    .join('');
  markActive();
}

function markActive(): void {
  fixScope();
  el('#side-mail .all-box').hidden = allHidden();
  document.querySelectorAll<HTMLElement>('.side .acc-row, .side [data-account=""]').forEach((b) => {
    const isAll = b.dataset.account === '';
    b.classList.toggle('active', !inVirtual() && (isAll ? currentAccount === null && !currentGroup : b.dataset.account === currentAccount && currentFolder === 'INBOX' && (!expandedAccs.has(currentAccount!) || !folderCache.get(currentAccount!)?.length)));
  });
  if (inVirtual()) document.querySelectorAll<HTMLElement>('.side .folder.active').forEach((f) => f.classList.remove('active'));
  renderGroups();
  const acc = currentAccount ? accountOf(currentAccount) : null;
  const grp = !currentAccount && !inVirtual() ? groupOf(currentGroup) : undefined;
  const lbl = labelView ? labels.find((l) => l.id === labelView) : null;
  if (el('.app').dataset.view === 'search') return renderVirtualList();
  el('#list-heading').textContent = outboxView ? t('outbox.title') : flaggedView ? t('mail.flaggedView') : lbl ? lbl.name : acc ? folderLabel(currentAccount, currentFolder) : t('folder.inbox');
  el('#list-title').textContent = acc && !inVirtual() ? `${acc.name}.` : grp ? `${grp.name}.` : t('mail.allAccounts');
  renderVirtualList();
}

// "Important" (star) and categories with mails – right below "All inboxes"
function renderVirtualList(showAll = false): void {
  const box = document.querySelector<HTMLElement>('#virtual-list');
  if (!box) return;
  // Outbox: only while something is being sent, is to be sent later or waits after an error
  const failed = outboxItems.filter((x) => x.status === 'failed').length;
  const outbox = outboxItems.length
    ? `<button class="box vbox outbox-box${outboxView ? ' active' : ''}${failed ? ' has-failed' : ''}" data-virtual="outbox"><span class="vico">${failed ? svgIco('<path d="M12 9v4M12 17h.01"/><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z"/>', 14) : svgIco('<path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/>', 14)}</span><span class="name">${esc(t('outbox.title'))}</span><span class="count">${outboxItems.length}</span></button>`
    : '';
  const star = flaggedMails.length || showAll
    ? `<button class="box vbox${flaggedView ? ' active' : ''}" data-virtual="flagged"><span class="vico star-ico">★</span><span class="name">${esc(t('mail.flaggedView'))}</span><span class="count">${flaggedMails.length || ''}</span></button>`
    : '';
  const cats = labels
    .map((l) => ({ l, n: Object.values(mailLabels).filter((ids) => ids.includes(l.id)).length }))
    .filter((x) => x.n > 0 || showAll)
    .map(
      ({ l, n }) =>
        `<button class="box vbox lbl-box${labelView === l.id ? ' active' : ''}" data-virtual="label:${esc(l.id)}" title="${esc(t('labels.dropTip'))}"><span class="vico"><span class="dot" style="background:${l.color}"></span></span><span class="name">${esc(l.name)}</span><span class="count">${n || ''}</span></button>`,
    )
    .join('');
  const searches = savedSearches
    .map(
      (s) =>
        `<button class="box vbox search-box-v" data-virtual="search:${esc(s.id)}" title="${esc(s.query)}"><span class="vico">${svgIco('<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>', 14)}</span><span class="name">${esc(s.name)}</span></button>`,
    )
    .join('');
  box.innerHTML = outbox + star + cats + searches;
}

// Inbox groups in the sidebar, right below "All inboxes"
const INBOX_ICO = svgIco('<path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.5 5h13L22 12v6a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-6Z"/>', 15);
const groupUnread = (g: InboxGroup) =>
  groupAccounts(g).reduce((n, id) => n + (unreadOf(id) ?? mails.filter((m) => m.accountId === id && !m.seen && (m.folder ?? 'INBOX') === 'INBOX').length), 0);

function renderGroups(): void {
  const box = document.querySelector<HTMLElement>('#group-list');
  if (!box) return;
  box.innerHTML = inboxGroups
    .map((g) => {
      const accs = groupAccounts(g).map(accountOf) as Account[];
      const tip = accs.map((a) => accLabel(a)).join(', ') || t('groups.noAccounts');
      const n = groupUnread(g);
      return `<button class="box vbox group-box${currentGroup === g.id && !currentAccount && !inVirtual() ? ' active' : ''}" data-group="${esc(g.id)}" title="${esc(tip)}"><span class="vico group-ico">${INBOX_ICO}</span><span class="name">${esc(g.name)}</span><span class="count" data-group-count="${esc(g.id)}">${n || ''}</span></button>`;
    })
    .join('');
}

function paintGroupCounts(): void {
  for (const g of inboxGroups) {
    const c = document.querySelector<HTMLElement>(`[data-group-count="${CSS.escape(g.id)}"]`);
    if (c) c.textContent = String(groupUnread(g) || '');
  }
}

function openGroup(id: string): void {
  if (!groupOf(id)) return;
  flaggedView = false;
  outboxView = false;
  labelView = null;
  currentAccount = null;
  currentGroup = id;
  currentFolder = 'INBOX';
  clearQuickFilter();
  clearReader();
  renderAccounts();
  loadMails();
}

function storeGroups(list: InboxGroup[]): void {
  inboxGroups = list;
  saveGroups();
  if (currentGroup && !groupOf(currentGroup)) currentGroup = null;
  renderAccounts();
  if (!currentAccount && !inVirtual()) loadMails();
}

// Right click on "All inboxes": a new group; on a group: its accounts (ticks), rename, delete
const groupMenu = document.createElement('div');
groupMenu.className = 'ctx-menu';
groupMenu.setAttribute('role', 'menu');
groupMenu.hidden = true;
document.body.appendChild(groupMenu);
let groupMenuId = '';
let groupMenuAt = { x: 0, y: 0 };
const GROUP_ICO = svgIco('<path d="M22 14h-6l-2 3h-4l-2-3H2"/><path d="M5.5 6h13L22 14v5a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-5Z"/><path d="M12 2v6M9 5h6"/>');

function showGroupMenu(): void {
  const g = groupOf(groupMenuId);
  const item = (act: string, ico: string, label: string, cls = '') => `<button type="button" role="menuitem" class="${cls}" data-group-act="${act}">${ico}<span>${esc(label)}</span></button>`;
  groupMenu.innerHTML = g
    ? `<div class="ctx-head">${esc(t('groups.accounts').toUpperCase())}</div>` +
      accounts
        .map((a) => {
          const on = g.accounts.includes(a.id);
          return `<button type="button" role="menuitemcheckbox" aria-checked="${on}" data-group-acc="${esc(a.id)}"><span class="grp-check${on ? ' on' : ''}">${on ? '✓' : ''}</span><span class="dot" style="background:${a.color}"></span><span>${esc(accLabel(a))}</span></button>`;
        })
        .join('') +
      '<hr>' +
      `<button type="button" role="menuitemcheckbox" aria-checked="${!hideAllPref}" data-group-act="toggleAll"><span class="grp-check">${hideAllPref ? '' : '✓'}</span><span>${esc(t('groups.showAll'))}</span></button>` +
      item('new', GROUP_ICO, t('groups.new')) +
      '<hr>' +
      item('rename', svgIco('<path d="M4 20h4L19 9l-4-4L4 16z"/>'), t('groups.rename')) +
      item('delete', ACT_ICONS.trash, t('groups.delete'), 'danger')
    : item('new', GROUP_ICO, t('groups.new')) + (inboxGroups.length ? item('toggleAll', svgIco('<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><path d="m3 3 18 18"/>'), t('groups.hideAll')) : '');
  groupMenu.hidden = false;
  const r = groupMenu.getBoundingClientRect();
  groupMenu.style.left = `${Math.max(6, Math.min(groupMenuAt.x, innerWidth - r.width - 6))}px`;
  groupMenu.style.top = `${Math.max(6, Math.min(groupMenuAt.y, innerHeight - r.height - 6))}px`;
}

document.querySelector('#side-mail .all-box')!.addEventListener('contextmenu', (e) => {
  e.preventDefault();
  groupMenuId = '';
  groupMenuAt = { x: (e as MouseEvent).clientX, y: (e as MouseEvent).clientY };
  showGroupMenu();
});
el('#group-list').addEventListener('contextmenu', (e) => {
  const id = (e.target as HTMLElement).closest<HTMLElement>('[data-group]')?.dataset.group;
  if (!id) return;
  e.preventDefault();
  groupMenuId = id;
  groupMenuAt = { x: e.clientX, y: e.clientY };
  showGroupMenu();
});

groupMenu.addEventListener('click', async (e) => {
  const tgt = e.target as HTMLElement;
  const accId = tgt.closest<HTMLElement>('[data-group-acc]')?.dataset.groupAcc;
  const g = groupOf(groupMenuId);
  if (accId && g) {
    // the menu stays open, so several accounts can be ticked in one go
    const list = g.accounts.includes(accId) ? g.accounts.filter((id) => id !== accId) : [...g.accounts, accId];
    storeGroups(inboxGroups.map((x) => (x.id === g.id ? { ...x, accounts: list } : x)));
    return showGroupMenu();
  }
  const act = tgt.closest<HTMLElement>('[data-group-act]')?.dataset.groupAct;
  if (!act) return;
  groupMenu.hidden = true;
  if (act === 'toggleAll') {
    setHideAll(!hideAllPref);
    renderAccounts();
    if (!currentAccount && !inVirtual()) loadMails();
    return;
  }
  if (act === 'new') {
    const name = await askFolderName(t('groups.new'), '', groupMenuAt);
    if (!name) return;
    const id = crypto.randomUUID();
    storeGroups([...inboxGroups, { id, name, accounts: currentAccount ? [currentAccount] : [] }]);
    openGroup(id);
    // pick the accounts right away
    groupMenuId = id;
    showGroupMenu();
  } else if (act === 'rename' && g) {
    const name = await askFolderName(t('groups.rename'), g.name, groupMenuAt);
    if (name && name !== g.name) storeGroups(inboxGroups.map((x) => (x.id === g.id ? { ...x, name } : x)));
  } else if (act === 'delete' && g) {
    storeGroups(inboxGroups.filter((x) => x.id !== g.id));
    setStatus(t('groups.deleted', { name: g.name }));
  }
});
document.addEventListener('mousedown', (e) => {
  if (!groupMenu.contains(e.target as Node)) groupMenu.hidden = true;
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !groupMenu.hidden) groupMenu.hidden = true;
});

// Search folders: a search kept under a name, run again on every click (always up to date)
function openSavedSearch(id: string): void {
  const s = savedSearches.find((x) => x.id === id);
  if (!s) return;
  const input = el<HTMLInputElement>('#search');
  input.value = s.query;
  el('#search-clear').hidden = false;
  searchAccount = s.account && accounts.some((a) => a.id === s.account) ? s.account : null;
  searchKind = 'all';
  searchYear = null;
  searchResults = null;
  openSearchPage();
  renderSearchSide(s.query);
  renderList();
  void runSearch();
}

async function storeSearches(list: SavedSearch[]): Promise<void> {
  try {
    savedSearches = await window.api.settings.saveSearches(list);
  } catch (err) {
    setStatus(errMsg(err));
  }
  renderVirtualList();
  paintSearchSave();
}

const currentSearchSaved = () => {
  const q = el<HTMLInputElement>('#search').value.trim();
  return savedSearches.some((s) => s.query === q && s.account === searchAccount);
};
function paintSearchSave(): void {
  const btn = document.querySelector<HTMLButtonElement>('#search-save');
  if (!btn) return;
  btn.hidden = el<HTMLInputElement>('#search').value.trim().length < 2 || currentSearchSaved();
}

async function saveCurrentSearch(): Promise<void> {
  const q = el<HTMLInputElement>('#search').value.trim();
  if (q.length < 2 || currentSearchSaved()) return;
  const acc = searchAccount ? accountOf(searchAccount) : null;
  const name = acc ? `${q} · ${accLabel(acc)}` : q;
  await storeSearches([...savedSearches, { id: crypto.randomUUID(), name, query: q, account: searchAccount }]);
  setStatus(t('search.saved', { name }));
}

// Right click on a search folder: rename, delete
const searchMenu = document.createElement('div');
searchMenu.className = 'ctx-menu';
searchMenu.setAttribute('role', 'menu');
searchMenu.hidden = true;
document.body.appendChild(searchMenu);
let searchMenuId = '';

function renameSavedSearch(id: string): void {
  const box = document.querySelector<HTMLElement>(`#virtual-list [data-virtual="search:${CSS.escape(id)}"]`);
  const s = savedSearches.find((x) => x.id === id);
  const name = box?.querySelector<HTMLElement>('.name');
  if (!box || !s || !name) return;
  const input = document.createElement('input');
  input.className = 'vbox-rename';
  input.value = s.name;
  name.replaceWith(input);
  input.focus();
  input.select();
  let done = false;
  const finish = (save: boolean) => {
    if (done) return;
    done = true;
    const v = input.value.trim();
    if (save && v && v !== s.name) void storeSearches(savedSearches.map((x) => (x.id === id ? { ...x, name: v } : x)));
    else renderVirtualList();
  };
  input.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Enter') finish(true);
    else if (e.key === 'Escape') finish(false);
  });
  input.addEventListener('click', (e) => e.stopPropagation());
  input.addEventListener('blur', () => finish(true));
}

el('#virtual-list').addEventListener('contextmenu', (e) => {
  const kind = (e.target as HTMLElement).closest<HTMLElement>('[data-virtual]')?.dataset.virtual;
  if (!kind?.startsWith('search:')) return;
  e.preventDefault();
  e.stopPropagation();
  searchMenuId = kind.slice(7);
  searchMenu.innerHTML =
    `<button type="button" role="menuitem" data-ssearch-act="rename"><span>${esc(t('search.rename'))}</span></button>` +
    `<button type="button" role="menuitem" class="danger" data-ssearch-act="delete">${ACT_ICONS.trash}<span>${esc(t('search.deleteSaved'))}</span></button>`;
  searchMenu.hidden = false;
  const r = searchMenu.getBoundingClientRect();
  searchMenu.style.left = `${Math.min(e.clientX, innerWidth - r.width - 6)}px`;
  searchMenu.style.top = `${Math.min(e.clientY, innerHeight - r.height - 6)}px`;
});
searchMenu.addEventListener('click', (e) => {
  const act = (e.target as HTMLElement).closest<HTMLElement>('[data-ssearch-act]')?.dataset.ssearchAct;
  if (!act) return;
  searchMenu.hidden = true;
  if (act === 'rename') renameSavedSearch(searchMenuId);
  else void storeSearches(savedSearches.filter((x) => x.id !== searchMenuId));
});
document.addEventListener('mousedown', (e) => {
  if (!searchMenu.contains(e.target as Node)) searchMenu.hidden = true;
});
document.addEventListener('scroll', () => (searchMenu.hidden = true), true);

// Outbox list: what is being sent (with progress) and what failed (with the reason and what to do)
function renderOutbox(): void {
  shownKeys = [];
  el('#mail-list').innerHTML = outboxItems.length
    ? outboxItems
        .map((x) => {
          const acc = accountOf(x.accountId);
          const to = x.to.length > 2 ? `${x.to.slice(0, 2).join(', ')} +${x.to.length - 2}` : x.to.join(', ');
          const state =
            x.status === 'sending'
              ? `<span class="ob-state"><span class="ai-spin" aria-hidden="true"></span>${esc(x.total > 1 ? t('outbox.progress', { done: x.done, total: x.total }) : t('outbox.sending'))}</span>`
              : `${x.status === 'scheduled' ? `<span class="ob-state">${svgIco('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', 13)}${esc(t('outbox.scheduled', { date: fmtLong(x.sendAt ?? '') }))}</span>` : `<span class="ob-state failed">${esc(x.error || t('outbox.failedShort'))}</span>`}
                 <span class="ob-acts">
                   <button type="button" class="btn ghost sm" data-outbox-act="retry">${esc(t(x.status === 'scheduled' ? 'outbox.sendNow' : 'outbox.retry'))}</button>
                   ${x.editable ? `<button type="button" class="btn ghost sm" data-outbox-act="edit">${esc(t('outbox.edit'))}</button>` : ''}
                   <button type="button" class="btn ghost sm danger-text" data-outbox-act="discard">${esc(t('outbox.discard'))}</button>
                 </span>`;
          return `<div class="mail outbox-item${x.status === 'failed' ? ' failed' : ''}" data-outbox="${esc(x.id)}">
            <span class="m-body">
              <span class="row"><span class="from">${esc(t('outbox.to', { list: to }))}</span><span class="time">${esc(fmtShort(x.created))}</span></span>
              <span class="subject">${esc(x.subject || t('mail.noSubject'))}</span>
              <span class="acc" style="color:${colorOf(x.accountId)}">${esc((acc ? accLabel(acc) : x.from).toUpperCase())}</span>
              ${state}
            </span>
          </div>`;
        })
        .join('')
    : `<div class="list-empty">${esc(t('outbox.empty'))}</div>`;
}

async function outboxAction(act: string, id: string): Promise<void> {
  try {
    if (act === 'retry') await window.api.outbox.retry(id);
    else if (act === 'edit') await window.api.outbox.edit(id);
    else if (act === 'discard' && confirm(t('outbox.confirmDiscard'))) await window.api.outbox.discard(id);
  } catch (err) {
    setStatus(errMsg(err));
  }
}

function paintOutbox(items: OutboxItem[]): void {
  outboxItems = items;
  if (outboxView && !items.length) {
    // all sent: back to the inboxes
    outboxView = false;
    renderAccounts();
    void loadMails();
    return;
  }
  renderVirtualList();
  if (outboxView) renderList();
}
window.api.outbox.onChanged(paintOutbox);
// Back online: send what failed meanwhile once more (a mail that fails again just stays)
window.addEventListener('online', () => {
  window.api.netOnline();
  for (const x of outboxItems) if (x.status === 'failed') void window.api.outbox.retry(x.id).catch(() => {});
});
window.api.outbox.list().then(paintOutbox).catch(() => {});

async function loadFlagged(): Promise<void> {
  try {
    flaggedMails = await window.api.cachedFlagged();
    renderVirtualList();
    flaggedMails = (await window.api.flaggedMails()).mails;
  } catch {
    /* offline */
  }
  renderVirtualList();
  if (flaggedView) {
    mails = [...flaggedMails];
    renderList();
  }
}

// Hint below a quick filter to run the full search instead
function searchElsewhereHtml(raw: string, found: boolean): string {
  const q = raw.trim();
  if (q.length < 2) return '';
  return found
    ? `<button type="button" class="hit-more search-all-link" data-search-all="${esc(q)}">${esc(t('search.notHere', { q }))}</button>`
    : `<div class="list-empty">${esc(t('search.nothingHere'))}<br><button type="button" class="btn ghost" data-search-all="${esc(q)}">${esc(t('search.everywhereBtn', { q }))}</button></div>`;
}

// The global search takes over the text: the quick filter is emptied, so "Back" shows the whole folder again
function searchEverywhere(q: string): void {
  clearQuickFilter();
  const input = el<HTMLInputElement>('#search');
  input.value = q;
  input.dispatchEvent(new Event('input'));
}

document.addEventListener('click', (e) => {
  const q = (e.target as HTMLElement).closest<HTMLElement>('[data-search-all]')?.dataset.searchAll;
  if (q) searchEverywhere(q);
});

function clearQuickFilter(): void {
  el<HTMLInputElement>('#quick-filter').value = '';
  clearTimeout(folderTimer);
  folderHits = [];
  folderHitsKey = '';
  folderSearching = false;
}

// The quick filter also searches the whole open folder, not only the loaded mails:
// first the offline copy (at once), then the server – with the message text and older mails
let folderHits: MailSummary[] = [];
let folderHitsKey = '';
let folderSearching = false;
let folderTimer: number | undefined;
const quickFilterText = () => el<HTMLInputElement>('#quick-filter').value.trim().toLowerCase();
const folderSearchKey = (q: string) => `${scopeKey()}|${currentAccount ? currentFolder : 'INBOX'}|${q}`;

async function searchFolder(): Promise<void> {
  const q = quickFilterText();
  const scope = listScope();
  if (q.length < 2 || inVirtual() || isSearchView() || (Array.isArray(scope) && !scope.length)) return;
  const key = folderSearchKey(q);
  const folder = currentAccount ? currentFolder : 'INBOX';
  const still = () => folderHitsKey === key && folderSearchKey(quickFilterText()) === key;
  const add = (list: MailSummary[]) => {
    const have = new Set(folderHits.map(mailKey));
    const withFolder = list.map((m) => ({ ...m, folder: m.folder ?? folder })); // cached summaries may lack it
    folderHits = [...folderHits, ...withFolder.filter((m) => !have.has(mailKey(m)))];
  };
  folderHitsKey = key;
  folderHits = [];
  folderSearching = true;
  renderList();
  try {
    add(await window.api.searchCachedMail(scope, folder, q));
    if (!still()) return;
    renderList();
    const res = await window.api.searchMail(scope, folder, q, true);
    if (!still()) return;
    add(res.mails);
    if (res.errors.length) setStatus(res.errors.map((e) => `${accountOf(e.accountId)?.email ?? t('account.generic')}: ${e.message}`).join(' · '));
  } catch (err) {
    if (still()) setStatus(errMsg(err));
  } finally {
    if (still()) {
      folderSearching = false;
      renderList();
    }
  }
}

el('#quick-filter').addEventListener('input', () => {
  clearTimeout(folderTimer);
  folderSearching = false;
  renderList();
  if (quickFilterText().length >= 2) folderTimer = window.setTimeout(() => void searchFolder(), 350);
});
el('#quick-filter').addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  clearQuickFilter();
  renderList();
});

function openVirtual(kind: string): void {
  if (kind.startsWith('search:')) return openSavedSearch(kind.slice(7));
  flaggedView = kind === 'flagged';
  outboxView = kind === 'outbox';
  labelView = kind.startsWith('label:') ? kind.slice(6) : null;
  currentAccount = null;
  currentGroup = null;
  currentFolder = 'INBOX';
  clearQuickFilter();
  clearReader();
  renderAccounts();
  loadMails();
}

// Unread in the inbox per account, from the server: the list only holds the newest mails, and the folder
// tree only knows the accounts that are open in the sidebar
const inboxUnread = new Map<string, number>();
let unreadTimer = 0;

function refreshUnread(): void {
  clearTimeout(unreadTimer);
  unreadTimer = window.setTimeout(async () => {
    const res = await window.api.inboxUnseen().catch(() => ({}) as Record<string, number>);
    for (const [id, n] of Object.entries(res)) inboxUnread.set(id, n);
    renderAccounts();
    paintCounts(); // only paint: updateCounts would ask the server again
  }, 1500); // after the server has taken the change
}

// Read / unread here: the number moves at once, the server's number confirms it a moment later
function adjustUnread(list: (MailSummary | undefined)[], seen: boolean): void {
  for (const m of list) {
    if (!m || m.seen === seen || (m.folder ?? 'INBOX') !== 'INBOX' || !inboxUnread.has(m.accountId)) continue;
    inboxUnread.set(m.accountId, Math.max(0, inboxUnread.get(m.accountId)! + (seen ? -1 : 1)));
  }
}

// Per account the server's number; if it isn't known yet, what the loaded list shows
function unreadOf(accountId: string): number | undefined {
  return inboxUnread.get(accountId) ?? folderCache.get(accountId)?.find((f) => f.path === 'INBOX')?.unseen;
}

function paintCounts(): void {
  let n = 0;
  for (const a of accounts) n += unreadOf(a.id) ?? mails.filter((m) => m.accountId === a.id && !m.seen && (m.folder ?? 'INBOX') === 'INBOX').length;
  el('#count-all').textContent = n ? String(n) : '';
  paintGroupCounts();
  if (n !== lastBadge) window.api.setBadge((lastBadge = n)); // same number on the app icon
}
let lastBadge = -1;

function updateCounts(): void {
  paintCounts();
  refreshUnread(); // after reading, moving, deleting: the real numbers follow a moment later
}

// Mail list
async function loadVirtual(): Promise<void> {
  if (outboxView) return renderList();
  const want = flaggedView ? 'flagged' : `label:${labelView}`;
  const still = () => (flaggedView ? 'flagged' : `label:${labelView}`) === want;
  if (flaggedView) {
    mails = [...flaggedMails];
    renderList();
    setStatus(t('status.updating'));
    await loadFlagged();
    if (still()) setStatus('');
    return;
  }
  const ids = Object.entries(mailLabels)
    .filter(([, l]) => l.includes(labelView!))
    .map(([k]) => k);
  // 1. local copies, 2. older mails looked up on the server
  try {
    mails = await window.api.mailsByMessageIds(ids);
    if (!still()) return;
    renderList();
    setStatus(t('status.updating'));
    const res = await window.api.findByMessageIds(ids);
    if (!still()) return;
    if (res.found) mails = await window.api.mailsByMessageIds(ids);
    if (!still()) return;
    setStatus(res.missing ? t('labels.someNotFound', { n: res.missing }) : '');
  } catch (err) {
    setStatus(errMsg(err));
  }
  renderList();
}

// Scrolling down loads older mails (50 per account at a time). They stay when the list refreshes,
// until another folder is opened.
let olderMails: MailSummary[] = [];
let olderCtx = '';
let olderDone = new Set<string>();
let olderLoading = false;
const olderKey = () => `${scopeKey()}|${currentAccount ? currentFolder : 'INBOX'}`;

function withOlder(list: MailSummary[]): MailSummary[] {
  if (olderCtx !== olderKey()) {
    olderCtx = olderKey();
    olderMails = [];
    olderDone = new Set();
  }
  if (!olderMails.length) return list;
  const have = new Set(list.map(mailKey));
  return [...list, ...olderMails.filter((m) => !have.has(mailKey(m)))].sort((a, b) => b.date.localeCompare(a.date));
}

async function loadOlder(): Promise<void> {
  if (olderLoading || inVirtual() || isSearchView() || !accounts.length) return;
  const folder = currentAccount ? currentFolder : 'INBOX';
  const scope = listScope();
  const accs = accounts.filter((a) => (Array.isArray(scope) ? scope.includes(a.id) : !scope || a.id === scope)).filter((a) => !olderDone.has(a.id));
  if (!accs.length) return;
  // smallest UID shown per account = where the next page starts
  const before: Record<string, number> = {};
  for (const a of accs) {
    const uids = mails.filter((m) => m.accountId === a.id && (m.folder ?? folder) === folder && !m.beyond).map((m) => m.uid); // not the old unread ones
    if (uids.length) before[a.id] = Math.min(...uids);
    else olderDone.add(a.id);
  }
  if (!Object.keys(before).length) return;
  const ctx = olderKey();
  olderLoading = true;
  paintOlderRow();
  try {
    const res = await window.api.olderMail(scope, folder, before);
    if (ctx !== olderKey()) return;
    res.done.forEach((id) => olderDone.add(id));
    olderMails = [...olderMails, ...res.mails];
    mails = withOlder(mails);
  } catch (err) {
    setStatus(errMsg(err));
  } finally {
    olderLoading = false;
    renderList();
  }
}

// "Loading older emails …" at the end of the list while it runs
function paintOlderRow(): void {
  const list = el('#mail-list');
  list.querySelector('.list-more')?.remove();
  if (olderLoading) list.insertAdjacentHTML('beforeend', `<div class="search-progress list-more" role="status"><span class="search-spin"></span>${esc(t('mail.loadingOlder'))}</div>`);
}

el('#mail-list').addEventListener('scroll', () => {
  const list = el('#mail-list');
  if (list.scrollTop + list.clientHeight <= list.scrollHeight - 400) return;
  if (!isSearchView()) return void loadOlder();
  if ((searchResults?.length ?? 0) > searchShown) {
    searchShown += SEARCH_STEP;
    renderList();
  }
});

async function loadMails(): Promise<void> {
  fixScope();
  if (!accounts.length) {
    mails = [];
    renderList();
    setStatus('');
    return;
  }
  if (inVirtual()) return loadVirtual();
  const forAccount = listScope();
  const forKey = scopeKey();
  const forFolder = currentAccount ? currentFolder : 'INBOX';
  const stale = () => inVirtual() || forKey !== scopeKey() || forFolder !== (currentAccount ? currentFolder : 'INBOX');
  // 1. straight from the local cache
  try {
    const cached = await window.api.cachedMail(forAccount, forFolder);
    if (!stale()) {
      mails = withOlder(cached);
      renderList();
      updateCounts();
    }
  } catch {
    /* cache empty or unavailable */
  }
  // 2. fresh from the server
  setStatus(t('status.updating'));
  try {
    const res = await window.api.listMail(forAccount, forFolder);
    if (stale()) return; // another folder selected in the meantime
    mails = withOlder(res.mails);
    setStatus(res.errors.map((e) => `${accountOf(e.accountId)?.email ?? t('account.generic')}: ${e.message}`).join(' · '));
  } catch (e) {
    setStatus(errMsg(e));
  }
  renderList();
  updateCounts();
}

document.addEventListener('externalprefs', () => {
  renderAccounts();
  renderList();
});

// Conversations (threads), switchable per account
// Mails belong together when one answers the other (In-Reply-To). Older cached mails do not know that
// yet, so a "Re:/AW:/Fwd:/WG:" subject also joins the mails with the same subject.

const THREADS_KEY = 'agenoras.threadAccounts';
const threadAccounts = readSet(THREADS_KEY); // damaged value: start empty instead of breaking the whole window
const expandedThreads = new Set<string>();
// key of a closed conversation's head → keys of all its mails (dragging the head moves the whole conversation)
const closedThreads = new Map<string, string[]>();
interface MailThread {
  id: string; // key of the oldest mail – stays the same when new replies arrive
  mails: MailSummary[]; // newest first
}
const isThread = (row: MailSummary | MailThread): row is MailThread => 'mails' in row;
const REPLY_PREFIX = /^\s*((re|aw|antw|wg|fwd?|tr|sv|rif)(\[\d+\])?\s*:\s*)+/i;
const baseSubject = (s: string) => s.replace(REPLY_PREFIX, '').trim().toLowerCase();

function buildThreads(list: MailSummary[]): (MailSummary | MailThread)[] {
  const parent = list.map((_, i) => i);
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  const join = (a: number, b: number) => (parent[find(a)] = find(b));
  const byId = new Map<string, number>();
  const bySubject = new Map<string, number[]>();
  list.forEach((m, i) => {
    if (!threadAccounts.has(m.accountId)) return;
    if (m.messageId) byId.set(`${m.accountId}|${m.messageId}`, i);
    const base = baseSubject(m.subject);
    if (base) bySubject.set(`${m.accountId}|${base}`, [...(bySubject.get(`${m.accountId}|${base}`) ?? []), i]);
  });
  list.forEach((m, i) => {
    const p = m.inReplyTo ? byId.get(`${m.accountId}|${m.inReplyTo}`) : undefined;
    if (p !== undefined) join(i, p);
  });
  for (const ids of bySubject.values()) if (ids.length > 1 && ids.some((i) => REPLY_PREFIX.test(list[i].subject))) ids.forEach((i) => join(i, ids[0]));
  // list is newest first → the first mail met of a group is its newest
  const groups = new Map<number, MailSummary[]>();
  list.forEach((m, i) => groups.set(find(i), [...(groups.get(find(i)) ?? []), m]));
  const out: (MailSummary | MailThread)[] = [];
  const done = new Set<number>();
  list.forEach((m, i) => {
    const root = find(i);
    if (done.has(root)) return;
    done.add(root);
    const mails = groups.get(root)!;
    out.push(mails.length > 1 ? { id: mailKey(mails[mails.length - 1]), mails } : m);
  });
  return out;
}

function threadRowsHtml(th: MailThread, o: { showTo: boolean; listFolder: string; animateNew: boolean }): string {
  const open = expandedThreads.has(th.id);
  if (!open) closedThreads.set(mailKey(th.mails[0]), th.mails.map(mailKey));
  // the head is bold only for its own mail; unread older mails light up the counter instead
  const head = mailRowHtml(th.mails[0], { ...o, thread: { id: th.id, n: th.mails.length, open, unread: th.mails.slice(1).some((m) => !m.seen) } });
  return head + (open ? th.mails.slice(1).map((m) => mailRowHtml(m, { ...o, child: true })).join('') : '');
}

// The switch in the list header: for the open account (in "all accounts" each account's own setting applies)
function paintThreadToggle(): void {
  const btn = el<HTMLButtonElement>('#btn-threads');
  btn.hidden = !currentAccount || inVirtual();
  const on = !!currentAccount && threadAccounts.has(currentAccount);
  btn.classList.toggle('on', on);
  btn.setAttribute('aria-pressed', String(on));
  btn.title = t(on ? 'threads.on' : 'threads.tip');
}

function setThreads(accountId: string, on: boolean): void {
  if (on) threadAccounts.add(accountId);
  else threadAccounts.delete(accountId);
  localStorage.setItem(THREADS_KEY, JSON.stringify([...threadAccounts]));
  renderList();
}

el('#btn-threads').addEventListener('click', () => {
  if (!currentAccount) return;
  const on = !threadAccounts.has(currentAccount);
  setThreads(currentAccount, on);
  setStatus(t(on ? 'threads.enabled' : 'threads.disabled'));
});

// Open/close a conversation (capture: before the row's own click selects the mail)
el('#mail-list').addEventListener(
  'click',
  (e) => {
    const id = (e.target as HTMLElement).closest<HTMLElement>('[data-thread-toggle]')?.dataset.threadToggle;
    if (!id) return;
    e.stopPropagation();
    if (expandedThreads.has(id)) expandedThreads.delete(id);
    else expandedThreads.add(id);
    renderList();
  },
  true,
);

// One row of the mail list. thread: head of a conversation (count, open/closed); child: an older mail in it
function mailRowHtml(m: MailSummary, o: { showTo: boolean; listFolder: string; animateNew: boolean; thread?: { id: string; n: number; open: boolean; unread: boolean }; child?: boolean }): string {
  const { showTo, listFolder, animateNew } = o;
  const key = mailKey(m);
  const color = colorOf(m.accountId);
  const accName = accLabel(accountOf(m.accountId)).toUpperCase();
  const otherFolder = m.folder !== listFolder || !currentAccount ? ` · ${folderLabel(m.accountId, m.folder).toUpperCase()}` : '';
  const who = showTo ? t('mail.toName', { name: m.toName || '–' }) : m.from || m.fromAddress || t('mail.unknown');
  const prio = m.priority === 'high' ? `<span class="prio high" title="${esc(t('prio.high'))}">!</span>` : m.priority === 'low' ? `<span class="prio low" title="${esc(t('prio.low'))}">↓</span>` : '';
  const isNew = animateNew && !listKeysBefore.has(key);
  const lbls = labelsOf(m);
  const unread = !m.seen;
  const threadBtn = o.thread
    ? `<span class="thread-n${o.thread.open ? ' open' : ''}${o.thread.unread ? ' has-unread' : ''}" data-thread-toggle="${esc(o.thread.id)}" role="button" aria-expanded="${o.thread.open}" title="${esc(t(o.thread.open ? 'threads.collapse' : 'threads.expand'))}">${svgIco('<path d="m9 6 6 6-6 6"/>', 11)}${o.thread.n}</span>`
    : '';
  return `<button class="mail${unread ? ' unread' : ''}${o.child ? ' thread-child' : ''}${o.thread?.open ? ' thread-open' : ''}${selected.has(key) ? ' selected' : ''}${isNew ? ' entering' : ''}" data-key="${esc(key)}" draggable="true">
    ${showTo ? avatarHtml('', m.toName || '?', 'avatar m-av') : avatarHtml(m.fromAddress, m.from, 'avatar m-av')}
    <span class="m-body">
      <span class="row">
        <span class="from">${esc(who)}</span>${threadBtn}
        ${!showTo && isExternal(m.fromAddress) ? `<span class="ext-tag sm" title="${esc(t('ext.banner'))}">${esc(t('ext.tag'))}</span>` : ''}${prio}${m.hasAttachments ? `<span class="clip" title="${esc(t('mail.attachmentTag'))}">${svgIco('<path d="m21 12-8.5 8.5a5 5 0 0 1-7-7L14 5a3.3 3.3 0 0 1 4.7 4.7l-8.5 8.5a1.7 1.7 0 0 1-2.4-2.4L15.5 8"/>', 12)}</span>` : ''}
        ${m.answered ? `<span class="ans" title="${esc(t('mail.answered'))}">${svgIco('<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>', 12)}</span>` : ''}${m.forwarded ? `<span class="ans" title="${esc(t('mail.forwarded'))}">${svgIco('<path d="m15 14 5-5-5-5"/><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13"/>', 12)}</span>` : ''}
        <span class="time">${isSearchView() ? fmtWithYear(m.date) : fmtShort(m.date)}</span>
        <span class="star${m.flagged ? ' on' : ''}" data-star role="button" title="${esc(t(m.flagged ? 'mail.unflag' : 'mail.flag'))}">${m.flagged ? '★' : '☆'}</span>
      </span>
      <span class="subject">${unread ? '<span class="new-dot"></span>' : ''}${esc(m.subject || t('mail.noSubject'))}</span>
      <span class="acc-row-line"><span class="acc" style="color:${color}">${esc(accName)}${esc(otherFolder)}</span>${lbls.length ? `<span class="lbls">${labelPills(lbls)}</span>` : ''}</span>
    </span>
  </button>`;
}

const isSearchView = () => el('.app').dataset.view === 'search';

function renderList(): void {
  // used by the mail view and the search page
  const searchPage = isSearchView();
  if (outboxView && !searchPage) return renderOutbox();
  const q = searchPage ? el<HTMLInputElement>('#search').value.trim().toLowerCase() : '';
  // quick filter, local only
  const qf = searchPage ? '' : el<HTMLInputElement>('#quick-filter').value.trim().toLowerCase();
  if (searchPage) renderSearchSide(q);
  if (searchPage && q.length < 2) {
    paintSearchYears(new Map());
    shownKeys = [];
    el('#mail-list').innerHTML = `<div class="list-empty">${esc(t('search.enterTerm'))}</div>`;
    return;
  }
  let shown = searchPage ? (searchResults ?? []) : qf ? mails.filter((m) => `${m.from} ${m.fromAddress} ${m.toName ?? ''} ${m.subject}`.toLowerCase().includes(qf)) : mails;
  // quick filter: plus what the search of the whole folder found (also in the text, also older mails)
  const folderBusy = !searchPage && qf.length >= 2 && folderSearching;
  if (!searchPage && qf.length >= 2 && folderHitsKey === folderSearchKey(qf) && folderHits.length) {
    const have = new Set(shown.map(mailKey));
    shown = [...shown, ...folderHits.filter((m) => !have.has(mailKey(m)))].sort((a, b) => b.date.localeCompare(a.date));
  }
  if (listFilter === 'unread') shown = shown.filter((m) => !m.seen);
  else if (listFilter === 'attach') shown = shown.filter((m) => m.hasAttachments);
  else if (listFilter === 'flagged') shown = shown.filter((m) => m.flagged);
  if (labelFilter) shown = shown.filter((m) => (mailLabels[labelKey(m)] ?? []).includes(labelFilter!));
  const ctxNow = `${searchPage ? `search:${searchAccount}` : scopeKey()}|${currentFolder}|${q}|${qf}|${listFilter}|${labelFilter}`;
  const animateNew = ctxNow === listContext && listKeysBefore.size > 0 && !reduceMotion();
  listContext = ctxNow;
  // In Sent/Drafts the recipient matters, not yourself
  const use = currentAccount ? folderInfo(currentAccount, currentFolder)?.specialUse : '';
  const showTo = use === '\\Sent' || use === '\\Drafts';
  const listFolder = currentAccount ? currentFolder : 'INBOX';

  // Search also finds appointments and contacts (not with the mail-only filters)
  const others = !!q && listFilter === 'all' && !labelFilter;
  let evs = others ? eventHits : [];
  const cts = others ? contactHits : [];
  let tks = others ? taskHits : [];
  let fds = others ? feedHits : [];
  // Years of the hits as tags in the sidebar; one chosen: only that year (contacts have no date and stay)
  if (searchPage && q) {
    const inKind = (k: SearchKind) => searchKind === 'all' || searchKind === k;
    const years = new Map<number, number>();
    const add = (y: number) => Number.isFinite(y) && years.set(y, (years.get(y) ?? 0) + 1);
    if (inKind('mail')) shown.forEach((m) => add(mailYear(m)));
    if (inKind('event')) evs.forEach((e) => add(eventYear(e)));
    if (inKind('task')) tks.forEach((x) => add(taskYear(x)));
    if (inKind('feed')) fds.forEach((i) => add(feedYear(i)));
    paintSearchYears(years);
    if (searchYear !== null) {
      const y = searchYear;
      shown = shown.filter((m) => mailYear(m) === y);
      evs = evs.filter((e) => eventYear(e) === y);
      tks = tks.filter((x) => taskYear(x) === y);
      fds = fds.filter((i) => feedYear(i) === y);
    }
  }
  // counts only once the search is finished – the interim numbers would jump around
  const phase = q ? searchPhase : 'idle';
  const busy = phase !== 'idle';
  const typing = phase === 'typing';
  if (searchPage) paintSearchCounts({ mail: busy ? null : shown.length, event: typing ? null : evs.length, contact: typing ? null : cts.length, task: typing ? null : tks.length, feed: typing ? null : fds.length });
  if (q && searchKind !== 'all' && searchKind !== 'mail') shown = [];
  const progressRow = (text: string) => `<div class="search-progress" role="status"><span class="search-spin"></span>${esc(text)}</div>`;
  // first the fast hits; the mails from the server are added below them later
  const mailKind = searchKind === 'all' || searchKind === 'mail';
  const serverRow =
    phase === 'server' && mailKind
      ? progressRow(t('search.runningServer'))
      : searchPage && q && phase === 'idle' && searchMore && mailKind
        ? `<button type="button" class="hit-more search-server" data-search-server>${esc(t('search.onServer'))}</button>`
        : '';
  const extraHtml = (typing ? progressRow(t('search.runningAll')) : '') + (folderBusy ? progressRow(t('mail.searchingFolder')) : '') + (q ? searchHitsHtml(evs, cts, tks, fds, shown.length) : '') + serverRow;
  // Conversations: only in normal folders, not while searching or in filtered/virtual views
  let rows = !q && !qf && !inVirtual() ? buildThreads(shown) : shown;
  // many hits: drawn in steps, more follow while scrolling down
  const hiddenHits = searchPage ? Math.max(0, rows.length - searchShown) : 0;
  if (hiddenHits) rows = rows.slice(0, searchShown);
  closedThreads.clear(); // filled again while the rows are drawn
  const rowOpts = { showTo, listFolder, animateNew };
  shownKeys = rows.flatMap((row) => (isThread(row) ? (expandedThreads.has(row.id) ? row.mails : [row.mails[0]]) : [row]).map(mailKey));
  paintThreadToggle();
  if (!accounts.length && !extraHtml && !searchPage) {
    el('#mail-list').innerHTML = `<div class="list-empty">${esc(t('mail.noAccount'))}<br><button class="btn ghost" data-action="add-account">${esc(t('settings.addMailAccount'))}</button></div>`;
    return;
  }
  const qfRaw = searchPage ? '' : el<HTMLInputElement>('#quick-filter').value;
  el('#mail-list').innerHTML =
    extraHtml +
    (rows
      .map((row) => (isThread(row) ? threadRowsHtml(row, rowOpts) : mailRowHtml(row, rowOpts)))
      .join('') + (hiddenHits ? `<div class="list-more">${esc(t('search.moreHits', { n: hiddenHits }))}</div>` : '') + (qf && rows.length ? searchElsewhereHtml(qfRaw, true) : '') || (extraHtml || busy ? '' : qf ? searchElsewhereHtml(qfRaw, false) : `<div class="list-empty">${esc(q ? t('mail.noHits') : listFilter !== 'all' || labelFilter ? t('mail.noFiltered') : emptyGroup() ? t('groups.noAccounts') : t('mail.folderEmpty'))}</div>`));
  listKeysBefore = new Set(shownKeys);
  if (typeof renderLabelSidebar === 'function') renderLabelSidebar();
}

// Right-click on a folder: all read; trash / spam as a whole
const folderMenu = document.createElement('div');
folderMenu.className = 'ctx-menu';
folderMenu.setAttribute('role', 'menu');
folderMenu.hidden = true;
document.body.appendChild(folderMenu);
let folderMenuAcc = '';
let folderMenuAt = { x: 0, y: 0 };
let folderMenuPath = '';

el('#account-list').addEventListener('contextmenu', (e) => {
  const accRow = (e.target as HTMLElement).closest<HTMLElement>('.acc-row[data-account]');
  const row = (e.target as HTMLElement).closest<HTMLElement>('.folder[data-folder]');
  const accId = (row ?? accRow)?.dataset.account;
  if (!accId || (!row && !accRow)) return;
  const imap = accountOf(accId)?.protocol !== 'pop3';
  if (!row && !imap) return;
  e.preventDefault();
  folderMenuAcc = accId;
  folderMenuAt = { x: e.clientX, y: e.clientY };
  const fItem = (act: string, ico: string, label: string, cls = '') => `<button type="button" role="menuitem" class="${cls}" data-folder-act="${act}">${ico}<span>${esc(label)}</span></button>`;
  const NEW_FOLDER_ICO = svgIco('<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/><path d="M12 11v5M9.5 13.5h5"/>');
  if (!row) {
    // account row: a new folder at the top level
    folderMenuPath = '';
    folderMenu.innerHTML = fItem('newFolder', NEW_FOLDER_ICO, t('folder.new'));
  } else {
    const use = folderInfo(accId, row.dataset.folder!)?.specialUse;
    folderMenuPath = row.dataset.folder!;
    const own = imap && folderMenuPath.toUpperCase() !== 'INBOX' && !use; // INBOX and special folders stay as they are
    folderMenu.innerHTML =
      fItem('allRead', ACT_ICONS.read, t('folder.markAllRead')) +
      fItem('importEml', svgIco('<path d="M12 15V3"/><path d="m7 8 5-5 5 5"/><path d="M5 21h14"/>'), t('emlio.importMenu')) +
      (imap ? `<hr>${fItem('newSub', NEW_FOLDER_ICO, t('folder.newSub'))}` : '') +
      (own ? fItem('rename', svgIco('<path d="M4 20h4L19 9l-4-4L4 16z"/>'), t('folder.rename')) + fItem('delete', ACT_ICONS.trash, t('folder.delete'), 'danger') : '') +
      (use === '\\Trash'
      ? `<hr><button type="button" role="menuitem" class="danger" data-folder-act="emptyTrash">${ACT_ICONS.trash}<span>${esc(t('folder.emptyTrash'))}</span></button>`
      : use === '\\Junk'
        ? `<hr><button type="button" role="menuitem" data-folder-act="junkToTrash">${ACT_ICONS.trash}<span>${esc(t('folder.junkToTrash'))}</span></button>`
        : '');
  }
  folderMenu.hidden = false;
  const r = folderMenu.getBoundingClientRect();
  folderMenu.style.left = `${Math.min(e.clientX, innerWidth - r.width - 6)}px`;
  folderMenu.style.top = `${Math.min(e.clientY, innerHeight - r.height - 6)}px`;
});
document.addEventListener('mousedown', (e) => {
  if (!folderMenu.contains(e.target as Node)) folderMenu.hidden = true;
});
document.addEventListener('scroll', () => (folderMenu.hidden = true), true); // e.g. the sidebar

// Folder name: a small field where the menu was (Enter saves, Esc cancels)
function askFolderName(title: string, value: string, at: { x: number; y: number }): Promise<string | null> {
  return new Promise((resolve) => {
    const box = document.createElement('div');
    box.className = 'ctx-menu name-pick';
    box.innerHTML = `<div class="ctx-head">${esc(title.toUpperCase())}</div><input type="text" maxlength="100" spellcheck="false" autocomplete="off" aria-label="${esc(title)}">`;
    document.body.appendChild(box);
    const input = box.querySelector('input')!;
    input.value = value;
    const r = box.getBoundingClientRect();
    box.style.left = `${Math.max(6, Math.min(at.x, innerWidth - r.width - 6))}px`;
    box.style.top = `${Math.max(6, Math.min(at.y, innerHeight - r.height - 6))}px`;
    input.focus();
    input.select();
    let done = false;
    const finish = (v: string | null) => {
      if (done) return;
      done = true;
      box.remove();
      document.removeEventListener('mousedown', outside, true);
      resolve(v && v.trim() ? v.trim() : null);
    };
    const outside = (e: MouseEvent) => !box.contains(e.target as Node) && finish(null);
    document.addEventListener('mousedown', outside, true);
    input.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') finish(input.value);
      else if (e.key === 'Escape') finish(null);
    });
  });
}

async function folderCreate(accountId: string, parent: string, at: { x: number; y: number }): Promise<void> {
  const name = await askFolderName(t(parent ? 'folder.newSub' : 'folder.new'), '', at);
  if (!name) return;
  setStatus(t('status.updating'));
  try {
    await window.api.folders.create(accountId, parent, name);
    expandedAccs.add(accountId);
    await loadFolders(accountId);
    renderAccounts();
    setStatus(t('folder.created', { name }));
  } catch (err) {
    setStatus(errMsg(err));
  }
}

async function folderRename(accountId: string, path: string, at: { x: number; y: number }): Promise<void> {
  const f = folderInfo(accountId, path);
  const name = await askFolderName(t('folder.rename'), f?.name ?? path, at);
  if (!name || name === f?.name) return;
  setStatus(t('status.updating'));
  try {
    const to = await window.api.folders.rename(accountId, path, name);
    // the open folder (or one inside it) was renamed: follow it
    if (currentAccount === accountId && currentFolder === path) currentFolder = to;
    else if (currentAccount === accountId && currentFolder.startsWith(path) && currentFolder !== path) currentFolder = 'INBOX';
    await loadFolders(accountId);
    renderAccounts();
    if (currentAccount === accountId) void loadMails();
    setStatus(t('folder.renamed', { name }));
  } catch (err) {
    setStatus(errMsg(err));
  }
}

async function folderDelete(accountId: string, path: string): Promise<void> {
  const name = folderLabel(accountId, path);
  const n = await window.api.folders.count(accountId, path);
  if (!confirm(n > 0 ? t('folder.deleteConfirm', { name, n }) : t('folder.deleteEmptyConfirm', { name }))) return;
  setStatus(t('status.updating'));
  try {
    await window.api.folders.remove(accountId, path);
    if (currentAccount === accountId && currentFolder === path) {
      currentFolder = 'INBOX';
      clearReader();
      void loadMails();
    }
    await loadFolders(accountId);
    renderAccounts();
    setStatus(t('folder.deleted', { name }));
  } catch (err) {
    setStatus(errMsg(err));
  }
}

// No question: marking read can be undone mail by mail
async function markFolderRead(accountId: string, folder: string): Promise<void> {
  setStatus(t('status.updating'));
  try {
    const n = await window.api.markFolderSeen(accountId, folder);
    // the open list shows it right away
    for (const m of mails) if (m.accountId === accountId && m.folder === folder) m.seen = true;
    if (folder === 'INBOX') inboxUnread.set(accountId, 0);
    renderList();
    updateCounts();
    loadFolders(accountId);
    setStatus(n ? t('folder.markedRead', { n }) : t('folder.noneUnread'));
  } catch (err) {
    setStatus(errMsg(err));
  }
}

folderMenu.addEventListener('click', async (e) => {
  const act = (e.target as HTMLElement).closest<HTMLElement>('[data-folder-act]')?.dataset.folderAct as 'allRead' | 'emptyTrash' | 'junkToTrash' | 'newFolder' | 'newSub' | 'rename' | 'delete' | 'importEml' | undefined;
  const acc = accountOf(folderMenuAcc);
  folderMenu.hidden = true;
  if (!act || !acc) return;
  if (act === 'allRead') return void markFolderRead(acc.id, folderMenuPath);
  if (act === 'importEml') return void openEmlio('import', [], { accountId: acc.id, folder: folderMenuPath });
  if (act === 'newFolder' || act === 'newSub') return void folderCreate(acc.id, act === 'newSub' ? folderMenuPath : '', folderMenuAt);
  if (act === 'rename') return void folderRename(acc.id, folderMenuPath, folderMenuAt);
  if (act === 'delete') return void folderDelete(acc.id, folderMenuPath);
  if (!confirm(t(act === 'emptyTrash' ? 'folder.emptyTrashConfirm' : 'folder.junkToTrashConfirm', { email: acc.email }))) return;
  setStatus(t('status.updating'));
  try {
    const done = act === 'emptyTrash' ? await window.api.emptyTrash(acc.id) : await window.api.junkToTrash(acc.id);
    setStatus(done ? t(act === 'emptyTrash' ? 'folder.trashEmptied' : 'folder.junkMoved', { n: done }) : t('folder.alreadyEmpty'));
    // the open folder was affected → reload the list
    const openUse = currentAccount === acc.id ? folderInfo(acc.id, currentFolder)?.specialUse : '';
    if (openUse === '\\Trash' || openUse === '\\Junk') {
      clearReader();
      await loadMails();
    }
    loadFolders(acc.id);
  } catch (err) {
    setStatus(errMsg(err));
  }
});

// Reading pane
function clearReader(text = t('mail.noneSelected')): void {
  clearTimeout(readTimer);
  currentMsg = null;
  selectedKey = '';
  selected.clear();
  el('#reader').innerHTML = `<div class="empty">${esc(text)}</div>`;
}

function setSeenLocal(key: string): void {
  adjustUnread([summaryOf(key)], true);
  for (const m of [summaryOf(key), ...mails, ...flaggedMails, ...(searchResults ?? [])]) if (m && mailKey(m) === key) m.seen = true;
}

// Still the same mail on screen → mark read quietly (no status message)
async function markReadAfterDelay(key: string): Promise<void> {
  if (selectedKey !== key || summaryOf(key)?.seen !== false) return;
  setSeenLocal(key);
  renderList();
  updateCounts();
  const { accountId, folder, uid } = parseKey(key);
  try {
    await window.api.setSeen(accountId, folder, [uid], true);
    if (folderCache.has(accountId)) loadFolders(accountId);
  } catch {
    /* offline – stays read locally, the next sync corrects it */
  }
}

async function openMail(key: string, loadImages = false): Promise<void> {
  const { accountId, folder, uid } = parseKey(key);
  selectedKey = key;
  selected = new Set([key]);
  anchorKey = key;

  // Read: at once, after a few seconds on this mail, or only by hand
  clearTimeout(readTimer);
  const unread = summaryOf(key)?.seen === false;
  if (unread && readDelay === 0) setSeenLocal(key);
  else if (unread && readDelay > 0) readTimer = window.setTimeout(() => markReadAfterDelay(key), readDelay * 1000);
  renderList();
  updateCounts();

  const reader = el('#reader');
  if (!loadImages) reader.innerHTML = `<div class="empty">${esc(t('status.loading'))}</div>`;

  let msg: MailDetail;
  try {
    msg = await window.api.getMail(accountId, folder, uid, loadImages, readDelay === 0);
  } catch (e) {
    if (selectedKey === key) reader.innerHTML = `<div class="empty">${esc(errMsg(e))}</div>`;
    return;
  }
  if (selectedKey !== key) return; // another mail selected in the meantime
  currentMsg = { ...msg, folder };

  // Archive only if the account has an archive folder (move: drag the mail onto a folder)
  if (!folderCache.has(accountId)) await loadFolders(accountId);
  const isArchive = folderInfo(accountId, folder)?.specialUse === '\\Archive';
  const hasArchive = (folderCache.get(accountId) ?? []).some((f) => f.specialUse === '\\Archive');
  const inTrash = folderInfo(accountId, folder)?.specialUse === '\\Trash';
  const inJunk = folderInfo(accountId, folder)?.specialUse === '\\Junk';
  const hasJunk = (folderCache.get(accountId) ?? []).some((f) => f.specialUse === '\\Junk');
  const flagged = !!summaryOf(key)?.flagged;
  const acc = accountOf(accountId);

  reader.innerHTML = `
    <div class="reader-actions">
      ${replyButtonsHtml()}
      <span class="spacer"></span>
      <button class="icon-btn sm star-btn${flagged ? ' on' : ''}" data-action="flag" aria-pressed="${flagged}" aria-label="${esc(t(flagged ? 'mail.unflag' : 'mail.flag'))}" title="${esc(t(flagged ? 'mail.unflag' : 'mail.flag'))}">${flagged ? '★' : '☆'}</button>
      <button class="icon-btn sm" data-action="source" aria-label="${esc(t('mail.source'))}" title="${esc(t('mail.sourceTip'))}">${ACT_ICONS.source}</button>
      <button class="icon-btn sm" data-action="print" aria-label="${esc(t('print.button'))}" title="${esc(t('print.buttonTip'))}">${ACT_ICONS.print}</button>
      <button class="icon-btn sm" data-action="window" aria-label="${esc(t('mail.openWindow'))}" title="${esc(t('mail.openWindow'))}">${ACT_ICONS.window}</button>
      <button class="icon-btn sm" data-action="unread" aria-label="${esc(t('mail.markUnread'))}" title="${esc(t('mail.markUnread'))}">${ACT_ICONS.unread}</button>
      ${inJunk ? `<button class="icon-btn sm" data-action="notspam" aria-label="${esc(t('mail.notSpam'))}" title="${esc(t('mail.notSpam'))}">${ACT_ICONS.notSpam}</button>` : hasJunk ? `<button class="icon-btn sm" data-action="spam" aria-label="${esc(t('mail.spam'))}" title="${esc(t('mail.spam'))}">${ACT_ICONS.spam}</button>` : ''}
      <button class="icon-btn sm" data-action="move" aria-label="${esc(t('move.title'))}" title="${esc(t('move.titleTip'))}">${ACT_ICONS.move}</button>
      ${hasArchive && !isArchive ? `<button class="icon-btn sm" data-action="archive" aria-label="${esc(t('mail.archive'))}" title="${esc(t('mail.archive'))}">${icon('\\Archive')}</button>` : ''}
      <button class="icon-btn sm danger" data-action="delete" aria-label="${esc(t(inTrash ? 'mail.deleteForever' : 'mail.delete'))}" title="${esc(t(inTrash ? 'mail.deleteForever' : 'mail.deleteTip'))}">${icon('\\Trash')}</button>
    </div>
    ${metaHtml(msg, `${accLabel(acc).toUpperCase()} · ${folderLabel(accountId, folder).toUpperCase()}`, colorOf(accountId), labelPills(labelsOf({ ...msg, folder })))}
    ${inviteCardHtml(currentMsg)}
    <div id="body"></div>
    ${attachmentsHtml(msg)}`;

  mountMailBody(el('#body'), msg, () => openMail(key, true));
  void fillAnswered(reader, msg, summaryOf(key));
  fillInviteCalendars();
}

// Print the open mail (button in the reader, Ctrl+P)
function printCurrentMail(): void {
  const m = currentMsg;
  if (!m) return;
  printMail(bodyMsg && mailKey(bodyMsg) === mailKey(m) ? { ...bodyMsg, folder: m.folder } : m, `${accLabel(accountOf(m.accountId)).toUpperCase()} · ${folderLabel(m.accountId, m.folder).toUpperCase()}`, setStatus);
}

// Overview (button in the title bar, Ctrl+Shift+P): the calendar week as a list, the task list, the contacts
const OVERVIEW_VIEWS = new Set(['cal', 'tasks', 'contacts']);
function printOverview(): void {
  const view = el('.app').dataset.view;
  if (view === 'cal') printWeek();
  else if (view === 'tasks') printTaskOverview();
  else if (view === 'contacts') printContactOverview();
}
el('#btn-print-overview').addEventListener('click', printOverview);
document.addEventListener('viewchange', (e) => {
  el('#btn-print-overview').hidden = !OVERVIEW_VIEWS.has((e as CustomEvent<string>).detail);
});

// Ctrl+P: whatever is open – an event being edited, else the mail, task or feed article of the view
// (the calendar has nothing single open: its week). Ctrl+Shift+P: the overview.
document.addEventListener('keydown', (e) => {
  if (!(e.ctrlKey || e.metaKey) || e.altKey || e.key.toLowerCase() !== 'p') return;
  e.preventDefault();
  if (!e.shiftKey && el<HTMLDialogElement>('#dlg-event').open) return printOpenEvent();
  if (document.querySelector('dialog[open]')) return; // another dialog in front
  const view = el('.app').dataset.view;
  if (e.shiftKey || view === 'cal') printOverview();
  else if (view === 'mail' || view === 'search') printCurrentMail();
  else if (view === 'tasks') printSelectedTask();
  else if (view === 'rss') printRssArticle();
  else if (view === 'contacts') printSelectedContact();
});

// Selection: Ctrl+click single, Shift+click range, Ctrl+A all
function paintSelection(): void {
  // Only toggle classes – no rebuild (would cancel a running drag)
  document.querySelectorAll<HTMLElement>('#mail-list .mail').forEach((r) => r.classList.toggle('selected', selected.has(r.dataset.key!)));
}

function showSelection(): void {
  paintSelection();
  if (selected.size === 1) {
    const [only] = selected;
    if (only !== selectedKey || !currentMsg) openMail(only);
  } else if (selected.size > 1) {
    showMulti();
  } else {
    clearReader();
  }
}

function showMulti(): void {
  currentMsg = null;
  selectedKey = '';
  const n = selected.size;
  el('#reader').innerHTML = `
    <div class="multi">
      <div class="multi-count">${n}</div>
      <h2>${t('mail.multiTitle')}</h2>
      <p class="hint">${esc(t('mail.multiHint'))}</p>
      <div class="multi-actions">
        <button class="btn ghost with-ico" data-action="seen">${ACT_ICONS.read}${esc(t('mail.markRead'))}</button>
        <button class="btn ghost with-ico" data-action="unseen">${ACT_ICONS.unread}${esc(t('mail.markUnread'))}</button>
        <button class="btn ghost" data-action="archive">${icon('\\Archive')} ${esc(t('mail.archive'))}</button>
        <button class="btn ghost danger-text" data-action="delete">${icon('\\Trash')} ${esc(t('mail.delete'))}</button>
        <button class="link" data-action="clear-selection">${esc(t('mail.clearSelection'))}</button>
      </div>
    </div>`;
}

function selectRange(toKey: string): void {
  const a = shownKeys.indexOf(anchorKey);
  const b = shownKeys.indexOf(toKey);
  if (a === -1 || b === -1) {
    selected = new Set([toKey]);
    anchorKey = toKey;
    return;
  }
  const [from, to] = a < b ? [a, b] : [b, a];
  selected = new Set(shownKeys.slice(from, to + 1));
}

// Move / archive / delete (one or more mails)
// Hide rows: delete slides left (red), move/archive slides right
function animateRowsOut(keys: string[], kind: 'delete' | 'move'): Promise<void> {
  const rows = keys.map((k) => document.querySelector<HTMLElement>(`#mail-list [data-key="${CSS.escape(k)}"]`)).filter(Boolean) as HTMLElement[];
  if (!rows.length || reduceMotion()) return Promise.resolve();
  for (const r of rows) {
    r.style.height = `${r.offsetHeight}px`;
    r.getBoundingClientRect(); // remember the start value
    r.classList.add('leaving', kind === 'delete' ? 'leave-left' : 'leave-right');
  }
  return new Promise((res) => setTimeout(res, 280));
}

const isTrash = (accountId: string, folder: string) => folderInfo(accountId, folder)?.specialUse === '\\Trash';

// Undo (Ctrl+Z) for delete and move
interface UndoMove {
  accountId: string;
  from: string;
  to: string;
  uids: number[]; // UIDs in the target folder
}
const undoStack: UndoMove[][] = [];
const UNDO_KEY = window.api.platform === 'darwin' ? '⌘Z' : 'Ctrl+Z';

async function undoRemove(): Promise<void> {
  const step = undoStack.pop();
  if (!step) return;
  const moves = step.filter((m) => m.uids.length);
  if (!moves.length) return void setStatus(t('mail.undoFailed'));
  try {
    for (const m of moves) await window.api.moveMails(m.accountId, m.to, m.uids, m.from);
  } catch (err) {
    setStatus(errMsg(err));
    return;
  }
  const n = moves.reduce((sum, m) => sum + m.uids.length, 0);
  const folder = folderLabel(moves[0].accountId, moves[0].from);
  setStatus(n === 1 ? t('mail.undone', { folder }) : t('mail.undoneN', { n, folder }));
  listContext = ''; // redraw without the fade-in animation
  await loadMails();
  for (const id of new Set(moves.map((m) => m.accountId))) loadFolders(id);
}

async function removeMails(keys: string[], action: 'delete' | 'archive' | { move: string }): Promise<void> {
  if (!keys.length) return;
  // one call per account and folder
  const groups = new Map<string, { accountId: string; folder: string; uids: number[] }>();
  for (const k of keys) {
    const p = parseKey(k);
    const g = groups.get(`${p.accountId}|${p.folder}`) ?? { accountId: p.accountId, folder: p.folder, uids: [] };
    g.uids.push(p.uid);
    groups.set(`${p.accountId}|${p.folder}`, g);
  }
  const n = keys.length;
  if (action === 'delete' && [...groups.values()].some((g) => isTrash(g.accountId, g.folder))) {
    if (!confirm(n === 1 ? t('mail.confirmDeleteForever') : t('mail.confirmDeleteForeverN', { n }))) return;
  }
  const firstIdx = Math.min(...keys.map((k) => shownKeys.indexOf(k)).filter((i) => i >= 0));
  let deletedForever = false;
  const undo: UndoMove[] = [];
  const anim = animateRowsOut(keys, action === 'delete' ? 'delete' : 'move');
  try {
    for (const g of groups.values()) {
      if (action === 'delete') {
        const res = await window.api.deleteMails(g.accountId, g.folder, g.uids);
        if (res.result === 'deleted') deletedForever = true;
        else if (res.target) undo.push({ accountId: g.accountId, from: g.folder, to: res.target, uids: res.uids ?? [] });
      } else {
        const res = await window.api.moveMails(g.accountId, g.folder, g.uids, action === 'archive' ? '\\Archive' : action.move);
        if (res?.target) undo.push({ accountId: g.accountId, from: g.folder, to: res.target, uids: res.uids });
      }
    }
  } catch (err) {
    if (undo.length) undoStack.push(undo);
    setStatus(errMsg(err));
    await anim;
    listContext = ''; // redraw without the fade-in animation
    loadMails(); // fetch the state from the server in case part of it was already done
    return;
  }
  await anim;
  if (undo.length) {
    undoStack.push(undo);
    if (undoStack.length > 20) undoStack.shift();
  }
  const one = n === 1;
  if (action === 'delete') setStatus(deletedForever ? (one ? t('mail.deletedForever') : t('mail.deletedForeverN', { n })) : one ? t('mail.movedToTrash') : t('mail.movedToTrashN', { n }));
  else if (action === 'archive') setStatus(one ? t('mail.archived') : t('mail.archivedN', { n }));
  else {
    const folder = action.move === '\\Junk' ? t('folder.junk') : folderLabel([...groups.values()][0].accountId, action.move);
    setStatus(one ? t('mail.movedTo', { folder }) : t('mail.movedToN', { n, folder }));
  }
  if (undo.length) setStatus(`${el('#status').textContent} ${t('mail.undoHint', { key: UNDO_KEY })}`);

  const gone = new Set(keys);
  mails = mails.filter((m) => !gone.has(mailKey(m)));
  olderMails = olderMails.filter((m) => !gone.has(mailKey(m)));
  folderHits = folderHits.filter((m) => !gone.has(mailKey(m)));
  if (searchResults) searchResults = searchResults.filter((m) => !gone.has(mailKey(m)));
  clearReader();
  renderList();
  updateCounts();
  // Continue: the mail that now sits where the first removed one was
  const next = Number.isFinite(firstIdx) ? shownKeys[Math.min(firstIdx, shownKeys.length - 1)] : undefined;
  if (next) openMail(next);
  for (const id of new Set([...groups.values()].map((g) => g.accountId))) loadFolders(id); // update counts
}

document.addEventListener('keydown', (e) => {
  if (document.querySelector('dialog[open]') || !['mail', 'search'].includes(el('.app').dataset.view!)) return;
  const tgt = e.target as HTMLElement;
  if (tgt.closest('input, textarea, select, [contenteditable="true"]')) return;
  if (e.key === 'Delete' && selected.size) {
    e.preventDefault();
    removeMails([...selected], 'delete');
  } else if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z' && undoStack.length) {
    e.preventDefault();
    void undoRemove();
  } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a' && shownKeys.length) {
    e.preventDefault();
    selected = new Set(shownKeys);
    anchorKey = shownKeys[0];
    showSelection();
  } else if (e.key === 'Escape' && selected.size > 1) {
    clearReader();
    paintSelection();
  }
});

// Drag & drop: drag mails onto a folder
let dragKeys: string[] = [];

el('#mail-list').addEventListener('dragstart', (e) => {
  const row = (e.target as HTMLElement).closest<HTMLElement>('[data-key]');
  if (!row || !e.dataTransfer) return;
  const key = row.dataset.key!;
  if (!selected.has(key)) {
    selected = new Set([key]);
    anchorKey = key;
    paintSelection();
  }
  dragKeys = [...new Set([...selected].flatMap((k) => closedThreads.get(k) ?? [k]))];
  e.dataTransfer.effectAllowed = 'move';
  e.dataTransfer.setData('application/x-agenoras', JSON.stringify(dragKeys));
  // drag image: "3 messages" or the subject
  const ghost = document.createElement('div');
  ghost.className = 'drag-ghost';
  const subject = summaryOf(dragKeys[0])?.subject || t('mail.noSubject');
  ghost.textContent = dragKeys.length === 1 ? subject : t('mail.dragCount', { n: dragKeys.length });
  document.body.appendChild(ghost);
  e.dataTransfer.setDragImage(ghost, -12, -12);
  setTimeout(() => ghost.remove(), 0);
  document.querySelectorAll<HTMLElement>('#mail-list .mail.selected').forEach((r) => r.classList.add('dragging'));
});

el('#mail-list').addEventListener('dragend', () => {
  dragKeys = [];
  document.querySelectorAll('.dragging').forEach((r) => r.classList.remove('dragging'));
  document.querySelectorAll('.drop-target').forEach((r) => r.classList.remove('drop-target'));
  if (selected.size === 1) showSelection(); // dragged but not dropped → show the mail
});

// Valid target: folder (or inbox) of the same account, not the folder the mails come from
function dropTarget(e: DragEvent): { el: HTMLElement; accountId: string; folder: string } | null {
  if (!dragKeys.length) return null;
  const tgt = (e.target as HTMLElement).closest<HTMLElement>('#account-list .folder, #account-list .acc-row');
  if (!tgt?.dataset.account) return null;
  const accountId = tgt.dataset.account;
  const folder = tgt.dataset.folder ?? 'INBOX';
  const keys = dragKeys.map(parseKey);
  if (!keys.every((k) => k.accountId === accountId) || keys.every((k) => k.folder === folder)) return null;
  return { el: tgt, accountId, folder };
}

el('#account-list').addEventListener('dragover', (e) => {
  const target = dropTarget(e);
  document.querySelectorAll('.drop-target').forEach((r) => r !== target?.el && r.classList.remove('drop-target'));
  if (!target) return;
  e.preventDefault();
  e.dataTransfer!.dropEffect = 'move';
  target.el.classList.add('drop-target');
});

el('#account-list').addEventListener('dragleave', (e) => {
  if (!el('#account-list').contains(e.relatedTarget as Node)) document.querySelectorAll('.drop-target').forEach((r) => r.classList.remove('drop-target'));
});

el('#account-list').addEventListener('drop', (e) => {
  const target = dropTarget(e);
  if (!target) return;
  e.preventDefault();
  const keys = dragKeys.filter((k) => parseKey(k).folder !== target.folder);
  dragKeys = [];
  target.el.classList.remove('drop-target');
  target.el.classList.add('drop-hit');
  setTimeout(() => target.el.classList.remove('drop-hit'), 600);
  removeMails(keys, { move: target.folder });
});

// Account dialog
const dlg = el<HTMLDialogElement>('#dlg-add');
const form = el<HTMLFormElement>('#form-add');
const field = (name: string) => form.elements.namedItem(name) as HTMLInputElement;

let editingAccountId: string | null = null; // set = edit account
const ACC_COLORS = ['#2BA89F', '#7FA6CF', '#E0574B', '#E0A458', '#B48EAD', '#4DB37A', '#D9C35B', '#969993'];
let accColor = ACC_COLORS[0];

function paintAccColors(): void {
  const custom = !ACC_COLORS.includes(accColor);
  el('#acc-colors').innerHTML =
    ACC_COLORS.map(
      (c) => `<button type="button" role="radio" aria-checked="${c === accColor}" class="swatch${c === accColor ? ' on' : ''}" data-acc-color="${c}" style="background:${c}" aria-label="${c}"></button>`,
    ).join('') +
    `<label class="swatch custom${custom ? ' on' : ''}" style="background:${accColor}" title="${esc(t('account.customColor'))}">+<input type="color" id="acc-color-custom" value="${accColor}" aria-label="${esc(t('account.customColor'))}"></label>`;
}

el('#acc-colors').addEventListener('click', (e) => {
  const c = (e.target as HTMLElement).closest<HTMLElement>('[data-acc-color]')?.dataset.accColor;
  if (!c) return;
  accColor = c;
  paintAccColors();
});
el('#acc-colors').addEventListener('change', (e) => {
  const inp = e.target as HTMLInputElement;
  if (inp.id !== 'acc-color-custom') return;
  accColor = inp.value.toUpperCase();
  paintAccColors();
});

function setAccountDialogMode(edit: boolean): void {
  dlg.querySelector('h2')!.innerHTML = t(edit ? 'account.editTitle' : 'account.addTitle');
  field('pass').required = !edit;
  field('pass').placeholder = edit ? t('account.passKeep') : '';
  el('#btn-save').textContent = t(edit ? 'btn.saveConnect' : 'btn.connect');
}

// OAuth (Microsoft, Google): offered only for providers with a client ID
let oauthAvail: ('microsoft' | 'google')[] = [];
let oauthBusy = false;
const OAUTH_LABEL = { microsoft: 'Microsoft', google: 'Google' } as const;
window.api.oauth
  .providers()
  .then((p) => (oauthAvail = p))
  .catch(() => {});

function showOAuth(acc: Account | null): void {
  dlg.classList.toggle('is-oauth', !!acc?.oauth);
  el('#oauth-row').hidden = !!acc || !oauthAvail.length;
  dlg.querySelectorAll<HTMLElement>('[data-oauth]').forEach((b) => (b.hidden = !oauthAvail.includes(b.dataset.oauth as 'microsoft' | 'google')));
  el('#oauth-info').hidden = !acc?.oauth;
  if (acc?.oauth) el('#oauth-info-text').textContent = t('oauth.signedInAs', { provider: OAUTH_LABEL[acc.oauth], email: acc.email });
  el('#add-error').classList.remove('info');
}

// Show the result of a sign-in like a newly connected account
async function oauthDone(acc: Account, renewed: boolean): Promise<void> {
  dlg.close();
  folderCache.delete(acc.id);
  await loadAccounts();
  markActive();
  await loadMails();
  setStatus(t(renewed ? 'account.updated' : 'account.connected', { email: acc.email }));
}

function oauthWaiting(on: boolean): void {
  oauthBusy = on;
  dlg.querySelectorAll<HTMLButtonElement>('[data-oauth], #btn-oauth-reauth, #btn-save').forEach((b) => (b.disabled = on));
  el('#add-error').classList.toggle('info', on);
  el('#add-error').textContent = on ? t('oauth.waiting') : '';
}

dlg.addEventListener('click', async (e) => {
  const tgt = e.target as HTMLElement;
  const provider = tgt.closest<HTMLElement>('[data-oauth]')?.dataset.oauth as 'microsoft' | 'google' | undefined;
  const reauth = tgt.closest('#btn-oauth-reauth');
  if ((!provider && !reauth) || oauthBusy) return;
  let priv: ReturnType<typeof readPrivacyFields> | null = null;
  try {
    if (provider) priv = readPrivacyFields(false);
  } catch (err) {
    el('#add-error').textContent = errMsg(err);
    return;
  }
  oauthWaiting(true);
  try {
    const acc = provider
      ? await window.api.oauth.signIn(provider, { name: field('name').value.trim(), color: accColor, ...(priv?.on ? { pin: priv.pin, autoLockMin: priv.min } : {}) })
      : await window.api.oauth.reauth(editingAccountId!);
    oauthWaiting(false);
    await oauthDone(acc, !!reauth || accounts.some((a) => a.id === acc.id));
  } catch (err) {
    oauthWaiting(false);
    el('#add-error').textContent = errMsg(err);
  }
});

// Closing the dialog stops a sign-in that is still waiting for the browser
dlg.addEventListener('close', () => {
  if (oauthBusy) window.api.oauth.cancel().catch(() => {});
});

function openAddMailAccount(): void {
  editingAccountId = null;
  form.reset();
  showOAuth(null);
  accColor = ACC_COLORS[accounts.length % ACC_COLORS.length];
  paintAccColors();
  fillPrivacyFields(null);
  fillProtocolFields(null);
  setAccountDialogMode(false);
  el('#add-error').textContent = '';
  dlg.showModal();
}

function openEditMailAccount(id: string): void {
  const acc = accountOf(id);
  if (!acc) return;
  editingAccountId = id;
  form.reset();
  showOAuth(acc);
  accColor = acc.color;
  paintAccColors();
  fillPrivacyFields(acc);
  setAccountDialogMode(true);
  field('name').value = acc.name === acc.email ? '' : acc.name;
  field('email').value = acc.email;
  field('host').value = acc.host;
  field('port').value = String(acc.port);
  field('secure').checked = acc.secure;
  field('smtpHost').value = acc.smtpHost;
  field('smtpPort').value = String(acc.smtpPort);
  field('smtpSecure').checked = acc.smtpSecure;
  field('user').value = acc.user;
  fillProtocolFields(acc);
  el('#add-error').textContent = '';
  dlg.showModal();
}
el('#btn-cancel').addEventListener('click', () => dlg.close());

// Private account (PIN) in the account dialog
const AUTOLOCK_CHOICES = [1, 2, 5, 10, 15, 30];
const lockSelect = () => form.elements.namedItem('autoLockMin') as HTMLSelectElement;

function fillPrivacyFields(acc: Account | null): void {
  field('private').checked = !!acc?.private;
  el('#priv-fields').hidden = !acc?.private;
  lockSelect().innerHTML = AUTOLOCK_CHOICES.map((n) => `<option value="${n}">${esc(t('account.autoLockMin', { n }))}</option>`).join('');
  lockSelect().value = String(acc?.autoLockMin ?? 5);
  // already private: empty PIN = keep the current one
  for (const f of ['pin', 'pin2']) field(f).placeholder = acc?.private ? t('account.passKeep') : '';
}

field('private').addEventListener('change', () => {
  el('#priv-fields').hidden = !field('private').checked;
  if (field('private').checked) field('pin').focus();
});

function readPrivacyFields(wasPrivate: boolean): { on: boolean; pin: string; min: number } {
  const on = field('private').checked;
  const pin = field('pin').value.trim();
  const min = Number(lockSelect().value) || 5;
  if (on && (pin || !wasPrivate)) {
    if (!/^\d{4,8}$/.test(pin)) throw new Error(t('err.pinFormat'));
    if (pin !== field('pin2').value.trim()) throw new Error(t('err.pinMismatch'));
  }
  return { on, pin, min };
}

// Incoming mail: IMAP or POP3
const protoSelect = () => form.elements.namedItem('protocol') as HTMLSelectElement;
const isPopForm = () => protoSelect().value === 'pop3';
const POP_DAYS = [0, 7, 14, 30, 90, 365];
const defaultPort = (pop: boolean, secure: boolean) => (pop ? (secure ? 995 : 110) : secure ? 993 : 143);

// Labels, placeholder and POP3 options follow the protocol; a default port is switched along
function syncProtocolUi(switched = false): void {
  const pop = isPopForm();
  el('#host-label').textContent = t(pop ? 'account.popServer' : 'account.imapServer');
  field('host').placeholder = pop ? 'pop.example.com' : 'imap.example.com';
  el('#secure-label').textContent = field('secure').checked ? 'SSL/TLS' : t('account.startTls');
  el('#pop-fields').hidden = !pop;
  el('#offline-fields').hidden = pop; // POP3 keeps everything locally anyway
  (form.elements.namedItem('deleteAfterDays') as HTMLSelectElement).disabled = !field('leaveOnServer').checked;
  if (switched) {
    const port = Number(field('port').value);
    if (!port || [993, 143, 995, 110].includes(port)) field('port').value = String(defaultPort(pop, field('secure').checked));
    const host = field('host').value.trim();
    if (pop && /^imap\./i.test(host)) field('host').value = host.replace(/^imap\./i, 'pop.');
    if (!pop && /^pop3?\./i.test(host)) field('host').value = host.replace(/^pop3?\./i, 'imap.');
  }
}

function fillProtocolFields(acc: Account | null): void {
  protoSelect().value = acc?.protocol === 'pop3' ? 'pop3' : 'imap';
  field('leaveOnServer').checked = acc?.leaveOnServer !== false;
  const days = form.elements.namedItem('deleteAfterDays') as HTMLSelectElement;
  days.innerHTML = POP_DAYS.map((n) => `<option value="${n}">${esc(n ? t('account.afterDays', { n }) : t('account.never'))}</option>`).join('');
  days.value = String(acc?.deleteAfterDays ?? 0);
  // offline period (Settings → offline, per account)
  const off = form.elements.namedItem('offlineDays') as HTMLSelectElement;
  off.innerHTML = [0, 30, 90, 365, 1825, -1].map((d) => `<option value="${d}">${esc(offlineLabel(d))}</option>`).join('');
  off.value = '0';
  offlineFormFor = acc?.id ?? '';
  paintOfflineForm();
  if (acc) void window.api.settings.get().then((s) => (off.value = String(s.offline?.[acc.id] ?? 0)));
  syncProtocolUi();
}

// account being edited (for the offline line); '' = new account
let offlineFormFor = '';
function paintOfflineForm(): void {
  const text = offlineFormFor ? offlineAccText(offlineFormFor) : '';
  const running = offlineNow?.state === 'running' && offlineNow.account === accountOf(offlineFormFor)?.email;
  el('#offline-acc-state').textContent = running ? offlineText(offlineNow) : text;
  el('#btn-offline-now').hidden = !offlineFormFor || (form.elements.namedItem('offlineDays') as HTMLSelectElement).value === '0';
}
el('#btn-offline-now').addEventListener('click', () => void window.api.offline.now());
(form.elements.namedItem('offlineDays') as HTMLSelectElement).addEventListener('change', paintOfflineForm);

// Save the offline period of an account; going back to "newest only" deletes its copy, so ask first
async function saveOfflineDays(id: string): Promise<boolean> {
  const days = Number((form.elements.namedItem('offlineDays') as HTMLSelectElement).value) || 0;
  const s = await window.api.settings.get();
  if ((s.offline?.[id] ?? 0) === days) return true;
  const had = offlineNow?.perAccount?.[id];
  if (!days && had?.mails && !confirm(t('offline.clearConfirm', { size: fmtSize(had.bytes) }))) return false;
  await window.api.settings.savePrefs({ offline: { [id]: days } });
  return true;
}

protoSelect().addEventListener('change', () => syncProtocolUi(true));
field('secure').addEventListener('change', () => syncProtocolUi(true));
field('leaveOnServer').addEventListener('change', () => syncProtocolUi());

field('email').addEventListener('change', () => {
  const email = field('email').value.trim();
  const domain = email.split('@')[1];
  if (!domain) return;
  if (!field('user').value) field('user').value = email;
  if (!field('host').value) field('host').value = `${isPopForm() ? 'pop' : 'imap'}.${domain}`;
  if (!field('smtpHost').value) field('smtpHost').value = `smtp.${domain}`;
});

field('smtpSecure').addEventListener('change', () => {
  field('smtpPort').value = field('smtpSecure').checked ? '465' : '587';
});

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const save = el<HTMLButtonElement>('#btn-save');
  let priv: ReturnType<typeof readPrivacyFields>;
  try {
    priv = readPrivacyFields(!!(editingAccountId && accountOf(editingAccountId)?.private));
  } catch (err) {
    el('#add-error').textContent = errMsg(err);
    return;
  }
  save.disabled = true;
  save.textContent = t('btn.connecting');
  el('#add-error').textContent = '';
  const input = {
    name: field('name').value.trim(),
    email: field('email').value.trim(),
    host: field('host').value.trim(),
    port: Number(field('port').value) || 993,
    secure: field('secure').checked,
    user: field('user').value.trim(),
    smtpHost: field('smtpHost').value.trim(),
    smtpPort: Number(field('smtpPort').value) || 465,
    smtpSecure: field('smtpSecure').checked,
    protocol: protoSelect().value as 'imap' | 'pop3',
    leaveOnServer: field('leaveOnServer').checked,
    deleteAfterDays: Number((form.elements.namedItem('deleteAfterDays') as HTMLSelectElement).value) || 0,
    pass: field('pass').value,
    color: accColor,
    ...(priv.on && !editingAccountId ? { pin: priv.pin, autoLockMin: priv.min } : {}),
  };
  const editing = editingAccountId;
  const old = editing ? accountOf(editing) : undefined;
  // PIN protection on/off/changed: saved on its own (no reconnect)
  if (old && (priv.on !== !!old.private || (priv.on && (priv.pin || priv.min !== old.autoLockMin)))) {
    try {
      await window.api.privacy.set(old.id, priv.on ? priv.pin : null, priv.min);
    } catch (err) {
      el('#add-error').textContent = errMsg(err);
      save.disabled = false;
      save.textContent = t('btn.saveConnect');
      return;
    }
  }
  if (old && !(await saveOfflineDays(old.id))) {
    save.disabled = false;
    save.textContent = t('btn.saveConnect');
    return;
  }
  // Only colour/privacy changed → save without testing and reconnecting
  const sameProtocol = input.protocol === (old?.protocol ?? 'imap') && (input.protocol !== 'pop3' || (input.leaveOnServer === (old?.leaveOnServer !== false) && input.deleteAfterDays === (old?.deleteAfterDays ?? 0)));
  if (old && !input.pass && sameProtocol && (['email', 'host', 'port', 'secure', 'user', 'smtpHost', 'smtpPort', 'smtpSecure'] as const).every((k) => input[k] === old[k]) && (input.name || input.email) === old.name) {
    try {
      await window.api.setAccountColor(old.id, accColor);
      dlg.close();
      await loadAccounts();
      markActive();
      renderList();
      if (currentMsg) openMail(mailKey(currentMsg));
      setStatus(t('account.saved', { email: old.email }));
    } catch (err) {
      el('#add-error').textContent = errMsg(err);
    } finally {
      save.disabled = false;
      save.textContent = t('btn.saveConnect');
    }
    return;
  }
  try {
    const acc = editing ? await window.api.updateAccount(editing, input) : await window.api.addAccount(input);
    dlg.close();
    folderCache.delete(acc.id);
    await loadAccounts();
    if (!editing) {
      currentAccount = null;
      await saveOfflineDays(acc.id).catch(() => {});
    }
    markActive();
    await loadMails();
    if (currentAccount) loadFolders(currentAccount);
    setStatus(t(editing ? 'account.updated' : 'account.connected', { email: acc.email }));
  } catch (err) {
    el('#add-error').textContent = errMsg(err);
  } finally {
    save.disabled = false;
    save.textContent = t(editingAccountId ? 'btn.saveConnect' : 'btn.connect');
  }
});

// Open the compose window: new, reply, forward
// The window itself (editor, recipients, attachments, sending) lives in compose.html / compose.ts.

function openCompose(opts: ComposeOpts = {}): void {
  if (!accounts.length) {
    setStatus(t('mail.addAccountFirst'));
    return;
  }
  const scope = listScope();
  window.api.compose.open({ accountId: (Array.isArray(scope) ? scope[0] : scope) ?? undefined, ...opts });
}

function reply(all: boolean): void {
  if (currentMsg) openCompose(replyOpts(currentMsg, all));
}

function forward(): void {
  if (currentMsg) openCompose(forwardOpts(currentMsg));
}

el('#btn-compose').addEventListener('click', () => openCompose());
readerStatus = setStatus; // right-click menu on attachments (reader.ts)


// The mails an action is for: the selection, else the open mail
const actionKeys = () => (selected.size ? [...selected] : currentMsg ? [mailKey(currentMsg)] : []);

// Move to folder (Ctrl+Shift+V, right-click, button in the reader): type to filter, arrows, Enter moves.
// Like drag & drop only within one account.
const movePick = document.createElement('div');
movePick.className = 'ctx-menu move-pick';
movePick.setAttribute('role', 'dialog');
movePick.hidden = true;
document.body.appendChild(movePick);
let moveKeys: string[] = [];
let moveAccount = '';
let moveIdx = 0;
let moveShown: FolderInfo[] = [];

async function openMovePicker(keys: string[], at?: { x: number; y: number }): Promise<void> {
  if (!keys.length) return;
  const accs = new Set(keys.map((k) => parseKey(k).accountId));
  if (accs.size > 1) return setStatus(t('move.oneAccount'));
  moveAccount = [...accs][0];
  if (!folderCache.has(moveAccount)) await loadFolders(moveAccount);
  moveKeys = keys;
  moveIdx = 0;
  movePick.innerHTML = `<div class="ctx-head">${esc(t('move.title').toUpperCase())}</div>
    <input type="search" class="mp-filter" placeholder="${esc(t('move.filter'))}" aria-label="${esc(t('move.filter'))}" autocomplete="off" spellcheck="false">
    <div class="mp-list" role="listbox"></div>`;
  movePick.hidden = false;
  renderMoveList();
  const r = movePick.getBoundingClientRect();
  const x = at ? at.x : (innerWidth - r.width) / 2;
  const y = at ? at.y : Math.max(60, innerHeight / 5);
  movePick.style.left = `${Math.max(6, Math.min(x, innerWidth - r.width - 6))}px`;
  movePick.style.top = `${Math.max(6, Math.min(y, innerHeight - r.height - 6))}px`;
  movePick.querySelector<HTMLInputElement>('.mp-filter')!.focus();
}

function renderMoveList(): void {
  const q = movePick.querySelector<HTMLInputElement>('.mp-filter')?.value.trim().toLowerCase() ?? '';
  const from = new Set(moveKeys.map((k) => parseKey(k).folder));
  moveShown = (folderCache.get(moveAccount) ?? []).filter(
    (f) => f.selectable && !(from.size === 1 && from.has(f.path)) && (!q || folderLabel(moveAccount, f.path).toLowerCase().includes(q) || f.path.toLowerCase().includes(q)),
  );
  moveIdx = Math.min(moveIdx, Math.max(0, moveShown.length - 1));
  movePick.querySelector('.mp-list')!.innerHTML = moveShown.length
    ? moveShown
        .map(
          (f, i) =>
            `<button type="button" role="option" aria-selected="${i === moveIdx}" class="${i === moveIdx ? 'on' : ''}" data-move-to="${i}" style="padding-left:${10 + (q ? 0 : f.depth * 14)}px">${icon(f.specialUse)}<span>${esc(folderLabel(moveAccount, f.path))}</span></button>`,
        )
        .join('')
    : `<div class="mp-none">${esc(t('move.none'))}</div>`;
  movePick.querySelector('.mp-list .on')?.scrollIntoView({ block: 'nearest' });
}

const hideMovePicker = () => (movePick.hidden = true);

function moveTo(i: number): void {
  const f = moveShown[i];
  hideMovePicker();
  if (!f) return;
  const keys = moveKeys.filter((k) => parseKey(k).folder !== f.path);
  if (keys.length) void removeMails(keys, { move: f.path });
}

movePick.addEventListener('input', () => {
  moveIdx = 0;
  renderMoveList();
});
movePick.addEventListener('keydown', (e) => {
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault();
    if (!moveShown.length) return;
    moveIdx = (moveIdx + (e.key === 'ArrowDown' ? 1 : moveShown.length - 1)) % moveShown.length;
    renderMoveList();
  } else if (e.key === 'Enter') {
    e.preventDefault();
    moveTo(moveIdx);
  } else if (e.key === 'Escape') {
    e.preventDefault();
    e.stopPropagation();
    hideMovePicker();
  }
});
movePick.addEventListener('click', (e) => {
  const i = (e.target as HTMLElement).closest<HTMLElement>('[data-move-to]')?.dataset.moveTo;
  if (i !== undefined) moveTo(Number(i));
});
document.addEventListener('mousedown', (e) => {
  if (!movePick.hidden && !movePick.contains(e.target as Node)) hideMovePicker();
});

// Import / export window: selected emails as .eml files to a folder on the disk; .eml files into a mail folder
const emlioDlg = el<HTMLDialogElement>('#dlg-emlio');
let emlioTab: 'export' | 'import' = 'export';
let emlioKeys: string[] = [];
let emlioDir = '';
let emlioPicked: { path: string; name: string; size: number }[] = [];
let emlioBusy = false;
const emlioSay = (text: string, error = false) => {
  el('#emlio-progress').textContent = error ? '' : text;
  el('#emlio-error').textContent = error ? text : '';
};

function paintEmlio(): void {
  document.querySelectorAll<HTMLElement>('#emlio-tabs [data-emlio-tab]').forEach((b) => {
    const on = b.dataset.emlioTab === emlioTab;
    b.classList.toggle('on', on);
    b.setAttribute('aria-selected', String(on));
  });
  el('#emlio-export').hidden = emlioTab !== 'export';
  el('#emlio-import').hidden = emlioTab !== 'import';
  el('#emlio-export-what').textContent = emlioKeys.length ? t('emlio.exportWhat', { n: emlioKeys.length }) : t('emlio.exportNone');
  el('#emlio-dir').textContent = emlioDir || t('emlio.noDir');
  el('#emlio-files').textContent = emlioPicked.length ? (emlioPicked.length === 1 ? emlioPicked[0].name : t('emlio.filesN', { n: emlioPicked.length })) : t('emlio.noFiles');
  el('#emlio-files').title = emlioPicked.map((f) => f.name).join('\n');
  const go = el<HTMLButtonElement>('#btn-emlio-go');
  go.textContent = t(emlioTab === 'export' ? 'emlio.exportGo' : 'emlio.importGo');
  go.disabled = emlioBusy || (emlioTab === 'export' ? !emlioKeys.length || !emlioDir : !emlioPicked.length || !el<HTMLSelectElement>('#emlio-target').value);
  document.querySelectorAll<HTMLButtonElement>('#form-emlio button:not(#btn-emlio-go)').forEach((b) => (b.disabled = emlioBusy));
}

// Target folders of all accounts (POP3: its local folders). Option value: account id + ":" + encoded path
const emlioValue = (accountId: string, folder: string) => `${accountId}:${encodeURIComponent(folder)}`;
const emlioTarget = (v: string) => ({ accountId: v.slice(0, v.indexOf(':')), folder: decodeURIComponent(v.slice(v.indexOf(':') + 1)) });
async function fillEmlioTargets(pre?: { accountId: string; folder: string }): Promise<void> {
  await Promise.all(accounts.filter((a) => !folderCache.has(a.id)).map((a) => loadFolders(a.id).catch(() => {})));
  const sel = el<HTMLSelectElement>('#emlio-target');
  const keep = pre ? emlioValue(pre.accountId, pre.folder) : sel.value;
  sel.innerHTML = accounts
    .map((a) => `<optgroup label="${esc(accLabel(a))}">${(folderCache.get(a.id) ?? [])
      .filter((f) => f.selectable)
      .map((f) => `<option value="${esc(emlioValue(a.id, f.path))}">${'\u2003'.repeat(f.depth)}${esc(folderLabel(a.id, f.path))}</option>`)
      .join('')}</optgroup>`)
    .join('');
  if (keep && [...sel.options].some((o) => o.value === keep)) sel.value = keep;
  else if (currentAccount && [...sel.options].some((o) => o.value === emlioValue(currentAccount!, currentFolder))) sel.value = emlioValue(currentAccount, currentFolder);
}

async function openEmlio(tab: 'export' | 'import', keys: string[] = [], target?: { accountId: string; folder: string }): Promise<void> {
  emlioTab = tab;
  emlioKeys = keys;
  emlioPicked = [];
  emlioBusy = false;
  emlioSay('');
  await fillEmlioTargets(target);
  paintEmlio();
  emlioDlg.showModal();
}

el('#emlio-tabs').addEventListener('click', (e) => {
  const tab = (e.target as HTMLElement).closest<HTMLElement>('[data-emlio-tab]')?.dataset.emlioTab as 'export' | 'import' | undefined;
  if (!tab || emlioBusy) return;
  emlioTab = tab;
  emlioSay('');
  paintEmlio();
});
el('#emlio-target').addEventListener('change', paintEmlio);
el('#btn-emlio-close').addEventListener('click', () => !emlioBusy && emlioDlg.close());
emlioDlg.addEventListener('cancel', (e) => emlioBusy && e.preventDefault());
el('#btn-emlio-dir').addEventListener('click', async () => {
  const dir = await window.api.emlio.pickDir().catch((err) => (emlioSay(errMsg(err), true), null));
  if (dir) emlioDir = dir;
  paintEmlio();
});
el('#btn-emlio-files').addEventListener('click', async () => {
  const files = await window.api.emlio.pickFiles().catch((err) => (emlioSay(errMsg(err), true), []));
  if (files.length) emlioPicked = files;
  paintEmlio();
});
window.api.emlio.onProgress((done, total) => emlioSay(t(emlioTab === 'export' ? 'emlio.exporting' : 'emlio.importing', { done, total })));

el('#btn-emlio-go').addEventListener('click', async () => {
  if (emlioBusy) return;
  emlioBusy = true;
  emlioSay(t(emlioTab === 'export' ? 'emlio.exporting' : 'emlio.importing', { done: 0, total: emlioTab === 'export' ? emlioKeys.length : emlioPicked.length }));
  paintEmlio();
  try {
    if (emlioTab === 'export') {
      const res = await window.api.emlio.exportMails(emlioKeys.map(parseKey), emlioDir);
      emlioSay(t('emlio.exported', { n: res.written, dir: emlioDir }) + (res.failed.length ? ` ${t('emlio.failedN', { n: res.failed.length, list: res.failed.slice(0, 3).join('; ') })}` : ''), !res.written);
    } else {
      const { accountId, folder } = emlioTarget(el<HTMLSelectElement>('#emlio-target').value);
      const res = await window.api.emlio.importFiles(accountId, folder, emlioPicked.map((f) => f.path));
      emlioSay(t('emlio.imported', { n: res.imported, folder: folderLabel(accountId, folder) }) + (res.failed.length ? ` ${t('emlio.failedN', { n: res.failed.length, list: res.failed.slice(0, 3).join('; ') })}` : ''), !res.imported);
      if (res.imported) {
        emlioPicked = [];
        loadFolders(accountId);
        if (currentAccount === accountId && currentFolder === folder) void loadMails();
      }
    }
  } catch (err) {
    emlioSay(errMsg(err), true);
  } finally {
    emlioBusy = false;
    paintEmlio();
  }
});

// Ctrl+N: new item of the view (email, event, task, contact). In Mail and Search:
// Ctrl+R reply, Ctrl+Shift+R reply all, Ctrl+Shift+F forward, Ctrl+Shift+V move to folder.
// Ctrl+R / Ctrl+Shift+R are always taken here – otherwise the window would reload.
document.addEventListener('keydown', (e) => {
  if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
  const k = e.key.toLowerCase();
  if (!['n', 'r', 'f', 'v', 'u'].includes(k)) return;
  if (k === 'r') e.preventDefault();
  if (document.querySelector('dialog[open]') || !movePick.hidden) return;
  const view = el('.app').dataset.view;
  if (k === 'n' && !e.shiftKey) {
    e.preventDefault();
    const btn = { cal: '#btn-new-event', tasks: '#btn-new-task', contacts: '#btn-new-contact' }[view ?? ''] ?? '#btn-compose';
    el(btn).click();
    return;
  }
  if (view !== 'mail' && view !== 'search') return;
  if (k === 'u' && !e.shiftKey) {
    e.preventDefault();
    if (currentMsg) showSource(currentMsg, setStatus);
    return;
  }
  if (k === 'r') reply(e.shiftKey);
  else if (k === 'f' && e.shiftKey) {
    e.preventDefault();
    forward();
  } else if (k === 'v' && e.shiftKey && !(e.target as HTMLElement).closest('input, textarea, [contenteditable="true"]')) {
    e.preventDefault();
    void openMovePicker(actionKeys());
  }
});

// Reading pane: reply/forward/archive/delete and open/save attachments
el('#reader').addEventListener('click', async (e) => {
  const tgt = e.target as HTMLElement;
  const action = tgt.closest<HTMLElement>('[data-action]')?.dataset.action;
  if (action === 'reply') return reply(false);
  if (action === 'replyAll') return reply(true);
  if (action === 'forward') return forward();
  if (action === 'print') return printCurrentMail();
  if (action === 'source' && currentMsg) return showSource(currentMsg, setStatus);
  if (action === 'move') return void openMovePicker(actionKeys());
  if (action === 'window' && currentMsg) return void window.api.mailview.open(parseKey(mailKey(currentMsg)));
  if (action === 'flag' && currentMsg) return toggleFlag([mailKey(currentMsg)]);
  if (action === 'spam' && currentMsg) return removeMails([mailKey(currentMsg)], { move: '\\Junk' });
  if (action === 'notspam' && currentMsg) return removeMails([mailKey(currentMsg)], { move: 'INBOX' });
  if (action === 'unread' && currentMsg) {
    const key = mailKey(currentMsg);
    clearReader();
    return markSeen([key], false);
  }
  if (action === 'archive' || action === 'delete') return removeMails(selected.size ? [...selected] : currentMsg ? [mailKey(currentMsg)] : [], action);
  if (action === 'seen') return markSeen([...selected], true);
  if (action === 'unseen') return markSeen([...selected], false);
  if (action === 'clear-selection') {
    clearReader();
    return paintSelection();
  }
  if (currentMsg && (await reactionAction(currentMsg, tgt, setStatus))) return;
  if (currentMsg) await attachmentAction(currentMsg, tgt, setStatus);
});

// Drop files onto the main window → new mail with these attachments; .eml files open to read
// (to send an .eml as attachment, drop it into the compose window); never navigate away
document.addEventListener('dragover', (e) => {
  if (e.dataTransfer?.types.includes('Files')) e.preventDefault();
});
document.addEventListener('drop', async (e) => {
  e.preventDefault();
  if (!e.dataTransfer?.files.length || document.querySelector('dialog[open]')) return;
  const all = Array.from(e.dataTransfer.files);
  for (const f of all.filter((x) => /\.eml$/i.test(x.name))) window.api.eml.openDropped(f).catch((err) => setStatus(errMsg(err)));
  const files: PickedFile[] = [];
  for (const f of all.filter((x) => !/\.eml$/i.test(x.name))) {
    try {
      files.push(await window.api.files.dropped(f));
    } catch {
      /* skip folders */
    }
  }
  if (files.length) openCompose({ files });
});

// Feedback from the compose window ("Sent to …")
window.api.onStatus((text) => setStatus(text));

// Light/dark switched: recompute account colors
LIGHT_MQ.addEventListener('change', () => {
  renderAccounts();
  renderList();
  if (selectedKey) openMail(selectedKey);
});

// Events
el('.side').addEventListener('click', (e) => {
  const v = (e.target as HTMLElement).closest<HTMLElement>('[data-virtual]')?.dataset.virtual;
  if (v) return openVirtual(v);
  const twAcc = (e.target as HTMLElement).closest<HTMLElement>('[data-tw-acc]')?.dataset.twAcc;
  if (twAcc) return toggleAccountOpen(twAcc);
  const twFolder = (e.target as HTMLElement).closest<HTMLElement>('[data-tw-folder]');
  if (twFolder) {
    const key = `${twFolder.closest<HTMLElement>('[data-account]')!.dataset.account}|${twFolder.dataset.twFolder}`;
    if (collapsedFolders.has(key)) collapsedFolders.delete(key);
    else collapsedFolders.add(key);
    saveSet('mail.collapsedFolders', collapsedFolders);
    return renderAccounts();
  }
  const grp = (e.target as HTMLElement).closest<HTMLElement>('[data-group]')?.dataset.group;
  if (grp) return openGroup(grp);
  const b = (e.target as HTMLElement).closest<HTMLElement>('[data-account]');
  if (!b || b.closest('#side-contacts')) return;
  flaggedView = false;
  outboxView = false;
  labelView = null;
  const account = b.dataset.account || null;
  const folder = b.dataset.folder ?? 'INBOX';
  if (account && b.dataset.folder === undefined) {
    // Clicking an account expands it; clicking the active account again collapses it
    if (account === currentAccount && currentFolder === 'INBOX') expandedAccs.has(account) ? expandedAccs.delete(account) : expandedAccs.add(account);
    else expandedAccs.add(account);
    saveSet('mail.expandedAccounts', expandedAccs);
  }
  currentAccount = account;
  currentGroup = null;
  currentFolder = account ? folder : 'INBOX';
  clearQuickFilter();
  clearReader();
  renderAccounts();
  loadMails();
  if (account) loadFolders(account);
});


el('#mail-list').addEventListener('click', (e) => {
  const tgt = e.target as HTMLElement;
  const ob = tgt.closest<HTMLElement>('[data-outbox-act]');
  if (ob) return void outboxAction(ob.dataset.outboxAct!, ob.closest<HTMLElement>('[data-outbox]')!.dataset.outbox!);
  if (tgt.closest('[data-action="add-account"]')) return openAddMailAccount();
  const go = tgt.closest<HTMLElement>('[data-kind-go]')?.dataset.kindGo;
  if (go) return setSearchKind(go as SearchKind);
  if (tgt.closest('[data-search-server]')) return void searchOnServer();
  const evIdx = tgt.closest<HTMLElement>('[data-hit-event]')?.dataset.hitEvent;
  if (evIdx !== undefined) {
    const ev = eventHits[Number(evIdx)];
    if (ev) {
      setView('cal');
      void openEventAt(ev);
    }
    return;
  }
  const taskIdx = tgt.closest<HTMLElement>('[data-hit-task]')?.dataset.hitTask;
  if (taskIdx !== undefined) {
    const task = taskHits[Number(taskIdx)];
    if (task) {
      setView('tasks');
      void ensureTasks().then(() => showTask(task.id));
    }
    return;
  }
  const feedKey = tgt.closest<HTMLElement>('[data-hit-feed]')?.dataset.hitFeed;
  if (feedKey) {
    setView('rss');
    currentFeed = null;
    renderRss();
    return void showRssItem(feedKey);
  }
  const contactId = tgt.closest<HTMLElement>('[data-hit-contact]')?.dataset.hitContact;
  if (contactId) {
    setView('contacts');
    return void showContact(contactId);
  }
  const starKey = (e.target as HTMLElement).closest('[data-star]') && (e.target as HTMLElement).closest<HTMLElement>('[data-key]')?.dataset.key;
  if (starKey) {
    e.stopPropagation();
    return void toggleFlag([starKey]);
  }
  const key = (e.target as HTMLElement).closest<HTMLElement>('[data-key]')?.dataset.key;
  if (!key) return;
  // Double-click → own window. Detected by hand: the first click re-renders the list, so the
  // browser's own dblclick never fires (the second click hits a new element)
  const now = Date.now();
  const isDouble = lastListClick.key === key && now - lastListClick.at < 450 && !e.ctrlKey && !e.metaKey && !e.shiftKey;
  lastListClick = isDouble ? { key: '', at: 0 } : { key, at: now };
  if (isDouble) return void window.api.mailview.open(parseKey(key));
  if (e.ctrlKey || e.metaKey) {
    if (selected.has(key)) selected.delete(key);
    else selected.add(key);
    anchorKey = key;
  } else if (e.shiftKey && anchorKey) {
    selectRange(key);
  } else {
    openMail(key);
    return;
  }
  showSelection();
});

// Shift+click should not select text
el('#mail-list').addEventListener('mousedown', (e) => {
  if (e.shiftKey) e.preventDefault();
});

// Double-click: mail in its own window
let lastListClick = { key: '', at: 0 }; // double-click detection, see the click handler above

// Filters and search (full text on the server)
let searchTimer: number | undefined;

// Search running: ring in the field; while waiting for the first hits the old ones are dimmed
function setSearchPhase(phase: typeof searchPhase): void {
  searchPhase = phase;
  el('#search-box').classList.toggle('busy', phase !== 'idle');
  el('#mail-list').classList.toggle('searching', phase === 'typing');
}

function resetSearch(): void {
  el<HTMLInputElement>('#search').value = '';
  el('#search-clear').hidden = true;
  searchResults = null;
  eventHits = [];
  contactHits = [];
  taskHits = [];
  feedHits = [];
  searchKind = 'all';
  paintSegs();
  searchSeq++;
  setSearchPhase('idle');
}

const withTimeout = <T,>(p: Promise<T>, ms: number, fallback: T) => Promise.race([p, new Promise<T>((r) => setTimeout(() => r(fallback), ms))]);

// Contacts and tasks: what's loaded, otherwise the local cache – the server load runs in the background
async function quickContacts(ql: string): Promise<Contact[]> {
  void ensureContacts().catch(() => {});
  const list = contacts.length ? contacts : (await window.api.contacts.cached().catch(() => ({ contacts: [] as Contact[] }))).contacts;
  return list.filter((c) => contactMatches(c, ql));
}
async function quickTasks(ql: string): Promise<Task[]> {
  void ensureTasks().catch(() => {});
  const list = taskItems.length ? taskItems : (await window.api.tasks.cached().catch(() => ({ tasks: [] as Task[] }))).tasks;
  return list.filter((x) => `${x.title} ${x.notes}`.toLowerCase().includes(ql)).sort((a, b) => Number(a.done) - Number(b.done));
}

// Two steps so that something shows up right away:
// 1. local copies of the mails + contacts, tasks, appointments (≈ instantly)
// 2. full-text search on the mail server – its hits are added below
async function runSearch(): Promise<void> {
  const q = el<HTMLInputElement>('#search').value.trim();
  const seq = ++searchSeq;
  searchShown = SEARCH_STEP;
  searchMore = false;
  if (q.length < 2) {
    setSearchPhase('idle');
    return renderList();
  }
  setSearchPhase('typing');
  renderList();
  setStatus(t('search.running'));
  const ql = q.toLowerCase();
  type MailRes = { mails: MailSummary[] | null; errors: { accountId: string; message: string }[]; more?: boolean; failed?: string };
  const server: Promise<MailRes> = accounts.length
    ? window.api.searchMail(searchAccount, null, q).catch((err) => ({ mails: null, errors: [], failed: errMsg(err) }))
    : Promise.resolve({ mails: [], errors: [] });
  const events = ensureCalendars()
    .then(() => window.api.cal.search(q, visibleCalIds()))
    .catch(() => [] as CalEvent[]);
  const [local, cts, tks, fds, evsQuick] = await Promise.all([
    accounts.length ? window.api.searchCachedMail(searchAccount, null, q).catch(() => [] as MailSummary[]) : Promise.resolve([] as MailSummary[]),
    quickContacts(ql),
    quickTasks(ql),
    rssFeeds.length ? window.api.rss.search(q).catch(() => [] as RssItem[]) : Promise.resolve([] as RssItem[]),
    withTimeout(events, 800, null), // calendar server slow → appointments follow later
  ]);
  if (seq !== searchSeq) return; // user kept typing in the meantime
  searchResults = local;
  contactHits = cts;
  taskHits = tks;
  feedHits = fds;
  eventHits = evsQuick ?? [];
  setSearchPhase('server');
  renderList();
  if (!evsQuick) {
    events.then((evs) => {
      if (seq !== searchSeq) return;
      eventHits = evs;
      renderList();
    });
  }
  const mailRes = await server;
  if (seq !== searchSeq) return;
  if (mailRes.mails) {
    // server hits plus local ones the server limit cut off; server version wins
    const byKey = new Map(local.map((m) => [mailKey(m), m]));
    for (const m of mailRes.mails) byKey.set(mailKey(m), m);
    searchResults = [...byKey.values()].sort((a, b) => b.date.localeCompare(a.date)).slice(0, SEARCH_MAX);
  }
  searchMore = !!mailRes.more;
  setSearchPhase('idle');
  renderList();
  const errs = mailRes.errors.map((er) => `${accountOf(er.accountId)?.email ?? ''}: ${er.message}`);
  if (mailRes.failed) errs.unshift(mailRes.failed);
  const n = (searchResults?.length ?? 0) + eventHits.length + contactHits.length + taskHits.length + feedHits.length;
  const capped = (searchResults?.length ?? 0) >= SEARCH_MAX ? [t('search.capped', { n: SEARCH_MAX })] : [];
  setStatus([t('search.done', { n }), ...capped, ...errs].join(' · '));
}

const SEARCH_MAX = 20000; // same limit as in main.ts
// Accounts with a local copy: the server only on request, for mails older than the copy
async function searchOnServer(): Promise<void> {
  const q = el<HTMLInputElement>('#search').value.trim();
  const seq = searchSeq;
  searchMore = false;
  setSearchPhase('server');
  renderList();
  setStatus(t('search.running'));
  const res = await window.api.searchMail(searchAccount, null, q, true).catch((err) => ({ mails: [] as MailSummary[], errors: [{ accountId: '', message: errMsg(err) }] }));
  if (seq !== searchSeq) return;
  const byKey = new Map((searchResults ?? []).map((m) => [mailKey(m), m]));
  for (const m of res.mails) byKey.set(mailKey(m), m);
  searchResults = [...byKey.values()].sort((a, b) => b.date.localeCompare(a.date)).slice(0, SEARCH_MAX);
  setSearchPhase('idle');
  renderList();
  const errs = res.errors.map((er) => [accountOf(er.accountId)?.email, er.message].filter(Boolean).join(': '));
  setStatus([t('search.done', { n: searchHitCount() }), ...errs].join(' · '));
}

const HIT_PREVIEW = 3; // under "All": this many appointments/contacts, the rest behind "show more"

// Contacts and appointments above the mail hits, clearly marked by kind
function searchHitsHtml(evs: CalEvent[], cts: Contact[], tks: Task[], fds: RssItem[], nMails: number): string {
  const show = (k: SearchKind) => searchKind === 'all' || searchKind === k;
  const group = (kind: 'contact' | 'event' | 'task' | 'feed', n: number, rows: string[]) => {
    if (!n || !show(kind)) return '';
    const more = searchKind === 'all' && n > HIT_PREVIEW ? `<button type="button" class="hit-more" data-kind-go="${kind}">${esc(t('search.more', { n: n - HIT_PREVIEW }))}</button>` : '';
    return `<div class="hit-head"><span>${esc(t(`search.kind.${kind}`))}</span><span class="n">${n}</span></div>${rows.join('')}${more}`;
  };
  const limit = <T,>(list: T[]) => (searchKind === 'all' ? list.slice(0, HIT_PREVIEW) : list);
  const contactRows = limit(cts).map((c) => {
    const sub = [c.emails[0]?.value, c.org].filter(Boolean).join(' · ') || c.phones[0]?.value || '';
    return `<button type="button" class="hit hit-contact" data-hit-contact="${esc(c.id)}">
      ${c.photo ? `<span class="avatar m-av has-img"><img src="${esc(c.photo)}" alt=""></span>` : avatarHtml(c.emails[0]?.value ?? '', c.name, 'avatar m-av')}
      <span class="hit-body"><b>${esc(c.name)}</b><span>${esc(sub)}</span></span>
      <span class="hit-tag">${esc(t('search.tag.contact'))}</span>
    </button>`;
  });
  const eventRows = limit(evs).map((ev, i) => {
    const d = ev.allDay ? parseYmd(ev.start) : new Date(ev.start);
    const past = new Date(ev.end).getTime() < Date.now();
    const when = `${d.toLocaleDateString(LOCALE, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })} · ${ev.allDay ? t('agenda.allDay') : hm(d)}`;
    return `<button type="button" class="hit hit-event${past ? ' past' : ''}" data-hit-event="${i}" style="--ec:${calColor(ev.calendarId)}">
      <span class="hit-cal">${svgIco('<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>', 16)}</span>
      <span class="hit-body"><b>${ev.recurring ? '↻ ' : ''}${esc(ev.title)}</b><span>${esc(when)}${ev.location ? ` · ${esc(ev.location)}` : ''}</span></span>
      <span class="hit-tag">${esc(t('search.tag.event'))}</span>
    </button>`;
  });
  const taskRows = limit(tks).map((task, i) => {
    const list = tlistOf(task.listId);
    const due = dueLabel(task);
    const dueText = task.due ? new Date(`${dayOf(task.due)}T12:00`).toLocaleDateString(LOCALE, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) : '';
    const sub = [dueText, list?.name].filter(Boolean).join(' · ');
    return `<button type="button" class="hit hit-task${task.done ? ' done' : ''}" data-hit-task="${i}" style="--ec:${list?.color ?? '#969993'}">
      <span class="hit-cal">${svgIco(task.done ? '<rect x="4" y="4" width="16" height="16" rx="4"/><path d="m8 12 3 3 5-6"/>' : '<rect x="4" y="4" width="16" height="16" rx="4"/>', 16)}</span>
      <span class="hit-body"><b>${esc(task.title)}</b><span class="${due.cls}">${esc(sub)}</span></span>
      <span class="hit-tag">${esc(t('search.tag.task'))}</span>
    </button>`;
  });
  const feedRows = limit(fds).map((item) => {
    const feed = feedOf(item.feedId);
    const sub = [item.date ? fmtWithYear(item.date) : '', feed?.name].filter(Boolean).join(' · ');
    return `<button type="button" class="hit hit-feed${item.read ? ' read' : ''}" data-hit-feed="${esc(item.key)}" style="--ec:${feedColor(item.feedId)}">
      <span class="hit-cal">${svgIco('<path d="M5 11a8 8 0 0 1 8 8M5 5a14 14 0 0 1 14 14"/><circle cx="6" cy="18" r="1.5"/>', 16)}</span>
      <span class="hit-body"><b>${esc(item.title || t('rss.untitled'))}</b><span>${esc(sub)}</span></span>
      ${item.archived ? `<span class="hit-tag">${esc(t('folder.archive'))}</span>` : ''}<span class="hit-tag">${esc(t('search.tag.feed'))}</span>
    </button>`;
  });
  const html = group('contact', cts.length, contactRows) + group('event', evs.length, eventRows) + group('task', tks.length, taskRows) + group('feed', fds.length, feedRows);
  // Heading for the mails only when other kinds are listed above them
  return html && searchKind === 'all' && nMails ? `${html}<div class="hit-head"><span>${esc(t('search.kind.mail'))}</span><span class="n">${nMails}</span></div>` : html;
}

el('#search').addEventListener('input', () => {
  el('#search-clear').hidden = !el<HTMLInputElement>('#search').value;
  searchYear = null; // another search: all years again
  openSearchPage();
  searchResults = null;
  searchSeq++;
  const pending = el<HTMLInputElement>('#search').value.trim().length >= 2;
  if (!pending) {
    eventHits = [];
    contactHits = [];
    taskHits = [];
    feedHits = [];
  }
  setSearchPhase(pending ? 'typing' : 'idle');
  renderList();
  clearTimeout(searchTimer);
  if (pending) searchTimer = window.setTimeout(runSearch, 300);
  else setStatus('');
});
// Ctrl+K / Ctrl+F focus the search
document.addEventListener('keydown', (e) => {
  if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey || !['k', 'f'].includes(e.key.toLowerCase())) return;
  if (document.querySelector('dialog[open]')) return;
  e.preventDefault();
  el<HTMLInputElement>('#search').focus();
  el<HTMLInputElement>('#search').select();
});

el('#search').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    clearTimeout(searchTimer);
    runSearch();
  } else if (e.key === 'Escape') {
    closeSearch();
  }
});

// X / Escape: close search, back to previous view
function closeSearch(): void {
  clearTimeout(searchTimer);
  resetSearch();
  setStatus('');
  if (isSearchView()) setView(viewBeforeSearch);
  el<HTMLInputElement>('#search').blur();
}
el('#search-clear').addEventListener('click', closeSearch);
el('#search-back').addEventListener('click', closeSearch);

// focusing a filled search field shows the results again
el('#search').addEventListener('focus', () => {
  if (el<HTMLInputElement>('#search').value.trim().length >= 2) openSearchPage();
});

const searchPhaseBusy = () => searchPhase !== 'idle';
const searchHitCount = () => (searchResults?.length ?? 0) + eventHits.length + contactHits.length + taskHits.length + feedHits.length;

function openSearchPage(): void {
  const view = el('.app').dataset.view as View;
  if (view === 'search') return;
  viewBeforeSearch = view;
  setView('search');
}

// Search page sidebar
const SEARCH_KINDS: [SearchKind, string][] = [
  ['all', '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>'],
  ['mail', '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>'],
  ['event', '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>'],
  ['contact', '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>'],
  ['task', '<rect x="4" y="4" width="16" height="16" rx="4"/><path d="m8 12 3 3 5-6"/>'],
  ['feed', '<path d="M5 11a8 8 0 0 1 8 8M5 5a14 14 0 0 1 14 14"/><circle cx="6" cy="18" r="1.5"/>'],
];

function renderSearchSide(q: string): void {
  el('#list-heading').textContent = t('search.title');
  el('#list-title').textContent = q.length >= 2 ? `„${el<HTMLInputElement>('#search').value.trim()}“` : '';
  el('#search-kinds').innerHTML = SEARCH_KINDS.filter(([k]) => k !== 'feed' || rssFeeds.length)
    .map(([k, ico]) => `<button class="box${searchKind === k ? ' active' : ''}" data-skind="${k}"><span class="vico">${svgIco(ico, 15)}</span><span class="name">${esc(t(`search.kind.${k}`))}</span><span class="count" data-skind-n="${k}"></span></button>`)
    .join('');
  paintSearchSave();
  el('#search-accounts').innerHTML = [
    `<button class="box${searchAccount === null ? ' active' : ''}" data-sacc=""><span class="name">${esc(t('search.allAccounts'))}</span></button>`,
    ...accounts.map((a) => `<button class="box${searchAccount === a.id ? ' active' : ''}" data-sacc="${esc(a.id)}"><span class="dot" style="background:${colorOf(a.id)}"></span><span class="name">${esc(accLabel(a))}</span></button>`),
  ].join('');
}

// The year of a hit (NaN = none: a task without dates, an article without a date)
const mailYear = (m: MailSummary) => new Date(m.date).getFullYear();
const eventYear = (e: CalEvent) => (e.allDay ? Number(e.start.slice(0, 4)) : new Date(e.start).getFullYear());
const taskYear = (x: Task) => (x.due ? Number(dayOf(x.due).slice(0, 4)) : x.start ? Number(dayOf(x.start).slice(0, 4)) : NaN);
const feedYear = (i: RssItem) => (i.date ? new Date(i.date).getFullYear() : NaN);

function paintSearchYears(years: Map<number, number>): void {
  if (searchYear !== null && !years.has(searchYear)) years.set(searchYear, 0); // stays visible to switch it off
  const list = [...years].sort((a, b) => b[0] - a[0]);
  el('#search-years-label').hidden = el('#search-years').hidden = !list.length;
  el('#search-years').innerHTML = list.length
    ? [
        `<button class="box${searchYear === null ? ' active' : ''}" data-syear=""><span class="name">${esc(t('search.allYears'))}</span></button>`,
        ...list.map(([y, n]) => `<button class="box${searchYear === y ? ' active' : ''}" data-syear="${y}"><span class="name">${y}</span><span class="count">${n || ''}</span></button>`),
      ].join('')
    : '';
}

// null while still searching
function paintSearchCounts(n: Record<'mail' | 'event' | 'contact' | 'task' | 'feed', number | null>): void {
  const known = Object.values(n).every((v) => v !== null);
  const total = Object.values(n).reduce<number>((sum, v) => sum + (v ?? 0), 0);
  document.querySelectorAll<HTMLElement>('#search-kinds [data-skind-n]').forEach((c) => {
    const k = c.dataset.skindN as keyof typeof n | 'all';
    const v = k === 'all' ? (known ? total : null) : n[k];
    c.textContent = v ? String(v) : '';
  });
}

el('#side-search').addEventListener('click', (e) => {
  const tgt = e.target as HTMLElement;
  const kind = tgt.closest<HTMLElement>('[data-skind]')?.dataset.skind as SearchKind | undefined;
  if (kind) return setSearchKind(kind);
  if (tgt.closest('#search-save')) return void saveCurrentSearch();
  const yr = tgt.closest<HTMLElement>('[data-syear]')?.dataset.syear;
  if (yr !== undefined) {
    searchYear = yr ? Number(yr) : null;
    searchShown = SEARCH_STEP;
    renderList();
    el('#mail-list').scrollTop = 0;
    return;
  }
  const acc = tgt.closest<HTMLElement>('[data-sacc]')?.dataset.sacc;
  if (acc === undefined || (acc || null) === searchAccount) return;
  searchAccount = acc || null;
  paintSearchSave();
  searchResults = null;
  renderList();
  runSearch();
});

// mail and search share the list and reader
document.addEventListener('viewchange', (e) => {
  const v = (e as CustomEvent<View>).detail;
  if (v !== 'mail' && v !== 'search') return;
  clearReader();
  setStatus(v === 'search' && el<HTMLInputElement>('#search').value.trim().length >= 2 && !searchPhaseBusy() ? t('search.done', { n: searchHitCount() }) : '');
  listContext = '';
  if (v === 'mail') renderAccounts();
  renderList();
});

function paintSegs(): void {
  document.querySelectorAll<HTMLElement>('#filter-seg [data-filter]').forEach((b) => b.classList.toggle('on', b.dataset.filter === listFilter));
}

function setSearchKind(kind: SearchKind): void {
  searchKind = kind;
  paintSegs();
  renderList();
  el('#mail-list').scrollTop = 0;
}

el('#filter-seg').addEventListener('click', (e) => {
  const f = (e.target as HTMLElement).closest<HTMLElement>('[data-filter]')?.dataset.filter;
  if (!f) return;
  listFilter = f as typeof listFilter;
  paintSegs();
  renderList();
});

// Read / unread
async function markSeen(keys: string[], seen: boolean): Promise<void> {
  const groups = new Map<string, MailRef & { uids: number[] }>();
  for (const k of keys) {
    const p = parseKey(k);
    const g = groups.get(`${p.accountId}|${p.folder}`) ?? { ...p, uids: [] };
    g.uids.push(p.uid);
    groups.set(`${p.accountId}|${p.folder}`, g);
  }
  const set = new Set(keys);
  adjustUnread([...new Map([...mails, ...(searchResults ?? [])].filter((m) => set.has(mailKey(m))).map((m) => [mailKey(m), m])).values()], seen);
  for (const m of [...mails, ...(searchResults ?? [])]) if (set.has(mailKey(m))) m.seen = seen;
  renderList();
  updateCounts();
  try {
    for (const g of groups.values()) await window.api.setSeen(g.accountId, g.folder, g.uids, seen);
    setStatus(t(seen ? 'mail.markedRead' : 'mail.markedUnread', { n: keys.length }));
  } catch (err) {
    setStatus(errMsg(err));
    loadMails();
  }
  for (const id of new Set([...groups.values()].map((g) => g.accountId))) if (folderCache.has(id)) loadFolders(id);
}

// Star (important)
async function toggleFlag(keys: string[], force?: boolean): Promise<void> {
  const list = keys.map(summaryOf).filter(Boolean) as MailSummary[];
  const on = force ?? !list.every((m) => m.flagged);
  const groups = new Map<string, MailRef & { uids: number[] }>();
  for (const k of keys) {
    const p = parseKey(k);
    const g = groups.get(`${p.accountId}|${p.folder}`) ?? { ...p, uids: [] };
    g.uids.push(p.uid);
    groups.set(`${p.accountId}|${p.folder}`, g);
  }
  const set = new Set(keys);
  for (const m of [...mails, ...folderHits, ...(searchResults ?? []), ...flaggedMails]) if (set.has(mailKey(m))) m.flagged = on;
  // update the "Important" collection right away
  if (on) for (const m of list) if (!flaggedMails.some((x) => mailKey(x) === mailKey(m))) flaggedMails.unshift({ ...m, flagged: true });
  else flaggedMails = flaggedMails.filter((m) => !set.has(mailKey(m)));
  if (flaggedView && !on) {
    await animateRowsOut(keys, 'move');
    mails = mails.filter((m) => !set.has(mailKey(m)));
    olderMails = olderMails.filter((m) => !set.has(mailKey(m)));
    folderHits = folderHits.filter((m) => !set.has(mailKey(m)));
    clearReader();
  }
  renderList();
  renderVirtualList();
  if (currentMsg && set.has(mailKey(currentMsg)) && !flaggedView) openMail(mailKey(currentMsg));
  try {
    for (const g of groups.values()) await window.api.setFlagged(g.accountId, g.folder, g.uids, on);
    setStatus(t(on ? 'mail.flagged' : 'mail.unflagged', { n: keys.length }));
  } catch (err) {
    setStatus(errMsg(err));
    loadFlagged();
  }
}

// Context menu (right-click on a mail)
const ctx = document.createElement('div');
ctx.className = 'ctx-menu';
ctx.hidden = true;
ctx.setAttribute('role', 'menu');
document.body.appendChild(ctx);
wireSubmenus(ctx);
let ctxKeys: string[] = [];
let ctxAt = { x: 0, y: 0 }; // where the menu was opened (the folder list opens there)

function hideCtx(): void {
  ctx.hidden = true;
}

el('#mail-list').addEventListener('contextmenu', (e) => {
  ctxAt = { x: e.clientX, y: e.clientY };
  const key = (e.target as HTMLElement).closest<HTMLElement>('[data-key]')?.dataset.key;
  if (!key) return;
  e.preventDefault();
  if (!selected.has(key)) {
    selected = new Set([key]);
    anchorKey = key;
    showSelection();
  }
  ctxKeys = [...selected];
  const one = ctxKeys.length === 1;
  const list = ctxKeys.map(summaryOf).filter(Boolean) as MailSummary[];
  const anyUnread = list.some((m) => !m.seen);
  const accIds = new Set(ctxKeys.map((k) => parseKey(k).accountId));
  const canArchive = [...accIds].every((id) => (folderCache.get(id) ?? []).some((f) => f.specialUse === '\\Archive'));
  const canSpam = [...accIds].every((id) => (folderCache.get(id) ?? []).some((f) => f.specialUse === '\\Junk'));
  const allJunk = ctxKeys.every((k) => { const p = parseKey(k); return folderInfo(p.accountId, p.folder)?.specialUse === '\\Junk'; });
  const allFlagged = list.length > 0 && list.every((m) => m.flagged);
  const item = (action: string, ico: string, label: string, cls = '') => `<button type="button" role="menuitem" class="${cls}" data-ctx="${action}">${ico}<span>${esc(label)}</span></button>`;
  ctx.innerHTML = [
    one ? item('window', ACT_ICONS.window, t('mail.openWindow')) : '',
    one ? item('reply', ACT_ICONS.reply, t('mail.reply')) : '',
    one ? item('replyAll', ACT_ICONS.replyAll, t('mail.replyAll')) : '',
    one ? item('forward', ACT_ICONS.forward, t('mail.forward')) : '',
    one ? '<hr>' : '',
    anyUnread ? item('seen', ACT_ICONS.read, t('mail.markRead')) : item('unseen', ACT_ICONS.unread, t('mail.markUnread')),
    item(allFlagged ? 'unflag' : 'flag', `<span class="ctx-star">${allFlagged ? '☆' : '★'}</span>`, t(allFlagged ? 'mail.unflag' : 'mail.flag')),
    '<hr>',
    item('move', ACT_ICONS.move, t('move.title')),
    one ? item('source', ACT_ICONS.source, t('mail.source')) : '',
    item('exportEml', svgIco('<path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 21h14"/>'), t('emlio.exportMenu')),
    canArchive ? item('archive', ACT_ICONS.archive, t('mail.archive')) : '',
    allJunk ? item('notspam', ACT_ICONS.notSpam, t('mail.notSpam')) : canSpam ? item('spam', ACT_ICONS.spam, t('mail.spam')) : '',
    item('delete', ACT_ICONS.trash, t('mail.delete'), 'danger'),
    one && !accountOf(parseKey(ctxKeys[0]).accountId)?.private ? item('pin', PIN_ICON, t('pins.pin')) : '',
    one ? item('rule', svgIco('<path d="M4 6h10M4 12h7M4 18h4"/><path d="m15 15 3 3 4-6"/>'), t('rules.createFromMail')) : '',
    '<hr>',
    // long lists in submenus: categories, turn into
    ctxSub(
      svgIco('<path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8Z"/><circle cx="7.5" cy="7.5" r="1.5"/>'),
      t('labels.title'),
      [
        ...labels.map((l) => {
          const on = list.length > 0 && list.every((m) => (mailLabels[labelKey(m)] ?? []).includes(l.id));
          return `<button type="button" role="menuitemcheckbox" aria-checked="${on}" data-ctx="label:${esc(l.id)}"><span class="lbl-dot" style="background:${l.color}">${on ? '✓' : ''}</span><span>${esc(l.name)}</span></button>`;
        }),
        labels.length ? '<hr>' : '',
        item('label-new', svgIco('<path d="M12 5v14M5 12h14"/>'), t('labels.new')),
      ].join(''),
    ),
    one ? ctxSub(svgIco('<path d="M4 12h12"/><path d="m12 6 6 6-6 6"/>'), t('convert.into'), item('toEvent', ACT_ICONS.newEvent, t('convert.intoEvent')) + item('toTask', ACT_ICONS.newTask, t('convert.intoTask'))) : '',
  ].join('');
  ctx.hidden = false;
  const r = ctx.getBoundingClientRect();
  ctx.style.left = `${Math.min(e.clientX, innerWidth - r.width - 6)}px`;
  ctx.style.top = `${Math.min(e.clientY, innerHeight - r.height - 6)}px`;
  ctx.querySelector<HTMLElement>('button')?.focus();
});

ctx.addEventListener('click', async (e) => {
  const action = (e.target as HTMLElement).closest<HTMLElement>('[data-ctx]')?.dataset.ctx;
  if (!action) return;
  hideCtx();
  const keys = ctxKeys;
  if (action === 'seen' || action === 'unseen') return markSeen(keys, action === 'seen');
  if (action === 'flag' || action === 'unflag') return toggleFlag(keys, action === 'flag');
  if (action === 'rule') {
    const m = summaryOf(keys[0]);
    if (m) openRuleFromMail(m);
    return;
  }
  if (action === 'spam') return removeMails(keys, { move: '\\Junk' });
  if (action === 'notspam') return removeMails(keys, { move: 'INBOX' });
  if (action === 'archive' || action === 'delete') return removeMails(keys, action);
  if (action === 'move') return openMovePicker(keys, ctxAt);
  if (action === 'exportEml') return void openEmlio('export', keys);
  if (action === 'source') return showSource(parseKey(keys[0]), setStatus);
  if (action === 'window') return void window.api.mailview.open(parseKey(keys[0]));
  if (action === 'pin') return pinMail(keys[0]);
  if (action.startsWith('label:')) return toggleLabel(keys, action.slice(6));
  if (action === 'label-new') return openLabelDialog(null, keys);
  // reply/forward need the body
  const { accountId, folder, uid } = parseKey(keys[0]);
  let msg = currentMsg && mailKey(currentMsg) === keys[0] ? currentMsg : null;
  if (!msg) {
    try {
      msg = { ...(await window.api.getMail(accountId, folder, uid)), folder };
    } catch (err) {
      return setStatus(errMsg(err));
    }
  }
  if (action === 'toEvent' || action === 'toTask') return convertTo(action === 'toEvent' ? 'event' : 'task', msg.subject || t('mail.noSubject'), mailAsText(msg));
  if (action === 'forward') openCompose(forwardOpts(msg));
  else openCompose(replyOpts(msg, action === 'replyAll'));
});

document.addEventListener('mousedown', (e) => {
  if (!ctx.hidden && !ctx.contains(e.target as Node)) hideCtx();
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !ctx.hidden) hideCtx();
});
window.addEventListener('blur', hideCtx);
window.addEventListener('resize', hideCtx);
el('#mail-list').addEventListener('scroll', hideCtx);

// Title bar: refresh, new (mail / event / contact)
async function refreshAll(): Promise<void> {
  const btn = el('#tb-refresh');
  if (btn.classList.contains('spin')) return;
  btn.classList.add('spin');
  try {
    const view = el('.app').dataset.view;
    if (view === 'cal') await loadCalendars();
    else if (view === 'contacts') await loadContacts();
    else if (view === 'tasks') await loadTasks();
    else if (view === 'rss') await (rssLoading = loadRss());
    else if (view === 'search') await runSearch();
    else {
      await loadAccounts();
      await Promise.all([
        loadMails(),
        loadFlagged(),
        ...accounts.filter((a) => a.id === currentAccount || folderCache.has(a.id)).map((a) => loadFolders(a.id)),
        ...(agenda.on && agenda.cal ? [loadAgendaEvents(true)] : []),
        ...(agenda.on && agenda.tasks ? [loadTasks()] : []),
      ]);
      if (el<HTMLInputElement>('#search').value.trim().length >= 2) await runSearch();
    }
  } finally {
    btn.classList.remove('spin');
  }
}

function setupTitlebarActions(): void {
  const box = el('#tb-actions');
  const b = (id: string, ico: string, label: string) => `<button type="button" class="tb-btn" id="${id}" aria-label="${esc(label)}" title="${esc(label)}">${ico}</button>`;
  box.innerHTML = [
    b('tb-refresh', ACT_ICONS.refresh, t('tb.refresh')),
    '<span class="tb-sep"></span>',
    b('tb-new-mail', ACT_ICONS.newMail, t('tb.newMail')),
    b('tb-new-event', ACT_ICONS.newEvent, t('tb.newEvent')),
    b('tb-new-contact', ACT_ICONS.newContact, t('tb.newContact')),
    b('tb-new-task', ACT_ICONS.newTask, t('tb.newTask')),
  ].join('');
  el('#tb-refresh').addEventListener('click', refreshAll);
  el('#tb-new-mail').addEventListener('click', () => openCompose());
  el('#tb-new-event').addEventListener('click', () => createNew('event'));
  el('#tb-new-task').addEventListener('click', () => createNew('task'));
  el('#tb-new-contact').addEventListener('click', () => createNew('contact'));
}
setupTitlebarActions();


// New event, task or contact: from the title bar and from the tray menu
async function createNew(kind: 'event' | 'task' | 'contact'): Promise<void> {
  if (kind === 'event') {
    setView('cal');
    await ensureCalendars();
    openEventDialog(null);
  } else if (kind === 'task') {
    setView('tasks');
    await ensureTasks();
    openTaskDialog(null);
  } else {
    setView('contacts');
    await ensureContacts();
    openContactDialog(null);
  }
}
window.api.onCreate((kind) => void createNew(kind));

// Pin a mail: subject and sender – from the pin it opens in its own window
function pinMail(key: string): void {
  const m = summaryOf(key);
  if (!m) return;
  const ref = parseKey(key);
  void window.api.pins.add({
    key: `mail:${key}`,
    kind: 'mail',
    title: m.subject || t('mail.noSubject'),
    text: '',
    meta: [{ text: m.from && m.fromAddress && m.from !== m.fromAddress ? `${m.from} <${m.fromAddress}>` : m.from || m.fromAddress }],
    color: accountOf(ref.accountId)?.color ?? '#969993',
    mail: { accountId: ref.accountId, folder: ref.folder, uid: ref.uid },
  });
}

// E-mail address in a note, pin or article text: write to it
document.addEventListener('click', (e) => {
  const addr = (e.target as HTMLElement).closest<HTMLElement>('[data-mailto]')?.dataset.mailto;
  if (!addr) return;
  e.preventDefault();
  e.stopPropagation();
  openCompose({ to: [addr] });
});

// Turn a mail or feed article into an event or task (or a feed article into a mail).
// The dialog opens on top of the current view, nothing is saved until the user does.
async function convertTo(kind: 'mail' | 'event' | 'task', title: string, text: string): Promise<void> {
  const body = text.trim().slice(0, 10_000);
  if (kind === 'mail') return openCompose({ subject: title, body });
  // no calendar / task list: say so here, the dialog would only report it in its own view
  const say = (msg: string) => void (el('.app').dataset.view === 'rss' ? setRssStatus(msg) : setStatus(msg));
  if (kind === 'event') {
    await ensureCalendars();
    if (!calendars.some((c) => !hiddenCals.has(c.id))) return say(t(calendars.length ? 'cal.showOne' : 'cal.addAccountFirst'));
    openEventDialog(null, undefined, undefined, { title, description: body });
  } else {
    await ensureTasks();
    if (!taskLists.length) return say(t('tasks.noLists'));
    openTaskDialog(null, { title, notes: body });
  }
}

const mailAsText = (msg: MailDetail) => `${t('quote.header', { date: fmtLong(msg.date), name: msg.fromName, email: msg.fromAddress })}\n\n${plainText(msg).trim()}`;

// F5 refreshes (Ctrl+R is "Reply", see below)
document.addEventListener('keydown', (e) => {
  if (e.key === 'F5') {
    e.preventDefault();
    refreshAll();
  }
});

// Sound for new mail (default or per account, see Settings → Sounds)
let notify: NotifySettings = { enabled: true, sound: 'app:newMail_Arcade.wav', volume: 0.7, perAccount: {} };
const soundCache = new Map<string, string | null>();
let audioCtx: AudioContext | null = null;

// Built-in sound: two soft chimes (Web Audio, no file needed)
function playChime(volume: number): void {
  audioCtx ??= new AudioContext();
  const ctx = audioCtx;
  const t0 = ctx.currentTime + 0.02;
  [
    [880, 0],
    [1318.5, 0.13],
  ].forEach(([freq, delay]) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0, t0 + delay);
    gain.gain.linearRampToValueAtTime(0.25 * volume, t0 + delay + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + delay + 0.9);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t0 + delay);
    osc.stop(t0 + delay + 1);
  });
}

// Built-in "ding" for sent mail (if sentMail_Ding.wav is missing)
function playDing(volume: number): void {
  audioCtx ??= new AudioContext();
  const ctx = audioCtx;
  const t0 = ctx.currentTime + 0.01;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(1568, t0);
  gain.gain.setValueAtTime(0, t0);
  gain.gain.linearRampToValueAtTime(0.22 * volume, t0 + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.6);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + 0.65);
}

async function playSound(id: string, volume = notify.volume, fallback: (v: number) => void = playChime): Promise<void> {
  if (!id || id === 'none') return;
  if (id === 'builtin') return fallback(volume);
  let data = soundCache.get(id);
  if (data === undefined) {
    data = await window.api.sounds.data(id).catch(() => null);
    soundCache.set(id, data);
  }
  if (!data) return fallback(volume); // file missing → built-in sound
  const audio = new Audio(data);
  audio.volume = volume;
  audio.play().catch(() => {});
}

let lastSoundAt = 0;
function newMailSound(accountId: string): void {
  if (!notify.enabled || Date.now() - lastSoundAt < 2500) return; // several mails at once = one sound
  lastSoundAt = Date.now();
  playSound(notify.perAccount[accountId] || notify.sound);
}

window.api.settings
  .get()
  .then((s) => {
    if (s.notify) notify = s.notify;
    labels = s.labels ?? [];
    savedSearches = s.savedSearches ?? [];
    renderVirtualList();
    readDelay = s.readDelay ?? 3;
    mailLabels = s.mailLabels ?? {};
    renderList();
  })
  .catch(() => {});

// Mail sent → "ding" (Settings → Notifications → Sound when sending)
// Reply / forward sent: show the mark on the original right away
window.api.onAnswered((ref) => {
  const key = mailKey(ref);
  for (const m of [...mails, ...flaggedMails, ...(searchResults ?? [])]) {
    if (mailKey(m) !== key) continue;
    if (ref.kind === 'forward') m.forwarded = true;
    else m.answered = true;
  }
  renderList();
});

window.api.onMailSent(() => playSound(notify.sentSound ?? 'app:sentMail_Ding.wav', notify.volume, playDing));

// Click on a desktop notification: show the account's inbox and open the mail
window.api.onOpenMail(async (ref) => {
  setView('mail');
  currentAccount = ref.accountId;
  currentGroup = null;
  currentFolder = ref.folder;
  clearQuickFilter();
  listFilter = 'all';
  paintSegs();
  renderAccounts();
  loadFolders(ref.accountId);
  await loadMails();
  openMail(mailKey(ref));
});

let newMailTimer: number | undefined;
window.api.onNewMail((accountId, grew) => {
  if (grew) newMailSound(accountId);
  clearTimeout(newMailTimer);
  newMailTimer = window.setTimeout(() => {
    // reconnected (grew = false): also the open folder of that account, so its error line goes away
    if (currentFolder === 'INBOX' || !currentAccount || (!grew && currentAccount === accountId)) loadMails();
    if (folderCache.has(accountId)) loadFolders(accountId);
  }, 800);
});

// Private accounts: unlock with PIN, lock (manually or automatically)
function renderPrivacy(): void {
  el('#privacy-row').innerHTML =
    (privacy.locked ? `<button class="box priv-btn" data-privacy="unlock"><span class="vico">${svgIco(LOCK_ICO, 14)}</span><span class="name">${esc(t('privacy.unlockBtn'))}</span></button>` : '') +
    (privacy.unlocked ? `<button class="box priv-btn open" data-privacy="lock"><span class="vico">${svgIco(UNLOCK_ICO, 14)}</span><span class="name">${esc(t('privacy.lockBtn'))}</span></button>` : '');
}

const pinDlg = el<HTMLDialogElement>('#dlg-pin');
const pinForm = el<HTMLFormElement>('#form-pin');
const pinField = () => pinForm.elements.namedItem('pin') as HTMLInputElement;

function openPinDialog(): void {
  pinForm.reset();
  el('#pin-error').textContent = '';
  pinDlg.showModal();
  pinField().focus();
}

el('#privacy-row').addEventListener('click', async (e) => {
  const act = (e.target as HTMLElement).closest<HTMLElement>('[data-privacy]')?.dataset.privacy;
  if (act === 'unlock') openPinDialog();
  if (act === 'lock') {
    await window.api.privacy.lock();
    setStatus(t('privacy.locked'));
  }
});
el('#btn-pin-cancel').addEventListener('click', () => pinDlg.close());
pinForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    const n = await window.api.privacy.unlock(pinField().value.trim());
    pinDlg.close();
    setStatus(t('privacy.unlocked', { n }));
  } catch (err) {
    el('#pin-error').textContent = errMsg(err);
    pinField().select();
  }
});

// Locked or unlocked (also by the auto-lock): drop everything of the accounts that are gone
window.api.privacy.onChanged(async (state) => {
  privacy = state;
  await loadAccounts();
  const gone = (m: { accountId: string }) => !accountOf(m.accountId);
  if (currentAccount && !accountOf(currentAccount)) {
    currentAccount = null;
    currentFolder = 'INBOX';
  }
  for (const id of [...folderCache.keys()]) if (!accountOf(id)) folderCache.delete(id);
  mails = mails.filter((m) => !gone(m));
  olderMails = olderMails.filter((m) => !gone(m));
  flaggedMails = flaggedMails.filter((m) => !gone(m));
  folderHits = folderHits.filter((m) => !gone(m));
  if (searchResults) searchResults = searchResults.filter((m) => !gone(m));
  selected = new Set([...selected].filter((k) => accountOf(parseKey(k).accountId)));
  if (currentMsg && gone(currentMsg)) clearReader();
  renderAccounts();
  renderList();
  await loadMails();
  if (el<HTMLInputElement>('#search').value.trim().length >= 2) runSearch();
});

// Any use of the app postpones the auto-lock (sent at most every 15 s)
let lastActivityPing = 0;
const activityPing = () => {
  if (!privacy.unlocked || Date.now() - lastActivityPing < 15_000) return;
  lastActivityPing = Date.now();
  window.api.privacy.activity().catch(() => {});
};
for (const ev of ['pointerdown', 'keydown', 'wheel', 'mousemove']) document.addEventListener(ev, activityPing, { capture: true, passive: true });

// Views
type View = 'mail' | 'search' | 'cal' | 'contacts' | 'tasks' | 'rss';

function setView(view: View): void {
  el('.app').dataset.view = view;
  applyCols();
  document.querySelectorAll<HTMLElement>('.view-btn[data-view]').forEach((b) => b.classList.toggle('active', b.dataset.view === view));
  document.dispatchEvent(new CustomEvent<View>('viewchange', { detail: view }));
}

document.querySelectorAll<HTMLElement>('.view-btn[data-view]').forEach((b) => {
  b.addEventListener('click', () => setView(b.dataset.view as View));
});

// Column widths (drag the dividers, double-click = default; saved)
const COLS = { side: { def: 228, min: 180, max: 380 }, list: { def: 340, min: 280, max: 640 } } as const;
type ColName = keyof typeof COLS;
const READER_MIN = 380;
const AGENDA_W = 300; // right sidebar (calendar/tasks), see agenda.ts
const colWidth: Record<ColName, number> = { side: COLS.side.def, list: COLS.list.def };

function applyCols(save = false): void {
  const app = el('.app');
  colWidth.side = Math.min(COLS.side.max, Math.max(COLS.side.min, colWidth.side));
  const agendaW = document.body.classList.contains('agenda-on') && app.dataset.view === 'mail' ? AGENDA_W : 0;
  const listMax = Math.max(COLS.list.min, Math.min(COLS.list.max, innerWidth - colWidth.side - READER_MIN - agendaW));
  colWidth.list = Math.min(listMax, Math.max(COLS.list.min, colWidth.list));
  // attachment preview column: the reader keeps its minimum; the list gives way first (only while it is open)
  let listW = colWidth.list;
  if (document.body.classList.contains('att-on')) {
    const others = (document.body.classList.contains('pins-on') ? 290 : 0) + (document.body.classList.contains('web-on') ? Math.min(560, innerWidth * 0.4) : 0);
    const room = innerWidth - colWidth.side - READER_MIN - agendaW - others;
    const want = 440;
    if (room - listW < want) listW = Math.max(COLS.list.min, room - want);
    app.style.setProperty('--att-col', `${Math.round(Math.max(320, Math.min(560, room - listW)))}px`);
  } else app.style.removeProperty('--att-col');
  app.style.setProperty('--side-w', `${colWidth.side}px`);
  app.style.setProperty('--list-w', `${listW}px`);
  if (save) {
    try {
      localStorage.setItem('ciegolink.cols', JSON.stringify(colWidth));
    } catch {
      /* not critical */
    }
  }
}

try {
  const saved = JSON.parse(localStorage.getItem('ciegolink.cols') || '{}');
  if (Number(saved.side)) colWidth.side = Number(saved.side);
  if (Number(saved.list)) colWidth.list = Number(saved.list);
} catch {
  /* default */
}
applyCols();
window.addEventListener('resize', () => applyCols());
document.addEventListener('attpanel', () => applyCols()); // preview column opened or closed (common.ts)

document.querySelectorAll<HTMLElement>('.col-resizer').forEach((h) => {
  const col = h.dataset.col as ColName;
  h.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    h.setPointerCapture(e.pointerId);
    const startX = e.clientX;
    const startW = colWidth[col];
    document.body.classList.add('resizing');
    const move = (ev: PointerEvent) => {
      colWidth[col] = startW + ev.clientX - startX;
      applyCols();
    };
    const up = () => {
      h.removeEventListener('pointermove', move);
      document.body.classList.remove('resizing');
      applyCols(true);
    };
    h.addEventListener('pointermove', move);
    h.addEventListener('pointerup', up, { once: true });
    h.addEventListener('pointercancel', up, { once: true });
  });
  h.addEventListener('dblclick', () => {
    colWidth[col] = COLS[col].def;
    applyCols(true);
  });
});

// Startup
(async () => {
  setView('mail');
  paintSegs();
  await loadAccounts();
  await loadMails();
  loadFlagged();
})();

// Compose popup open → darken the main window; a click brings the popup back to the front
window.api.compose.onDim((on) => (el('#popup-dim').hidden = !on));
el('#popup-dim').addEventListener('mousedown', (e) => {
  e.preventDefault();
  window.api.compose.focusPopup();
});
