const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '..');
const output = path.join(root, 'www');
fs.rmSync(output, {recursive: true, force: true});
fs.mkdirSync(output, {recursive: true});
for (const name of fs.readdirSync(root)) {
    if (/\.(html|js|css|json|csv)$/.test(name) && !['package.json', 'package-lock.json', 'capacitor.config.json'].includes(name)) {
        fs.copyFileSync(path.join(root, name), path.join(output, name));
    }
}
fs.cpSync(path.join(root, 'vendor'), path.join(output, 'vendor'), {recursive: true});
console.log('Built local web assets in www/');
