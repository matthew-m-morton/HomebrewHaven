# Homebrew Haven

Homebrew Haven is a server-rendered web app for building and sharing homebrew Dungeon & Dragons 5e content. Players and Dungeon Masters (DMs) create their own spells, magic items, monsters, character classes, and character races, keep them private while they work, and publish the finished ones to a public library that anyone can browse, search, and copy.

**Live site:** https://homebrewhaven.onrender.com/

## Who it's for

- **Dungeon Masters** who run campaigns with homebrew content and want one organized place for it.
- **Players** who design their own spells, items, or races and want to share them.
- **Anyone browsing for ideas.** The public library is searchable without an account.

## What you can do

- **Create five kinds of entries**: spells, items, monsters, classes, and races. Each has its own fields (spell level and school, item rarity, monster stat block with ability scores and challenge rating, and so on).
- **Use your own categories.** Spell schools, item types, and creature types come with the official 5e lists. If yours isn't there, choose "Other" and name it. You can suggest it become a real category, and a moderator can approve it for everyone.
- **Keep entries private, or publish them.** Everything starts private. Publishing runs a profanity filter. A public entry appears in the search pool, and each entry has a visibility history.
- **Browse and search** all public entries by name or description, filter by type, sort, and page through results, with or without an account.
- **Copy** someone else's public entry into your own collection. The copy credits the original, and the original's owner is notified.
- **Get notifications** when someone copies your work or a moderator decides one of your requests.
- **Moderators** review two queues: filter override requests (approve a flagged word that's legitimate, like *Cockatrice*) and category suggestions.

## Database schema

![Entity relationship diagram](docs/erd.png)

Some design decisions worth explaining:

- **Five entry tables instead of one generic table.** Each type has different fields, and separate tables let every field have a real data type and constraint: spell level 0–9, ability scores 1–30, and challenge rating stored as a number (`0.125` for 1/8) so sorting by CR works.
- **Exclusive arc.** Tables that point at "an entry" (visibility history and filter override requests so far) have five nullable foreign keys, one per entry table. A `CHECK (num_nonnulls(...) = 1)` constraint requires exactly one, so every reference is a real foreign key with CASCADE.
- **Lookup tables for categories.** Spell schools, item types, and creature types are tables, not CHECK lists, because moderators can add to them. Each entry has either a category id or its own "Other" text, and a CHECK constraint enforces exactly one.
- **Statuses are enforced in the database.** Visibility (`private`/`public`/`hidden`) and request statuses use CHECK constraints, and a rejected request must have a moderator note.
- **Deliberate delete rules.** Deleting a user CASCADEs to their entries and notifications. Copies others made survive because `copied_from` is `ON DELETE SET NULL`. Categories in use can't be deleted (`RESTRICT`), and reviewer columns are `SET NULL` so decisions keep their history.

## User roles

| Role | What they can do |
| --- | --- |
| **Guest** (not logged in) | Browse and search public entries and view their pages. |
| **Standard User** | Everything a guest can, plus: create, edit, and delete their own entries; publish and unpublish them; view each entry's visibility history; copy public entries; request filter overrides; suggest categories; receive notifications; delete their own account. |
| **Moderator** | Everything a standard user can, plus: review the moderation queue, approve or reject filter override requests (optionally allowing the word site-wide), and approve or reject category suggestions. Moderators can't decide their own requests. |
| **Admin** | Everything a moderator can, plus access to the admin area (see Known Limitations). The last remaining admin can't delete their own account. |

Entries are protected on the server, not just hidden in the interface: only the owner can edit, delete, or publish an entry, and someone else's private entry returns a 404, so its existence isn't revealed.

## Test accounts

All test accounts use the course password.

| Role | Email |
| --- | --- |
| Admin | testadmin@test.com |
| Moderator | testmod@test.com |
| Standard User | testuser@test.com |

## Tech stack

Node.js with Express 5, EJS with layouts and partials, ES modules only, PostgreSQL, express-session with a Postgres session store, bcrypt, express-validator, deployed on Render.

## Security

- **SQL injection:** every query uses `$1` placeholders. Table and column names come only from a hardcoded config, never from the request, and sort options come from an allowlist.
- **Passwords** are hashed with bcrypt. Login takes the same time and shows the same message whether or not the email exists.
- **Sessions** are stored in Postgres. The cookie is `httpOnly`, `sameSite: lax`, and `secure` in production, and the session ID is regenerated at login.
- **Validation** on every form with express-validator. Output is escaped by EJS.
- **Errors** show users a generic message; details and stack traces stay in the server logs and never appear in production.
- **Secrets** live in environment variables. `.env` is not committed.

## Running locally

```powershell
npm install
Copy-Item .env.example .env   # then fill in DATABASE_URL and SESSION_SECRET
npm run db:setup
npm run dev
```

## Known limitations

**Planned features not yet built:**

- **Ratings and reviews** on public entries.
- **Reports and appeals.** The `hidden` visibility state exists in the database and the app respects it, but there's no way to report an entry yet.
- **Parties, campaigns, and campaign whitelists**, the DM-facing half of the original plan. Friend codes are generated at registration but aren't used yet.
- **The admin dashboard is a placeholder.** User and role management, the blocked and allowed word lists, Official entries, and operational stats are currently done directly in the database.
- **Security hardening:** helmet security headers and rate limiting on login, registration, and requests aren't added yet. There are no CSRF tokens; `sameSite: lax` cookies are the current protection.

**Known issues and trade-offs:**

- The profanity filter matches word fragments, so it flags innocent words that contain a blocked word (the *Cockatrice* problem). This is intentional, and the override request workflow exists to handle it. It doesn't catch deliberate misspellings like letter swaps or added spaces.
- The filter only runs when an entry is published or when a public entry is edited. Private entries aren't checked.
- Search uses simple text matching, not ranked full-text search.
- The notifications page shows the newest 50 notifications, and notifications can't be deleted.
- The rule that stops the last admin from deleting their account hasn't been tested with a second admin account.

## Commit breakdown

Each step was built on its own feature branch and merged into `main` through a pull request. Steps marked *extra* weren't in the original plan.

**Done**

- [x] **1. Scaffold:** Express with ES modules, EJS layout and partials, folder structure, `.env.example`
- [x] **2. Database setup:** connection pool, rerunnable `schema.sql` and setup script, roles and users tables
- [x] *extra* **Theme and layout:** theme variables, tavern background, card layout
- [x] **3. Error handling:** global error handler, 404 page, development request logger
- [x] **4. Registration:** validation, bcrypt hashing, random friend codes
- [x] **5. Sessions:** Postgres session store, login and logout, secure cookies, flash messages
- [x] *extra* **Production fix:** `trust proxy` order for Render
- [x] **6. Access control:** `requireLogin`, `requireRole`, account page
- [x] **7. Entry schema:** five entry tables, category lookup tables with "Other," entry and category models
- [x] *extra* **Account deletion:** typed confirmation phrase plus password, last-admin guard
- [x] **8. Entry CRUD, part 1:** shared entry plumbing, spells and items, My entries page
- [x] **9. Entry CRUD, part 2:** monsters, classes, races
- [x] **10. Search pool:** public browsing, search, type filter, sort, pagination
- [x] **11. Copy to collection:** copies with credit to the original, My entries nav link
- [x] **12. Notifications:** notifications page, unread count in the nav
- [x] **13. Publishing and filter:** word lists, profanity filter, publish and unpublish, visibility history
- [x] **14. Filter overrides:** override requests and the moderation queue
- [x] *extra* **Category suggestions:** "Other" categories approved into real ones, with matching entries moved automatically
- [x] *extra* **Project README:** this document and the ERD

**Still to build**

- [ ] **15. Ratings:** 1–5 stars with optional reviews, no rating your own entries, averages, sort by rating
- [ ] **16. Reports:** report an entry or review with a reason, entry hidden immediately, owner notified
- [ ] **17. Report review:** moderators claim, resolve, or dismiss reports, with report history
- [ ] **18. Appeals:** owner rebuttal, moderator decision with a note, one open appeal at a time
- [ ] **19. Admin dashboard:** users and roles, word lists, community categories, Official entries, operational stats
- [ ] **20. Parties and invites:** create parties, invite by friend code, accept, decline, cancel
- [ ] **21. Campaigns:** campaigns inside parties, with the creator as DM
- [ ] **22. Campaign whitelist:** the DM chooses which entries a campaign allows
- [ ] **23. Whitelist requests:** players request entries, the DM approves or denies them, with history
- [ ] **24. Aesthetic improvements:** visual polish across every page, consistent buttons and forms, phone-width layout check
- [ ] **25. Security hardening:** helmet, rate limits, a final authorization review
- [ ] **26. Seed data:** test accounts, sample entries, starter word list
- [ ] **27. Final README:** update the ERD, roles, and known limitations