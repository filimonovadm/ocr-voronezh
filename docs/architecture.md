# Архитектура

## Общая схема

```
                     ┌──────────────────────── Yandex Cloud ─────────────────────────┐
                     │                                                                │
 Браузер / PWA ──────┼──► Cloud CDN ──► Object Storage (статика React SPA)            │
                     │                                                                │
                     ├──► API Gateway (api.<домен>) ──► Serverless Container          │
                     │                                   Node.js 20 + Fastify          │
                     │                                        │                        │
                     │                                        ▼                        │
                     │                                   YDB Serverless                │
                     │                                                                │
                     │   Cloud DNS + Certificate Manager (Let's Encrypt)               │
                     └────────────────────────────────────────────────────────────────┘
                                          ▲
 GitHub Actions ──────────────────────────┘  сборка, деплой, синк новостей из Telegram
```

Всё serverless: нет ни одной виртуальной машины, оплата по факту запросов.
Вся инфраструктура описана в Terraform (`terraform/` — test, `terraform/prod/` — prod).

## Окружения

| | test | prod |
|---|---|---|
| Облако Yandex Cloud | отдельное | отдельное |
| Frontend | Object Storage (website hosting) | Object Storage + Cloud CDN, свой домен |
| Backend | Serverless Container | Serverless Container за API Gateway с кастомным доменом |
| GitHub Environment | `test` | `production` (деплой после ручного approval) |

Окружения живут в разных облаках, поэтому ошибка в test не может задеть prod-ресурсы.
Секреты в обоих GitHub Environments называются одинаково, поэтому workflow не зависят от окружения.

## CI/CD

Три workflow в `.github/workflows/`:

**deploy-backend.yml** (push в `main`, изменения в `backend/**`)

```
typecheck → build → deploy-test → smoke-test → approval → deploy-prod → smoke-prod
                                                                    └─► rollback-prod (при падении)
```

- Docker-образ собирается **один раз**: пушится в test-registry и сохраняется как tar-артефакт.
  `deploy-prod` берёт тот же tar, перетегирует и пушит в prod-registry — в prod уходит ровно то,
  что прошло тесты.
- Ручной approval через GitHub Issue (`trstringer/manual-approval`, зафиксирован по SHA):
  нативные required reviewers недоступны на приватном репозитории бесплатного плана.
- Откат — `yc serverless container rollback` на предыдущую ревизию.

**deploy-frontend.yml** (изменения в `frontend/**`)

- Собираются два артефакта из одного SHA (test и prod), потому что `VITE_API_URL` вшивается при сборке.
- Ассеты заливаются с `immutable`-кешем, `index.html` — с `no-cache`; перед заливкой
  `index.html` бэкапится, откат восстанавливает бэкап.
- Smoke-тест — Playwright (`e2e/`) против задеплоенного test-окружения.

**sync-news.yml** (cron раз в час)

- `t.me` недоступен из serverless-контейнеров Yandex Cloud (соединение висит до таймаута),
  поэтому раннер GitHub Actions сам забирает и парсит публичный Telegram-канал клуба,
  а готовые посты отправляет на защищённый секретом эндпоинт `/api/news/sync/internal`.

## Backend

Fastify-приложение (`backend/src/index.ts`), маршруты — по файлу на ресурс в `routes/`.

**Безопасность**

- Все запросы к YDB параметризованы (`$param` + `TypedValues`), динамические имена полей — только из allowlist.
- JSON Schema-валидация тел запросов, `bodyLimit` 64 KB.
- Rate limiting (`@fastify/rate-limit`): глобальный лимит + жёсткие лимиты на логин, регистрацию
  и гостевую запись. Ключ — id из проверенного JWT, иначе IP.
- Пароли — bcrypt; JWT подписывается через `@fastify/jwt`, срок жизни 7 дней.
- Ролевой доступ через `preHandler`: `requireAuth`, `requireAdmin`, `requireTrainer`, `requireTrainerOrAdmin`,
  плюс проверки владения (тренер управляет только своими тренировками).

**Роли**: `athlete` (запись, профиль, семья), `trainer` (свои тренировки, списки участников),
`admin` (всё, включая тренеров, роли и новости).

**Бизнес-логика записи** (`routes/bookings.ts`, `db/waitlist.ts`)

- Запись на себя, на члена семьи (только из своего `family_members`) или гостевая запись
  без аккаунта (имя + телефон, дедупликация по телефону).
- При заполненной группе — лист ожидания; при отмене чужой записи первый из листа
  автоматически переводится в `booked`.
- Запись открывается за неделю до тренировки.
- При отмене тренировки участники получают уведомление.

**Согласия по 152-ФЗ** (`services/consents.ts`)

