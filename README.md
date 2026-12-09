# EasyShop

EasyShop is a demo e-commerce application with separate customer and admin experiences. It uses a React/TypeScript frontend, a Node.js/TypeScript API, and PostgreSQL. Payment processing is intentionally out of scope.

## Requirements

- Node.js 20.19+ or 22.12+ and npm
- PostgreSQL 13 or newer

## Local setup

1. Create a PostgreSQL database and user, then set the matching `DATABASE_URL` in `backend/.env`.
2. Copy `backend/.env.example` to `backend/.env`. Set a unique `SESSION_SECRET` of at least 32 characters and configure the bootstrap administrator credentials.
3. Install and initialize the backend:

   ```powershell
   cd backend
   npm install
   npm run db:migrate
   npm run db:seed
   npm run admin:bootstrap
   npm run dev
   ```

4. In a separate terminal, install and start the frontend:

   ```powershell
   cd frontend
   npm install
   Copy-Item .env.example .env.local
   npm run dev
   ```

5. Open `http://localhost:5173`. The API listens on `http://localhost:4000` by default. Keep the frontend origin in `APP_ORIGIN` aligned with the URL used in the browser.

The admin bootstrap command creates an administrator once and refuses to modify an existing account. Remove its bootstrap password from the environment after it succeeds. Never use public registration to create an admin.

See [backend setup and API details](./backend/README.md), [frontend setup](./frontend/README.md), [requirements](./docs/requirements.md), and the [architecture contract](./docs/architecture.md).

## Checks

Run backend checks from `backend/`:

```powershell
npm test
npm run typecheck
npm run build
```

Run frontend checks from `frontend/`:

```powershell
npm test
npm run typecheck
npm run lint
npm run build
```
