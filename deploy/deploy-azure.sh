#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "${SCRIPT_DIR}/.."
if [[ -f "${SCRIPT_DIR}/.env" ]]; then
  set -a
  # shellcheck disable=SC1091
  source "${SCRIPT_DIR}/.env"
  set +a
fi

# Deploys Twiggy Genie Go backend + Remote MCP server to Azure Container Apps.
# Run from the repository root:
#   chmod +x deploy/deploy-azure.sh
#   ./deploy/deploy-azure.sh
#
# Defaults load automatically from deploy/.env (if present). Env overrides:
#   LOCATION=southeastasia
#   RG=twiggy-sea-rg
#   APP_NAME=twiggy-api
#   ENV_NAME=twiggy-env
#   ACR_NAME=twiggyacr$(random)
#   DATABASE_URL="postgres://..."   # If set (e.g. Neon/Supabase), skips provisioning Azure Postgres
#   PROVISION_POSTGRES=true         # Set false to require DATABASE_URL
#   PG_SERVER=twiggy-pg-$RANDOM
#   PG_ADMIN=twiggyadmin
#   PG_PASSWORD=...
#   JWT_SECRET=...
#   CORS_ALLOWED_ORIGINS="http://localhost:3000,https://twiggy-genie.vercel.app"
#   AUTO_MIGRATE_SEED=true
#   SIMULATOR_TICK_SEC=10

if [[ "${DATABASE_URL:-}" == "PASTE_YOUR_NEON_DIRECT_URL_HERE" ]]; then
  echo "Error: Please paste your Neon Direct URL into deploy/.env (DATABASE_URL is still the placeholder)." >&2
  exit 1
fi

LOCATION="${LOCATION:-southeastasia}"
RG="${RG:-twiggy-sea-rg}"
APP_NAME="${APP_NAME:-twiggy-api}"
ENV_NAME="${ENV_NAME:-twiggy-env}"
PROVISION_POSTGRES="${PROVISION_POSTGRES:-true}"
CORS_ALLOWED_ORIGINS="${CORS_ALLOWED_ORIGINS:-http://localhost:3000}"
AUTO_MIGRATE_SEED="${AUTO_MIGRATE_SEED:-true}"
SIMULATOR_TICK_SEC="${SIMULATOR_TICK_SEC:-10}"
JWT_SECRET="${JWT_SECRET:-$(openssl rand -hex 32)}"

if ! command -v az >/dev/null 2>&1; then
  echo "Error: Azure CLI (az) is required. Install it from https://aka.ms/installazurecli" >&2
  exit 1
fi

if ! command -v docker >/dev/null 2>&1; then
  echo "Error: Docker is required to build and push the image to ACR." >&2
  exit 1
fi

if [[ ! -f "backend/Dockerfile" ]]; then
  echo "Error: run this script from the repository root (backend/Dockerfile not found)." >&2
  exit 1
fi

echo "==> Ensuring Azure Container Apps CLI extension is installed..."
az extension add --name containerapp --upgrade --only-show-errors

echo "==> Creating resource group '$RG' in '$LOCATION'..."
az group create --name "$RG" --location "$LOCATION" --output none

# Resolve or provision PostgreSQL
if [[ -z "${DATABASE_URL:-}" ]]; then
  if [[ "$PROVISION_POSTGRES" != "true" ]]; then
    echo "Error: DATABASE_URL is not set and PROVISION_POSTGRES=$PROVISION_POSTGRES." >&2
    exit 1
  fi

  PG_SERVER="${PG_SERVER:-twiggy-pg-$(openssl rand -hex 3)}"
  PG_ADMIN="${PG_ADMIN:-twiggyadmin}"
  PG_PASSWORD="${PG_PASSWORD:-Twiggy!$(openssl rand -hex 8)}"
  PG_DB="${PG_DB:-twiggy}"

  echo "==> Provisioning Azure Database for PostgreSQL Flexible Server '$PG_SERVER' (Standard_B1ms, $LOCATION)..."
  az postgres flexible-server create \
    --resource-group "$RG" \
    --name "$PG_SERVER" \
    --location "$LOCATION" \
    --admin-user "$PG_ADMIN" \
    --admin-password "$PG_PASSWORD" \
    --sku-name Standard_B1ms \
    --tier Burstable \
    --storage-size 32 \
    --version 16 \
    --yes \
    --output none

  echo "==> Allowing Azure services firewall rule on '$PG_SERVER'..."

  az postgres flexible-server db create \
  --resource-group "$RG" \
  --server-name "$PG_SERVER" \
  --database-name "$PG_DB"

  az postgres flexible-server firewall-rule create \
    --resource-group "$RG" \
    --name "$PG_SERVER" \
    --rule-name AllowAzureServices \
    --start-ip-address 0.0.0.0 \
    --end-ip-address 0.0.0.0 \
    --output none

  DATABASE_URL="postgres://${PG_ADMIN}:${PG_PASSWORD}@${PG_SERVER}.postgres.database.azure.com:5432/${PG_DB}?sslmode=require"
else
  echo "==> Using provided DATABASE_URL (skipping Postgres provisioning)."
fi

