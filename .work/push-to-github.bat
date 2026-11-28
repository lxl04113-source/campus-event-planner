@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0.." || exit /b 1
set "expected_url=https://github.com/lxl04113-source/campus-event-planner.git"
set "push_url="
for /f "delims=" %%U in ('git remote get-url --push origin 2^>nul') do set "push_url=%%U"
if not "%push_url%"=="%expected_url%" (
    echo origin is not configured for %expected_url%
    pause
    exit /b 1
)
echo Pushing main to %expected_url%
echo If Git Credential Manager opens, choose "Sign in with your browser".
git -c credential.helper= -c credential.helper=manager push -u origin main
set "push_status=%errorlevel%"
echo.
echo Exit code: %push_status%  (0 = success)
pause
exit /b %push_status%
