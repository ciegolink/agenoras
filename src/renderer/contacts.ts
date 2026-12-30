// Contacts (CardDAV). Uses el, esc, errMsg, initials, openCompose, openMail, setView and mails from renderer.ts.

let cardAccounts: CalAccount[] = [];
let books: AddressBookInfo[] = [];
let contacts: Contact[] = [];
let currentBook: string | null = null;
let selectedContact = '';
// contacts being saved, moved or deleted: greyed out until the server has them
const busyContacts = new Set<string>();
function paintBusyContacts(): void {
  document.querySelectorAll<HTMLElement>('#contact-list [data-contact], #contact-detail').forEach((r) => r.classList.toggle('busy-item', busyContacts.has(r.dataset.contact ?? (r.id === 'contact-detail' ? selectedContact : ''))));
}
let pickedContacts = new Set<string>(); // multi-select (Ctrl/Shift+click, Ctrl+A)
let anchorContact = '';
let shownContactIds: string[] = [];
let contactsLoaded = false;
let editingContact: Contact | null = null;

const typeName = (type: string) => t(`contacts.type.${['work', 'home', 'cell', 'fax'].includes(type) ? type : 'other'}`);
// Birthday as text, also without a year ("--04-12")
function birthdayText(v: string): string {
  const noYear = v.startsWith('--');
  const d = new Date(`${noYear ? `2000${v.slice(1)}` : v}T12:00`);
  return isNaN(d.getTime()) ? v : d.toLocaleDateString(LOCALE, { day: 'numeric', month: 'long', ...(noYear ? {} : { year: 'numeric' }) });
}
const webUrl = (v: string) => (/^[a-z][a-z0-9+.-]*:\/\//i.test(v) ? v : `https://${v}`);

const typeLabel = (type: string) => typeName(type).toUpperCase();

function setContactsStatus(text: string): void {
  el('#contacts-status').textContent = text;
}

// Load
async function loadContacts(): Promise<void> {
  try {
    cardAccounts = await window.api.contacts.listAccounts();
    const cached = await window.api.contacts.cached();
    if (cached.contacts.length || cached.books.length) {
      books = cached.books;
      contacts = cached.contacts;
      renderBooks();
      renderContacts();
    }
  } catch {
    /* cache empty */
  }
  setContactsStatus(t('status.updating'));
  try {
    const res = await window.api.contacts.list();
    books = res.books;
    contacts = res.contacts;
    const errs = res.errors.map((e) => `${cardAccounts.find((a) => a.id === e.accountId)?.name ?? t('account.generic')}: ${e.message}`);
    setContactsStatus(errs.join(' · ') || (cardAccounts.length ? '' : t('contacts.noAccount')));
  } catch (e) {
    setContactsStatus(errMsg(e));
  }
  renderBooks();
  renderContacts();
}

// Load once (also for "New contact" from the title bar)
let contactsLoading: Promise<void> | null = null;
function ensureContacts(): Promise<void> {
  if (!contactsLoading) {
    contactsLoaded = true;
    contactsLoading = loadContacts();
  }
  return contactsLoading;
}

document.addEventListener('viewchange', (e) => {
  if ((e as CustomEvent<string>).detail === 'contacts') ensureContacts();
});

// Sidebar
function renderBooks(): void {
  el('#book-list').innerHTML = cardAccounts
    .map((acc) => {
      const items = books
        .filter((b) => b.accountId === acc.id)
        .map((b) => {
          const n = contacts.filter((c) => c.bookId === b.id).length;
          return `<button class="box${currentBook === b.id ? ' active' : ''}" data-book="${esc(b.id)}"><span class="name">${esc(b.name)}</span><span class="count">${n || ''}</span></button>`;
        })
        .join('');
      return `<div class="cal-group"><span>${esc(acc.name.toUpperCase())}</span></div>${items}`;
    })
    .join('');
  document.querySelector<HTMLElement>('#side-contacts [data-book=""]')?.classList.toggle('active', currentBook === null && !currentList);
  el('#contacts-count').textContent = contacts.length ? String(contacts.length) : '';
}

el('#side-contacts').addEventListener('click', async (e) => {
  const tgt = e.target as HTMLElement;
  const b = tgt.closest<HTMLElement>('[data-book]');
  if (!b) return;
  currentBook = b.dataset.book || null;
  currentList = null;
  renderBooks();
  renderContacts();
});

// List
function contactMatches(c: Contact, q: string): boolean {
  if (!q) return true;
  const hay = [c.name, c.org, c.title, ...c.emails.map((x) => x.value), ...c.phones.map((x) => x.value.replace(/\s/g, '')), ...(c.addresses ?? []).map((x) => x.value), ...(c.urls ?? []).map((x) => x.value)].join(' ').toLowerCase();
  return hay.includes(q) || hay.includes(q.replace(/\s/g, ''));
}

function renderContacts(): void {
  if (currentList) return renderListMembers(); // see lists.ts
  const q = el<HTMLInputElement>('#contact-search').value.trim().toLowerCase();
  const shown = contacts.filter((c) => (!currentBook || c.bookId === currentBook) && contactMatches(c, q));
  let last = '';
  shownContactIds = shown.map((c) => c.id);
  el('#contact-list').innerHTML = shown
    .map((c) => {
      const letter = (c.name[0] || '#').toUpperCase();
      const head = letter !== last ? `<div class="letter">${esc(letter)}</div>` : '';
      last = letter;
      const sub = c.org || c.emails[0]?.value || c.phones[0]?.value || '';
      return `${head}<button class="person${pickedContacts.has(c.id) || c.id === selectedContact ? ' selected' : ''}${busyContacts.has(c.id) ? ' busy-item' : ''}" data-contact="${esc(c.id)}" draggable="true">
        <span class="avatar${c.photo ? ' has-img' : ''}">${c.photo ? `<img src="${esc(c.photo)}" alt="">` : esc(initials(c.name))}</span>
        <span class="who"><b>${esc(c.name)}</b><span>${esc(sub)}</span></span>
      </button>`;
    })
    .join('') + (q ? searchElsewhereHtml(el<HTMLInputElement>('#contact-search').value, shown.length > 0) : '');
  if (pickedContacts.size > 1) {
    renderMultiDetail();
  } else if (selectedContact && !contacts.some((c) => c.id === selectedContact)) {
    selectedContact = '';
    el('#contact-detail').innerHTML = `<div class="empty">${esc(t('contacts.noneSelected'))}</div>`;
  } else if (selectedContact) {
    renderContactDetail();
  }
}

el('#contact-search').addEventListener('input', renderContacts);
el('#contact-search').addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  el<HTMLInputElement>('#contact-search').value = '';
  renderContacts();
});

