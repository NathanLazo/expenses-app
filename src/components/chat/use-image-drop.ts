"use client";

import { type DragEvent, useRef, useState } from "react";

const hasFiles = (event: DragEvent) =>
  event.dataTransfer.types.includes("Files");

/** Soltar archivos en cualquier parte de una zona. */
export function useImageDrop(onFiles: (files: File[]) => void) {
  const [isDropping, setIsDropping] = useState(false);
  // Al pasar sobre un hijo el navegador avisa que se salió del padre: se cuentan
  // las entradas para no parpadear.
  const depth = useRef(0);

  const end = () => {
    depth.current = 0;
    setIsDropping(false);
  };

  return {
    isDropping,
    dropProps: {
      onDragEnter: (event: DragEvent) => {
        if (!hasFiles(event)) return;
        depth.current += 1;
        setIsDropping(true);
      },
      onDragOver: (event: DragEvent) => {
        // Sin esto el navegador abre la imagen y se pierde la conversación.
        if (hasFiles(event)) event.preventDefault();
      },
      onDragLeave: (event: DragEvent) => {
        if (!hasFiles(event)) return;
        depth.current -= 1;
        if (depth.current <= 0) end();
      },
      onDrop: (event: DragEvent) => {
        if (!hasFiles(event)) return;
        event.preventDefault();
        end();
        onFiles([...event.dataTransfer.files]);
      },
    },
  };
}
