#!/bin/bash
# 在背景用 Blender 跑腳本：bash scripts/character/blender/run.sh hero_face.py [-- 參數]
# Blender（含 MPFB）預設用隔壁 Yggdrasil 專案的免安裝版；放在別處時設環境變數 BLENDER。
cd "$(dirname "$0")/../../.." || exit 1
B="${BLENDER:-../Yggdrasil/tools/blender/blender-5.3.1-windows-x64/blender.exe}"
[ -f "$B" ] || { echo "找不到 Blender：$B（請設定 BLENDER）"; exit 1; }
PYTHONDONTWRITEBYTECODE=1 "$B" -b --offline-mode --python-exit-code 1 --python "scripts/character/blender/$1" "${@:2}"
