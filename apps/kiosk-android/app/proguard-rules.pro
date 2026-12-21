# Giữ các hàm gọi từ JavaScript.
-keepclassmembers class vn.trithuc.apvhs.manhinh.CauNoiJs { @android.webkit.JavascriptInterface <methods>; }
-keep class com.hoho.android.usbserial.** { *; }

# Thư viện cổng serial trên bo mạch: hàm JNI tìm theo tên lớp android.serialport.SerialPort, không được đổi tên.
-keep class android.serialport.** { *; }
