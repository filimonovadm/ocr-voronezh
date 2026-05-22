output "frontend_url" {
  value = "https://${yandex_storage_bucket.frontend.bucket}.website.yandexcloud.net"
}

output "backend_url" {
  value = "https://${yandex_serverless_container.backend.id}.containers.yandexcloud.net"
}

output "ydb_endpoint" {
  value = yandex_ydb_database_serverless.heroleague_db.ydb_full_endpoint
}

output "ydb_database" {
  value = yandex_ydb_database_serverless.heroleague_db.database_path
}

output "registry_id" {
  value = yandex_container_registry.heroleague.id
}

output "service_account_id" {
  value = yandex_iam_service_account.heroleague_sa.id
}
