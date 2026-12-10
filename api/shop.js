import { createHmac, createHash, randomBytes, randomUUID, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import Stripe from 'stripe';
import postgres from 'postgres';
import { products, shippingCents } from '../server/catalog.mjs';

const derive = promisify(scrypt);
const hash = (value) => createHash('sha256').update(value).digest('hex');
const token = () => randomBytes(32).toString('base64url');
const sessionAge = 7 * 24 * 60 * 60;
const cookieName = 'hanse_shop';
const failure = (status, message) => Object.assign(new Error(message), { status });
const fields = { name: 120, company: 160, street: 160, postalCode: 5, city: 100, email: 254, phone: 50 };

async function passwordHash(password, salt = token()) {
  return salt + ':' + (await derive(password, salt, 64)).toString('hex');
}

async function passwordMatches(password, stored) {
  const calculated = await passwordHash(password, stored?.split(':')[0] ?? 'hanse-shop-dummy-salt');
  return stored ? timingSafeEqual(Buffer.from(calculated), Buffer.from(stored)) : false;
}

function credentials(body) {
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body.password === 'string' ? body.password : '';
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 12 || password.length > 128) {
    throw failure(400, 'Bitte prüfe die E-Mail-Adresse und verwende ein Passwort mit 12 bis 128 Zeichen.');
  }
  return { email, password };
}

function readProfile(body) {
  const profile = {};
  for (const [field, max] of Object.entries(fields)) {
    const value = typeof body[field] === 'string' ? body[field].trim() : '';
    if (!value || value.length > max) throw failure(400, 'Bitte prüfe alle Kundendaten.');
    profile[field] = value;
  }
  profile.email = profile.email.toLowerCase();
  if (!/^\d{5}$/.test(profile.postalCode) || !/^[+\d][\d ()/.-]{4,49}$/.test(profile.phone) ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(profile.email)) {
    throw failure(400, 'Bitte prüfe Postleitzahl, Telefonnummer und E-Mail-Adresse.');
  }
  return profile;
}

async function rawBody(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 128 * 1024) throw failure(413, 'Die Anfrage ist zu groß.');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

async function jsonBody(req) {
  let data;
  try {
    data = req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)
      ? req.body : JSON.parse((await rawBody(req)).toString());
  } catch (error) {
    if (error.status) throw error;
    throw failure(400, 'Ungültige Anfrage.');
  }
  if (!data || Array.isArray(data) || typeof data !== 'object') throw failure(400, 'Ungültige Anfrage.');
  return data;
}

let sql;
function database() {
  if (!process.env.DATABASE_URL) throw failure(503, 'Der Kundenbereich ist derzeit nicht verfügbar.');
  sql ??= postgres(process.env.DATABASE_URL, { max: 2, prepare: false, idle_timeout: 15 });
  return (statement, params = []) => sql.unsafe(statement, params);
}

function setCookie(res, value, maxAge, secure) {
  res.setHeader('Set-Cookie', `${cookieName}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure ? '; Secure' : ''}`);
}

async function createSession(query, res, customerId, secure) {
  const value = token();
  await query('insert into shop_sessions values ($1, $2, now() + interval \'7 days\')', [hash(value), customerId]);
  setCookie(res, value, sessionAge, secure);
}

async function authenticate(query, req) {
  const value = (req.headers.cookie ?? '').match(/(?:^|;\s*)hanse_shop=([\w-]{43})(?:;|$)/)?.[1];
  if (!value) return null;
  const [customer] = await query(
    `select c.* from shop_customers c join shop_sessions s on c.id = s.customer_id
     where s.token_hash = $1 and s.expires_at > now()`, [hash(value)]);
  return customer ? { ...customer, sessionHash: hash(value) } : null;
}

async function limitAuth(query, req, email, action) {
  const ip = String(req.headers['x-vercel-forwarded-for'] ?? req.socket.remoteAddress ?? '').split(',')[0];
  const keys = [[hash(action + ':ip:' + ip), 40], [hash(action + ':email:' + email), 10]];
  for (const [key, limit] of keys) {
    const [row] = await query(
      `insert into shop_auth_limits values ($1, 1, now() + interval '15 minutes')
       on conflict (key) do update set
         attempts = case when shop_auth_limits.expires_at <= now() then 1 else shop_auth_limits.attempts + 1 end,
         expires_at = case when shop_auth_limits.expires_at <= now() then excluded.expires_at else shop_auth_limits.expires_at end
       returning attempts`, [key]);
    if (row.attempts > limit) throw failure(429, 'Zu viele Versuche. Bitte warte 15 Minuten.');
  }
}

