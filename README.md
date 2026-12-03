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

## Thử guốc AI trên Mac

1. Dùng Node.js 22.18 trở lên và Codex CLI 0.172.0. Tạo và đăng nhập một hồ sơ Codex dành riêng cho worker bằng `CODEX_HOME="$HOME/.the-gu-codex" codex login`. Tài khoản Codex cần có quyền dùng công cụ tạo ảnh.
2. Cấu hình đăng nhập Google như trên. Đặt `TRY_ON_CODEX_HOME` trong `.env.local` thành đường dẫn tuyệt đối tới hồ sơ vừa tạo và dùng `openssl rand -hex 32` để tạo giá trị cho `TRY_ON_WORKER_TOKEN`. Chỉ tiến trình web và worker cần token này.
3. Chạy `npm run try-on:worker` ở cửa sổ riêng và khởi động web trên cùng máy. Bật `TRY_ON_ENABLED=true` cho môi trường kiểm thử, khởi động lại web và thử đủ năm mẫu bằng ảnh mẫu. Chỉ bật cờ cho môi trường phục vụ thành viên sau khi kiểm tra đúng mẫu guốc và độ giống ảnh nguồn.
4. Mở `/thu-guoc` khi đã đăng nhập. Worker chỉ lắng nghe ở `127.0.0.1`. Nếu dùng điện thoại để thử camera, truy cập web qua HTTPS và cập nhật `APP_URL` cùng URL callback OAuth cho origin đó.

Để thử ngay trên Mac khi chưa cấu hình Google, đặt `TRY_ON_ENABLED=true` và `TRY_ON_LOCAL_MODE=true` trong `.env.local`. Chạy `npm run dev` và worker rồi mở `http://127.0.0.1:3000/thu-guoc`. Chế độ này chỉ áp dụng cho web chạy ở chế độ phát triển và được truy cập trực tiếp từ máy đang chạy web.

Worker lưu SQLite và ảnh riêng tư ở `~/.the-gu/try-on` theo mặc định. Ảnh đầu vào được xóa sau lượt thử, ảnh kết quả hết hạn sau 24 giờ. `TRY_ON_DATA_DIR` đổi nơi lưu. Hai biến hạn mức trong `.env.example` tính theo ngày Việt Nam. Khi đóng worker, lượt đang xử lý kết thúc với các ảnh đã hoàn thành và lượt đang chờ tiếp tục khi khởi động lại.

## Tạo lại lớp ảnh kho đồ

Các ảnh WebP trong `public/wardrobe` được kết xuất sẵn. Để tạo ảnh vào một thư mục mới, dùng Blender 5.3 và thư mục chứa năm mô hình guốc `dist/assets/showcase` của Gót Mộc.

```sh
blender -b --python-exit-code 1 --python scripts/render-wardrobe.py -- \
  --source /path/to/got-moc/dist/assets/showcase \
  --output /path/to/wardrobe-output
```
