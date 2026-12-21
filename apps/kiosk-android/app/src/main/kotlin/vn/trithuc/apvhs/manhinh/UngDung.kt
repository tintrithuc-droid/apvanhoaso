package vn.trithuc.apvhs.manhinh

import android.app.Application

/** Đối tượng dùng chung toàn ứng dụng: cài đặt và bộ quản lý cảm biến. */
class UngDung : Application() {
    lateinit var caiDat: CaiDat; private set
    lateinit var camBien: CamBienQuanLy; private set

    override fun onCreate() {
        super.onCreate()
        caiDat = CaiDat(this)
        camBien = CamBienQuanLy(this)
    }
}
