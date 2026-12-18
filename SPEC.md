# OCR Воронеж — Technical Specification

## Overview

Web application for booking obstacle course racing (OCR) training sessions in Voronezh: schedule, bookings, subscriptions, trainer profiles, club news and an admin panel. A full-stack web app hosted on Yandex Cloud.

**Live URLs:**
- Frontend: https://heroleaguetraining.website.yandexcloud.net/
- Backend API: https://bbaoa8u0si8nb2b4ii0i.containers.yandexcloud.net/

---

## Architecture

```
Browser (SPA)
   │
   ├── HashRouter (#/schedule, #/login, etc.)
   │
   └── Yandex Object Storage (static hosting)
       heroleaguetraining bucket
             │
             └── /api/* → Yandex Serverless Container
                          Node.js + Fastify + TypeScript
                                │
                                └── Yandex YDB Serverless
```

### Stack
| Layer | Technology |
|---|---|
| Frontend | React 18, Vite, TypeScript, TailwindCSS, React Query, Zustand, React Router (HashRouter) |
| Backend | Node.js 20, Fastify 4, TypeScript, ydb-sdk 5 |
| Database | Yandex YDB Serverless (pay-per-request) |
| Auth | JWT (HS256), header `X-Auth-Token` |
| OAuth | Google OAuth2 (manual flow, no library) |
| Hosting | Yandex Object Storage (frontend) + Serverless Container (backend) |
| CI/CD | GitHub Actions on push to `main` |
| IaC | Terraform (terraform/ dir) |

---

## Yandex Cloud Resources

| Resource | ID / Name |
|---|---|
| Folder | `b1g7scs6lgrf9ijk4dff` |
| Service Account | `aje82kgj15pf53knvr7m` (heroleague-sa) |
| Object Storage | `heroleaguetraining` bucket |
| YDB Serverless | `etnoea69uj9t96r28gsg` (heroleague-db) |
| Container Registry | `crpdhn2sdv42n950jo8l` (heroleague-registry) |
| Serverless Container | `bbaoa8u0si8nb2b4ii0i` (heroleague-backend) |

**SA Roles:** `ydb.admin`, `storage.admin`, `serverless.containers.invoker`, `container-registry.images.puller`

---

## Environment Variables (Backend Container)

| Variable | Description |
|---|---|
| `JWT_SECRET` | Secret for signing JWTs |
| `YDB_ENDPOINT` | `grpcs://ydb.serverless.yandexcloud.net:2135` |
| `YDB_DATABASE` | `/ru-central1/b1g0og5epa4gl51a0d7f/etnoea69uj9t96r28gsg` |
| `SA_KEY_B64` | Base64-encoded Service Account key JSON |
| `GOOGLE_CLIENT_ID` | Google OAuth2 client ID |
| `GOOGLE_CLIENT_SECRET` | Google OAuth2 client secret |
| `FRONTEND_URL` | `https://heroleaguetraining.website.yandexcloud.net` |
| `BACKEND_URL` | `https://bbaoa8u0si8nb2b4ii0i.containers.yandexcloud.net` |
| `NODE_ENV` | `production` |

---

## Database Schema (YDB)

### users
| Column | Type | Description |
|---|---|---|
| id | Utf8 (PK) | UUID |
| email | Utf8 | Unique email |
| password_hash | Utf8 | bcrypt hash |
| name | Utf8 | Full name |
| phone | Utf8? | Optional phone |
| city | Utf8? | City name |
| role | Utf8 | `user` \| `admin` |
| level | Utf8? | Fitness level |
| avatar_url | Utf8? | Profile photo URL |
| balance | Uint64 | Bonus balance (kopecks) |
| created_at | Uint64 | Unix ms timestamp |

### trainers
| Column | Type |
|---|---|
| id | Utf8 (PK) |
| name | Utf8 |
| bio | Utf8? |
| city | Utf8 |
| specializations | Json? | Array of strings |
| titles | Json? | Array of strings |
| photo_url | Utf8? |
| rating | Double |
| reviews_count | Uint32 |