# Create or reuse Container Apps Environment
if ! az containerapp env show --name "$ENV_NAME" --resource-group "$RG" >/dev/null 2>&1; then
  echo "==> Creating Container Apps environment '$ENV_NAME'..."
  az containerapp env create \
    --name "$ENV_NAME" \
    --resource-group "$RG" \
    --location "$LOCATION" \
    --output none
fi

# Reuse ACR_NAME from deploy/.env if set; otherwise create a new ACR in $RG
if [[ -z "${ACR_NAME:-}" ]]; then
  ACR_NAME="twiggyacr$(openssl rand -hex 3)"
  echo "==> ACR_NAME unset; creating Azure Container Registry '$ACR_NAME'..."
  az acr create \
    --resource-group "$RG" \
    --name "$ACR_NAME" \
    --sku Basic \
    --admin-enabled true \
    --location "$LOCATION" \
    --output none
elif ! az acr show --name "$ACR_NAME" --resource-group "$RG" >/dev/null 2>&1; then
  echo "==> Creating Azure Container Registry '$ACR_NAME'..."
  az acr create \
    --resource-group "$RG" \
    --name "$ACR_NAME" \
    --sku Basic \
    --admin-enabled true \
    --location "$LOCATION" \
    --output none
else
  echo "==> Reusing existing Azure Container Registry '$ACR_NAME'."
fi

IMAGE_TAG="$(date -u +%Y%m%d%H%M%S)"
IMAGE="${ACR_NAME}.azurecr.io/${APP_NAME}:${IMAGE_TAG}"

echo "==> Logging into Azure Container Registry '$ACR_NAME'..."
az acr login --name "$ACR_NAME"

echo "==> Building container image locally: $IMAGE ..."
docker build --network=host --platform linux/amd64 -f backend/Dockerfile -t "$IMAGE" .

echo "==> Pushing container image to ACR: $IMAGE ..."
docker push "$IMAGE"

ACR_USER="$(az acr credential show --name "$ACR_NAME" --query username -o tsv)"
ACR_PASS="$(az acr credential show --name "$ACR_NAME" --query 'passwords[0].value' -o tsv)"

if az containerapp show --name "$APP_NAME" --resource-group "$RG" >/dev/null 2>&1; then
  echo "==> Updating existing Container App '$APP_NAME'..."
  az containerapp secret set \
    --name "$APP_NAME" \
    --resource-group "$RG" \
    --secrets "database-url=${DATABASE_URL}" "jwt-secret=${JWT_SECRET}" \
    --output none

  az containerapp update \
    --name "$APP_NAME" \
    --resource-group "$RG" \
    --image "$IMAGE" \
    --min-replicas 1 \
    --max-replicas 2 \
    --cpu 0.5 \
    --memory 1.0Gi \
    --set-env-vars \
      "DATABASE_URL=secretref:database-url" \
      "JWT_SECRET=secretref:jwt-secret" \
      "PORT=8080" \
      "DATA_DIR=/app/data" \
      "GIN_MODE=release" \
      "AUTO_MIGRATE_SEED=${AUTO_MIGRATE_SEED}" \
      "SIMULATOR_TICK_SEC=${SIMULATOR_TICK_SEC}" \
      "CORS_ALLOWED_ORIGINS=${CORS_ALLOWED_ORIGINS}" \
    --output none
else
  echo "==> Creating Container App '$APP_NAME'..."
  az containerapp create \
    --name "$APP_NAME" \
    --resource-group "$RG" \
    --environment "$ENV_NAME" \
    --image "$IMAGE" \
    --registry-server "${ACR_NAME}.azurecr.io" \
    --registry-username "$ACR_USER" \
    --registry-password "$ACR_PASS" \
    --ingress external \
    --target-port 8080 \
    --min-replicas 1 \
    --max-replicas 2 \
    --cpu 0.5 \
    --memory 1.0Gi \
    --secrets "database-url=${DATABASE_URL}" "jwt-secret=${JWT_SECRET}" \
    --env-vars \
      "DATABASE_URL=secretref:database-url" \
      "JWT_SECRET=secretref:jwt-secret" \
      "PORT=8080" \
      "DATA_DIR=/app/data" \
      "GIN_MODE=release" \
      "AUTO_MIGRATE_SEED=${AUTO_MIGRATE_SEED}" \
      "SIMULATOR_TICK_SEC=${SIMULATOR_TICK_SEC}" \
      "CORS_ALLOWED_ORIGINS=${CORS_ALLOWED_ORIGINS}" \
    --output none
fi

FQDN="$(az containerapp show --name "$APP_NAME" --resource-group "$RG" --query properties.configuration.ingress.fqdn -o tsv)"
BASE_URL="https://${FQDN}"

echo ""
echo "==> Twiggy Genie backend deployed!"
echo "    Health:     ${BASE_URL}/health"
echo "    Eval token: ${BASE_URL}/api/eval/token"
echo "    MCP server: ${BASE_URL}/mcp"
echo ""
echo "Set these in Vercel (frontend/):"
echo "    BACKEND_URL=${BASE_URL}"
echo "    NEXT_PUBLIC_BACKEND_URL=${BASE_URL}"
