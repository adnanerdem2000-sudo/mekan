@echo off
chcp 65001 >nul
cd /d "%~dp0"
if not exist node_modules (
  echo Gerekli paketler kuruluyor...
  call npm install
)
echo Mekan sunucusu baslatiliyor. Bu pencereyi kapatirsan sunucu kapanir.
node --disable-warning=ExperimentalWarning server.js
pause
