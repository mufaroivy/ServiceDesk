# Service Desk | IT Service Management Platform

A full-stack IT service management application that centralizes incident reporting, ticket assignment, resolution, departmental oversight and accountability.

**[Live demonstration](https://servicedesk-frontend-8t62-six.vercel.app/login)** · [Repository](https://github.com/mufaroivy/ServiceDesk)

## Features

- Account registration with email-format validation and confirmation, authentication, profile management and email-based password recovery.
- Ticket creation, unique references, classification, prioritization, assignment, escalation, cancellation, resolution and feedback.
- Role-aware dashboards, departmental reporting, user management and CSV exports.
- Public conversations and internal notes, with scoped attachment access.
- Help Centre and optional AI-assisted support and ticket recommendations.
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

```text
GitHub (version control)
       |                 |
       v                 v
Vercel frontend <--> Render API <--> Neon PostgreSQL
                          |
                          v
                     Resend email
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

Local setup requires an initialized development database and private application configuration. Run `npm run dev` separately in the backend and frontend, then visit http://localhost:3000/login.

## Project layout

```text
backend/   Express API, controllers, routes, services and authorization
frontend/  Next.js application, screens and API integration
database/  Database SQL and migrations
tests/     Regression and password recovery tests
```

## Testing

```bash
node --test tests/password-recovery.test.cjs tests/final-polish.test.cjs
cd frontend
npm run build
```

Run manual acceptance checks for authentication, role scope, ticket lifecycle, attachment permissions, reporting and password recovery before declaring a release complete.

## Demo limitations and security

This is a portfolio demonstration, not a production-certified service. Use fictional ticket data. Registration checks email syntax and matching confirmation, but does not verify mailbox ownership. Password recovery uses an approved demonstration inbox; general recovery email delivery requires a verified sender domain and review of public endpoint abuse controls. AI assistance and ticket notification delivery are separate optional integrations and should not be considered working unless independently enabled and tested. Free hosting may introduce cold-start delays.

Before wider rollout, strengthen the legacy password policy, review rate limits and per-client abuse controls, verify email deliverability and perform independent security testing. Keep private configuration and backup files outside the repository.

## Author

Developed by **Mufaro Muzunze**.
