# The Gu

```sh
npm ci
npm run dev
```

Mở `http://127.0.0.1:3000`. Trang Phối gu có hai vóc dáng và thanh răng để xem bản phối từ năm góc. Dữ liệu ảnh tham chiếu và liên kết nguồn nằm trong `data/wardrobe/inventory.json`.

## Đăng nhập Google

1. Tạo hoặc dùng dự án Supabase dành cho The Gu. Sao chép `.env.example` thành `.env.local` và điền URL dự án, publishable key và URL thực tế của web (`APP_URL`).
2. Trong Google Auth Platform, tạo OAuth client loại Web application. Đặt origin của web vào **Authorized JavaScript origins** và URL callback từ trang Google provider của Supabase vào **Authorized redirect URIs**.
3. Bật Google trong Supabase Auth và điền Google Client ID và Client Secret tại đó. Thêm `<APP_URL>/auth/callback` vào **Redirect URLs** của Supabase.
4. Khởi động lại web và mở `/dang-nhap`. Tài khoản The Gu được tạo khi người dùng tiếp tục với Google lần đầu. Những lần sau dùng lại tài khoản đó.

Xem [cấu hình Google OAuth cho Supabase](https://supabase.com/docs/guides/auth/social-sign-in/auth-google).

## Tạo lại lớp ảnh kho đồ

Các ảnh WebP trong `public/wardrobe` được kết xuất sẵn. Để tạo ảnh vào một thư mục mới, dùng Blender 5.3 và thư mục chứa năm mô hình guốc `dist/assets/showcase` của Gót Mộc.

```sh
blender -b --python-exit-code 1 --python scripts/render-wardrobe.py -- \
  --source /path/to/got-moc/dist/assets/showcase \
  --output /path/to/wardrobe-output
```
