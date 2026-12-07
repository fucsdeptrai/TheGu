import type { StaticImageData } from 'next/image';
import shape1 from '../../data/wardrobe/studio/shape-1.jpg';
import shape2 from '../../data/wardrobe/studio/shape-2.jpg';
import shape3 from '../../data/wardrobe/studio/shape-3.jpg';
import shape4 from '../../data/wardrobe/studio/shape-4.jpg';
import office from '../../data/wardrobe/studio/office.jpg';
import classroom from '../../data/wardrobe/studio/classroom.jpg';
import park from '../../data/wardrobe/studio/park.jpg';
import room from '../../data/wardrobe/studio/room.jpg';
import brickStreet from '../../data/wardrobe/studio/corner-of-the-street.jpg';
import sunnyStreet from '../../data/wardrobe/studio/street-corner.webp';
import shirt1 from '../../data/wardrobe/studio/shirt-1.jpg';
import shirt2 from '../../data/wardrobe/studio/shirt-2.jpg';
import shirt3 from '../../data/wardrobe/studio/shirt-3.jpg';
import shirt4 from '../../data/wardrobe/studio/shirt-4.jpg';
import shirt5 from '../../data/wardrobe/studio/shirt-5.jpg';
import shirt6 from '../../data/wardrobe/studio/shirt-6.jpg';
import shirt7 from '../../data/wardrobe/studio/shirt-7.jpg';
import shirt8 from '../../data/wardrobe/studio/shirt-8.jpg';
import shirt9 from '../../data/wardrobe/studio/shirt-9.jpg';
import shirt10 from '../../data/wardrobe/studio/shirt-10.jpg';
import pants1 from '../../data/wardrobe/studio/pants-1.jpg';
import pants2 from '../../data/wardrobe/studio/pants-2.jpg';
import pants3 from '../../data/wardrobe/studio/pants-3.jpg';
import pants4 from '../../data/wardrobe/studio/pants-4.jpg';
import pants5 from '../../data/wardrobe/studio/pants-5.jpg';
import pants6 from '../../data/wardrobe/studio/pants-6.jpg';
import pants7 from '../../data/wardrobe/studio/pants-7.jpg';
import pants8 from '../../data/wardrobe/studio/pants-8.jpg';
import pants9 from '../../data/wardrobe/studio/pants-9.jpg';
import pants10 from '../../data/wardrobe/studio/pants-10.jpg';
import skirt1 from '../../data/wardrobe/studio/skirt-1.jpg';
import skirt2 from '../../data/wardrobe/studio/skirt-2.jpg';
import skirt3 from '../../data/wardrobe/studio/skirt-3.jpg';
import skirt4 from '../../data/wardrobe/studio/skirt-4.jpg';
import skirt5 from '../../data/wardrobe/studio/skirt-5.jpg';
import skirt6 from '../../data/wardrobe/studio/skirt-6.jpg';
import skirt7 from '../../data/wardrobe/studio/skirt-7.jpg';
import skirt8 from '../../data/wardrobe/studio/skirt-8.jpg';
import accessory1 from '../../data/wardrobe/studio/acessories-1.jpg';
import accessory2 from '../../data/wardrobe/studio/acessories-2.jpg';
import accessory3 from '../../data/wardrobe/studio/acessories-3.jpg';
import accessory4 from '../../data/wardrobe/studio/acessories-4.jpg';
import accessory5 from '../../data/wardrobe/studio/acessories-5.jpg';

export type WardrobePhoto = { id: string; name: string; image: StaticImageData };

export const bodies = [
  { id: 'shape-1', name: 'Dáng 1', image: shape1 },
  { id: 'shape-2', name: 'Dáng 2', image: shape2 },
  { id: 'shape-3', name: 'Dáng 3', image: shape3 },
  { id: 'shape-4', name: 'Dáng 4', image: shape4 },
] as const satisfies readonly WardrobePhoto[];

export type Body = (typeof bodies)[number];

export const scenes: WardrobePhoto[] = [
  { id: 'office', name: 'Công sở', image: office },
  { id: 'classroom', name: 'Lớp học', image: classroom },
  { id: 'park', name: 'Công viên', image: park },
  { id: 'room', name: 'Phòng khách', image: room },
  { id: 'brick-street', name: 'Phố gạch đỏ', image: brickStreet },
  { id: 'sunny-street', name: 'Góc phố nắng', image: sunnyStreet },
];

export const pieces = {
  top: [
    { id: 'shirt-1', name: 'Áo vàng viền ren', image: shirt1 },
    { id: 'shirt-2', name: 'Áo trắng cổ tròn', image: shirt2 },
    { id: 'shirt-3', name: 'Áo trễ vai hồng', image: shirt3 },
    { id: 'shirt-4', name: 'Áo ô liu chiết eo', image: shirt4 },
    { id: 'shirt-5', name: 'Áo cổ ve nâu', image: shirt5 },
    { id: 'shirt-6', name: 'Áo kem tay loe', image: shirt6 },
    { id: 'shirt-7', name: 'Áo xanh phối corset', image: shirt7 },
    { id: 'shirt-8', name: 'Áo sát nách đỏ rượu', image: shirt8 },
    { id: 'shirt-9', name: 'Áo đen tay loe', image: shirt9 },
    { id: 'shirt-10', name: 'Áo lệch vai xanh navy', image: shirt10 },
  ],
  pants: [
    { id: 'pants-1', name: 'Jeans đen ống rộng', image: pants1 },
    { id: 'pants-2', name: 'Quần đen ống loe', image: pants2 },
    { id: 'pants-3', name: 'Quần kem xếp ly', image: pants3 },
    { id: 'pants-4', name: 'Quần nâu vạt chéo', image: pants4 },
    { id: 'pants-5', name: 'Quần trắng lưng thun', image: pants5 },
    { id: 'pants-6', name: 'Quần trắng ống loe', image: pants6 },
    { id: 'pants-7', name: 'Jeans xanh ống loe', image: pants7 },
    { id: 'pants-8', name: 'Quần tây nâu ống rộng', image: pants8 },
    { id: 'pants-9', name: 'Quần short đen', image: pants9 },
    { id: 'pants-10', name: 'Quần lửng denim', image: pants10 },
  ],
  skirt: [
    { id: 'skirt-1', name: 'Váy kem kèm thắt lưng', image: skirt1 },
    { id: 'skirt-2', name: 'Váy ngắn denim', image: skirt2 },
    { id: 'skirt-3', name: 'Váy nâu xếp ly', image: skirt3 },
    { id: 'skirt-4', name: 'Váy xám viền ren', image: skirt4 },
    { id: 'skirt-5', name: 'Váy đen xếp ly', image: skirt5 },
    { id: 'skirt-6', name: 'Váy kem thắt nơ', image: skirt6 },
    { id: 'skirt-7', name: 'Váy dài dáng rủ', image: skirt7 },
    { id: 'skirt-8', name: 'Váy dài xếp ly', image: skirt8 },
  ],
  accessory: [
    { id: 'accessory-1', name: 'Kính đen', image: accessory1 },
    { id: 'accessory-2', name: 'Túi đeo vai nâu', image: accessory2 },
    { id: 'accessory-3', name: 'Túi đeo vai kem', image: accessory3 },
    { id: 'accessory-4', name: 'Khuyên tai vàng', image: accessory4 },
    { id: 'accessory-5', name: 'Đồng hồ mặt tròn', image: accessory5 },
  ],
} satisfies Record<string, WardrobePhoto[]>;
