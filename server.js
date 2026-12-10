const express = require('express');
const http = require('http');
const crypto = require('crypto');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: false } });
const PORT = Number(process.env.PORT || 3000);
const HOST_PASSWORD = process.env.HOST_PASSWORD || '';
const rooms = new Map();
const sessions = new Map();

app.use(express.json());
app.use(express.static('public'));
app.get('/health', (_req, res) => res.json({ ok: true, service: 'NK Live Studio experimental' }));
app.post('/api/room', (req, res) => {
  if (!HOST_PASSWORD || req.body.password !== HOST_PASSWORD) return res.status(401).json({ error: 'Invalid host password' });
  const token = crypto.randomBytes(18).toString('hex');
  rooms.set(token, { token, hostId: null, guestId: null, approved: false, createdAt: Date.now() });
  res.json({ token, joinUrl: `${req.protocol}://${req.get('host')}/join.html?token=${token}` });
});

io.on('connection', socket => {
  socket.on('host:enter', ({ token, password } = {}, cb = () => {}) => {
    if (!HOST_PASSWORD || password !== HOST_PASSWORD) return cb({ ok: false, error: 'ভুল হোস্ট পাসওয়ার্ড' });
    let room = token && rooms.get(token);
    if (!room) {
      token = crypto.randomBytes(18).toString('hex');
      room = { token, hostId: null, guestId: null, approved: false, createdAt: Date.now() };
      rooms.set(token, room);
    }
    room.hostId = socket.id;
    socket.data.role = 'host'; socket.data.token = token;
    socket.join(token);
    cb({ ok: true, token });
  });
  socket.on('guest:request', ({ token, name, location } = {}, cb = () => {}) => {
    const room = rooms.get(token);
    if (!room || !room.hostId) return cb({ ok: false, error: 'স্টুডিও এখনো চালু নেই' });
    room.guestId = socket.id; room.approved = false;
    socket.data.role = 'guest'; socket.data.token = token;
    socket.join(token);
    io.to(room.hostId).emit('guest:waiting', { id: socket.id, name: String(name || 'প্রতিনিধি').slice(0, 60), location: String(location || '').slice(0, 80) });
    cb({ ok: true, status: 'waiting' });
  });
  socket.on('host:decision', ({ guestId, approve } = {}) => {
    const room = rooms.get(socket.data.token);
    if (!room || socket.data.role !== 'host' || room.hostId !== socket.id || room.guestId !== guestId) return;
    room.approved = !!approve;
    io.to(guestId).emit(approve ? 'guest:approved' : 'guest:rejected');
    if (approve) io.to(guestId).emit('rtc:ready', { hostId: socket.id });
  });
  for (const event of ['rtc:offer', 'rtc:answer', 'rtc:ice']) {
    socket.on(event, data => {
      const room = rooms.get(socket.data.token);
      if (!room || !room.approved) return;
      const target = socket.data.role === 'host' ? room.guestId : room.hostId;
      if (target) io.to(target).emit(event, { ...data, from: socket.id });
    });
  }
  socket.on('host:disconnectGuest', () => {
    const room = rooms.get(socket.data.token);
    if (!room || room.hostId !== socket.id) return;
    if (room.guestId) io.to(room.guestId).emit('guest:disconnected');
    room.guestId = null; room.approved = false;
  });
  socket.on('disconnect', () => {
    const token = socket.data.token, room = rooms.get(token);
    if (!room) return;
    if (room.hostId === socket.id) {
      if (room.guestId) io.to(room.guestId).emit('studio:closed');
      rooms.delete(token);
    } else if (room.guestId === socket.id) {
      room.guestId = null; room.approved = false;
      if (room.hostId) io.to(room.hostId).emit('guest:left');
    }
  });
});

server.listen(PORT, '0.0.0.0', () => console.log(`NK Live Studio listening on ${PORT}`));
