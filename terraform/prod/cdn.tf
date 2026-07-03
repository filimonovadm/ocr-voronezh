resource "yandex_cdn_origin_group" "frontend" {
  name      = "heroleague-frontend-origin"
  folder_id = var.folder_id
  use_next  = true

  origin {
    source = "${yandex_storage_bucket.frontend.bucket}.website.yandexcloud.net"
    backup = false
  }
}

resource "yandex_cdn_resource" "frontend" {
  cname               = var.domain
  folder_id           = var.folder_id
  active              = true
  origin_protocol     = "http"
  origin_group_id     = yandex_cdn_origin_group.frontend.id
  secondary_hostnames = ["www.${var.domain}"]

  ssl_certificate {
    type                   = "certificate_manager"
    certificate_manager_id = data.yandex_cm_certificate.main.id
  }

  options {
    # NoSuchBucket unless the Host header matches the website endpoint exactly.
    custom_host_header     = "${yandex_storage_bucket.frontend.bucket}.website.yandexcloud.net"
    redirect_http_to_https = true
  }
}
