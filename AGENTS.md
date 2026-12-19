# OCR Воронеж — контекст для AI-агента

Этот файл читается AI-агентом в начале сессии. Обзор проекта — в [README.md](README.md),
архитектура, схема БД и API — в [docs/architecture.md](docs/architecture.md).

ID облачных ресурсов, имена `yc`-профилей и прочие детали окружений хранятся
локально в `AGENTS.local.md` (в `.gitignore`). Если файла нет — спроси у владельца.

## Стек

- **Frontend**: React + Vite + TypeScript + TailwindCSS, React Query, Zustand → Yandex Object Storage + CDN
- **Backend**: Node.js 20 + Fastify + TypeScript → Yandex Serverless Container за API Gateway
- **БД**: YDB Serverless
- **Auth**: JWT в заголовке `X-Auth-Token` + OAuth (Google, Яндекс)
- **IaC / CI/CD**: Terraform, GitHub Actions

## Структура

```
backend/src/
  db/            YDB-клиент, хелперы, миграции
  middleware/    requireAuth / requireAdmin / requireTrainer / requireTrainerOrAdmin, authz
  routes/        по файлу на ресурс API
  services/      согласия на обработку ПДн (152-ФЗ)
  tools/         CLI-утилиты (продление расписания, синк новостей из Telegram)
frontend/src/
  api/           axios-клиент, эндпоинты, mock-данные
  pages/         страницы + admin/ + trainer/
  store/         Zustand (auth)
terraform/       test-окружение;  terraform/prod/ — prod
e2e/             Playwright smoke-тесты
```

## Важные детали

- **Auth header**: `X-Auth-Token: <jwt>`, НЕ `Authorization: Bearer` — Yandex Cloud перехватывает Bearer.
- **Router**: HashRouter (`/#/schedule`).
- **Mock-режим фронта**: по умолчанию `VITE_USE_MOCK` не `false` → фронт работает на mock-данных без бэкенда.
- **YDB rows**: декодируются через `TypedData.createNativeObjects()` + `normalizeRows()`.
- **JSON-поля тренеров** (`specializations`, `titles`) хранятся строкой, парсятся `parseJsonArray()`.
- **Запросы к YDB** только параметризованные (`$param` + `TypedValues`), имена полей — из allowlist.
- **Docker**: сборка только `--platform linux/amd64`.
- **Миграции** идемпотентны: `node dist/db/migrate.js` создаёт недостающие таблицы.
- Таблица `user_consents` — append-only журнал согласий, никаких UPDATE/DELETE.

## CI/CD

Деплой автоматический при push в `main` (path-filtered), вручную деплоить не нужно:

```
typecheck → build (один раз) → deploy-test → smoke → manual approval → deploy-prod → smoke-prod → rollback при падении
```

Секреты — в GitHub Environments `test` и `production` с одинаковыми именами.

## Тестовые аккаунты

Создаются `seed.ts` только в test-окружении (на prod сид запрещён). Пароли — в `seed.ts`.
