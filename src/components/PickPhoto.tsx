import { useRef, type ReactNode } from "react";
import { Button } from "./Button";

type Props = {
  onPick: (files: File[]) => void;
  children: ReactNode;
  /** Opens the camera right away on a phone. */
  camera?: boolean;
  /** Lets you pick several photos at once. */
  multiple?: boolean;
  variant?: "primary" | "quiet";
  className?: string;
};

/** A button that opens the camera or the photo picker. */
export function PickPhoto({ onPick, children, camera, multiple, variant, className }: Props) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <Button variant={variant} className={className} onClick={() => input.current?.click()}>
        {children}
      </Button>
      <input
        ref={input}
        type="file"
        accept="image/*"
        capture={camera ? "environment" : undefined}
        multiple={multiple}
        hidden
        onChange={(e) => {
          // Photos are numbered in the order they were taken, so sorting by name keeps the pages in order.
          const files = [...(e.target.files ?? [])].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
          e.target.value = ""; // so the same photo can be picked again
          if (files.length) onPick(files);
        }}
      />
    </>
  );
}
