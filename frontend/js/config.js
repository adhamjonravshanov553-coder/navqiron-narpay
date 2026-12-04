// Backend manzili.
// Kompyuteringizda (localhost) API http://localhost:5000 da ishlaydi.
// Serverda esa nginx /api ni ōsha domenning ōzidan uzatadi, shuning uchun manzil bōsh ("") — hech narsani ōzgartirish shart emas.
const isLocal = ["localhost", "127.0.0.1"].includes(location.hostname);
window.API_BASE = isLocal ? "http://localhost:5000" : "";
