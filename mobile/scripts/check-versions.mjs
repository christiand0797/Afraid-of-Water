// Fails when the marketing version drifts between package.json, the Android
// build and the iOS project. Store uploads reject a version that goes backwards,
// so the three must always agree before a build is published.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const mobile = path.resolve(here, '..');
const read = (rel) => fs.readFileSync(path.join(mobile, rel), 'utf8');

const pkg = JSON.parse(read('package.json')).version;
const gradle = read('android/app/build.gradle');
const android = /^[ \t]*def appVersionName[ \t]*=[ \t]*"([^"]+)"/m.exec(gradle)?.[1];
const androidWired = /^[ \t]*versionName appVersionName[ \t]*$/m.test(gradle);
const ios = [...read('ios/App/App.xcodeproj/project.pbxproj').matchAll(/MARKETING_VERSION = ([^;]+);/g)]
  .map((m) => m[1].trim());

const problems = [];
if (!android) problems.push('android/app/build.gradle has no `def appVersionName = "x.y.z"`');
if (!androidWired) problems.push('android/app/build.gradle does not use `versionName appVersionName`');
if (!ios.length) problems.push('ios/App/App.xcodeproj/project.pbxproj has no MARKETING_VERSION');

for (const [label, value] of [
  ['android/app/build.gradle', android],
  ...ios.map((v, i) => [`ios project (${i + 1})`, v]),
]) {
  if (value && value !== pkg) problems.push(`${label} is ${value}, package.json is ${pkg}`);
}

if (problems.length) {
  console.error(problems.map((p) => `version mismatch: ${p}`).join('\n'));
  process.exit(1);
}

const notes = `store/release-notes-${pkg}.md`;
if (!fs.existsSync(path.join(mobile, notes))) {
  console.error(`version mismatch: ${notes} is missing for ${pkg}`);
  process.exit(1);
}

console.log(`versions agree on ${pkg} (${ios.length} iOS config(s), release notes present)`);