// Show one contact (from the mail search): all books, no filter, scrolled into view
async function showContact(id: string): Promise<void> {
  await ensureContacts();
  if (!contacts.some((c) => c.id === id)) return;
  currentBook = null;
  el<HTMLInputElement>('#contact-search').value = '';
  selectedContact = id;
  pickedContacts = new Set([id]);
  renderBooks();
  renderContacts();
  document.querySelector(`#contact-list [data-contact="${CSS.escape(id)}"]`)?.scrollIntoView({ block: 'center' });
}

el('#contact-list').addEventListener('click', (e) => {
  const id = (e.target as HTMLElement).closest<HTMLElement>('[data-contact]')?.dataset.contact;
  if (!id) return;
  if (e.ctrlKey || e.metaKey) {
    if (pickedContacts.has(id)) pickedContacts.delete(id);
    else pickedContacts.add(id);
  } else if (e.shiftKey && anchorContact && shownContactIds.includes(anchorContact)) {
    const [a, b] = [shownContactIds.indexOf(anchorContact), shownContactIds.indexOf(id)].sort((x, y) => x - y);
    pickedContacts = new Set(shownContactIds.slice(a, b + 1));
  } else {
    pickedContacts = new Set([id]);
  }
  if (!e.shiftKey) anchorContact = id;
  selectedContact = pickedContacts.size === 1 ? [...pickedContacts][0] : '';
  if (!pickedContacts.size) el('#contact-detail').innerHTML = `<div class="empty">${esc(t('contacts.noneSelected'))}</div>`;
  renderContacts();
});

const pickedList = () => contacts.filter((c) => pickedContacts.has(c.id));

// Several contacts selected: write to them or put them on a distribution list
function renderMultiDetail(): void {
  const picked = pickedList();
  const withMail = picked.filter((c) => c.emails.length).length;
  el('#contact-detail').innerHTML = `
    <div class="c-head"><div><h2>${esc(t('contacts.picked', { n: picked.length }))}</h2><div class="sub">${esc(t('contacts.pickedMail', { n: withMail }))}</div></div></div>
    <div class="c-actions">
      ${withMail ? `<button class="btn primary" data-picked-mail>${esc(t('contacts.writeMail'))} →</button>` : ''}
      ${withMail ? `<button class="btn ghost" data-mlist-for="">${esc(t('lists.addContact'))}</button>` : ''}
    </div>
    <p class="hint">${esc(t('contacts.dragHint'))}</p>`;
}

// Ctrl+A selects every contact shown, Esc clears the selection
document.addEventListener('keydown', (e) => {
  if (el('.app').dataset.view !== 'contacts' || document.querySelector('dialog[open]') || currentList) return;
  if ((e.target as HTMLElement).closest('input, textarea, select')) return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') {
    e.preventDefault();
    pickedContacts = new Set(shownContactIds);
    selectedContact = pickedContacts.size === 1 ? shownContactIds[0] : '';
    renderContacts();
  } else if (e.key === 'Escape' && pickedContacts.size > 1) {
    pickedContacts = new Set();
    el('#contact-detail').innerHTML = `<div class="empty">${esc(t('contacts.noneSelected'))}</div>`;
    renderContacts();
  }
});

