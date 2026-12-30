"""Máy đọc tiếng Việt cho màn hình ấp (Piper, chạy hoàn toàn trên máy chủ của dự án, không gửi chữ ra ngoài).

Dùng khi màn hình không có giọng tiếng Việt cài sẵn (ví dụ màn hình Android không có dịch vụ lời nói của Google).
API của dự án gọi vào đây, mạng nội bộ Docker, không mở ra Internet:
    POST /doc   thân JSON {"van_ban": "...", "toc_do": 1.0}  -> audio/wav (22 050 Hz, 16 bit, một kênh)
    GET  /khoe                                             -> {"ok": true, "giong": "..."}
Âm thanh đã đọc được lưu đệm theo mã băm của chữ (thư mục DEM, tối đa DEM_TOI_DA_MB) nên tin đọc lại không phải dựng lại.
"""
from __future__ import annotations

import hashlib
import io
import json
import os
import re
import threading
import wave
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from piper_tts import PiperVoice, SynthesisConfig

GIONG = os.environ.get("GIONG", "/giong/vi_VN-vais1000-medium.onnx")
DEM = Path(os.environ.get("DEM", "/dem"))
DEM_TOI_DA_MB = int(os.environ.get("DEM_TOI_DA_MB", "500"))
DAI_TOI_DA = 3000  # ký tự mỗi lần gọi (màn hình chia bài dài thành đoạn ngắn hơn)

giong = PiperVoice.load(GIONG)
khoa_dung = threading.Lock()  # onnxruntime một phiên: đọc lần lượt cho ổn định trên máy chủ ít lõi


# ---------------- Chuẩn hóa chữ để đọc tự nhiên ----------------
_SO = ["không", "một", "hai", "ba", "bốn", "năm", "sáu", "bảy", "tám", "chín"]


def doc_so_nho(n: int) -> str:
    """Đọc số 0–999 kiểu miền Nam đơn giản (đủ cho giờ, ngày, tháng, số nhà)."""
    if n < 10:
        return _SO[n]
    if n < 100:
        ch, dv = divmod(n, 10)
        dau = "mười" if ch == 1 else _SO[ch] + " mươi"
        if dv == 0:
            return dau
        if dv == 1 and ch > 1:
            return dau + " mốt"
        if dv == 5:
            return dau + " lăm"
        if dv == 4 and ch > 1:
            return dau + " tư"
        return dau + " " + _SO[dv]
    tr, du = divmod(n, 100)
    if du == 0:
        return _SO[tr] + " trăm"
    if du < 10:
        return _SO[tr] + " trăm lẻ " + _SO[du]
    return _SO[tr] + " trăm " + doc_so_nho(du)


def chuan_hoa(s: str) -> str:
    s = re.sub(r"\s+", " ", s).strip()
    # 07:30 / 7h30 -> bảy giờ ba mươi
    s = re.sub(r"\b(\d{1,2})[:h](\d{2})\b",
               lambda m: f"{doc_so_nho(int(m.group(1)))} giờ" + ("" if int(m.group(2)) == 0 else f" {doc_so_nho(int(m.group(2)))} phút"), s)
    s = re.sub(r"\b(\d{1,2})h\b", lambda m: f"{doc_so_nho(int(m.group(1)))} giờ", s)
    # 30/12/2026, 30/12 -> ngày ba mươi tháng mười hai năm 2026
    s = re.sub(r"(?:\b[Nn]gày )?\b(\d{1,2})/(\d{1,2})/(\d{4})\b",
               lambda m: f"ngày {doc_so_nho(int(m.group(1)))} tháng {doc_so_nho(int(m.group(2)))} năm {m.group(3)}", s)
    s = re.sub(r"(?:\b[Nn]gày )?\b(\d{1,2})/(\d{1,2})\b",
               lambda m: f"ngày {doc_so_nho(int(m.group(1)))} tháng {doc_so_nho(int(m.group(2)))}", s)
    # Số nhỏ đứng riêng (không phải số thập phân, số điện thoại): đọc thành chữ.
    s = re.sub(r"(?<![\d.,])\b(\d{1,3})\b(?![.,]\d)", lambda m: doc_so_nho(int(m.group(1))), s)
    for a, b in (("UBND", "Ủy ban nhân dân"), ("HĐND", "Hội đồng nhân dân"), ("MTTQ", "Mặt trận Tổ quốc"),
                 ("OCOP", "Ô cốp"), ("TP.", "thành phố"), ("&", " và ")):
        s = s.replace(a, b)
    return s


