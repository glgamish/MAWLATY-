import express from 'express';
import cors from 'cors';
import { v4 as uuidv4 } from 'uuid';
import dotenv from 'dotenv';
import { generateToken, getLiveKitUrl } from './token';
import { findMatch, cancelMatch, trackRoom, removeRoom, getStats } from './matching';
import { supabase } from './supabase';

dotenv.config();

const app = express();
const PORT = Number(process.env.PORT) || 3001;

const corsOptions = {
  origin: function (origin: string | undefined, callback: (err: Error | null, allow?: boolean) => void) {
    if (
      !origin ||
      origin.includes('localhost') ||
      origin.includes('127.0.0.1') ||
      origin.includes('192.168.') ||
      origin.includes('ngrok-free') ||
      origin.includes('vercel.app')
    ) {
      callback(null, true);
    } else {
      console.log(`CORS blocked request from: ${origin}`);
      callback(new Error('Not allowed by CORS'));
    }
  },
  methods: ['GET', 'POST'],
  credentials: true,
};

app.use(cors(corsOptions));
app.use(express.json());

const userRooms: Record<string, { roomName: string; matchedUserId: string }> = {};

// ============================
// MATCH - Role-based caller/host assignment
// ============================
app.post('/api/match', async (req, res) => {
  const userId = req.body.userId;
  if (!userId) return res.status(400).json({ error: 'User ID required' });

  const { data: userWallet } = await supabase.from('wallets').select('*').eq('user_id', userId).maybeSingle();
  if (!userWallet) return res.status(404).json({ error: 'User not found' });

  const matchedUserId = findMatch(userId);
  console.log(`[MATCH] User ${userId} (${userWallet.role}) is searching. Found: ${matchedUserId}`);

  if (matchedUserId) {
    const { data: partnerWallet } = await supabase.from('wallets').select('*').eq('user_id', matchedUserId).maybeSingle();

    const isUserHost = userWallet.role === 'host';
    const isPartnerHost = partnerWallet?.role === 'host';

    // رفض إذا كان الطرفان من نفس الدور (زبون-زبون أو مضيفة-مضيفة)
    if (isUserHost === isPartnerHost) {
      findMatch(userId);
      findMatch(matchedUserId);
      console.log(`[MATCH REJECTED] Same role.`);
      return res.json({ matched: false, message: 'Waiting for suitable match based on roles' });
    }

    // رفض المضيفات غير المعتمدات
    if (isUserHost && userWallet.onboarding_status !== 'approved') {
      findMatch(userId);
      findMatch(matchedUserId);
      console.log(`[MATCH REJECTED] Host not approved.`);
      return res.json({ matched: false, message: 'Host not approved yet' });
    }
    if (isPartnerHost && partnerWallet?.onboarding_status !== 'approved') {
      findMatch(userId);
      findMatch(matchedUserId);
      console.log(`[MATCH REJECTED] Partner host not approved.`);
      return res.json({ matched: false, message: 'Host not approved yet' });
    }

    // 🔹 تعيين caller (الزبون) و host (المضيفة) بناءً على الدور
    const callerId = isUserHost ? matchedUserId : userId;
    const hostId = isUserHost ? userId : matchedUserId;

    const roomName = `room-${uuidv4().substring(0, 8)}`;
    const token = generateToken(roomName, userId);

    try {
      // جلب محفظة الزبون (caller) وإنشاؤها إن لم توجد
      let { data: callerWallet } = await supabase.from('wallets').select('*').eq('user_id', callerId).maybeSingle();
      if (!callerWallet) {
        const { data: newWallet } = await supabase.from('wallets').insert([{ user_id: callerId, balance_coins: 1000 }]).select().single();
        callerWallet = newWallet;
      }

      // التأكد من وجود محفظة المضيفة (host)
      let { data: hostWallet } = await supabase.from('wallets').select('*').eq('user_id', hostId).maybeSingle();
      if (!hostWallet) {
        await supabase.from('wallets').insert([{ user_id: hostId, balance_coins: 1000 }]);
      }

      // 🔹 فحص الرصيد على الزبون فقط
      if (callerWallet && callerWallet.balance_coins < 50) {
        findMatch(userId);
        findMatch(matchedUserId);
        return res.status(400).json({ error: 'Insufficient balance' });
      }

      // إنشاء الجلسة بالأدوار الصحيحة
      await supabase.from('call_sessions').insert([{
        caller_id: callerId,
        host_id: hostId,
        room_name: roomName,
        rate_per_minute: 10,
        status: 'ongoing'
      }]);

      trackRoom(roomName, [callerId, hostId]);
      userRooms[matchedUserId] = { roomName, matchedUserId: userId };

      console.log(`[MATCH SUCCESS] Room ${roomName} (caller=${callerId}, host=${hostId})`);
      res.json({ token, url: getLiveKitUrl(), roomName, matched: true, partnerId: matchedUserId });

    } catch (error) {
      console.error('Database Error in /api/match:', error);
      res.status(500).json({ error: 'Internal Server Error' });
    }
  } else {
    const waitingRoomName = `waiting-${userId}`;
    const token = generateToken(waitingRoomName, userId);
    res.json({ token, url: getLiveKitUrl(), roomName: waitingRoomName, matched: false, userId });
  }
});

