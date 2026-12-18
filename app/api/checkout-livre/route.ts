import { NextRequest, NextResponse } from 'next/server'
import Stripe from 'stripe'
import { createClient } from '@supabase/supabase-js'
import { promoPrice } from '@/lib/promo'

// ⚠️ À ajuster quand le poids réel est mesuré
const TSHIRT_WEIGHT_G = 300

function mrRelayCost(weightG: number): number {
  if (weightG <=  500) return  410
  if (weightG <= 2000) return  451
  return 671
}
function mrHomeCost(weightG: number): number {
  if (weightG <=  500) return  749
  if (weightG <= 2000) return  948
  return 1634
}

const PRODUCTS = {
  tshirt: {
    name: 'T-shirt Distinction — Le Scribe',
    description: 'T-shirt · Col rond · Impression sérigraphiée',
    amount: 2490,
    shipping: true,
    shippingAmount: 0,
    mrAmount: 410,
    homeAmount: 749,
  },
  epub: {
    name: 'L\'urgence des temps — EPUB',
    description: 'Livre numérique · Téléchargement immédiat après paiement',
    amount: 900,
    shipping: false,
    shippingAmount: 0,
    mrAmount: 0,
  },
  livre: {
    name: 'L\'urgence des temps — Livre physique',
    description: 'Éditions Le Scribe · 211 pages · Expédié sous 3–5 jours ouvrés',
    amount: 1899,
    shipping: true,
    shippingAmount: 300,
    mrAmount: 410,
    homeAmount: 749,
  },
  livre_epub: {
    name: 'L\'urgence des temps — Livre physique + EPUB',
    description: 'Éditions Le Scribe · 211 pages · EPUB envoyé par email · Livre expédié sous 3–5 jours ouvrés',
    amount: 2799,
    shipping: true,
    shippingAmount: 300,
    mrAmount: 410,
    homeAmount: 749,
  },
  pack3: {
    name: 'L\'urgence des temps — Pack 3 exemplaires',
    description: 'Éditions Le Scribe · 3 livres · 16 € / ex. · Expédié sous 3–5 jours ouvrés',
    amount: 4800,
    shipping: true,
    shippingAmount: 500,
    mrAmount: 451,
    homeAmount: 948,
  },
  pack10: {
    name: 'L\'urgence des temps — Pack Église 10 exemplaires',
    description: 'Éditions Le Scribe · 10 livres · 14 € / ex. · Expédié sous 3–5 jours ouvrés',
    amount: 14000,
    shipping: true,
    shippingAmount: 500,
    mrAmount: 671,
    homeAmount: 1634,
  },
  physique: {
    name: 'L\'urgence des temps — Livre physique (précommande)',
    description: 'Éditions Le Scribe · Expédition dès impression disponible',
    amount: 1600,
    shipping: true,
    shippingAmount: 600,
    mrAmount: 390,
  },
  audio: {
    name: 'L\'urgence des temps — Audiobook',
    description: 'Éditions Le Scribe · 3h32 · 25 chapitres · Accès streaming + téléchargement M4B',
    amount: 990,
    shipping: false,
    shippingAmount: 0,
    mrAmount: 0,
  },
}

