NK LIVE STUDIO — DUAL STREAM EXPERIMENTAL V1
ব্র্যান্ড: নাটোরের কন্ঠসর | সত্যের সাথে, নাটোরের কন্ঠসর

গুরুত্বপূর্ণ অবস্থা
- এটি একটি পরীক্ষামূলক starter package; production-ready বা end-to-end tested নয়।
- GitHub-এ কোড রাখলেই লাইভ সিস্টেম চালু হয় না। Docker চালাতে পারে এমন সার্ভার, পাবলিক HTTPS domain, firewall/UDP access এবং যথেষ্ট upload bandwidth দরকার।
- Netlify static hosting এই Node.js + MediaMTX + FFmpeg সার্ভার চালাতে পারে না।
- শুধু মোবাইল ফোন দিয়ে GitHub-এ ফাইল আপলোড করা যায়; কিন্তু এই পুরো সার্ভার নির্ভরযোগ্যভাবে চালাতে সাধারণত আলাদা cloud server প্রয়োজন। Free server-এ দীর্ঘ লাইভ, UDP, CPU ও bandwidth নিশ্চিত নয়।

বর্তমান ফিচার
1. Host panel: password-protected host entry, private guest link generation, guest approval/rejection/disconnect.
2. Reporter page: name/location, camera/mic permission, join request; host controls দেখায় না।
3. Socket.IO signaling + browser WebRTC video connection (STUN only).
4. MediaMTX + FFmpeg relay configuration: একটি RTSP input থেকে Facebook ও YouTube RTMP output-এর চেষ্টা।

এখনো অসম্পূর্ণ / সীমাবদ্ধতা
- Host browser থেকে incoming reporter stream MediaMTX WHIP-এ publish করার bridge এই V1-এ যুক্ত হয়নি। ফলে dual-stream relay কনফিগারেশন থাকলেও reporter video এখনো Facebook/YouTube-এ পৌঁছায় না।
- লোগো, টিকার, lower-third outgoing stream-এ burn-in করা হয়নি; SVG ফাইল শুধু package-এ রাখা হয়েছে।
- TURN server নেই; STUN-only WebRTC অনেক mobile network/NAT-এ ব্যর্থ হতে পারে।
- HTTPS reverse proxy/domain/ICE public host configuration এবং codec compatibility tuning প্রয়োজন।
- এক সময়ে একটি reporter/room-এর জন্য prototype; robust authentication, rate limiting, persistence, monitoring নেই।

GitHub-এ আপলোড
- ZIP extract করে ভেতরের সব ফাইল ও folder repository root-এ upload করুন।
- .env.example নিরাপদ template; বাস্তব .env কখনো GitHub-এ upload করবেন না।
- Facebook/YouTube stream key, password বা private credentials কখনো GitHub, chat বা reporter link-এ দেবেন না।

Docker server-এ চালানোর প্রাথমিক ধাপ
1. এই repository server-এ clone করুন।
2. cp .env.example .env
3. .env-এ শক্তিশালী HOST_PASSWORD এবং server-side FB_STREAM_URL / YT_STREAM_URL বসান।
4. docker compose up -d --build
5. HTTPS reverse proxy ও firewall configure করুন। Ports 3000 (app behind proxy), 8554 (RTSP internal preferred), 8889 (WHIP/WebRTC), 8189/UDP (WebRTC media) বিবেচনা করতে হবে। Publicly RTSP/API খুলে রাখবেন না।

নিরাপত্তা
- Stream key অত্যন্ত গোপন; .env কেবল সার্ভারে থাকবে।
- HOST_PASSWORD public repository-তে লিখবেন না; .env.example-এ placeholder মাত্র।
- এই prototype বাস্তব সংবাদ সম্প্রচারে ব্যবহারের আগে নিরাপত্তা, privacy, audio/video delay, reconnect, multiple devices ও dual output সম্পূর্ণ পরীক্ষা করা আবশ্যক।
