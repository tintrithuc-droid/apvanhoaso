// Ứng dụng màn hình tại ấp. Cần Android SDK (API 36) và JDK 17+.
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
    compileSdk = 36
    defaultConfig {
        applicationId = "vn.trithuc.apvhs.manhinh"
        minSdk = 28            // Android 9 trở lên (màn hình cảm ứng thương mại phổ biến chạy Android 11–14)
        targetSdk = 35
        versionCode = 7
        versionName = "1.4.1"
    }
    // Khóa ký bản thử nghiệm (CI lấy từ GitHub Secrets): mọi bản gỡ lỗi cùng chữ ký nên màn hình tự cập nhật được.
    val khoaThuNghiem = System.getenv("APVHS_KHOA_THU_NGHIEM_TEP").orEmpty()
    signingConfigs {
        if (khoaThuNghiem.isNotEmpty()) create("thuNghiem") {
            storeFile = file(khoaThuNghiem)
            storePassword = System.getenv("APVHS_MAT_KHAU_THU_NGHIEM")
            keyAlias = "thu-nghiem"
            keyPassword = System.getenv("APVHS_MAT_KHAU_THU_NGHIEM")
        }
        if (khoaKy.isNotEmpty()) create("phatHanh") {
            storeFile = rootProject.file(khoaKy.getProperty("storeFile"))
            storePassword = khoaKy.getProperty("storePassword")
            keyAlias = khoaKy.getProperty("keyAlias")
            keyPassword = khoaKy.getProperty("keyPassword")
        }
    }
    buildTypes {
        debug {
            if (khoaThuNghiem.isNotEmpty()) signingConfig = signingConfigs.getByName("thuNghiem")
        }
        release {
            isMinifyEnabled = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
            // Có keystore.properties thì ký khóa phát hành; không có (CI) thì ký khóa cố định của các bản đang chạy,
            // để màn hình đã cài tự cập nhật đè được, không phải gỡ ra cài lại.
            if (khoaKy.isNotEmpty()) signingConfig = signingConfigs.getByName("phatHanh")
            else if (khoaThuNghiem.isNotEmpty()) signingConfig = signingConfigs.getByName("thuNghiem")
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
    // Cổng serial gắn trên bo mạch (/dev/ttyS*): thư viện JNI đặt tốc độ baud (termios); bản 2.1.5 hỗ trợ trang nhớ 16 KB.
    implementation("com.licheedev:android-serialport:2.1.5")
}
