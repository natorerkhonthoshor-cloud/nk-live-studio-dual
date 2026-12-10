
const express = require('express');
const http = require('http');
const crypto = require('crypto');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);

const io = new Server(server, {
  cors: { origin: false },
  maxHttpBufferSize: 1e6
});

const PORT = Number(process.env.PORT || 3000);
const HOST_PASSWORD = String(process.env.HOST_PASSWORD || '').trim();

const rooms = new Map();

app.use(express.json({ limit: '20kb' }));
app.use(express.static('public'));

function checkPassword(input) {
  if (!HOST_PASSWORD || typeof input !== 'string') return false;

  const supplied = input.trim();
  const expectedBuffer = Buffer.from(HOST_PASSWORD);
  const suppliedBuffer = Buffer.from(supplied);

  if (expectedBuffer.length !== suppliedBuffer.length) return false;

  return crypto.timingSafeEqual(expectedBuffer, suppliedBuffer);
}

function createRoom() {
  const token = crypto.randomBytes(24).toString('hex');

  const room = {
    token,
    hostId: null,
    guestId: null,
    approved: false,
    createdAt: Date.now()
  };

  rooms.set(token, room);
  return room;
}

app.get('/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'NK Live Studio',
    passwordConfigured: Boolean(HOST_PASSWORD)
  });
});

app.post('/api/room', (req, res) => {
  const password = req.body?.password ?? req.body?.hostPassword;

  if (!HOST_PASSWORD) {
    return res.status(503).json({
      error: 'HOST_PASSWORD সেট করা হয়নি'
    });
  }

  if (!checkPassword(password)) {
    return res.status(401).json({
      error: 'হোস্ট পাসওয়ার্ড ভুল'
    });
  }

  const room = createRoom();

  res.json({
    ok: true,
    token: room.token,
    joinUrl: `${req.protocol}://${req.get('host')}/join.html?token=${room.token}`
  });
});

io.on('connection', socket => {

  // HOST LOGIN
  socket.on('host:enter', (data = {}, cb = () => {}) => {
    const password = data.password ?? data.hostPassword;

    if (!HOST_PASSWORD) {
      return cb({
        ok: false,
        error: 'HOST_PASSWORD সেট করা হয়নি'
      });
    }

    if (!checkPassword(password)) {
      return cb({
        ok: false,
        error: 'ভুল হোস্ট পাসওয়ার্ড'
      });
    }

    let room = data.token ? rooms.get(data.token) : null;

    if (data.token && !room) {
      return cb({
        ok: false,
        error: 'স্টুডিও লিংকটি সঠিক নয়। নতুন লিংক তৈরি করুন।'
      });
    }

    if (!room) room = createRoom();

    if (room.hostId && room.hostId !== socket.id) {
      return cb({
        ok: false,
        error: 'এই স্টুডিওতে ইতিমধ্যে হোস্ট যুক্ত আছেন'
      });
    }

    room.hostId = socket.id;

    socket.data.role = 'host';
    socket.data.token = room.token;
    socket.join(room.token);

    cb({
      ok: true,
      token: room.token
    });
  });

  // GUEST REQUEST
  socket.on('guest:request', (data = {}, cb = () => {}) => {
    const token = String(data.token || '');
    const room = rooms.get(token);

    if (!room || !room.hostId) {
      return cb({
        ok: false,
        error: 'স্টুডিও এখনো চালু নেই'
      });
    }

    if (room.guestId && room.guestId !== socket.id) {
      io.to(room.guestId).emit('guest:disconnected');
      const oldGuest = io.sockets.sockets.get(room.guestId);
      if (oldGuest) {
        oldGuest.leave(token);
        oldGuest.data.token = null;
        oldGuest.data.role = null;
      }
    }

    room.guestId = socket.id;
    room.approved = false;

    socket.data.role = 'guest';
    socket.data.token = token;
    socket.join(token);

    io.to(room.hostId).emit('guest:waiting', {
      id: socket.id,
      name: String(data.name || 'প্রতিনিধি').slice(0, 60),
      location: String(data.location || '').slice(0, 80)
    });

    cb({
      ok: true,
      status: 'waiting'
    });
  });

  // HOST APPROVES OR REJECTS GUEST
  socket.on('host:decision', (data = {}) => {
    const room = rooms.get(socket.data.token);

    if (
      !room ||
      socket.data.role !== 'host' ||
      room.hostId !== socket.id ||
      room.guestId !== data.guestId
    ) return;

    room.approved = Boolean(data.approve);

    io.to(room.guestId).emit(
      room.approved ? 'guest:approved' : 'guest:rejected'
    );

    if (room.approved) {
      io.to(room.guestId).emit('rtc:ready', {
        hostId: socket.id
      });
    }
  });

  // WEBRTC SIGNALING
  for (const event of ['rtc:offer', 'rtc:answer', 'rtc:ice']) {
    socket.on(event, data => {
      const room = rooms.get(socket.data.token);

      if (!room || !room.approved) return;

      const isHost =
        socket.data.role === 'host' &&
        room.hostId === socket.id;

      const isGuest =
        socket.data.role === 'guest' &&
        room.guestId === socket.id;

      if (!isHost && !isGuest) return;

      const target = isHost ? room.guestId : room.hostId;

      if (target) {
        io.to(target).emit(event, {
          ...data,
          from: socket.id
        });
      }
    });
  }

  // HOST DISCONNECTS GUEST
  socket.on('host:disconnectGuest', () => {
    const room = rooms.get(socket.data.token);

    if (
      !room ||
      socket.data.role !== 'host' ||
      room.hostId !== socket.id
    ) return;

    if (room.guestId) {
      io.to(room.guestId).emit('guest:disconnected');

      const guest = io.sockets.sockets.get(room.guestId);
      if (guest) {
        guest.leave(room.token);
        guest.data.token = null;
        guest.data.role = null;
      }
    }

    room.guestId = null;
    room.approved = false;
  });

  // SOCKET DISCONNECT
  socket.on('disconnect', () => {
    const token = socket.data.token;
    const room = rooms.get(token);

    if (!room) return;

    if (room.hostId === socket.id) {
      if (room.guestId) {
        io.to(room.guestId).emit('studio:closed');
      }

      rooms.delete(token);
    } else if (room.guestId === socket.id) {
      room.guestId = null;
      room.approved = false;

      if (room.hostId) {
        io.to(room.hostId).emit('guest:left');
      }
    }
  });
});

// CLEAN UP UNUSED ROOMS
setInterval(() => {
  const now = Date.now();

  for (const [token, room] of rooms) {
    if (!room.hostId && now - room.createdAt > 30 * 60 * 1000) {
      rooms.delete(token);
    }
  }
}, 5 * 60 * 1000);

server.listen(PORT, '0.0.0.0', () => {
  console.log(`NK Live Studio listening on ${PORT}`);
  console.log(
    `HOST_PASSWORD configured: ${HOST_PASSWORD ? 'YES' : 'NO'}`
  );
});
