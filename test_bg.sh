#!/bin/bash
cd /c/Users/rease/Desktop/vflowai/frontend
echo "STARTING" > /c/Users/rease/Desktop/vflowai/test_progress.txt
npx vitest run tests/api.v2.tts.test.ts tests/api.v2.voiceClone.test.ts --reporter=verbose 2>&1 | tail -200 > /c/Users/rease/Desktop/vflowai/test_all_result.txt
echo "EXITCODE=$?" >> /c/Users/rease/Desktop/vflowai/test_all_result.txt
echo "DONE" >> /c/Users/rease/Desktop/vflowai/test_progress.txt
