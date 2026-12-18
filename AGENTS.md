# OCR Воронеж — Agent Context

Этот файл читается AI-агентом в начале каждой сессии. Содержит публичную инфраструктурную информацию без секретов.

## Проект

OCR Воронеж — веб-приложение для записи на тренировки по бегу с препятствиями (OCR) в Воронеже: расписание, бронирование занятий, абонементы, профили тренеров, новости клуба и админ-панель. Полноценное full-stack приложение на Yandex Cloud.
GitHub: https://github.com/filimonovadm/ocr-voronezh

## Стек

- **Frontend**: React + Vite + TypeScript + TailwindCSS → Yandex Object Storage (статика)
- **Backend**: Node.js + Fastify + TypeScript → Yandex Serverless Container
- **БД**: YDB Serverless (pay-per-request)
- **Auth**: JWT в X-Auth-Token header + Google OAuth
- **CI/CD**: GitHub Actions → **автодеплой при push в main** (см. секцию CI/CD)

## Окружения

Два окружения в разных облаках Yandex Cloud. Переключение профилей: `yc config profile activate <profile>`.

| | **PROD** | **TEST** |
|--|----------|----------|
| yc профиль | `eminov` | `personal` |
| Frontend | https://ocr-voronezh.ru | https://ocr-voronezh.filimonovdenis.ru |
| API | https://api.ocr-voronezh.ru/api | https://bbaoa8u0si8nb2b4ii0i.containers.yandexcloud.net/api |
| Health | https://api.ocr-voronezh.ru/health | https://bbaoa8u0si8nb2b4ii0i.containers.yandexcloud.net/health |
| GitHub Environment | `production` | `test` |

CI сначала деплоит в TEST, прогоняет smoke, ждёт ручного approval, затем деплоит в PROD.

## Yandex Cloud — ресурсы

### PROD (профиль `eminov`)

| Ресурс | ID / значение |
|--------|---------------|
| Cloud | b1gmj6o3ob3p00n5d04v |
| Folder | b1gr24a0sr66fsttpnno |
| Container (heroleague-backend) | bbapj38fh9o66bhk59k0 |
| — прямой URL | https://bbapj38fh9o66bhk59k0.containers.yandexcloud.net/ |
| Container Registry (heroleague-registry) | crpf9rp4659l3f9cbfsu |
| YDB (heroleague-db) | etnosu397613r36883k0 |
| — database path | /ru-central1/b1gmj6o3ob3p00n5d04v/etnosu397613r36883k0 |
| API Gateway (heroleague-backend-gw) | d5d566nbihev225tvg0d |
| — custom domain | api.ocr-voronezh.ru (cert fpq86ppn4jreajms8ved) |
| Object Storage bucket | ocr-voronezh.ru (public read+list) |
| SA heroleague-backend-sa | aje5rubgo3l5teosg8fu |
| SA heroleague-sa (terraform) | ajekhpqbslljm4jl42n1 |
| SA heroleague-gateway-sa | ajeu54fmlfvcj9hqb9jk |

### TEST (профиль `personal`)

| Ресурс | ID / значение |
|--------|---------------|
| Cloud | b1g0og5epa4gl51a0d7f |
| Folder | b1g7scs6lgrf9ijk4dff |
| Container (heroleague-backend) | bbaoa8u0si8nb2b4ii0i |
| — прямой URL | https://bbaoa8u0si8nb2b4ii0i.containers.yandexcloud.net/ |
| Container Registry (heroleague-registry) | crpdhn2sdv42n950jo8l |
| YDB (heroleague-db) | etnoea69uj9t96r28gsg |
| — database path | /ru-central1/b1g0og5epa4gl51a0d7f/etnoea69uj9t96r28gsg |
| Object Storage bucket | ocr-voronezh.filimonovdenis.ru |
| SA heroleague-sa | aje82kgj15pf53knvr7m |

> **Устаревший ресурс**: bucket `heroleaguetraining` в TEST-фолдере — legacy, больше не используется (public read). Домен `heroleaguetraining.website.yandexcloud.net` заброшен.

Общее: YDB endpoint `grpcs://ydb.serverless.yandexcloud.net:2135`. SA key file `./sa-key.json` (gitignored, ключ от TEST-SA).

## Секреты

