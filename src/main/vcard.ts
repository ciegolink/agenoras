// vCards (contacts): read them, and write changes back without touching anything else on the card.
import ICAL from 'ical.js';
import crypto from 'node:crypto';
import { t } from './i18n';

export interface Labeled {
  type: string; // work | home | cell | fax | other
  value: string;
}

export interface AddressParts {
  street: string;
  extra: string;
  postal: string;
  city: string;
  region: string;
  country: string;
}

export interface Contact {
  id: string; // = vCard URL
  bookId: string;
  accountId: string;
  name: string;
  firstName: string;
  lastName: string;
  org: string;
  title: string;
  emails: Labeled[];
  phones: Labeled[];
  addresses: (Labeled & { parts: AddressParts })[]; // value = the lines joined with "\n"
  urls: Labeled[];
  note: string;
  birthday: string; // YYYY-MM-DD, or --MM-DD without a year
  photo?: string; // data: URL if the vCard has an embedded photo
}

// A row of the contact dialog. was = the entry it started as (missing = new row)
export interface LabeledInput extends Labeled {
  was?: Labeled;
  parts?: AddressParts; // addresses: only if new or changed
}

export interface ContactInput {
  bookId: string;
  url?: string; // set = edit
  firstName: string;
  lastName: string;
  org: string;
  title: string;
  emails: LabeledInput[];
  phones: LabeledInput[];
  addresses?: LabeledInput[]; // undefined = unchanged
  urls?: LabeledInput[]; // undefined = unchanged
  birthday?: string; // undefined = unchanged, '' = remove
  note: string;
  photo?: string | null; // undefined = unchanged, null = remove, data:image/...;base64,... = new photo
}

// Read vCard
function typeOf(p: ICAL.Property): string {
  const raw = p.getParameter('type');
  const types = (Array.isArray(raw) ? raw : raw ? [raw] : []).map((t) => String(t).toLowerCase());
  // fax before work: "WORK,FAX" is a fax number
  for (const t of ['fax', 'cell', 'mobile', 'work', 'home']) if (types.includes(t)) return t === 'mobile' ? 'cell' : t;
  return 'other';
}

function text(v: unknown): string {
  if (v == null) return '';
  if (Array.isArray(v)) return v.filter(Boolean).join(', ');
  return String(v).replace(/\\;/g, ';'); // ical.js leaves "\;" as it is
}

// Postal address (ADR: post box; extended; street; locality; region; postal code; country) as lines:
// street (and extended), "8000 Zürich", region, country
function addressOf(p: ICAL.Property): { value: string; parts: AddressParts } {
  const v = p.getFirstValue() as unknown;
  const f = (Array.isArray(v) ? v : String(v ?? '').split(';')).map((x) => (Array.isArray(x) ? x.filter(Boolean).join(', ') : String(x ?? '')).trim());
  const [pobox, ext, street, locality, region, postal, country] = f;
  return {
    value: [street, ext, pobox, [postal, locality].filter(Boolean).join(' '), region, country].filter(Boolean).join('\n'),
    parts: { street: street ?? '', extra: ext ?? '', postal: postal ?? '', city: locality ?? '', region: region ?? '', country: country ?? '' },
  };
}

