variable "folder_id" {
  description = "Yandex Cloud folder ID"
  type        = string
  default     = "b1g7scs6lgrf9ijk4dff"
}

variable "sa_key_file" {
  description = "Path to service account key JSON file"
  type        = string
  default     = "../sa-key.json"
  sensitive   = true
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
