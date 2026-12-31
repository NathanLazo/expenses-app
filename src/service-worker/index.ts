/**
 * Las primeras versiones de la app guardaban páginas y respuestas en el equipo.
 * Ya no se guarda nada privado: al activarse, ésta borra lo que haya quedado.
 */
self.addEventListener("activate", (event) => {
  const clean = async () => {
    const names = await caches.keys();
    const stale = names.filter((name) => !name.includes("precache"));
    await Promise.all(stale.map((name) => caches.delete(name)));
  };
  // Los tipos de un service worker chocan con los de la página, que son los que
  // usa el resto del proyecto.
  (event as Event & { waitUntil(work: Promise<void>): void }).waitUntil(
    clean(),
  );
});