function customerView(customer) {
  return { ...customer.profile, newsletter: customer.newsletter_confirmed_at ? 'confirmed' : customer.newsletter_requested_at ? 'pending' : 'off' };
}

async function sendNewsletterConfirmation(query, customerId, email, config) {
  if (!config.mailKey || !config.mailFrom) return false;
  const value = token();
  await query(
    `update shop_customers set newsletter_token_hash = $1, newsletter_token_expires = now() + interval '1 day'
     where id = $2 and email = $3 and newsletter_requested_at is not null and newsletter_confirmed_at is null`,
    [hash(value), customerId, email]);
  const link = new URL('/shop/', config.origin);
  link.searchParams.set('newsletter', value);
  try {
    const result = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + config.mailKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: config.mailFrom, to: [email], subject: 'Hanse Vend – Newsletter-Anmeldung bestätigen',
        text: 'Bitte bestätige deine Anmeldung zum Newsletter der ViaCash GmbH:\n' + link.href +
          '\n\nDer Link gilt 24 Stunden. Falls du die Anmeldung nicht veranlasst hast, kannst du diese Nachricht ignorieren.',
      }),
      signal: AbortSignal.timeout(6000),
    });
    return result.ok;
  } catch {
    return false;
  }
}

function checkoutItems(body) {
  if (!Array.isArray(body.items) || !body.items.length || body.items.length > products.length) {
    throw failure(400, 'Bitte lege passende Produkte in den Warenkorb.');
  }
  const seen = new Set();
  return body.items.map((item) => {
    const product = products.find((entry) => entry.id === item?.id);
    if (!product || product.category === 'Vapes' || seen.has(product.id) ||
        !Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 99) {
      throw failure(400, 'Bitte prüfe deinen Warenkorb.');
    }
    seen.add(product.id);
    return { id: product.id, name: product.name, pack: product.pack, quantity: item.quantity, cents: product.cents, tax: product.tax };
  });
}

function createConfig(req) {
  const host = req.headers.host ?? '';
  const origin = process.env.SHOP_ORIGIN ?? (process.env.VERCEL_URL ? 'https://' + process.env.VERCEL_URL : 'http://' + host);
  const liveOrigin = process.env.SHOP_ORIGIN;
  return {
    origin, liveOrigin, secure: Boolean(process.env.VERCEL || origin.startsWith('https:')),
    stripeKey: process.env.STRIPE_API_KEY, stripeHook: process.env.STRIPE_WEBHOOK_SECRET,
    taxRates: { 7: process.env.STRIPE_TAX_RATE_7_ID, 19: process.env.STRIPE_TAX_RATE_19_ID },
    unitsPerPackage: Number(process.env.SHOP_UNITS_PER_PACKAGE),
    checkoutEnabled: process.env.SHOP_CHECKOUT_ENABLED === 'true',
    mailKey: process.env.RESEND_API_KEY, mailFrom: process.env.SHOP_MAIL_FROM,
  };
}

function stripeClient(config) {
  return config.stripeKey && config.stripeHook && config.taxRates[7] && config.taxRates[19] && config.liveOrigin &&
    config.checkoutEnabled && !config.preview && Number.isSafeInteger(config.unitsPerPackage) && config.unitsPerPackage > 0
    ? new Stripe(config.stripeKey) : null;
}

function orderLine(name, cents, quantity, taxRate, description) {
  return {
    quantity, tax_rates: [taxRate],
    price_data: { currency: 'eur', unit_amount: cents, product_data: { name, ...(description ? { description } : {}) } },
  };
}

