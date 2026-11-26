#!/usr/bin/env python3
"""Integration tests for the offline Vosk Android asset installer."""
import pathlib
import subprocess
import sys
import tempfile
import zipfile

INSTALLER = pathlib.Path(__file__).with_name('install-vosk-assets.py')


def invoke(models, android, *args):
    return subprocess.run([sys.executable, str(INSTALLER), '--models', str(models), '--android', str(android), *args], capture_output=True, text=True)


def make_zip(path, lang, malicious=False):
    with zipfile.ZipFile(path, 'w') as z:
        if malicious:
            z.writestr('../escape.txt', 'bad')
        else:
            z.writestr(f'vosk-{lang}/am/final.mdl', 'model')
            z.writestr(f'vosk-{lang}/conf/model.conf', 'sample_rate=16000')


def main():
    with tempfile.TemporaryDirectory() as d:
        root = pathlib.Path(d)
        models = root / 'models'
        models.mkdir()
        android = root / 'android'
        (android / 'app/src/main').mkdir(parents=True)
        make_zip(models / 'en.zip', 'en')
        make_zip(models / 'hi.zip', 'hi')
        result = invoke(models, android)
        assert result.returncode == 0, result.stderr
        assets = android / 'app/src/main/assets/vosk-models'
        for lang in ('en', 'hi'):
            assert (assets / lang / 'am/final.mdl').is_file()
            assert (assets / lang / 'conf/model.conf').is_file()
        assert not (assets / 'te').exists()
        result = invoke(models, android, '--require-all')
        assert result.returncode != 0
        make_zip(models / 'te.zip', 'te', malicious=True)
        result = invoke(models, android, '--require-all')
        assert result.returncode != 0
        assert not (root / 'escape.txt').exists()
        # A rejected update must not destroy previously installed language models.
        assert (assets / 'en/am/final.mdl').read_text() == 'model'
        assert (assets / 'hi/am/final.mdl').read_text() == 'model'
        (models / 'te.zip').unlink()
        make_zip(models / 'te.zip', 'te')
        result = invoke(models, android, '--require-all')
        assert result.returncode == 0, result.stderr
        assert (assets / 'te/am/final.mdl').is_file()
        print('PASS: model ZIP installation, missing language, ZIP traversal, all-language requirement')


if __name__ == '__main__':
    main()
