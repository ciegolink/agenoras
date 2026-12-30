# Agenoras User Manual

Agenoras brings mail, calendar, contacts, tasks and news feeds together in one desktop app for Windows, Linux and macOS. It uses open standards (IMAP, POP3, SMTP, CalDAV, CardDAV), so it works with Nextcloud, iCloud, Gmail, your own mail server and most other providers. Calendars, tasks and contacts can also be kept on your computer without a server, and an optional offline AI helps you write, proofread and translate emails without sending your texts anywhere.

This manual explains how to use the app. If you want to build or change Agenoras itself, see [DEVELOPMENT.md](DEVELOPMENT.md).

## Contents

1. [Installation](#1-installation)
2. [First start: adding accounts](#2-first-start-adding-accounts)
3. [The main window](#3-the-main-window)
4. [Mail](#4-mail)
5. [Writing emails](#5-writing-emails)
6. [Rules](#6-rules)
7. [Calendar](#7-calendar)
8. [Tasks](#8-tasks)
9. [Contacts](#9-contacts)
10. [Feeds](#10-feeds)
11. [Settings](#11-settings)
12. [Keyboard shortcuts](#12-keyboard-shortcuts)
13. [Your data and privacy](#13-your-data-and-privacy)
14. [Troubleshooting](#14-troubleshooting)

---

## 1. Installation

Download the right file for your system from the [latest release](https://github.com/ciegolink/agenoras/releases/latest).

| System | File | How to install |
|---|---|---|
| Windows | `Agenoras-Setup.exe` | Run the installer. If SmartScreen warns about an unknown publisher, click **More info → Run anyway**. |
| Ubuntu / Debian | `agenoras_amd64.deb` | `sudo apt install ./agenoras_amd64.deb` |
| Other Linux | `Agenoras-x86_64.AppImage` | `chmod +x Agenoras-x86_64.AppImage`, then start it. |
| macOS | `Agenoras.dmg` | Open it and drag Agenoras to **Applications**. |
| macOS (Homebrew) | – | `brew install --cask ciegolink/tap/agenoras`, update with `brew upgrade --cask agenoras`. |

The macOS version runs on both Intel and Apple Silicon Macs.

## 2. First start: adding accounts

On first start, open **Settings → Accounts**. Agenoras has four kinds of accounts. Add only the ones you need.

### Email account (IMAP or POP3)

Click **+ Email account**. For Microsoft accounts (Outlook.com, Hotmail, Microsoft 365) click **Sign in with Microsoft** at the top: your browser opens, you sign in there, and Agenoras sets up the account by itself – no password and no server settings needed. To renew the sign-in later, open the account with **Edit** and click **Sign in again**. Microsoft 365 work accounts may need a one-time approval by your IT administrator.

Gmail is set up by hand with an [app password](https://myaccount.google.com/apppasswords). Sign-in with Google is implemented in the [source code](https://github.com/ciegolink/agenoras/blob/main/docs/DEVELOPMENT.md#oauth-microsoft-and-google) but not enabled in the official downloads, because Google requires a paid yearly security assessment for full Gmail access.

Otherwise fill in:

- **Display name**: the name others see as the sender (e.g. your name or company)
- **Email** and **Password**
- **Incoming**: **IMAP** (recommended) or **POP3**, with server and port
- **SMTP server** with port
- **SSL/TLS**: on for port 465, off for STARTTLS on port 587
- **Colour**: pick one of the colours or a custom colour. The account is marked with it in the sidebar and the mail list.

Click **Connect →**. Agenoras checks the login right away and loads your folders.

**POP3** only fetches the inbox, every 2 minutes. Folders, read status, stars and sent mail then exist only on this computer. Choose whether to **Leave a copy on the server** and whether to delete the server copy after a number of days. If you also read your mail on other devices, use IMAP instead.

### Private account with a PIN

Tick **Private account – visible only with a PIN** and enter a PIN of 4–8 digits. While the account is locked it is invisible: no mails, no search hits, no notifications.

- Unlock it with **Unlock private** in the sidebar and your PIN; **Lock private** locks it again.
- **Lock automatically** locks it after a few minutes without use.
- After a restart every private account starts locked. Locking removes the mails stored on this computer; they are loaded again after unlocking.

### Calendar account (CalDAV)

Click **+ CalDAV account**, enter a name, the **Server URL**, your username and password. All calendars and task lists on that server appear automatically.

### Contacts account (CardDAV)

Click **+ CardDAV account** and fill in the same fields as for CalDAV.

### RSS feed

Click **+ RSS feed** and enter the address of a feed or simply of a website. See [Feeds](#10-feeds).

### Calendar, tasks and contacts without a server

Don't have a CalDAV or CardDAV server? Choose **Only on this computer (no server)** when adding the account. Events, tasks or contacts are then stored only on this computer (file `local.db`, see [Your data and privacy](#13-your-data-and-privacy)). They are not synced to other devices, so include the file in your backup.

### Server addresses for common providers

| Provider | Settings |
|---|---|
| Gmail | IMAP `imap.gmail.com`, SMTP `smtp.gmail.com`. Use an [app password](https://myaccount.google.com/apppasswords), not your normal password. |
| Nextcloud | CalDAV and CardDAV: `https://<your-server>/remote.php/dav` |
| iCloud | CalDAV `https://caldav.icloud.com`, CardDAV `https://contacts.icloud.com`. Use an app password from your Apple ID settings. |

> **Not supported yet:** calendars and contacts from Google or Microsoft. Microsoft email works with **Sign in with Microsoft**, Gmail with an app password (see above).

To change an account later, click **Edit** next to it. Leave the password field empty to keep the current password.

## 3. The main window

The buttons at the bottom of the sidebar switch between **Mail**, **Calendar**, **Contacts**, **Tasks** and **Feed** (only shown once you have added a feed); they always stay in place, only the list above them scrolls. A number next to **Feed** shows your unread articles, a number next to **Tasks** the tasks that are new since you last opened that view. **Settings** are in the gear menu at the top right.

- **Columns** can be resized by dragging their edges. Double-click an edge to reset it. Agenoras remembers window size, position and column widths.
- **My day** is a side panel with a small month calendar, today's and tomorrow's events, your tasks and, once you have added a feed, the newest unread feed articles. The buttons at its top show or hide each part. Open or close it with the panel button in the toolbar. Use **+ Event** to add an event. Type a title into **+ Create task** and press Enter: the task dialog opens with today as start date, where you choose the list and can change the dates.
- **Tray icon**: if background mode is on (see [General](#general)), closing the window keeps Agenoras running in the tray. Right-click the tray icon to open the app, write a new email, create an event, task or contact, or quit.
- **Default email app**: Settings → General → *Default email app*. Then links like "Send email to …" on websites and in other apps open a new email in Agenoras, with recipient, subject and text already filled in.
  - macOS and Linux: click *Make default*.
  - Windows 10/11 doesn't let apps set this themselves: the button opens *Settings → Default apps*, choose Agenoras for *Email* (MAILTO) there.
- **About**: gear menu → **About Agenoras** shows the version and links to the wiki and bug reports.
- **Search**: the field in the title bar searches everything, see [Search](#search) below.
- **Pins**: the pin button next to the *My day* button shows the pin sidebar, see [Pin sidebar](#pin-sidebar) below.
- **Offline**: without an internet connection, an **Offline** sign appears in the title bar; emails in the outbox are sent once the connection is back.
- **Printing**: the printer button prints the open email (also in its own window), task, feed article or contact (with photo, all addresses and numbers, birthday and note); for an event it is the printer button at the top right of the event dialog. **Ctrl+P** does the same.
- **Printing an overview**: in Calendar, Tasks and Contacts, the printer button in the title bar (left of the gear) prints an overview: the shown calendar week as a list, day by day with times, places and calendars (hidden calendars are left out), the task list exactly as shown – same list, filter and groups, with a box to tick off on paper – or the contacts as shown (address book, filter) from A to Z with company, email and phone. If several contacts are selected, only those are printed; an open distribution list prints its members. **Ctrl+Shift+P** does the same; in the calendar **Ctrl+P** prints the week too. A preview shows the pages first: choose **A4** or **Letter** and **Portrait** or **Landscape**, then **Print …** opens the system print dialog (printer, copies, pages) or **Save as PDF** saves the pages as a file. The printout has a heading with the important details (sender, recipients and date of an email; due date and progress of a task; time, place and attendees of an event) and page numbers at the bottom. External images are only printed if you loaded them in the email; nothing is fetched from the internet for printing.
- **Problems**: when a connection to a mail, calendar or contacts server fails, a warning sign appears in the title bar, with the number of new problems. Click it to see what went wrong. The log contains errors only, and only lasting ones: once the account works again, its entries disappear by themselves (and the sign too, if nothing else is left). You can **Copy** it (e.g. for a bug report) or **Clear** it. See also [Troubleshooting](#14-troubleshooting).

### Pin sidebar

Pinned tasks, feed articles and emails appear in their own column on the right of the main window, in every view, so you can keep them in sight while you read mail or work in the calendar.

- Pin a task with right-click → **Pin** or the pin button on the right; pin a feed article with right-click → **Pin** or the pin button in the article.
- Emails can be pinned too (right-click → **Pin**). Their card only shows the subject and the sender; **Open email** opens the email in its own window. Emails of private (PIN-protected) accounts can't be pinned.
- Click a card's title to fold it open or closed; open, it shows the whole text. **×** on the card unpins it. Email addresses in the text are links: click one to write to that person.
- The pin button in the title bar (with the number of pins) shows or hides the column, the pins are kept. When you unpin the last card, the column closes by itself.
- Pinned tasks update when you change them. Feed articles are pinned with their full text; **Open in browser** opens the original.

### Search

The search field in the title bar searches everything: emails (full text on the server), appointments, contacts, tasks and feed articles. Press **Ctrl+K** or **Ctrl+F** to jump into it from anywhere. As soon as you type, the search page opens:

- **Results** (left): **All**, **Mails**, **Appointments**, **Contacts**, **Tasks** and **Feeds**, each with its number of hits. Click one to see only that kind.
- **Mails from** (left): all accounts or a single account. Emails are always searched in all folders.
- The hits are in the middle, an email opens in the preview on the right. Appointments, contacts, tasks and feed articles open in their own view; click into the search field again to get back to the hits.
- The **All**, **Unread**, attachment and star buttons above the hits filter the email results.
- **Local first**: for accounts with an offline copy (**Available offline**, see the account settings) Agenoras searches only that copy, which is instant and works without internet. For accounts set to **All emails** that is everything. With a shorter period, **Also search on the server (older emails)** above the hits asks the server too. Accounts without an offline copy are always searched on the server as well.
- Many hits: all are listed; the list shows 300 at a time and adds more as you scroll down.
- **Search by date**: type a date such as **12.3.2024**, **12.3.** (this year), **2024-03-12** or **12/3/2024**, or a month such as **March 2024** or **Mar 24**. You get the emails of that day or month, plus emails that contain the text.

**Years**: the hits show their date with the year. Under **Year** on the left of the search page, the years of the hits are listed with their number; click one to see only the hits of that year (emails, events, tasks and feed articles; contacts have no date and stay). **All years** shows everything again; a new search starts with all years.

**Search folders**: click **Save as search folder** on the left of the search page to keep the search (with the account chosen under **Mails from**) in the sidebar of the mail view, below the categories. Clicking it runs the search again, so it always shows the current hits; nothing is copied. Right-click a search folder to **Rename** or delete it.

Click **×** in the search field or press **Esc** to close the search and return to where you were.

## 4. Mail

### Folders and inboxes

The sidebar shows **All inboxes** (a unified inbox for all accounts) and below it a folder tree for each account, with unread counts. Click the arrow next to a folder to expand or collapse it; Agenoras remembers your choice.

**Inbox groups** (optional): if you have several accounts that belong together, for example the sales and support addresses of one business, you can combine just their inboxes. Right-click **All inboxes** and choose **New inbox group…**, give it a name and tick the accounts that belong in it. The group appears below *All inboxes*, with its own unread count; it works like *All inboxes*, only for those accounts. New emails are written from the group's first account. Right-click a group to change its accounts, rename it or delete it. Deleting a group leaves the accounts and their emails as they are, and the single inboxes stay in the folder tree as before. Once you have a group, you can hide **All inboxes** if you don't need it: right-click it and choose **Hide “All inboxes”**. To bring it back, right-click a group and tick **Show “All inboxes”**. If you delete the last group, *All inboxes* comes back by itself.

New mail arrives live without refreshing. To check manually, press **F5**. A folder first shows its newest 50 emails; scroll to the end of the list and the next older ones load (from the offline copy at once, if the account has one, otherwise from the server). They stay in the list until you open another folder.

Right-click a folder for:

- **Mark all as read** – every folder
- **Empty trash** – the trash folder, after you confirm; this deletes the mails permanently
- **Move all to trash** – the spam folder, after you confirm
- **New subfolder** – creates a folder inside this one on the server (IMAP accounts)
- **Rename** – renames the folder on the server; its subfolders move along, and mail rules that move into it are updated
- **Delete folder** – deletes the folder with its emails on the server, after you confirm (the question tells you how many emails it holds). Folders with subfolders can't be deleted; delete or move the subfolders first.

Right-click the account name for **New folder** at the top level. Type the name and press **Enter** (**Esc** cancels). The inbox and special folders like Sent, Drafts, Trash, Spam and Archive can't be renamed or deleted. POP3 accounts have no folders on the server.

### Reading mail

Click an email to show it in the reading pane. **Double-click** opens it in its own window.

An opened email counts as read after 3 seconds, so quickly clicking through the list doesn't mark everything as read. You can change this to **Immediately**, another delay or **Only by hand** under **Settings → Writing & reading → Mark as read**.

In the list, an arrow next to the date shows emails you have **replied to** (↩) or **forwarded** (→). Agenoras sets this mark on the server after sending, so other mail programs see it too, and it shows marks set by them. Open such an email and a small grey line above it says when and to whom you replied ("You replied on … – to …"). **View reply** (or **View forward**) opens your reply in its own window. Agenoras finds replies in your sent emails, including ones written in another program, once it has loaded the Sent folder; until then the line shows without the link.

**Links**: hover over a link in an email or feed article and its real address appears at the bottom left, with the domain in bold, so you can check where it leads before clicking. If the visible text names a different domain than the link actually goes to (for example "www.bank.ch" that leads to bank-login.example), a red warning says so: a typical sign of phishing. Right-click an email address in the text (a link or just written out) for **Write to …** and **Copy address**, which opens a new email from the account the email came to; right-click a web link for **Copy link**.

Buttons in the email header: **Reply**, **Reply all**, **Forward**, a reaction button (😊), **Archive**, **Delete**. Newsletters get an **Unsubscribe** button in the bar above the email, next to **Load images** (or in a bar of its own): it opens the newsletter's unsubscribe page (in your browser or the browser column, as set under **Open links**), or prepares the unsubscribe email if the newsletter only offers that. Agenoras takes the address from the newsletter's standard unsubscribe header, otherwise from a link in the text such as "unsubscribe" or "abmelden".

### Email files (.eml)

Double-click an `.eml` file on the desktop or in your file manager, or choose **Open with → Agenoras**: it opens in a mail window, also when Agenoras is already running. You can also drag `.eml` files onto the main window or a mail window (other files dropped on the main window still start a new email with them as attachments). An email attached to an email opens in Agenoras as well when you click it.

The email is shown like any other, with attachments, **Reply**, **Forward** (with its attachments) and **Print**. It isn't added to any account. To make Agenoras the default app for `.eml` files, choose it in your system's settings or in the file manager's **Open with** dialog (installed app; on Linux, Windows and macOS Agenoras registers itself for `.eml`).

### Import and export (.eml)

Emails can be saved to your disk as `.eml` files and `.eml` files can be added to a folder – both in the **Import / export** window. Open it from the gear menu (**Import / export emails**), by right-clicking selected emails (**Export as .eml …**) or by right-clicking a folder (**Import .eml files …**).

- **Export**: select the emails in the list first (Ctrl+click, Shift+click, Ctrl+A), choose a folder on your disk and click **Export**. Each email becomes its own file named by date and subject, exactly as the server has it, with attachments.
- **Import**: choose the target folder (any account and folder), click **Choose .eml files …**, pick one or more files and click **Import**. The emails are added as read, with their original date; on IMAP accounts they are stored on the server.

### Source of an email

To see who an email really went to and which way it took, click the **code button** (`</>`) above the email, press **Ctrl+U** or choose **Show source** in the right-click menu. The whole email appears as plain text in the column on the right: all header lines (To, Cc, Delivered-To, the Received chain, Return-Path …) and the content as the server has it. **Save** in the column stores it as an `.eml` file. This also works in an email opened in its own window and for opened `.eml` files.

### Right-click inside an email

Right-click anywhere in the text of an email for:

- **Reply** and **Reply all**
- **Reply only to** a single person in the conversation (sender, To or Cc)
- A row of **reactions** (👍 ❤️ 😂 😮 😢 🙏 🎉)
- With selected text: **Copy**, and **Translate → *language*** if the offline AI is on (see [Writing emails](#5-writing-emails))

The translation opens in a small panel next to the text, with a **Copy** button. The target language is set under **Settings → AI → Default translation**.

### Reactions

Hover over the 😊 button (or right-click in the email) and pick an emoji. Agenoras sends it right away as a short reply mail to the sender, with the original message quoted below, so it works with every mail program.

Click on a sender or recipient name for more options: write an email, copy the address or name, or **Add as contact**.

### Selecting several emails

- **Ctrl+click** (Cmd+click on macOS): add or remove single emails
- **Shift+click**: select a range
- **Ctrl+A**: select all emails in the list
- **Esc**: clear the selection

Selected emails are highlighted, unread ones too. You can then drag them onto a folder or category, or use the right-click menu.

**Move to folder**: press **Ctrl+Shift+V**, click the folder button above the email or choose **Move to folder** in the right-click menu. Type a few letters of the folder name, pick it with the arrow keys and press **Enter**. This works for the selected emails or the open one, within one account.

### Right-click menu

Right-click an email (or a selection) to:

- Mark as read / unread
- **Mark as important** (star) or remove the star
- Assign or remove a **category**
- **Move to spam** or **Not spam – move to inbox**
- Archive, move or delete
- Open in a new window
- **Create rule …** from this email (see [Rules](#6-rules))
- **Pin** the email to the [pin sidebar](#pin-sidebar) (subject and sender)
- **Create event from it** or **Create task from it**: opens a new event or task with the subject as title and the sender, date and text of the email as description. Nothing is saved until you click Save.

### Conversations

Click the conversation button in the list header (next to the filters) to group replies for the open account. The button is shown when a single account or folder is open and is switched on or off per account.

- A conversation shows as one row with its newest email and a counter. Click the counter to expand or collapse the older emails; an open conversation is lightly highlighted.
- The row is bold when its newest email is unread; unread older emails colour the counter instead.
- Dragging a collapsed conversation onto a folder moves all its emails.

Emails belong together when one answers another. Conversations are grouped per folder, so your own replies (in **Sent**) are not shown in the inbox. During a search and in **Important** and categories the list is not grouped.

### Deleting

**Delete** (or the **Del** key) moves emails to the trash. In the **Trash** folder, deleting removes them permanently after you confirm.

Deleted something by mistake? **Ctrl+Z** moves the emails back to the folder they came from. This also undoes moving, archiving and **Move to spam**, step by step for up to 20 steps, until you quit the app. Permanently deleted emails can't be restored.

### Filters and quick filter

The bar above the list filters the current folder:

- **All** or only **Unread** emails
- the paper clip: emails with an attachment; the star: **Important** (starred) emails
- **Filter …** narrows the list instantly by sender, recipient and subject. A moment later it also searches the whole folder, including the message text and older emails that aren't loaded yet: first the offline copy, then the server ("Searching the whole folder …" shows while it runs). In *All inboxes* or a group it searches their inboxes. If nothing matches, click **Search everywhere for "…"** to run the full [search](#search); when there are matches, the link below the list does the same. **Esc** clears the field.

Contacts, tasks and feeds have the same filter bar. To search all folders, accounts, appointments, contacts, tasks and feeds, use the [search in the title bar](#search).

### Categories

Categories are colored labels for your emails, such as "Customer" or "Invoice".

- Create and edit them under **Settings → Categories**.
- Assign one by right-clicking an email or dragging emails onto the category in the sidebar.
- A category appears in the sidebar under **All inboxes** as soon as it contains emails. Click it to see all emails in that category, from every folder. Recent emails show at once; older ones that Agenoras has not stored locally are looked up on the server.

### Attachments

Click a PDF, image or text file to see it in a **preview panel** on the right of the window (also in an email opened in its own window); the eye on the attachment does the same. The panel has buttons to **open it with an app** and **save** it; **Esc** or **×** closes it. Click an image in the panel to switch between fitted and original size. Other files open with their app. If you prefer to open every attachment with its app, switch the preview off under **Settings → Writing & reading → Attachments**.

Right-click an attachment for **View**, **Save …**, **Open with app** and, with several attachments, **Save all**. **Save all** (also above the attachments) stores every attachment in a folder you choose. For your safety, executable files (such as `.exe` or scripts) are never opened directly; save them instead.

### External images

Images from the internet are blocked by default, because they can tell the sender that you opened the email. Click **Load images** to show them for this email, or **Always load from …** to trust this sender permanently.

### External senders

If you turn on **Mark external senders** (Settings → Writing & reading), emails from outside your own domains get an **External** tag in the list and a warning in the email. You can add more internal domains there.

## 5. Writing emails

Click **New email** in the sidebar. The compose window opens: by default as a separate window, or as a fixed popup over the main window (Settings → Writing & reading → **Compose**). The popup can't be moved; it stays in the middle of the main window, which is darkened behind it.

The toolbar shows icons only; hover over an icon to see what it does.

### Recipients

Type a name or address into **To**, **Cc** or **Bcc**. Agenoras suggests addresses from your contacts and people you have emailed before. Use the arrow keys and **Enter** or **Tab** to pick one. Separate several recipients with **Enter**, a comma or a semicolon. **Backspace** in an empty field removes the last recipient. Type the name of a [distribution list](#distribution-lists) to add all its recipients at once.

If an address should not be used any more, for example because someone has changed companies, hover over the suggestion and click **Don't use**, or select it with the arrow keys and press **Shift+Delete**. The address is then no longer suggested and is not accepted as a recipient, even when you type it or use **Reply all**. Emails from that address still arrive. You find the list under **Settings → Writing & reading → Addresses not to use**, where you can remove an address again.

Right-click a recipient for **Add as contact** (only for addresses not yet in your address book; the main window opens a new contact with name and address filled in), **Copy email address** and **Edit**, which puts the recipient back into the field so you can fix a typo. Double-clicking a recipient also edits it.

### Sender

Choose the sender address under **From**. When you reply, Agenoras automatically picks the address the email was sent to – also a [dynamic alias](#senders--signatures) that matches a pattern you set. Aliases are set up under **Settings → Senders & signatures**.

### Text and formatting

The editor works like a word processor: paragraph styles, **bold** (Ctrl+B), *italic* (Ctrl+I), underline (Ctrl+U), strikethrough, text color, lists, links (Ctrl+K) and **Clear formatting** (Ctrl+\\): it turns the selected text back into plain paragraphs, without bold, colours, headings, lists or quotes. In a list, **Tab** makes an item a sub-item and **Shift+Tab** moves it back. Text you paste from other programs is cleaned up automatically.

**Images** can be inserted with the image button or by dragging them onto the text (max. 5 MB each).

**HTML code** (for example a newsletter): click the **</>** button in the toolbar. The editor turns into a code editor with a live preview next to it; write or paste your HTML there, a whole document (`<!DOCTYPE html>` …) or just a part. The code is coloured (tags, attributes, values, CSS, comments, placeholders) and has line numbers; **Enter** keeps the indentation, **Tab** / **Shift+Tab** indent or outdent the selected lines, and typing `>` after an opening tag adds its closing tag. Drag the divider between code and preview to change their widths (double-click resets it). It is sent exactly as written, with its styles, tables and external images, which the normal editor would clean away. Scripts, forms and frames are removed, since mail programs block them anyway. Placeholders like {{FirstName}} work in the code too. If you paste a whole HTML document as text into the normal editor, Agenoras switches to HTML mode by itself. Clicking **</>** again goes back to the normal editor; what it can't show is lost, so it asks first.

### Attachments

Click **Attach file** or simply drag files into the window. All attachments together can be up to 25 MB.

Click an attachment to see it in the preview panel on the right (PDFs, images and text; other files show buttons to open or save them). Right-click an attachment for **View**, **Open with app** and **Remove**.

### Priority

Set the priority to **High**, **Normal** or **Low**. Recipients see high-priority emails marked as important.

### Templates

Click the template button to insert a saved template, or **Save as template** to save the current email for later. Templates are managed under **Settings → Templates**.

### Writing with the offline AI

If the offline AI is switched on (**Settings → AI**), the compose window has these extra buttons:

- **Generate text** (✦): describe in a few words what the email should say, e.g. "accept, Tuesday 10 am works, ask about parking", and press **Generate text** or **Ctrl+Enter**. The AI writes a draft that you can **Insert into mail** or **Regenerate**. When replying, it knows the email you are answering and writes in its language, even if your description is in another language. If a signature is in the email, the AI leaves out the closing and your name.
- **Suggest a subject** (✦ next to the subject): three suggestions based on your text.
- **Proofread**: checks spelling, grammar and punctuation of your own text above the signature (not the signature or the quoted email); with a selection only the selection. The small model goes sentence by sentence, which keeps it accurate; Ministral 3 8B reads whole paragraphs. A panel above the text shows the progress, then every correction with the old words struck through and the new ones highlighted. After the AI, the spell checker looks at the words that are still unknown; its suggestions are listed as **Dictionary** and are unticked at first, because names and jargon are often unknown to it. Tick or untick what you want and click **Apply** – only then the text changes. **Ctrl+Z** undoes it.
- **Translate**: select text and click the translate button. It is replaced by its translation into your default language (Settings → AI). **Ctrl+Z** undoes it.

Generating takes about 5–20 seconds. The AI is small and can make mistakes – always read the text before sending.

### Sending to many people individually: placeholders

You can write one email and send a personal copy to each recipient:

1. Add all recipients in **To**.
2. Insert placeholders with the placeholder button, for example `Hello {{FirstName}},`.
3. Click the arrow next to **Send** and choose **Send individually**.

Each recipient then gets their own email with the placeholders filled in from your contacts. Cc and Bcc are ignored in this mode.

| Placeholder | Is replaced by |
|---|---|
| `{{FirstName}}` | First name |
| `{{LastName}}` | Last name |
| `{{Name}}` | Full name |
| `{{Company}}` | Company |
| `{{Email}}` | Email address |
| `{{Date}}` | Today's date |

The German placeholders (`{{Vorname}}` etc.) work as well.

### Sending and undo

Click **Send →** or press **Ctrl+Shift+S**. If an undo delay is set (Settings → Writing & reading → **Sending**, 0–5 seconds), you can click **Undo** (or press Esc / Ctrl+Z) during that time to stop the email and keep editing.

After that the compose window closes right away and the email goes to the **Outbox**, which appears in the sidebar below *All inboxes* while something is in it. It is sent from there in the background, for all accounts; with "individually to each" you see how many are out already. Once the server has the email, it leaves the outbox and you hear the sent sound.

If sending fails (e.g. no connection, server refuses), the email stays in the outbox with the reason, also after a restart. When the internet connection comes back, Agenoras sends failed emails once more by itself. You can also **Send again**, **Edit** it (it opens in a compose window again, with text, recipients and attachments) or **Discard** it. If you quit Agenoras while an email is still being sent, it asks first; the email stays in the outbox either way.

**Send later**: click the arrow next to **Send →**, choose a date and time and click **Schedule**. With several recipients you can also tick **Send individually** there. The email waits in the **Outbox**, where you see when it goes out and can **Send now**, **Edit** or **Discard** it. Editing takes it out of the outbox: schedule or send it again afterwards.

Agenoras sends the email itself, so it must be running at that time (in the tray is enough). If it was closed or the computer was asleep, the email goes out once Agenoras is running again; without internet it waits for the connection. Attached files are read when the email is sent, so leave them where they are. Emails of a locked private account go out after you unlock it.

If you close the compose window without sending, Agenoras asks whether you want to discard the draft.

## 6. Rules

Rules sort incoming mail automatically. Open **Settings → Rules** and click **New rule**, or right-click an email and choose **Create rule …** to start with its sender already filled in.

A rule has:

- **Conditions**: *From*, *To*, *Subject* or *Anywhere* — *contains*, *is*, *starts with* or *ends with* a text. Optionally **only with attachment**.
- **If all / any** of the conditions match.
- **Actions**: **Move to** a folder, **Mark as read**, **Add star**, set a **Category**, **Move to spam** or **Delete**.
- **Stop processing more rules**: later rules are skipped for this email.
- The account the rule applies to, or **All accounts**.

Rules run from top to bottom for every new email in the inbox, including emails that arrived while Agenoras was closed. Use **Apply to inbox now** to run a rule on existing emails.

## 7. Calendar

The calendar shows a week view with a month overview. Use **Today**, **Previous week** and **Next week** to move around. Tick or untick calendars in the sidebar to show or hide them. In the month overview at the bottom of the sidebar, a dot under a day means there is an appointment that day; click a day to jump to its week. The red line in the week view marks the current time.

### Creating and changing events

- **New event**: click **New event**, or drag across an empty time slot.
- **Move**: drag the event to another time or day.
- **Change length**: drag the bottom edge of the event.
- **Edit**: click the event to open it. You can change title, time, location, notes, the calendar it belongs to, and set **All day**.

### Recurring events

Under **Repeat**, choose *Daily*, *Weekdays (Mon–Fri)*, *Weekly*, *Monthly* or *Yearly*, how often (**Every** …) and when it **Ends** (never, on a date, or after a number of times).

When you change, move or delete a recurring event, Agenoras asks whether this applies to **This event only** or the **Whole series**. Rules created in other apps that Agenoras can't edit are kept unchanged.

### Invitations

Add people under **Attendees** and turn on **Send invitations by email**. They receive a normal invitation that works with Outlook, Gmail, Apple Calendar and others. When you move or cancel the event, Agenoras offers to inform them.

When you receive an invitation, the email shows a card with **Accept**, **Maybe** and **Decline**. Your answer is sent to the organizer and the event is added to your calendar. Replies from your attendees can be applied with **Update calendar**.

### More

- **Search events** with the search field in the calendar.
- **Send by email** sends an event as an `.ics` file.

## 8. Tasks

Tasks are stored on your CalDAV server (e.g. Nextcloud Tasks or Apple Reminders lists), so they stay in sync with your other devices. Without a server, use a local account (see [First start](#2-first-start-adding-accounts)).

- Type into the quick field at the top of the list and press **Enter** to add a task.
- A task can have a **start** and a **due** date, each with an optional time.
- The list looks like the email list: checkbox, title, start – due date, the list's name (under *All*) and the first line of the note. The ring on the right shows the **progress** in percent.
- Click a task to read it on the right. Like an email: the actions on top (done, **Edit**, a small progress slider, pin, delete), then the list, the title, start and due date and the note. Double-click opens the edit dialog directly. Email addresses in the note are links: click one to write to that person. If the note contains an email address (for example a task made from an email), **Reply** first asks which sender (account or alias) to use, then writes to that address, with the task's title as subject and the note quoted below.
- **Right-click** a task for done / open again, progress (0, 25, 50, 75, 100 %), **Pin** (see [Pin sidebar](#pin-sidebar)), **Edit** and **Delete**.
- Click the checkbox to mark a task as done; done means 100 %. Progress is saved on the server (PERCENT-COMPLETE), so other apps see it too.
- The bar at the top switches between **Open** and **All** (including completed tasks). **Filter …** searches title and notes.
- Tasks are grouped into **Overdue**, **Today**, **Upcoming** and **No date**.

Today's tasks also appear in the **My day** side panel.

If no task list appears, your CalDAV server needs a calendar that supports tasks (VTODO).

## 9. Contacts

The contacts view lists all address books from your CardDAV accounts and local address books. The **Filter …** field above the list narrows it by name, company, email, phone or address.

- **New contact**: first and last name, company, job title, address book, emails, phone numbers, addresses, websites, birthday and note. Click **+ Add …** for another email, phone number, address or website, choose its kind (home, work, mobile, fax, other) and remove it with **×**. Details that Agenoras doesn't show, such as middle names or nicknames from your phone, are kept when you save.
- **Photo**: drop an image onto the photo area or click it. It is cropped to a square automatically. Contact photos are also shown next to emails from that person.
- **Write email** starts a new email to the contact. **Recent emails** shows your latest correspondence.
- **Copy a field**: move the mouse over an email address, phone number, address, website, birthday or note and click the copy button in its corner.
- **Addresses** from your address book (e.g. synced from your phone or server) are shown with their kind (work, home). The map button opens the address in OpenStreetMap – in your browser or the browser column, as set under **Open links**.
- **Move to another address book**: open the contact, click **Edit** and choose a different **Address book**. Agenoras creates the contact there with all its details and removes it from the old one, also between a server and a local address book.
- To create a contact from an email, click the sender's name and choose **Add as contact**; while writing, right-click a recipient.

### Selecting several contacts

**Ctrl+click** adds or removes single contacts, **Shift+click** selects a range and **Ctrl+A** selects every contact shown. **Esc** clears the selection. With several contacts selected you can **Write email** to all of them or add them to a distribution list.

### Distribution lists

A distribution list is a named group of recipients for emails, such as "Newsletter" or "Team". Lists are stored only in Agenoras on this computer, not on your contacts server, and can also contain addresses that aren't contacts.

- **Create a list**: click **+** next to **Distribution lists** in the sidebar. Enter a name and add recipients: contacts are suggested as you type, and you can paste several addresses separated by commas.
- **Add contacts**: drag selected contacts onto a list in the sidebar, or onto **+** to start a new list with them. In a contact, **Add to list** shows all lists; a tick means the contact is already in it, and clicking again removes it. Contacts without an email address are skipped.
- **Use a list**: click it in the sidebar to see its recipients. **Email list** starts a new email to everyone on it; **Edit** changes the name and recipients; the **×** next to a recipient removes it.
- When writing an email, type the list's name into **To** and pick it from the suggestions.

When sending, choose **To all** or **Individually to each** on the send button. With **To all**, every recipient sees the other addresses, so for newsletters **Individually to each** is usually the better choice.

## 10. Feeds

Follow websites, blogs and news sites (RSS 2.0, RSS 1.0 and Atom) right next to your mail. The **Feed** button in the sidebar appears as soon as you have added a feed, and disappears again when you remove the last one.

### Adding a feed

In **Settings → Accounts → RSS feeds**, click **+ RSS feed** (or **Add feed** in the Feed view).

- **Feed or website address**: the feed's address, or simply the website's address – Agenoras finds the feed itself.
- **Name**: optional; if empty, the feed's own title is used.
- **Feed requires a login**: for protected feeds, enter username and password. The password is encrypted like your other passwords.

Use **Edit** and **Remove** next to a feed to change or delete it. Removing a feed also deletes its stored articles.

### Reading

- **Left**: your feeds with the number of unread articles; **All feeds** shows everything. Below each feed is its **Archive** folder.
- **Middle**: the articles, newest first. The bar above them has **All** / **Unread** and a **Filter …** field that also searches the article text. The double-tick button marks all shown articles as read.
- **Right**: the article. Opening it marks it as read. **Open in browser** shows the original page, **Mark as unread** marks it unread again.
- **Archive**: **Archive** in the article moves it out of the list into the feed's **Archive** folder. It stays stored there and can be found in the search. You can also drag articles onto the Archive folder, and drag them back onto the feed; in the Archive folder, **Back to inbox** does the same. To move several at once, select them with Ctrl+click, Shift+click or Ctrl+A.
- **Important**: click the star in the list or in the article. Starred articles appear under **Important** below *All feeds* (also when archived) and are kept even beyond the 300-article limit. You can also drag articles onto *Important*.
- **Right-click** an article for **Open in browser**, **Pin**, **Mark as read / unread**, the **star** and **Archive**. The pin button in the article does the same as **Pin**. On a selection, read / unread, the star and Archive apply to all selected articles. For a single article, **Send as email**, **Create event from it** and **Create task from it** open a new email, event or task with the title, the summary and the link filled in.
- Email addresses in an article are links: click one to write to that person.

Feeds are refreshed when you open the view, with **F5** and every 30 minutes. Articles are stored on your computer (up to 300 per feed), so you can read them offline. Images in articles are loaded automatically; links open in your browser.

Feed articles also show up in the [search](#search) in the title bar, archived ones marked **Archive**.

## 11. Settings

Agenoras takes the language and the region formats (dates, numbers, first day of the week, German spelling) from your system; the settings are only needed if you want something different.

The tabs, in this order: **General**, **Accounts**, **Senders & signatures**, **Writing & reading**, **Notifications**, **Appearance**, **Rules**, **Categories**, **Templates** and **AI**. Most settings apply at once; only senders, templates and rules have a **Save** button, because several fields belong together there.

### General

- **Language**: English, German or Match system (applies after a restart). Dates, times and numbers follow your system's region format, also when it differs from the language (e.g. English with Swiss formats: 01.11.2026, 14:05, 1'234.5)
- **Week starts on**: by default like your region (Switzerland and Germany: Monday, USA: Sunday), or a fixed day
- **Default email app**: make Agenoras the app for "Send email to …" links (see [The main window](#3-the-main-window))
- **Open links**: **In the browser** (default) or **In Agenoras**: web links from emails, feeds, tasks and pins then open in a browser column on the right of the main window, with back, forward, reload, **Open in browser** and close. It runs separately from Agenoras in its own session, which is forgotten when Agenoras closes; websites can't use the camera, microphone or location there. Downloads ask where to save the file and then show their progress below the address line (size, percent, speed) with **Pause** and **Cancel**; when finished, **Open** or show the file in its folder. A download keeps running when you close the column, and the status line tells you when it is done.
- **Running in the background**: when closed, Agenoras keeps running in the tray
- **Start when you log in**: Agenoras starts with your computer (Windows, macOS and Linux). With **Start in the background** it only appears in the tray and fetches your mail without opening a window. Available in the installed app, not when started from the source code.
- **Updates** are not here but in **About Agenoras** (gear menu): see below.
- **Transfer settings**: **Export …** saves all settings into one file: email, calendar and address book accounts, feeds, senders and signatures, templates, rules, categories, distribution lists, notifications and the other preferences. Emails, the local copies and private accounts are not included. Passwords are left out unless you tick **Include passwords** and choose a password for the file (at least 8 characters); they are then encrypted with it (AES-256). On the other computer, **Import …** shows what the file contains and, if it carries passwords, asks for the file's password. Accounts that already exist there stay as they are; settings that refer to them are attached to them. Afterwards Agenoras restarts. Accounts imported without a password need it entered under **Settings → Accounts → Edit**.

### Updates

When Agenoras starts, it looks once for a new version. If there is one, a small window says so: **Update** downloads it and then offers **Restart now** (otherwise it is installed the next time Agenoras starts), **Later** asks again at the next start, **Skip this version** stays quiet until the version after it. With the .deb package, **Go to download** opens the download page instead, because installing a .deb needs administrator rights.

Apart from that, **About Agenoras** in the gear menu shows your version, **Look for updates** checks at once, and **Look for new versions at start** switches the check at start off or on.

### Accounts

Add, edit and remove email, CalDAV and CardDAV accounts and RSS feeds (see [First start](#2-first-start-adding-accounts)). Under **Edit** you can also change an account's colour and make it private with a PIN.

**Available offline** (IMAP accounts, under **Edit**): by default Agenoras stores only the newest emails of each folder and the ones you opened. Choose **Last 30 days**, **Last 90 days**, **Last year**, **Last 5 years** or **All emails** to keep every email of that period on your computer, with its text and a full-text index (subject, people, text and the names of attachments). Agenoras first loads the headers of all folders, so searching by sender and subject works offline right away, then the texts, newest first. Attachments are loaded only when you open them; of very large emails only the first 512 KB are stored. While it downloads, a line at the bottom of the sidebar shows the folder and how far it is. In the account dialog you see how many emails are stored and how much space they take; **Sync now** starts a run at once (otherwise every 30 minutes). If a run fails, e.g. without internet, it is repeated by itself as soon as the connection is back. As a guide: 100'000 emails take about 2–3 GB including the index, and a search in them takes well under a second. Searching such an account stays local; with **All emails**, once everything is stored, the server is no longer asked at all, with a shorter period only when you click **Also search on the server**. Going back to **Newest emails only** deletes the account's offline copy and gives the disk space back (the status line says how much); removing an account with an offline copy or a POP3 account does the same. Private accounts are not included. POP3 accounts keep all their emails locally anyway; there you choose instead whether to **Leave a copy on the server**.

### Senders & signatures

For each account you can set the sender name, add **aliases** (other addresses you send from) and give each address its own **signature**, as plain text or HTML. Click **Load HTML file …** to import a ready-made HTML signature; images in it are embedded and sent along.

**Layout for replies**: open a sender and click **Add layout …** to give its replies a uniform look, for example with your company's logo, colours and footer. Paste your own HTML (or load a file, or start from the example) and put `{{Content}}` (or `%content%`) where your text should go; the preview shows the result. A whole document with its own styles works too. When you reply from this address, you write as usual in the normal editor, and Agenoras places your text in the layout when sending. The quoted email goes below it.

- `{{Signature}}` puts your signature at that place; without it, the signature stays below your text. Placeholders like `{{FirstName}}` work as well and use the first recipient under **To**.
- A line above the text tells you that the layout is used. There you can open a **Preview** or send this one email **Without layout**.
- Tick **Also use for new emails** if you want it for every email you write. Forwarded emails don't get it unless you click **Use layout**. In HTML mode your own code is sent without the layout.
- Images from the internet are embedded when you save, so recipients see them right away.

With many senders the list stays compact: only one signature is open for editing at a time, each account can be collapsed, and from five senders on a search field finds a sender or signature quickly.

Your mail server must allow you to send from an alias address.

**Dynamic aliases**: if you give every shop or service its own address (e.g. *shop-name@your-domain* with a catch-all, or *you+name@gmail.com*), you don't have to add each one. Open a sender and enter a pattern under **Dynamic aliases (pattern)**: a regular expression for the whole address, e.g. `shop-.*@example\.com` or `max\+.*@gmail\.com` (case is ignored). When you reply to an email that was sent to a matching address, Agenoras sends from exactly that address, with the name and signature of this sender. Agenoras looks at **To** and **Cc** first; if your alias isn't there (Bcc, mailing lists, some newsletters), it uses the address the server delivered the email to (*Delivered-To*, *X-Original-To*). This works for emails loaded with this version or later. The address appears in **From** as *dynamic alias*; you can still pick another sender there. With **Reply all**, addresses that match your patterns are not added as recipients. Only enter patterns that match your own addresses, and check that your mail server lets you send from them.

### Writing & reading

- **Compose**: **Separate window** (default) or **Popup over the main window**
- **Sending**: delay for undo (0–5 seconds)
- **Mark as read**: when an opened email counts as read (immediately, after 1–10 seconds, or only by hand)
- **Spell check**: red underlines while writing and the dictionary part of proofreading – **Off**, **System language** or one language of your choice (on macOS the system's spell checker chooses the language itself)
- **External emails**: mark external senders, additional internal domains
- **Attachments**: show PDFs, images and text files in the preview column (on by default) or open every attachment with its app
- **Addresses not to use**: addresses that are no longer suggested or accepted as recipients, one per line

### Notifications

- **Play a sound for new email**, with a default sound, volume and a sound per account
- **Sound when sent**
- **Desktop notification for new email** (when the window isn't in front), also per account

To use your own sounds, click **Open folder for your own sounds**, put `.ogg`, `.mp3` or `.wav` files into it and reopen the settings.

### Appearance

- **Colour scheme**: Dark, Light or Match system
- **Text size**: Small, Medium or Large
- **Show mailboxes as** name or email address

### Rules

See [section 6](#6-rules).

### Categories

Create categories, choose their colors, rename or delete them. Changes are saved right away. Deleting a category asks first and keeps the emails.

### Templates

Create, rename and delete email templates. A template saved from the compose window keeps its formatting; editing it here turns it into plain text.

### AI

The optional offline AI writes email drafts, suggests subjects, proofreads and translates. It runs entirely on your computer – no cloud, your texts never leave the device.

- **Enable mini AI (offline)** and click **Download** next to the model. The model is [Ministral 3 3B](https://huggingface.co/mistralai/Ministral-3-3B-Instruct-2512) by Mistral AI (Apache 2.0), about 2 GB, downloaded once and checked with SHA-256. You can cancel the download or delete the model again here.
- While working it needs about 3 GB of RAM; after 5 minutes without use the memory is freed again.
- On computers with 16 GB of memory or more, **Ministral 3 8B** is offered as well: more accurate, but about 2–3 times slower and about 7 GB of RAM while working (download about 4.7 GB). Pick the model you want to use; both can be downloaded and deleted separately.
- **AI language**: the language for generated texts and subject suggestions, independent of the app language – *Same as the mail*, German (Switzerland, with "ss"), German (Germany), English, French or Italian. Replies are always written in the language of the email you answer. German follows the spelling of your region (Switzerland: "ss", Germany and Austria: "ß"), also with an English interface, unless you choose a German variant here. The same applies to proofreading and to translations into German.
- **Default translation**: the target language for **Translate** (right-click in an email, translate button when writing); by default the system language. All languages the model supports are available: German, English, French, Italian, Spanish, Portuguese, Dutch, Chinese, Japanese, Korean and Arabic.

## 12. Keyboard shortcuts

On macOS, use **Cmd** instead of **Ctrl**.

| Where | Shortcut | Action |
|---|---|---|
| Everywhere | **Ctrl+K** / **Ctrl+F** | Jump into the search field |
| Everywhere | **Ctrl+N** | New email, event, task or contact – depending on the view |
| Mail, mail window | **Ctrl+R** | Reply |
| Mail, mail window | **Ctrl+Shift+R** | Reply all |
| Mail, mail window | **Ctrl+Shift+F** | Forward |
| Mail | **Ctrl+Shift+V** | Move the selected or open emails to a folder |
| Mail, mail window | **Ctrl+U** | Show the source of the email (all headers) |
| Mail | **F5** | Refresh |
| Mail | **Del** | Delete selected emails |
| Mail | **Ctrl+Z** | Undo the last delete or move |
| Mail | **Ctrl+A** | Select all emails in the list |
| Mail | **Ctrl+click** / **Shift+click** | Select single emails / a range |
| Mail | **Esc** | Clear selection, close menus |
| Contacts | **Ctrl+click** / **Shift+click** / **Ctrl+A** | Select single contacts / a range / all |
| Contacts | **Esc** | Clear the selection |
| Mail | Double-click | Open email in its own window |
| Search | **Enter** | Search right away |
| Search | **Esc** / **×** | Close the search and go back |
| Filter fields | **Esc** | Clear the filter |
| Compose | **Ctrl+Shift+S** | Send |
| Compose | **Ctrl+B / I / U** | Bold / italic / underline |
| Compose | **Ctrl+K** | Insert link |
| Compose | **Ctrl+\\** | Clear formatting of the selected text |
| Compose | **Tab** / **Shift+Tab** | In a list: indent / outdent the item |
| Compose | **Esc** / **Ctrl+Z** | Undo sending (during the delay) |
| Compose (Generate text) | **Ctrl+Enter** | Generate the text |
| Compose | **Ctrl+Z** | Undo proofreading or translation |
| Mail | Right-click in an email | Reply, reply to one person, reactions, copy, translate |
| Mail | Right-click on a folder | Mark all as read, empty trash, move spam to trash |
| Translation panel | **Esc** | Close |
| Mail window | **Esc** | Close window |
| Mail, mail window, Tasks, Feeds, Contacts, event dialog | **Ctrl+P** | Print preview of the open email, task, article, contact or event |
| Calendar, Tasks, Contacts | **Ctrl+Shift+P** | Print preview of the overview: the week as a list, the task list, the contacts |
| Print preview | **Ctrl+P** / **Esc** | Print / close |

## 13. Your data and privacy

Agenoras talks only to your own mail, calendar and contacts servers. There is no Agenoras cloud and no tracking.

Your data is stored here:

| System | Folder |
|---|---|
| Linux | `~/.config/agenoras/` |
| Windows | `%APPDATA%\agenoras\` |
| macOS | `~/Library/Application Support/agenoras/` |

- **Passwords** are encrypted with your system's keychain. PINs of private accounts are stored only as a protected hash.
- `settings.json` contains signatures, templates, rules and preferences. Back it up if you want to keep them.
- `lists.json` holds your distribution lists. They exist only on this computer – back the file up.
- `rss.json` holds your feeds (addresses and encrypted passwords for protected feeds).
- `cache.db` is a local copy of your mail, tasks and feed articles for fast start and offline reading. It is rebuilt from the server when deleted; what exists only here is lost then: the pin sidebar, and which feed articles are archived or starred.
- `pop3.db` holds the mail of POP3 accounts. If the copy on the server is deleted, this is the only copy – back it up.
- `local.db` holds local calendars, tasks and address books (accounts without a server). This is the only copy – back it up.
- `ai.json` and the folder `ai-models` hold the AI settings and the downloaded model. Delete the model under **Settings → AI**.

HTML emails are shown in a protected area where scripts can't run. External content is only loaded when you allow it. Feed articles are shown in the same protected area; their images are loaded automatically.

The offline AI runs only on your computer. Your texts are never sent anywhere; its only internet access is the one-time download of the model file from Hugging Face.

Spell check: on Windows and Linux the dictionaries come from Google the first time a language is used (that's how Chromium, the engine inside Agenoras, works). With spell check set to **Off** (Settings → Writing & reading) nothing is downloaded.

## 14. Troubleshooting

**"Sign-in failed (check username/password)"**
Check the address and password. For Gmail and iCloud you need an app password. Some providers require you to enable IMAP access in their web settings first.

**"No calendars found" / "No address books found"**
Check the server URL. For Nextcloud it must end in `/remote.php/dav`.

**"The stored password can no longer be decrypted"**
This can happen after a system change or a new keyring. Enter the password again under **Settings → Accounts → Edit**.

**"The event/contact was changed elsewhere in the meantime"**
Someone or another device changed it at the same time. Refresh and make your change again.

**"Access expired or revoked. Please sign in again"**
The sign-in with Microsoft is no longer valid, for example after a password change or when access was removed in the account settings. Open **Settings → Accounts → Edit** and click **Sign in again**.

**Microsoft 365: sign-in works, but sending fails ("SmtpClientAuthentication is disabled")**
Many companies turn off sending from mail programs. Your Microsoft 365 administrator has to enable **Authenticated SMTP** for your mailbox.

**There is no "Sign in with Google" button**
It is not enabled in the official downloads. Use an app password for Gmail.

**One email account keeps losing its connection**
Open **Settings → Accounts → Edit** and check the IMAP and SMTP server. Use the mail server your provider gives for mail programs, not your website's domain: the domain often points to the web server, not the mail server. Some providers also limit how many connections a mailbox may open at the same time. The warning sign in the title bar shows the exact error.

**"No RSS or Atom feed found at this address"**
The page doesn't link to a feed. Look for an RSS icon or a link like `/feed` or `/rss` on the website and enter that address.

**Something doesn't load, or a warning sign appears in the title bar**
Click the warning sign. The problem log shows which server failed and why (e.g. wrong password, server not reachable). **Copy** puts the log on the clipboard for a bug report.

**The AI buttons are missing in the compose window**
The AI is off or its model isn't downloaded yet. Open **Settings → AI**, turn it on and click **Download**.

**The AI is slow or the text is wrong**
The first request after a pause takes longer because the model is loaded first. The AI is small: check its texts before sending, and click **Regenerate** for another version.

**An email shows no images**
External images are blocked on purpose. Click **Load images**.

**The app looks blurry or doesn't start on Linux (Wayland)**
Start it with `AGENORAS_WAYLAND=1` to use native Wayland. `AGENORAS_GPU=1` turns on hardware acceleration, which is off by default on Linux.

**Mail list looks wrong or outdated**
Quit Agenoras, delete `cache.db` in your data folder (see [section 13](#13-your-data-and-privacy)) and start again.

**Still stuck?**
Check the [Wiki](https://github.com/ciegolink/agenoras/wiki) or [report a bug](https://github.com/ciegolink/agenoras/issues). Please include your Agenoras version (gear menu → **About Agenoras**) and your operating system.
