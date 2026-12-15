import { useId, useRef, useState } from "react";
import { Input } from "@/components/ui/input";
import { matchSuggestions } from "@/lib/field-suggestions";
import { cn } from "@/lib/utils";

/**
 * Text field that offers ready-made answers: clicking it lists them, typing
 * narrows the list, clicking one fills the field, and any other text stays as typed.
 */
export function SuggestInput({
  value,
  onChange,
  options,
  className,
  wrapperClassName,
  placeholder,
  "aria-label": ariaLabel,
}: {
  value: string;
  onChange: (value: string) => void;
  options: string[];
  className?: string;
  wrapperClassName?: string;
  placeholder?: string;
  "aria-label"?: string;
}) {
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  // Until the person types, an already filled field still lists every option.
  const [typed, setTyped] = useState(false);
  const [active, setActive] = useState(-1);
  // Long lists stay short on screen; typing reaches the rest.
  const shown = (typed ? matchSuggestions(options, value) : options).slice(0, 60);
  const expanded = open && shown.length > 0;

  const pick = (option: string) => {
    onChange(option);
    setOpen(false);
    setTyped(false);
    setActive(-1);
  };

  return (
    <div className={cn("relative", wrapperClassName)}>
      <Input
        ref={inputRef}
        role={options.length > 0 ? "combobox" : undefined}
        aria-label={ariaLabel}
        aria-expanded={options.length > 0 ? expanded : undefined}
        aria-controls={expanded ? listId : undefined}
        aria-autocomplete={options.length > 0 ? "list" : undefined}
        autoComplete="off"
        value={value}
        placeholder={placeholder}
        className={className}
        onFocus={() => setOpen(true)}
        onClick={() => setOpen(true)}
        onBlur={() => {
          // Close after the focus has settled: removing the list while focus is
          // moving makes the dialog pull focus away from the field just clicked.
          window.setTimeout(() => {
            if (document.activeElement === inputRef.current) return;
            setOpen(false);
            setTyped(false);
            setActive(-1);
          }, 0);
        }}
        onChange={(event) => {
          onChange(event.target.value);
          setTyped(true);
          setOpen(true);
          setActive(-1);
        }}
        onKeyDown={(event) => {
          if (shown.length === 0) return;
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            setOpen(true);
            const step = event.key === "ArrowDown" ? 1 : -1;
            setActive((index) => (index + step + shown.length) % shown.length);
          } else if (event.key === "Enter" && expanded) {
            const option = shown[active];
            if (option !== undefined) {
              event.preventDefault();
              pick(option);
            }
          }
        }}
      />
      {expanded && (
        <ul
          id={listId}
          role="listbox"
          aria-label={ariaLabel ? `Opções de ${ariaLabel}` : "Opções"}
          className="absolute left-0 right-0 top-full z-50 mt-1 max-h-48 overflow-y-auto rounded-md border bg-popover p-1 text-popover-foreground shadow-md"
        >
          {shown.map((option, index) => (
            <li
              key={option}
              role="option"
              aria-selected={index === active}
              // Keep the field focused so the click lands before it closes.
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => pick(option)}
              className={cn(
                "cursor-pointer rounded-sm px-2 py-1.5 text-sm hover:bg-accent hover:text-accent-foreground",
                index === active && "bg-accent text-accent-foreground",
              )}
            >
              {option}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
