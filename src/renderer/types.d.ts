interface Account {
  id: string;
  name: string;
  email: string;
  host: string;
  port: number;
  secure: boolean;
  user: string;
  smtpHost: string;
  smtpPort: number;
  smtpSecure: boolean;
  color: string;
  private?: boolean; // protected by a PIN
  autoLockMin?: number;
  protocol?: 'imap' | 'pop3'; // incoming mail (missing = IMAP)
  leaveOnServer?: boolean; // POP3: keep a copy on the server
  deleteAfterDays?: number; // POP3: delete the server copy after N days (0 = never)
  oauth?: 'microsoft' | 'google'; // signed in via Microsoft/Google instead of a password
}

interface AiState {
  enabled: boolean;
  model: string;
  lang: string; // output language: auto | de-CH | de-DE | en | fr | it
  translateLang: string; // default translation target, '' = app language
  ready: boolean; // enabled and the active model is downloaded
  proofBySentence: boolean; // small model: sentence by sentence, bigger one: whole paragraphs
  models: { id: string; name: string; size: number; downloaded: boolean; fits: boolean }[];
  download: { id: string; received: number; total: number } | null;
}

interface LogEntry {
  id: number;
  time: string;
  level: 'error' | 'warn';
  source: string;
  account: string;
  message: string;
  count: number;
}

interface LogState {
  total: number;
  unseen: number;
}

interface PrivacyState {
  locked: number; // private accounts currently locked
  unlocked: number; // private accounts currently open
}

interface NewAccountInput {
  name: string;
  email: string;
  host: string;
  port: number;
  secure: boolean;
  user: string;
  smtpHost: string;
  smtpPort: number;
  smtpSecure: boolean;
  pass: string;
  color?: string;
  pin?: string;
  autoLockMin?: number;
  protocol?: 'imap' | 'pop3';
  leaveOnServer?: boolean;
  deleteAfterDays?: number;
}

interface OutgoingMail {
  identityId: string;
  to: string[];
  cc: string[];
  bcc: string[];
  subject: string;
  text: string;
  inReplyTo?: string;
  references?: string[];
  files?: string[];
  html?: string;
  priority?: Priority;
  forward?: { accountId: string; folder: string; uid: number; indexes: number[] };
  extraAttachments?: { filename: string; content: string; contentType: string }[];
  individual?: { to: string; subject: string; text: string; html?: string }[];
  draftHtml?: string;
  htmlSource?: string;
  layout?: boolean;
  answers?: MailRef & { kind: 'reply' | 'forward'; messageId?: string };
}

interface OutboxItem {
  id: string;
  accountId: string;
  from: string;
  to: string[];
  subject: string;
  status: 'sending' | 'failed' | 'scheduled';
  sendAt?: string; // "send later"
  done: number;
  total: number;
  error: string;
  created: string;
  editable: boolean;
}

interface SendResult {
  sent: number;
  failed: { to: string; message: string }[];
}

interface Identity {
  id: string;
  accountId: string;
  name: string;
  email: string;
  signature: string;
  signatureHtml?: string;
  layoutHtml?: string; // own HTML around the text of a reply
  layoutNew?: boolean;
  primary: boolean;
  aliasPattern?: string; // dynamic aliases: regex for the whole address
}

interface Template {
  id: string;
  name: string;
  subject: string;
  body: string;
  html?: string;
}

interface FolderInfo {
  path: string;
  name: string;
  depth: number;
  specialUse: string;
  unseen: number;
  selectable: boolean;
}

interface PickedFile {
  path: string;
  name: string;
  size: number;
}

