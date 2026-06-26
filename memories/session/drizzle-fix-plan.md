# Drizzle Fix Execution Plan

## Step 1: Install drizzle-orm
- `cd frontend && npm install drizzle-orm`

## Step 2: Create Drizzle wrapper
- Create `src/shared/db/drizzle.ts` with `getDrizzleDb()` function
- Wraps Turso client with drizzle(client)

## Step 3: Convert `deleteUserAccount` in account/service.ts
- Replace 26 raw `db.execute({sql, args})` DELETE statements
- Use `db.delete(table).where(eq(table.column, value))`
- Keep transaction wrapper

## Step 4: Verify build
- Run typecheck
