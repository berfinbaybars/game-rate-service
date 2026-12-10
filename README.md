# Game Rate Service

NestJS REST backend for the Game Rate application. It uses the repository-level Prisma schema at `prisma/schema.prisma` and accepts requests only from the gateway via the `x-secret-gr8` header.

## Run locally

1. Set `POSTGRES_PASSWORD`, `DATABASE_URL`, and `INTERNAL_API_SECRET` in the repository-level `.env`. Optionally set `REDIS_URL` (see Caching).
2. Start PostgreSQL and Redis: `docker compose up -d db redis` (uses `compose.yaml`; data lives in the `pgdata` volume).
3. Install packages: `npm install`.
4. Generate the Prisma client: `npm run prisma:generate`.
5. Run migrations: `npm run prisma:migrate`.
   Then promote your first admin: `UPDATE users SET role = 'ADMIN' WHERE email = 'you@example.com';`
6. Start the service: `npm run start:dev`.

The service listens on `http://localhost:3000/api/v1`. It refuses to start when `DATABASE_URL` or `INTERNAL_API_SECRET` is missing.

To run the whole stack (database, migrations, service, gateway) in Docker, use `compose.yaml` in the parent `Game Rate` folder.

`GET /health` is public for container probes. Other routes require `x-secret-gr8: <INTERNAL_API_SECRET>`.

## REST endpoints

All resources expose `GET`, `GET /:id`, `POST`, `POST /:id`, and `DELETE /:id` under `/api/v1/games`, `/users`, `/developers`, `/publishers`, `/genres`, and `/platforms`. `POST /:id` updates an existing resource. Collection endpoints accept `page` (default `1`) and `limit` (default `20`); their offset is calculated internally by `PaginationQueryDto.getOffset()`.

User create/update requests accept a plaintext `password` over the internal TLS connection. The service hashes it with scrypt and saves only the hash in the `users.password_hash` column; this value is never returned by user endpoints.

`POST /api/v1/auth/verify` accepts `email` and `password` and returns `{ user }` (public fields plus `role` and `token_version`) or `401`. It creates no session: the gateway issues and owns JWTs. Emails are trimmed and lowercased on registration and lookup.

## Roles and identity

The gateway forwards `user-id` and `role` (`USER` or `ADMIN`) headers, which are trusted only after the `x-secret-gr8` check passes.

- Catalog writes (`POST`/`DELETE` on games, developers, publishers, genres, platforms) require `ADMIN`: `401` without an identity, `403` for other roles.
- `GET /users` is admin-only. `GET /users/:id` stays open to the gateway, which hides email from other users.
- `POST /users/:id` and `DELETE /users/:id` require the user themselves or an admin. `POST /users/:id/password` is self-only, requires `currentPassword`, and increments `token_version`, which revokes every gateway token issued before.
- `POST /users` is registration (used by gateway signup). Taken emails or usernames return `409`. Profile bodies use snake_case `avatar_url` (must be an http(s) URL).
- Review writes and votes require `user-id`; only the author may change a review.
- Usernames are 3–50 letters, digits or underscores.

## Publishers and game relations

Publisher create/update bodies accept `name` (required on create, maximum 255 characters),
`founded_year` (1800 through the current year), and `bio` (maximum 500 characters).
Updates may set `founded_year` and `bio` to `null` to clear them. Duplicate publisher
names return `409`; missing publishers return `404`.

`GET /api/v1/publishers/:id/games?page=1&limit=20` returns a paginated collection
of games belonging to that publisher, including publisher and developer summaries.
A missing publisher returns `404`; an existing publisher with no games returns an
empty page.

Game create/update bodies accept positive integer `publisher_id` and `developer_id`
values. A nonexistent publisher or developer returns `404`. Updating a game with
`null` for `publisher_id`, `developer_id`, `release_date` or `description` clears
that field; omitting a field preserves it.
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
Averages can be fractional and are `null` when there are no reviews. Both are stored
on the `games` row and kept in sync by the `reviews_game_stats` database trigger, so
they are correct for every write path (including cascades when a user or game is
deleted) and can be sorted and indexed. Review authors expose only `id`, `username`,
and `avatar_url`; email and credentials are excluded. Every review also includes
`game: { id, title }`.