app.get('/api/status/:userId', (req, res) => {
  const userId = req.params.userId;
  if (userRooms[userId]) {
    const { roomName, matchedUserId } = userRooms[userId];
    delete userRooms[userId];
    const token = generateToken(roomName, userId);
    console.log(`[POLLING] User ${userId} found a room!`);
    return res.json({ matched: true, token, roomName, url: getLiveKitUrl(), partnerId: matchedUserId });
  }
  res.json({ matched: false });
});

app.post('/api/cancel', (req, res) => {
  const { userId } = req.body;
  if (!userId) return res.status(400).json({ error: 'userId is required' });
  delete userRooms[userId];
  res.json({ success: cancelMatch(userId) });
});

app.post('/api/onboard', async (req, res) => {
  const { userId } = req.body;
  try {
    const { data: existingWallet } = await supabase.from('wallets').select('*').eq('user_id', userId).maybeSingle();
    if (existingWallet) {
      await supabase.from('wallets').update({ role: 'host', onboarding_status: 'pending' }).eq('user_id', userId);
    } else {
      await supabase.from('wallets').insert([{ user_id: userId, role: 'host', onboarding_status: 'pending', balance_coins: 0 }]);
    }
    res.json({ success: true });
  } catch (error) { res.status(500).json({ error: 'Failed' }); }
});

app.get('/api/admin/pending', async (req, res) => {
  const { data, error } = await supabase.from('wallets').select('user_id, updated_at').eq('role', 'host').eq('onboarding_status', 'pending');
  if (error) return res.status(500).json({ error: error.message });
  res.json({ hosts: data });
});

app.post('/api/admin/evaluate', async (req, res) => {
  const { hostId, adminId, status, notes } = req.body;
  try {
    await supabase.from('wallets').update({ onboarding_status: status, assigned_admin_id: adminId }).eq('user_id', hostId);
    await supabase.from('onboarding_evaluations').insert([{ host_id: hostId, admin_id: adminId, status: status, notes: notes || '' }]);
    res.json({ success: true });
  } catch (error) { res.status(500).json({ error: 'Failed' }); }
});