// Drag contacts onto a distribution list (drop handling in lists.ts)
el('#contact-list').addEventListener('dragstart', (e) => {
  const row = (e.target as HTMLElement).closest<HTMLElement>('[data-contact]');
  if (!row || !e.dataTransfer) return;
  const id = row.dataset.contact!;
  if (!pickedContacts.has(id)) {
    pickedContacts = new Set([id]);
    anchorContact = id;
    el('#contact-list').querySelectorAll('.person.selected').forEach((r) => r.classList.remove('selected'));
    row.classList.add('selected');
  }
  e.dataTransfer.effectAllowed = 'copy';
  e.dataTransfer.setData('application/x-agenoras-contacts', JSON.stringify([...pickedContacts]));
  const ghost = document.createElement('div');
  ghost.className = 'drag-ghost';
  ghost.textContent = pickedContacts.size === 1 ? contacts.find((c) => c.id === id)?.name ?? '' : t('contacts.picked', { n: pickedContacts.size });
  document.body.appendChild(ghost);
  e.dataTransfer.setDragImage(ghost, 12, 12);
  setTimeout(() => ghost.remove());
});

el('#contact-detail').addEventListener('click', (e) => {
  if (!(e.target as HTMLElement).closest('[data-picked-mail]')) return;
  openCompose({ to: pickedList().filter((c) => c.emails.length).map((c) => asRecipient({ name: c.name, address: c.emails[0].value })) });
});

const C_ICO = {
  copy: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/></svg>',
  map: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21Z"/><circle cx="12" cy="9.5" r="2.5"/></svg>',
};

// Detail
function renderContactDetail(): void {
  const c = contacts.find((x) => x.id === selectedContact);
  if (!c) return;
  const book = books.find((b) => b.id === c.bookId);

  // every field with a copy button (on hover); addresses also open in OpenStreetMap
  const fields: string[] = [];
  const copyBtn = (text: string) => `<button type="button" class="icon-btn sm" data-copy="${esc(text)}" title="${esc(t('contacts.copy'))}" aria-label="${esc(t('contacts.copy'))}">${C_ICO.copy}</button>`;
  const field = (label: string, value: string, copy: string, extra = '', cls = '') =>
    `<div class="c-field${cls}"><span class="k">${esc(label)}</span>${value}<span class="c-acts">${extra}${copyBtn(copy)}</span></div>`;
  c.emails.forEach((m) => fields.push(field(`${t('field.email').toUpperCase()} · ${typeLabel(m.type)}`, `<button class="v" data-mailto="${esc(m.value)}">${esc(m.value)}</button>`, m.value)));
  c.phones.forEach((p) => fields.push(field(`${t('contacts.phone').toUpperCase()} · ${typeLabel(p.type)}`, `<span class="v">${esc(p.value)}</span>`, p.value)));
  (c.addresses ?? []).forEach((a) => {
    const map = `<button type="button" class="icon-btn sm" data-map="${esc(a.value.replace(/\n/g, ', '))}" title="${esc(t('contacts.map'))}" aria-label="${esc(t('contacts.map'))}">${C_ICO.map}</button>`;
    fields.push(field(`${t('contacts.address').toUpperCase()} · ${typeLabel(a.type)}`, `<span class="v c-addr">${esc(a.value)}</span>`, a.value, map));
  });
  (c.urls ?? []).forEach((u) => fields.push(field(t('contacts.website').toUpperCase(), `<button class="v" data-web="${esc(webUrl(u.value))}">${esc(u.value.replace(/^https?:\/\//i, '').replace(/\/$/, ''))}</button>`, u.value)));
  if (c.birthday) {
    const txt = birthdayText(c.birthday);
    fields.push(field(t('contacts.birthday').toUpperCase(), `<span class="v">${esc(txt)}</span>`, txt));
  }
  if (c.note) fields.push(field(t('field.note').toUpperCase(), `<span class="v">${esc(c.note)}</span>`, c.note, '', ' wide'));

  // Latest mails of this contact from the loaded inbox
  const addrs = new Set(c.emails.map((m) => m.value.toLowerCase()));
  const recent = mails.filter((m) => addrs.has(m.fromAddress.toLowerCase())).slice(0, 5);
  const recentHtml = recent.length
    ? `<div class="c-section">${esc(t('contacts.recentMails').toUpperCase())}</div><div>${recent
        .map((m) => `<button class="c-mail" data-open-mail="${esc(mailKey(m))}"><span>${esc(m.subject || t('mail.noSubject'))}</span><span class="when">${fmtShort(m.date)}</span></button>`)
        .join('')}</div>`
    : '';

  const sub = [c.title, c.org].filter(Boolean).join(' · ');
  el('#contact-detail').innerHTML = `
    <div class="c-head">
      <span class="c-avatar${c.photo ? ' has-img' : ''}">${c.photo ? `<img src="${esc(c.photo)}" alt="">` : esc(initials(c.name))}</span>
      <div>
        <div class="book">${esc((book ? `${book.name} · ${book.accountName}` : '').toUpperCase())}</div>
        <h2>${esc(c.name)}</h2>
        ${sub ? `<div class="sub">${esc(sub)}</div>` : ''}
      </div>
    </div>
    <div class="c-actions">
      ${c.emails[0] ? `<button class="btn primary" data-mailto="${esc(c.emails[0].value)}">${esc(t('contacts.writeMail'))} →</button>` : ''}
      <button class="btn ghost" id="btn-contact-edit">${esc(t('btn.edit'))}</button>
      ${c.emails[0] ? `<button class="btn ghost" data-mlist-for="${esc(c.id)}">${esc(t('lists.addContact'))}</button>` : ''}
      <span class="spacer"></span>
      <button type="button" class="icon-btn sm" data-contact-print aria-label="${esc(t('print.button'))}" title="${esc(t('print.buttonTip'))}">${ACT_ICONS.print}</button>
    </div>
    ${fields.length ? `<div class="c-fields">${fields.join('')}</div>` : ''}
    ${recentHtml}`;
}