// What the main window passes to the compose window
interface ComposeOpts {
  accountId?: string;
  matchAddresses?: string[]; // addresses of the original mail → pick the matching sender (alias)
  deliveredTo?: string[]; // where the server delivered the original (checked after To/Cc, for dynamic aliases)
  to?: string | string[];
  cc?: string | string[];
  bcc?: string | string[];
  subject?: string;
  body?: string; // plain text, e.g. from a mailto: link
  quoteHtml?: string; // quoted/forwarded part, goes below the signature
  inReplyTo?: string;
  references?: string[];
  mode?: 'new' | 'reply' | 'replyAll' | 'forward';
  sendMode?: 'all' | 'each'; // preselect "Individually to each"
  forward?: { accountId: string; folder: string; uid: number; attachments: { filename: string; size: number }[] };
  files?: PickedFile[];
  attachData?: { filename: string; content: string; contentType: string }[]; // e.g. an event as .ics
  html?: string; // the whole editor content as it was (a mail from the outbox, signature included)
  htmlSource?: string; // written as HTML code (outbox): opens in HTML mode again
  layout?: boolean; // from the outbox: with the sender's layout or not
  sendAt?: string; // from the outbox: it was to be sent at this time
  source?: MailRef & { messageId?: string }; // the mail replied to or forwarded – gets marked after sending
}

interface MailSummary {
  accountId: string;
  folder: string;
  uid: number;
  from: string;
  fromAddress: string;
  toName?: string;
  subject: string;
  date: string;
  seen: boolean;
  hasAttachments: boolean;
  priority?: Priority;
  messageId?: string;
  inReplyTo?: string;
  beyond?: boolean; // unread, further back than the newest ones (see fetchFolder)
  flagged?: boolean;
  answered?: boolean;
  forwarded?: boolean;
  toAddress?: string;
}

interface RuleCondition {
  field: 'from' | 'to' | 'subject' | 'any';
  op: 'contains' | 'equals' | 'startsWith' | 'endsWith';
  value: string;
}

interface MailRule {
  id: string;
  name: string;
  enabled: boolean;
  accountId: string;
  match: 'all' | 'any';
  conditions: RuleCondition[];
  hasAttachment: boolean;
  actions: { move?: string; read?: boolean; flag?: boolean; label?: string; delete?: boolean; spam?: boolean };
  stop: boolean;
}

interface PreviewData {
  token: string;
  name: string;
  size: number;
  kind: 'pdf' | 'image' | 'text' | 'none';
  canOpen: boolean;
  url?: string;
  text?: string;
  cut?: boolean;
}
interface WebDownload {
  id: string;
  name: string;
  received: number;
  total: number; // 0 = unknown
  speed: number; // bytes per second
  state: 'progressing' | 'completed' | 'cancelled' | 'interrupted';
  paused: boolean;
  saved: boolean; // a place to save was chosen
}
interface PrintOpts {
  pageSize: 'A4' | 'Letter';
  landscape: boolean;
}
interface SavedSearch {
  id: string;
  name: string;
  query: string;
  account: string | null;
}
interface MailLabel {
  id: string;
  name: string;
  color: string;
}

type Priority = 'high' | 'normal' | 'low';
interface NotifySettings {
  enabled: boolean;
  sound: string; // 'builtin' | 'none' | sound ID
  volume: number;
  perAccount: Record<string, string>; // '' or missing = default
  desktop?: boolean;
  desktopOff?: string[];
  background?: boolean;
  sentSound?: string;
}
type MailRef = { accountId: string; folder: string; uid: number };

interface MailDetail {
  accountId: string;
  folder: string;
  uid: number;
  subject: string;
  fromName: string;
  fromAddress: string;
  to: string;
  toList: string[];
  ccList: string[];
  deliveredTo?: string[]; // Delivered-To / X-Original-To (dynamic aliases)
  fileName?: string; // opened from an .eml file (accountId "eml:…")
  replyTo: string;
  messageId: string;
  references: string[];
  date: string;
  html: string | null;
  text: string;
  priority?: Priority;
  remoteImages?: boolean; // HTML contains external images
  imagesLoaded?: boolean; // … and they were loaded
  invite?: InviteInfo | null;
  unsubscribe?: { url?: string; mail?: string };
  attachments: { filename: string; size: number; contentType: string }[];
}

interface ListMember {
  name: string;
  address: string;
}

interface MailList {
  id: string;
  name: string;
  members: ListMember[];
}

interface RssFeed {
  id: string;
  name: string;
  url: string;
  siteUrl: string;
  username: string;
}

interface RssFeedInput {
  name: string;
  url: string;
  username: string;
  password: string;
}

