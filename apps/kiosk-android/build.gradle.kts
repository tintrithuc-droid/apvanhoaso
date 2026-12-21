// Plugin Android chỉ nạp khi máy có Android SDK, để module radar vẫn kiểm thử được trên máy không có SDK.
// Plugin Android và Kotlin phải nằm cùng classpath gốc (nếu không plugin Kotlin Android không thấy lớp của AGP).
buildscript {
    val coSdk = System.getenv("ANDROID_HOME") != null || System.getenv("ANDROID_SDK_ROOT") != null ||
        file("local.properties").exists()
    if (coSdk) {
        repositories { google(); maven("https://maven-central.storage-download.googleapis.com/maven2/"); mavenCentral() }
        dependencies { classpath("com.android.tools.build:gradle:8.13.0") }
    }
}

plugins {
    kotlin("jvm") version "2.2.21" apply false
}
