// Schermata di attesa mentre la pagina si prepara
export default function Loading() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Caricamento">
      <div className="h-10 w-64 animate-pulse rounded-lg bg-panel-2" />
      <div className="panel h-48 animate-pulse" />
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="panel h-64 animate-pulse" />
        <div className="panel h-64 animate-pulse" />
      </div>
    </div>
  );
}