el('#contact-detail').addEventListener('click', (e) => {
  const tgt = e.target as HTMLElement;
  const copy = tgt.closest<HTMLElement>('[data-copy]')?.dataset.copy;
  if (copy !== undefined) {
    navigator.clipboard.writeText(copy).then(
      () => setContactsStatus(t('contacts.copied', { text: copy.replace(/\n/g, ', ').slice(0, 60) })),
      (err) => setContactsStatus(errMsg(err)),
    );
    return;
  }
  const web = tgt.closest<HTMLElement>('[data-web]')?.dataset.web;
  if (web) return void window.open(web, '_blank'); // only http(s) gets opened (main process)
  const where = tgt.closest<HTMLElement>('[data-map]')?.dataset.map;
  if (where) {
    // like every web link: browser column or system browser (Settings → General → Open links)
    window.open(`https://www.openstreetmap.org/search?query=${encodeURIComponent(where)}`, '_blank');
    return;
  }
  const to = tgt.closest<HTMLElement>('[data-mailto]')?.dataset.mailto;
  if (to) {
    openCompose({ to });
    return;
  }
  const key = tgt.closest<HTMLElement>('[data-open-mail]')?.dataset.openMail;
  if (key) {
    setView('mail');
    openMail(key);
    return;
  }
  const photo = tgt.closest<HTMLElement>('.c-avatar.has-img img');
  if (photo) {
    const c = contacts.find((x) => x.id === selectedContact);
    showPhotoLarge((photo as HTMLImageElement).src, c?.name ?? '');
    return;
  }
  if (tgt.closest('[data-contact-print]')) return printSelectedContact();
  if (tgt.closest('#btn-contact-edit')) {
    const c = contacts.find((x) => x.id === selectedContact);
    if (c) openContactDialog(c);
  }
});

// Print one contact: all addresses and numbers with their kind, birthday, photo and note
function printContact(c: Contact): void {
  const book = books.find((b) => b.id === c.bookId);
  // the kind only when it is known (contacts made in Agenoras have none)
  const kind = (label: string, type: string) => (['work', 'home', 'cell', 'fax'].includes(type) ? `${label} · ${t(`contacts.type.${type}`)}` : label);
  openPrint(
    {
      kicker: book ? printKicker(book.name, book.accountName) : '',
      title: c.name || t('contacts.unnamed'),
      fields: [
        [t('contacts.jobTitle'), c.title],
        [t('contacts.company'), c.org],
        ...c.emails.map((m): [string, string] => [kind(t('field.email'), m.type), m.value]),
        ...c.phones.map((p): [string, string] => [kind(t('contacts.phone'), p.type), p.value]),
        ...(c.addresses ?? []).map((a): [string, string] => [kind(t('contacts.address'), a.type), a.value.replace(/\n/g, ', ')]),
        ...(c.urls ?? []).map((u): [string, string] => [t('contacts.website'), u.value]),
        [t('contacts.birthday'), c.birthday ? birthdayText(c.birthday) : ''],
      ],
      text: c.note,
      photo: c.photo,
    },
    setContactsStatus,
  );
}

function printSelectedContact(): void {
  const c = contacts.find((x) => x.id === selectedContact);
  if (c && pickedContacts.size <= 1) printContact(c);
  else printContactOverview(); // several selected: those as a list
}

