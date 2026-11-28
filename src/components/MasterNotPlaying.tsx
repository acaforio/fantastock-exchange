import Link from "@/components/Link";

/** Pagine personali di gioco (portafoglio, carte) viste dal Master: lui organizza la gara e non gioca */
export function MasterNotPlaying({ title }: { title: string }) {
  return (
    <section className="panel p-8 text-center">
      <p className="kicker">♛ Master</p>
      <h1 className="headline mt-1 text-3xl">{title}</h1>
      <p className="mx-auto mt-3 max-w-xl text-muted">
        Il Master organizza la gara e non gioca: non ha portafoglio né carte e non è contato tra i partecipanti. Per giocare anche tu, registra un
        secondo account da giocatore.
      </p>
      <div className="mt-5 flex flex-wrap justify-center gap-3">
        <Link href="/master" className="btn-primary">
          Pannello Master
        </Link>
        <Link href="/classifiche" className="btn-ghost">
          Classifiche
        </Link>
      </div>
    </section>
  );
}
