#!/usr/bin/env bash
set -euo pipefail

# Terraform import commands for existing Yandex Cloud resources
# Run from the terraform/ directory: cd terraform && bash import.sh

SA_ID="aje82kgj15pf53knvr7m"
FOLDER_ID="b1g7scs6lgrf9ijk4dff"
YDB_ID="etnoea69uj9t96r28gsg"
REGISTRY_ID="crpdhn2sdv42n950jo8l"
CONTAINER_ID="bbaoa8u0si8nb2b4ii0i"

terraform import yandex_iam_service_account.heroleague_sa "$SA_ID"

terraform import yandex_resourcemanager_folder_iam_member.sa_ydb_admin \
  "${FOLDER_ID}/ydb.admin/serviceAccount:${SA_ID}"

terraform import yandex_resourcemanager_folder_iam_member.sa_storage_admin \
  "${FOLDER_ID}/storage.admin/serviceAccount:${SA_ID}"

terraform import yandex_resourcemanager_folder_iam_member.sa_container_invoker \
  "${FOLDER_ID}/serverless.containers.invoker/serviceAccount:${SA_ID}"

terraform import yandex_resourcemanager_folder_iam_member.sa_registry_puller \
  "${FOLDER_ID}/container-registry.images.puller/serviceAccount:${SA_ID}"

terraform import yandex_storage_bucket.frontend "heroleaguetraining"

terraform import yandex_ydb_database_serverless.heroleague_db "$YDB_ID"

terraform import yandex_container_registry.heroleague "$REGISTRY_ID"

terraform import yandex_serverless_container.backend "$CONTAINER_ID"

echo "All resources imported successfully"
