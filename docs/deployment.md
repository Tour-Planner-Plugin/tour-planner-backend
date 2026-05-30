# Deployment

CI/CD with GitHub Actions → AWS. The backend runs on **ECS (EC2 launch type)** behind an
Application Load Balancer; the database stays on **Supabase**. Infrastructure is **Terraform**
in [`infra/terraform/`](../infra/terraform/). GitHub authenticates to AWS via **OIDC** (no static keys).

```
GitHub Actions ──OIDC──▶ IAM role
   build ▼                      update service / run migrations
        ECR  ◀── push                 │
                       ALB :80 ──▶ ECS service (EC2, bridge net, dynamic port)
                                    └─ container :3000  ← secrets from SSM Parameter Store
                                    └─ EC2 host (ASG + ECS-optimized AMI)
                                 migrations ──▶ Supabase (DIRECT_URL), run from the CI runner
```

## What's in the repo

| Path | Purpose |
|------|---------|
| [`Dockerfile`](../Dockerfile) | Multi-stage build → `node dist/main` on `node:20-slim` |
| [`.github/workflows/ci.yml`](../.github/workflows/ci.yml) | Lint + build + unit tests on PRs and pushes |
| [`.github/workflows/deploy-backend.yml`](../.github/workflows/deploy-backend.yml) | Build/push image, run migrations, roll ECS service |
| [`infra/terraform/`](../infra/terraform/) | VPC, ECR, ALB, ECS+EC2, IAM, SSM, GitHub OIDC |

## One-time bootstrap

### 0. Prerequisites
- AWS CLI configured with admin-ish creds for the first apply
- Terraform ≥ 1.5, Docker (for local image testing)

### 1. Rotate + scrub the leaked DB credential
`.env.example` previously contained a real Supabase password. Rotate it in
Supabase → Settings → Database → **Reset database password**, then make sure
[`.env.example`](../.env.example) only holds placeholders. The real value lives in SSM (step 3).

### 2. Apply the infrastructure
```bash
cd infra/terraform
cp terraform.tfvars.example terraform.tfvars   # set github_repo = "owner/name"
terraform init
terraform apply
```
This creates the VPC, ECR repo, ALB, ECS cluster + EC2 capacity, IAM roles, the GitHub OIDC
role, and the four SSM secret parameters **as placeholders**.

> First apply note: the ECS service references `:latest`, which doesn't exist until the first
> image is pushed. The service becomes healthy after the first successful deploy (step 5).

### 3. Set the real secret values (kept out of Terraform state)
```bash
P=/tour-planner/prod
aws ssm put-parameter --overwrite --type SecureString --name $P/DATABASE_URL             --value 'postgresql://...pooler...:5432/postgres'
aws ssm put-parameter --overwrite --type SecureString --name $P/DIRECT_URL               --value 'postgresql://...:5432/postgres'
aws ssm put-parameter --overwrite --type SecureString --name $P/GOOGLE_MAPS_API_KEY      --value 'AIza...'
aws ssm put-parameter --overwrite --type SecureString --name $P/PICKME_RIDES_HANDOFF_URL --value 'https://...'
```

### 4. Configure GitHub repo Variables + Secrets
Read the values from `terraform output`, then in **Settings → Secrets and variables → Actions**:

**Variables**
| Name | From output |
|------|-------------|
| `AWS_REGION` | `aws_region` |
| `AWS_ROLE_ARN` | `github_actions_role_arn` |
| `ECR_REPOSITORY` | `ecr_repository_name` |
| `ECS_CLUSTER` | `ecs_cluster_name` |
| `ECS_SERVICE` | `ecs_service_name` |
| `ECS_TASK_FAMILY` | `task_family` |
| `CONTAINER_NAME` | `container_name` |

**Secrets** (used only for `prisma migrate deploy` from the runner)
| Name | Value |
|------|-------|
| `DATABASE_URL` | Supabase pooler URL |
| `DIRECT_URL` | Supabase direct URL |

### 5. Deploy
Push to `main` (or run the **Deploy backend** workflow manually). It builds the image, pushes to
ECR, runs migrations against Supabase, registers a new task-def revision, and waits for the
service to stabilize.

### 6. Verify
```bash
curl http://$(cd infra/terraform && terraform output -raw alb_dns_name)/health
# {"status":"ok","db":"ok"}
```
Also check: ECS console shows 1 running task, and the CloudWatch group `/ecs/tour-planner-backend`
shows the app's boot logs.

## Local container test
```bash
docker build -t tour-planner-backend .
docker run --rm -p 3000:3000 --env-file .env tour-planner-backend
curl http://localhost:3000/health
```

## Common operations
- **Logs:** CloudWatch → `/ecs/tour-planner-backend`, or `aws logs tail /ecs/tour-planner-backend --follow`
- **Shell into a host:** Session Manager (the instance role includes `AmazonSSMManagedInstanceCore`)
- **Rollback:** re-run the deploy workflow on an older commit, or point the service at a previous
  task-def revision in the ECS console
- **Rotate a secret:** `aws ssm put-parameter --overwrite ...` then force a new deployment
  (`aws ecs update-service --cluster <c> --service <s> --force-new-deployment`)

## Teardown
```bash
cd infra/terraform && terraform destroy
```
ECR has `force_delete = true` so it removes images too. SSM parameters are deleted with the stack.

## Cost notes (PoC)
The EC2 launch type keeps **one `t3.small` running 24/7** (plus the ALB). Stop costs by running
`terraform destroy` when idle, or downsize `instance_type`. Switching to Fargate later would drop
the ASG/instance pieces entirely.

## Follow-ups (not built yet)
- **HTTPS:** add an ACM cert + a domain + a `:443` listener (and 443 ingress on the ALB SG).
- **Frontend (separate repo) — S3 + CloudFront:** private S3 bucket + CloudFront with Origin
  Access Control, ACM cert in **us-east-1**, optional Route 53. Its workflow mirrors this one:
  assume an OIDC role → `aws s3 sync ./dist s3://<bucket>` → `aws cloudfront create-invalidation`.
  Ask to scaffold its Terraform + workflow when that repo exists.
