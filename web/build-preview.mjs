import {readFileSync, writeFileSync} from 'node:fs';

const html = readFileSync('dist/index.html', 'utf8');
const licenses = readFileSync('dist/.vite/license.md', 'utf8');
writeFileSync('../robot-lab-preview.html', html + '\n<!--\n' + licenses.replaceAll('-->', '-- >') + '\n-->\n');