// Overview: the contacts as shown (address book, filter) or only the selected ones, A–Z;
// an open distribution list prints its members
function printContactOverview(): void {
  const q = el<HTMLInputElement>('#contact-search').value.trim();
  const ql = q.toLowerCase();
  const fields: [string, string][] = [[t('print.filter'), q], [t('print.printed'), fmtLong(new Date().toISOString())]];
  const ml = currentList ? mlistOf(currentList) : null;
  if (ml) {
    const members = ml.members.filter((m) => !ql || `${m.name} ${m.address}`.toLowerCase().includes(ql));
    const rows = members.map((m) => `<tr><td>${esc(m.name || m.address)}</td><td class="ce">${esc(m.address)}</td></tr>`).join('');
    openPrint({ kicker: t('lists.title').toUpperCase(), title: ml.name, fields: [[t('print.count'), String(members.length)], ...fields], html: rows ? `<table class="pl">${rows}</table>` : '' }, setContactsStatus);
    return;
  }
  const picked = pickedContacts.size > 1;
  const list = picked ? pickedList() : contacts.filter((c) => (!currentBook || c.bookId === currentBook) && contactMatches(c, ql));
  const book = currentBook ? books.find((b) => b.id === currentBook) : null;
  const byLetter = new Map<string, Contact[]>();
  for (const c of list) {
    const letter = (c.name[0] || '#').toUpperCase();
    byLetter.set(letter, [...(byLetter.get(letter) ?? []), c]);
  }
  const lines = (xs: string[]) => xs.map(esc).join('<br>');
  const html = [...byLetter]
    .map(([letter, cs]) => {
      const rows = cs
        .map((c) => {
          const sub = [c.title, c.org].filter(Boolean).join(' · ');
          return `<tr><td><b>${esc(c.name || t('contacts.unnamed'))}</b>${sub ? `<span class="sub">${esc(sub)}</span>` : ''}</td><td class="ce">${lines(c.emails.map((m) => m.value))}</td><td class="cp">${lines(c.phones.map((p) => p.value))}</td></tr>`;
        })
        .join('');
      return `<section class="pl-sec"><h2>${esc(letter)}</h2><table class="pl">${rows}</table></section>`;
    })
    .join('');
  openPrint(
    {
      kicker: book ? book.accountName.toUpperCase() : '',
      title: picked ? t('contacts.picked', { n: list.length }) : book ? book.name : t('view.contacts'),
      fields: [[t('print.count'), String(list.length)], ...(picked ? fields.slice(1) : fields)],
      html,
    },
    setContactsStatus,
  );
}

// Contact dialog
const ctDlg = el<HTMLDialogElement>('#dlg-contact');
const ctForm = el<HTMLFormElement>('#form-contact');
const ctField = (n: string) => ctForm.elements.namedItem(n) as HTMLInputElement;
const ctBook = () => ctForm.elements.namedItem('book') as HTMLSelectElement;

// E-mails, phones, addresses, websites: one row each, with its kind and × to remove it
type RowKind = 'emails' | 'phones' | 'addresses' | 'urls';
const ROW_KINDS: Record<RowKind, { label: string; add: string; types: string[]; input: string }> = {
  emails: { label: 'field.email', add: 'contacts.addEmail', types: ['home', 'work', 'other'], input: 'type="text" inputmode="email"' },
  phones: { label: 'contacts.phone', add: 'contacts.addPhone', types: ['cell', 'home', 'work', 'fax', 'other'], input: 'type="tel"' },
  addresses: { label: 'contacts.address', add: 'contacts.addAddress', types: ['home', 'work', 'other'], input: '' },
  urls: { label: 'contacts.website', add: 'contacts.addWebsite', types: [], input: 'type="text" inputmode="url" placeholder="https://"' },
};
const ADDR_PARTS: (keyof AddressParts)[] = ['street', 'extra', 'postal', 'city', 'region', 'country'];
const rowBox = (k: RowKind) => ctDlg.querySelector<HTMLElement>(`[data-rows="${k}"]`)!;
const rowOrigin = new WeakMap<HTMLElement, Labeled & { parts?: AddressParts }>();

function addCtRow(kind: RowKind, x?: Labeled & { parts?: AddressParts }, focus = false): void {
  const def = ROW_KINDS[kind];
  const row = document.createElement('div');
  row.className = `ct-row${kind === 'addresses' ? ' addr' : ''}`;
  const now = x?.type ?? def.types[0];
  // a kind that is not offered here (a mail address marked "mobile") stays selectable
  const types = def.types.length && !def.types.includes(now) ? [...def.types, now] : def.types;
  const select = types.length ? `<select data-type aria-label="${esc(t('contacts.kind'))}">${types.map((y) => `<option value="${esc(y)}"${y === now ? ' selected' : ''}>${esc(typeName(y))}</option>`).join('')}</select>` : '';
  const fields =
    kind === 'addresses'
      ? `<div class="ct-addr">${ADDR_PARTS.map((p) => {
          const label = esc(t(`contacts.addr.${p}`));
          // the street may have several lines
          return p === 'street' ? `<textarea data-part="street" rows="1" placeholder="${label}" aria-label="${label}"></textarea>` : `<input data-part="${p}" placeholder="${label}" aria-label="${label}">`;
        }).join('')}</div>`
      : `<input data-value ${def.input} aria-label="${esc(t(def.label))}">`;
  row.innerHTML = `${select}${fields}<button type="button" class="icon-btn sm" data-row-del title="${esc(t('contacts.removeRow'))}" aria-label="${esc(t('contacts.removeRow'))}">×</button>`;
  if (kind === 'addresses') {
    const parts = x?.parts ?? { street: x?.value ?? '', extra: '', postal: '', city: '', region: '', country: '' };
    row.querySelectorAll<HTMLInputElement>('[data-part]').forEach((f) => (f.value = parts[f.dataset.part as keyof AddressParts]));
    const street = row.querySelector<HTMLTextAreaElement>('textarea')!;
    street.rows = Math.max(1, street.value.split('\n').length);
  } else row.querySelector<HTMLInputElement>('[data-value]')!.value = x?.value ?? '';
  if (x) rowOrigin.set(row, x);
  rowBox(kind).querySelector('.ct-rows-list')!.append(row);
  if (focus) row.querySelector<HTMLElement>('input, textarea')?.focus();
}

