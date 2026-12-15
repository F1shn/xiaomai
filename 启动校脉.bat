@echo off
chcp 65001 >nul
title 校脉 Xiaomai · 校园服务中枢
cd /d "%~dp0"

echo.
echo   ==========================================
echo     校脉 Xiaomai · 校园服务中枢
echo     郑州升达经贸管理学院信息工程学院
echo     x 中国电信股份有限公司郑州分公司
echo   ==========================================
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo   [错误] 未检测到 Node.js，请先安装 Node.js 20 或以上版本。
  echo   下载地址：https://nodejs.org/
  pause
  exit /b 1
)

if not exist "node_modules" (
  echo   [1/2] 首次运行，正在安装依赖...
  call npm install --no-audit --no-fund
  if errorlevel 1 (
    echo   [错误] 依赖安装失败，请检查网络。
    pause
    exit /b 1
  )
) else (
  echo   [1/2] 依赖已就绪
)

echo   [2/2] 启动服务...
echo.
echo   启动后将自动打开浏览器：http://127.0.0.1:5188
echo   演示账号：2022010142 / 123456（学生）
echo             admin / admin123（管理员）
echo   按 Ctrl+C 停止服务
echo.

start "" http://127.0.0.1:5188
node server/index.js

pause
