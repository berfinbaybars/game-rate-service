-- Apply after Prisma creates the initial tables with:
--   npx prisma migrate dev --name initial_schema

ALTER TABLE "reviews"
  ADD CONSTRAINT "reviews_rating_range_check"
  CHECK ("rating" >= 0 AND "rating" <= 10);

-- A game can have at most one genre marked as primary.
CREATE UNIQUE INDEX IF NOT EXISTS "game_genres_one_primary_genre_per_game"
  ON "game_genres" ("game_id")
  WHERE "is_primary" = true;
