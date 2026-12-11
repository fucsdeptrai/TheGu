'use client';

import { useRef, useState } from 'react';
import Image from 'next/image';
import { ArrowUpRight, Check, ChevronDown, Sparkles } from 'lucide-react';
import { shoes, shoeImage, shoeLink, type Shoe } from '../catalog';
import { ShoePicker } from '../shoe-picker';
import { TransitionLink } from '../transition-link';
import { FrontPreview } from './front-preview';
import { lookKey, type Outfit, type StudioLook } from './look';
import { StudioMagnifier } from './studio-magnifier';
import { bodies, pieces, scenes, type Body, type WardrobePhoto } from './wardrobe';

const categories = [
  { id: 'top', name: 'Áo' },
  { id: 'pants', name: 'Quần' },
  { id: 'skirt', name: 'Váy' },
  { id: 'shoe', name: 'Guốc mộc' },
] as const;

type Category = (typeof categories)[number]['id'];
type Setting = 'body' | 'scene';

const itemSizes = '(max-width: 760px) 31vw, (max-width: 1300px) 13vw, 145px';
const settings = [
  { id: 'body', label: 'Vóc dáng' },
  { id: 'scene', label: 'Khung cảnh' },
] as const;

export function Studio({ initialLook }: { initialLook: StudioLook | null }) {
  const [selectedShoe, setSelectedShoe] = useState<Shoe>(initialLook?.shoe ?? shoes[1]);
  const [body, setBody] = useState<Body>(initialLook?.body ?? bodies[0]);
  const [scene, setScene] = useState(initialLook?.scene ?? scenes[4]);
  const [setting, setSetting] = useState<Setting | null>(null);
  const [category, setCategory] = useState<Category>('top');
  const [outfit, setOutfit] = useState<Outfit>(initialLook?.outfit ?? {
    top: pieces.top[1], bottom: pieces.skirt[6],
  });
  const previewRef = useRef<HTMLElement>(null);
  const selectedPieces = [outfit.top, outfit.bottom].filter(item => item !== null);

  function selectPiece(slot: keyof Outfit, item: WardrobePhoto) {
    setOutfit(current => ({ ...current, [slot]: current[slot]?.id === item.id ? null : item }));
  }

  return (
    <div className="workbench">
      <section ref={previewRef} className="studio-preview" aria-label="Xem bản phối">
        <FrontPreview body={body} scene={scene} outfit={outfit} shoe={selectedShoe} />
        <StudioMagnifier previewRef={previewRef} />
        <div className="studio-shoe-bar">
          <a className="studio-shoe-link" href={shoeLink(selectedShoe.id)} aria-label={`Xem sản phẩm guốc ${selectedShoe.name}`}>
            <span className="studio-shoe-thumb">
              <Image src={shoeImage(selectedShoe.id)} alt="" fill sizes="64px" />
            </span>
            <span className="studio-shoe-label">
              <span>Guốc đang phối</span>
              <strong>{selectedShoe.name} <ArrowUpRight size={14} aria-hidden="true" /></strong>
            </span>
          </a>
          <div className="studio-try-actions">
            <TransitionLink className="button studio-try-on" href={`/thu-guoc?${new URLSearchParams({ phoi: lookKey({ body, scene, outfit, shoe: selectedShoe }) })}`}>
              <Sparkles size={16} aria-hidden="true" /> Thử bản phối
            </TransitionLink>
            <TransitionLink className="studio-try-shoe" href={`/thu-guoc?mau=${selectedShoe.id}`}>Chỉ thử guốc</TransitionLink>
          </div>
        </div>
      </section>

      <aside className="workbench-side" aria-label="Tùy chỉnh bản phối">
        <div className="studio-settings">
          <div className="studio-setting-buttons">
            {settings.map(({ id, label }) => {
              const item = id === 'body' ? body : scene;
              return (
                <button key={id} id={`studio-${id}-button`} type="button" className="studio-setting"
                  aria-expanded={setting === id} aria-controls={`studio-${id}-options`}
                  onClick={() => setSetting(current => current === id ? null : id)}>
                  <span className={`studio-setting-photo studio-setting-photo-${id}`}>
                    <Image src={item.image} alt="" fill sizes="48px" />
                  </span>
                  <span className="studio-setting-label"><span>{label}</span><strong>{item.name}</strong></span>
                  <ChevronDown className="studio-setting-chevron" size={16} aria-hidden="true" />
                </button>
              );
            })}
          </div>
          <div className="studio-options studio-body-options" id="studio-body-options" role="group"
            aria-labelledby="studio-body-button" hidden={setting !== 'body'}>
            {setting === 'body' && bodies.map(item => (
              <StudioOption key={item.id} name={item.name} image={item.image} selected={body.id === item.id} onClick={() => setBody(item)} />
            ))}
          </div>
          <div className="studio-options studio-scene-options" id="studio-scene-options" role="group"
            aria-labelledby="studio-scene-button" hidden={setting !== 'scene'}>
            {setting === 'scene' && scenes.map(item => (
              <StudioOption key={item.id} name={item.name} image={item.image} selected={scene.id === item.id} onClick={() => setScene(item)} />
            ))}
          </div>
        </div>

        <section className="studio-wardrobe" aria-labelledby="studio-wardrobe-heading">
          <h2 id="studio-wardrobe-heading">Tủ đồ</h2>
          <div className="studio-categories" role="group" aria-label="Danh mục tủ đồ">
            {categories.map(item => (
              <button key={item.id} type="button" aria-pressed={category === item.id} onClick={() => setCategory(item.id)}>{item.name}</button>
            ))}
          </div>
          {category === 'shoe' ? <ShoePicker value={selectedShoe} onChange={setSelectedShoe} /> : (
            <div className="studio-options" role="group" aria-label="Chọn món">
              {pieces[category].map(item => {
                const slot = category === 'pants' || category === 'skirt' ? 'bottom' : category;
                return (
                  <StudioOption key={item.id} name={item.name} image={item.image} selected={outfit[slot]?.id === item.id}
                    onClick={() => selectPiece(slot, item)} />
                );
              })}
            </div>
          )}
          {selectedPieces.length > 0 && (
            <div className="studio-outfit">
              <p id="studio-outfit-label">Đang phối</p>
              <ul aria-labelledby="studio-outfit-label">
                {selectedPieces.map(item => <li key={item.id}>{item.name}</li>)}
              </ul>
            </div>
          )}
        </section>
      </aside>
    </div>
  );
}

function StudioOption({ name, image, selected, onClick }: Pick<WardrobePhoto, 'name' | 'image'> & {
  selected: boolean;
  onClick: () => void;
}) {
  return (
    <button type="button" className="studio-option" aria-pressed={selected} onClick={onClick}>
      <span className="studio-option-photo">
        <Image src={image} alt="" fill sizes={itemSizes} />
        {selected && <span className="studio-option-check"><Check size={14} aria-hidden="true" /></span>}
      </span>
      <span>{name}</span>
    </button>
  );
}