// ============================
// LEAVE - Only charge client (caller role must be 'user')
// ============================
app.post('/api/leave', async (req, res) => {
  const { roomName } = req.body;
  if (!roomName) return res.status(400).json({ error: 'roomName is required' });
  removeRoom(roomName);

  try {
    const { data: session } = await supabase.from('call_sessions').select('*').eq('room_name', roomName).eq('status', 'ongoing').maybeSingle();
    if (!session) return res.json({ success: true });

    const durationSeconds = Math.max(0, Math.floor((new Date().getTime() - new Date(session.start_time).getTime()) / 1000));
    const totalCost = Math.ceil((durationSeconds / 60) * session.rate_per_minute);

    // 🔹 تحقق من أن caller زبون (وليس مضيفة) - حماية ضد جلسات قديمة
    const { data: callerInfo } = await supabase.from('wallets').select('role').eq('user_id', session.caller_id).maybeSingle();
    const callerIsClient = callerInfo?.role !== 'host';

    if (totalCost > 0 && callerIsClient) {
      const { data: hostWalletData } = await supabase.from('wallets').select('commission_rate').eq('user_id', session.host_id).single();
      const hostRate = hostWalletData?.commission_rate || 0.45;
      const hostEarning = Math.floor(totalCost * hostRate);
      const platformFee = totalCost - hostEarning;

      await supabase.from('call_sessions').update({
        end_time: new Date().toISOString(),
        duration_seconds: durationSeconds,
        total_cost_coins: totalCost,
        platform_fee_coins: platformFee,
        host_earning_coins: hostEarning,
        status: 'completed'
      }).eq('id', session.id);

      const { data: callerWallet } = await supabase.from('wallets').select('balance_coins').eq('user_id', session.caller_id).single();
      if (callerWallet) {
        await supabase.from('wallets').update({ balance_coins: Math.max(0, callerWallet.balance_coins - totalCost) }).eq('user_id', session.caller_id);
        await supabase.from('ledger_entries').insert([{ wallet_id: session.caller_id, session_id: session.id, amount_coins: -totalCost, entry_type: 'call_charge' }]);
      }
      if (hostWalletData) {
        const { data: currentHostWallet } = await supabase.from('wallets').select('balance_coins, total_earned_coins').eq('user_id', session.host_id).single();
        if (currentHostWallet) {
          await supabase.from('wallets').update({
            balance_coins: currentHostWallet.balance_coins + hostEarning,
            total_earned_coins: (currentHostWallet.total_earned_coins || 0) + hostEarning
          }).eq('user_id', session.host_id);
          await supabase.from('ledger_entries').insert([{ wallet_id: session.host_id, session_id: session.id, amount_coins: hostEarning, entry_type: 'host_payout' }]);
        }
      }
    } else {
      // جلسة قديمة caller فيها مضيفة أو تكلفتها صفر: أغلق فقط دون خصم
      await supabase.from('call_sessions').update({
        end_time: new Date().toISOString(),
        duration_seconds: durationSeconds,
        status: 'completed'
      }).eq('id', session.id);
    }

    res.json({ success: true });
  } catch (error) { res.status(500).json({ error: 'Failed' }); }
});

app.post('/api/gift', async (req, res) => {
  const { roomName, giftId, costCoins, senderId } = req.body;
  if (!roomName || !giftId || !costCoins || !senderId) return res.status(400).json({ error: 'Missing fields' });

  try {
    const { data: session } = await supabase.from('call_sessions').select('caller_id, host_id').eq('room_name', roomName).eq('status', 'ongoing').maybeSingle();
    if (!session) return res.status(404).json({ error: 'No ongoing session' });

    const receiverId = session.caller_id === senderId ? session.host_id : session.caller_id;
    const { data: senderWallet } = await supabase.from('wallets').select('balance_coins, role').eq('user_id', senderId).single();
    if (!senderWallet || senderWallet.balance_coins < costCoins) return res.status(400).json({ error: 'Insufficient balance' });

    await supabase.from('wallets').update({ balance_coins: senderWallet.balance_coins - costCoins }).eq('user_id', senderId);
    await supabase.from('ledger_entries').insert([{ wallet_id: senderId, amount_coins: -costCoins, entry_type: 'gift_sent' }]);

    let { data: hostWalletData } = await supabase.from('wallets').select('balance_coins, total_earned_coins, commission_rate').eq('user_id', receiverId).maybeSingle();

    if (!hostWalletData) {
      const { data: newWallet } = await supabase.from('wallets').insert([{ user_id: receiverId, balance_coins: 0, total_earned_coins: 0, commission_rate: 0.45 }]).select().single();
      hostWalletData = newWallet;
    }

    if (hostWalletData) {
      const hostRate = hostWalletData.commission_rate || 0.45;
      const hostEarning = Math.floor(costCoins * hostRate);
      await supabase.from('wallets').update({
        balance_coins: hostWalletData.balance_coins + hostEarning,
        total_earned_coins: (hostWalletData.total_earned_coins || 0) + hostEarning
      }).eq('user_id', receiverId);
      await supabase.from('ledger_entries').insert([{ wallet_id: receiverId, amount_coins: hostEarning, entry_type: 'gift_received' }]);
    }

    await supabase.from('gift_transactions').insert([{ sender_id: senderId, receiver_id: receiverId, gift_id: giftId, cost_coins: costCoins }]);
    res.json({ success: true });
  } catch (error) { res.status(500).json({ error: 'Internal Server Error' }); }
});