interface RssItem {
  key: string;
  feedId: string;
  title: string;
  link: string;
  date: string;
  author: string;
  snippet: string;
  read: boolean;
  archived?: boolean;
  flagged?: boolean;
}

interface CalAccount {
  id: string;
  name: string;
  serverUrl: string;
  username: string;
}

interface CalendarInfo {
  id: string;
  accountId: string;
  accountName: string;
  name: string;
  color: string;
}

interface CalEvent {
  id: string;
  calendarId: string;
  url: string;
  title: string;
  location: string;
  description: string;
  start: string;
  end: string;
  allDay: boolean;
  recurring: boolean;
  occurrence?: string;
  rrule?: RRuleInfo | null;
  organizer?: Person | null;
  attendees?: Person[];
  uid?: string;
}

interface Person {
  email: string;
  name: string;
  partstat?: string;
}

interface InviteInfo {
  method: string;
  uid: string;
  sequence: number;
  summary: string;
  location: string;
  description: string;
  start: string;
  end: string;
  allDay: boolean;
  recurring: boolean;
  organizer: Person | null;
  attendees: Person[];
}

interface RRuleInfo {
  freq: 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'YEARLY';
  interval: number;
  byday: string[];
  until?: string;
  count?: number;
  custom?: boolean;
}

interface EventInput {
  calendarId: string;
  url?: string;
  title: string;
  location: string;
  description: string;
  start: string;
  end: string;
  allDay: boolean;
  rrule?: RRuleInfo | null;
  scope?: 'series' | 'occurrence';
  occurrence?: string;
  origStart?: string;
  attendees?: { email: string; name?: string }[];
  organizer?: { email: string; name?: string };
  moveTo?: string;
}

interface TaskList {
  id: string;
  accountId: string;
  accountName: string;
  name: string;
  color: string;
}

interface Task {
  id: string;
  listId: string;
  title: string;
  notes: string;
  start: string;
  due: string;
  done: boolean;
  completed: string;
  priority: Priority;
  percent: number;
  created: string;
}

// Pin sidebar: a copy of a task or feed article for reading
interface PinItem {
  key: string; // task:<id> | feed:<key> | mail:<account>|<folder>|<uid>
  kind: 'task' | 'feed' | 'mail';
  title: string;
  text: string;
  meta: { text: string; cls?: string }[];
  color: string;
  link?: string;
  done?: boolean;
  collapsed?: boolean;
  mail?: MailRef;
}

interface TaskInput {
  listId: string;
  id?: string;
  title: string;
  notes: string;
  start?: string;
  due: string;
  done: boolean;
  priority: Priority;
  percent?: number;
}

interface AddressBookInfo {
  id: string;
  accountId: string;
  accountName: string;
  name: string;
}

interface Labeled {
  type: string;
  value: string;
}

interface Contact {
  id: string;
  bookId: string;
  accountId: string;
  name: string;
  firstName: string;
  lastName: string;
  org: string;
  title: string;
  emails: Labeled[];
  phones: Labeled[];
  addresses?: (Labeled & { parts?: AddressParts })[]; // postal addresses, lines joined with "\n" (older cache: missing)
  urls?: Labeled[];
  note: string;
  birthday: string; // YYYY-MM-DD, or --MM-DD without a year
  photo?: string;
}

interface AddressParts {
  street: string;
  extra: string;
  postal: string;
  city: string;
  region: string;
  country: string;
}

// A row of the contact dialog. was = the entry it started as (missing = new row)
interface LabeledInput extends Labeled {
  was?: Labeled;
  parts?: AddressParts; // addresses: only if new or changed
}

interface ContactInput {
  bookId: string;
  url?: string;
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
  photo?: string | null;
}

interface DavAccountInput {
  name: string;
  serverUrl: string;
  username: string;
  password: string;
}