async function startCheckout(query, stripe, config, customer, body) {
  if (!stripe) throw failure(503, 'Die Zahlung ist derzeit nicht freigeschaltet.');
  const items = checkoutItems(body);
  if (typeof body.attempt !== 'string' || !/^[a-f0-9-]{36}$/i.test(body.attempt)) throw failure(400, 'Ungültige Checkout-Anfrage.');
  const units = items.reduce((sum, item) => sum + item.quantity, 0);
  const packages = Math.ceil(units / config.unitsPerPackage);
  const subtotal = items.reduce((sum, item) => sum + item.quantity * item.cents, shippingCents * packages);
  const rates = await Promise.all([7, 19].map((rate) => stripe.taxRates.retrieve(config.taxRates[rate])));
  if (rates.some((rate, index) => !rate.active || rate.inclusive || rate.percentage !== [7, 19][index])) {
    throw failure(503, 'Die Zahlung ist derzeit nicht freigeschaltet.');
  }
  const attempt = createHmac('sha256', config.stripeHook).update(customer.id + ':' + body.attempt).digest('hex');
  const [order] = await query(
    `insert into shop_orders (id, customer_id, items, subtotal_cents, checkout_attempt)
     values ($1, $2, $3, $4, $5) on conflict (checkout_attempt) do update set checkout_attempt = excluded.checkout_attempt
     returning id, stripe_session, paid_at, items, subtotal_cents`,
    [randomUUID(), customer.id, JSON.stringify(items), subtotal, attempt]);
  if (order.paid_at || order.subtotal_cents !== subtotal || order.items.length !== items.length ||
      order.items.some((item, index) => Object.keys(items[index]).some(key => item[key] !== items[index][key]))) {
    throw failure(409, 'Bitte öffne den Warenkorb erneut und starte eine neue Zahlung.');
  }
  const id = order.id;
  if (order.stripe_session) {
    const existing = await stripe.checkout.sessions.retrieve(order.stripe_session);
    if (existing.status === 'open' && existing.url) return { url: existing.url };
    throw failure(409, 'Diese Zahlung ist bereits abgeschlossen oder abgelaufen. Bitte starte eine neue Zahlung.');
  }

  const { company, street, city, postalCode, phone } = customer.profile;
  const stripeCustomer = await stripe.customers.create({
    name: company, email: customer.email, phone,
    address: { line1: street, city, postal_code: postalCode, country: 'DE' },
    metadata: { shop_customer_id: customer.id },
  }, { idempotencyKey: 'hanse-customer-' + id });
  const session = await stripe.checkout.sessions.create({
    mode: 'payment',
    integration_identifier: 'hanse-vend-shop-qjvkrmty',
    client_reference_id: id,
    metadata: { hanse_order: id },
    customer: stripeCustomer.id,
    customer_update: { address: 'auto', shipping: 'auto' },
    billing_address_collection: 'required',
    shipping_address_collection: { allowed_countries: ['DE'] },
    locale: 'de',
    line_items: [
      ...items.map((item) => orderLine(item.name, item.cents, item.quantity, config.taxRates[item.tax], item.pack)),
      orderLine('Versand je Paket', shippingCents, packages, config.taxRates[19]),
    ],
    invoice_creation: { enabled: true, invoice_data: { metadata: { hanse_order: id } } },
    success_url: new URL('/shop/?checkout=success&order=' + id + '#konto', config.liveOrigin).href,
    cancel_url: new URL('/shop/?checkout=cancel#warenkorb', config.liveOrigin).href,
  }, { idempotencyKey: 'hanse-checkout-' + id });
  await query('update shop_orders set stripe_session = $1 where id = $2', [session.id, id]);
  return { url: session.url };
}

async function recordPayment(req, query, stripe, config) {
  if (!stripe) throw failure(503, 'Zahlung nicht verfügbar.');
  let event;
  try {
    event = stripe.webhooks.constructEvent(await rawBody(req), req.headers['stripe-signature'], config.stripeHook);
  } catch {
    throw failure(400, 'Ungültige Stripe-Signatur.');
  }
  if (event.type === 'invoice.finalized' || event.type === 'invoice.paid') {
    const invoice = event.data.object;
    const id = invoice.metadata?.hanse_order;
    if (id) await query('update shop_orders set stripe_invoice = $1 where id::text = $2', [invoice.id, id]);
    return { received: true };
  }
  if (['checkout.session.completed', 'checkout.session.async_payment_succeeded'].includes(event.type)) {
    const session = event.data.object;
    const id = session.metadata?.hanse_order;
    if (id && session.payment_status === 'paid' && session.currency === 'eur') {
      const updated = await query(
        `update shop_orders set paid_at = coalesce(paid_at, now()), total_cents = $1,
         stripe_session = $2, stripe_invoice = coalesce($3, stripe_invoice)
         where id::text = $4 and subtotal_cents = $5 and (stripe_session is null or stripe_session = $2)
         returning id`,
        [session.amount_total, session.id, typeof session.invoice === 'string' ? session.invoice : null, id, session.amount_subtotal]);
      if (!updated.length) throw new Error('Stripe payment could not be matched to the local order');
    }
  }
  return { received: true };
}

