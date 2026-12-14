export const gotMocUrl = 'https://gotmoc.online/';
export const temperamentQuizUrl = 'https://gotmoc-trac-nghiem-khi-chat.netlify.app/';
export const gotMocProfileUrl = 'https://www.instagram.com/got_moc/';

export const collections = ['Mộc Re:Play', 'Wabi-Sabi', 'Dấu Ấn Nam Phương'] as const;

export const shoes = [
  { id: 're-play', name: 'Re:Play', collection: 'Mộc Re:Play' },
  { id: 'wabi', name: 'Wabi', collection: 'Wabi-Sabi' },
  { id: 'sabi', name: 'Sabi', collection: 'Wabi-Sabi' },
  { id: 'uy-linh-moc', name: 'Uy Linh Mộc', collection: 'Dấu Ấn Nam Phương' },
  { id: 'uyen-moc', name: 'Uyển Mộc', collection: 'Dấu Ấn Nam Phương' },
] as const;

export type Shoe = (typeof shoes)[number];
export type ShoeId = Shoe['id'];

export function shoeImage(id: ShoeId) {
  return `/got-moc/${id}.webp`;
}

export function shoeLink(id: ShoeId) {
  return `${gotMocUrl}#/${id}`;
}

export const samplePosts = [
  {
    id: 'sabi-denim',
    date: '2026-12-04',
    shoe: shoes[2],
    image: '/got-moc/kham-pha/sabi-denim.webp',
    alt: 'Bản phối denim xanh với túi nâu, kính tối màu và guốc Sabi',
    title: 'Một ngày mặc denim',
    caption: 'Denim xanh đi cùng túi nâu và kính tối màu. Quai ghép vải của Sabi nối sắc xanh từ trang phục xuống đôi guốc.',
  },
  {
    id: 'uy-linh-moc-vay-trang',
    date: '2026-12-04',
    shoe: shoes[3],
    image: '/got-moc/kham-pha/uy-linh-moc-vay-trang.webp',
    alt: 'Váy trắng xòe nhiều lớp phối cùng guốc Uy Linh Mộc trong dáng bước',
    title: 'Váy trắng, đế gỗ nâu',
    caption: 'Váy trắng xòe nhẹ theo dáng bước. Quai trắng của Uy Linh Mộc bắt màu với váy, còn đế nâu tạo điểm nhấn ở chân.',
  },
  {
    id: 're-play-lop-ao-den',
    date: '2026-12-04',
    shoe: shoes[0],
    image: '/got-moc/kham-pha/re-play-lop-ao-den.webp',
    alt: 'Áo đen xuyên thấu, quần short và túi nhỏ phối cùng guốc Re:Play',
    title: 'Phối lớp với tông đen',
    caption: 'Áo xuyên thấu, quần short và túi nhỏ cùng tông đen cho một bản phối nhiều chất liệu. Đế nâu của Re:Play làm điểm nhấn ấm.',
  },
  {
    id: 'wabi-sac-kem',
    date: '2026-12-04',
    shoe: shoes[1],
    image: '/got-moc/kham-pha/wabi-sac-kem.webp',
    alt: 'Lookbook Wabi với áo và váy ngắn tông kem, kèm ảnh cận đôi guốc',
    title: 'Wabi trong gam kem',
    caption: 'Áo và váy ngắn tông kem bắt màu với quai hoa sen của Wabi. Một nét hồng nhỏ ở mũi guốc đủ để giữ điểm nhìn.',
  },
  {
    id: 'uyen-moc-goc-hong',
    date: '2026-12-04',
    shoe: shoes[4],
    image: '/got-moc/kham-pha/uyen-moc-goc-hong.webp',
    alt: 'Bản phối áo kem, váy hồng nhiều lớp và guốc Uyển Mộc bên bình hoa',
    title: 'Một góc hồng dịu',
    caption: 'Áo kem, váy hồng nhiều lớp và một nhành hoa mảnh. Quai pastel của Uyển Mộc nối hai gam màu trong bản phối.',
  },
  {
    id: 'sabi-manh-ghep-xanh',
    date: '2026-12-04',
    shoe: shoes[2],
    image: '/got-moc/kham-pha/sabi-manh-ghep-xanh.webp',
    alt: 'Đôi guốc Sabi có quai denim ghép nhiều sắc xanh và đế gỗ sáng',
    title: 'Những mảnh xanh của Sabi',
    caption: 'Mỗi mảnh denim giữ một sắc xanh riêng. Đường viền sáng chạy giữa các mảng vải và nổi lên trên nền đế gỗ sáng.',
  },
  {
    id: 're-play-net-ve-go',
    date: '2026-12-04',
    shoe: shoes[0],
    image: '/got-moc/kham-pha/re-play-net-ve-go.webp',
    alt: 'Cận cảnh quai đen và những nét vẽ trên đế gỗ nâu của Re:Play',
    title: 'Nét vẽ trên đế gỗ',
    caption: 'Nhìn gần mới thấy những nét vẽ đen chạy dọc thân đế. Quai đen và các chi tiết kim loại bắt nhịp với chúng.',
  },
  {
    id: 'uy-linh-moc-xanh-than',
    date: '2026-12-04',
    shoe: shoes[3],
    image: '/got-moc/kham-pha/uy-linh-moc-xanh-than.webp',
    alt: 'Lookbook Quy với áo khoác xanh than, chân váy xếp ly sáng và guốc Uy Linh Mộc',
    title: 'Xanh than và nếp ly',
    caption: 'Áo khoác xanh than đi cùng chân váy xếp ly màu kem. Uy Linh Mộc giữ nhịp phối gọn gàng với quai sáng và đế gỗ sẫm.',
  },
  {
    id: 'wabi-duong-cong',
    date: '2026-12-04',
    shoe: shoes[1],
    image: '/got-moc/kham-pha/wabi-duong-cong.webp',
    alt: 'Cận cảnh guốc Wabi với quai hoa sen màu kem và đế gỗ khoét cong',
    title: 'Đường cong của Wabi',
    caption: 'Đế gỗ khoét cong để lại một khoảng trống rõ nét ở góc nghiêng. Phía trên, quai hoa sen màu kem ôm lấy sắc hồng ở mũi guốc.',
  },
  {
    id: 'uyen-moc-quai-hoa',
    date: '2026-12-04',
    shoe: shoes[4],
    image: '/got-moc/kham-pha/uyen-moc-quai-hoa.webp',
    alt: 'Cận cảnh đôi Uyển Mộc dưới gấu váy hồng, với quai hoa và đế gỗ sáng',
    title: 'Họa tiết dưới gấu váy',
    caption: 'Gấu váy hồng vừa chạm khung hình, nhường chỗ cho họa tiết hoa trên quai Uyển Mộc. Đế gỗ sáng giữ tổng thể nhẹ màu.',
  },
  {
    id: 'sabi-vay-trang',
    date: '2026-12-04',
    shoe: shoes[2],
    image: '/got-moc/kham-pha/sabi-vay-trang.webp',
    alt: 'Lookbook Sabi với váy trắng, băng đô sáng, túi đen và guốc quai denim',
    title: 'Váy trắng gặp denim',
    caption: 'Váy trắng, băng đô sáng và túi đen để quai Sabi trở thành mảng màu xanh duy nhất trong bản phối.',
  },
  {
    id: 're-play-ao-crop',
    date: '2026-12-04',
    shoe: shoes[0],
    image: '/got-moc/kham-pha/re-play-ao-crop.webp',
    alt: 'Áo crop đen, quần short và ống chân dài phối cùng guốc Re:Play',
    title: 'Một nhịp khác với Re:Play',
    caption: 'Áo crop và quần short làm gọn phần trên, còn ống chân dài kéo điểm nhìn xuống đôi Re:Play. Nét vẽ trên đế lộ rõ ở mũi chân.',
  },
  {
    id: 'uy-linh-moc-de-cham',
    date: '2026-12-04',
    shoe: shoes[3],
    image: '/got-moc/kham-pha/uy-linh-moc-de-cham.webp',
    alt: 'Ảnh cận quai trắng và họa tiết trên đế nâu của guốc Uy Linh Mộc',
    title: 'Họa tiết trên nền gỗ sẫm',
    caption: 'Nhìn từ ngang chân, phần đế nâu của Uy Linh Mộc hiện rõ đường nét hoa văn. Quai trắng trơn tạo khoảng nghỉ cho mắt.',
  },
  {
    id: 'wabi-ben-nhanh-hoa',
    date: '2026-12-04',
    shoe: shoes[1],
    image: '/got-moc/kham-pha/wabi-ben-nhanh-hoa.webp',
    alt: 'Đôi guốc Wabi đặt trên bục sáng cạnh những nhành hoa nhỏ',
    title: 'Wabi bên một nhành hoa',
    caption: 'Nền vải hồng nhạt và nhành hoa nhỏ gợi lại sắc hồng trên quai Wabi. Đế gỗ tối làm rõ dáng cong của đôi guốc.',
  },
  {
    id: 'sabi-tui-nau',
    date: '2026-12-04',
    shoe: shoes[2],
    image: '/got-moc/kham-pha/sabi-tui-nau.webp',
    alt: 'Cận cảnh túi nâu và guốc Sabi quai xanh trong bản phối denim',
    title: 'Túi nâu, quai xanh',
    caption: 'Vải denim, chiếc túi nâu và đế gỗ sáng cùng hiện trong một khung hình. Phối cùng Sabi, mỗi chất liệu giữ một sắc riêng.',
  },
  {
    id: 're-play-goc-nghieng',
    date: '2026-12-04',
    shoe: shoes[0],
    image: '/got-moc/kham-pha/re-play-goc-nghieng.webp',
    alt: 'Dáng nhấc chân nhìn từ bên hông làm nổi bật phần đế Re:Play',
    title: 'Re:Play từ góc nghiêng',
    caption: 'Một dáng nhấc chân để lộ phom đế cao và những nét vẽ ở mặt bên. Nếp vải đen làm nổi phần gỗ nâu trong khung hình.',
  },
  {
    id: 'uyen-moc-ben-canh-dao',
    date: '2026-12-04',
    shoe: shoes[4],
    image: '/got-moc/kham-pha/uyen-moc-ben-canh-dao.webp',
    alt: 'Đôi guốc Uyển Mộc quai pastel đặt cạnh nhành hoa hồng nhạt',
    title: 'Một nhành hoa cho Uyển Mộc',
    caption: 'Cánh hoa hồng nhạt rơi cạnh đôi guốc. Sắc hồng và xanh trên quai nổi lên vừa đủ trên mặt gỗ sáng.',
  },
  {
    id: 'uy-linh-moc-ong-loe',
    date: '2026-12-04',
    shoe: shoes[3],
    image: '/got-moc/kham-pha/uy-linh-moc-ong-loe.webp',
    alt: 'Lookbook Phụng với áo xanh, quần nâu ống loe và guốc Uy Linh Mộc',
    title: 'Ống loe cho một nhịp phố',
    caption: 'Áo xanh và quần nâu ống loe tạo một bản phối có chuyển động. Chừa gấu quần vừa đủ để thấy phần quai sáng của Uy Linh Mộc.',
  },
  {
    id: 'wabi',
    date: '2026-12-01',
    shoe: shoes[1],
    image: '/got-moc/phoi-wabi.webp',
    alt: 'Váy vàng nhạt nhiều lớp phối với guốc Wabi',
    title: 'Một ngày nhẹ như mây',
    caption: 'Váy vàng nhạt nhiều lớp và guốc Wabi quai hoa sen.',
  },
  {
    id: 're-play',
    date: '2026-11-30',
    shoe: shoes[0],
    image: '/got-moc/phoi-re-play.webp',
    alt: 'Áo khoác đen và phụ kiện kim loại phối với guốc Re:Play',
    title: 'Dạo phố cùng Re:Play',
    caption: 'Áo khoác đen, phụ kiện kim loại và đôi đế gỗ vẽ tay.',
  },
  {
    id: 'uyen-moc',
    date: '2026-11-29',
    shoe: shoes[4],
    image: '/got-moc/phoi-uyen-moc.webp',
    alt: 'Áo kem và váy hồng phối với guốc Uyển Mộc',
    title: 'Một chút Nam Phương',
    caption: 'Áo kem, váy hồng và quai mang họa tiết Tứ Quý của Uyển Mộc.',
  },
];
