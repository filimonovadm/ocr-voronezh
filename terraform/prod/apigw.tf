resource "yandex_api_gateway" "backend" {
  name      = "heroleague-backend-gw"
  folder_id = var.folder_id

  custom_domains {
    fqdn           = var.api_domain
    certificate_id = data.yandex_cm_certificate.main.id
  }

  spec = <<-EOT
    openapi: 3.0.0
    info:
      title: heroleague-backend
      version: 1.0.0
    paths:
      /{proxy+}:
        x-yc-apigateway-any-method:
          parameters:
            - name: proxy
              in: path
              required: false
              schema:
                type: string
          x-yc-apigateway-integration:
            type: serverless_containers
            container_id: ${yandex_serverless_container.backend.id}
            service_account_id: ${yandex_iam_service_account.gateway_sa.id}
  EOT
}
