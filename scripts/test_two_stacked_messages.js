const mongoose = require('mongoose');

async function testStackedMessages() {
  await mongoose.connect(process.env.MONGODB_URI);
  const ChatTicket = require('./src/models/chatTicket.model');
  const User = require('./src/models/user.model');
  const { dispatchDevChatPushNotification } = require('./src/sockets/chatSocket');

  const ticket = await ChatTicket.findOne({ ticketId: 'TKT-085BBF' });
  const superAdmin = await User.findOne({ role: 'superadmin' }).lean();

  // Reset previews for test run
  ticket.unreadPreviews = [];
  await ticket.save();

  console.log('--- Sending Message 1: Support ticket received ---');
  ticket.unreadPreviews.push('Hello! Support ticket received.');
  await ticket.save();
  await dispatchDevChatPushNotification(
    ticket,
    { id: 'msg_1_' + Date.now() },
    superAdmin,
    'text',
    'Hello! Support ticket received.'
  );

  console.log('Waiting 2 seconds...');
  await new Promise((r) => setTimeout(r, 2000));

  console.log('--- Sending Message 2: Checking details (Appends to same card!) ---');
  ticket.unreadPreviews.push('Hostel desk is checking your request.');
  await ticket.save();
  await dispatchDevChatPushNotification(
    ticket,
    { id: 'msg_2_' + Date.now() },
    superAdmin,
    'text',
    'Hostel desk is checking your request.'
  );

  console.log('Waiting 2 seconds...');
  await new Promise((r) => setTimeout(r, 2000));

  console.log('--- Sending Message 3: Stacked updates (Appends to same card!) ---');
  ticket.unreadPreviews.push('Assigned to technician.');
  ticket.unreadPreviews.push('Status updated — thank you!');
  await ticket.save();
  await dispatchDevChatPushNotification(
    ticket,
    { id: 'msg_3_' + Date.now() },
    superAdmin,
    'text',
    'Status updated — thank you!'
  );

  console.log('All progressive messages dispatched to ONE single WhatsApp-style notification card!');
  await mongoose.disconnect();
}

testStackedMessages().catch(console.error);
