"use client";

import * as RadioGroup from "@radix-ui/react-radio-group";
import { Check } from "lucide-react";

import { COLORS, contrastingInk } from "~/lib/colors";

type ColorPickerProps = {
  value: string;
  onValueChange: (color: string) => void;
  id?: string;
  "aria-labelledby"?: string;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean;
};

export function ColorPicker({
  value,
  onValueChange,
  ...props
}: ColorPickerProps) {
  return (
    <RadioGroup.Root
      value={value.toUpperCase()}
      onValueChange={onValueChange}
      loop
      // En el teléfono, los ocho en una fila y tan grandes como quepan.
      className="flex flex-wrap gap-2 pointer-coarse:grid pointer-coarse:max-w-sm pointer-coarse:grid-cols-8 pointer-coarse:gap-1.5"
      {...props}
    >
      {COLORS.map(({ value: color, name }) => (
        <RadioGroup.Item
          key={color}
          value={color}
          aria-label={name}
          className="focus-visible:ring-ring/50 flex size-8 items-center justify-center rounded-full transition-transform duration-150 outline-none focus-visible:ring-[3px] active:scale-[0.96] motion-reduce:active:scale-100 pointer-coarse:aspect-square pointer-coarse:size-auto"
          style={{ backgroundColor: color, color: contrastingInk(color) }}
        >
          <RadioGroup.Indicator>
            <Check strokeWidth={2.5} className="size-4" />
          </RadioGroup.Indicator>
        </RadioGroup.Item>
      ))}
    </RadioGroup.Root>
  );
}
