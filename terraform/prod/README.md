# Prod Environment (YC cloud "eminov") — Runbook

This module stands up the **production** environment for `ocr-voronezh.ru` in the
Yandex Cloud account **eminov**. The existing `terraform/` module and the live
`personal` cloud remain the **test** environment (`ocr-voronezh.filimonovdenis.ru`)
and are not touched by this module.

Architecture mirrors personal:

- Frontend: Object Storage (website mode) behind **CDN** with a managed TLS cert.
- Backend: Serverless Container fronted by **API Gateway** at `api.ocr-voronezh.ru`.
- DB: YDB Serverless (created empty, then migrated + seeded).
- DNS: `ocr-voronezh.ru` zone in YC Cloud DNS (eminov).

> The CI/CD pipeline deploys **test first → waits for your approval → then prod**.
> This runbook covers the **one-time infrastructure bootstrap** that must happen
> before the pipeline can deploy to prod.

---

## Ordered manual prerequisites

Do these **in order**. Steps marked (once) are one-time; the pipeline handles
ongoing deploys afterwards.

### 1. Authenticate `yc` / `terraform` against eminov (once)

Create a service-account key JSON for a bootstrap SA in eminov that has rights to
create the resources below (e.g. `admin` on the target folder), and save it as
`sa-key-eminov.json` in the repo root (gitignored, same pattern as `sa-key.json`).

```bash
yc config profile create eminov            # or reuse an existing profile
yc config set folder-id <EMINOV_FOLDER_ID>
# ...set token/SA per your eminov auth method...
```

### 2. CDN provider activation — OBSOLETE (kept for history)

Manual activation is no longer needed: per official YC docs, "provider activation
happens automatically" on first CDN resource creation (`--type gcore` is deprecated;
`yandex_cdn_resource` defaults to `provider_type = "ourcdn"`). No action required.

### 3. Confirm the DNS zone delegation (once)

`ocr-voronezh.ru` must be delegated to YC Cloud DNS in eminov (NS records at the
registrar point to `ns1.yandexcloud.net` / `ns2.yandexcloud.net`). This module
creates the `yandex_dns_zone`; delegation at the registrar is a manual step if not
already done.

### 4. First Terraform apply — infra without the real image (once)

The backend image does not exist in the eminov registry yet, so apply in two
phases.

```bash
cp terraform.tfvars.example terraform.tfvars   # then fill in real values
terraform -chdir=terraform/prod init
terraform -chdir=terraform/prod apply
```

Leave `backend_image` at its placeholder for this first apply if the registry does
not exist yet; the container may fail to pull until phase 6. All other resources
(SA, bucket, YDB, registry, CDN, cert, API Gateway, DNS) are created here.

> The managed certificate uses `DNS_CNAME` validation. Terraform creates the
> validation record in the same zone and waits (`wait_validation = true`). First
> apply can take several minutes while the cert validates.

### 5. Add GitHub `production` environment secrets (once)

In GitHub → Settings → Environments → **production**, add the eminov-cloud secrets.
Use the **same names** as the `test` environment so the workflow stays env-agnostic:

| Secret | Value (eminov) |
|--------|----------------|
| `YC_SA_KEY_JSON` | eminov deploy SA key JSON (for `docker login` + `yc`) |
| `YC_SA_ID` | eminov backend SA id (container run SA) |
| `YC_S3_KEY_ID` / `YC_S3_KEY_SECRET` | eminov static access key for S3 sync |
| `JWT_SECRET` | prod JWT secret |
| `YDB_ENDPOINT` / `YDB_DATABASE` | from `terraform output` (prod YDB) |
| `SA_KEY_B64` | base64 of the eminov SA key JSON used by the app |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | prod OAuth |
| `YANDEX_CLIENT_ID` / `YANDEX_CLIENT_SECRET` | prod OAuth — see note below |

