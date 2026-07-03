output "frontend_url" {
  value = "https://${var.domain}"
}

output "frontend_bucket" {
  value = yandex_storage_bucket.frontend.bucket
}

output "cdn_cname" {
  value = yandex_cdn_resource.frontend.cname
}

output "cdn_provider_cname" {
  value = yandex_cdn_resource.frontend.provider_cname
}

output "api_url" {
  value = "https://${var.api_domain}"
}

output "api_gateway_domain" {
  value = yandex_api_gateway.backend.domain
}

output "backend_container_id" {
  value = yandex_serverless_container.backend.id
}

output "registry_id" {
  value = yandex_container_registry.registry.id
}

output "ydb_endpoint" {
  value = yandex_ydb_database_serverless.db.ydb_full_endpoint
}

output "ydb_database" {
  value = yandex_ydb_database_serverless.db.database_path
}

output "backend_service_account_id" {
  value = yandex_iam_service_account.backend_sa.id
}

output "dns_zone_id" {
  value = yandex_dns_zone.main.id
}
