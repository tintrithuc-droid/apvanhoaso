package vn.trithuc.apvhs.radar

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue

class RadarTest {
    private fun b(vararg x: Int) = ByteArray(x.size) { x[it].toByte() }
    /** Khung cơ bản LD2410: trạng thái, cm động, năng lượng động, cm tĩnh, năng lượng tĩnh. */
    private fun khung(trangThai: Int, cmDong: Int, nlDong: Int, cmTinh: Int, nlTinh: Int) = b(
        0xF4, 0xF3, 0xF2, 0xF1, 0x0D, 0x00,
        0x02, 0xAA, trangThai, cmDong and 0xFF, cmDong shr 8, nlDong, cmTinh and 0xFF, cmTinh shr 8, nlTinh, 0x2C, 0x01, 0x55, 0x00,
        0xF8, 0xF7, 0xF6, 0xF5,
    )

    @Test fun ld2410DocKhungDayDu() {
        val kq = BoDocLd2410().nap(khung(3, 150, 60, 90, 40))
        assertEquals(listOf(KetQuaRadar(true, 0.9, 60)), kq)
    }

    @Test fun nhipLuongToiDaHaiLanMoiGiay() {
        val n = NhipLuong()
        assertTrue(n.nenBao(2.0, 0))
        assertEquals(false, n.nenBao(2.05, 100))
        assertEquals(false, n.nenBao(2.1, 400))
        assertTrue(n.nenBao(2.1, 520))
        // Đổi nhiều (≥ 0,3 m) thì báo sớm hơn, nhưng vẫn cách nhau ít nhất 250 ms.
        assertEquals(false, n.nenBao(1.0, 600))
        assertTrue(n.nenBao(1.0, 780))
        n.datLai()
        assertTrue(n.nenBao(1.0, 790))
    }

    @Test fun ld2410KhongCoNguoi() {
        assertEquals(listOf(KetQuaRadar(false)), BoDocLd2410().nap(khung(0, 0, 0, 0, 0)))
    }

    @Test fun ld2410KhungBiCatVaRac() {
        val bd = BoDocLd2410()
        val k = khung(1, 120, 70, 0, 0)
        val du = b(0x00, 0x13, 0xF4) + k + k
        assertTrue(bd.nap(du.copyOfRange(0, 9)).isEmpty())
        val kq = bd.nap(du.copyOfRange(9, du.size))
        assertEquals(2, kq.size)
        assertEquals(1.2, kq[0].khoangCachM)
    }

    @Test fun ld2410BoKhungSaiDuoi() {
        val k = khung(1, 120, 70, 0, 0); k[k.size - 1] = 0x00
        assertTrue(BoDocLd2410().nap(k + khung(2, 0, 0, 80, 50)).single().coNguoi)
    }

    @Test fun dongChu() {
        val kq = BoDocDongChu().nap("ON 120cm\r\nOFF\nrác\noccupied 0.8\n".toByteArray())
        assertEquals(listOf(KetQuaRadar(true, 1.2), KetQuaRadar(false), KetQuaRadar(true, 0.8)), kq)
    }

    @Test fun locCoNguoiTheoKhoangCachDoNhayVaThoiGianGiu() {
        val su = mutableListOf<Boolean>()
        val loc = BoLocCoNguoi(khoangCachM = 1.5, giuGiay = 10, doNhay = 7) { su.add(it) }   // cần 3 lần đọc liên tiếp
        loc.nhan(KetQuaRadar(true, 3.0), 0)               // ngoài vùng
        loc.nhan(KetQuaRadar(true, 1.0), 100)
        loc.nhan(KetQuaRadar(true, 1.0), 200)
        assertEquals(emptyList(), su)
        loc.nhan(KetQuaRadar(true, 1.0), 300)
        assertEquals(listOf(true), su)
        loc.nhan(KetQuaRadar(false), 5_000)
        loc.kiemHet(9_000)
        assertEquals(listOf(true), su)                    // chưa đủ 10 giây
        loc.kiemHet(10_300)
        assertEquals(listOf(true, false), su)
    }
    @Test fun hexDocVaViet() {
        assertEquals("F0", Hex.viet(Hex.doc("f0")!!))
        assertEquals("FD FC 01", Hex.viet(Hex.doc("0xFD,0xfc 01")!!))
        assertEquals(null, Hex.doc("F"))
        assertEquals(null, Hex.doc("ZZ"))
        assertEquals(0, Hex.doc("")!!.size)
        assertEquals(2, Hex.docNhieu("01 01 | AA 01 | sai | ").size)
    }

