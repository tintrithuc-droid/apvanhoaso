// Ứng dụng Android cho màn hình cảm ứng tại ấp.
// - radar: thư viện đọc cảm biến (Kotlin thuần, kiểm thử trên máy tính: gradle :radar:test)
// - app: ứng dụng Android (cần Android SDK; dựng: gradle :app:assembleRelease)
val coAndroidSdk = System.getenv("ANDROID_HOME") != null || System.getenv("ANDROID_SDK_ROOT") != null ||
    file("local.properties").exists()

pluginManagement {
    repositories {
        // Kho Google chỉ cần khi dựng app Android.
        if (System.getenv("ANDROID_HOME") != null || System.getenv("ANDROID_SDK_ROOT") != null ||
            file("local.properties").exists()) google()
        mavenCentral()
        gradlePluginPortal()
    }
}
dependencyResolutionManagement {
    repositories {
        if (coAndroidSdk) google()
        mavenCentral()
        maven("https://jitpack.io")
    }
}
rootProject.name = "ap-van-hoa-so-man-hinh"
include(":radar")
// Chỉ thêm module app khi máy có Android SDK, để máy chủ CI không có SDK vẫn kiểm thử được radar.
if (coAndroidSdk) include(":app")
