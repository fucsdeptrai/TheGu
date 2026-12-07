# Ảnh nguồn Phối gu

Bộ ảnh chính diện gồm 10 áo, 10 quần, 8 váy và 5 mẫu guốc trên mỗi vóc dáng. Ảnh WebP toàn thân được lưu theo mã vóc dáng và mã món, ví dụ `shape-2/pants-7.webp`. Mỗi ảnh thay một vùng trang phục trên ảnh gốc để có thể chuẩn bị lớp ảnh riêng khi đưa vào Phối gu.

Ảnh được tạo bằng công cụ ImageGen tích hợp, dùng ảnh người mẫu từ `../studio/shape-*.jpg`. Áo, quần và váy dùng ảnh sản phẩm cùng mã trong `../studio/`. Guốc dùng ảnh sản phẩm từ `public/got-moc/` cùng ảnh mang thử trong `../photos/`.

## Mốc theo vóc dáng

| Mã | Eo | Cổ chân |
| --- | --- | --- |
| `shape-1` | 35,5% | 90% |
| `shape-2` | 37,2% | 91% |
| `shape-3` | 37,7% | 87% |
| `shape-4` | 39,4% | 89% |

Các tỷ lệ được tính từ mép trên của ảnh gốc.

## Prompt dùng cho lượt tạo ảnh

### Phần chung

```text
Localized photoreal fashion catalog try-on for interchangeable clothing regions. Image 1 is the actual full-body photo to edit in place; preserve its original portrait canvas, exact framing, subject position and size, full silhouette outside the edit, identity, expression, hairstyle, background and lighting. Image 2 is the exact item to fit. Keep the same model's body pose and natural proportions. Match the product's real color, materials, cut, drape and distinguishing details. Keep hands and fingers anatomically correct and in their original positions. Output one full-length portrait. Do not add text or objects.
The selected item is {item_name}.
```

### Áo

```text
Replace only the existing top around the shoulders, torso and arm zones covered by the new sleeves, fitting this shirt to the original person, with fabric attached naturally at neck, shoulders and wrists. Remove conflicting old straps. Preserve skin that the neckline leaves visible, and preserve the original lower garment/one-piece bottom area, hands, legs and existing footwear from the canonical photograph. The standard waist center for this modular asset is at {waist} of the image height; keep the waistline and existing lower half intact and match the product's actual hem length.
```

### Quần

```text
Replace the existing lower garment with these exact trousers or shorts. Fit the new centered waistband along the canonical waist at {waist} of full photo height. Keep the entire top region above that line, original hips, knees, foot positions and stance, and any original shoes. Preserve both hands in front where they cross the fabric. Respect the true length of this garment, including whether it is long, cropped, or shorts, and preserve the actual two leg silhouettes, hems, pocket shape and fastenings from the source. Keep the feet and gray or beige studio floor consistent with image 1.
```

### Váy

```text
Put this exact skirt on the lower body. Fit its centered waistband along the canonical waist at {waist} of full photo height. Keep everything above that line, the exact pose and positions of knees, ankles and feet, and existing shoes. Preserve both hands and their shape in front where overlapping the fabric. Preserve the reference skirt's actual length, folds, slit or wrap panels, silhouette and decorations; let the material hang independently of each leg. The skirt must replace and cover the existing base bottoms where appropriate.
```

### Guốc

```text
Only fit the exact pair of Gót Mộc wooden clogs on the two existing feet below the ankle join near {ankles} of full image height. Preserve shins, pose, waist, body, head and gray or beige floor. Replace any footwear already on the feet. Image 2 is the authoritative product shape and details; image 3 shows how this same model of clog sits on a foot. Preserve exact strap colors, widths, pattern, hardware or artwork, sole wood and heel cutouts. Keep existing ankle positions and original foot directions, with toes visible where the product has an open toe. Both shoes remain fully in frame. Do not copy the extra background, logo, model, or clothing from the product images.
```

Bốn ảnh thử đã chọn trước lượt tạo hàng loạt là `shape-2/shirt-3.webp`, `shape-2/pants-7.webp`, `shape-2/skirt-7.webp` và `shape-2/wabi.webp`. Các ảnh này dùng prompt riêng cho áo trễ vai hồng, jeans xanh ống loe, váy dài dáng rủ và guốc Wabi.

