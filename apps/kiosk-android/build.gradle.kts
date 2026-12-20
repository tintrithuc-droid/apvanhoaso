// Phiên bản plugin Android khai báo trong app/build.gradle.kts để module radar kiểm thử được khi máy không có Android SDK.
plugins {
    kotlin("jvm") version "2.2.21" apply false
}
