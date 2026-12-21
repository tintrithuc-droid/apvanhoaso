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
}
