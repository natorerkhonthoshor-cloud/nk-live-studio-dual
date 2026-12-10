const socket=io(); const $=id=>document.getElementById(id); const token=new URLSearchParams(location.search).get('token'); let stream=null, pc=null;
function status(t){$('status').textContent=t;}
const ice={iceServers:[{urls:'stun:stun.l.google.com:19302'}]};
$('join').onclick=async()=>{
 if(!token)return status('লিংকটি সঠিক নয়।');
 try{stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:'user'},audio:true});$('selfVideo').srcObject=stream;}
 catch(e){return status('ক্যামেরা/মাইক্রোফোন অনুমতি দিন এবং HTTPS-এ খুলুন।');}
 socket.emit('guest:request',{token,name:$('name').value,location:$('location').value},r=>{if(!r.ok)status(r.error);else status('অনুরোধ পাঠানো হয়েছে। হোস্টের অনুমতির অপেক্ষা করুন।');});
};
socket.on('guest:approved',async()=>{status('অনুমতি পাওয়া গেছে। সংযোগ তৈরি হচ্ছে…');pc=new RTCPeerConnection(ice);stream.getTracks().forEach(t=>pc.addTrack(t,stream));pc.onicecandidate=e=>{if(e.candidate)socket.emit('rtc:ice',{candidate:e.candidate});};const offer=await pc.createOffer();await pc.setLocalDescription(offer);socket.emit('rtc:offer',{description:pc.localDescription});status('হোস্টের সঙ্গে সংযোগের চেষ্টা চলছে…');});
socket.on('rtc:answer',async d=>{if(pc&&d.description)await pc.setRemoteDescription(d.description)});
socket.on('rtc:ice',async d=>{if(pc&&d.candidate)try{await pc.addIceCandidate(d.candidate)}catch(e){console.warn(e)}});
socket.on('guest:rejected',()=>status('হোস্ট আপনার অনুরোধ গ্রহণ করেননি।'));
socket.on('guest:disconnected',()=>{status('হোস্ট সংযোগ বিচ্ছিন্ন করেছেন।');if(pc)pc.close();if(stream)stream.getTracks().forEach(t=>t.stop());});
socket.on('studio:closed',()=>status('স্টুডিও বন্ধ হয়েছে।'));