// ============================
// MESSAGE SEND - Hosts send free
// ============================
app.post('/api/message/send', async (req, res) => {
  const { senderId, receiverId, content } = req.body;
  const messageCost = 5;

  if (!senderId || !receiverId || !content) return res.status(400).json({ error: 'Missing fields' });

  try {
    const { data: senderWalletFull } = await supabase
      .from('wallets')
      .select('role, balance_coins')
      .eq('user_id', senderId)
      .maybeSingle();

    if (!senderWalletFull) return res.status(404).json({ error: 'Sender wallet not found' });

    const senderIsHost = senderWalletFull.role === 'host';

    // 🔹 المضيفة ترسل مجانًا دون أي خصم
    if (senderIsHost) {
      const { error: insertError } = await supabase.from('messages').insert([{
        sender_id: senderId,
        receiver_id: receiverId,
        content: content
      }]);
      if (insertError) throw insertError;
      return res.json({ success: true, newBalance: senderWalletFull.balance_coins, free: true });
    }

    // زبون: خصم ودفع نسبة للمضيفة
    if (senderWalletFull.balance_coins < messageCost) {
      return res.status(400).json({ error: 'رصيدك غير كافٍ لإرسال رسالة (تكلفة الرسالة 5 عملات)' });
    }

    await supabase.from('wallets').update({ balance_coins: senderWalletFull.balance_coins - messageCost }).eq('user_id', senderId);
    await supabase.from('ledger_entries').insert([{ wallet_id: senderId, amount_coins: -messageCost, entry_type: 'message_charge' }]);

    const receiverEarning = Math.floor(messageCost * 0.8);
    const { data: receiverWallet } = await supabase
      .from('wallets')
      .select('balance_coins, total_earned_coins')
      .eq('user_id', receiverId)
      .maybeSingle();

    if (receiverWallet) {
      await supabase.from('wallets').update({
        balance_coins: receiverWallet.balance_coins + receiverEarning,
        total_earned_coins: (receiverWallet.total_earned_coins || 0) + receiverEarning
      }).eq('user_id', receiverId);
      await supabase.from('ledger_entries').insert([{ wallet_id: receiverId, amount_coins: receiverEarning, entry_type: 'message_earning' }]);
    }

    const { error: insertError } = await supabase.from('messages').insert([{
      sender_id: senderId,
      receiver_id: receiverId,
      content: content
    }]);
    if (insertError) throw insertError;

    res.json({ success: true, newBalance: senderWalletFull.balance_coins - messageCost });
  } catch (error) {
    console.error('Message Error:', error);
    res.status(500).json({ error: 'Failed to send message' });
  }
});

app.post('/api/topup', async (req, res) => {
  const { userId, amountUsd, coins } = req.body;
  if (!userId || !amountUsd || !coins) return res.status(400).json({ error: 'Missing fields' });

  try {
    const { data: wallet } = await supabase.from('wallets').select('balance_coins').eq('user_id', userId).single();
    if (!wallet) return res.status(404).json({ error: 'Wallet not found' });

    await supabase.from('wallets').update({ balance_coins: wallet.balance_coins + coins }).eq('user_id', userId);
    await supabase.from('ledger_entries').insert([{ wallet_id: userId, amount_coins: coins, entry_type: 'top_up' }]);
    await supabase.from('topup_transactions').insert([{ user_id: userId, amount_usd: amountUsd, coins_added: coins }]);

    res.json({ success: true, message: 'تم شحن الرصيد بنجاح!' });
  } catch (error) {
    res.status(500).json({ error: 'Failed to topup' });
  }
});

