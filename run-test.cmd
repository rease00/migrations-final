@echo off
cd frontend
node ../node_modules/vitest/vitest.mjs run tests/api.auth.test.ts tests/api.v2.admin.test.ts tests/api.v2.billing.test.ts > ../test-results.txt 2>&1
echo EXIT_CODE=%ERRORLEVEL% >> ../test-results.txt
