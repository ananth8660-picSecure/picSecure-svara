import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const s=readFileSync(new URL('../android-native/kotlin/SvaraOfflineSpeechPlugin.kt', import.meta.url),'utf8');
assert.match(s,/File\(folder, "conf\/model\.conf"\)\.isFile/);
assert.match(s,/File\(folder, "am\/final\.mdl"\)\.isFile/);
assert.match(s,/if \(!validModelFolder\(staging\)\)/);
assert.match(s,/if \(dest\.exists\(\) && !dest\.renameTo\(backup\)\)/);
assert.match(s,/if \(backup\.exists\(\)\) backup\.renameTo\(dest\)/);
console.log('PASS: model integrity and rollback source assertions');
