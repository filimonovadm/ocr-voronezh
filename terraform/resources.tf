# ============================================================
# Service Account
# ============================================================
resource "yandex_iam_service_account" "heroleague_sa" {
  name        = "heroleague-sa"
  description = "Hero League Training service account"
  folder_id   = var.folder_id
}

resource "yandex_resourcemanager_folder_iam_member" "sa_ydb_admin" {
  folder_id = var.folder_id
  role      = "ydb.admin"
  member    = "serviceAccount:${yandex_iam_service_account.heroleague_sa.id}"
}

resource "yandex_resourcemanager_folder_iam_member" "sa_storage_admin" {
  folder_id = var.folder_id
  role      = "storage.admin"
  member    = "serviceAccount:${yandex_iam_service_account.heroleague_sa.id}"
}

resource "yandex_resourcemanager_folder_iam_member" "sa_container_invoker" {
  folder_id = var.folder_id
  role      = "serverless.containers.invoker"
  member    = "serviceAccount:${yandex_iam_service_account.heroleague_sa.id}"
}

resource "yandex_resourcemanager_folder_iam_member" "sa_registry_puller" {
  folder_id = var.folder_id
  role      = "container-registry.images.puller"
  member    = "serviceAccount:${yandex_iam_service_account.heroleague_sa.id}"
}

# ============================================================
# Object Storage (Frontend)
# ============================================================
resource "yandex_storage_bucket" "frontend" {
  bucket     = "heroleaguetraining"
  folder_id  = var.folder_id
  acl        = "public-read"

  website {
    index_document = "index.html"
    error_document = "index.html"
  }

  cors_rule {
    allowed_headers = ["*"]
    allowed_methods = ["GET", "HEAD"]
    allowed_origins = ["*"]
    max_age_seconds = 3600
  }
}

# ============================================================
# YDB Serverless Database
# ============================================================
resource "yandex_ydb_database_serverless" "heroleague_db" {
  name      = "heroleague-db"
  folder_id = var.folder_id

  serverless_database {
    enable_throttling_rcu_limit = false
  }
}

# ============================================================
# Container Registry
# ============================================================
resource "yandex_container_registry" "heroleague" {
  name      = "heroleague-registry"
  folder_id = var.folder_id
}

# ============================================================
# Serverless Container (Backend)
# ============================================================
resource "yandex_serverless_container" "backend" {
  name               = "heroleague-backend"
  folder_id          = var.folder_id
  memory             = 512
  cores              = 1
  execution_timeout  = "30s"
  concurrency        = 16
  service_account_id = yandex_iam_service_account.heroleague_sa.id

  image {
    url = "cr.yandex/${yandex_container_registry.heroleague.id}/heroleague-backend:latest"
    environment = {
      NODE_ENV             = "production"
      JWT_SECRET           = var.jwt_secret
      YDB_ENDPOINT         = yandex_ydb_database_serverless.heroleague_db.ydb_full_endpoint
      YDB_DATABASE         = yandex_ydb_database_serverless.heroleague_db.database_path
      GOOGLE_CLIENT_ID     = var.google_client_id
      GOOGLE_CLIENT_SECRET = var.google_client_secret
    }
  }
}
