# Database schema

`schema.prisma` defines the PostgreSQL database structure for the Game Rate API.

1. Copy `.env.example` to `.env` and set a strong `POSTGRES_PASSWORD` (and the same password in `DATABASE_URL`).
2. Start PostgreSQL with `docker compose up -d db`.
3. Install Prisma in the NestJS project.
4. Run `npm run prisma:migrate` to apply tracked migrations, including the primary-genre index and integer review rating constraint.
The `20261025120000_user_roles_token_version` migration adds `users.role` and `users.token_version`, lowercases stored emails (it fails if two accounts differ only by case) and drops the unused `auths` table.

The legacy `prisma/sql/post_migration_constraints.sql` helper is no longer required; all constraints are installed by tracked migrations.

Review ratings are integers from 1 to 10. The conversion migration aborts if existing rows contain fractional ratings or values outside that range. Resolve those rows deliberately before retrying. It preserves valid whole-number ratings and supports databases with the earlier manually installed range check.

Run `npm run test:reviews:db` to validate the review migration and database constraints using `DATABASE_URL`. It creates an isolated schema inside a transaction and rolls back all changes.

The `20261130120000_listing_stats_and_votes` migration:

- adds `games.review_count`, `games.rating_sum` and `games.average_rating` (0 while unrated), backfills them, and installs the `reviews_game_stats` trigger that keeps them in sync on every review insert, rating change and delete (cascades included);
- recomputes `reviews.vote_score` from `user_review_points` and installs the `user_review_points_vote_score` trigger (`LIKE` = +1, `DISLIKE` = -1);
- enables the `pg_trgm` extension (needs a role allowed to create extensions, e.g. the default `postgres` superuser) and adds indexes for title search and for rating, review-count and vote-score sorting.

The `20261201120000_covers_and_name_search` migration adds `games.cover_url` and trigram indexes on developer and publisher names.

Never write these counter columns from application code; the triggers own them. Prisma does not track triggers, so they live only in the migration SQL.
