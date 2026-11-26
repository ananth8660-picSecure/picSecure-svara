#!/usr/bin/env python3
"""Validate and stage downloaded Vosk ZIPs into Capacitor Android assets.

Accepted inputs: --models DIR with en/,hi/,te/ extracted models or en.zip,
hi.zip,te.zip. ZIPs are never extracted into an untrusted destination.
"""
import argparse
import pathlib
import shutil
import tempfile
import zipfile

ROOT = pathlib.Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser()
parser.add_argument('--models', type=pathlib.Path, required=True)
parser.add_argument('--android', type=pathlib.Path, default=ROOT / 'android')
parser.add_argument('--require-all', action='store_true')
args = parser.parse_args()
if not (args.android / 'app/src/main').is_dir():
    parser.error('Capacitor Android project not found; run npx cap add android first')
target = args.android / 'app/src/main/assets/vosk-models'

def valid_model(path):
    return (path / 'am').is_dir() and (path / 'conf').is_dir() and any((path / 'am').iterdir())

def unpack_model(archive, work):
    with zipfile.ZipFile(archive) as z:
        members = z.infolist()
        if not members or len(members) > 15000:
            raise ValueError('Empty or excessive ZIP members')
        total = sum(m.file_size for m in members)
        if total > 2 * 1024 ** 3:
            raise ValueError('Model exceeds 2 GiB uncompressed limit')
        for m in members:
            p = pathlib.PurePosixPath(m.filename)
            if p.is_absolute() or '..' in p.parts or '\\' in m.filename:
                raise ValueError(f'Unsafe ZIP entry: {m.filename}')
            if (m.external_attr >> 16) & 0o170000 == 0o120000:
                raise ValueError('Symlink in model archive')
        z.extractall(work)
    matches = [p for p in [work, *work.iterdir()] if p.is_dir() and valid_model(p)]
    if len(matches) != 1:
        raise ValueError(f'Expected one Vosk model root in {archive}; found {len(matches)}')
    return matches[0]

installed = []
with tempfile.TemporaryDirectory(prefix='svara-vosk-') as tmp:
    stage = pathlib.Path(tmp)
    for lang in ('en', 'hi', 'te'):
        source = args.models / lang
        archive = args.models / f'{lang}.zip'
        if source.is_dir():
            if not valid_model(source):
                parser.error(f'{lang}: invalid model structure')
            model = source
        elif archive.is_file():
            work = stage / f'unpack-{lang}'
            work.mkdir()
            try:
                model = unpack_model(archive, work)
            except (ValueError, zipfile.BadZipFile) as exc:
                parser.error(f'{lang}: {exc}')
        else:
            print(f'MISSING {lang}: no model directory or ZIP supplied')
            continue
        prepared = stage / f'prepared-{lang}'
        shutil.copytree(model, prepared)
        installed.append((lang, prepared))
    if args.require_all and len(installed) != 3:
        parser.error('All three verified offline language models are required')
    if not installed:
        parser.error('No valid models supplied')
    # Validate every requested language before touching any existing installation.
    # Stage all languages first so an interrupted copy cannot destroy a good model.
    target.mkdir(parents=True, exist_ok=True)
    replacements = []
    try:
        for lang, prepared in installed:
            staging = target / f'{lang}.staging'
            if staging.exists():
                shutil.rmtree(staging)
            shutil.copytree(prepared, staging)
            if not valid_model(staging):
                raise ValueError(f'{lang}: staged model invalid')
            replacements.append((lang, staging))
        committed = []
        try:
            for lang, staging in replacements:
                destination = target / lang
                backup = target / f'{lang}.backup'
                if backup.exists():
                    shutil.rmtree(backup)
                if destination.exists():
                    destination.rename(backup)
                try:
                    staging.rename(destination)
                except Exception:
                    if backup.exists():
                        backup.rename(destination)
                    raise
                committed.append((destination, backup))
                print(f'INSTALLED {lang}: {destination}')
        except Exception:
            for destination, backup in reversed(committed):
                if destination.exists():
                    shutil.rmtree(destination)
                if backup.exists():
                    backup.rename(destination)
            raise
        for _, backup in committed:
            if backup.exists():
                shutil.rmtree(backup)
    finally:
        for _, staging in replacements:
            if staging.exists():
                shutil.rmtree(staging)
