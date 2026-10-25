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

`Review.voteScore` is a cached net score (`LIKE` = +1 and `DISLIKE` = -1). Update it in the same transaction that creates, changes, or removes a `UserReviewPoint`.
