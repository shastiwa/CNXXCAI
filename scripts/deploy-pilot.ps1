# Deploys the PILOT service to Google Cloud Run. Not tested yet (no gcloud on the build machine).
# Prerequisites (one time, see docs/OPERATIONS.md): project, Artifact Registry repo, Cloud SQL (PostgreSQL) instance and
# database, private bucket, a service account with access to all three, and these Secret Manager secrets (names only here):
#   survey-database-url, survey-session-secret, survey-helix-webhook-secret, survey-jobs-secret
# Usage: .\scripts\deploy-pilot.ps1 -Project my-project -Region europe-west2 -SqlInstance my-project:europe-west2:survey-pilot `
#          -Bucket my-survey-pilot-files -ServiceAccount survey-pilot@my-project.iam.gserviceaccount.com -BaseUrl https://<pilot-url>
param(
  [Parameter(Mandatory)] [string] $Project,
  [Parameter(Mandatory)] [string] $Region,
  [Parameter(Mandatory)] [string] $SqlInstance,
  [Parameter(Mandatory)] [string] $Bucket,
  [Parameter(Mandatory)] [string] $ServiceAccount,
  [Parameter(Mandatory)] [string] $BaseUrl,
  [string] $Service = "survey-pilot",
  [string] $Repo = "survey"
)
$ErrorActionPreference = "Stop"
$image = "$Region-docker.pkg.dev/$Project/$Repo/survey-management:$(git rev-parse --short HEAD)"

gcloud builds submit --project $Project --tag $image .
if ($LASTEXITCODE) { throw "build failed" }

$secrets = "DATABASE_URL=survey-database-url:latest,SESSION_SECRET=survey-session-secret:latest,HELIX_WEBHOOK_SECRET=survey-helix-webhook-secret:latest,JOBS_SECRET=survey-jobs-secret:latest"
$env = "HELIX_MODE=mock,BWF_MODE=mock,STORAGE_BACKEND=gcs,GCS_BUCKET=$Bucket,APP_BASE_URL=$BaseUrl"

# 1) Database tables (adds columns and tables only). Runs as a job so a failure never takes the service down.
gcloud run jobs deploy "$Service-dbpush" --project $Project --region $Region --image $image `
  --service-account $ServiceAccount --set-cloudsql-instances $SqlInstance --set-secrets "DATABASE_URL=survey-database-url:latest" `
  --command npx --args "prisma,db,push,--schema,prisma/schema.postgres.prisma" --execute-now --wait
if ($LASTEXITCODE) { throw "db push failed" }

# 2) The service.
gcloud run deploy $Service --project $Project --region $Region --image $image `
  --service-account $ServiceAccount --add-cloudsql-instances $SqlInstance `
  --set-secrets $secrets --set-env-vars $env --allow-unauthenticated --max-instances 2
if ($LASTEXITCODE) { throw "deploy failed" }
Write-Host "Deployed $image. Open the URL above and load /login and a mock survey link before trusting it."
