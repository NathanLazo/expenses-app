"use client";

import * as RadioGroup from "@radix-ui/react-radio-group";

import { cn } from "~/lib/utils";

const CELL_CLASS =
  "focus-visible:ring-ring/50 size-10 rounded-md border text-center text-lg transition-[background-color,border-color,transform] duration-150 outline-none focus-visible:ring-[3px] active:scale-[0.96] motion-reduce:active:scale-100";

const SELECTED_CLASS = "bg-accent border-ring";

/** Un emoji puede ocupar varios caracteres: se queda el último completo. */
const lastSymbol = (text: string) =>
  Array.from(
    new Intl.Segmenter("es", { granularity: "grapheme" }).segment(text.trim()),
  ).at(-1)?.segment;

type IconPickerProps = {
  options: readonly string[];
  value: string;
  onValueChange: (icon: string) => void;
  id?: string;
  "aria-labelledby"?: string;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean;
};

/** Emojis sugeridos y un espacio para escribir cualquier otro. */
export function IconPicker({
  options,
  value,
  onValueChange,
  ...props
}: IconPickerProps) {
  const isOther = !options.includes(value);

  return (
    <RadioGroup.Root
      value={value}
      onValueChange={onValueChange}
      loop
      className="flex flex-wrap gap-2"
      {...props}
    >
      {options.map((icon) => (
        <RadioGroup.Item
          key={icon}
          value={icon}
          className={cn(
            CELL_CLASS,
            value === icon ? SELECTED_CLASS : "hover:bg-accent/50",
          )}
        >
          {icon}
        </RadioGroup.Item>
      ))}
      <input
        type="text"
        autoComplete="off"
        aria-label="Otro emoji"
        placeholder="+"
        value={isOther ? value : ""}
        onFocus={(event) => event.target.select()}
        onChange={(event) => {
          const icon = lastSymbol(event.target.value);
          if (icon) onValueChange(icon);
        }}
        className={cn(
          CELL_CLASS,
          "placeholder:text-muted-foreground bg-transparent p-0 active:scale-100",
          isOther ? SELECTED_CLASS : "border-dashed",
        )}
      />
    </RadioGroup.Root>
  );
}
