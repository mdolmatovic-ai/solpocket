@echo off
setlocal
cd /d "%~dp0" || exit /b 1
title SolPocket
if exist "%USERPROFILE%\AppData\Local\Programs\Python\Python315\python.exe" (
  "%USERPROFILE%\AppData\Local\Programs\Python\Python315\python.exe" -I -X utf8 start.py
) else (
  py -3 -I -X utf8 start.py
)
if errorlevel 1 pause