Хранятся в `.env.local` (gitignored) и GitHub Secrets. GitHub Environments `test` и `production` содержат секреты с **одинаковыми именами**, но разными значениями — так workflow остаётся env-agnostic. Попроси прочитать `.env.local` если нужны локально.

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
POST /api/auth/me/avatar        # multipart/form-data, field "file" (jpeg/png/webp, ≤512KB) → {avatar_url}
DELETE /api/auth/me/avatar      # удаляет аватар → {avatar_url: null}
GET  /api/users/:id/avatar      # без авторизации, отдаёт байты аватара (Cache-Control/ETag)
GET  /api/auth/google            # → redirect to Google OAuth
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
- **CORS**: backend разрешает все origins по умолчанию (`CORS_ORIGIN || '*'`)
- **YDB rows**: декодируются через `TypedData.createNativeObjects()` + `normalizeRows()`
- **trainer specializations/titles**: хранятся как JSON string в YDB, парсятся на фронте через `parseJsonArray()`
- **Docker**: сборка только `--platform linux/amd64` (YC не поддерживает multi-arch)

## CI/CD (актуально)

Оба пайплайна триггерятся на push в `main`, path-filtered. **Вручную деплоить не нужно.**

Общая схема (build-once → test → approval → prod → rollback):

```
typecheck → build (собрать 1 раз) → deploy-test → smoke-test
   → manual approval (GitHub Issue, approver=filimonovadm)
   → deploy-prod → smoke-prod → rollback-prod (только при падении prod)
```

- **deploy-backend.yml** (триггер `backend/**`): образ собирается один раз, пушится в TEST-registry + экспортируется как tar-артефакт. deploy-prod загружает тот же tar, ретегирует и пушит в PROD-registry → гарантия «тот же артефакт в prod, что тестировали». Настройки контейнера: 1 core, 512MB, concurrency 16, timeout 30s. Rollback через `yc serverless container rollback`.
- **deploy-frontend.yml** (триггер `frontend/**`): собираются ДВА артефакта (test+prod) из одного SHA, т.к. `VITE_API_URL` вшивается на этапе сборки. Перед заливкой `index.html` бэкапится в `.bak`; assets — immutable cache, `index.html` — no-cache. Smoke-test: playwright e2e (`npm run test:e2e`, chromium). Rollback восстанавливает `index.html.bak`.
- **Approval**: `trstringer/manual-approval` (pinned SHA) открывает GitHub Issue; approver пишет `approved`/`denied`, timeout 1440 мин. Используется вместо нативных required-reviewers (недоступны на приватном репо Free/Pro/Team). Rollback НЕ срабатывает при denial — только при реальном падении деплоя/smoke в prod.

## Deploy (ручной — только для аварийных случаев)

> Обычно не нужен: push в `main` деплоит автоматически. Ручной деплой — fallback, если CI недоступен. **Сначала активируй нужный профиль** (`eminov` для prod, `personal` для test) и подставь ID ресурсов из таблиц выше.

### Backend
```bash
cd backend
npm run build
# <REGISTRY> = crpf9rp4659l3f9cbfsu (prod) | crpdhn2sdv42n950jo8l (test)
docker buildx build --platform linux/amd64 \
  -t cr.yandex/<REGISTRY>/heroleague-backend:amd64 --load .
docker push cr.yandex/<REGISTRY>/heroleague-backend:amd64
# <CONTAINER_ID> = bbapj38fh9o66bhk59k0 (prod) | bbaoa8u0si8nb2b4ii0i (test)
# <SA_ID>        = aje5rubgo3l5teosg8fu (prod) | aje82kgj15pf53knvr7m (test)
yc serverless container revision deploy \
  --container-id <CONTAINER_ID> \
  --image cr.yandex/<REGISTRY>/heroleague-backend:amd64 \
  --service-account-id <SA_ID> \
  --execution-timeout 30s --memory 512MB --cores 1 --concurrency 16 \
  --environment JWT_SECRET=...,YDB_ENDPOINT=...,YDB_DATABASE=...,SA_KEY_B64=...,NODE_ENV=production,\
GOOGLE_CLIENT_ID=...,GOOGLE_CLIENT_SECRET=...,YANDEX_CLIENT_ID=...,YANDEX_CLIENT_SECRET=...
```

### Frontend
```bash
cd frontend
# <API_URL> = https://api.ocr-voronezh.ru/api (prod) | https://bbaoa8u0si8nb2b4ii0i.containers.yandexcloud.net/api (test)
# <BUCKET>  = ocr-voronezh.ru (prod) | ocr-voronezh.filimonovdenis.ru (test)
VITE_API_URL=<API_URL> VITE_USE_MOCK=false npm run build

# Upload assets (immutable cache)
aws s3 sync dist/ s3://<BUCKET>/ \
  --endpoint-url https://storage.yandexcloud.net \
  --acl public-read --delete --exclude "index.html" \
  --cache-control "public,max-age=31536000,immutable"

# Upload index.html (no cache)
aws s3 cp dist/index.html s3://<BUCKET>/index.html \
  --endpoint-url https://storage.yandexcloud.net \
  --acl public-read \
  --cache-control "no-cache,no-store,must-revalidate" \
  --content-type "text/html"
```