interface Window {
  i18n: { lang: string; locale: string; strings: Record<string, string>; weekStart?: number; regionWeekStart?: number; version?: string };
  api: {
      appInfo(): Promise<{ version: string; electron: string; chrome: string; node: string; platform: string }>;
    platform: string;
    win: {
      minimize(): Promise<void>;
      toggleMaximize(): Promise<void>;
      close(): Promise<void>;
      isMaximized(): Promise<boolean>;
      onState(cb: (maximized: boolean) => void): void;
    };
    oauth: {
      providers(): Promise<('microsoft' | 'google')[]>;
      signIn(provider: 'microsoft' | 'google', extra: { name?: string; color?: string; pin?: string; autoLockMin?: number }): Promise<Account>;
      reauth(id: string): Promise<Account>;
      cancel(): Promise<void>;
    };
    listAccounts(): Promise<Account[]>;
    addAccount(input: NewAccountInput): Promise<Account>;
    removeAccount(id: string): Promise<void>;
    updateAccount(id: string, input: Omit<NewAccountInput, 'pass'> & { pass?: string }): Promise<Account>;
    setAccountColor(id: string, color: string): Promise<Account>;
    ai: {
      state(): Promise<AiState>;
      enable(on: boolean): Promise<AiState>;
      setModel(id: string): Promise<AiState>;
      setLang(lang: string): Promise<AiState>;
      setTranslateLang(lang: string): Promise<AiState>;
      download(id: string): Promise<AiState>;
      cancel(): Promise<void>;
      remove(id: string): Promise<AiState>;
      subjects(text: string): Promise<string[]>;
      proofread(text: string): Promise<string>;
      write(instruction: string, ctx?: { original?: string; subject?: string }): Promise<string>;
      translate(text: string, target: string): Promise<string>;
      onState(cb: (state: AiState) => void): void;
    };
    log: {
      state(): Promise<LogState>;
      list(): Promise<LogEntry[]>;
      seen(): Promise<LogState>;
      clear(): Promise<LogState>;
      onChanged(cb: (state: LogState) => void): void;
    };
    privacy: {
      state(): Promise<PrivacyState>;
      unlock(pin: string): Promise<number>;
      lock(): Promise<void>;
      set(id: string, pin: string | null, autoLockMin?: number): Promise<Account>;
      activity(): Promise<void>;
      onChanged(cb: (state: PrivacyState) => void): void;
    };
    listFolders(accountId: string): Promise<FolderInfo[]>;
    cachedFolders(accountId: string): Promise<FolderInfo[]>;
    folders: {
      create(accountId: string, parent: string, name: string): Promise<string>;
      rename(accountId: string, path: string, name: string): Promise<string>;
      count(accountId: string, path: string): Promise<number>;
      remove(accountId: string, path: string): Promise<void>;
    };
    moveMails(accountId: string, folder: string, uids: number[], target: string): Promise<{ target: string; uids: number[] }>;
    deleteMails(accountId: string, folder: string, uids: number[]): Promise<{ result: 'trash' | 'deleted'; target?: string; uids?: number[] }>;
    emptyTrash(accountId: string): Promise<number>;
    markFolderSeen(accountId: string, folder: string): Promise<number>;
    react(accountId: string, folder: string, uid: number, emoji: string): Promise<string>;
    junkToTrash(accountId: string): Promise<number>;
    cachedMail(accountId: string | string[] | null, folder?: string): Promise<MailSummary[]>;
    listMail(accountId: string | string[] | null, folder?: string): Promise<{ mails: MailSummary[]; errors: { accountId: string; message: string }[] }>;
    olderMail(accountId: string | string[] | null, folder: string, before: Record<string, number>): Promise<{ mails: MailSummary[]; done: string[] }>;
    inboxUnseen(): Promise<Record<string, number>>;
    netOnline(): void;
    setBadge(n: number): void;
    getMail(accountId: string, folder: string, uid: number, loadImages?: boolean, markRead?: boolean): Promise<MailDetail>;
    setSeen(accountId: string, folder: string, uids: number[], seen: boolean): Promise<void>;
    setFlagged(accountId: string, folder: string, uids: number[], flagged: boolean): Promise<void>;
    flaggedMails(): Promise<{ mails: MailSummary[]; errors: { accountId: string; message: string }[] }>;
    cachedFlagged(): Promise<MailSummary[]>;
    mailsByMessageIds(ids: string[]): Promise<MailSummary[]>;
    findByMessageIds(ids: string[]): Promise<{ found: number; missing: number }>;
    knownAddresses(): Promise<{ name: string; address: string }[]>;
    searchMail(accountId: string | string[] | null, folder: string | null, query: string, onServer?: boolean): Promise<{ mails: MailSummary[]; errors: { accountId: string; message: string }[]; more?: boolean }>;
    searchCachedMail(accountId: string | string[] | null, folder: string | null, query: string): Promise<MailSummary[]>;
    avatars(emails: string[]): Promise<Record<string, string | null>>;
    invite: {
      respond(accountId: string, folder: string, uid: number, partstat: 'ACCEPTED' | 'TENTATIVE' | 'DECLINED', calendarId: string | null): Promise<boolean>;
      apply(accountId: string, folder: string, uid: number): Promise<boolean>;
    };
    mailview: {
      open(ref: MailRef): Promise<void>;
      init(): Promise<MailRef | null>;
    };
    spell: {
      languages(): Promise<string[]>;
      check(words: string[]): { word: string; suggestions: string[] }[];
    };
    web: {
      external(url: string): Promise<void>;
      onOpen(cb: (url: string) => void): void;
      onDownload(cb: (d: WebDownload) => void): void;
      download(id: string, act: 'pause' | 'resume' | 'cancel' | 'open' | 'show' | 'forget'): Promise<void>;
    };
    pins: {
      list(): Promise<PinItem[]>;
      add(item: PinItem): Promise<void>;
      remove(key: string): Promise<void>;
      toggle(key: string): Promise<void>;
      update(items: PinItem[]): Promise<void>;
      onChanged(cb: (items: PinItem[]) => void): void;
    };
    transfer: {
      exportTo(password: string): Promise<string | null>;
      pick(): Promise<{ accounts: number; calendars: number; contacts: number; feeds: number; identities: number; rules: number; templates: number; hasSecrets: boolean; exported: string } | null>;
      importNow(password: string): Promise<{ added: number; skipped: number; withoutPassword: number }>;
    };
    ctx: {
      onText(cb: (p: { x: number; y: number; spell: { word: string; suggestions: string[] } | null; editable: boolean; can: { cut: boolean; copy: boolean; paste: boolean } }) => void): void;
      act(act: 'replace' | 'learn' | 'cut' | 'copy' | 'paste' | 'selectAll', word?: string): Promise<void>;
    };
    autostart: {
      get(): Promise<{ on: boolean; hidden: boolean; available: boolean }>;
      set(on: boolean, hidden: boolean): Promise<{ on: boolean; hidden: boolean; available: boolean }>;
    };
    update: {
      state(): Promise<UpdateState>;
      check(): Promise<void>;
      get(): Promise<void>;
      install(): Promise<void>;
      onState(cb: (s: UpdateState) => void): void;
    };
    offline: {
      status(): Promise<OfflineProgress>;
      now(): Promise<void>;
      onProgress(cb: (p: OfflineProgress) => void): void;
    };
    outbox: {
      send(mail: OutgoingMail, sendAt?: string): Promise<string>;
      list(): Promise<OutboxItem[]>;
      retry(id: string): Promise<void>;
      discard(id: string): Promise<void>;
      edit(id: string): Promise<void>;
      onChanged(cb: (items: OutboxItem[]) => void): void;
    };
    onStatus(cb: (text: string) => void): void;
    print: {
      open(job: { title: string; html: string }): Promise<void>;
      init(): Promise<{ title: string } | null>;
      pdf(opts: PrintOpts): Promise<string>;
      print(opts: PrintOpts): Promise<boolean>;
      save(opts: PrintOpts): Promise<string | null>;
    };
    compose: {
      open(opts: ComposeOpts): Promise<void>;
      init(): Promise<ComposeOpts>;
      done(status: string): Promise<void>;
      sent(): Promise<void>;
      focusPopup(): Promise<void>;
      previewHtml(html: string): Promise<string>;
      onDim(cb: (on: boolean) => void): void;
    };
    settings: {
      get(): Promise<{ identities: Identity[]; templates: Template[]; theme: 'dark' | 'light' | 'system'; notify?: NotifySettings; labels?: MailLabel[]; mailLabels?: Record<string, string[]>; uiScale?: 'small' | 'medium' | 'large'; language?: string; weekStart?: number; sendDelay?: number; readDelay?: number; composeMode?: 'window' | 'popup'; externalMark?: boolean; attPreview?: boolean; internalDomains?: string[]; blockedRecipients?: string[]; accountLabel?: 'name' | 'email'; rules?: MailRule[]; spellcheck?: string; linkOpen?: 'browser' | 'agenoras'; offline?: Record<string, number>; autoUpdate?: boolean; skipVersion?: string; savedSearches?: SavedSearch[] }>;
      saveLabels(list: MailLabel[]): Promise<MailLabel[]>;
      saveSearches(list: SavedSearch[]): Promise<SavedSearch[]>;
      savePrefs(p: { uiScale?: 'small' | 'medium' | 'large'; language?: string; weekStart?: number; sendDelay?: number; readDelay?: number; composeMode?: 'window' | 'popup'; externalMark?: boolean; attPreview?: boolean; internalDomains?: string[]; blockedRecipients?: string[]; accountLabel?: 'name' | 'email'; spellcheck?: string; linkOpen?: 'browser' | 'agenoras'; offline?: Record<string, number>; autoUpdate?: boolean; skipVersion?: string }): Promise<{ restartNeeded: boolean }>;
      saveRules(list: MailRule[]): Promise<MailRule[]>;
      runRules(accountId: string | null): Promise<{ matched: number; moved: number }>;
      languages(): Promise<string[]>;
      relaunch(): Promise<void>;
      mailtoStatus(): Promise<{ isDefault: boolean; packaged: boolean; platform: string }>;
      setDefaultMail(): Promise<boolean>;
      setMailLabel(keys: string[], labelId: string, on: boolean): Promise<Record<string, string[]>>;
      saveNotify(n: NotifySettings): Promise<NotifySettings>;
      setTheme(theme: 'dark' | 'light' | 'system'): Promise<string>;
      signatureFile(layout?: boolean): Promise<string | null>;
      trustSender(email: string): Promise<void>;
      blockRecipient(email: string): Promise<string[]>;
      saveIdentities(list: Identity[]): Promise<Identity[]>;
      saveTemplates(list: Template[]): Promise<Template[]>;
    };
    preview: {
      attachment(accountId: string, folder: string, uid: number, index: number): Promise<PreviewData>;
      file(file: string): Promise<PreviewData>;
      data(filename: string, base64: string, contentType: string): Promise<PreviewData>;
      source(accountId: string, folder: string, uid: number): Promise<PreviewData>;
      save(token: string): Promise<string | null>;
      open(token: string): Promise<void>;
      release(token: string): Promise<void>;
    };
    saveAllAttachments(accountId: string, folder: string, uid: number): Promise<{ dir: string; n: number } | null>;
    saveAttachment(accountId: string, folder: string, uid: number, index: number): Promise<string | null>;
    openAttachment(accountId: string, folder: string, uid: number, index: number): Promise<void>;
    eml: {
      openDropped(file: File): Promise<void>;
    };
    emlio: {
      pickDir(): Promise<string | null>;
      pickFiles(): Promise<{ path: string; name: string; size: number }[]>;
      exportMails(refs: MailRef[], dir: string): Promise<{ written: number; failed: string[] }>;
      importFiles(accountId: string, folder: string, files: string[]): Promise<{ imported: number; failed: string[] }>;
      onProgress(cb: (done: number, total: number) => void): void;
    };
    files: {
      pick(): Promise<PickedFile[]>;
      dropped(file: File): Promise<PickedFile>;
    };
    cal: {
      listAccounts(): Promise<CalAccount[]>;
      addAccount(input: DavAccountInput): Promise<CalAccount>;
      addLocalAccount(name: string): Promise<CalAccount>;
      removeAccount(id: string): Promise<void>;
      updateAccount(id: string, input: DavAccountInput): Promise<CalAccount>;
      cached(calendarIds: string[], start: string): Promise<{ calendars: CalendarInfo[]; events: CalEvent[] }>;
      listCalendars(): Promise<{ calendars: CalendarInfo[]; errors: { accountId: string; message: string }[] }>;
      listEvents(calendarIds: string[], start: string, end: string): Promise<{ events: CalEvent[]; errors: { calendarId: string; message: string }[] }>;
      saveEvent(input: EventInput, invite?: { identityId: string }): Promise<{ invited: number } | void>;
      ics(url: string): Promise<string | null>;
      search(query: string, calendarIds: string[]): Promise<CalEvent[]>;
      deleteEvent(url: string, occurrence?: string, cancel?: { identityId: string }): Promise<void>;
    };
    tasks: {
      cached(): Promise<{ lists: TaskList[]; tasks: Task[] }>;
      list(): Promise<{ lists: TaskList[]; tasks: Task[]; errors: { accountId: string; message: string }[] }>;
      save(input: TaskInput): Promise<{ id: string; tasks: Task[] | null }>;
      delete(id: string): Promise<void>;
    };
    lists: {
      get(): Promise<MailList[]>;
      save(list: MailList): Promise<MailList[]>;
      remove(id: string): Promise<MailList[]>;
    };
    rss: {
      feeds(): Promise<RssFeed[]>;
      add(input: RssFeedInput): Promise<RssFeed>;
      update(id: string, input: RssFeedInput): Promise<RssFeed>;
      remove(id: string): Promise<void>;
      cached(): Promise<{ feeds: RssFeed[]; items: RssItem[] }>;
      list(): Promise<{ feeds: RssFeed[]; items: RssItem[]; errors: { feedId: string; message: string }[] }>;
      article(key: string): Promise<string>;
      search(query: string): Promise<RssItem[]>;
      setRead(keys: string[], read: boolean): Promise<void>;
      setArchived(keys: string[], archived: boolean): Promise<void>;
      setFlagged(keys: string[], flagged: boolean): Promise<void>;
    };
    contacts: {
      listAccounts(): Promise<CalAccount[]>;
      addAccount(input: DavAccountInput): Promise<CalAccount>;
      addLocalAccount(name: string): Promise<CalAccount>;
      removeAccount(id: string): Promise<void>;
      updateAccount(id: string, input: DavAccountInput): Promise<CalAccount>;
      cached(): Promise<{ books: AddressBookInfo[]; contacts: Contact[] }>;
      list(): Promise<{ books: AddressBookInfo[]; contacts: Contact[]; errors: { accountId: string; message: string }[] }>;
      save(input: ContactInput): Promise<void>;
      delete(url: string): Promise<void>;
      createFrom(name: string, email: string): Promise<void>;
      onCreateFrom(cb: (name: string, email: string) => void): void;
    };
    onNewMail(cb: (accountId: string, grew: boolean) => void): void;
    onOpenMail(cb: (ref: MailRef) => void): void;
    onCreate(cb: (kind: 'event' | 'task' | 'contact') => void): void;
    onAnswered(cb: (ref: MailRef & { kind: 'reply' | 'forward' }) => void): void;
    answeredInfo(messageId: string): Promise<{ date: string; kind: 'reply' | 'forward'; to: string[]; ref?: MailRef }[]>;
    onMailSent(cb: () => void): void;
    sounds: {
      list(): Promise<{ id: string; name: string }[]>;
      data(id: string): Promise<string | null>;
      openFolder(): Promise<void>;
    };
  };
}

// Offline copy of all mails of a period (see main/offline.ts)
interface OfflineProgress {
  state: 'off' | 'idle' | 'running' | 'error';
  phase?: 'headers' | 'bodies';
  account?: string;
  folder?: string;
  done: number;
  total: number;
  mails: number;
  bodies: number;
  bytes: number;
  perAccount: Record<string, { mails: number; bodies: number; bytes: number }>;
  error?: string;
  finished?: string;
}

// Updates (see main/updater.ts)
interface UpdateState {
  state: 'off' | 'idle' | 'checking' | 'none' | 'available' | 'downloading' | 'ready' | 'error';
  version?: string;
  percent?: number;
  error?: string;
  self?: boolean;
  announce?: boolean;
}
