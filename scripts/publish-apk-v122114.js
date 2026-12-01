require('dotenv').config();
const crypto = require('crypto');
const https = require('https');
const mongoose = require('mongoose');
const SystemConfig = require('../src/models/systemConfig.model');

const VERSION = '1.2.2.114';
const MIN_NATIVE_BUILD = 50;
const EXPECTED_SHA256 = '961F35E36DF8F3214BA7E9E7C9467DC59DF5136DBC6FC3BD760EAF95DAA255D0';
const DEFAULT_URL = `https://github.com/Omverma713/HostelCare/releases/download/v${VERSION}/hostelcare-v${VERSION}.apk`;

function parseArgs(argv) {
  let url = DEFAULT_URL;
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--url' && argv[i + 1]) {
      url = argv[i + 1].trim();
      i += 1;
    }
  }
  return { url };
}

/**
 * Streams a remote HTTPS resource (following redirects) and returns its byte length and uppercase SHA-256.
 */
function fetchAndHashApk(targetUrl, redirectsLeft = 10) {
  return new Promise((resolve, reject) => {
    const req = https.get(targetUrl, { headers: { 'User-Agent': 'HostelCare-Release-Verifier' } }, (res) => {
      if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location) {
        res.resume();
        if (redirectsLeft <= 0) {
          return reject(new Error(`Too many redirects for ${targetUrl}`));
        }
        return resolve(fetchAndHashApk(res.headers.location, redirectsLeft - 1));
      }

      if (res.statusCode !== 200) {
        res.resume();
        return reject(new Error(`Remote APK URL returned HTTP ${res.statusCode} for ${targetUrl}`));
      }

      const hash = crypto.createHash('sha256');
      let totalBytes = 0;
      res.on('data', (chunk) => {
        hash.update(chunk);
        totalBytes += chunk.length;
      });
      res.on('end', () => {
        resolve({ sha256: hash.digest('hex').toUpperCase(), totalBytes });
      });
      res.on('error', reject);
    });

    req.on('error', reject);
  });
}

async function publish() {
  const { url } = parseArgs(process.argv.slice(2));
  console.log(`Verifying live APK URL: ${url}`);

  const { sha256, totalBytes } = await fetchAndHashApk(url);
  if (sha256 !== EXPECTED_SHA256) {
    throw new Error(`SHA-256 mismatch! Expected ${EXPECTED_SHA256}, got ${sha256}`);
  }
  console.log(`Verified HTTP 200 (${totalBytes} bytes) & SHA-256 match: ${sha256}`);

  await mongoose.connect(process.env.MONGODB_URI);
  try {
    const doc = await SystemConfig.findOneAndUpdate(
      { key: 'default' },
      {
        $set: {
          'appVersion.latestVersion': VERSION,
          'appVersion.minimumSupportedVersion': '1.0.0',
          'appVersion.forceUpdate': false,
          'appVersion.isSuspended': false,
          'appVersion.targetAudience': 'all',
          'appVersion.targetedRegistrationNumbers': [],
          'appVersion.targetedRoles': [],
          'appVersion.targetedHostels': [],
          'appVersion.updateUrl': url,
          'appVersion.apkSha256': EXPECTED_SHA256,
          'appVersion.updateMessage': 'HostelCare v1.2.2.114: WhatsApp Lockscreen Calling, Background PiP & Camera Switch Fix',
          'appVersion.releaseNotes':
            '1. WhatsApp-style full-screen lockscreen call notifications & persistent ongoing Hang Up service\n' +
            '2. Instant call pickup reliability fix + Picture-in-Picture background video continuity\n' +
            '3. Reliable front/rear camera toggle fix, 720p HD video boost & single corner watermark\n' +
            '4. Interactive Light Mode In-App Updater UI & accurate OTA/APK version sync',
          'otaUpdates.minNativeBuild': MIN_NATIVE_BUILD,
        },
      },
      { returnDocument: 'after', upsert: true }
    );

    console.log('SUCCESS: Live SystemConfig updated for v' + doc.appVersion.latestVersion);
    console.log('updateUrl:', doc.appVersion.updateUrl);
    console.log('apkSha256:', doc.appVersion.apkSha256);
    console.log('otaUpdates.minNativeBuild:', doc.otaUpdates?.minNativeBuild);
  } finally {
    await mongoose.disconnect();
  }
}

publish().catch((err) => {
  console.error('ABORTED:', err.message);
  process.exit(1);
});
