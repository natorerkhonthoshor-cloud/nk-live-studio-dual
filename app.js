const socket = io();
const $ = id => document.getElementById(id);
let token = null, guestId = null, pc = null;
const ice = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] };
function status(t){ $('status').textContent=t; }
$('start').onclick = () => {
  const password = $('password').value;
  socket.emit('host:enter', { password }, async result => {
    if (!result.ok) return status(result.error || 'প্রবেশ করা যায়নি');
    token = result.token;
    const url = `${location.origin}/join.html?token=${token}`;
    $('joinLink').value = url; status('স্টুডিও চালু। প্রতিনিধিকে ব্যক্তিগত লিংক পাঠান।');
  });
};
socket.on('guest:waiting', guest => { guestId=guest.id; $('guestInfo').textContent=`${guest.name} — ${guest.location || 'স্থান উল্লেখ নেই'} যোগদানের অনুমতি চাইছেন।`; $('approve').disabled=false; $('reject').disabled=false; });
$('approve').onclick = () => socket.emit('host:decision',{guestId,approve:true});
$('reject').onclick = () => { socket.emit('host:decision',{guestId,approve:false}); guestId=null; $('approve').disabled=true; $('reject').disabled=true; };
$('disconnect').onclick = () => { socket.emit('host:disconnectGuest'); if(pc)pc.close(); pc=null; $('guestVideo').srcObject=null; guestId=null; $('disconnect').disabled=true; status('প্রতিনিধির সংযোগ বিচ্ছিন্ন করা হয়েছে।'); };
$('copy').onclick = async () => { if(!$('joinLink').value)return status('আগে স্টুডিও চালু করুন।'); try{await navigator.clipboard.writeText($('joinLink').value);status('লিংক কপি হয়েছে।')}catch{status('লিংকটি চেপে ধরে কপি করুন।')} };
socket.on('rtc:offer', async data => {
  if(!guestId || data.from!==guestId)return;
  pc = new RTCPeerConnection(ice);
  pc.onicecandidate = e => { if(e.candidate) socket.emit('rtc:ice',{candidate:e.candidate}); };
  pc.ontrack = e => { $('guestVideo').srcObject=e.streams[0]; $('disconnect').disabled=false; status('প্রতিনিধির ভিডিও সংযুক্ত হয়েছে।'); };
  await pc.setRemoteDescription(data.description);
  const answer = await pc.createAnswer(); await pc.setLocalDescription(answer);
  socket.emit('rtc:answer',{description:pc.localDescription});
});
socket.on('rtc:ice', async data => { if(pc && data.candidate) try{await pc.addIceCandidate(data.candidate)}catch(e){console.warn(e)} });
socket.on('guest:left',()=>{status('প্রতিনিধি সংযোগ বিচ্ছিন্ন করেছেন।');$('guestVideo').srcObject=null;$('disconnect').disabled=true;if(pc)pc.close();pc=null;});
socket.on('guest:rejected',()=>status('অনুরোধ বাতিল করা হয়েছে।'));
