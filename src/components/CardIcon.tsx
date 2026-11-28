import { CARDS, type CardType } from "@/lib/cards-catalog";
import { cardName } from "@/lib/card-texts";
import { getLocale } from "@/i18n/server";

// Icona delle carte (illustrazioni Fluent Emoji, uguali su tutti i dispositivi); nome della carta nella lingua di chi guarda
export async function CardIcon({ type, size = 18, className = "", title }: { type: CardType; size?: number; className?: string; title?: string }) {
  const name = cardName(type, await getLocale());
  return (
    // eslint-disable-next-line @next/next/no-img-element -- piccolo SVG statico
    <img
      src={CARDS[type].icon}
      alt={name}
      title={title ?? name}
      width={size}
      height={size}
      className={`inline-block align-[-0.2em] ${className}`}
    />
  );
}
