// Codes promo : prix unitaire (centimes) par produit. Partagé client (affichage) / serveur (source de vérité).
export const PROMO_CODES: Record<string, { label: string; until?: string; prices: Record<string, number> }> = {
  DISTINCTION: { label: 'Tarif Église La Rencontre', prices: { tshirt: 1990 } },
  NOEL: {
    label: 'Prix spécial Noël',
    until: '2027-01-06T23:59:59+01:00',
    prices: { livre: 1399, epub: 600, livre_epub: 1899 },
  },
}

/** Prix promo en centimes, ou null si le code est inconnu, expiré ou non applicable au produit. */
export function promoPrice(code: string | null | undefined, product: string, now = new Date()): number | null {
  const promo = code ? PROMO_CODES[code.trim().toUpperCase()] : undefined
  if (!promo || (promo.until && now > new Date(promo.until))) return null
  return promo.prices[product] ?? null
}
