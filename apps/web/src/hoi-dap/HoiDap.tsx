import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { api } from '../api';
import { Lien } from '../dinh-tuyen';
import { BieuTuong } from '../thanh-phan';
import { coTheDoc, docTo, dungDoc } from '../tien-ich';
import { DauTrang } from '../dien-thoai/CacTrang';
import { batDauNghe, cachNghe, coTheNghe, LOI_NGHE, type CachNghe, type PhienNghe } from './nghe';
import { chonBanNghe, GOI_Y, traLoi, type DuLieuHoi, type TraLoi } from './tra-loi';

type TrangThai = 'cho' | 'nghe' | 'nghi' | 'doc';
const KHOA_AP = 'apvhs.ap';

async function taiDuLieu(): Promise<DuLieuHoi> {
  const [noiDung, dsDiem, sanPham, dsAp] = await Promise.all([api.noiDung({ so_luong: 50 }), api.diem(), api.sanPham(), api.dsAp()]);
  // Danh sách điểm trên bản đồ không kèm giờ mở cửa theo ngày, địa chỉ, đường vào: lấy chi tiết từng điểm (lỗi thì giữ bản rút gọn).
  const diem = await Promise.all(dsDiem.slice(0, 80).map((d) => api.motDiem(d.id).then((ct) => ({ ...d, ...ct }), () => d)));
  // Giới thiệu từng ấp để trả lời "ấp Tân Hưng có gì": ấp nào lỗi thì dùng tên, không chặn cả trang.
  const ap = await Promise.all(dsAp.map((a) => api.ap(a.ma).catch(() => a)));
  let apChon: string | null = null;
  try { apChon = localStorage.getItem(KHOA_AP); } catch { /* chế độ riêng tư */ }
  return { noiDung, diem, sanPham, ap, apChon };
}

