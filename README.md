# CleanDocs

CleanDocs turns raw API responses into TypeScript types and field documentation. Paste JSON, get nested
interfaces and a searchable field table with descriptions you can edit, then save the doc, share a
read-only link or export it.

```json
{ "status": "success", "user": { "id": 2048, "name": "Ada Lovelace", "verified": true } }
```

```ts
interface RootObject {
  status: string;
  user: User;
}

interface User {
  id: number;
  name: string;
  verified: boolean;
}
```

## Features

- **Generator:** nested interfaces for objects and arrays, merged array items (missing keys become
  optional, mixed values become unions), `interface`/`type`, `export`, `readonly` and a custom root
  name. Runs in the browser; no account needed.
- **Field docs:** flat dotted paths (`orders[].id`) with smart descriptions (dates, emails, URLs, UUIDs,
  ids, timestamps). Click any description to edit it; edits appear as JSDoc in the TypeScript output.
- **Accounts:** email + password (verified by email) and Google sign-in, password reset, optional
  TOTP two-factor auth (also on Google sign-ins), active-session management and account deletion
  confirmed by email.
- **Saved docs:** save, autosave, search, sort and reopen docs. Turn on a public read-only share
  link per doc and turn it off any time.
- **Plans:** Free (10 docs, 100 KB each) and Pro ($2/month or $19/year: unlimited docs up to 1 MB,
  Markdown and file exports) through Stripe Checkout and the Stripe customer portal. After a
  downgrade, the newest docs above the limit become read-only; nothing is deleted.
- **Admin:** `/admin` for the emails in `ADMIN_EMAILS`: stats, user search, ban and unban.

## Tech stack

| Layer | Choice |
| --- | --- |
| Frontend | React 19, React Router 7, Tailwind CSS 4, Vite |
| API | Hono on a Vercel Function (`api/index.ts`) |
| Auth | Better Auth (email/password, Google, two-factor) |
| Database | Neon Postgres with Drizzle ORM and SQL migrations |
| Email | Resend |
| Payments | Stripe Checkout, customer portal and webhooks |
| Tests | Vitest: parser unit tests and API integration tests on in-memory Postgres (PGlite) |

## Run it locally

Requirements: Node.js 22 or newer and a Neon database (the free tier is enough).

```bash
npm install
cp .env.example .env        # then fill in DATABASE_URL and BETTER_AUTH_SECRET
npm run db:migrate          # creates the tables in your Neon database
npm run dev                 # app on http://localhost:5173, API on :3000
```

`npm run dev` starts Vite and the API together; Vite proxies `/api` to the API. Google, Stripe and
Resend are optional locally:

- Without `RESEND_API_KEY`, verification and reset emails are **printed in the API terminal**, so
  copy the link from there.
- Without Google keys the Google button is hidden; without Stripe keys the Pro button shows "Coming soon".

## Connect the services

### 1. Neon (database)

