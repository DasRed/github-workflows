import {cpSync, existsSync, statSync} from 'node:fs';
import path from 'node:path';

// `next build` with output "standalone" traces the server and its node_modules into .next/standalone, but leaves out
// the client assets (.next/static) and public/. Copied in here, the folder runs on its own with `node server.js` and
// the Dockerfile only has to copy it.

function getInput(name, fallback) {
    const value = process.env[`INPUT_${name.toUpperCase()}`]?.trim();

    return value === undefined || value === '' ? fallback : value;
}

function fail(message) {
    console.log(`::error::${message}`);
    process.exit(1);
}

/**
 * @param {string} root
 * @param {string} entry
 * @returns {string} the path relative to root, without "./" and trailing slashes
 */
function toRelative(root, entry) {
    const relative = path.relative(root, path.resolve(root, entry));
    if (path.isAbsolute(entry) || relative === '' || relative === '..' || relative.startsWith(`..${path.sep}`)) {
        fail(`"${entry}" must be a relative path inside the repository`);
    }

    return relative;
}

const root      = process.cwd();
const directory = toRelative(root, getInput('directory', '.next/standalone'));
const paths     = getInput('paths', '.next/static\npublic')
    .split(/[\n,]/)
    .map((entry) => entry.trim())
    .filter((entry) => entry !== '')
    .map((entry) => toRelative(root, entry));

if (existsSync(directory) === false || statSync(directory).isDirectory() === false) {
    fail(`${directory} is missing, is "output: 'standalone'" set in next.config?`);
}

for (const from of paths) {
    if (existsSync(from) === false) {
        console.log(`::warning::${from} does not exist, skipped`);
        continue;
    }

    const to = path.join(directory, from);
    if (path.resolve(root, directory).startsWith(path.resolve(root, from) + path.sep)) {
        fail(`${from} contains ${directory} and cannot be copied into it`);
    }

    cpSync(from, to, {force: true, recursive: true});
    console.log(`${from} → ${to}`);
}
