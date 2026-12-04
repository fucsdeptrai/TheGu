import { Check } from 'lucide-react';
import { shoes, type Shoe } from './catalog';
import { ShoeThumbnail } from './shoe-thumbnail';

export function ShoePicker({ value, onChange }: { value: Shoe; onChange: (shoe: Shoe) => void }) {
  return (
    <div className="shoe-picker" role="group" aria-label="Chọn mẫu guốc">
      {shoes.map(shoe => (
        <button key={shoe.id} type="button" className="shoe-option" aria-pressed={shoe.id === value.id} onClick={() => onChange(shoe)}>
          <span className="shoe-photo">
            <ShoeThumbnail id={shoe.id} />
            {shoe.id === value.id && <span className="shoe-check"><Check size={13} aria-hidden="true" /></span>}
          </span>
          <span>{shoe.name}</span>
        </button>
      ))}
    </div>
  );
}