### sessions
| Column | Type | Description |
|---|---|---|
| id | Utf8 (PK) | UUID |
| type | Utf8 | `group` \| `personal` \| `camp` |
| discipline | Utf8 | e.g. `running`, `crossfit` |
| difficulty | Utf8 | `beginner` \| `intermediate` \| `advanced` |
| title | Utf8 | Session name |
| trainer_id | Utf8? | FK → trainers |
| venue_id | Utf8? | FK → venues |
| start_time | Uint64 | Unix ms timestamp |
| duration_minutes | Uint32 | Duration in minutes |
| capacity | Uint32 | Max participants |
| spots_taken | Uint32 | Current bookings |
| city | Utf8 | City name |
| price | Uint64 | Price in kopecks |
| status | Utf8 | `scheduled` \| `cancelled` \| `completed` |

### bookings
| Column | Type |
|---|---|
| id | Utf8 (PK) |
| user_id | Utf8 |
| session_id | Utf8 |
| status | Utf8 | `confirmed` \| `cancelled` \| `waitlist` |
| booked_at | Uint64 |

### subscriptions
| Column | Type |
|---|---|
| id | Utf8 (PK) |
| user_id | Utf8 |
| type | Utf8 |
| sessions_total | Uint32 |
| sessions_used | Uint32 |
| valid_from | Uint64 |
| valid_until | Uint64 |
| status | Utf8 | `active` \| `frozen` \| `expired` |
| frozen_at | Uint64? |

### news
| Column | Type |
|---|---|
| id | Utf8 (PK) |
| title | Utf8 |
| body | Utf8 |
| image_url | Utf8? |
| type | Utf8 | `news` \| `event` \| `promo` |
| city | Utf8? |
| published_at | Uint64 |
| created_at | Uint64 |

### Other tables
- `venues` — training locations (id, name, address, city, lat, lon, photos)
- `trainer_reviews` — (id, trainer_id, user_id, rating, comment, created_at)
- `payments` — (id, user_id, amount, type, status, created_at)
- `family_members` — (id, user_id, name, relation, created_at)
- `push_tokens` — (id, user_id, token, platform, created_at)

---

## API Reference

Base URL: `https://bbaoa8u0si8nb2b4ii0i.containers.yandexcloud.net/api`

Auth header: `X-Auth-Token: <JWT>`

### Auth
| Method | Path | Auth | Description |
|---|---|---|---|
| POST | `/auth/register` | No | Register new user |
| POST | `/auth/login` | No | Login, returns `{token, user}` |
| GET | `/auth/me` | Yes | Current user profile |
| PUT | `/auth/me` | Yes | Update profile |
| GET | `/auth/google` | No | Redirect to Google OAuth |
| GET | `/auth/google/callback` | No | OAuth callback, redirects to frontend with `#/?token=JWT` |

### Schedule
| Method | Path | Auth | Description |
|---|---|---|---|
| GET | `/schedule` | No | List sessions. Query: `city`, `date` (YYYY-MM-DD), `discipline`, `trainer_id`, `difficulty`, `type`, `has_spots` |
| GET | `/schedule/:id` | No | Session details |

### Bookings
| Method | Path | Auth | Description |
|---|---|---|---|
| GET | `/bookings/my` | Yes | My bookings |
| POST | `/bookings` | Yes | Book session (or join waitlist) |
| DELETE | `/bookings/:id` | Yes | Cancel booking |
| POST | `/bookings/:id/rate` | Yes | Rate completed session |

### Trainers
| Method | Path | Auth | Description |
|---|---|---|---|
| GET | `/trainers` | No | List trainers. Query: `city`, `specialization` |
| GET | `/trainers/:id` | No | Trainer details with reviews and upcoming sessions |
| GET | `/trainers/:id/reviews` | No | Trainer reviews (LIMIT 20) |
| GET | `/trainers/:id/sessions` | No | Trainer upcoming sessions (LIMIT 10) |
| POST | `/trainers/:id/reviews` | Yes | Submit review |

