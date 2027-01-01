# Service Desk | IT Service Management Platform

A full-stack IT service management application that centralizes incident reporting, ticket assignment, resolution, departmental oversight and accountability.

**[Live demonstration](https://servicedesk-frontend-8t62-six.vercel.app/login)** · [Repository](https://github.com/mufaroivy/ServiceDesk)

## Features

- Account registration, authentication, profile management and email-based password recovery.
- Ticket creation, unique references, classification, prioritization, assignment, escalation, resolution and feedback.
- Role-aware dashboards, departmental reporting, user management and CSV exports.
- Public conversations and internal notes, with scoped attachment access.
- Help Centre and optional Gemini-assisted support and ticket recommendations.
- Audit trail for significant system actions.
- Responsive Next.js interface with a separate Express REST API.

## Roles

| Role | Responsibility |
| --- | --- |
| Requester | Submit and track own support requests |
| IT Personnel | Work on assigned tickets |
| Service Administrator | Classify, assign and monitor service requests |
| IT Department Manager | Manage permitted departmental reporting |
| Head of IT | Review permitted management reporting |
| Super Administrator | Administer users and privileged roles |

## Architecture

```mermaid
flowchart LR
    U[Browser] -->|HTTPS| F[Vercel: Next.js frontend]
    F -->|Same-origin API proxy| B[Render: Express API]
    B -->|PostgreSQL TLS| D[(Neon PostgreSQL)]
    B -->|HTTPS| E[Resend password recovery]
    G[GitHub repository] -. deploy .-> F
    G -. deploy .-> B
```

The frontend forwards `/api/*` to the backend. Authentication and authorization are enforced by the API. Attachments are stored in PostgreSQL rather than in ephemeral web-server storage.

## Technology

| Layer | Technology |
| --- | --- |
| Frontend | Next.js, React, Bootstrap, Axios |
| Backend | Node.js, Express |
| Database | PostgreSQL, pg |
| Authentication | JWT, bcrypt |
| Password recovery | Resend API, expiring single-use token hashes |
| Deployment | GitHub, Vercel, Render, Neon |

## Local development

Requirements: Git, Node.js (use the version supported by the project/deployment), npm, PostgreSQL and access to the project's private database configuration and schema.

```bash
git clone https://github.com/mufaroivy/ServiceDesk.git
cd ServiceDesk
cd backend
npm ci
cd ../frontend
npm ci
```

Create a private `backend/.env` with the following configuration. Replace placeholders locally; never commit credentials. Your database must have the Service Desk schema, reference data and migrations applied, with an appropriately restricted application role.

```dotenv
NODE_ENV=development
PORT=5000
BIND_HOST=127.0.0.1
DB_HOST=127.0.0.1
DB_PORT=5432
DB_NAME=service_desk
DB_USER=service_desk_app
DB_PASSWORD=YOUR_PRIVATE_LOCAL_DATABASE_PASSWORD
DB_SSL=false
JWT_SECRET=YOUR_PRIVATE_RANDOM_SECRET_AT_LEAST_32_CHARACTERS
JWT_EXPIRES_IN=1h
AI_ENABLED=false
EMAIL_ENABLED=false
PASSWORD_RESET_EMAIL_ENABLED=false
```

In two separate terminals, run `npm run dev` in `backend` and `frontend`. Open http://localhost:3000/login. For optional password recovery configure a private Resend key, the application origin, a sender and a recipient allowlist. For hosted configuration, refer to the deployment settings below.

## Project layout

```text
backend/   Express API, controllers, routes, services and authorization
frontend/  Next.js application, screens and API integration
database/  Database SQL and migrations
tests/     Regression and password recovery tests
```

## Deployment settings

| Service | Setting |
| --- | --- |
| Vercel | Root: frontend; Next.js; npm ci; npm run build; default output |
| Vercel | BACKEND_API_URL: HTTPS backend origin, no /api path |
| Render | Root: backend; npm ci; npm start; /api/health |
| Render | NODE_ENV=production; BIND_HOST=0.0.0.0; DB_SSL=true |
| Neon | Production branch; restricted application role; TLS |
| Resend | Private sending key and sender configuration on Render |

Render uses its assigned PORT. Keep actual database credentials and JWT/Resend keys in the appropriate private environment settings.

## Testing

```bash
node --test tests/password-recovery.test.cjs
cd frontend
npm run build
```

Run manual acceptance checks for authentication, role scope, ticket lifecycle, attachment permissions, reporting and password recovery before declaring a release complete.

## Demo limitations and security

This is a portfolio demonstration, not a production-certified service. Use fictional ticket data. The password recovery demo uses an approved inbox; general email delivery requires a verified sender domain and review of public endpoint abuse controls. AI assistance and ticket notification delivery are separate optional integrations and should not be considered working unless independently enabled and tested. Free hosting may introduce cold-start delays.

Before wider rollout, strengthen the legacy password policy, review rate limits and per-client abuse controls, verify email deliverability and perform independent security testing. Keep private configuration and backup files outside the repository.

## Author

Developed by **Mufaro Muzunze**.
