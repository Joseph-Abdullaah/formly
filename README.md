# Formly

Formly is a form builder in the style of Google Forms. Build a form, share a
link, collect answers, and see the results as charts, a table or a CSV file.

![The form editor, with a header image and a multiple choice question open](docs/screenshots/editor.png)

## Features

**Build**

- 11 question types: short answer, paragraph, multiple choice, checkboxes,
  dropdown, linear scale, multiple choice grid, checkbox grid, date, time and
  file upload
- Title and image blocks, and sections that split a form into pages
- Drag to reorder, duplicate, or import questions from another form
- Jump to a section based on an answer
- Answer rules for text questions, such as email, number or maximum length
- Eight accent colours and a header image
- Changes save as you type
- Templates: event registration, feedback survey, quiz, contact information and
  course evaluation

**Share**

- A public link or an embed code
- Invite other Formly users to edit a form with you
- Close a form at any time, with your own message

**Collect and review**

- Results as charts, by question, by person or in a table, plus CSV export
- Quizzes with an answer key, automatic scores and manual grading
- Optional email collection, one response per person, and a link that lets
  people edit their response
- Light and dark mode

## Screenshots

| Dashboard | Dark mode |
| --- | --- |
| ![Dashboard with templates and recent forms](docs/screenshots/dashboard.png) | ![The same dashboard in dark mode](docs/screenshots/dashboard-dark.png) |

| Response summary | Quiz grading |
| --- | --- |
| ![Bar chart of answers to a scale question](docs/screenshots/responses.png) | ![Points given to each answer in a quiz](docs/screenshots/grading.png) |

| Public form | Form settings |
| --- | --- |
| ![A public form with a header image](docs/screenshots/public-form.png) | ![Settings for quizzes, responses and presentation](docs/screenshots/settings.png) |

<p align="center">
  <img src="docs/screenshots/public-form-mobile.png" alt="The public form on a phone" width="280" />
</p>

## Built with

- [Next.js 16](https://nextjs.org) (App Router), React 19 and TypeScript
- [Tailwind CSS 4](https://tailwindcss.com) and [shadcn/ui](https://ui.shadcn.com)
- [Prisma 7](https://www.prisma.io) with PostgreSQL
- [Better Auth](https://www.better-auth.com) for email and Google sign-in
- [Vercel Blob](https://vercel.com/docs/vercel-blob) for uploaded files
- [Resend](https://resend.com) for email
- [Zod](https://zod.dev) for validation and [dnd kit](https://dndkit.com) for
  drag and drop

## Getting started

You need Node.js 20.19 or later, [pnpm](https://pnpm.io) and a PostgreSQL
database.

1. Clone the project and install its packages:

   ```bash
   git clone https://github.com/Joseph-Abdullaah/formly.git
   cd formly
   pnpm install
   ```

2. Create a `.env` file in the project folder:

   ```bash
   DATABASE_URL="postgresql://user:password@host:5432/formly"
   BETTER_AUTH_SECRET="a long random string"
   BETTER_AUTH_URL="http://localhost:3000"
   GOOGLE_CLIENT_ID=""
   GOOGLE_CLIENT_SECRET=""
   BLOB_READ_WRITE_TOKEN=""
   RESEND_API_KEY=""
   EMAIL_FROM="Formly <hello@yourdomain.com>"
   ```

3. Create the tables and generate the database client:

   ```bash
   pnpm exec prisma migrate deploy --config prisma7.config.ts
   pnpm exec prisma generate --config prisma7.config.ts
   ```

4. Start the app and open [http://localhost:3000](http://localhost:3000):

   ```bash
   pnpm dev
   ```

### Environment variables

| Variable | Needed for | Notes |
| --- | --- | --- |
| `DATABASE_URL` | Everything | PostgreSQL connection string |
| `BETTER_AUTH_SECRET` | Sign-in | Create one with `openssl rand -base64 32` |
| `BETTER_AUTH_URL` | Sign-in | The address the app runs at |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Google sign-in | Add `<BETTER_AUTH_URL>/api/auth/callback/google` as a redirect URI in Google Cloud |
| `BLOB_READ_WRITE_TOKEN` | Images and file uploads | Use a **private** Vercel Blob store |
| `RESEND_API_KEY` | Password reset emails | Without it, the email is printed in the server console |
| `EMAIL_FROM` | Password reset emails | A sender on a domain verified in Resend. Without it, Resend's test sender only reaches your own Resend address |

## Scripts

| Command | What it does |
| --- | --- |
| `pnpm dev` | Start the development server |
| `pnpm build` | Build for production |
| `pnpm start` | Run the production build |
| `pnpm lint` | Check the code with ESLint |
| `pnpm typecheck` | Check types with TypeScript |
| `pnpm format` | Format the code with Prettier |

## Project structure

```text
app/
  (auth)/         Sign in, sign up and password reset
  dashboard/      Your forms
  forms/[formId]/ Editor, responses, settings and preview
  f/[publicId]/   The public form
  r/[token]/      Edit a submitted response
  api/            Route handlers
components/
  formly/         App components
  ui/             shadcn/ui components
lib/
  services/       Database logic, one folder per feature
  validations/    Zod schemas for requests
prisma/           Schema and migrations
```

Route handlers check the session and validate the request, then call a service
in `lib/services`. Pages never talk to the database from the browser.
