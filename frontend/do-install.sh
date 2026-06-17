#!/bin/sh
cd "$(dirname "$0")"
npm install --save-dev @testing-library/jest-dom @testing-library/react @testing-library/user-event jsdom > install-result.txt 2>&1
echo "EXIT: $?" >> install-result.txt