function fillCtRows(c: Contact | null): void {
  for (const kind of Object.keys(ROW_KINDS) as RowKind[]) {
    const def = ROW_KINDS[kind];
    rowBox(kind).innerHTML = `<div class="ct-rows-head"><span>${esc(t(def.label))}</span><button type="button" class="link" data-row-add="${kind}">+ ${esc(t(def.add))}</button></div><div class="ct-rows-list"></div>`;
    const list = c?.[kind] ?? [];
    list.forEach((x) => addCtRow(kind, x));
    if (!list.length && (kind === 'emails' || kind === 'phones')) addCtRow(kind);
  }
}

function readCtRows(kind: RowKind): LabeledInput[] {
  return [...rowBox(kind).querySelectorAll<HTMLElement>('.ct-row')].flatMap((row) => {
    const origin = rowOrigin.get(row);
    const was = origin && { type: origin.type, value: origin.value };
    const type = row.querySelector<HTMLSelectElement>('[data-type]')?.value ?? origin?.type ?? 'other';
    if (kind !== 'addresses') {
      const value = row.querySelector<HTMLInputElement>('[data-value]')!.value.trim();
      if (!value) return [];
      // unchanged apart from spaces around it: exactly the old value
      if (origin && value === origin.value.trim()) return [{ type, value: origin.value, was }];
      return [{ type, value: kind === 'urls' ? webUrl(value) : value, was }];
    }
    const parts = {} as AddressParts;
    row.querySelectorAll<HTMLInputElement>('[data-part]').forEach((f) => (parts[f.dataset.part as keyof AddressParts] = f.value.trim()));
    if (!Object.values(parts).some(Boolean)) return [];
    const before = origin?.parts ?? { street: origin?.value ?? '', extra: '', postal: '', city: '', region: '', country: '' };
    const same = !!origin && ADDR_PARTS.every((p) => parts[p] === before[p].replace(/\r\n?/g, '\n').trim());
    return [{ type, value: origin?.value ?? '', was, ...(same ? {} : { parts }) }];
  });
}

ctDlg.addEventListener('click', (e) => {
  const tgt = e.target as HTMLElement;
  const add = tgt.closest<HTMLElement>('[data-row-add]')?.dataset.rowAdd as RowKind | undefined;
  if (add) addCtRow(add, undefined, true);
  tgt.closest('[data-row-del]')?.closest('.ct-row')?.remove();
});

function openContactDialog(c: Contact | null): void {
  if (!c && !books.length) {
    setContactsStatus(t('contacts.addAccountFirst'));
    return;
  }
  editingContact = c;
  ctForm.reset();
  el('#contact-error').textContent = '';
  el('#contact-title').innerHTML = t(c ? 'contacts.editTitle' : 'contacts.newTitle');
  // editing: choosing another address book moves the contact there
  ctBook().innerHTML = books.map((b) => `<option value="${esc(b.id)}">${esc(b.name)} · ${esc(b.accountName)}</option>`).join('');
  ctBook().disabled = false;
  if (c) ctBook().value = c.bookId;
  else if (currentBook) ctBook().value = currentBook;
  if (c) {
    ctField('firstName').value = c.firstName;
    ctField('lastName').value = c.lastName;
    ctField('org').value = c.org;
    ctField('title').value = c.title;
    if (/^\d{4}-/.test(c.birthday)) ctField('birthday').value = c.birthday;
    ctField('note').value = c.note;
  }
  fillCtRows(c);
  // a birthday without a year does not fit the date field: shown below, kept unless a date is entered
  const noYear = !!c?.birthday && !ctField('birthday').value;
  el('#ct-bday-hint').hidden = !noYear;
  el('#ct-bday-hint').textContent = noYear ? t('contacts.noYear', { date: birthdayText(c.birthday) }) : '';
  ctPhoto = undefined;
  showCtPhoto(c?.photo ?? null);
  el<HTMLButtonElement>('#btn-contact-delete').hidden = !c;
  ctDlg.showModal();
  ctField('firstName').focus();
}

el('#btn-new-contact').addEventListener('click', () => openContactDialog(null));

