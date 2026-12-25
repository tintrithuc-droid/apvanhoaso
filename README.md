# Ấp văn hóa số – không gian tri thức xã Châu Thành

Nền tảng số dùng chung của xã: một nơi biên tập, duyệt nội dung; ba nơi đến với người dân
(màn hình cảm ứng tại 09 Nhà văn hóa ấp, điện thoại qua mã QR, bản đồ in tại ấp).

- Đặc tả kỹ thuật: [docs/dac-ta-ky-thuat.md](docs/dac-ta-ky-thuat.md)
- Bản mẫu giao diện (phương án A mặc định): https://claude.ai/artifact/8MJJ5KikuwKARcHYiddn6t

Toàn bộ thành phần là mã nguồn mở. Mã nguồn thuộc phạm vi bàn giao cho chủ đầu tư.

## Cấu trúc

| Thư mục | Nội dung |
|---|---|
| `packages/ui-tokens` | Bộ màu 4 giao diện (A Sông nước mặc định), kiểm thử tương phản WCAG 2.2 AA |
| `packages/huong-dan` | Nội dung hướng dẫn sử dụng theo vai trò gắn trong phần mềm (trang quản trị `#/huong-dan`, trang công khai `/huong-dan`), theo tên gọi từng xã phường |
| `apps/api` | API Fastify + TypeScript, PostgreSQL, xác thực token Keycloak; OpenAPI 3.1 tại `/api/v1/openapi.json` |
| `apps/admin` | Trang quản trị React (đăng nhập OIDC + PKCE): danh sách nội dung, hàng chờ duyệt |
| `infra/` | Realm Keycloak `apvhs`, compose dịch vụ ứng dụng, mẫu Caddy |

## Chạy trên máy phát triển

Cần Node 22, pnpm 10 và một PostgreSQL trống.

```sh
pnpm install
pnpm build
TEST_DATABASE_URL=postgres://user@localhost:5432/apvhs_test pnpm test
```

Chạy API: đặt `DATABASE_URL`, `OIDC_ISSUER` rồi `pnpm --filter @apvhs/api dev`.
Chạy trang quản trị: `pnpm --filter @apvhs/admin dev` (chuyển tiếp `/api` sang cổng 3000).

## Quy trình nội dung

`nhap` → gửi duyệt → `cho_duyet` → duyệt → `da_duyet` (hiện công khai trong khung lịch đăng/gỡ)
`cho_duyet` → trả lại kèm lý do → `tra_lai` → sửa, gửi lại.
`da_duyet` → gỡ kèm lý do → `go` → người duyệt hoặc quản trị xã sửa (cán bộ ấp không sửa được bài đã gỡ, chỉ gửi duyệt lại nguyên bài) → gửi lại.

Cán bộ ấp chỉ thao tác trong ấp được phân công (thuộc tính `ap_ma` trên Keycloak). Người tạo hoặc người sửa sau cùng
không tự duyệt nội dung đó; người duyệt đã từng tạo hoặc sửa nội dung kể từ lần duyệt trước cũng không tự duyệt (tra `nhat_ky`); đang chờ duyệt thì không sửa, người duyệt trả lại kèm lý do. Mọi thao tác ghi vào `nhat_ky`, bảng này chỉ được thêm.
