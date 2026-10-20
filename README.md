# Game Rate Service

NestJS REST backend for the Game Rate application. It uses the repository-level Prisma schema at `prisma/schema.prisma` and accepts requests only from the gateway via the `x-secret-gr8` header.

## Run locally

1. Set `POSTGRES_PASSWORD`, `DATABASE_URL`, and `INTERNAL_API_SECRET` in the repository-level `.env`.
2. Start PostgreSQL: `docker compose -f docker.compose.yml up -d db`.
3. Install packages: `npm install`.
4. Generate the Prisma client: `npm run prisma:generate`.
5. Run migrations: `npm run prisma:migrate`.
6. Start the service: `npm run start:dev`.

The service listens on `http://localhost:3000/api/v1`.

`GET /health` is public for container probes. Other routes require `x-secret-gr8: <INTERNAL_API_SECRET>`.

## REST endpoints

All resources expose `GET`, `GET /:id`, `POST`, `POST /:id`, and `DELETE /:id` under `/api/v1/games`, `/users`, `/developers`, `/publishers`, `/genres`, and `/platforms`. `POST /:id` updates an existing resource. Collection endpoints accept `page` (default `1`) and `limit` (default `20`); their offset is calculated internally by `PaginationQueryDto.getOffset()`.

User create/update requests accept a plaintext `password` over the internal TLS connection. The service hashes it with scrypt and saves only the hash in the `users.password_hash` column; this value is never returned by user endpoints.

`POST /api/v1/auth/login` accepts an `identifier` (username or email) and `password`. On success it returns the public user details and a newly issued opaque `authKey`. The server stores only a SHA-256 hash of that key in `auths`; the raw key is returned once.

## Publishers and game relations

Publisher create/update bodies accept `name` (required on create, maximum 255 characters),
`founded_year` (1800 through the current year), and `bio` (maximum 500 characters).
Updates may set `founded_year` and `bio` to `null` to clear them. Duplicate publisher
names return `409`; missing publishers return `404`.

`GET /api/v1/publishers/:id/games?page=1&limit=20` returns a paginated collection
of games belonging to that publisher, including publisher and developer summaries.
A missing publisher returns `404`; an existing publisher with no games returns an
empty page.

Game create/update bodies accept a positive integer `publisher_id` to assign a
publisher. A nonexistent publisher returns `404`. Updating a game with
`{"publisher_id": null}` removes the assignment; omitting the field preserves it.
Deleting a publisher preserves its games and clears their `publisher_id` through
the existing database relation (`ON DELETE SET NULL`). No schema migration is needed.

Run `npm test -- --runInBand` for the HTTP integration tests, which mock database
access, and `npm run build` to check compilation.

## Genres, platforms, and assignments

Genres and platforms support the same CRUD routes and pagination as publishers.
`GET /api/v1/genres/:id/games` and `GET /api/v1/platforms/:id/games` return
paginated games filtered by that category, or `404` if the category does not exist.

Genre bodies accept `name` (required on create, nonblank, maximum 100 characters)
and optional `description`. Platform bodies accept `name` with the same rules,
optional `manufacturer` (100 characters), `release_year` (integer, 1800–9999),
and `platform_type` (50 characters, free text). Updates can clear nullable fields
with `null`; omitted fields are preserved. Names use the database's existing
case-sensitive uniqueness rule. Duplicate names return `409`.

Game create/update bodies accept assignments:

```json
{
  "genres": [{ "genre_id": 1, "is_primary": true }],
  "platforms": [{ "platform_id": 2, "release_date": "2026-10-01" }]
}
```

On update, an omitted array preserves its assignments; `[]` clears them;
a supplied array replaces them. Arrays cannot be `null`. Replacement is atomic,
including other game fields in the request. Duplicate category IDs, invalid dates,
and multiple primary genres return `400`; missing references return `404`.
`is_primary` defaults to `false`; a platform assignment's release date is optional.
Game lists and details include genre and platform summaries.

Deleting a genre or platform removes its join records through database cascades
and preserves the games. Apply the tracked migrations with `npm run prisma:migrate`
in development, or `npx prisma migrate deploy` during deployment. The new migration
installs the unique partial index enforcing at most one primary genre per game;
it also supports databases where that index was installed manually.

## Reviews

Ratings are integer numbers from **1 to 10**, inclusive. Review text is optional,
nullable, and limited to 10,000 characters. Each user can review a game once.
Apply the tracked integer-rating migration before using these endpoints; it stops
if existing ratings are fractional or outside 1–10 rather than rounding them.

- `POST /api/v1/reviews` accepts `{ "game_id": 1, "rating": 10, "content": "Great" }`.
- `GET /api/v1/reviews/:id` returns a review and public author details.
- `GET /api/v1/games/:id/reviews?page=1&limit=20` lists a game's reviews.
- `GET /api/v1/users/:id/reviews?page=1&limit=20` lists a user's reviews.
- `POST /api/v1/reviews/:id` updates `rating` and/or `content`.
- `DELETE /api/v1/reviews/:id` removes a review and cascades its votes.

Review writes require the gateway-authenticated `user-id` header in addition to
`x-secret-gr8`. The author comes from that header; bodies cannot set `user_id`,
and updates cannot change the game. Only the author may update/delete, including
when the requester has an admin role. Missing identity returns `401`, another
author returns `403`, duplicates return `409`, and missing references return `404`.

Omitted update fields are preserved; `content: null` clears text. `rating: null`,
fractions, numeric strings, and ratings outside 1–10 return `400`. Lists use newest
creation time first with ID as a tie-breaker. Missing games/users return `404`;
existing resources with no reviews return an empty page.

Game reads and create/update responses include `review_count` and `average_rating`.
Averages can be fractional and are `null` when there are no reviews. Collection
summaries use one aggregate query for the returned games. Review authors expose
only `id`, `username`, and `avatar_url`; email and credentials are excluded.

Run `npm test -- --runInBand` and `npm run build` for application verification.
`npm run test:reviews:db` additionally verifies the migration and database
constraints against local `DATABASE_URL`, rolling back its isolated test schema.
Voting mutations are deferred to the next phase.
