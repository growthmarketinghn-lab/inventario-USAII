@echo off
cd /d "%~dp0"
where node >nul 2>&1
if errorlevel 1 (
  echo Instala Node.js 22 LTS y vuelve a ejecutar.
  pause
  exit /b 1
)
if not exist .env.local (
  copy .env.example .env.local >nul
  echo Configura .env.local con tu proyecto Supabase. Sigue las instrucciones README.md.
  notepad .env.local
  pause
)
if not exist node_modules (
  call npm ci
  if errorlevel 1 (
    echo No se pudieron instalar las dependencias.
    pause
    exit /b 1
  )
)
echo Abre http://localhost:3000 cuando Next.js este listo.
call npm run dev
pause