### Subscriptions
| Method | Path | Auth | Description |
|---|---|---|---|
| GET | `/subscriptions/my` | Yes | My subscriptions |
| POST | `/subscriptions/purchase` | Yes | Purchase subscription |
| POST | `/subscriptions/:id/freeze` | Yes | Freeze subscription |
| POST | `/subscriptions/:id/unfreeze` | Yes | Unfreeze subscription |

### News
| Method | Path | Auth | Description |
|---|---|---|---|
| GET | `/news` | No | News list. Query: `city`, `type`, `page`, `limit` |
| GET | `/news/:id` | No | News item |
| POST | `/news` | Admin | Create news item |

### Other
| Method | Path | Auth | Description |
|---|---|---|---|
| GET | `/cities` | No | List cities |
| GET | `/qr` | Yes | QR code payload for membership card |
| GET | `/family` | Yes | Family members |
| POST | `/family` | Yes | Add family member |
| DELETE | `/family/:id` | Yes | Remove family member |
| GET | `/payments/my` | Yes | Payment history |
| GET | `/health` | No | Health check |

### Admin
| Method | Path | Auth | Description |
|---|---|---|---|
| POST | `/admin/sessions` | Admin | Create session |
| PUT | `/admin/sessions/:id` | Admin | Update session |
| POST | `/admin/trainers` | Admin | Create trainer |
| GET | `/admin/users` | Admin | List users |
| POST | `/admin/subscriptions` | Admin | Grant subscription |
| GET | `/admin/stats` | Admin | Platform stats |

---

## Frontend Routes (HashRouter)

| Path | Component | Auth |
|---|---|---|
| `#/` | → redirect to `#/schedule` | — |
| `#/login` | LoginPage | Public |
| `#/register` | RegisterPage | Public |
| `#/schedule` | SchedulePage | Required |
| `#/schedule/:id` | SessionDetailPage | Required |
| `#/trainers` | TrainersPage | Required |
| `#/trainers/:id` | TrainerProfilePage | Required |
| `#/bookings` | MyBookingsPage | Required |
| `#/profile` | ProfilePage | Required |
| `#/news` | NewsPage | Required |
| `#/news/:id` | NewsDetailPage | Required |
| `#/notifications` | NotificationsPage | Required |
| `#/admin` | AdminDashboard | Admin only |
| `#/admin/sessions/new` | CreateSessionPage | Admin only |
| `#/admin/trainers/new` | CreateTrainerPage | Admin only |
| `#/admin/news/new` | CreateNewsPage | Admin only |

---

## Authentication Flow

1. User submits login form → `POST /api/auth/login` with `{email, password}`
2. Server validates credentials, returns `{success: true, data: {token, user}}`
3. Frontend stores token in `localStorage['hl_token']`
4. All subsequent requests include `X-Auth-Token: <token>` header
5. 401 response → dispatch `hl:unauthorized` custom event → Zustand logout → navigate to `/login`

### Google OAuth Flow
1. User clicks "Войти через Google" → redirect to `GET /api/auth/google`
2. Backend redirects to Google consent URL
3. Google redirects to `GET /api/auth/google/callback?code=...`
4. Backend exchanges code for token, fetches user info, upserts user, issues JWT
5. Redirect to `FRONTEND_URL/#/?token=<JWT>`
6. Frontend `App.tsx` detects `?token=` in hash, calls `loginWithToken(token)`, navigates to `/schedule`

---

## Test Accounts

| Email | Password | Role |
|---|---|---|
| admin@heroleague.ru | password123 | admin |
| user@example.com | password123 | user |

---

## CI/CD (GitHub Actions)

File: `.github/workflows/deploy.yml`
Trigger: push to `main`

**deploy-backend job:**
1. Docker build `--platform linux/amd64` with tag `:amd64`
2. Push to `cr.yandex/crpdhn2sdv42n950jo8l/heroleague-backend:amd64`
3. `yc serverless container revision deploy` with env vars from GitHub Secrets

