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
        maven("https://maven-central.storage-download.googleapis.com/maven2/") // bản sao Maven Central của Google, tránh lỗi 429
        mavenCentral()
        gradlePluginPortal()
    }
}
dependencyResolutionManagement {
    repositories {
        if (coAndroidSdk) google()
        maven("https://maven-central.storage-download.googleapis.com/maven2/") // bản sao Maven Central của Google, tránh lỗi 429
        mavenCentral()
        maven("https://jitpack.io")
    }
}
rootProject.name = "ap-van-hoa-so-man-hinh"
include(":radar")
// Chỉ thêm module app khi máy có Android SDK, để máy chủ CI không có SDK vẫn kiểm thử được radar.
if (coAndroidSdk) include(":app")
