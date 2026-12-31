"use client";

import { useEffect } from "react";

import { Button } from "~/components/ui/button";

const reload = () => window.location.reload();

export function Reconnect() {
  useEffect(() => {
    window.addEventListener("online", reload);
    return () => window.removeEventListener("online", reload);
  }, []);

  return (
    <Button className="h-11 w-full text-base" onClick={reload}>
      Reintentar
    </Button>
  );
}
