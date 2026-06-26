@echo off
cd /d "%~dp0"
echo Installing test dependencies...
npm install --save-dev @testing-library/jest-dom @testing-library/react @testing-library/user-event jsdom
echo DONE with exit code %ERRORLEVEL%
