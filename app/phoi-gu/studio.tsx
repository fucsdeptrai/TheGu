'use client';

import { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { Check, Sparkles } from 'lucide-react';
import { shoes, shoeLink, type Shoe } from '../catalog';
import { ShoePicker } from '../shoe-picker';
import { FrontPreview, type Outfit } from './front-preview';
import { bodies, pieces, scenes, type Body, type WardrobePhoto } from './wardrobe';

const categories = [
  { id: 'top', name: 'Áo' },
  { id: 'pants', name: 'Quần' },
  { id: 'skirt', name: 'Váy' },
  { id: 'accessory', name: 'Phụ kiện' },
  { id: 'shoe', name: 'Guốc mộc' },
] as const;

type Category = (typeof categories)[number]['id'];

export function Studio() {
  const [selectedShoe, setSelectedShoe] = useState<Shoe>(shoes[1]);
  const [body, setBody] = useState<Body>(bodies[0]);
  const [scene, setScene] = useState(scenes[0]);
  const [category, setCategory] = useState<Category>('top');
  const [outfit, setOutfit] = useState<Outfit>({
    top: pieces.top[1], bottom: pieces.skirt[6], accessory: null,
  });
  const selectedPieces = [
    { item: outfit.top, empty: 'Chưa chọn áo' },
    { item: outfit.bottom, empty: 'Chưa chọn quần hoặc váy' },
    { item: outfit.accessory, empty: 'Chưa chọn phụ kiện' },
  ];

  function selectPiece(slot: keyof Outfit, item: WardrobePhoto) {
    setOutfit(current => ({ ...current, [slot]: current[slot]?.id === item.id ? null : item }));
  }

  return (
    <div className="workbench">
      <section className="studio-preview" aria-label="Xem bản phối">
        <FrontPreview body={body} scene={scene} outfit={outfit} shoe={selectedShoe} />
        <div className="studio-selected">
          {selectedPieces.map(({ item, empty }) => (
            item ? (
              <figure key={empty}>
                <span className="wardrobe-thumb">
                  <Image src={item.image} alt="" fill sizes="(max-width: 660px) 28vw, 150px" />
                </span>
                <figcaption>{item.name}</figcaption>
              </figure>
            ) : <span key={empty} className="studio-empty-piece">{empty}</span>
          ))}
        </div>
      </section>

      <aside className="workbench-side" aria-label="Tủ phối">
        <section className="panel">
          <h2>Người mẫu và khung cảnh</h2>
          <div className="wardrobe-settings">
            <div>
              <p id="body-setting">Vóc dáng</p>
              <div className="wardrobe-buttons" role="group" aria-labelledby="body-setting">
                {bodies.map(item => (
                  <button key={item.id} type="button" aria-pressed={body.id === item.id} onClick={() => setBody(item)}>
                    <Image src={item.image} width={24} height={32} className="body-thumb" alt="" />
                    {item.name}
                    <Check className="wardrobe-check" size={15} aria-hidden="true" />
                  </button>
                ))}
              </div>
            </div>
            <div>
              <p id="scene-setting">Khung cảnh</p>
              <div className="wardrobe-buttons" role="group" aria-labelledby="scene-setting">
                {scenes.map(item => (
                  <button key={item.id} type="button" aria-pressed={scene.id === item.id} onClick={() => setScene(item)}>
                    <Image src={item.image} width={40} height={27} className="scene-thumb" alt="" />
                    {item.name}
                    <Check className="wardrobe-check" size={15} aria-hidden="true" />
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>
        <section className="panel">
          <h2>Tủ đồ</h2>
          <div className="wardrobe-buttons" role="group" aria-label="Loại trang phục và phụ kiện">
            {categories.map(item => (
              <button key={item.id} type="button" aria-pressed={category === item.id} onClick={() => setCategory(item.id)}>{item.name}</button>
            ))}
          </div>
          {category === 'shoe' ? <ShoePicker value={selectedShoe} onChange={setSelectedShoe} /> : (
            <div className="shoe-picker" role="group" aria-label="Chọn món">
              {pieces[category].map(item => {
                const slot = category === 'pants' || category === 'skirt' ? 'bottom' : category;
                const selected = outfit[slot]?.id === item.id;
                return (
                  <button key={item.id} type="button" className="shoe-option" aria-pressed={selected}
                    onClick={() => selectPiece(slot, item)}>
                    <span className="wardrobe-thumb">
                      <Image src={item.image} alt="" fill sizes="(max-width: 660px) 28vw, 150px" />
                      {selected && <span className="shoe-check"><Check size={13} aria-hidden="true" /></span>}
                    </span>
                    <span>{item.name}</span>
                  </button>
                );
              })}
            </div>
          )}
          <div className="panel-actions">
            <Link className="button" href={`/thu-guoc?mau=${selectedShoe.id}`}>
              <Sparkles size={16} aria-hidden="true" /> Thử {selectedShoe.name}
            </Link>
            <a className="text-link" href={shoeLink(selectedShoe.id)}>Xem sản phẩm</a>
          </div>
        </section>
      </aside>
    </div>
  );
}
