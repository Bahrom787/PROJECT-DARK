#!/bin/bash
# Prints small copies of the test pictures into the log of the job, for a look without downloading
# them. To get them back: node ios/dev/pictures-from-log.mjs <log> <folder>
set -e
cd "$1"
mkdir -p small
python3 - <<'P' | while IFS=$'\t' read -r file name; do
import json
for test in json.load(open('manifest.json')):
    for a in test['attachments']:
        name = a['suggestedHumanReadableName'].split('_')[0].replace(' ', '-')
        if a['exportedFileName'].endswith(('.png', '.jpg', '.jpeg', '.heic')):
            print(a['exportedFileName'], name, sep='\t')
P
  sips -Z 1000 -s format jpeg -s formatOptions 55 "$file" --out "small/$name.jpg" >/dev/null
  echo "PICTURE $name $(base64 < "small/$name.jpg" | tr -d '\n' | fold -w 20000 | tr '\n' ' ')" | tr ' ' '\n' | sed '/^$/d'
  echo "PICTURE-END"
done