    @Test fun mauHexNhanCoVaKhongNguoiKeCaKhiBiCatDoi() {
        val bd = BoDocMauHex(Hex.docNhieu("A5 01"), Hex.docNhieu("A5 00"))
        assertTrue(bd.nap(b(0x00, 0xA5)).isEmpty())
        assertEquals(listOf(KetQuaRadar(true)), bd.nap(b(0x01)))
        assertEquals(listOf(KetQuaRadar(false), KetQuaRadar(true)), bd.nap(b(0xA5, 0x00, 0x13, 0xA5, 0x01)))
    }

    @Test fun tuDoChotGiaoThucLd2410() {
        val bd = BoDocTuDo()
        assertEquals(null, bd.daChot)
        assertEquals(listOf(KetQuaRadar(true, 0.9, 60)), bd.nap(khung(3, 150, 60, 90, 40)))
        assertEquals("ld2410", bd.daChot)
    }

    @Test fun tuDoUuTienMauHexDaKhaiBao() {
        val bd = BoDocTuDo(mauCo = "F0 01", mauKhong = "F0 00")
        assertEquals(listOf(KetQuaRadar(false)), bd.nap(b(0xF0, 0x00)))
        assertEquals("mau_hex", bd.daChot)
    }

    @Test fun tuDoDongChu() {
        val bd = BoDocTuDo()
        assertEquals(listOf(KetQuaRadar(true, 1.2)), bd.nap("ON 120cm\r\n".toByteArray()))
        assertEquals("dong_chu", bd.daChot)
    }

    @Test fun chiDinhGiaoThucThiChotNgay() {
        assertEquals("ld2410", BoDocTuDo("ld2410").daChot)
    }

    @Test fun mauChongNhauThiChonMauDaiNhat() {
        val bd = BoDocMauHex(Hex.docNhieu("01"), Hex.docNhieu("F0 01"))
        assertEquals(listOf(KetQuaRadar(false)), bd.nap(b(0xF0, 0x01)))
    }

    @Test fun hexBoTienTo0xDungCach() {
        assertEquals(listOf(0xF0, 0x01), Hex.doc("0xF0 0x01")!!.map { it.toInt() and 0xFF })
        assertEquals(listOf(0x10, 0xF0), Hex.doc("10 F0")!!.map { it.toInt() and 0xFF })
    }

    @Test fun khongChoDongChuKhiQuetCong() {
        val bd = BoDocTuDo(choDongChu = false)
        assertTrue(bd.nap("ON 120cm\r\n".toByteArray()).isEmpty())
        assertEquals(null, bd.daChot)
    }

    @Test
    fun `dòng chữ module màn hình 55 inch - R cm P và alarm`() {
        val bo = BoDocDongChu()
        val du = "2,R:228cm,P:35\r\nhave alarm\r\n0,R:0cm,P:0\r\nno alarm\r\n".toByteArray()
        val kq = bo.nap(du)
        assertEquals(listOf(KetQuaRadar(true, 2.28, 35), KetQuaRadar(true), KetQuaRadar(false), KetQuaRadar(false)), kq)
    }

    @Test
    fun `tự dò cổng chưa chỉ định nhận dạng R cm nhưng bỏ dòng 0 1`() {
        val tuDo = BoDocTuDo(choDongChu = false)
        assertTrue(tuDo.nap("1\r\n0\r\nON\r\n".toByteArray()).isEmpty())
        assertEquals(null, tuDo.daChot)
        val kq = tuDo.nap("2,R:150cm,P:60\r\n".toByteArray())
        assertEquals(listOf(KetQuaRadar(true, 1.5, 60)), kq)
        assertEquals("dong_chu", tuDo.daChot)
    }
}
