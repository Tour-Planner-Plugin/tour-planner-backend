# PickMe Tour Planner: backend

A NestJS API that turns a multi-day trip into a chain of scheduled rides. Travellers start from a ready-made plan or build their own, adjust it day by day, see the price in LKR, and hand the whole trip over as scheduled rides.

This is a university proof of concept, not an official PickMe product. The PickMe handoff is a mock endpoint inside this API.

The frontend lives in [tour-planner-frontend](https://github.com/Tour-Planner-Plugin/tour-planner-frontend).

## Architecture

```mermaid
flowchart LR
    User[Traveller] -->|HTTPS| FE[Frontend<br/>AWS Amplify]
    FE -->|HTTPS| GW[API Gateway<br/>HTTP API]
    subgraph VPC[VPC, two availability zones]
        ALB[Application<br/>Load Balancer] --> ECS[NestJS container<br/>ECS on EC2]
    end
    GW -->|HTTP| ALB
    SSM[SSM Parameter Store] -.->|secrets at start| ECS
    ECS -.->|logs| CW[CloudWatch Logs]
    ECS --> DB[(Supabase<br/>PostgreSQL)]
    ECS --> Geo[Nominatim and OSRM<br/>places and routes]
```

Everything on AWS except the Amplify app is defined in [`infra/terraform`](infra/terraform), with state stored encrypted in S3 and locked during changes.

| Decision | Why |
|---|---|
| API Gateway in front of the load balancer | The frontend is served over HTTPS, so browsers block calls to a plain HTTP load balancer. API Gateway provides an HTTPS address without a custom domain or certificate. |
| ECS on EC2 with a capacity provider | The Auto Scaling group runs one `t3.small` and can grow to two. Tasks use dynamic host ports, so a new version can start next to the old one on the same host. |
| Public subnets, no NAT gateway | Keeps the cost of a proof of concept low. Hosts accept inbound traffic only from the load balancer, and shell access goes through Session Manager instead of SSH. |
| Secrets in SSM Parameter Store | ECS injects them when a task starts, so they are not baked into the image or stored in GitHub. |

## Release pipeline

```mermaid
flowchart LR
    Start[Run the<br/>Deploy backend workflow] --> OIDC[Sign in to AWS<br/>with OIDC]
    OIDC --> Build[Build image and<br/>push to ECR]
    Build --> Migrate[Run Prisma<br/>migrations]
    Migrate --> Task[Register new<br/>task definition]
    Task --> Roll[Update ECS and<br/>wait until stable]
```

- **Started by hand.** [`deploy-backend.yml`](.github/workflows/deploy-backend.yml) runs from the Actions tab, so merging to `main` doesn't deploy by itself.
- **No stored AWS keys.** GitHub Actions exchanges a short-lived OIDC token for temporary credentials from an IAM role.
- **Traceable images.** Each image is tagged with its commit SHA, so an earlier version can be redeployed by pointing the service at its previous task definition.

[`ci.yml`](.github/workflows/ci.yml) lints, builds and runs unit tests on every pull request and push to `main`.

First-time AWS setup, rollback and teardown are covered in [docs/deployment.md](docs/deployment.md).

## What the API does

A plan is a tree: **Plan → Cluster** (a stay in one place) **→ Day → Scheduled ride**. Separate transfer rides cover the airport and the moves between stays.

| Area | Endpoints |
|---|---|
| Ready-made plans | Browse `/predefined-plans` and `/destinations`, then copy a plan with `POST /predefined-plans/:id/import` |
| Trip editing | Create, edit and delete plans, clusters, days and rides |
| Pricing | Recalculated after each change: a base fare plus a rate per km, adjusted by vehicle type, with 5% off a stay with three or more rides |
| Maps | `/maps/geocode`, `/maps/autocomplete`, `/maps/distance`, `/maps/route` |
| Handoff | `POST /plans/:id/dispatch` sends each ride to the configured endpoint |
| Health | `GET /health` reports the API and database status |

The full, interactive list is in Swagger at `/docs/api` when the API is running.

## Run it locally

You need Node.js 20 or later and a PostgreSQL database (a free Supabase project works).

```bash
git clone https://github.com/Tour-Planner-Plugin/tour-planner-backend.git
cd tour-planner-backend
npm install
cp .env.example .env        # then set DATABASE_URL and DIRECT_URL
npx prisma migrate dev      # create the tables
npx prisma db seed          # test user, 20 destinations, 5 ready-made plans
npm run start:dev
```

Open <http://localhost:3000/docs/api> for Swagger, or check the API with `curl http://localhost:3000/health`.

| Variable | Needed | Purpose |
|---|---|---|
| `DATABASE_URL` | Yes | Connection used by the API. With Supabase, use the session pooler URL |
| `DIRECT_URL` | Yes | Direct connection used for migrations |
| `PICKME_RIDES_HANDOFF_URL` | Yes | Where rides are sent. The example value points to the local mock |
| `NOMINATIM_URL`, `OSRM_URL` | No | Map services. Defaults to the public, rate-limited servers |
| `PORT` | No | Defaults to `3000` |

## Project layout

```
src/
  catalog/      destinations and ready-made plans
  plans/        plans, clusters and days
  scheduling/   rides, pricing and the PickMe handoff
  maps/         geocoding and routing
  users/        the single test user
  health/       health check
prisma/         schema, migrations and seed data
infra/terraform/    AWS infrastructure
.github/workflows/  CI and deployment
docs/           design notes, API contract and deployment guide
```

## Current limits

- There is no sign-in. Every request acts as one seeded test user.
- Changing one ride doesn't yet shift the pickup times of later rides, and rides can't be reordered within a day.
- Automated testing is a single end-to-end health check so far.
- Traffic between API Gateway and the load balancer is plain HTTP. A custom domain and certificate would close that gap.

## Team

Built by a student team. See the [contributors](https://github.com/Tour-Planner-Plugin/tour-planner-backend/graphs/contributors).

- **AWS infrastructure and release pipeline:** [Theekshana Wijerathne](https://github.com/TheekshanaWijerathne)

## License

[Apache License 2.0](LICENSE)