Run `npm test -- --runInBand` and `npm run build` for application verification.
`npm run test:reviews:db` additionally verifies the migration and database
constraints against local `DATABASE_URL`, rolling back its isolated test schema.
### Review votes and viewer data

- `POST /api/v1/reviews/:id/vote` with `{ "vote_type": "LIKE" | "DISLIKE" }` sets or
  changes the viewer's vote. Authors cannot vote on their own reviews (`403`).
- `DELETE /api/v1/reviews/:id/vote` removes the viewer's vote (succeeds when there is none).

Both require `user-id` and return the refreshed review. `vote_score` (LIKE = +1,
DISLIKE = -1) is maintained by the `user_review_points_vote_score` trigger.

Review reads are public. When the gateway forwards `user-id`, each review also carries
`viewer_vote` (`LIKE`, `DISLIKE` or `null`); anonymous reads always get `null`.

## Listing, sorting and search

`GET /api/v1/games` and the per-category lists (`/genres/:id/games`,
`/platforms/:id/games`, `/developers/:id/games`, `/publishers/:id/games`) accept:

| Parameter | Meaning |
|---|---|
| `page`, `limit` | Pagination (limit 1–100) |
| `q` | Case-insensitive title substring (max 100 chars, trigram-indexed) |
| `genre_id`, `platform_id`, `developer_id`, `publisher_id` | Filters (the path id wins on category lists) |
| `released_from`, `released_to` | Inclusive `YYYY-MM-DD` bounds on `release_date` |
| `min_reviews` | Minimum `review_count` (useful for "top rated") |
| `sort` | `release_date` (default), `title`, `average_rating`, `review_count`, `created_at` |
| `order` | `asc` or `desc`; defaults to `asc` for `title`, `desc` otherwise |

Undated games sort last; unrated games sort last when sorting by rating descending.

`GET /api/v1/games/:id/rating-distribution` returns ten `{ rating, count }` buckets.

`GET /api/v1/games/:id/related?limit=6` (max 20) returns games sharing the game's primary
genre (any of its genres when none is primary), best rated first; empty without genres.

`GET /api/v1/search?q=zel&limit=5` (max 20 per group) is the header quick-search:
`{ query, games: { total, data }, developers: { total, data }, publishers: { total, data } }`.
Games match on title (most reviewed first); developers and publishers on name (alphabetical).
All three use trigram indexes.

Stats endpoints:

- `GET /api/v1/{genres|platforms|developers|publishers}/:id/stats` returns
  `{ game_count, review_count, average_rating }`. The average is review-weighted (each
  review counts once) and `null` without reviews.
- `GET /api/v1/users/:id/stats` returns `{ review_count, average_rating, vote_score }`:
  reviews written, the average rating given, and net votes received.

Games accept an optional `cover_url` (absolute http(s) URL, max 500 characters) on
create/update; `null` clears it. Review `game` refs include `cover_url`.

Review lists (`/games/:id/reviews`, `/users/:id/reviews`, and the `GET /api/v1/reviews`
feed) accept `sort` = `created_at` (default), `vote_score` or `rating`, and `order`
(default `desc`). The feed also accepts `game_id` and `user_id` filters; the gateway
uses `game_id` + `user_id` to find the viewer's own review of a game.

Filtering and sorting live in `GamesRepository.search`, the single place to swap for
OpenSearch later.

## Caching

Set `REDIS_URL` (e.g. `redis://localhost:6379`) to enable a read-through cache for game
lists, game details, rating distributions, related games, search results, catalog stats,
and genre/platform/developer/publisher lists and details. User stats are not cached
because votes change them. Entries live for `CACHE_TTL_SECONDS` (default 60). Writes invalidate whole
namespaces by bumping a version key (`gr:ns:games`, `gr:ns:catalog`): review writes and
user deletions bump `games`; catalog writes bump both. Review lists are not cached because
they carry viewer-specific fields.

Redis is optional. Without `REDIS_URL`, or while Redis is unreachable, requests go straight
to PostgreSQL (a warning is logged at most every 30 seconds). If an invalidation is lost
during an outage, stale entries expire after the TTL.