- Юридические документы версионируются (`frontend/src/legal/*.md` → `scripts/gen-legal.mjs`),
  для каждой версии хранится хеш.
- Таблица `user_consents` — append-only журнал: каждое действие (дать / отозвать) — новая строка
  с версией и хешем документа, каналом, IP и User-Agent. Текущее состояние вычисляется как
  последняя запись по `(subject_key, consent_type)`.
- Все поля записи вычисляются на сервере; версия от клиента используется только чтобы
  обнаружить устаревший бандл (409 → перезагрузка SPA).

## Frontend

- React SPA на Vite, HashRouter (статический хостинг без серверного роутинга).
- Данные — React Query, состояние авторизации — Zustand.
- Формы — react-hook-form + zod.
- Mobile-first, устанавливается как PWA.
- **Mock-режим**: пока `VITE_USE_MOCK` не равен `false`, все запросы отдаются из `api/mockData.ts`,
  поэтому фронт можно запустить без бэкенда.

## Аутентификация

1. Логин/регистрация по email и паролю → `{ token, user }`.
2. Токен хранится в `localStorage` и отправляется в заголовке `X-Auth-Token`.
   `Authorization: Bearer` не используется: Yandex Cloud перехватывает этот заголовок
   для собственной IAM-авторизации.
3. OAuth через Google и Яндекс реализован вручную (authorization code flow):
   бэкенд обменивает код на токен, создаёт или находит пользователя и редиректит на фронт с JWT.
4. Ответ 401 → событие `hl:unauthorized` → logout и переход на страницу входа.

## Схема БД (YDB)

Время везде — `Uint64` (Unix ms), деньги — `Uint64` в копейках.

| Таблица | Назначение | Ключевые поля |
|---|---|---|
| `users` | пользователи | `email`, `phone`, `password_hash`, `role`, `level`, `city` |
| `user_avatars` | байты аватаров, отдельно от `users` | `user_id` (PK), `mime`, `data` |
| `trainers` | профили тренеров, привязаны к `users` | `user_id`, `specializations` (Json), `rating`, `reviews_count` |
| `trainer_reviews` | отзывы о тренерах | `trainer_id`, `user_id`, `rating` |
| `venues` | площадки | `address`, `lat`, `lng` |
| `sessions` | тренировки | `type`, `discipline`, `difficulty`, `trainer_id`, `venue_id`, `start_time`, `capacity`, `spots_taken`, `status` |
| `bookings` | записи | `user_id` (кто идёт), `booker_user_id` (кто записал), `session_id`, `status`, `rating` |
| `subscriptions` | абонементы | `balance`, `starts_at`, `expires_at`, `frozen_at`, `frozen_until` |
| `payments` | платежи | `amount`, `method`, `status`, `yookassa_payment_id` |
| `family_members` | семейные связи | `owner_user_id`, `member_user_id`, `relationship` |
| `news` | новости клуба | `type`, `published_at`, `source_id` (id поста в Telegram) |
| `cities` | города | `timezone`, `is_active` |
| `push_tokens` | токены push-уведомлений | `token`, `platform` |
| `user_consents` | журнал согласий 152-ФЗ | PK `(subject_key, consent_type, event_at, event_id)` |

Миграции (`backend/src/db/migrate.ts`) идемпотентны: создаются только отсутствующие таблицы.

## API

Базовый путь — `/api`, авторизация — заголовок `X-Auth-Token`.

| Префикс | Эндпоинты |
|---|---|
| `/auth` | `POST /register`, `POST /login`, `GET/PUT /me`, `POST/DELETE /me/avatar`, `GET /google`, `GET /yandex` (+ `/callback`) |
| `/schedule` | `GET /` (фильтры: дата, дисциплина, тренер, сложность, тип, свободные места), `GET /:id`, `POST /`, `PATCH /:id`, `DELETE /:id`, `GET /:id/participants` |
| `/bookings` | `POST /`, `GET /my`, `DELETE /:id`, `POST /:id/rate` |
| `/trainers` | `GET /`, `GET /:id`, `GET /:id/reviews`, `GET /:id/sessions`, `POST /:id/reviews` |
| `/subscriptions` | `GET /my`, `POST /purchase`, `POST /:id/freeze`, `POST /:id/unfreeze` |
| `/family` | `GET /`, `POST /`, `DELETE /:id` |
| `/news` | `GET /`, `GET /:id`, `POST /`, `PATCH /:id`, `DELETE /:id`, `POST /sync/internal` |
| `/consents` | `POST /` |
| `/admin` | тренеры, тренировки, пользователи и роли, абонементы, `GET /stats` — только `admin` |
| прочее | `/cities`, `/venues`, `/qr`, `/payments/my`, `/users/:id/avatar`, `/health` |