// Photo from the vCard (v4: data: URI, v3: ENCODING=b + TYPE). Links to web servers are not loaded.
function photoOf(comp: ICAL.Component): string | undefined {
  const p = comp.getFirstProperty('photo');
  if (!p) return undefined;
  let v = p.getFirstValue() as unknown;
  if (v && typeof v === 'object' && 'value' in (v as object)) v = (v as { value: unknown }).value;
  const s = String(v ?? '').replace(/\s+/g, '');
  if (!s || s.length > 300_000) return undefined;
  if (/^data:image\/(png|jpe?g|gif|webp);base64,/i.test(s)) return s;
  if (/^[a-z]+:/i.test(s)) return undefined; // http: or similar
  const type = String(p.getParameter('type') ?? 'jpeg').toLowerCase().replace(/^image\//, '');
  return `data:image/${/png|gif|webp/.test(type) ? type : 'jpeg'};base64,${s}`;
}

export function parseVCard(data: string, url: string, bookId: string, accountId: string): Contact | null {
  const jcal = ICAL.parse(data);
  const first = typeof jcal[0] === 'string' ? jcal : jcal[0];
  const comp = new ICAL.Component(first);
  if (comp.name !== 'vcard') return null;

  const n = comp.getFirstPropertyValue('n') as unknown;
  const parts = Array.isArray(n) ? n.map(text) : String(n ?? '').split(';');
  const lastName = parts[0] ?? '';
  const firstName = parts[1] ?? '';
  const fn = text(comp.getFirstPropertyValue('fn'));

  const emails = comp.getAllProperties('email').map((p) => ({ type: typeOf(p), value: text(p.getFirstValue()) })).filter((e) => e.value);
  const phones = comp
    .getAllProperties('tel')
    .map((p) => ({ type: typeOf(p), value: text(p.getFirstValue()).replace(/^tel:/i, '') }))
    .filter((t) => t.value);
  const org = comp.getFirstPropertyValue('org') as unknown;
  const addresses = comp.getAllProperties('adr').map((p) => ({ type: typeOf(p), ...addressOf(p) })).filter((a) => a.value);

  return {
    id: url,
    bookId,
    accountId,
    name: fn || [firstName, lastName].filter(Boolean).join(' ') || emails[0]?.value || t('contacts.unnamed'),
    firstName,
    lastName,
    org: Array.isArray(org) ? org.filter(Boolean).join(' · ') : text(org),
    title: text(comp.getFirstPropertyValue('title')),
    emails,
    phones,
    addresses,
    urls: comp.getAllProperties('url').map((p) => ({ type: typeOf(p), value: text(p.getFirstValue()) })).filter((u) => u.value),
    note: text(comp.getFirstPropertyValue('note')),
    birthday: text(comp.getFirstPropertyValue('bday')).replace(/^(\d{4})(\d\d)(\d\d)/, '$1-$2-$3').slice(0, 10).replace(/^1604-/, '--'), // 1604 = Apple's "no year"
    photo: photoOf(comp),
  };
}

// Write vCard. Works on the lines of the card: only what was changed is written anew, everything else
// (middle names, titles, departments, several types, Apple's own labels, unknown fields) stays as it is.
interface Line {
  raw: string;
  group: string; // "item1" of "item1.TEL"
  name: string;
  params: string[];
  value: string;
}

// Split at a character outside quotes / not escaped
function splitAt(s: string, sep: string): string[] {
  const out = [''];
  let quoted = false;
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '"') quoted = !quoted;
    if (s[i] === sep && !quoted) out.push('');
    else out[out.length - 1] += s[i];
  }
  return out;
}
// a line that parseVCard also reads as an entry (it leaves out empty ones): keeps both lists in step
function counts(kind: Kind, value: string): boolean {
  if (kind === 'TEL') return !!value.replace(/^tel:/i, '');
  if (kind === 'ADR') return splitValue(value).some((f) => f.replace(/\\,/g, '').replace(/,/g, '').trim());
  return !!value;
}

const splitValue = (v: string): string[] => v.match(/(?:\\.|[^;\\])*(?:;|$)/gs)?.slice(0, -1).map((x) => x.replace(/;$/, '')) ?? [];

function parseLine(raw: string): Line {
  const [head] = splitAt(raw, ':');
  const [full, ...params] = splitAt(head, ';');
  const dot = full.lastIndexOf('.');
  return { raw, group: dot > 0 ? full.slice(0, dot).toLowerCase() : '', name: full.slice(dot + 1).toUpperCase(), params, value: raw.slice(head.length + 1) };
}

const escVal = (v: string) => v.replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');

function fold(line: string): string {
  const out: string[] = [];
  for (let i = 0; i < line.length; ) {
    let end = i + (i ? 73 : 74);
    if (/[\uD800-\uDBFF]/.test(line[end - 1] ?? '')) end--; // never cut an emoji in half
    out.push((i ? ' ' : '') + line.slice(i, end));
    i = end;
  }
  return out.join('\r\n');
}

