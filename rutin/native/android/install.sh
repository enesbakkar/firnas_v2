#!/usr/bin/env bash
# Adds the native dhikr pop-up to the generated Android project (run from rutin/ after `npx cap add android`).
set -euo pipefail
src="$(dirname "$0")"
dst=android/app/src/main/java/com/horizon/rutin
mkdir -p "$dst"
cp "$src"/DhikrOverlayPlugin.java "$src"/DhikrScheduler.java "$src"/DhikrReceiver.java "$src"/DhikrOverlay.java "$src"/MainActivity.java "$dst"/
PYTHON=
for c in python3 python py; do if command -v "$c" >/dev/null && "$c" -c 1 >/dev/null 2>&1; then PYTHON=$c; break; fi; done
"$PYTHON" - <<'PY'
p = 'android/app/src/main/AndroidManifest.xml'
s = open(p, encoding='utf-8').read()
if 'DhikrReceiver' not in s:
    perms = ('<uses-permission android:name="android.permission.SYSTEM_ALERT_WINDOW" />'
             '<uses-permission android:name="android.permission.RECEIVE_BOOT_COMPLETED" />')
    recv = ('<receiver android:name=".DhikrReceiver" android:exported="false">'
            '<intent-filter><action android:name="android.intent.action.BOOT_COMPLETED" />'
            '<action android:name="android.intent.action.MY_PACKAGE_REPLACED" /></intent-filter></receiver>')
    assert '</application>' in s and '</manifest>' in s
    s = s.replace('</application>', recv + '</application>', 1).replace('</manifest>', perms + '</manifest>', 1)
    # Google Maps > Share > İstikâmet adds a mosque
    assert '</activity>' in s
    s = s.replace('</activity>', '<intent-filter><action android:name="android.intent.action.SEND" />'
                  '<category android:name="android.intent.category.DEFAULT" />'
                  '<data android:mimeType="text/plain" /></intent-filter></activity>', 1)
    open(p, 'w', encoding='utf-8').write(s)
PY
grep -c "DhikrReceiver\|SYSTEM_ALERT_WINDOW" android/app/src/main/AndroidManifest.xml
