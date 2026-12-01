import React, { useState, useEffect } from 'react';

export function formatNumberWithCommas(value: number): string {
  if (!Number.isFinite(value)) return '0';
  const rounded = Number(value.toFixed(2));
  const parts = String(rounded).split('.');
  parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return parts.join('.');
}

interface FormattedNumberInputProps {
  value: number;
  onChange: (newValue: number) => void;
  /** Amount to increment/decrement when pressing ArrowUp / ArrowDown */
  step?: number;
  min?: number;
  max?: number;
  placeholder?: string;
  className?: string;
  title?: string;
}

export const FormattedNumberInput: React.FC<FormattedNumberInputProps> = ({
  value,
  onChange,
  step = 50,
  min,
  max,
  placeholder = '0',
  className = '',
  title,
}) => {
  const [isFocused, setIsFocused] = useState(false);
  const [text, setText] = useState<string>(() => formatNumberWithCommas(value));

  useEffect(() => {
    if (!isFocused) {
      setText(formatNumberWithCommas(value));
    } else {
      const currentParsed = parseFloat(text.replace(/,/g, ''));
      if (
        Number.isNaN(currentParsed) ||
        Math.abs(currentParsed - value) > 0.005
      ) {
        setText(formatNumberWithCommas(value));
      }
    }
  }, [value, isFocused]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value.replace(/,/g, '');
    if (!/^-?\d*\.?\d*$/.test(raw)) {
      return;
    }

    if (raw === '' || raw === '-' || raw === '.' || raw === '-.') {
      setText(raw);
      onChange(0);
      return;
    }

    const [intPart, decPart] = raw.split('.');
    const sign = intPart.startsWith('-') ? '-' : '';
    const digits = sign ? intPart.slice(1) : intPart;
    const normalizedDigits = digits.replace(/^0+(?=\d)/, '');
    const formattedInt =
      sign + normalizedDigits.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    const nextDisplay =
      decPart !== undefined ? `${formattedInt}.${decPart}` : formattedInt;

    setText(nextDisplay);

    const parsed = parseFloat(raw);
    if (!Number.isNaN(parsed)) {
      onChange(parsed);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      const delta = e.key === 'ArrowUp' ? step : -step;
      let next = Number((value + delta).toFixed(2));
      if (min !== undefined) next = Math.max(min, next);
      if (max !== undefined) next = Math.min(max, next);
      setText(formatNumberWithCommas(next));
      onChange(next);
    }
  };

  const handleBlur = () => {
    setIsFocused(false);
    let finalVal = value;
    if (min !== undefined) finalVal = Math.max(min, finalVal);
    if (max !== undefined) finalVal = Math.min(max, finalVal);
    setText(formatNumberWithCommas(finalVal));
    if (finalVal !== value) {
      onChange(finalVal);
    }
  };

  return (
    <input
      type="text"
      inputMode="decimal"
      value={text}
      placeholder={placeholder}
      title={title}
      onFocus={() => setIsFocused(true)}
      onBlur={handleBlur}
      onChange={handleChange}
      onKeyDown={handleKeyDown}
      className={className}
    />
  );
};
