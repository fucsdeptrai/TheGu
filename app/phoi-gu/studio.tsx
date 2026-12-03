'use client';

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import Link from 'next/link';
import { Check, Sparkles } from 'lucide-react';
import { shoes, shoeLink, type Shoe } from '../catalog';
import { ShoePicker } from '../shoe-picker';
import { bodies, categories, fittedShoeLayer, layerImage, pieces, scenes, type Body, type Category, type Scene } from './wardrobe';

const views = [
  { name: 'Ngang trái', angle: -90 },
  { name: 'Chéo trái', angle: -45 },
  { name: 'Chính diện', angle: 0 },
  { name: 'Chéo phải', angle: 45 },
  { name: 'Ngang phải', angle: 90 },
];
const step = 45;
const rackPixelsPerStep = 36;
const dragPixelsPerStep = 64;

export function Studio() {
  const [selectedShoe, setSelectedShoe] = useState<Shoe>(shoes[1]);
  const [body, setBody] = useState<Body>('dang-thon');
  const [scene, setScene] = useState<Scene>(scenes[0]);
  const [category, setCategory] = useState<Category>('top');
  const [clothes, setClothes] = useState<Record<Exclude<Category, 'shoe'>, string | null>>({
    top: 'ao-so-mi', bottom: 'vay-dai', accessory: null,
  });
  const wearsAoDai = clothes.top === 'ao-dai';
  const layers = [clothes.bottom, wearsAoDai ? null : clothes.top, clothes.accessory]
    .filter((item): item is string => item !== null);
  const options = category === 'shoe' ? [] : pieces[category].map(item => ({
    ...item,
    image: layerImage(body, item.id, 'thumbnailAngle' in item ? item.thumbnailAngle : 0),
  }));
  const hasWardrobeImages = category === 'shoe' || options.some(item => item.image);

  function selectPiece(category: Exclude<Category, 'shoe'>, id: string) {
    setClothes(current => {
      if (current[category] === id) return { ...current, [category]: null };
      if (id === 'ao-dai') return { ...current, top: id, bottom: null };
      if (category === 'bottom' && current.top === 'ao-dai') {
        return { ...current, top: null, bottom: id };
      }
      return { ...current, [category]: id };
    });
  }

  return (
    <div className="workbench">
      <AngleViewer body={body} scene={scene} layers={layers} shoe={selectedShoe} wearsAoDai={wearsAoDai} />
      <aside className="workbench-side" aria-label="Tủ phối">
        <section className="panel">
          <h2>Người mẫu và khung cảnh</h2>
          <div className="wardrobe-settings">
            <div>
              <p id="body-setting">Vóc dáng</p>
              <div className="wardrobe-buttons" role="group" aria-labelledby="body-setting">
                {bodies.map(item => (
                  <button key={item.id} type="button" aria-pressed={body === item.id} onClick={() => setBody(item.id)}>{item.name}</button>
                ))}
              </div>
            </div>
            <div>
              <p id="scene-setting">Khung cảnh</p>
              <div className="wardrobe-buttons scene-options" role="group" aria-labelledby="scene-setting">
                {scenes.map(item => (
                  <button key={item.id} type="button" aria-pressed={scene.id === item.id} onClick={() => setScene(item)}>
                    <span className="scene-thumb" style={{ backgroundImage: `url(${item.image.src})` }} aria-hidden="true" />
                    {item.name}
                    {scene.id === item.id && <Check size={17} strokeWidth={1.8} aria-hidden="true" />}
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
          {!hasWardrobeImages && <p className="panel-note">Chưa có ảnh ghép.</p>}
          {category === 'shoe' ? <ShoePicker value={selectedShoe} onChange={setSelectedShoe} /> : (
            <div className="shoe-picker" role="group" aria-label="Chọn món">
              {options.map(item => (
                <button key={item.id} type="button" className="shoe-option" aria-pressed={clothes[category] === item.id}
                  disabled={!item.image} onClick={() => selectPiece(category, item.id)}>
                  <span className="wardrobe-thumb" data-category={category} data-piece={item.id} aria-hidden="true"
                    style={item.image ? { backgroundImage: `url(${item.image.src})` } : undefined}>
                    {clothes[category] === item.id && <span className="shoe-check"><Check size={13} aria-hidden="true" /></span>}
                  </span>
                  <span>{item.name}</span>
                </button>
              ))}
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

function AngleViewer({ body, scene, layers, shoe, wearsAoDai }: {
  body: Body; scene: Scene; layers: string[]; shoe: Shoe; wearsAoDai: boolean;
}) {
  const [index, setIndex] = useState(2);
  const view = views[index];
  const base = wearsAoDai ? 'ao-dai' : 'body';
  const viewStatus = layerImage(body, base, view.angle) ? '' : ' · Chưa có ảnh';
  const angle = useRef(0);
  const rack = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: number; x: number } | null>(null);

  useEffect(() => {
    for (const image of stage.current?.querySelectorAll('img') ?? []) {
      void image.decode().catch(() => {});
    }
  }, []);

  function setAngle(value: number) {
    angle.current = Math.max(-90, Math.min(90, value));
    rack.current?.style.setProperty('--rack-offset', `${angle.current / step * rackPixelsPerStep}px`);
    setIndex(Math.round((angle.current + 90) / step));
  }

  function beginDrag(event: PointerEvent<HTMLDivElement>) {
    if (!event.isPrimary || event.button !== 0 || drag.current) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { id: event.pointerId, x: event.clientX };
  }

  function moveDrag(event: PointerEvent<HTMLDivElement>) {
    if (drag.current?.id !== event.pointerId) return;
    const distance = event.clientX - drag.current.x;
    drag.current.x = event.clientX;
    setAngle(angle.current + distance / dragPixelsPerStep * step);
  }

  function endDrag(event: PointerEvent<HTMLDivElement>) {
    if (drag.current?.id !== event.pointerId) return;
    drag.current = null;
    setAngle(Math.round(angle.current / step) * step);
  }

  function moveWithKeyboard(event: KeyboardEvent<HTMLDivElement>) {
    const angles: Record<string, number> = {
      ArrowLeft: view.angle - step,
      ArrowDown: view.angle - step,
      ArrowRight: view.angle + step,
      ArrowUp: view.angle + step,
      Home: -90,
      End: 90,
    };
    if (!Object.hasOwn(angles, event.key)) return;
    event.preventDefault();
    setAngle(angles[event.key]);
  }

  return (
    <section className="angle-preview" aria-label="Xem bản phối theo góc">
      <div className="angle-stage" ref={stage} style={{ backgroundImage: `url(${scene.image.src})` }}>
        {views.map((frame, i) => {
          const model = layerImage(body, base, frame.angle);
          const fittedShoe = fittedShoeLayer(body, shoe.id, frame.angle, wearsAoDai);
          return (
            <div className="angle-frame" key={frame.angle} hidden={i !== index} data-angle={frame.angle}
              data-has-body={!!model}>
              {model && <>
                <img src={model.src} data-fitted-base data-mirrored={model.mirrored || undefined}
                  alt={`Người mẫu mang guốc ${shoe.name} · ${frame.name.toLowerCase()}`} />
                <img src={fittedShoe.src} data-mirrored={fittedShoe.mirrored || undefined} alt="" />
              </>}
              {layers.map(item => {
                const image = layerImage(body, item, frame.angle);
                return image && <img key={item} src={image.src} data-mirrored={image.mirrored || undefined} alt="" />;
              })}
            </div>
          );
        })}
      </div>
      <div className="angle-controls">
        <span className="angle-readout" aria-hidden="true">{view.name} · {view.angle}°{viewStatus}</span>
        <div className="angle-rack" ref={rack} role="slider" tabIndex={0} aria-label="Đổi góc nhìn" aria-describedby="angle-hint"
          aria-valuemin={-90} aria-valuemax={90} aria-valuenow={view.angle} aria-valuetext={view.name + viewStatus}
          onPointerDown={beginDrag} onPointerMove={moveDrag} onPointerUp={endDrag} onPointerCancel={endDrag}
          onLostPointerCapture={endDrag} onKeyDown={moveWithKeyboard}>
          <span className="angle-window" aria-hidden="true"><span className="angle-teeth" /></span>
        </div>
        <p id="angle-hint">Kéo ngang để đổi góc</p>
      </div>
    </section>
  );
}
