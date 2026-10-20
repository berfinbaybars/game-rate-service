// Run explicitly against local PostgreSQL. All fixtures and DDL are rolled back.
require("dotenv").config({ quiet: true });
const { Client } = require("pg");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const assert = require("node:assert/strict");

async function main() {
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  try {
    await client.query("BEGIN");
    const schema = `review_check_${process.pid}`;
    await client.query(`CREATE SCHEMA "${schema}"`);
    await client.query(`SET LOCAL search_path TO "${schema}"`);
    const migration = (name) =>
      readFileSync(
        join(__dirname, "../prisma/migrations", name, "migration.sql"),
        "utf8",
      );
    await client.query(migration("20260821182654_initial_schema"));
    await client.query(migration("20261018000000_primary_genre_constraint"));
    await client.query(`INSERT INTO games (id,title,updated_at) VALUES (1,'Game',now());
      INSERT INTO users (id,username,email,password_hash,updated_at) VALUES
      (1,'author','author@example.com','fixture',now()),(2,'other','other@example.com','fixture',now());
      INSERT INTO reviews (id,game_id,user_id,rating,updated_at) VALUES (1,1,1,8.5,now());`);
    const ratingMigration = migration("20261018010000_integer_review_ratings")
      .replace(/^BEGIN;\s*$/gm, "")
      .replace(/^COMMIT;\s*$/gm, "");
    async function rejects(query, code, message) {
      await client.query("SAVEPOINT expected_failure");
      try {
        await client.query(query);
        assert.fail("Expected database rejection");
      } catch (error) {
        if (code) assert.equal(error.code, code);
        if (message) assert.match(error.message, message);
      } finally {
        await client.query("ROLLBACK TO SAVEPOINT expected_failure");
        await client.query("RELEASE SAVEPOINT expected_failure");
      }
    }
    await rejects(ratingMigration, "P0001", /whole numbers/);
    await client.query("UPDATE reviews SET rating=0");
    await rejects(ratingMigration, "P0001", /whole numbers/);
    await client.query("UPDATE reviews SET rating=8");
    // Also support databases where the old manual constraint was installed.
    await client.query(
      "ALTER TABLE reviews ADD CONSTRAINT reviews_rating_range_check CHECK (rating BETWEEN 0 AND 10)",
    );
    await client.query(ratingMigration);
    const column = await client.query(
      "SELECT data_type FROM information_schema.columns WHERE table_schema=$1 AND table_name=$2 AND column_name=$3",
      [schema, "reviews", "rating"],
    );
    assert.equal(column.rows[0].data_type, "integer");
    await rejects("UPDATE reviews SET rating=0", "23514");
    await rejects("UPDATE reviews SET rating=11", "23514");
    await client.query("UPDATE reviews SET rating=10");
    await client.query(
      "INSERT INTO reviews (id,game_id,user_id,rating,updated_at) VALUES (2,1,2,1,now())",
    );
    await rejects(
      "INSERT INTO reviews (game_id,user_id,rating,updated_at) VALUES (1,1,7,now())",
      "23505",
    );
    const summary = await client.query(
      "SELECT count(*)::int AS count, avg(rating)::float AS average FROM reviews WHERE game_id=1",
    );
    assert.deepEqual(summary.rows[0], { count: 2, average: 5.5 });
    await client.query(
      `INSERT INTO user_review_points (review_id,user_id,vote_type,updated_at) VALUES (1,2,'LIKE',now()); DELETE FROM reviews WHERE id=1`,
    );
    assert.equal(
      (
        await client.query(
          "SELECT count(*)::int AS count FROM user_review_points",
        )
      ).rows[0].count,
      0,
    );
    await client.query("DELETE FROM games WHERE id=1");
    assert.equal(
      (await client.query("SELECT count(*)::int AS count FROM reviews")).rows[0]
        .count,
      0,
    );
    console.log(
      "Verified migration, rating bounds, uniqueness, averages, and deletion cascades in an isolated schema.",
    );
  } finally {
    await client.query("ROLLBACK");
    await client.end();
  }
}
main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
