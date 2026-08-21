# Database schema

`schema.prisma` defines the PostgreSQL database structure for the Game Rate API.

1. Copy `.env.example` to `.env` and set a strong `POSTGRES_PASSWORD` (and the same password in `DATABASE_URL`).
2. Start PostgreSQL with `docker compose -f docker.compose.yml up -d db`.
3. Install Prisma in the NestJS project.
4. Run `npx prisma migrate dev --name initial_schema`.
5. Run `prisma/sql/post_migration_constraints.sql` against the same database. It adds PostgreSQL constraints Prisma cannot express directly.

`Review.voteScore` is a cached net score (`LIKE` = +1 and `DISLIKE` = -1). Update it in the same transaction that creates, changes, or removes a `UserReviewPoint`.
