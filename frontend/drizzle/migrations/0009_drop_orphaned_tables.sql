-- Migration 0009: Drop 13 orphaned tables
--
-- Changes:
--   1. Drop 13 orphaned tables from migration 0000 that are NOT in schema.ts
--      (unused features from earlier iterations):
--      audio_novel_jobs, chapters, library_books_cache,
--      library_reader_preferences, library_reader_progress,
--      library_reader_sessions, monthly_tokens, published_books,
--      published_books_store, published_chapters, published_imports,
--      rate_counters, reader_legal_ack
--
-- These tables were created in migration 0000 but have no corresponding
-- entry in schema.ts. They are unused leftovers from earlier feature iterations.
-- Dropping in order that respects existing FK references:
--   1. Child tables (FK → other orphaned tables) first
--   2. Tables with FK → user_profiles
--   3. Independent tables

PRAGMA foreign_keys = OFF;
--> statement-breakpoint

-- 1. library_reader_progress (PK: uid, book_id)
DROP TABLE IF EXISTS "library_reader_progress";
--> statement-breakpoint

-- 2. library_reader_sessions
DROP TABLE IF EXISTS "library_reader_sessions";
--> statement-breakpoint

-- 3. chapters (FK: book_id → published_books.id)
DROP TABLE IF EXISTS "chapters";
--> statement-breakpoint

-- 4. published_chapters (FK: book_id → published_books.id, author_id → user_profiles.uid)
DROP TABLE IF EXISTS "published_chapters";
--> statement-breakpoint

-- 5. published_imports
DROP TABLE IF EXISTS "published_imports";
--> statement-breakpoint

-- 6. audio_novel_jobs
DROP TABLE IF EXISTS "audio_novel_jobs";
--> statement-breakpoint

-- 7. library_books_cache
DROP TABLE IF EXISTS "library_books_cache";
--> statement-breakpoint

-- 8. library_reader_preferences
DROP TABLE IF EXISTS "library_reader_preferences";
--> statement-breakpoint

-- 9. monthly_tokens
DROP TABLE IF EXISTS "monthly_tokens";
--> statement-breakpoint

-- 10. published_books_store
DROP TABLE IF EXISTS "published_books_store";
--> statement-breakpoint

-- 11. reader_legal_ack
DROP TABLE IF EXISTS "reader_legal_ack";
--> statement-breakpoint

-- 12. rate_counters
DROP TABLE IF EXISTS "rate_counters";
--> statement-breakpoint

-- 13. published_books (dropped last due to FK from chapters & published_chapters)
DROP TABLE IF EXISTS "published_books";
--> statement-breakpoint

PRAGMA foreign_keys = ON;
--> statement-breakpoint
