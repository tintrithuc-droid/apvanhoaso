package vn.trithuc.apvhs.manhinh

import android.app.admin.DeviceAdminReceiver
import android.app.admin.DevicePolicyManager
import android.app.admin.SystemUpdatePolicy
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.os.BatteryManager
import android.os.UserManager
import android.provider.Settings
import android.Manifest
import android.util.Log

/**
 * Quyền quản trị thiết bị. Khi ứng dụng được đặt làm chủ thiết bị (Device Owner, xem hướng dẫn lắp đặt)
 * thì màn hình chạy chế độ một ứng dụng (kiosk): không thanh trạng thái, không màn hình khóa, tự mở khi bật máy,
 * cập nhật hệ điều hành trong khung 02:00–04:00, tự cấp quyền camera.
 */
class QuanTriThietBi : DeviceAdminReceiver() {
    override fun onEnabled(ctx: Context, intent: Intent) { apDungChinhSach(ctx) }

    companion object {
        fun thanhPhan(ctx: Context) = ComponentName(ctx, QuanTriThietBi::class.java)

        fun laChuThietBi(ctx: Context): Boolean =
            (ctx.getSystemService(Context.DEVICE_POLICY_SERVICE) as DevicePolicyManager).isDeviceOwnerApp(ctx.packageName)

        /** Các bước chính sách lỗi ở lần áp dụng gần nhất (ROM tùy biến có thể không hỗ trợ một số lệnh); báo về trang quản trị. */
        @Volatile var loiChinhSach: List<String> = emptyList()
            private set

        fun apDungChinhSach(ctx: Context) {
            if (!laChuThietBi(ctx)) return
            val dpm = ctx.getSystemService(Context.DEVICE_POLICY_SERVICE) as DevicePolicyManager
            val qt = thanhPhan(ctx)
            val loi = mutableListOf<String>()
            // Mỗi lệnh chạy riêng: một lệnh không được ROM hỗ trợ không làm bỏ qua các hạn chế phía sau.
            fun buoc(ten: String, f: () -> Unit) {
                runCatching(f).onFailure { loi += "$ten: ${it.javaClass.simpleName}"; Log.w("QuanTriThietBi", "Lỗi $ten", it) }
            }
            // Cho phép ứng dụng hỗ trợ từ xa (AnyDesk…) chạy trong chế độ một ứng dụng: kỹ thuật viên mở từ Cài đặt sau khi nhập PIN.
            buoc("lock_task_packages") { dpm.setLockTaskPackages(qt, arrayOf(ctx.packageName) + CaiDat(ctx).goiHoTro) }
            buoc("lock_task_features") { dpm.setLockTaskFeatures(qt, DevicePolicyManager.LOCK_TASK_FEATURE_NONE) }
            buoc("man_hinh_chinh") {
                dpm.addPersistentPreferredActivity(
                    qt,
                    IntentFilter(Intent.ACTION_MAIN).apply { addCategory(Intent.CATEGORY_HOME); addCategory(Intent.CATEGORY_DEFAULT) },
                    ComponentName(ctx, ManHinhActivity::class.java),
                )
            }
            buoc("tat_man_hinh_khoa") { dpm.setKeyguardDisabled(qt, true) }
            buoc("tat_thanh_trang_thai") { dpm.setStatusBarDisabled(qt, true) }
            buoc("luon_sang") {
                dpm.setGlobalSetting(
                    qt, Settings.Global.STAY_ON_WHILE_PLUGGED_IN,
                    (BatteryManager.BATTERY_PLUGGED_AC or BatteryManager.BATTERY_PLUGGED_USB).toString(),
                )
            }
            buoc("cap_nhat_he_thong") { dpm.setSystemUpdatePolicy(qt, SystemUpdatePolicy.createWindowedInstallPolicy(120, 240)) }
            buoc("quyen_camera") {
                dpm.setPermissionGrantState(qt, ctx.packageName, Manifest.permission.CAMERA, DevicePolicyManager.PERMISSION_GRANT_STATE_GRANTED)
            }
            // Người dùng tại ấp không được khôi phục cài đặt gốc, khởi động an toàn hay thêm người dùng từ giao diện.
            buoc("chan_khoi_phuc_goc") { dpm.addUserRestriction(qt, UserManager.DISALLOW_FACTORY_RESET) }
            buoc("chan_khoi_dong_an_toan") { dpm.addUserRestriction(qt, UserManager.DISALLOW_SAFE_BOOT) }
            buoc("chan_them_nguoi_dung") { dpm.addUserRestriction(qt, UserManager.DISALLOW_ADD_USER) }
            // Chặn gỡ lỗi (USB/ADB qua mạng) để không thoát được kiosk hay đọc khóa thiết bị; chỉ mở khi kỹ thuật viên tạm mở khóa sau PIN.
            buoc("chan_go_loi") {
                if (System.currentTimeMillis() < CaiDat(ctx).tamMoKhoaDen) dpm.clearUserRestriction(qt, UserManager.DISALLOW_DEBUGGING_FEATURES)
                else dpm.addUserRestriction(qt, UserManager.DISALLOW_DEBUGGING_FEATURES)
            }
            loiChinhSach = loi
        }

        /**
         * Thu hồi quyền chủ thiết bị (khi bàn giao thiết bị khác mục đích hoặc phải cài bản ký khóa khác):
         * gỡ các hạn chế, trả lại màn hình chính mặc định rồi bỏ quyền. Sau đó gỡ ứng dụng được như ứng dụng thường.
         */
        @Suppress("DEPRECATION")
        fun thuHoiChuThietBi(ctx: Context): Boolean {
            if (!laChuThietBi(ctx)) return false
            val dpm = ctx.getSystemService(Context.DEVICE_POLICY_SERVICE) as DevicePolicyManager
            val qt = thanhPhan(ctx)
            for (h in listOf(UserManager.DISALLOW_FACTORY_RESET, UserManager.DISALLOW_SAFE_BOOT, UserManager.DISALLOW_ADD_USER, UserManager.DISALLOW_DEBUGGING_FEATURES)) {
                runCatching { dpm.clearUserRestriction(qt, h) }
            }
            runCatching { dpm.clearPackagePersistentPreferredActivities(qt, ctx.packageName) }
            runCatching { dpm.setKeyguardDisabled(qt, false) }
            runCatching { dpm.setStatusBarDisabled(qt, false) }
            runCatching { dpm.setLockTaskPackages(qt, emptyArray()) }
            return runCatching { dpm.clearDeviceOwnerApp(ctx.packageName) }.isSuccess
        }
    }
}

/** Bật máy hoặc vừa cập nhật xong ⇒ mở lại màn hình chính. */
class KhoiDongReceiver : android.content.BroadcastReceiver() {
    override fun onReceive(ctx: Context, i: Intent) {
        if (i.action == Intent.ACTION_BOOT_COMPLETED || i.action == Intent.ACTION_MY_PACKAGE_REPLACED) {
            QuanTriThietBi.apDungChinhSach(ctx)
            ctx.startActivity(Intent(ctx, ManHinhActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        }
    }
}
