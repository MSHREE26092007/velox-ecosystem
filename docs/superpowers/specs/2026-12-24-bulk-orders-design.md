# Bulk & corporate orders: design

Date: 2026-12-24. Approved by the owner ("Build it"), without a promise of logo printing.

## Intent

Startups, companies and teams should be able to see how to order Velox cards in bulk and how delivery
works, then send a quote request straight to the owner. Everyone should be able to see how ordering a
single card works.

The structure follows a reference NFC-card site the owner pointed to: a separate page for companies,
a quote instead of a cart, the steps from order to dispatch, and common questions. It is written from
Velox Connect's own policies and features. None of the reference site's text, prices, client names or
figures are used.

## Goals

- A public page, `/bulk-orders` ("Bulk & corporate orders"), with:
  - **Who it's for**, in three groups. Each lists only features Velox has today.
    - Startups and founders: card pages with links and a catalog, the founder directory, and leads
      sent from the card.
    - Companies and enterprises: a card for every employee, cards that arrive ready to activate, lost
      cards switched off, and tap counts.
    - Offices, gyms and events: entry check-in passes with an entry log, and Velox Pay wallet cards.
  - **How a team order works**, in six steps: tell us, get a quote (price, payment details, dispatch
    date), confirm and pay, we prepare the cards, shipped with tracking, each person taps to activate.
  - **Delivery**, worded from the Shipping page (India, 6-digit PIN code, tracking, ready cards usually
    ship 1–2 days after payment), plus "team orders: the dispatch date is in your quote". It links to
    the Shipping and Refund pages.
  - **Common questions**, each answered only with what is true today.
  - **A "Get a team quote" form** with these fields:
    - company, your name, email and phone (at least one of the two)
    - number of cards
    - card type: ready-made Velox card / with our logo or design, which we confirm / not sure yet
    - delivery city and PIN code
    - needed by (optional), and anything else (optional)
    - a hidden field for bots, and the same rate limit as the Contact form.
- Quote requests arrive in the owner console's Support inbox under a new topic, "Bulk order", with the
  company, number of cards, card type, city and PIN code, and the date needed.
- The shop page shows "How ordering works" (five steps for one card) and "Ordering for a team? Get a
  quote", whether the shop is open or closed.
- The page is linked from the home page, the shop and the sitemap.

## Non-goals

- A console where a company manages its own employees' cards.
- Prices, discounts or minimum quantities.
- GST invoices, or a promise of logo printing.
- Client logos or reviews.
- Delivery outside India, or paying for a bulk order on the site.

## Anti-goals

- The reference site's words, prices or data.
- Anything the Shipping or Refund pages don't say.
- Made-up trust signals.

## Approaches

1. **A quote page whose form feeds the existing Support inbox (chosen).** Companies expect quotes. It
   works while the shop is closed, and the owner keeps one place to look.
2. Bulk quantities in the shop cart. Rejected: it needs prices and an open shop, and companies buy
   on quotes.
3. An email or WhatsApp link only. Rejected: the owner's contact details aren't set yet, and requests
   would leave no record in the console.

## Data

- `support_messages` (central project) allows the topic `bulk`.
- It gains nullable columns, each with checks: `company`, `card_count`, `card_type`, `delivery_city`,
  `delivery_pin`, `needed_by`.
- A bulk request must have a company, a card count, a card type, a city and a PIN code. Its message
  may be empty; every other topic still needs one.
- It is a new migration, applied to the live central project before the deploy. It is backward
  compatible: the topic list only grows and the new columns are nullable.

## Constraints

- The same look as the other public pages (dark, with emerald accents), a Back button at the top, and
  it fits a 390 px phone.
- The same server-action pattern as the Contact form: `runAction`, a zod schema, `enforceRateLimit`
  and the hidden field.
- Only the server (service role) reads or writes these rows, as now.

## Left to the builder

The exact wording (plain, and true to the product), the layout, the field limits and the tests.
