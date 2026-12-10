# Hanse Vend Shop

Der Shop liegt unter `/shop/`. Die Startseite verlinkt ihn im Hauptmenü. Die ViaCash GmbH ist Anbieterin und bleibt Vertragspartnerin der Kunden.

## Vorschau

```sh
npm ci
npm run dev
```

Die lokale Vorschau nutzt eine Postgres-kompatible Datenbank im Arbeitsspeicher. Nach einem Neustart sind die Testkonten weg. Zahlungen und E-Mail-Versand bleiben ohne Produktionskonfiguration deaktiviert. Der Vite-Build enthält das Shop-Frontend unter `dist/shop/`. Für Konto und Zahlungen ist zusätzlich die Vercel-Funktion `/api/shop` erforderlich.

## Vercel und Stripe

1. Eine PostgreSQL-Datenbank für den Shop bereitstellen und `server/shop.sql` ausführen. Die Verbindung in Vercel als sensibles Secret `DATABASE_URL` hinterlegen. Vorschaudaten und Produktionsdaten getrennt halten.
2. In einem Stripe-Sandbox-Konto der ViaCash GmbH beginnen. Dort zwei aktive, exklusive deutsche Steuersätze mit 7 % und 19 % einrichten. Für den Checkout werden die IDs als `STRIPE_TAX_RATE_7_ID` und `STRIPE_TAX_RATE_19_ID` hinterlegt. Aktuell werden die Lavazza-Espressobohnen mit 7 % besteuert, die übrigen fünf Artikel und der Versand mit 19 %.
3. `SHOP_ORIGIN` auf die feste Shop-Origin ohne abschließenden Schrägstrich setzen. Einen eingeschränkten Stripe-API-Schlüssel mit Zugriff für Checkout-Sitzungen, Kunden, Steuersätze und Rechnungsabruf als sensibles Secret `STRIPE_API_KEY` hinterlegen. Das öffentliche Unternehmensprofil und die Rechnungsangaben in Stripe für ViaCash GmbH vervollständigen.
4. Den Stripe-Webhook auf `https://<shop-domain>/api/shop?action=webhook` anlegen und das Signatur-Secret als `STRIPE_WEBHOOK_SECRET` speichern. Ereignisse auswählen: `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `invoice.finalized` und `invoice.paid`. Der Kundenbereich zeigt eine Bestellung nach bestätigter Zahlung. Der Rechnungslink erscheint, sobald Stripe das Rechnungs-PDF bereitstellt.
5. Die Paketierungsregel bestätigen und `SHOP_UNITS_PER_PACKAGE` setzen. Ein Gebinde zählt als eine Einheit. Der Shop rundet die Gesamtzahl der Gebinde auf volle Pakete auf und berechnet 9,90 € netto pro Paket. Die Testvorschau rechnet beispielhaft mit sechs Gebinden pro Paket. Lieferadressen im Checkout sind auf Deutschland beschränkt.
6. In Resend die Absenderdomain verifizieren und `SHOP_MAIL_FROM` sowie das sensible Secret `RESEND_API_KEY` hinterlegen. Die Registrierung erfasst die Newsletter-Anmeldung, und der Bestätigungslink setzt den Status auf abonniert. Für Kampagnen kommen nur Konten mit gesetztem `newsletter_confirmed_at` infrage. Die Abmeldung im Konto entfernt den Status und macht gegebenenfalls offene Links ungültig.
7. `SHOP_CHECKOUT_ENABLED=true` zuerst in der Testumgebung setzen. Eine vollständige Sandbox-Bestellung mit beiden Steuersätzen, Versandadresse, Webhook und Rechnung prüfen. Die Versandabwicklung kann anhand der bezahlten Checkout-Sitzung und ihrer Lieferanschrift im Stripe-Dashboard erfolgen.
8. Vor dem Livegang die verbindliche Newsletter-Kopplung rechtlich prüfen und die Datenschutzerklärung mit den tatsächlich eingesetzten Anbietern ergänzen. Für den Livebetrieb die entsprechenden Live-Ressourcen im Stripe-Konto der ViaCash GmbH einrichten.

## Katalog

`server/catalog.mjs` enthält die sechs Artikel der beiden Belegseiten mit Nettopreisen in Cent. Die öffentliche API liefert keine Preise. Die Kategorie Vapes ist eingerichtet. Der Stripe-Checkout schließt Vapes aus. Stripe führt E-Zigaretten unter eingeschränkten Geschäften. [Liste von Stripe](https://stripe.com/legal/restricted-businesses)
