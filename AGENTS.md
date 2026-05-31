# Hero League Training — Agent Context

Этот файл читается AI-агентом в начале каждой сессии. Содержит публичную инфраструктурную информацию без секретов.

## Проект

Web-клон iOS-приложения Hero League Training (фитнес-бронирование, Воронеж).
GitHub: https://github.com/filimonovadm/heroleaguetraining (приватный)

## Стек

- **Frontend**: React + Vite + TypeScript + TailwindCSS → Yandex Object Storage (статика)
- **Backend**: Node.js + Fastify + TypeScript → Yandex Serverless Container
- **БД**: YDB Serverless (pay-per-request)
- **Auth**: JWT в X-Auth-Token header + Google OAuth
- **CI/CD**: GitHub Actions → **автодеплой при push в main** (фронт и бэк деплоятся автоматически, вручную ничего делать не нужно)
  - `deploy-backend.yml` — триггер: `backend/**` или сам workflow-файл
  - `deploy-frontend.yml` — триггер: `frontend/**` или сам workflow-файл
  - Оба пайплайна: typecheck → build → deploy → smoke-test → rollback при падении

## URLs

| Сервис | URL |
|--------|-----|
| Frontend | https://heroleaguetraining.website.yandexcloud.net/ |
| Backend | https://bbaoa8u0si8nb2b4ii0i.containers.yandexcloud.net/ |
| Health check | https://bbaoa8u0si8nb2b4ii0i.containers.yandexcloud.net/health |

## Yandex Cloud

| Ресурс | ID / значение |
|--------|---------------|
| Folder | b1g7scs6lgrf9ijk4dff |
| Service Account | aje82kgj15pf53knvr7m (heroleague-sa) |
| Container ID | bbaoa8u0si8nb2b4ii0i (heroleague-backend) |
| Container Registry | crpdhn2sdv42n950jo8l (heroleague-registry) |
| Docker image | cr.yandex/crpdhn2sdv42n950jo8l/heroleague-backend:latest (CI тегирует по `<sha>` + `latest`) |
| Object Storage bucket | heroleaguetraining |
| YDB endpoint | grpcs://ydb.serverless.yandexcloud.net:2135 |
| YDB database | /ru-central1/b1g0og5epa4gl51a0d7f/etnoea69uj9t96r28gsg |
| SA key file | /Users/user/Projects/heroleaguetraining/sa-key.json (gitignored) |

## Секреты

Хранятся в `.env.local` (gitignored) и GitHub Secrets. Попроси прочитать `.env.local` если нужны.

## Роли пользователей

- `admin` — полный доступ, управление ролями
- `trainer` — создание тренировок, просмотр участников
- `athlete` — бронирование, просмотр расписания

## Тестовые аккаунты (seed)

| Email | Пароль | Роль |
|-------|--------|------|
| admin@heroleague.ru | password123 | admin |
| trainer@heroleague.ru | password123 | trainer |
| user@example.com | password123 | athlete |
| athlete@example.com | password123 | athlete |

## Структура проекта

```
heroleaguetraining/
├── backend/                    # Fastify API
│   └── src/
│       ├── db/                 # YDB client, helpers, migrate, params
│       ├── middleware/auth.ts  # requireAuth, requireAdmin, requireTrainer, requireTrainerOrAdmin
│       ├── routes/             # auth, schedule, bookings, trainers, subscriptions, news, family, admin, cities, payments, qr, oauth
│       ├── seed.ts             # Seed data
│       ├── cleanup.ts          # Drop seed data
│       └── index.ts            # Fastify app entry
├── frontend/                   # React SPA
│   └── src/
│       ├── api/                # client.ts (axios, X-Auth-Token), endpoints.ts
│       ├── components/         # layout (MobileShell, TopHeader, BottomNav), RoleGate, ui/
│       ├── pages/              # все страницы + admin/ + trainer/
│       ├── store/              # auth.ts (Zustand) — useIsAdmin, useIsTrainer, useIsTrainerOrAdmin
│       └── types/index.ts      # Role = 'admin' | 'trainer' | 'athlete'
├── terraform/                  # YC infrastructure as code
├── .github/workflows/          # CI/CD (deploy-backend.yml, deploy-frontend.yml)
├── SPEC.md                     # Техническая спецификация
└── AGENTS.md                   # Этот файл
```