# ---------------- Lưu đệm ----------------
def _don_dem() -> None:
    tep = sorted(DEM.glob("*.wav"), key=lambda p: p.stat().st_atime)
    tong = sum(p.stat().st_size for p in tep)
    while tep and tong > DEM_TOI_DA_MB * 1_048_576:
        p = tep.pop(0)
        tong -= p.stat().st_size
        p.unlink(missing_ok=True)


def doc(van_ban: str, toc_do: float) -> bytes:
    chu = chuan_hoa(van_ban)
    ma = hashlib.sha256(f"{GIONG}|{toc_do:.2f}|{chu}".encode()).hexdigest()
    tep = DEM / f"{ma}.wav"
    if tep.exists():
        os.utime(tep)
        return tep.read_bytes()
    buf = io.BytesIO()
    with khoa_dung, wave.open(buf, "wb") as w:
        giong.synthesize_wav(chu, w, SynthesisConfig(length_scale=1.0 / toc_do, sentence_silence=0.25))
    du = buf.getvalue()
    try:
        DEM.mkdir(parents=True, exist_ok=True)
        tam = tep.with_suffix(".tam")
        tam.write_bytes(du)
        tam.replace(tep)
        _don_dem()
    except OSError:
        pass  # đầy đĩa hay chỉ đọc: vẫn trả âm thanh, chỉ không lưu đệm
    return du


class XuLy(BaseHTTPRequestHandler):
    server_version = "may-doc"

    def _tra(self, ma: int, than: bytes, kieu: str) -> None:
        self.send_response(ma)
        self.send_header("Content-Type", kieu)
        self.send_header("Content-Length", str(len(than)))
        self.end_headers()
        self.wfile.write(than)

    def _loi(self, ma: int, thong_bao: str) -> None:
        self._tra(ma, json.dumps({"loi": thong_bao}, ensure_ascii=False).encode(), "application/json; charset=utf-8")

    def do_GET(self) -> None:  # noqa: N802
        if self.path == "/khoe":
            self._tra(200, json.dumps({"ok": True, "giong": Path(GIONG).stem}).encode(), "application/json")
        else:
            self._loi(404, "khong_co")

    def do_POST(self) -> None:  # noqa: N802
        if self.path != "/doc":
            return self._loi(404, "khong_co")
        try:
            dai = int(self.headers.get("Content-Length", "0"))
            if dai <= 0 or dai > 64_000:
                return self._loi(413, "qua_dai")
            j = json.loads(self.rfile.read(dai))
            van_ban = str(j.get("van_ban", "")).strip()
            toc_do = min(1.5, max(0.7, float(j.get("toc_do", 1.0))))
        except (ValueError, TypeError):
            return self._loi(400, "sai_du_lieu")
        if not van_ban or len(van_ban) > DAI_TOI_DA:
            return self._loi(400, "sai_do_dai")
        try:
            self._tra(200, doc(van_ban, toc_do), "audio/wav")
        except Exception as e:  # noqa: BLE001
            self.log_error("loi doc: %r", e)
            self._loi(500, "loi_doc")

    def log_message(self, fmt: str, *args) -> None:  # chỉ ghi dòng lỗi, không ghi nội dung chữ
        if args and str(args[1] if len(args) > 1 else "").startswith(("4", "5")):
            super().log_message(fmt, *args)


if __name__ == "__main__":
    ThreadingHTTPServer(("0.0.0.0", int(os.environ.get("CONG", "5100"))), XuLy).serve_forever()