> **OAuth app ownership (prod vs test).** The **prod** Yandex OAuth app is
> registered in the **eminov** Yandex account (redirect URI
> `https://api.ocr-voronezh.ru/api/auth/yandex/callback`); the **test** Yandex
> OAuth app lives in the maintainer's personal Yandex account (redirect URI
> `https://bbaoa8u0si8nb2b4ii0i.containers.yandexcloud.net/api/auth/yandex/callback`).
> They are **separate apps with separate `YANDEX_CLIENT_ID`/`YANDEX_CLIENT_SECRET`**,
> so a test login can never surface the prod consent screen (or vice versa).
> Keep the prod credentials only in the GitHub `production` environment and in
> `terraform/prod/terraform.tfvars` (gitignored). The same applies to Google OAuth.

These are **prod-only** secrets (the `test` env reads its equivalents from
workflow `env:` literals, so they only need to exist in the `production` env):

| Secret (production only) | Value (eminov) |
|--------|----------------|
| `PROD_BACKEND_IMAGE` | `cr.yandex/<eminov_registry_id>/heroleague-backend` (from `terraform output registry_id`) |
| `YC_FOLDER_ID` | eminov folder id |
| `YC_CONTAINER_ID` | eminov serverless container id (from `terraform output backend_container_id`) |

Environment-scoped secrets are supported on GitHub Free/Pro/Team for private repos.

### 6. Push the first backend image + re-apply (once)

Build and push the image to the eminov registry created in step 4, then set
`backend_image` to the real registry path and re-apply so the container runs it:

```bash
# registry id from: terraform -chdir=terraform/prod output registry_id
# ...docker buildx build --platform linux/amd64 ... push to cr.yandex/<id>/heroleague-backend:latest
```

Set `backend_image = "cr.yandex/<registry_id>/heroleague-backend:latest"` in
`terraform.tfvars` and run `terraform apply` again. From here on the pipeline
manages image revisions.

### 7. Migrate + seed prod YDB (once)

```bash
cd backend && npm run build
SA_KEY_FILE=../sa-key-eminov.json \
YDB_ENDPOINT=<prod endpoint> YDB_DATABASE=<prod database> \
node dist/db/migrate.js
SA_KEY_FILE=../sa-key-eminov.json \
YDB_ENDPOINT=<prod endpoint> YDB_DATABASE=<prod database> \
node dist/seed.js
```

### 8. Register prod OAuth redirect URIs (once, in provider consoles)

Add these callback URLs in the Google and Yandex OAuth app settings:

- `https://api.ocr-voronezh.ru/api/auth/google/callback`
- `https://api.ocr-voronezh.ru/api/auth/yandex/callback`

The app reads `BACKEND_URL=https://api.ocr-voronezh.ru` and
`FRONTEND_URL=https://ocr-voronezh.ru` (set as container env by this module).

---

## After bootstrap: the deploy pipeline

Once the above is done, a push to `main` triggers:

1. **build** (once, tagged by commit SHA)
2. **deploy-test** → personal cloud (`ocr-voronezh.filimonovdenis.ru`)
3. **smoke-test**
4. **approval gate** — a GitHub Issue is opened and tags `filimonovadm`; comment
   `approved` to continue or `denied` to stop (prod is skipped on denial)
5. **deploy-prod** → eminov cloud (`ocr-voronezh.ru`)
6. **smoke-prod**
7. **rollback-prod** — only if the prod deploy or prod smoke fails (never on denial)

---

## Verify the module locally

```bash
terraform -chdir=terraform/prod init -backend=false
terraform -chdir=terraform/prod validate
terraform -chdir=terraform/prod fmt -check
```

## Outputs

`terraform -chdir=terraform/prod output` exposes: `frontend_url`, `frontend_bucket`,
`cdn_cname`, `cdn_provider_cname`, `api_url`, `api_gateway_domain`,
`backend_container_id`, `registry_id`, `ydb_endpoint`, `ydb_database`,
`backend_service_account_id`, `dns_zone_id`.
