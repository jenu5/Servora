#!/usr/bin/env bash
set -euo pipefail

project_root=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
dist_root="$project_root/dist"

rm -rf "$dist_root"
mkdir -p "$dist_root/server" "$dist_root/.openai"
{
  printf 'const PDFLib = (() => { const module = {exports:{}}; const exports = module.exports;\n'
  sed '/^\/\/# sourceMappingURL=/d' "$project_root/worker/vendor/pdf-lib.min.js"
  printf '\nreturn module.exports; })();\n'
  node -e 'const fs=require("fs"),dir="worker/model-images";console.log("const modelImages="+JSON.stringify(Object.fromEntries(fs.readdirSync(dir).map(f=>[f,fs.readFileSync(dir+"/"+f,"base64")])) )+";")'
  node -e 'const fs=require("node:fs");const entries=["espresso.mp4","espresso.jpg"].map(name=>["/welcome/"+name,fs.readFileSync(process.argv[1]+"/"+name,"base64")]);console.log("const welcomeMedia="+JSON.stringify(Object.fromEntries(entries))+";");' "$project_root/worker/welcome"
  printf 'const servoraAppIcons = {'
  for size in 32 180 192 512; do
    printf '"%s":"' "$size"
    base64 -w0 "$project_root/worker/icons/servora-$size.png"
    printf '",'
  done
  printf '};\n'
  node -e 'const fs=require("node:fs");console.log("const scannerLibrary="+JSON.stringify(fs.readFileSync(process.argv[1],"utf8")+"\n/*"+fs.readFileSync(process.argv[2],"utf8")+"*/")+";")' "$project_root/worker/vendor/zxing-0.21.3.min.js" "$project_root/worker/vendor/zxing.LICENSE"
  printf 'function orderZipLibrary(){const module={exports:{}};const exports=module.exports;\n'
  cat "$project_root/worker/vendor/jszip.min.js"
  printf '\nreturn module.exports;}\n'
  node -e 'const fs=require("fs"),dir=process.argv[1];for(const [name,ext] of [["orderTemplates","xlsx"],["orderSchemas","json"]]){const data=Object.fromEntries(["BW4","BW4c"].map(m=>[m,ext==="xlsx"?fs.readFileSync(dir+"/"+m+".xlsx","base64"):JSON.parse(fs.readFileSync(dir+"/"+m+".json"))]));console.log("const "+name+"="+JSON.stringify(data)+";");}' "$project_root/worker/order-forms"
  cat "$project_root/worker/vendor/qr-encoder.js" "$project_root/worker/qr-test-slip.js" "$project_root/worker/document-pdf.js" "$project_root/worker/mfa.js" "$project_root/worker/techniker-test.js" "$project_root/worker/sales.js" "$project_root/worker/case-work.js" "$project_root/worker/customer-service.js" "$project_root/worker/index.js"
} > "$dist_root/server/index.js"
cp "$project_root/.openai/hosting.json" "$dist_root/.openai/hosting.json"

echo "Built $dist_root"