// Contact photo: upload (cropped square, 256 px), remove, view large
let ctPhoto: string | null | undefined; // undefined = unchanged

function showCtPhoto(src: string | null): void {
  const box = el('#ct-photo');
  const name = [ctField('firstName').value, ctField('lastName').value].filter(Boolean).join(' ') || editingContact?.name || '';
  box.classList.toggle('has-img', !!src);
  box.innerHTML = src ? `<img src="${esc(src)}" alt="">` : name ? esc(initials(name)) : '+';
  el<HTMLButtonElement>('#ct-photo-remove').hidden = !src;
}

function photoFromFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader(); // data: URL (blob: is blocked by the CSP)
    reader.onerror = () => reject(new Error(t('contacts.photoInvalid')));
    reader.onload = () => {
      const url = String(reader.result);
      const img = new Image();
      img.onload = () => {
        const size = 256;
        const side = Math.min(img.naturalWidth, img.naturalHeight);
        const c = document.createElement('canvas');
        c.width = c.height = size;
        const x = c.getContext('2d')!;
        x.fillStyle = '#fff';
        x.fillRect(0, 0, size, size);
        x.imageSmoothingQuality = 'high';
        x.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, size, size);
        resolve(c.toDataURL('image/jpeg', 0.86));
      };
      img.onerror = () => reject(new Error(t('contacts.photoInvalid')));
      img.src = url;
    };
    reader.readAsDataURL(file);
  });
}

async function takeCtPhoto(file: File | undefined): Promise<void> {
  if (!file || !file.type.startsWith('image/')) return;
  try {
    ctPhoto = await photoFromFile(file);
    showCtPhoto(ctPhoto);
    el('#contact-error').textContent = '';
  } catch (err) {
    el('#contact-error').textContent = errMsg(err);
  }
}

el('#ct-photo').addEventListener('click', () => el<HTMLInputElement>('#ct-photo-file').click());
el('#ct-photo-pick').addEventListener('click', () => el<HTMLInputElement>('#ct-photo-file').click());
el<HTMLInputElement>('#ct-photo-file').addEventListener('change', (e) => {
  const input = e.target as HTMLInputElement;
  takeCtPhoto(input.files?.[0]).finally(() => (input.value = ''));
});
el('#ct-photo-remove').addEventListener('click', () => {
  ctPhoto = null;
  showCtPhoto(null);
});
el('#ct-photo').addEventListener('dragover', (e) => {
  e.preventDefault();
  el('#ct-photo').classList.add('drop');
});
el('#ct-photo').addEventListener('dragleave', () => el('#ct-photo').classList.remove('drop'));
el('#ct-photo').addEventListener('drop', (e) => {
  e.preventDefault();
  el('#ct-photo').classList.remove('drop');
  takeCtPhoto((e as DragEvent).dataTransfer?.files?.[0]);
});

// View the photo large (click on the picture in the contact view)
function showPhotoLarge(src: string, name: string): void {
  const ov = document.createElement('div');
  ov.className = 'photo-view';
  ov.innerHTML = `<figure><img src="${esc(src)}" alt=""><figcaption>${esc(name)}</figcaption></figure>`;
  const close = () => {
    ov.classList.add('closing');
    setTimeout(() => ov.remove(), 150);
    document.removeEventListener('keydown', onKey, true);
  };
  const onKey = (k: KeyboardEvent) => {
    if (k.key === 'Escape') {
      k.stopPropagation();
      close();
    }
  };
  ov.addEventListener('click', close);
  document.addEventListener('keydown', onKey, true);
  document.body.appendChild(ov);
}
el('#btn-contact-cancel').addEventListener('click', () => ctDlg.close());

ctForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const emails = readCtRows('emails');
  const bday = ctField('birthday').value;
  const bdayWas = editingContact?.birthday ?? '';
  const btn = el<HTMLButtonElement>('#btn-contact-save');
  savingBtn(btn, true);
  el('#contact-error').textContent = '';
  const busyId = editingContact?.id;
  if (busyId) busyContacts.add(busyId);
  paintBusyContacts();
  try {
    await window.api.contacts.save({
      bookId: ctBook().value || editingContact?.bookId || '',
      url: editingContact?.id,
      firstName: ctField('firstName').value,
      lastName: ctField('lastName').value,
      org: ctField('org').value,
      title: ctField('title').value,
      emails,
      phones: readCtRows('phones'),
      // missing in the cache of an older version: not shown, so nothing to change
      addresses: editingContact && !editingContact.addresses ? undefined : readCtRows('addresses'),
      urls: editingContact && !editingContact.urls ? undefined : readCtRows('urls'),
      birthday: bday === bdayWas || (!bday && !/^\d{4}-/.test(bdayWas)) ? undefined : bday,
      note: ctField('note').value,
      photo: ctPhoto,
    });
    const moved = !!editingContact && ctBook().value !== editingContact.bookId;
    ctDlg.close();
    if (moved) selectedContact = ''; // it has a new address there
    await loadContacts();
    if (moved) setContactsStatus(t('contacts.moved', { book: ctBook().selectedOptions[0]?.textContent ?? '' }));
    if (ctPhoto !== undefined) refreshAvatars([...emails.map((m) => m.value), ...(editingContact?.emails.map((m) => m.value) ?? [])]);
  } catch (err) {
    el('#contact-error').textContent = errMsg(err);
  } finally {
    savingBtn(btn, false);
    if (busyId) busyContacts.delete(busyId);
    paintBusyContacts();
  }
});