### DB Migration + Seed
```bash
cd backend
# YDB_DATABASE: prod /ru-central1/b1gmj6o3ob3p00n5d04v/etnosu397613r36883k0
#               test /ru-central1/b1g0og5epa4gl51a0d7f/etnoea69uj9t96r28gsg
SA_KEY_FILE=./sa-key.json \
YDB_ENDPOINT=grpcs://ydb.serverless.yandexcloud.net:2135 \
YDB_DATABASE=<...> \
node dist/db/migrate.js

node dist/seed.js  # same env vars
```

> **Аватары пользователей**: после деплоя бэкенда с поддержкой аватаров (таблица `user_avatars`) нужно
> заново прогнать `node dist/db/migrate.js` в целевом окружении — миграция создаёт таблицу, если её ещё нет
> (существующие таблицы пропускаются, так что повторный прогон безопасен).

## Security Notes

По итогам аудита. SQL/YQL-инъекция **невозможна** — все запросы к пользовательским данным параметризованы (TypedValues `$param`), а динамические имена полей берутся из хардкод-allowlist. Реальные риски — не инъекция, а DoS/flood и авторизация.

### Уже закрыто (audit fixes)

- **Rate limiting** (`@fastify/rate-limit` ^9): глобальный лимит (`RATE_LIMIT_MAX`, default 120/мин), ключ — id пользователя из проверенного JWT, иначе IP (сырой `X-Auth-Token` как ключ НЕ используется — его можно подделать и обойти лимит). Жёсткие per-route лимиты: `/api/auth/login` и `/api/auth/register` 10/мин, гостевой `POST /api/bookings` 15/мин.
- **`bodyLimit`** 64KB в Fastify (`BODY_LIMIT`), было дефолтные 1MB.
- **Schema-валидация** тел запросов (inline Fastify JSON Schema, лимиты длины/диапазонов) на `auth` (register/login), `bookings` (POST `/`, POST `/:id/rate`), `family` (POST `/`).
- **`for_user_id` authz** в `POST /api/bookings`: бронь на другого пользователя разрешена только если он в `family_members` заказчика (иначе 403). Раньше любой авторизованный мог бронировать на чужой `user_id`.
- **Дедуп гостевых броней** по `(session_id, guest_phone)` → 409, чтобы не накручивать `spots_taken`.
- **Rating integrity**: `POST /:id/rate` теперь принимает оценку только для брони со статусом `booked`/`completed` (раньше можно было оценить waitlist/cancelled и перевести её в completed).
- **`qr.ts`**: убран опасный fallback `JWT_SECRET || 'secret'`.

> **Уточнение по IDOR**: `DELETE /:id` и `POST /:id/rate` фильтруют по `booker_user_id = $uid` — это корректная проверка владельца, межпользовательского доступа нет. Прежняя пометка про «семейные брони можно задеть» была неточной.

### Отложено — закрыть в будущем (TODO)

- **Race condition (oversell)**: чтение `spots_taken`/waitlist-флага в `bookings.ts` идёт вне сериализуемой транзакции, а вставка+инкремент — отдельно (`withSession`). При одновременных бронях на последнее место возможна перепродажа. Контейнер работает с `concurrency 16`, так что физически воспроизводимо. **Приоритет: средний.** Фикс дешёвый — обернуть чтение+вставку в `executeTransaction` (`serializableReadWrite`, helper уже есть в `db/helpers`). Ущерб ограничен (1-2 лишних записавшихся), бэк не падает.
- **Подпись webhook YooKassa** (`payments.ts`): вебхук принимает любой POST без проверки подписи. Сейчас **только логирует, в БД ничего не пишет** → риск теоретический. **Становится Critical до включения реальной обработки платежей** — без проверки подписи любой сможет подделать «оплату». Обязательно закрыть ДО того, как webhook начнёт менять статусы/подписки в БД.

### Ещё открыто (Medium/Low)

- Раскрытие рекуррентности в `POST /schedule`: недельное повторение на годы = тысячи INSERT за один запрос (DoS).
- CORS по умолчанию `*`.
- `GET /api/admin/stats` использует `requireAuth` вместо `requireAdmin`.
- Запросы без LIMIT: `subscriptions/my`, `venues`.
- JWT передаётся в URL при OAuth-редиректе (`oauth.ts`).
- Полное логирование тел OAuth-ответов (`oauth.ts`).
- Нет security-заголовков (helmet/CSP/HSTS/X-Frame-Options).
- `seed.ts` печатает тестовый пароль `password123` в stdout.

**Что уже хорошо:** `.gitignore` закрывает `sa-key.json`/`.env.local`/`*-key.json`; bcrypt cost 10; JWT через `@fastify/jwt` (expiry 7d); секретов во фронт-бандле нет; error handler не отдаёт stack trace.
