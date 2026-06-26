#!/bin/bash
cd /c/Users/rease/Desktop/vflowai/frontend
npx vitest run tests/api.v2.tts.test.ts --reporter=dot > /c/Users/rease/Desktop/vflowai/tts_result.txt 2>&1
npx vitest run tests/api.v2.voiceClone.test.ts --reporter=dot > /c/Users/rease/Desktop/vflowai/vc_result.txt 2>&1
echo "ALL_DONE" >> /c/Users/rease/Desktop/vflowai/tts_result.txt
