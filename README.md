<p align="center">
  <img src="frontend/public/icon-512.png" alt="OCR Воронеж" width="180">
</p>

# OCR Воронеж

Веб-приложение для записи на тренировки по бегу с препятствиями (OCR) в Воронеже:
расписание, онлайн-запись с листом ожидания, абонементы, профили тренеров, новости клуба
и админ-панель.

**Работает в продакшене:** https://ocr-voronezh.ru

Полностью serverless-проект на Yandex Cloud: инфраструктура описана в Terraform,
деплой — GitHub Actions с раздельными test/prod-окружениями, ручным approval и автоматическим откатом.

## Возможности

- **Спортсмены**: расписание с фильтрами, запись на себя, на детей и членов семьи, лист ожидания,
  отмена записи, абонементы с заморозкой, оценка тренировок и отзывы о тренерах, QR-карта участника.
- **Гости**: запись без регистрации по имени и телефону.
- **Тренеры**: создание и редактирование своих тренировок, списки участников с контактами.
- **Администраторы**: управление тренерами, расписанием, ролями пользователей, абонементами и новостями.
- **Вход** по email/паролю, через Google и Яндекс ID.
- **Новости** автоматически подтягиваются из Telegram-канала клуба.
- **Согласия на обработку персональных данных по 152-ФЗ**: версионируемые документы и неизменяемый журнал согласий.
- Mobile-first интерфейс, устанавливается на телефон как PWA.

## Стек

| Слой | Технологии |
|---|---|
| Frontend | React 19, TypeScript, Vite, TailwindCSS, React Query, Zustand, react-hook-form + zod |
| Backend | Node.js 20, Fastify 4, TypeScript |
| База данных | YDB Serverless |
| Инфраструктура | Yandex Cloud: Serverless Containers, API Gateway, Object Storage, Cloud CDN, Cloud DNS, Certificate Manager, Container Registry |
| IaC | Terraform |
| CI/CD | GitHub Actions, Docker, Playwright |

## Архитектура

```
Браузер ──► Cloud CDN ──► Object Storage (React SPA)
   │
   └──────► API Gateway ──► Serverless Container (Fastify) ──► YDB Serverless
```

Ни одной виртуальной машины: всё масштабируется до нуля и оплачивается по запросам.
Test и prod развёрнуты в **разных облаках** Yandex Cloud.

Подробно — в [docs/architecture.md](docs/architecture.md): схема БД, API, аутентификация,
бизнес-логика записи и журнал согласий.

## CI/CD

```
push в main
   │
   ▼
typecheck ─► build (один раз) ─► deploy test ─► smoke-тесты ─► ручной approval ─► deploy prod ─► smoke prod
                                                                                               │
                                                                                     при падении ▼
                                                                                            rollback
```

- **Build once, deploy many**: Docker-образ собирается один раз; в prod уходит тот же артефакт,
  который прошёл тесты на test-окружении.
- **Ручной approval** перед продом через GitHub Issue.
- **Автоматический откат** на предыдущую ревизию контейнера (backend) или предыдущий `index.html` (frontend),
  если деплой или smoke-тесты в prod упали.
- **Smoke-тесты** — Playwright против задеплоенного test-окружения.
- **Пути фильтруются**: изменения во frontend не пересобирают backend и наоборот.
- **Синк новостей** — cron-workflow раз в час: `t.me` недоступен из serverless-контейнеров,
  поэтому канал парсит раннер GitHub Actions и отправляет посты в API.

## Инфраструктура как код

`terraform/` описывает test-окружение, `terraform/prod/` — prod:

- Serverless Container и API Gateway с кастомным доменом;
- YDB Serverless;
- Object Storage и Cloud CDN для статики;
- Cloud DNS-зона, managed TLS-сертификат с автоматическим прохождением DNS-challenge;
- Container Registry;
- сервисные аккаунты с минимально необходимыми ролями;
- триггеры.

## Безопасность

- Все запросы к БД параметризованы.
- JSON Schema-валидация входных данных, ограничение размера тела запроса.
- Rate limiting: глобальный и усиленный на логин, регистрацию и гостевую запись.
- bcrypt для паролей, JWT, ролевой доступ и проверки владения ресурсами.
- Секреты только в GitHub Environments и переменных окружения контейнера; в образ и бандл не попадают.

## Локальный запуск

Фронтенд можно запустить без бэкенда — по умолчанию он работает на mock-данных:

```bash
cd frontend
npm install
npm run dev
```

Бэкенду нужна база YDB и ключ сервисного аккаунта Yandex Cloud:

```bash
cd backend
npm install
cp .env.example .env     # заполнить YDB_DATABASE, SA_KEY_FILE, JWT_SECRET
set -a; source .env; set +a
npm run migrate          # создать таблицы
npm run seed             # тестовые данные (на prod запрещено)
npm run dev              # http://localhost:3000
```

Чтобы фронтенд ходил в локальный бэкенд — `VITE_USE_MOCK=false VITE_API_URL=http://localhost:3000/api npm run dev`.

E2E-тесты (по умолчанию гоняются против test-окружения, адрес можно переопределить через `BASE_URL`):

```bash
npm install
npx playwright install chromium
npm run test:e2e
```

## Структура

```
backend/      Fastify API: routes/, db/ (YDB, миграции), middleware/ (auth), services/
frontend/     React SPA: pages/, components/, api/, store/
e2e/          Playwright smoke-тесты
terraform/    IaC: test-окружение; terraform/prod/ — prod
scripts/      генерация юридических документов, обновление env контейнера
docs/         архитектура
.github/      CI/CD workflows
```

## Лицензия

Исходный код распространяется под лицензией [MIT](LICENSE).

Название и логотип «OCR Воронеж» не входят в лицензию и используются только с разрешения организаторов клуба.
