@echo off
title Build PharmaCare Pro Android APK
echo ==================================================
echo   PharmaCare Pro - Offline Android APK Builder
echo ==================================================
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Node.js 22+ is required! Please install Node.js LTS.
  pause
  exit /b 1
)

where java >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Java JDK 21 is required! Install Android Studio or Microsoft OpenJDK 21.
  pause
  exit /b 1
)

echo [1/4] Installing npm dependencies...
call npm install
if errorlevel 1 goto :fail

echo [2/4] Building web assets and syncing Capacitor Android...
call npm run cap:sync
if errorlevel 1 goto :fail

echo [3/4] Compiling Android APK via Gradle...
cd android
call gradlew.bat assembleDebug
if errorlevel 1 (
  cd ..
  goto :fail
)
cd ..

echo.
echo [4/4] SUCCESS! Installable APK ready at:
echo   android\app\build\outputs\apk\debug\app-debug.apk
echo.
if exist "android\app\build\outputs\apk\debug\app-debug.apk" (
  copy /Y "android\app\build\outputs\apk\debug\app-debug.apk" "PharmaCare-Pro-Mobile.apk" >nul
  echo Copied APK to: PharmaCare-Pro-Mobile.apk
)
echo.
pause
exit /b 0

:fail
echo.
echo [FAILED] APK build could not complete. Check Java 21 / ANDROID_HOME setup or open the "android" folder in Android Studio.
pause
exit /b 1