## API (ключевые эндпоинты)

```
POST /api/auth/login            # {email, password} → {token, user}
POST /api/auth/register         # {name?, email, password, city?} → {token, user}
GET  /api/auth/me               # X-Auth-Token → user
GET  /api/auth/google           # → redirect to Google OAuth
GET  /api/schedule              # ?city=&date=&discipline=&trainer_id=&difficulty=&type=&has_spots=
GET  /api/schedule/:id          # session detail
POST /api/schedule              # trainer/admin — create session
GET  /api/schedule/:id/participants  # trainer-owner/admin only
POST /api/bookings              # {session_id, family_member_id?}
GET  /api/bookings/my
DELETE /api/bookings/:id
GET  /api/trainers              # ?city=&specialization=
GET  /api/trainers/:id          # + reviews + upcoming_sessions
GET  /api/trainers/:id/reviews
GET  /api/trainers/:id/sessions
GET  /api/news                  # ?city=&type=
GET  /api/subscriptions/my
GET  /api/family
POST /api/family
GET  /api/admin/users           # admin only
PATCH /api/admin/users/:id/role # admin only — {role: 'trainer'|'athlete'}
GET  /api/qr                    # QR-код членской карты
```

## Важные детали

- **Auth header**: `X-Auth-Token: <jwt>` (НЕ `Authorization: Bearer` — YC перехватывает Bearer)
- **Router**: HashRouter (`/#/schedule`, `/#/login` и т.д.)
- **CORS**: backend разрешает все origins в production
- **YDB rows**: декодируются через `TypedData.createNativeObjects()` + `normalizeRows()`
- **trainer specializations/titles**: хранятся как JSON string в YDB, парсятся на фронте через `parseJsonArray()`
- **Docker**: сборка только `--platform linux/amd64` (YC не поддерживает multi-arch)

## Deploy (вручную)

### Backend
```bash
cd backend
npm run build
docker buildx build --platform linux/amd64 \
  -t cr.yandex/crpdhn2sdv42n950jo8l/heroleague-backend:amd64 --load .
docker push cr.yandex/crpdhn2sdv42n950jo8l/heroleague-backend:amd64
yc serverless container revision deploy \
  --container-id bbaoa8u0si8nb2b4ii0i \
  --image cr.yandex/crpdhn2sdv42n950jo8l/heroleague-backend:amd64 \
  --service-account-id aje82kgj15pf53knvr7m \
  --execution-timeout 30s --memory 512MB --cores 1 --concurrency 16 \
  --environment JWT_SECRET=...,YDB_ENDPOINT=...,YDB_DATABASE=...,SA_KEY_B64=...,NODE_ENV=production,\
GOOGLE_CLIENT_ID=...,GOOGLE_CLIENT_SECRET=...,YANDEX_CLIENT_ID=...,YANDEX_CLIENT_SECRET=...
```

### Frontend
```bash
cd frontend
VITE_API_URL=https://bbaoa8u0si8nb2b4ii0i.containers.yandexcloud.net/api \
VITE_USE_MOCK=false npm run build

# Upload assets (immutable cache)
aws s3 sync dist/ s3://heroleaguetraining/ \
  --endpoint-url https://storage.yandexcloud.net \
  --acl public-read \
  --delete \
  --exclude "index.html" \
  --cache-control "public,max-age=31536000,immutable"

# Upload index.html (no cache)
aws s3 cp dist/index.html s3://heroleaguetraining/index.html \
  --endpoint-url https://storage.yandexcloud.net \
  --acl public-read \
  --cache-control "no-cache,no-store,must-revalidate" \
  --content-type "text/html"
```

### DB Migration + Seed
```bash
cd backend
SA_KEY_FILE=/Users/user/Projects/heroleaguetraining/sa-key.json \
YDB_ENDPOINT=grpcs://ydb.serverless.yandexcloud.net:2135 \
YDB_DATABASE=/ru-central1/b1g0og5epa4gl51a0d7f/etnoea69uj9t96r28gsg \
node dist/db/migrate.js

node dist/seed.js  # same env vars
```