export async function POST(req: NextRequest) {
  try {
    const { product, email, delivery = 'postal', relayPoint = null, sizes = null, promoCode = null } = await req.json()

    if (!PRODUCTS[product as keyof typeof PRODUCTS]) {
      return NextResponse.json({ error: 'Produit invalide' }, { status: 400 })
    }
    if (!email || !email.includes('@')) {
      return NextResponse.json({ error: 'Email invalide' }, { status: 400 })
    }
    if (delivery === 'relay' && !relayPoint) {
      return NextResponse.json({ error: 'Point relais non sélectionné' }, { status: 400 })
    }

    // Validation t-shirt : sizes est un objet {S:0, M:1, L:2, ...}
    const VALID_SIZES = ['S','M','L','XL','XXL','3XL','4XL']
    let totalQty = 1
    let sizeLabel = ''
    if (product === 'tshirt') {
      if (!sizes || typeof sizes !== 'object') {
        return NextResponse.json({ error: 'Tailles invalides' }, { status: 400 })
      }
      const entries = Object.entries(sizes as Record<string, number>)
        .filter(([s, q]) => VALID_SIZES.includes(s) && Number.isInteger(q) && q > 0)
      if (entries.length === 0) {
        return NextResponse.json({ error: 'Sélectionne au moins une taille.' }, { status: 400 })
      }
      totalQty = entries.reduce((sum, [, q]) => sum + q, 0)
      sizeLabel = entries.map(([s, q]) => q > 1 ? `${s}×${q}` : s).join(', ')
    }

    let p = { ...PRODUCTS[product as keyof typeof PRODUCTS] }

    // Validation & application du code promo
    const promoUpper = promoCode?.trim().toUpperCase() || null
    if (promoUpper) {
      const promoAmount = promoPrice(promoUpper, product)
      if (promoAmount === null) {
        return NextResponse.json({ error: 'Code promo invalide, expiré ou non applicable à ce produit.' }, { status: 400 })
      }
      p = { ...p, amount: promoAmount }
    }

    const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!)
    const origin = req.headers.get('origin') || 'https://lescribe.app'

    const isPickup = delivery === 'pickup'
    const isRelay = delivery === 'relay'
    const isHomeMR = delivery === 'home-mr'
    const isSwitzerland = delivery === 'switzerland'

    // Pour le t-shirt, shipping dynamique selon poids total
    let shippingCost: number
    if (product === 'tshirt') {
      const totalWeightG = TSHIRT_WEIGHT_G * totalQty
      shippingCost = isPickup ? 0
        : isRelay ? mrRelayCost(totalWeightG)
        : isHomeMR ? mrHomeCost(totalWeightG)
        : isSwitzerland ? 1200
        : 0
    } else {
      shippingCost = isPickup ? 0 : isRelay ? p.mrAmount : isHomeMR ? ((p as any).homeAmount ?? 0) : isSwitzerland ? 1200 : p.shippingAmount
    }

    const supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    )

    const productTotal = p.amount * totalQty

    const { data: order, error: orderErr } = await supabase
      .from('orders')
      .insert({
        email,
        product,
        amount: productTotal + shippingCost,
        status: 'pending',
        delivery,
        relay_point: relayPoint,
        size: sizeLabel || null,
        promo_code: promoUpper || null,
      })
      .select('id')
      .single()
    if (orderErr) console.error('[checkout-livre] Supabase insert error:', orderErr.message)

    const lineItems: Array<{ price_data: { currency: string; product_data: { name: string; description?: string }; unit_amount: number }; quantity: number }> = [
      {
        price_data: {
          currency: 'eur',
          product_data: {
            name: p.name,
            description: sizeLabel ? `${p.description} · Taille${totalQty > 1 ? 's' : ''} : ${sizeLabel}` : p.description,
          },
          unit_amount: p.amount,
        },
        quantity: totalQty,
      },
    ]

    if (!isPickup && shippingCost > 0) {
      lineItems.push({
        price_data: {
          currency: 'eur',
          product_data: {
            name: isRelay ? 'Livraison Mondial Relay — Point Relais' : isHomeMR ? 'Livraison Mondial Relay — Domicile' : isSwitzerland ? 'Livraison Suisse — Colissimo' : 'Frais de port',
            description: isRelay
              ? `Point relais : ${relayPoint?.name || ''} — ${relayPoint?.zipCode || ''} ${relayPoint?.city || ''}`
              : isHomeMR
              ? 'Livraison à domicile Mondial Relay · 3–5 jours ouvrés'
              : isSwitzerland
              ? 'Livraison Colissimo en Suisse · 3–5 jours ouvrés'
              : 'Livraison France · Lettre suivie',
          },
          unit_amount: shippingCost,
        },
        quantity: 1,
      })
    }

    const sessionParams: Stripe.Checkout.SessionCreateParams = {
      line_items: lineItems,
      mode: 'payment',
      customer_email: email,
      success_url: `${origin}/boutique/merci?product=${product}`,
      cancel_url: `${origin}/boutique`,
      metadata: {
        product,
        order_id: order?.id || '',
        delivery,
        relay_id: isRelay ? (relayPoint?.code || '') : '',
      },
      // Pas de payment_method_types → Stripe active automatiquement carte, Apple Pay, Google Pay, Link…
      phone_number_collection: { enabled: false },
    }

    // Adresse domicile pour livraison postale classique ou MR domicile
    if (p.shipping && (isHomeMR || (!isPickup && !isRelay && !isSwitzerland))) {
      sessionParams.shipping_address_collection = {
        allowed_countries: ['FR', 'BE', 'LU'],
      }
      sessionParams.phone_number_collection = { enabled: true }
    }

    // Adresse pour livraison Suisse
    if (p.shipping && isSwitzerland) {
      sessionParams.shipping_address_collection = {
        allowed_countries: ['CH'],
      }
      sessionParams.phone_number_collection = { enabled: true }
    }

    // Nom + téléphone pour relay et pickup
    if (isRelay || isPickup) {
      sessionParams.billing_address_collection = 'required'
    }
    if (isRelay) {
      sessionParams.phone_number_collection = { enabled: true }
    }

    const session = await stripe.checkout.sessions.create(sessionParams)
    return NextResponse.json({ url: session.url })
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    console.error('[checkout-livre]', message)
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
