-- Apply after Prisma creates the initial tables with:
--   npx prisma migrate dev --name initial_schema

-- Review rating constraints are now installed by tracked migrations.

-- A game can have at most one genre marked as primary.
CREATE UNIQUE INDEX IF NOT EXISTS "game_genres_one_primary_genre_per_game"
  ON "game_genres" ("game_id")
  WHERE "is_primary" = true;
