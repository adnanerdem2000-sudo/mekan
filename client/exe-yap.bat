@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo Paketler kuruluyor (ilk seferde birkac dakika surebilir)...
call npm install
echo Kurulum dosyasi derleniyor...
call npm run dist
echo.
echo Bitti! Kurulum dosyasi "dist" klasorunde: Mekan-Kurulum-0.3.0.exe
explorer dist
pause