export function createShopHandler({ query: localQuery, preview = false } = {}) {
  return async (req, res) => {
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    const config = { ...createConfig(req), preview };
    if (preview) {
      config.origin = process.env.SHOP_PREVIEW_ORIGIN ?? 'http://' + req.headers.host;
      config.mailKey = null;
    }
    const route = new URL(req.url, 'http://localhost').searchParams.get('action') ?? 'catalog';
    const method = req.method;
    const send = (status, payload) => { res.statusCode = status; res.end(JSON.stringify(payload)); };
    try {
      if (method !== 'GET' && method !== 'POST') throw failure(405, 'Methode nicht erlaubt.');
      if (method === 'POST' && route !== 'webhook') {
        const requestOrigin = req.headers.origin;
        const isLocalPreview = preview && requestOrigin === 'http://' + req.headers.host;
        if (requestOrigin !== config.origin && !isLocalPreview) throw failure(403, 'Ungültiger Ursprung.');
        if (preview) config.secure = requestOrigin.startsWith('https:');
        if (!req.headers['content-type']?.startsWith('application/json')) throw failure(415, 'JSON erforderlich.');
      }
      const stripe = stripeClient(config);
      const query = localQuery ?? (process.env.DATABASE_URL ? database() : null);
      const customer = query && route !== 'webhook' ? await authenticate(query, req) : null;
      if (method === 'GET' && route === 'catalog') {
        return send(200, {
          products: customer ? products : products.map(({ cents, ...entry }) => entry),
          profile: customer ? customerView(customer) : null, preview,
          checkout: Boolean(stripe), available: Boolean(query),
          ...(customer ? { shippingCents, unitsPerPackage: preview ? 6 : (stripe ? config.unitsPerPackage : null) } : {}),
        });
      }
      if (!query) throw failure(503, 'Der Kundenbereich ist derzeit nicht verfügbar.');
      if (method === 'POST' && route === 'webhook') {
        const webhookClient = !preview && config.stripeKey && config.stripeHook ? new Stripe(config.stripeKey) : null;
        return send(200, await recordPayment(req, query, webhookClient, config));
      }

      if (method === 'POST' && route === 'newsletter-confirm') {
        const { value } = await jsonBody(req);
        if (typeof value !== 'string' || !/^[\w-]{43}$/.test(value)) throw failure(400, 'Dieser Link ist ungültig.');
        const rows = await query(
          `update shop_customers set newsletter_confirmed_at = now(), newsletter_token_hash = null, newsletter_token_expires = null
           where newsletter_token_hash = $1 and newsletter_token_expires > now() and newsletter_requested_at is not null returning id`, [hash(value)]);
        if (!rows.length) throw failure(400, 'Dieser Link ist abgelaufen oder wurde bereits verwendet.');
        return send(200, { ok: true });
      }
      if (method === 'POST' && (route === 'login' || route === 'register')) {
        const body = await jsonBody(req);
        const { email, password } = credentials(body);
        await limitAuth(query, req, email, route);
        if (route === 'login') {
          const [account] = await query('select id, password_hash from shop_customers where email = $1', [email]);
          if (!await passwordMatches(password, account?.password_hash)) throw failure(401, 'E-Mail-Adresse oder Passwort ist falsch.');
          await createSession(query, res, account.id, config.secure);
          return send(200, { ok: true });
        }
        const profile = readProfile(body);
        if (body.newsletter !== true || body.business !== true) throw failure(400, 'Bitte bestätige Newsletter-Anmeldung und gewerblichen Einkauf.');
        const id = randomUUID();
        const rows = await query(
          `insert into shop_customers (id, email, password_hash, profile, newsletter_requested_at)
           values ($1, $2, $3, $4, now()) on conflict (email) do nothing returning id`,
          [id, email, await passwordHash(password), JSON.stringify(profile)]);
        if (!rows.length) throw failure(409, 'Es gibt bereits ein Kundenkonto für diese E-Mail-Adresse.');
        await createSession(query, res, id, config.secure);
        const confirmationSent = await sendNewsletterConfirmation(query, id, email, config);
        return send(201, { confirmationSent });
      }
      if (method === 'POST' && route === 'logout') {
        if (customer) await query('delete from shop_sessions where token_hash = $1', [customer.sessionHash]);
        setCookie(res, '', 0, config.secure);
        return send(200, { ok: true });
      }
      if (!customer) throw failure(401, 'Bitte melde dich zuerst an.');
      if (method === 'GET' && route === 'orders') {
        const orders = await query(
          `select id, created_at, items, total_cents, stripe_invoice is not null as has_invoice
           from shop_orders where customer_id = $1 and paid_at is not null order by created_at desc limit 25`, [customer.id]);
        return send(200, { orders });
      }
      if (method === 'GET' && route === 'invoice') {
        const id = new URL(req.url, 'http://localhost').searchParams.get('id');
        const [order] = await query('select stripe_invoice from shop_orders where id::text = $1 and customer_id = $2 and paid_at is not null', [id, customer.id]);
        if (!order?.stripe_invoice) throw failure(404, 'Rechnung noch nicht verfügbar.');
        if (!config.stripeKey) throw failure(503, 'Die Rechnung ist derzeit nicht verfügbar.');
        const invoice = await new Stripe(config.stripeKey).invoices.retrieve(order.stripe_invoice);
        if (!invoice.invoice_pdf) throw failure(404, 'Rechnung noch nicht verfügbar.');
        res.statusCode = 303;
        res.setHeader('Location', invoice.invoice_pdf);
        return res.end();
      }
      if (method === 'POST' && route === 'profile') {
        const body = await jsonBody(req);
        const profile = readProfile(body);
        const emailChanged = profile.email !== customer.email;
        if (emailChanged) {
          await limitAuth(query, req, customer.email, route);
          if (typeof body.password !== 'string' || body.password.length > 128 ||
              !await passwordMatches(body.password, customer.password_hash)) throw failure(400, 'Bitte gib zur Änderung deiner E-Mail-Adresse dein aktuelles Passwort ein.');
        }
        const [updated] = await query(
          `update shop_customers set profile = $1, email = $2,
           newsletter_confirmed_at = case when $3 then null else newsletter_confirmed_at end,
           newsletter_token_hash = case when $3 then null else newsletter_token_hash end,
           newsletter_token_expires = case when $3 then null else newsletter_token_expires end
           where id = $4 returning *`, [JSON.stringify(profile), profile.email, emailChanged, customer.id]);
        if (emailChanged) {
          await query('delete from shop_sessions where customer_id = $1 and token_hash <> $2', [customer.id, customer.sessionHash]);
          if (updated.newsletter_requested_at) await sendNewsletterConfirmation(query, customer.id, profile.email, config);
        }
        return send(200, { profile: customerView(updated) });
      }
      if (method === 'POST' && route === 'newsletter-off') {
        await query(
          `update shop_customers set newsletter_requested_at = null, newsletter_confirmed_at = null,
           newsletter_token_hash = null, newsletter_token_expires = null where id = $1`, [customer.id]);
        return send(200, { ok: true });
      }
      if (method === 'POST' && route === 'newsletter-resend') {
        if (!customer.newsletter_requested_at || customer.newsletter_confirmed_at) throw failure(400, 'Keine offene Newsletter-Anmeldung.');
        await limitAuth(query, req, customer.email, route);
        if (!await sendNewsletterConfirmation(query, customer.id, customer.email, config)) throw failure(503, 'Die Bestätigungsmail konnte nicht gesendet werden.');
        return send(200, { ok: true });
      }
      if (method === 'POST' && route === 'checkout') return send(200, await startCheckout(query, stripe, config, customer, await jsonBody(req)));
      throw failure(404, 'Seite nicht gefunden.');
    } catch (error) {
      if (error.code === '23505') return send(409, { error: 'Diese E-Mail-Adresse ist bereits vergeben.' });
      if (!error.status) console.error('Shop API error', error.code ?? error.type ?? error.name);
      return send(error.status ?? 500, { error: error.status ? error.message : 'Das hat leider nicht funktioniert. Bitte versuche es erneut.' });
    }
  };
}

export const config = { api: { bodyParser: false } };
export default createShopHandler();