const TYPES = new Set(['work', 'home', 'cell', 'mobile', 'fax']);
function withType(params: string[], type: string): string[] {
  const out: string[] = [];
  for (const p of params) {
    const m = /^type=(.*)$/i.exec(p);
    if (!m) {
      if (!TYPES.has(p.toLowerCase())) out.push(p); // old style: "TEL;HOME"
      continue;
    }
    const rest = m[1].replace(/"/g, '').split(',').filter((x) => x && !TYPES.has(x.toLowerCase()));
    if (rest.length) out.push(`TYPE=${rest.join(',')}`);
  }
  if (TYPES.has(type)) out.push(`TYPE=${type.toUpperCase()}`);
  return out;
}

type Kind = 'EMAIL' | 'TEL' | 'ADR' | 'URL';

// One entry as a line; old = the line it replaces
function entryLine(kind: Kind, x: LabeledInput, old?: Line): string {
  let params = old ? [...old.params] : [];
  if (!old || x.type !== x.was?.type) params = withType(params, x.type);
  let value = old?.value ?? '';
  if (kind === 'ADR') {
    if (x.parts) {
      const a = x.parts;
      value = [splitValue(value)[0] ?? '', ...[a.extra, a.street, a.city, a.region, a.postal, a.country].map((v) => escVal(String(v ?? '').trim()))].join(';');
      params = params.filter((p) => !/^label=/i.test(p)); // the printed form of the old address
    }
  } else if (!old || x.value !== x.was?.value) {
    value = kind === 'URL' ? x.value.trim().replace(/\s+/g, '%20') : escVal(x.value.trim());
    params = params.filter((p) => !/^value=/i.test(p)); // "tel:+41…" becomes plain text
  }
  const name = old ? old.raw.slice(0, old.raw.search(/[;:]/)) : kind;
  return `${[name, ...params].join(';')}:${value}`;
}

const filled = (x: LabeledInput) => (x.parts ? Object.values(x.parts).some((v) => String(v ?? '').trim()) : !!x.value.trim());

export function buildVCard(input: ContactInput, existing?: { data: string; contact: Contact }): string {
  const prev = existing?.contact;
  let lines: Line[] = existing
    ? existing.data
        .replace(/\r?\n[ \t]/g, '') // unfold
        .split(/\r?\n/)
        .filter(Boolean)
        .map(parseLine)
        .filter((l) => !['END', 'REV', 'PRODID'].includes(l.name))
    : ['BEGIN:VCARD', 'VERSION:3.0', `UID:${crypto.randomUUID()}`].map(parseLine);
  const v4 = lines.some((l) => l.name === 'VERSION' && /^4/.test(l.value));

  // fields that exist once: replace the first line, add it or take it out
  const set = (name: string, line: string | null) => {
    const i = lines.findIndex((l) => l.name === name);
    if (i >= 0) lines.splice(i, 1, ...(line ? [parseLine(line)] : []));
    else if (line) lines.push(parseLine(line));
  };
  const first = input.firstName.trim();
  const last = input.lastName.trim();
  const org = input.org.trim();
  const has = (name: string) => lines.some((l) => l.name === name);
  const noName = () => (lines = lines.filter((l) => l.name !== 'FN'));
  if (!prev || first !== prev.firstName.trim() || last !== prev.lastName.trim()) {
    // middle name, title and suffix are not in the dialog: keep them
    const [, , middle = '', prefix = '', suffix = ''] = splitValue(lines.find((l) => l.name === 'N')?.value ?? '');
    set('N', `N:${escVal(last)};${escVal(first)};${middle};${prefix};${suffix}`);
    noName();
    // "Dr." and the like only if the shown name had it before
    const words = (v: string) => v.split(/(?<!\\),/).join(' ');
    const shown = (v: string) => (v && prev?.name.includes(words(v).replace(/\\(.)/g, '$1')) ? words(v) : '');
    const full = [shown(prefix), escVal(first), shown(middle), escVal(last), shown(suffix)].filter(Boolean).join(' ');
    if (first || last) set('FN', `FN:${full}`);
  }
  // a company goes by its name: rename it along
  if (prev && !first && !last && org !== prev.org.trim() && prev.name === prev.org) noName();
  if (!has('FN')) set('FN', `FN:${escVal([first, last].filter(Boolean).join(' ') || org || input.emails.find(filled)?.value.trim() || t('contacts.unnamed'))}`);
  // shown as "Company · Department"
  if (org !== (prev?.org.trim() ?? '')) set('ORG', org ? `ORG:${org.split(' · ').map(escVal).join(';')}` : null);
  const title = input.title.trim();
  if (title !== (prev?.title.trim() ?? '')) set('TITLE', title ? `TITLE:${escVal(title)}` : null);
  // the text field turns \r\n into \n
  const note = input.note.trim();
  if (note !== (prev?.note.replace(/\r\n?/g, '\n').trim() ?? '')) set('NOTE', note ? `NOTE:${escVal(note)}` : null);
  if (input.birthday !== undefined && input.birthday !== (prev?.birthday ?? '')) {
    const ok = /^\d{4}-\d{2}-\d{2}$/.test(input.birthday);
    set('BDAY', ok ? `BDAY:${v4 ? input.birthday.replace(/-/g, '') : input.birthday}` : null);
  }

  // e-mail, phone, address, website: each row finds the line it came from
  const lists: [Kind, LabeledInput[] | undefined, Labeled[]][] = [
    ['EMAIL', input.emails, prev?.emails ?? []],
    ['TEL', input.phones, prev?.phones ?? []],
    ['ADR', input.addresses, prev?.addresses ?? []],
    ['URL', input.urls, prev?.urls ?? []],
  ];
  for (const [kind, rows, before] of lists) {
    if (!rows) continue;
    const own = lines.filter((l) => l.name === kind && counts(kind, l.value)); // same order as "before"
    const used = new Set<number>();
    const added: Line[] = [];
    for (const x of rows.filter(filled)) {
      const find = (type?: string) => before.findIndex((b, n) => !used.has(n) && b.value === x.was?.value && (!type || b.type === type));
      let i = x.was ? find(x.was.type) : -1;
      if (i < 0 && x.was) i = find(); // kind read differently by an older version
      const old = own[i];
      if (!old) {
        added.push(parseLine(entryLine(kind, { ...x, was: undefined })));
        continue;
      }
      used.add(i);
      if (x.type === x.was!.type && x.value === x.was!.value && !x.parts) continue; // untouched
      lines[lines.indexOf(old)] = parseLine(entryLine(kind, x, old));
      // own label ("School") of Apple: replaced by the chosen type
      if (old.group && x.type !== x.was!.type) lines = lines.filter((l) => !(l.group === old.group && l.name === 'X-ABLABEL'));
    }
    // removed rows, with what belongs to them (label)
    own.forEach((l, i) => {
      if (used.has(i)) return;
      lines = lines.filter((x) => x !== l);
      if (l.group && !lines.some((x) => x.group === l.group && !x.name.startsWith('X-AB'))) lines = lines.filter((x) => x.group !== l.group);
    });
    lines.push(...added);
  }

  if (input.photo !== undefined) {
    lines = lines.filter((l) => l.name !== 'PHOTO');
    const m = /^data:image\/(png|jpe?g|gif|webp);base64,(.+)$/i.exec(input.photo ?? '');
    if (m) {
      const type = m[1].toLowerCase().replace('jpg', 'jpeg');
      lines.push(parseLine(v4 ? `PHOTO:data:image/${type};base64,${m[2]}` : `PHOTO;ENCODING=b;TYPE=${type.toUpperCase()}:${m[2]}`));
    }
  }
  const rev = `REV:${new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '')}`;
  return [...lines.map((l) => l.raw), rev, 'PRODID:-//Agenoras//Agenoras//DE', 'END:VCARD'].map(fold).join('\r\n') + '\r\n';
}
