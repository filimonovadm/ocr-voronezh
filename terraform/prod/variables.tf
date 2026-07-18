variable "folder_id" {
  description = "Yandex Cloud folder ID in the eminov (prod) cloud"
  type        = string
}

variable "sa_key_file" {
  description = "Path to the eminov service account key JSON file"
  type        = string
  sensitive   = true
}

variable "domain" {
  description = "Apex domain served in prod"
  type        = string
  default     = "ocr-voronezh.ru"
}

variable "api_domain" {
  description = "Backend API domain (API Gateway custom domain)"
  type        = string
  default     = "api.ocr-voronezh.ru"
}

variable "jwt_secret" {
  description = "JWT signing secret for backend"
  type        = string
  sensitive   = true
}

variable "ingest_secret" {
  description = "Shared secret validated by /api/news/sync/internal; sent as the timer trigger payload"
  type        = string
  sensitive   = true
}

variable "sa_key_b64" {
  description = "Base64-encoded SA key JSON passed to the backend container for YDB access"
  type        = string
  sensitive   = true
}

variable "google_client_id" {
  description = "Google OAuth client ID"
  type        = string
  default     = ""
}

variable "google_client_secret" {
  description = "Google OAuth client secret"
  type        = string
  sensitive   = true
  default     = ""
}

variable "yandex_client_id" {
  description = "Yandex OAuth client ID"
  type        = string
  default     = ""
}

variable "yandex_client_secret" {
  description = "Yandex OAuth client secret"
  type        = string
  sensitive   = true
  default     = ""
}

variable "backend_image" {
  description = "Full backend image reference to deploy on first apply (registry is created by this module; use a placeholder until the first image is pushed)"
  type        = string
  default     = "cr.yandex/placeholder/heroleague-backend:latest"
}
