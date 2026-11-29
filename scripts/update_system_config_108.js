const mongoose = require('mongoose');

async function run() {
  const mongoUri = process.env.MONGODB_URI || 'mongodb://mongodb:27017/hostelcare';
  await mongoose.connect(mongoUri);
  console.log('Connected to MongoDB');

  const SystemConfig = require('./src/models/systemConfig.model');
  const config = await SystemConfig.getEffectiveConfig();

  config.appVersion.latestVersion = '1.2.2.108';
  config.appVersion.updateUrl = 'https://hostelcare.live/HostelCare.apk';
  config.appVersion.apkSha256 = 'D0F4968A258B5CB830337084D4DDC8BF8BF3056270471D588BF74F57D60F68F7';
  config.appVersion.forceUpdate = true;
  config.appVersion.minimumSupportedVersion = '1.0.0';
  config.appVersion.updateMessage = 'HostelCare v1.2.2.108: Authentic WhatsApp-fidelity MessagingStyle notifications with stacked lines & unread badges';
  config.appVersion.releaseNotes = 'WhatsApp MessagingStyle integration: dynamic [N v] pill badge, smooth single-line collapsed preview, vertical stacked expanded history';

  config.otaUpdates.enabled = true;
  config.otaUpdates.currentBundleVersion = '1.2.2.108';
  config.otaUpdates.bundleUrl = 'https://hostelcare.live/ota-bundles/hostelcare-bundle-v1.2.2.108.zip';
  config.otaUpdates.bundleChecksum = '603553d573d08ec5e5ace0dfa992923669ba15b4b031f708ca8b15b8df2d2c90';
  config.otaUpdates.minNativeBuild = 44;
  config.otaUpdates.requiresNativeApk = true;
  config.otaUpdates.forceUpdate = true;

  await config.save();
  console.log('Updated SystemConfig successfully:');
  console.log(JSON.stringify({
    latestVersion: config.appVersion.latestVersion,
    updateUrl: config.appVersion.updateUrl,
    ota: config.otaUpdates,
  }, null, 2));

  process.exit(0);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