**deploy-frontend job:**
1. `npm run build` with `VITE_API_URL` and `VITE_USE_MOCK=false`
2. `aws s3 sync dist/ s3://heroleaguetraining/` with `--acl public-read`

### Required GitHub Secrets
- `YC_SA_KEY_JSON` — Service Account key JSON
- `YC_SA_ID` — Service Account ID (`aje82kgj15pf53knvr7m`)
- `JWT_SECRET`
- `YDB_ENDPOINT`
- `YDB_DATABASE`
- `SA_KEY_B64` — base64 of SA key JSON
- `YC_S3_KEY_ID` — `YCAJEQGWJ-k1n9z-RmUJpbncN`
- `YC_S3_KEY_SECRET`
- `GOOGLE_CLIENT_ID`
- `GOOGLE_CLIENT_SECRET`

---

## Local Development

### Prerequisites
- Node.js 20+
- Docker (for backend)
- `yc` CLI authenticated to Yandex Cloud
- Service Account key at `sa-key.json`

### Backend
```bash
cd backend
npm install
cp .env.example .env   # fill in YDB_ENDPOINT, YDB_DATABASE, SA_KEY_FILE=../sa-key.json, JWT_SECRET
npm run build

# Run migration (creates tables)
SA_KEY_FILE=../sa-key.json \
  YDB_ENDPOINT=grpcs://ydb.serverless.yandexcloud.net:2135 \
  YDB_DATABASE=/ru-central1/b1g0og5epa4gl51a0d7f/etnoea69uj9t96r28gsg \
  JWT_SECRET=dev-secret \
  node dist/db/migrate.js

# Seed test data
SA_KEY_FILE=../sa-key.json ... node dist/seed.js

# Start dev server
npm run dev
```

### Frontend
```bash
cd frontend
npm install
# Development (uses mock data by default)
npm run dev

# Build for production
VITE_API_URL=https://bbaoa8u0si8nb2b4ii0i.containers.yandexcloud.net/api \
  VITE_USE_MOCK=false \
  npm run build
```

### Deploy Frontend Manually
```bash
aws s3 sync frontend/dist/ s3://heroleaguetraining/ \
  --endpoint-url https://storage.yandexcloud.net \
  --acl public-read \
  --delete \
  --exclude ".git/*" \
  --env AWS_ACCESS_KEY_ID=YCAJEQGWJ-k1n9z-RmUJpbncN \
  AWS_SECRET_ACCESS_KEY=<s3-secret>
```

### Deploy Backend Manually
```bash
cd backend
docker build --platform linux/amd64 -t cr.yandex/crpdhn2sdv42n950jo8l/heroleague-backend:amd64 .
docker push cr.yandex/crpdhn2sdv42n950jo8l/heroleague-backend:amd64

yc serverless container revision deploy \
  --container-id bbaoa8u0si8nb2b4ii0i \
  --image cr.yandex/crpdhn2sdv42n950jo8l/heroleague-backend:amd64 \
  --cores 1 --memory 512m --execution-timeout 30s --concurrency 10 \
  --environment KEY=VALUE,...
```

---

## Design System (Frontend)

Colors defined in `tailwind.config.js`:
- `bg-bg` — page background (`#0d0f14`)
- `primary` / `primary-dark` — orange accent (`#FF4500`)
- `surface` / `surface-alt` — card backgrounds
- `ink` / `ink-muted` — text colors

Typography:
- Display: Bebas Neue (`font-display`)
- Body: Inter

Key CSS classes:
- `.card-surface` — glassmorphism card
- `.btn-primary` — orange CTA button
- `.btn-ghost` — transparent bordered button
- `.input-base` — form input

---

## Known Limitations / TODO

- Telegram news sync not yet implemented (requires bot token or t.me/s/ HTML scraping)
- Notifications are mock data (no real push notification system)
- Payments are stub (YooKassa integration incomplete)
- Admin session creation from calendar not directly linked
- Multi-city support removed (Voronezh only for MVP)
