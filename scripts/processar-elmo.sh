#!/usr/bin/env bash
# Baixa o GLB do Tripo, otimiza para public/models/elmos/<nome>.glb e fotografa
# de frente e de lado (para descobrir para onde o modelo olha).
# Uso: bash scripts/processar-elmo.sh <nome> "<model_url do Tripo>"
set -e
nome="$1"; url="$2"
mkdir -p assets-raw/models/elmos/tripo artifacts/captures/elmos/orient
curl -s -o "assets-raw/models/elmos/tripo/$nome.glb" "$url"
node scripts/extrair-peca.mjs "assets-raw/models/elmos/tripo/$nome.glb" "public/models/elmos/$nome.glb" --materiais "." --textura 1024 --simplificar 0.3 --limpar | grep -v prune
node scripts/foto-modelo.mjs "models/elmos/$nome.glb" artifacts/captures/elmos/orient "&escala=0.36&y=0.03" > /dev/null
rm -f "artifacts/captures/elmos/orient/$nome-tras.png"
