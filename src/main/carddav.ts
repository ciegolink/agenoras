import { DAVAddressBook, DAVClient } from 'tsdav';
import { davError } from './caldav';
import { failedAgain, succeeded } from './netretry';
import crypto from 'node:crypto';
import { DavAccount, getDavAccount, getDavPassword, listDavAccounts } from './davaccounts';
import { getKv, setKv } from './cache';
import { t } from './i18n';
import { log, resolved } from './log';
import { isLocalDav, localClient } from './localdav';
import { buildVCard, Contact, ContactInput, parseVCard } from './vcard';

export type { Contact, ContactInput } from './vcard';

export interface AddressBookInfo {
  id: string; // = address book URL
  accountId: string;
  accountName: string;
  name: string;
}

interface Conn {
  client: DAVClient;
  books: DAVAddressBook[];
}

const conns = new Map<string, Conn>();
const bookIndex = new Map<string, { accountId: string; book: DAVAddressBook }>();
const rawCards = new Map<string, { data: string; etag: string; bookId: string; contact: Contact }>();

const getAcc = (id: string) => getDavAccount('carddav', id);

function davClient(serverUrl: string, username: string, password: string): DAVClient {
  return new DAVClient({ serverUrl, credentials: { username, password }, authMethod: 'Basic', defaultAccountType: 'carddav' });
}

export async function testCardDav(serverUrl: string, username: string, password: string): Promise<void> {
  const client = davClient(serverUrl, username, password);
  await client.login();
  const books = await client.fetchAddressBooks();
  if (!books.length) throw new Error(t('err.noBooks'));
}

const connecting = new Map<string, Promise<Conn>>();

// Discovery runs once per account; a refresh only reloads the address book list
function getConn(acc: DavAccount, refresh = false): Promise<Conn> {
  const existing = conns.get(acc.id);
  if (existing && !refresh) return Promise.resolve(existing);
  let p = connecting.get(acc.id);
  if (!p) {
    p = connect(acc, existing).finally(() => connecting.delete(acc.id));
    connecting.set(acc.id, p);
  }
  return p;
}

async function connect(acc: DavAccount, existing?: Conn): Promise<Conn> {
  if (existing) {
    try {
      existing.books = await existing.client.fetchAddressBooks();
      for (const book of existing.books) bookIndex.set(book.url, { accountId: acc.id, book });
      return existing;
    } catch {
      // session gone or server moved: log in again below
    }
  }
  const client = isLocalDav(acc) ? (localClient(acc.id, acc.name) as DAVClient) : davClient(acc.serverUrl, acc.username, await getDavPassword('carddav', acc.id));
  await client.login();
  const conn = { client, books: await client.fetchAddressBooks() };
  conns.set(acc.id, conn);
  for (const book of conn.books) bookIndex.set(book.url, { accountId: acc.id, book });
  return conn;
}

export function forgetCardAccount(id: string): void {
  conns.delete(id);
  for (const [url, v] of bookIndex) if (v.accountId === id) bookIndex.delete(url);
}

// Fetch, save, delete
export async function listContacts(): Promise<{
  books: AddressBookInfo[];
  contacts: Contact[];
  errors: { accountId: string; message: string }[];
}> {
  const books: AddressBookInfo[] = [];
  const contacts: Contact[] = [];
  const errors: { accountId: string; message: string }[] = [];
  const cached = getKv<{ books: AddressBookInfo[]; contacts: Contact[] }>('contacts') ?? { books: [], contacts: [] };

  for (const acc of listDavAccounts('carddav')) {
    try {
      const { client, books: davBooks } = await getConn(acc, true);
      for (const book of davBooks) {
        const name = typeof book.displayName === 'string' && book.displayName ? book.displayName : t('view.contacts');
        books.push({ id: book.url, accountId: acc.id, accountName: acc.name, name });
        for (const card of await client.fetchVCards({ addressBook: book })) {
          if (typeof card.data !== 'string' || !card.data) continue;
          try {
            const c = parseVCard(card.data, card.url, book.url, acc.id);
            if (!c) continue;
            rawCards.set(card.url, { data: card.data, etag: card.etag ?? '', bookId: book.url, contact: c });
            contacts.push(c);
          } catch (err) {
            console.error('Unreadable vCard:', card.url, (err as Error).message);
          }
        }
      }
      succeeded(`card:${acc.id}`);
      resolved('CardDAV', acc.name);
    } catch (err) {
      if (failedAgain(`card:${acc.id}`)) {
        errors.push({ accountId: acc.id, message: davError(err) });
        log('error', 'CardDAV', acc.name, errors[errors.length - 1].message);
      }
      books.push(...cached.books.filter((b) => b.accountId === acc.id)); // offline: cache
      contacts.push(...cached.contacts.filter((c) => c.accountId === acc.id));
    }
  }

  contacts.sort((a, b) => a.name.localeCompare(b.name, 'de'));
  setKv('contacts', { books, contacts });
  return { books, contacts, errors };
}

export function cachedContacts(): { books: AddressBookInfo[]; contacts: Contact[] } {
  const accIds = new Set(listDavAccounts('carddav').map((a) => a.id));
  const c = getKv<{ books: AddressBookInfo[]; contacts: Contact[] }>('contacts') ?? { books: [], contacts: [] };
  return { books: c.books.filter((b) => accIds.has(b.accountId)), contacts: c.contacts.filter((x) => accIds.has(x.accountId)) };
}

async function check(res: Response): Promise<void> {
  if (!res.ok) throw new Error(res.status === 412 ? t('err.contactChanged') : `HTTP ${res.status} ${res.statusText}`);
}

async function connFor(bookId: string): Promise<{ client: DAVClient; book: DAVAddressBook }> {
  const entry = bookIndex.get(bookId);
  const acc = entry && getAcc(entry.accountId);
  if (!entry || !acc) throw new Error(t('err.bookUnreachable'));
  const { client } = await getConn(acc);
  return { client, book: entry.book };
}

export async function saveContact(input: ContactInput): Promise<void> {
  if (!input.firstName.trim() && !input.lastName.trim() && !input.org.trim()) throw new Error(t('err.nameRequired'));
  if (input.url) {
    const raw = rawCards.get(input.url);
    if (!raw) throw new Error(t('err.contactNotLoaded'));
    // another address book chosen: create it there (with everything the card holds), then remove the old one
    if (input.bookId && input.bookId !== raw.bookId) {
      const to = await connFor(input.bookId);
      await check(await to.client.createVCard({ addressBook: to.book, filename: `${crypto.randomUUID()}.vcf`, vCardString: buildVCard(input, raw) }));
      const from = await connFor(raw.bookId);
      await check(await from.client.deleteVCard({ vCard: { url: input.url, etag: raw.etag } }));
      rawCards.delete(input.url);
      return;
    }
    const { client } = await connFor(raw.bookId);
    await check(await client.updateVCard({ vCard: { url: input.url, etag: raw.etag, data: buildVCard(input, raw) } }));
    return;
  }
  const { client, book } = await connFor(input.bookId);
  const uid = crypto.randomUUID();
  await check(await client.createVCard({ addressBook: book, filename: `${uid}.vcf`, vCardString: buildVCard(input) }));
}

export async function deleteContact(url: string): Promise<void> {
  const raw = rawCards.get(url);
  if (!raw) throw new Error(t('err.contactNotLoaded'));
  const { client } = await connFor(raw.bookId);
  await check(await client.deleteVCard({ vCard: { url, etag: raw.etag } }));
  rawCards.delete(url);
}
