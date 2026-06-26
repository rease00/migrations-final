#!/bin/bash
cd frontend && npx vitest run tests/api.v2.tts.test.ts --reporter=dot 2>&1
