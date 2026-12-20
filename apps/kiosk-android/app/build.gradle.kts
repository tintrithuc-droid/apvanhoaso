// Ứng dụng màn hình tại ấp. Cần Android SDK (API 35) và JDK 17+.
// Dựng bản phát hành: gradle :app:assembleRelease (khai báo khóa ký trong keystore.properties, xem README).
import java.util.Properties

plugins {
    id("com.android.application") // AGP 8.13.0, khai báo ở build.gradle.kts gốc
    kotlin("android") // cùng phiên bản Kotlin khai báo ở build.gradle.kts gốc
}

val khoaKy = Properties().apply {
    val f = rootProject.file("keystore.properties")
    if (f.exists()) f.inputStream().use { load(it) }
}

android {
    namespace = "vn.trithuc.apvhs.manhinh"
    compileSdk = 35
    defaultConfig {
        applicationId = "vn.trithuc.apvhs.manhinh"
        minSdk = 28            // Android 9 trở lên (màn hình cảm ứng thương mại phổ biến chạy Android 11–14)
        targetSdk = 35
        versionCode = 1
        versionName = "1.0.0"
    }
    signingConfigs {
        if (khoaKy.isNotEmpty()) create("phatHanh") {
            storeFile = rootProject.file(khoaKy.getProperty("storeFile"))
            storePassword = khoaKy.getProperty("storePassword")
            keyAlias = khoaKy.getProperty("keyAlias")
            keyPassword = khoaKy.getProperty("keyPassword")
        }
    }
    buildTypes {
        release {
            isMinifyEnabled = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
            if (khoaKy.isNotEmpty()) signingConfig = signingConfigs.getByName("phatHanh")
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlin { compilerOptions { jvmTarget.set(org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17) } }
    buildFeatures { buildConfig = true }
}

dependencies {
    implementation(project(":radar"))
    implementation("androidx.core:core-ktx:1.17.0")
    implementation("androidx.activity:activity-ktx:1.11.0")
    // Camera (tùy chọn) – chỉ dùng để đo chuyển động trên máy, không lưu hình.
    implementation("androidx.camera:camera-camera2:1.5.0")
    implementation("androidx.camera:camera-lifecycle:1.5.0")
    // Cổng USB–UART cho module radar (CH340, CP210x, FTDI, PL2303, CDC).
    implementation("com.github.mik3y:usb-serial-for-android:3.9.0")
}
