#!/bin/bash
cd /c/Users/rease/Desktop/vflowai
npx vitest run frontend/tests/api.v2.tts.test.ts --reporter=dot 2>&1 | tail -80 > test_tts_output.txt
echo "DONE" >> test_tts_output.txt
