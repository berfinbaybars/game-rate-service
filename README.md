# Game Rate Service

NestJS REST backend for the Game Rate application. It uses the repository-level Prisma schema at `../prisma/schema.prisma` and accepts requests only from the gateway via the `x-secret` header.

## Run locally

1. Set `POSTGRES_PASSWORD`, `DATABASE_URL`, and `INTERNAL_API_SECRET` in the repository-level `.env`.
2. Start PostgreSQL: `docker compose -f docker.compose.yml up -d db`.
3. Install packages: `npm install`.
4. Generate the Prisma client: `npm run prisma:generate`.
5. Run migrations: `npm run prisma:migrate -- --name initial_schema`.
6. Start the service: `npm run start:dev`.

The service listens on `http://localhost:3000/api/v1`.

`GET /health` is public for container probes. Other routes require `x-secret: <INTERNAL_API_SECRET>`.

## REST endpoints

All resources expose `GET`, `GET /:id`, `POST`, `POST /:id`, and `DELETE /:id` under `/api/v1/games`, `/users`, `/developers`, and `/publishers`. `POST /:id` updates an existing resource. Collection endpoints accept `page` (default `1`) and `limit` (default `20`); their offset is calculated internally by `PaginationQueryDto.getOffset()`.

User create/update requests accept a plaintext `password` over the internal TLS connection. The service hashes it with scrypt and saves only the hash in the `users.password_hash` column; this value is never returned by user endpoints.

`POST /api/v1/auth/login` accepts an `identifier` (username or email) and `password`. On success it returns the public user details and a newly issued opaque `authKey`. The server stores only a SHA-256 hash of that key in `auths`; the raw key is returned once.