/** Trang thử "Hỏi bằng giọng nói" trên điện thoại: chạm để nói, máy tìm trong nội dung của xã rồi đọc câu trả lời. */
export function TrangHoiDap({ q }: { q: string }) {
  const [du, setDu] = useState<DuLieuHoi | null>(null);
  const [loiTai, setLoiTai] = useState<string | null>(null);
  const [tt, setTt] = useState<TrangThai>('cho');
  const [tam, setTam] = useState('');
  const [cau, setCau] = useState('');
  const [tl, setTl] = useState<TraLoi | null>(null);
  const [loi, setLoi] = useState<string | null>(null);
  const [go, setGo] = useState('');
  const [cach, setCach] = useState<CachNghe | null>(null);
  const phien = useRef<PhienNghe | null>(null);
  const tamRef = useRef('');
  const duRef = useRef<DuLieuHoi | null>(null);
  const daMoGiong = useRef(false);
  const nghe = useMemo(coTheNghe, []);
  const doc = useMemo(coTheDoc, []);

  useEffect(() => {
    taiDuLieu().then((d) => { duRef.current = d; setDu(d); }, (e: Error) => setLoiTai(e.message || 'Không tải được nội dung'));
    cachNghe().then(setCach);
    return () => { phien.current?.huy(); dungDoc(); };
  }, []);
  // Câu hỏi gửi kèm đường dẫn (/hoi?q=...), ví dụ từ ô tìm kiếm: trả lời ngay khi có dữ liệu, không tự đọc to.
  useEffect(() => { if (du && q) hoi(q, false); }, [du]); // eslint-disable-line react-hooks/exhaustive-deps

  function hoi(c: string, docLen = true) {
    const d = duRef.current;
    if (!d) return;
    setCau(c); setTam(''); setLoi(null);
    const kq = traLoi(c, d);
    setTl(kq);
    if (docLen && doc && docTo(kq.doc, 1, () => setTt((c) => (c === 'doc' ? 'cho' : c)))) setTt('doc'); else setTt('cho');
  }

  function cham() {
    if (tt === 'nghe') { phien.current?.dung(); return; }
    dungDoc();
    // iPhone chỉ cho đọc to sau một lần chạm: "mở khóa" giọng đọc ngay lúc chạm, để câu trả lời đến sau vẫn đọc được.
    if (doc && !daMoGiong.current) { daMoGiong.current = true; try { window.speechSynthesis.speak(new SpeechSynthesisUtterance(' ')); } catch { /* bỏ qua */ } }
    setLoi(null); setTam(''); tamRef.current = '';
    let daCo = false;
    const p = batDauNghe({
      tren_may: cach === 'tren_may',
      tam: (c) => { tamRef.current = c; setTam(c); },
      xong: (ban) => { daCo = true; const d = duRef.current; hoi(d ? chonBanNghe(ban, d) : ban[0]!); },
      loi: (ma) => { daCo = true; setLoi(LOI_NGHE[ma] ?? 'Chưa nhận được giọng nói. Anh/chị chạm lại hoặc gõ câu hỏi.'); setTt('cho'); },
      ket: () => {
        phien.current = null;
        // Có máy dừng mà không trả bản cuối: dùng chữ đang nghe được.
        if (!daCo && tamRef.current.trim()) hoi(tamRef.current.trim());
        else if (!daCo) setTt('cho');
      },
    });
    if (p) { phien.current = p; setTt('nghe'); if (navigator.vibrate) navigator.vibrate(30); }
  }

  function guiGo(e: FormEvent) { e.preventDefault(); const c = go.trim(); if (c) { hoi(c); setGo(''); } }

  const nhanNut = tt === 'nghe' ? 'Đang nghe… chạm để dừng' : tt === 'doc' ? 'Đang đọc… chạm để hỏi tiếp' : 'Chạm để nói';
  return (
    <div className="dt-trang hg-trang">
      <DauTrang tieuDe="Hỏi bằng giọng nói" phu="Bản thử" />
      {loiTai && <div className="khung-loi" role="alert"><p>{loiTai}</p><button type="button" className="nut nut-phu" onClick={() => window.location.reload()}>Thử lại</button></div>}

      <div className="hg-khung-micro">
        {nghe ? (
          <button type="button" className={`hg-micro hg-${tt}`} onClick={cham} disabled={!du} aria-pressed={tt === 'nghe'} aria-describedby="hg-rieng-tu">
            <span className="hg-vong" aria-hidden="true" />
            <BieuTuong ten="micro" co={56} net={1.8} />
          </button>
        ) : (
          <p className="hg-khong-nghe" role="note">Trình duyệt này chưa nhận được giọng nói. Anh/chị mở trang bằng Chrome (Android) hoặc Safari (iPhone), hoặc gõ câu hỏi bên dưới.</p>
        )}
        {nghe && <p className="hg-nhan" aria-live="polite">{du ? nhanNut : 'Đang tải nội dung của xã…'}</p>}
      </div>

      {(tam || cau) && (
        <p className="hg-cau" aria-live="polite"><span className="phu">Anh/chị hỏi</span><strong>{tam || cau}</strong></p>
      )}
      {loi && <p className="hg-loi" role="alert">{loi}</p>}

      {tl && !tam && (
        <section className={`hg-tra-loi${tl.timThay ? '' : ' hg-chua-thay'}`} aria-live="polite" aria-labelledby="hg-h-tl">
          <h2 id="hg-h-tl" className="an">Câu trả lời</h2>
          <p>{tl.chu}</p>
          {doc && (
            <button type="button" className="nut nut-phu hg-nghe-lai" onClick={() => { if (tt === 'doc') { dungDoc(); setTt('cho'); } else if (docTo(tl.doc, 1, () => setTt((c) => (c === 'doc' ? 'cho' : c)))) setTt('doc'); }}>
              <BieuTuong ten={tt === 'doc' ? 'dung' : 'loa'} co={20} /> {tt === 'doc' ? 'Dừng đọc' : 'Nghe lại'}
            </button>
          )}
          {tl.ketQua.length > 0 && (
            <ul className="hg-ds">
              {tl.ketQua.map((k) => (
                <li key={`${k.kieu}-${k.id}`} className="hg-the">
                  <Lien href={k.href} className="hg-the-lien"><strong>{k.tieuDe}</strong>{k.phu && <span className="phu">{k.phu}</span>}</Lien>
                  {k.them && <Lien href={k.them.href} className="nut nut-chinh hg-them"><BieuTuong ten="dieuHuong" co={18} /> {k.them.chu}</Lien>}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      <section aria-labelledby="hg-h-goi-y">
        <h2 id="hg-h-goi-y">Thử hỏi</h2>
        <ul className="ds-chip hg-goi-y">
          {GOI_Y.map((g) => <li key={g}><button type="button" className="chip" disabled={!du} onClick={() => hoi(g)}>{g}</button></li>)}
        </ul>
      </section>

      <form className="o-tim" onSubmit={guiGo}>
        <BieuTuong ten="hoiDap" co={20} />
        <input type="text" value={go} onChange={(e) => setGo(e.target.value)} placeholder="Hoặc gõ câu hỏi…" aria-label="Gõ câu hỏi" enterKeyHint="send" />
        <button type="submit" className="nut nut-chinh hg-gui" disabled={!du || !go.trim()}>Hỏi</button>
      </form>

      <p id="hg-rieng-tu" className="phu hg-rieng-tu">
        Máy chỉ nghe khi anh/chị chạm nút và tự dừng khi anh/chị nói xong.{' '}
        {cach === 'tren_may'
          ? 'Tiếng nói được nhận thành chữ ngay trên điện thoại, không gửi đi đâu.'
          : 'Điện thoại chuyển tiếng nói thành chữ qua dịch vụ nhận giọng của trình duyệt (Google trên Android, Apple trên iPhone).'}{' '}
        Hệ thống của xã không nhận và không lưu tiếng nói hay câu hỏi; câu trả lời lấy từ nội dung đã được xã duyệt.
      </p>
      <p className="phu"><Lien href="/">Về trang chủ</Lien></p>
    </div>
  );
}
