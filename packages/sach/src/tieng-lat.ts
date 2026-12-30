/** Tiếng giấy lật: tạo bằng WebAudio (tiếng xào xạc ngắn), không cần tệp âm thanh, không cần mạng. */
let ac: AudioContext | null = null;
let dem: AudioBuffer | null = null;

export function phatTiengLat(amLuong = 1) {
  try {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    ac ??= new AC();
    if (ac.state === 'suspended') void ac.resume();
    if (!dem) {
      const dai = 0.32;
      const n = Math.floor(ac.sampleRate * dai);
      dem = ac.createBuffer(1, n, ac.sampleRate);
      const d = dem.getChannelData(0);
      for (let i = 0; i < n; i++) {
        const t = i / n;
        d[i] = (Math.random() * 2 - 1) * Math.pow(Math.sin(Math.PI * t), 1.6) * (0.6 + 0.4 * Math.sin(t * 40));
      }
    }
    const src = ac.createBufferSource();
    src.buffer = dem;
    const loc = ac.createBiquadFilter();
    loc.type = 'bandpass'; loc.frequency.value = 2400; loc.Q.value = 0.7;
    const g = ac.createGain();
    g.gain.value = 0.18 * Math.max(0, Math.min(1, amLuong));
    src.connect(loc).connect(g).connect(ac.destination);
    src.start();
  } catch { /* máy không có âm thanh: vẫn lật bình thường */ }
}
