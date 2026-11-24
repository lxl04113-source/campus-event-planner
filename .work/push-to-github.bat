@echo off
chcp 65001 >nul
cd /d "%~dp0.."
echo Pushing to GitHub. A login window will appear - choose "Sign in with your browser".
git -c credential.helper= -c credential.helper=manager push -u origin main
echo.
echo Exit code: %errorlevel%  (0 = success)
pause
