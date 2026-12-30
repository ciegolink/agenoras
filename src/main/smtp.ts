import nodemailer from 'nodemailer';
import MailComposer from 'nodemailer/lib/mail-composer';
import addressparser from 'nodemailer/lib/addressparser';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { Account, getAccount, getPassword } from './accounts';
import { accessToken } from './oauth';
import { appendToSent, getAttachmentFiles } from './imap';
import { Identity } from './settings';
import { i18nData, t } from './i18n';
import { emlFiles, isEml } from './eml';
import type { AttachmentFile } from './mailparse';

export const MAX_ATTACHMENT_BYTES = 25 * 1024 * 1024; // limit of most mail servers

export interface OutgoingMail {
  identityId: string; // sender: main address or alias of an account
  fromAlias?: string; // a dynamic alias of that identity as sender (only used if it fits its pattern)
  to: string[];
  cc: string[];
  bcc: string[];
  subject: string;
  text: string;
  html?: string; // from the editor; text is the plain-text alternative
  priority?: 'high' | 'normal' | 'low'; // sets X-Priority / Importance
  inReplyTo?: string;
  references?: string[];
  files?: string[]; // paths on the local machine
  extraAttachments?: { filename: string; content: string; contentType: string }[]; // e.g. an event as .ics (base64)
  icalEvent?: { method: string; content: string }; // invitation/reply (iMIP, text/calendar)
  forward?: { accountId: string; folder: string; uid: number; indexes: number[] }; // attachments of the original mail
  // "Individually to each": one separate mail per recipient (already personalized)
  individual?: { to: string; subject: string; text: string; html?: string }[];
  draftHtml?: string; // only for the outbox: the editor content, to open the mail for editing again
  htmlSource?: string; // only for the outbox: written in HTML mode – the code as typed
  layout?: boolean; // only for the outbox: with the sender's layout or not
  answers?: { accountId: string; folder: string; uid: number; kind: 'reply' | 'forward'; messageId?: string }; // the original, marked after sending
}

export interface SendResult {
  sent: number;
  failed: { to: string; message: string }[];
}

interface SmtpCfg {
  smtpHost: string;
  smtpPort: number;
  smtpSecure: boolean;
  user: string;
}

// Password or OAuth access token
// pool: one login for many mails ("individually to each"), instead of connecting again for every one
function transport(cfg: SmtpCfg, secret: string | { accessToken: string }, pool = false) {
  return nodemailer.createTransport({
    ...(pool ? { pool: true, maxConnections: 2, maxMessages: 200 } : {}),
    host: cfg.smtpHost,
    port: cfg.smtpPort,
    secure: cfg.smtpSecure, // false → STARTTLS
    auth: typeof secret === 'string' ? { user: cfg.user, pass: secret } : { type: 'OAuth2', user: cfg.user, accessToken: secret.accessToken },
  });
}

export async function testSmtp(cfg: SmtpCfg, secret: string | { accessToken: string }): Promise<void> {
  await transport(cfg, secret).verify();
}

// Accepts "a@b.ch", "Name <a@b.ch>" and lists separated by , or ;
function addresses(list: string[]): { name: string; address: string }[] {
  const out: { name: string; address: string }[] = [];
  const walk = (items: ReturnType<typeof addressparser>) => {
    for (const a of items) {
      if ('group' in a && a.group) walk(a.group);
      else if ('address' in a && a.address) out.push({ name: a.name || '', address: a.address });
    }
  };
  for (const entry of list ?? []) walk(addressparser(entry.replace(/;/g, ',')));
  return out;
}

const mb = (bytes: number) => (bytes / 1024 / 1024).toLocaleString(i18nData().locale, { maximumFractionDigits: 1 });

type Attachment = { filename: string; path?: string; content?: Buffer; contentType?: string; cid?: string; contentDisposition?: 'inline' };

// Images in the text (data: URLs: logo, signature, inserted pictures) → embedded parts the HTML refers to.
// Gmail and Outlook don't show data: images.
function embedImages(html: string): { html: string; images: Attachment[] } {
  const images: Attachment[] = [];
  const known = new Map<string, string>();
  const out = html.replace(/(<img\b[^>]*?\ssrc\s*=\s*["'])data:image\/([\w.+-]+)(?:;[\w.+-]+=[^;,"']*)*;base64,([^"']+)/gi, (_all, pre: string, type: string, data: string) => {
    let cid = known.get(data);
    if (!cid) {
      cid = `${crypto.randomUUID()}@agenoras`;
      known.set(data, cid);
      const ext = type.toLowerCase().replace('jpeg', 'jpg').replace('svg+xml', 'svg');
      images.push({ filename: `image-${images.length + 1}.${ext}`, content: Buffer.from(data, 'base64'), contentType: `image/${type.toLowerCase()}`, cid, contentDisposition: 'inline' });
    }
    return `${pre}cid:${cid}`;
  });
  return { html: out, images };
}

