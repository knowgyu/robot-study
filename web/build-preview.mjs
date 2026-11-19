import {readFileSync, writeFileSync} from 'node:fs';

// Vite can retain Windows line endings from the HTML shell inside the single-file bundle.
const html = readFileSync('dist/index.html', 'utf8').replace(/\r+\n/g, '\n');
const licenses = readFileSync('dist/.vite/license.md', 'utf8');
writeFileSync('../robot-lab-preview.html', html + '\n<!--\n' + licenses.replaceAll('-->', '-- >') + '\n-->\n');
