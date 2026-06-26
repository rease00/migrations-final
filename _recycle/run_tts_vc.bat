@echo off
cd /d C:\Users\rease\Desktop\vflowai\frontend
node ..\node_modules\vitest\vitest.mjs run tests\api.v2.tts.test.ts tests\api.v2.voiceClone.test.ts --reporter=verbose > ..\tts-vc-results.txt 2>&1
echo DONE >> ..\tts-vc-results.txt
