resource "yandex_dns_zone" "main" {
  name      = "ocr-voronezh-ru"
  folder_id = var.folder_id
  zone      = "${var.domain}."
  public    = true
}

resource "yandex_cm_certificate" "main" {
  name      = "ocr-voronezh-ru-cert"
  folder_id = var.folder_id
  domains   = [var.domain, "*.${var.domain}"]

  managed {
    challenge_type = "DNS_CNAME"
  }
}

# RES-1: iterate every DNS challenge the CM cert requires. Keyed by dns_name via
# for_each over the challenges list. challenge_count is unreliable (reports 0 for
# a wildcard+apex DNS_CNAME cert whose challenges collapse to one _acme-challenge
# record), so we drive off the populated challenges list itself.
resource "yandex_dns_recordset" "cert_challenge" {
  for_each = {
    for c in yandex_cm_certificate.main.challenges : c.dns_name => c
  }

  zone_id = yandex_dns_zone.main.id
  name    = each.value.dns_name
  type    = each.value.dns_type
  data    = [each.value.dns_value]
  ttl     = 600
}

# wait_validation blocks apply until the cert is ISSUED. Downstream (CDN, API
# Gateway) reference this data source id so they never attach an unvalidated cert.
data "yandex_cm_certificate" "main" {
  certificate_id  = yandex_cm_certificate.main.id
  wait_validation = true

  depends_on = [yandex_dns_recordset.cert_challenge]
}

# RES-2: apex cannot be a CNAME -> YC ANAME alias pointing at the CDN edge cname.
resource "yandex_dns_recordset" "apex" {
  zone_id = yandex_dns_zone.main.id
  name    = "${var.domain}."
  type    = "ANAME"
  data    = [yandex_cdn_resource.frontend.provider_cname]
  ttl     = 600
}

resource "yandex_dns_recordset" "www" {
  zone_id = yandex_dns_zone.main.id
  name    = "www.${var.domain}."
  type    = "CNAME"
  data    = [yandex_cdn_resource.frontend.provider_cname]
  ttl     = 600
}

resource "yandex_dns_recordset" "api" {
  zone_id = yandex_dns_zone.main.id
  name    = "${var.api_domain}."
  type    = "CNAME"
  data    = ["${yandex_api_gateway.backend.domain}."]
  ttl     = 600
}
