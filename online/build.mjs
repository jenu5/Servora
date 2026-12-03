import {existsSync,copyFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';

const sourceReady=['scripts/build.sh','.openai/hosting.json','worker/index.js'].every(path=>existsSync(path));
if (sourceReady) {
  execFileSync('bash',['scripts/build.sh'],{stdio:'inherit'});
  copyFileSync('dist/server/index.js','online/crm.mjs');
} else {
  console.log('Verwende die mitgelieferte, fertig gebaute SERVORA-Version 132.');
}
await import('./app.mjs');
console.log('SERVORA für Vercel geladen.');
