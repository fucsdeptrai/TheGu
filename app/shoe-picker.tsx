import { Check } from 'lucide-react';
import { shoes, type Shoe } from './catalog';

export function ShoePicker({ value, onChange }: { value: Shoe; onChange: (shoe: Shoe) => void }) {
  return (
    <div className="wardrobe-buttons" role="group" aria-label="Chọn mẫu guốc">
      {shoes.map(shoe => (
        <button key={shoe.id} type="button" aria-pressed={shoe.id === value.id} onClick={() => onChange(shoe)}>
          {shoe.name}
          <Check className="wardrobe-check" size={15} aria-hidden="true" />
        </button>
      ))}
    </div>
  );
}
