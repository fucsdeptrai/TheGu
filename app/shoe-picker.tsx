import Image from 'next/image';
import { Check } from 'lucide-react';
import { shoeImage, shoes, type Shoe } from './catalog';

export function ShoePicker({ value, onChange }: { value: Shoe; onChange: (shoe: Shoe) => void }) {
  return (
    <div className="studio-options" role="group" aria-label="Chọn mẫu guốc">
      {shoes.map(shoe => {
        const selected = shoe.id === value.id;
        return (
          <button key={shoe.id} type="button" className="studio-option" aria-pressed={selected} onClick={() => onChange(shoe)}>
            <span className="studio-option-photo">
              <Image src={shoeImage(shoe.id)} alt="" fill sizes="(max-width: 760px) 31vw, (max-width: 1300px) 13vw, 145px" />
              {selected && <span className="studio-option-check"><Check size={14} aria-hidden="true" /></span>}
            </span>
            <span>{shoe.name}</span>
          </button>
        );
      })}
    </div>
  );
}