el('#btn-contact-delete').addEventListener('click', async () => {
  const c = editingContact;
  if (!c || !confirm(t('contacts.confirmDelete', { name: c.name }))) return;
  busyContacts.add(c.id);
  paintBusyContacts();
  try {
    await window.api.contacts.delete(c.id);
    ctDlg.close();
    selectedContact = '';
    await loadContacts();
  } catch (err) {
    el('#contact-error').textContent = errMsg(err);
  } finally {
    busyContacts.delete(c.id);
    paintBusyContacts();
  }
});

// Add CardDAV account
const cardDlg = el<HTMLDialogElement>('#dlg-card-add');
const cardForm = el<HTMLFormElement>('#form-card-add');
const cardField = (n: string) => cardForm.elements.namedItem(n) as HTMLInputElement;

// Opened from Settings → Accounts
let editingCardAcc: string | null = null; // set = edit login

function setCardDialogMode(edit: boolean): void {
  cardDlg.querySelector('h2')!.innerHTML = t(edit ? 'dav.editTitle' : 'contacts.connectTitle');
  cardField('password').required = !edit;
  cardField('password').placeholder = edit ? t('account.passKeep') : '';
  el('#btn-card-add-save').textContent = t(edit ? 'btn.saveConnect' : 'btn.connect');
}

function openAddCardAccount(): void {
  editingCardAcc = null;
  cardForm.reset();
  setCardDialogMode(false);
  fillLocalDav(cardForm, null, false, el('#btn-card-add-save'));
  el('#card-add-error').textContent = '';
  cardDlg.showModal();
}

function openEditCardAccount(acc: CalAccount): void {
  editingCardAcc = acc.id;
  cardForm.reset();
  setCardDialogMode(true);
  cardField('name').value = acc.name;
  cardField('serverUrl').value = acc.serverUrl;
  cardField('username').value = acc.username;
  fillLocalDav(cardForm, acc, true, el('#btn-card-add-save'));
  el('#card-add-error').textContent = '';
  cardDlg.showModal();
}
el('#btn-card-add-cancel').addEventListener('click', () => cardDlg.close());
cardField('local').addEventListener('change', () => syncLocalDav(cardForm, !!editingCardAcc, el('#btn-card-add-save')));

cardForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = el<HTMLButtonElement>('#btn-card-add-save');
  btn.disabled = true;
  btn.textContent = t('btn.connecting');
  el('#card-add-error').textContent = '';
  try {
    const input = {
      name: cardField('name').value.trim(),
      serverUrl: cardField('serverUrl').value.trim(),
      username: cardField('username').value.trim(),
      password: cardField('password').value,
    };
    if (editingCardAcc) await window.api.contacts.updateAccount(editingCardAcc, input);
    else if (cardField('local').checked) await window.api.contacts.addLocalAccount(input.name);
    else await window.api.contacts.addAccount(input);
    cardDlg.close();
    await loadContacts();
  } catch (err) {
    el('#card-add-error').textContent = errMsg(err);
  } finally {
    btn.disabled = false;
    syncLocalDav(cardForm, !!editingCardAcc, btn);
  }
});

// Load contacts from the cache at startup for recipient suggestions
window.api.contacts
  .cached()
  .then((c) => {
    if (!contacts.length) contacts = c.contacts;
  })
  .catch(() => {});

// From a mail: create a new contact from a sender/recipient (dialog prefilled)
window.api.contacts.onCreateFrom((name, email) => void readerCreateContact?.(name, email));
readerCreateContact = async (name: string, email: string) => {
  setView('contacts');
  await ensureContacts();
  openContactDialog(null);
  if (!ctDlg.open) return; // no address book available
  const parts = name.replace(/^"|"$/g, '').trim().split(/\s+/);
  ctField('firstName').value = parts.length > 1 ? parts.slice(0, -1).join(' ') : parts[0] || '';
  ctField('lastName').value = parts.length > 1 ? parts[parts.length - 1] : '';
  rowBox('emails').querySelector<HTMLInputElement>('[data-value]')!.value = email;
  const domain = email.split('@')[1] ?? '';
  if (domain && !/gmail|gmx|bluewin|outlook|hotmail|yahoo|icloud|me\.com|sunrise|hispeed|proton/i.test(domain)) {
    ctField('org').placeholder = domain.split('.').slice(-2, -1)[0] ?? '';
  }
};
