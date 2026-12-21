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

        fun apDungChinhSach(ctx: Context) {
            if (!laChuThietBi(ctx)) return
            val dpm = ctx.getSystemService(Context.DEVICE_POLICY_SERVICE) as DevicePolicyManager
            val qt = thanhPhan(ctx)
            runCatching {
                // Cho phép ứng dụng hỗ trợ từ xa (AnyDesk…) chạy trong chế độ một ứng dụng: kỹ thuật viên mở từ Cài đặt sau khi nhập PIN.
                dpm.setLockTaskPackages(qt, arrayOf(ctx.packageName) + CaiDat(ctx).goiHoTro)
                dpm.setLockTaskFeatures(qt, DevicePolicyManager.LOCK_TASK_FEATURE_NONE)
                dpm.addPersistentPreferredActivity(
                    qt,
                    IntentFilter(Intent.ACTION_MAIN).apply { addCategory(Intent.CATEGORY_HOME); addCategory(Intent.CATEGORY_DEFAULT) },
                    ComponentName(ctx, ManHinhActivity::class.java),
                )
                dpm.setKeyguardDisabled(qt, true)
                dpm.setStatusBarDisabled(qt, true)
                dpm.setGlobalSetting(
                    qt, Settings.Global.STAY_ON_WHILE_PLUGGED_IN,
                    (BatteryManager.BATTERY_PLUGGED_AC or BatteryManager.BATTERY_PLUGGED_USB).toString(),
                )
                dpm.setSystemUpdatePolicy(qt, SystemUpdatePolicy.createWindowedInstallPolicy(120, 240))
                dpm.setPermissionGrantState(qt, ctx.packageName, Manifest.permission.CAMERA, DevicePolicyManager.PERMISSION_GRANT_STATE_GRANTED)
                // Người dùng tại ấp không được khôi phục cài đặt gốc, khởi động an toàn hay thêm người dùng từ giao diện.
                dpm.addUserRestriction(qt, UserManager.DISALLOW_FACTORY_RESET)
                dpm.addUserRestriction(qt, UserManager.DISALLOW_SAFE_BOOT)
                dpm.addUserRestriction(qt, UserManager.DISALLOW_ADD_USER)
            }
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
