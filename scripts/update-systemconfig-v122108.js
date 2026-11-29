const mongoose = require('mongoose');
const SystemConfig = require('./src/models/systemConfig.model');
require('dotenv').config();

mongoose.connect(process.env.MONGODB_URI).then(async () => {
  const config = await SystemConfig.findOne();
  if (config) {
    if (!config.appVersion) config.appVersion = {};
    config.appVersion.latestVersion = '1.2.2.108';
    config.appVersion.updateUrl = 'https://hostelcare.live/HostelCare.apk';
    config.appVersion.apkSha256 = 'D0F4968A258B5CB830337084D4DDC8BF8BF3056270471D588BF74F57D60F68F7';
    config.appVersion.updateMessage = 'HostelCare v1.2.2.108: Authentic WhatsApp-fidelity MessagingStyle notifications with stacked lines & unread badges';
    config.appVersion.releaseNotes = 'WhatsApp MessagingStyle integration: dynamic [N v] pill badge, smooth single-line collapsed preview, vertical stacked expanded history';
    await config.save();
    console.log('SystemConfig updated successfully to 1.2.2.108:', config.appVersion.latestVersion);
  }
  process.exit(0);
}).catch((e) => {
  console.error(e);
  process.exit(1);
});
