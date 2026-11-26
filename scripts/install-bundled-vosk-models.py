#!/usr/bin/env python3
"""Stage the three bundled language models and the Voice ID speaker model atomically into a generated Capacitor project."""
from pathlib import Path
import argparse, hashlib, shutil, os, sys
root = Path(__file__).resolve().parents[1]
p = argparse.ArgumentParser()
p.add_argument('--android', type=Path, default=root/'android')
p.add_argument('--langs', default='en,hi,te', help='languages to bundle, e.g. te,en (smaller test APK)')
a = p.parse_args()
langs = tuple(l for l in ('en','hi','te') if l in {x.strip() for x in a.langs.split(',')})
if not langs:
    p.error('--langs must include at least one of en, hi, te')
target = a.android/'app/src/main/assets/vosk-models'
if not (a.android/'app/src/main/AndroidManifest.xml').is_file():
    p.error('Generate Android first: npm run android:add')
for lang in langs:
    model = root/'offline-models'/lang
    for item in ('am/final.mdl','conf/model.conf'):
        file = model/item
        if not file.is_file() or file.stat().st_size == 0:
            p.error(f'{lang}: missing/empty {item}')
# Voice ID speaker model: every file must match the pinned SHA-256 (a swapped model could weaken speaker verification).
spk = root/'offline-models'/'spk'
sums = spk/'SHA256SUMS'
if not sums.is_file():
    p.error('spk: missing offline-models/spk/SHA256SUMS')
for line in sums.read_text().splitlines():
    digest, name = line.split(None, 1)
    file = spk/name.strip()
    if not file.is_file() or hashlib.sha256(file.read_bytes()).hexdigest() != digest:
        p.error(f'spk: {name.strip()} is missing or does not match its pinned SHA-256')
stage = target.with_name('vosk-models.stage')
backup = target.with_name('vosk-models.backup')
if stage.exists(): shutil.rmtree(stage)
if backup.exists():
    if target.exists():
        p.error('Interrupted prior install: both target and backup exist; resolve manually to avoid data loss')
    backup.rename(target)
try:
    for lang in langs:
        shutil.copytree(root/'offline-models'/lang, stage/lang)
    shutil.copytree(spk, stage/'spk', ignore=shutil.ignore_patterns('README*', 'SHA256SUMS'))
    if target.exists(): target.rename(backup)
    try: stage.rename(target)
    except Exception:
        if backup.exists(): backup.rename(target)
        raise
    if backup.exists(): shutil.rmtree(backup)
except Exception:
    if stage.exists(): shutil.rmtree(stage)
    raise
print('INSTALLED bundled offline Vosk models: ' + ', '.join(langs) + ' + Voice ID speaker model (spk)')
