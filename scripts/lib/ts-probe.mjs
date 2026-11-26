// Runs a TypeScript-importing probe in Node (type stripping). App sources import siblings without ".ts" (Angular
// style), so a resolve hook adds it.
import { spawnSync } from 'node:child_process';
const hooks = 'data:text/javascript,' + encodeURIComponent(`export async function resolve(s, c, next) { try { return await next(s, c); } catch (e) { if (/^\\.\\.?\\//.test(s) && !/\\.[cm]?[jt]s$/.test(s)) return next(s + '.ts', c); throw e; } }`);
const register = 'data:text/javascript,' + encodeURIComponent(`import { register } from 'node:module'; register(${JSON.stringify(hooks)});`);
export const runProbe = (code, cwd) => spawnSync(process.execPath, ['--experimental-strip-types', '--no-warnings', '--import', register, '--input-type=module', '-e', code], { encoding: 'utf8', cwd });
