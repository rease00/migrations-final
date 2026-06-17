#!/bin/bash
cd /c/Users/rease/Desktop/vflowai/frontend
npx vitest run tests/useUiStore.test.ts 2>&1 | tail -50