1. Create a project at [neon.tech](https://neon.tech) and copy the connection string into `DATABASE_URL`.
2. Run `npm run db:migrate`. Run it again after pulling changes that add files to `drizzle/`.

To change the schema, edit `server/db/schema.ts`, run `npm run db:generate` to create a migration,
review the SQL in `drizzle/`, commit it, then run `npm run db:migrate`.

### 2. Better Auth

- `BETTER_AUTH_SECRET`: a random 32+ character string (`openssl rand -base64 32`). Use a different
  value in production and keep it stable: changing it signs everyone out.
- `BETTER_AUTH_URL`: the public URL of the app (`http://localhost:5173` locally, your domain in
  production).

### 3. Google sign-in

1. In [Google Cloud Console](https://console.cloud.google.com/apis/credentials), create an
   **OAuth client ID** of type **Web application**.
2. Add the authorized redirect URIs:
   - `http://localhost:5173/api/auth/callback/google`
   - `https://your-domain.com/api/auth/callback/google`
3. Put the client ID and secret in `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`.
4. On the OAuth consent screen, add your privacy policy (`/privacy`) and terms (`/terms`) URLs, then
   publish the app so anyone can sign in.

### 4. Resend (email)

1. Add and verify your sending domain at [resend.com](https://resend.com).
2. Set `RESEND_API_KEY` and `EMAIL_FROM` (for example `CleanDocs <no-reply@your-domain.com>`).

Emails sent: verification, password reset, welcome, password changed, Pro activated, Pro cancelled,
delete-account confirmation and account deleted.

### 5. Stripe (billing)

1. Create a product **CleanDocs Pro** with two recurring prices: **$2 / month** and **$19 / year**.
   Put their price IDs in `STRIPE_PRICE_PRO_MONTHLY` and `STRIPE_PRICE_PRO_YEARLY`. If you change the
   amounts, update `PRO_PRICES` in `shared/plans.ts` to match.
2. Set `STRIPE_SECRET_KEY`.
3. Add a webhook endpoint `https://your-domain.com/api/stripe/webhook` with these events, and put its
   signing secret in `STRIPE_WEBHOOK_SECRET`:
   `checkout.session.completed`, `customer.subscription.created`, `customer.subscription.updated`,
   `customer.subscription.deleted`, `customer.subscription.paused`, `customer.subscription.resumed`,
   `invoice.payment_failed`.
4. Turn on the **customer portal** (Settings → Billing → Customer portal) and allow customers to update
   payment methods, view invoices and cancel. Turn on Stripe's customer emails for receipts.
5. Create promotion codes in Stripe if you want them; Checkout already shows the code field.

To test webhooks locally:

```bash
stripe listen --forward-to localhost:3000/api/stripe/webhook   # prints a whsec_… secret for .env
```

Use test-mode keys until you're ready to go live, then repeat the steps in live mode.

## Deploy to Vercel

1. Import the repository in Vercel. `vercel.json` configures the build (`npm run build` → `dist`),
   routes `/api/*` to the Hono function, and adds the SPA fallback and security headers (CSP, HSTS,
   frame and referrer policies).
2. Add every variable from `.env.example` under **Settings → Environment Variables**, with
   `BETTER_AUTH_URL` set to your production URL.
3. Run `npm run db:migrate` against the production `DATABASE_URL` (from your machine or CI).
4. Deploy, then open `https://your-domain.com/api/health`; it should return `{"ok":true}`.
5. Turn on **Web Analytics** in the Vercel project to start counting page views.

Preview deployments use different URLs. Sign-in on a preview needs its own `BETTER_AUTH_URL` and
Google redirect URI, or a separate Neon branch, for those environment variables.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | App and API with hot reload |
| `npm run build` | Type-check everything and build the frontend |
| `npm run lint` | ESLint |
| `npm run typecheck` | TypeScript for the app, the server and the config files |
| `npm test` | All tests (parser, API, auth, billing) |
| `npm run db:generate` | Create a migration from `server/db/schema.ts` |
| `npm run db:migrate` | Apply migrations to `DATABASE_URL` |
| `npm run db:studio` | Browse the database with Drizzle Studio |

CI (`.github/workflows/ci.yml`) runs type-checking, lint, tests and the build on every push to
`cajetan` and every pull request to `main`.

## Project structure

```text
api/index.ts          Vercel Function entry: hands every /api request to Hono
server/
  app.ts              Hono app: middleware, routes and error handling
  auth/               Better Auth setup and Google 2FA
  billing/            Stripe client, plan rules and subscription sync
  db/                 Drizzle schema and the Neon client
  email/              Resend sender and email templates
  routes/             docs, share, me, billing, admin
  *.test.ts           API integration tests (PGlite)
shared/plans.ts       Plan limits and prices used by both API and app
src/
  lib/json-to-ts.ts   The JSON → TypeScript generator (with tests)
  lib/                API client, auth client, hooks, drafts
  components/         Shared UI
  pages/              Routes: home, workspace, docs, account, admin, auth, legal
drizzle/              SQL migrations (commit these)
```

## Before you launch

- [ ] Review `src/pages/Privacy.tsx` and `src/pages/Terms.tsx`. They're starter templates that match
      what the app does, not legal advice. Add your legal entity, governing law and refund policy.
- [ ] Set `CONTACT_EMAIL` and `ADMIN_EMAILS`.
- [ ] Verify your Resend domain and set `EMAIL_FROM`.
- [ ] Switch Stripe to live mode keys, prices and webhook secret.
- [ ] Publish the Google OAuth consent screen.
- [ ] Run `npm run db:migrate` on the production database.
- [ ] Turn on Vercel Web Analytics.

Built by Cajetan.