Hai ảnh Dáng 3, `shirt-4` và `pants-1`, được tạo lại từ `shape-3/pants-3.webp`. Prompt cho áo giữ quần kem và thay áo trắng bằng áo ô liu. Prompt cho quần giữ áo trắng và thay quần kem bằng jeans đen ống rộng tại cùng mốc cạp.

Các ảnh Uy Linh Mộc của Dáng 1, 3 và 4, Wabi của Dáng 1 và Re:Play của Dáng 4 được tạo lại bằng ImageGen từ ảnh vóc dáng và ảnh sản phẩm. Prompt giới hạn vùng chỉnh sửa từ cổ chân trở xuống, lấy tư thế và hướng bàn chân từ ảnh vóc dáng. Ảnh sản phẩm chỉ cung cấp kiểu quai, chất liệu và hình dáng đế. Hai mũi chân của các dáng này cùng hướng về máy ảnh.

### Ảnh phụ kiện lưu trữ

Ảnh kính `glasses-front.webp` được tạo bằng ImageGen tích hợp từ ảnh sản phẩm `../studio/acessories-1.jpg`. Túi, khuyên tai và đồng hồ dùng ảnh sản phẩm và mặt nạ có sẵn. Bước chuẩn bị lưu năm ảnh đã tách nền trong `public/wardrobe/studio-generated/accessories/` để lưu lại bộ ảnh phụ kiện.

```text
Create an isolated photorealistic cutout of these exact black sunglasses from a truly straight-on, eye-level orthographic view, as seen on a face looking directly at the camera. Preserve the low, softly rectangular wraparound frames, small integrated bridge, glossy black acetate, thin rim thickness and charcoal tinted lenses. Symmetric identical left and right lens shapes from this viewing angle. Front silhouette about three times wider than it is tall, centered, with the bridge aligned between the lens centers. Open arms should recede behind the rims and be almost invisible in this projection. Keep subtle neutral studio reflections. One pair only, no face, no added details, no ground shadow, genuine transparent alpha outside the glasses and in the spaces above and below the bridge.
```

## Chuẩn bị ảnh cho Phối gu

Ứng dụng tải ảnh đã tách nền trong `public/wardrobe/studio-generated/`. Để tạo lại ảnh từ bộ nguồn trên macOS, chạy từ thư mục gốc của repo với Swift, Vision, Python, OpenCV và NumPy.

```sh
swift scripts/mask-generated-wardrobe.swift data/wardrobe/generated /tmp/the-gu-generated-masks
python3 scripts/prepare-generated-wardrobe.py /tmp/the-gu-generated-masks
```

Dùng thư mục mặt nạ mới khi ảnh nguồn thay đổi. Bước Python căn ảnh theo khuôn mặt, khử màu phông dính ở mép người và bỏ giày cũ khỏi ảnh quần hoặc váy. File `waist-guides.json` ghi các điểm dẫn theo gấu áo và cạp trên ảnh đã căn khổ rộng 480 px. Các dãy gấu áo dùng hoành độ 192, 216, 240, 264 và 288, hoặc ghi từng cặp tọa độ cho gấu vát nhọn. Các giá trị quần và váy là tung độ ở giữa cạp. Trình duyệt đọc đường vải đã dò trong `seams.json` để ghép theo cách mặc của cặp áo và quần hoặc váy đang chọn.

Bước chuẩn bị ảnh căn mép cẳng tay và làm đều tông da theo ảnh gốc của từng dáng. Khi dò đường ghép ở eo, mỗi dáng có khoảng hoành độ riêng để theo được gấu áo và cạp ra hai bên hông.

File `hem-guides.json` dùng cùng hệ tọa độ để giữ gấu quần và váy dài khi bỏ giày của ảnh gốc. Mỗi quần có hai tung độ gấu, theo hai ống. Váy dài dùng các điểm dọc theo mép vải. Bước chuẩn bị căn và cân màu ở cổ chân, giữ phần quai phía trên mũi guốc và đặt bóng sát mép đế của từng chiếc. Lớp guốc nằm dưới gấu quần và váy trên khung xem.
