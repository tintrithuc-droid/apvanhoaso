# Realm Keycloak

Realm nhà sản xuất: `realm-nha-san-xuat.json` (xem `../README-nhieu-don-vi.md`). Realm của từng xã phường do cổng nhà sản xuất tự tạo từ mẫu `apps/api/keycloak/realm-mau.json`. Realm `apvhs` dưới đây là realm cũ của Châu Thành, giữ nguyên.

## Realm `apvhs`

Nhập realm (Keycloak 26):

```sh
docker compose -p apvhs exec keycloak /opt/keycloak/bin/kcadm.sh config credentials \
  --server http://localhost:8080 --realm master --user "$KC_ADMIN"   # nhập mật khẩu khi được hỏi
docker compose -p apvhs exec -T keycloak /opt/keycloak/bin/kcadm.sh create realms -f - < realm-apvhs.json
```

Sau khi nhập, bật xác thực hai lớp bắt buộc cho mọi tài khoản mới (tệp realm không khai báo
`requiredActions` để Keycloak giữ đủ các thao tác mặc định):

```sh
docker compose -p apvhs exec keycloak /opt/keycloak/bin/kcadm.sh update \
  authentication/required-actions/CONFIGURE_TOTP -r apvhs -s enabled=true -s defaultAction=true
```

Phân quyền: gán một trong các vai trò realm (`quan_tri_xa`, `duyet_noi_dung`, `can_bo_ap`,
`chu_the_ocop`, `ky_thuat`). Cán bộ ấp cần thêm thuộc tính `ap_ma` trùng mã ấp trong hệ thống.
