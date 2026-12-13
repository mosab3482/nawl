<div align="center">

# ✅ Tasky API

**A secure REST API for personal task management — JWT auth, email verification, OTP password reset and session control.**

![Node.js](https://img.shields.io/badge/Node.js-339933?logo=nodedotjs&logoColor=white)
![Express](https://img.shields.io/badge/Express-000000?logo=express&logoColor=white)
![MongoDB](https://img.shields.io/badge/MongoDB-47A248?logo=mongodb&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-2496ED?logo=docker&logoColor=white)
![License](https://img.shields.io/badge/license-MIT-blue)


[![CI](https://github.com/mosab3482/tasky-api/actions/workflows/ci.yml/badge.svg?branch=master)](https://github.com/mosab3482/tasky-api/actions/workflows/ci.yml)
</div>

## Overview

Tasky is a backend service that lets users register, verify their email, and manage their own tasks. It focuses on getting the **authentication lifecycle** right: short-lived access tokens, refresh tokens, server-side sessions that can be revoked, rate limiting on sensitive routes, and a password-reset flow based on one-time codes sent by email.

## Features

- **Registration with email verification** — signed token link rendered from a Handlebars template
- **Login / logout / refresh token** — access + refresh JWTs backed by a session collection (revocable)
- **Forgot-password flow** — OTP by email → OTP verification → password change
- **Task CRUD** scoped to the authenticated user
- **Schema validation** with Zod on every user-facing payload
- **Rate limiting** — stricter limits on `register` and `login`, general limit on the API
- **Password hashing** with bcrypt, **CORS allow-list** via environment config
- **Dockerized** with Docker Compose (API + MongoDB)

## Architecture

```mermaid
flowchart LR
    C[Client] -->|HTTPS| A[Express API]
    A --> RL[Rate limiters]
    RL --> V[Zod validation]
    V --> AU[JWT auth + session check]
    AU --> CT[Controllers]
    CT --> M[(MongoDB<br/>users · tasks · sessions)]
    CT --> N[Nodemailer<br/>verification & OTP emails]
```

## Tech Stack

| Layer | Tools |
|---|---|
| Runtime / framework | Node.js, Express 4 |
| Database | MongoDB, Mongoose |
| Auth & security | JWT, bcryptjs, express-rate-limit, CORS |
| Validation | Zod |
| Email | Nodemailer, Handlebars |
| Infra | Docker, Docker Compose |

## Getting Started

### Docker (recommended)

```bash
git clone https://github.com/mosab3482/tasky-api.git
cd tasky-api
cp .env.example .env      # then fill in the secrets
docker compose -f compose.yml up --build
```

The API is served at `http://localhost:3000`.

### Without Docker

```bash
npm install
cp .env.example .env      # set MONGO_HOST=localhost
npm start
```

### Environment variables

| Variable | Description |
|---|---|
| `APP_PORT` | Port the API listens on |
| `BASE_URL` | Public base URL (used in verification links) |
| `ALLOWED_ORIGINS` | Comma-separated CORS allow-list |
| `MONGO_HOST` / `MONGO_PORT` / `MONGO_INITDB_DATABASE` | MongoDB connection |
| `ACCESS_SECRET` / `REFRESH_SECRET` | JWT signing secrets |
| `REGISTER_SECRET` / `PASSWORD_RESET_SECRET` | Secrets for verification / reset tokens |
| `MAIL_USER` / `MAIL_PASS` | SMTP credentials for outgoing email |

## API Reference

Base path: `/api/v1`

### Users

| Method | Endpoint | Description |
|---|---|---|
| POST | `/user/register` | Create an account (sends verification email) |
| POST | `/user/verify/:token` | Verify email address |
| POST | `/user/login` | Log in, receive access + refresh tokens |
| POST | `/user/logout` | Revoke the current session *(auth)* |
| POST | `/user/refresh-token` | Issue a new access token |
| POST | `/user/forgot-password` | Email a one-time code |
| POST | `/user/verify-otp/:email` | Validate the one-time code |
| POST | `/user/change-password/:email` | Set a new password after OTP |

### Tasks *(Bearer token required)*

| Method | Endpoint | Description |
|---|---|---|
| GET | `/tasks` | List my tasks |
| POST | `/tasks` | Create a task |
| GET | `/tasks/:id` | Get one task |
| PATCH | `/tasks/:id` | Update a task |
| DELETE | `/tasks/:id` | Delete a task |

## Project Structure

```
.
├── app.js                 # App bootstrap, CORS, rate limiting, routing
├── controllers/           # Users + tasks business logic
├── middleware/            # isAuthenticated, checkSession, validateResetPassword
├── models/                # User, Task, Session schemas
├── routes/                # tasks.js, userRoutes.js
├── validators/            # Zod schemas
├── emailVerify/           # Mail sending + Handlebars template
├── db/connect.js
├── Dockerfile
└── compose.yml
```

## Tests

```bash
npm install
npm test
```

Unit tests cover request validation (registration, password strength, OTP) and the validation middleware. CI runs them on Node 20 and 22.

## Roadmap

- [ ] OpenAPI / Swagger documentation
- [ ] Automated tests (Jest + Supertest) and CI
- [ ] Task filtering, pagination and due dates

## Credits

Built by [Mosab Mohammed Alawad](https://github.com/mosab3482) with contributions from [@Zaa3ter](https://github.com/Zaa3ter).

## License

[MIT](LICENSE)
