# ============================================================
# Timer trigger: hourly Telegram news sync
# Invokes the backend container at /api/news/sync/internal.
# The trigger cannot send custom headers, so INGEST_SECRET is
# passed as the timer payload and validated by the endpoint.
# ============================================================
resource "yandex_function_trigger" "news_sync" {
  name        = "heroleague-news-sync"
  description = "Hourly Telegram news sync for Гонка Титанов"
  folder_id   = var.folder_id

  timer {
    cron_expression = "0 0 * * ? *"
    payload         = var.ingest_secret
  }

  container {
    id                 = yandex_serverless_container.backend.id
    path               = "/api/news/sync/internal"
    service_account_id = yandex_iam_service_account.heroleague_sa.id
    retry_attempts     = 2
    retry_interval     = "30s"
  }
}