app.post('/api/admin/evaluate-levels', async (req, res) => {
  try {
    const { data: hosts } = await supabase.from('wallets').select('user_id, total_earned_coins').eq('role', 'host');
    if (!hosts) return res.status(404).json({ error: 'No hosts found' });

    const { data: sessions } = await supabase.from('call_sessions').select('host_id, duration_seconds').eq('status', 'completed');

    let updatedCount = 0;

    for (const host of hosts) {
      const hostSessions = sessions?.filter(s => s.host_id === host.user_id) || [];
      const totalSeconds = hostSessions.reduce((sum, s) => sum + (s.duration_seconds || 0), 0);
      const totalHours = totalSeconds / 3600;
      const earned = host.total_earned_coins || 0;

      let newLevel = 1;
      let newRate = 0.45;

      if (earned >= 50000 && totalHours >= 30) {
        newLevel = 4; newRate = 0.55;
      } else if (earned >= 20000 && totalHours >= 10) {
        newLevel = 3; newRate = 0.50;
      } else if (earned >= 5000 && totalHours >= 2) {
        newLevel = 2; newRate = 0.48;
      }

      await supabase.from('wallets').update({ level: newLevel, commission_rate: newRate }).eq('user_id', host.user_id);
      updatedCount++;
    }

    res.json({ success: true, message: `تم تقييم ${updatedCount} مضيفة وتحديث مستوياتهن.` });
  } catch (error) {
    console.error('Evaluate Levels Error:', error);
    res.status(500).json({ error: 'Failed to evaluate levels' });
  }
});

app.get('/api/admin/financials', async (req, res) => {
  try {
    const { data: wallets } = await supabase.from('wallets').select('balance_coins, total_earned_coins, role');
    const totalWalletBalance = wallets?.reduce((sum, w) => sum + w.balance_coins, 0) || 0;
    const totalHostEarnings = wallets?.filter(w => w.role === 'host').reduce((sum, w) => sum + w.total_earned_coins, 0) || 0;

    const { data: calls } = await supabase.from('call_sessions').select('platform_fee_coins');
    const callPlatformRevenue = calls?.reduce((sum, c) => sum + (c.platform_fee_coins || 0), 0) || 0;

    const { data: ledgerGifts } = await supabase.from('ledger_entries').select('amount_coins, entry_type').in('entry_type', ['gift_sent', 'gift_received']);
    const giftSentTotal = ledgerGifts?.filter(l => l.entry_type === 'gift_sent').reduce((sum, l) => sum + Math.abs(l.amount_coins), 0) || 0;
    const giftReceivedTotal = ledgerGifts?.filter(l => l.entry_type === 'gift_received').reduce((sum, l) => sum + l.amount_coins, 0) || 0;
    const giftPlatformRevenue = giftSentTotal - giftReceivedTotal;

    const { data: ledgerMessages } = await supabase.from('ledger_entries').select('amount_coins, entry_type').in('entry_type', ['message_charge', 'message_earning']);
    const msgSentTotal = ledgerMessages?.filter(l => l.entry_type === 'message_charge').reduce((sum, l) => sum + Math.abs(l.amount_coins), 0) || 0;
    const msgReceivedTotal = ledgerMessages?.filter(l => l.entry_type === 'message_earning').reduce((sum, l) => sum + l.amount_coins, 0) || 0;
    const msgPlatformRevenue = msgSentTotal - msgReceivedTotal;

    const { data: topups } = await supabase.from('topup_transactions').select('amount_usd');
    const totalTopupUsd = topups?.reduce((sum, t) => sum + t.amount_usd, 0) || 0;

    const totalPlatformRevenue = callPlatformRevenue + giftPlatformRevenue + msgPlatformRevenue;

    res.json({
      totalWalletBalance,
      totalHostEarnings,
      totalPlatformRevenue,
      totalTopupUsd,
      callPlatformRevenue,
      giftPlatformRevenue,
      msgPlatformRevenue
    });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch financials' });
  }
});

app.get('/health', (req, res) => res.json({ status: 'ok' }));

// ============================
// 404 & Error handlers (JSON)
// ============================
app.use((req, res) => {
  res.status(404).json({ error: 'Not found' });
});

app.use((err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
  console.error('Unhandled error:', err);
  if (res.headersSent) return next(err);
  res.status(500).json({ error: err?.message || 'Internal server error' });
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(`Server running on http://0.0.0.0:${PORT}`);
});