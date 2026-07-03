resource "yandex_iam_service_account" "backend_sa" {
  name        = "heroleague-backend-sa"
  description = "Hero League Training prod backend service account"
  folder_id   = var.folder_id
}

resource "yandex_iam_service_account" "gateway_sa" {
  name        = "heroleague-gateway-sa"
  description = "Hero League Training prod API Gateway service account"
  folder_id   = var.folder_id
}

resource "yandex_resourcemanager_folder_iam_member" "backend_ydb_admin" {
  folder_id = var.folder_id
  role      = "ydb.admin"
  member    = "serviceAccount:${yandex_iam_service_account.backend_sa.id}"
}

resource "yandex_resourcemanager_folder_iam_member" "backend_storage_admin" {
  folder_id = var.folder_id
  role      = "storage.admin"
  member    = "serviceAccount:${yandex_iam_service_account.backend_sa.id}"
}

resource "yandex_resourcemanager_folder_iam_member" "backend_container_invoker" {
  folder_id = var.folder_id
  role      = "serverless.containers.invoker"
  member    = "serviceAccount:${yandex_iam_service_account.backend_sa.id}"
}

resource "yandex_resourcemanager_folder_iam_member" "backend_registry_puller" {
  folder_id = var.folder_id
  role      = "container-registry.images.puller"
  member    = "serviceAccount:${yandex_iam_service_account.backend_sa.id}"
}

resource "yandex_resourcemanager_folder_iam_member" "gateway_container_invoker" {
  folder_id = var.folder_id
  role      = "serverless-containers.containerInvoker"
  member    = "serviceAccount:${yandex_iam_service_account.gateway_sa.id}"
}

resource "yandex_storage_bucket" "frontend" {
  bucket    = var.domain
  folder_id = var.folder_id
  acl       = "public-read"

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

resource "yandex_ydb_database_serverless" "db" {
  name      = "heroleague-db"
  folder_id = var.folder_id

  serverless_database {
    enable_throttling_rcu_limit = false
  }
}

resource "yandex_container_registry" "registry" {
  name      = "heroleague-registry"
  folder_id = var.folder_id
}

resource "yandex_serverless_container" "backend" {
  name               = "heroleague-backend"
  folder_id          = var.folder_id
  memory             = 512
  cores              = 1
  execution_timeout  = "30s"
  concurrency        = 16
  service_account_id = yandex_iam_service_account.backend_sa.id

  image {
    url = var.backend_image
    environment = {
      NODE_ENV             = "production"
      JWT_SECRET           = var.jwt_secret
      YDB_ENDPOINT         = yandex_ydb_database_serverless.db.ydb_full_endpoint
      YDB_DATABASE         = yandex_ydb_database_serverless.db.database_path
      SA_KEY_B64           = var.sa_key_b64
      FRONTEND_URL         = "https://${var.domain}"
      BACKEND_URL          = "https://${var.api_domain}"
      GOOGLE_CLIENT_ID     = var.google_client_id
      GOOGLE_CLIENT_SECRET = var.google_client_secret
      YANDEX_CLIENT_ID     = var.yandex_client_id
      YANDEX_CLIENT_SECRET = var.yandex_client_secret
    }
  }
}
