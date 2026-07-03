terraform {
  required_providers {
    yandex = {
      source  = "yandex-cloud/yandex"
      version = "~> 0.120"
    }
  }
  required_version = ">= 1.4"
}

# PROD provider — YC cloud "eminov".
# Uses a separate SA key + folder from the personal/test cloud.
provider "yandex" {
  service_account_key_file = var.sa_key_file
  folder_id                = var.folder_id
  zone                     = "ru-central1-a"
}
