#!/bin/bash
cd "$(dirname "$0")"
NO_COLOR=1 npx vitest run tests/db/ 2>&1 | sed 's/\x1b\[[0-9;]*m//g' | tr -d '\r'
echo "---EXIT:$?---"