async function collectAttachments(mail: OutgoingMail): Promise<Attachment[]> {
  const attachments: Attachment[] = [];
  let total = 0;
  for (const file of mail.files ?? []) {
    const stat = await fs.promises.stat(file).catch(() => null);
    if (!stat?.isFile()) throw new Error(t('err.fileNotFound', { name: path.basename(file) }));
    total += stat.size;
    attachments.push({ filename: path.basename(file), path: file });
  }
  for (const x of mail.extraAttachments ?? []) {
    const content = Buffer.from(String(x.content ?? ''), 'base64');
    total += content.length;
    attachments.push({ filename: String(x.filename || 'termin.ics'), content, contentType: String(x.contentType || 'application/octet-stream') });
  }
  if (mail.forward?.indexes.length) {
    // the original: from its server, or a forwarded .eml file (kept in memory)
    let files: AttachmentFile[];
    if (isEml(mail.forward.accountId)) files = emlFiles(mail.forward.accountId);
    else {
      const src = getAccount(mail.forward.accountId);
      if (!src) throw new Error(t('err.accountNotFound'));
      files = await getAttachmentFiles(src, mail.forward.folder || 'INBOX', mail.forward.uid);
    }
    for (const i of mail.forward.indexes) {
      const f = files[i];
      if (!f) continue;
      total += f.content.length;
      attachments.push({ filename: f.filename, content: f.content, contentType: f.contentType });
    }
  }
  if (total > MAX_ATTACHMENT_BYTES) {
    throw new Error(t('err.attachmentsTooBig', { size: mb(total), max: mb(MAX_ATTACHMENT_BYTES) }));
  }
  return attachments;
}

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function sendMail(
  identity: Identity,
  acc: Account,
  mail: OutgoingMail,
  onProgress?: (done: number, total: number) => void,
): Promise<SendResult> {
  const attachments = await collectAttachments(mail);
  const from = { name: identity.name || acc.name, address: identity.email };
  const many = (mail.individual?.length ?? 0) > 1;
  const transporter = transport(acc, acc.oauth ? { accessToken: await accessToken(acc) } : await getPassword(acc.id), many);
  const filing: Promise<void>[] = []; // copies into "Sent": in the background, not in between the mails

  // Build once: the same message is sent and stored in "Sent".
  // Bcc is only in the envelope, never in the header – the other recipients do not see it.
  const sendOne = async (toList: string[], ccList: string[], bccList: string[], subject: string, text: string, html?: string) => {
    const to = addresses(toList);
    const cc = addresses(ccList);
    const bcc = addresses(bccList);
    if (!to.length && !cc.length && !bcc.length) throw new Error(t('err.noRecipient'));
    const body = embedImages(html ?? '');
    const raw = await new MailComposer({
      from,
      to: to.length ? to : undefined,
      cc: cc.length ? cc : undefined,
      subject,
      text,
      html: body.html || undefined,
      priority: mail.priority === 'high' || mail.priority === 'low' ? mail.priority : undefined,
      inReplyTo: mail.inReplyTo || undefined,
      references: mail.references?.length ? mail.references : undefined,
      attachments: [...body.images, ...attachments],
      icalEvent: mail.icalEvent ? { method: mail.icalEvent.method, content: mail.icalEvent.content, filename: 'invite.ics' } : undefined,
    })
      .compile()
      .build();
    await transporter.sendMail({ envelope: { from: identity.email, to: [...new Set([...to, ...cc, ...bcc].map((r) => r.address))] }, raw });
    // Gmail stores sent mail itself
    if (!/gmail\.com$/i.test(acc.smtpHost)) {
      const copy = appendToSent(acc, raw).catch((err) => console.error('Sent folder:', err?.message ?? err));
      if (many) filing.push(copy);
      else await copy;
    }
  };

  try {
    if (!mail.individual?.length) {
      await sendOne(mail.to, mail.cc, mail.bcc, mail.subject, mail.text, mail.html);
      return { sent: 1, failed: [] };
    }
    const result: SendResult = { sent: 0, failed: [] };
    const list = mail.individual;
    const total = list.length;
    // two at a time over the pooled connections; a short pause each keeps below the servers' spam limits
    let next = 0;
    let done = 0;
    const worker = async () => {
      while (next < total) {
        const item = list[next++];
        try {
          await sendOne([item.to], [], [], item.subject, item.text, item.html);
          result.sent++;
        } catch (err) {
          result.failed.push({ to: item.to, message: (err as Error)?.message ?? String(err) });
        }
        onProgress?.(++done, total);
        if (next < total) await pause(100);
      }
    };
    await Promise.all([worker(), worker()]);
    return result;
  } finally {
    await Promise.all(filing);
    transporter.close();
  }
}
