import { useEffect, useState, type FormEvent } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUpRight, Box, Candy, Coffee, CupSoda, Droplet, Grid2X2, LockKeyhole, Package, ShoppingBag, Sparkles, UserRound } from 'lucide-react';
import { createRoot } from 'react-dom/client';
import './shop.css';

type Product = { id: string; name: string; pack: string; ean?: string; cents?: number; tax: number; category: string; icon: string };
type Profile = { name: string; company: string; street: string; postalCode: string; city: string; email: string; phone: string; newsletter: 'off' | 'pending' | 'confirmed' };
type Catalog = { products: Product[]; profile: Profile | null; shippingCents?: number; unitsPerPackage?: number | null; checkout: boolean; preview: boolean; available: boolean };
type Order = { id: string; created_at: string; total_cents: number; has_invoice: boolean; items: { id: string; name: string; quantity: number }[] };
type Cart = Record<string, number>;
type View = 'catalog' | 'account' | 'cart';

const money = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' });
const euros = (cents: number) => money.format(cents / 100);
const categories = [
  { title: 'Alle Produkte', Icon: Grid2X2 },
  { title: 'Snacks', Icon: Candy },
  { title: 'Getränke', Icon: CupSoda },
  { title: 'Vapes', Icon: Box },
  { title: 'Drogerie', Icon: Droplet },
  { title: '24-7 Produkte', Icon: Package },
  { title: 'Mystery Packs', Icon: Sparkles },
];
const itemIcons = { cup: CupSoda, powder: Package, choco: Coffee, tea: CupSoda, sugar: Package, coffee: Coffee };
const profileFields = [
  { name: 'name', label: 'Vor- und Nachname', auto: 'name', max: 120 },
  { name: 'company', label: 'Firmenname', auto: 'organization', max: 160 },
  { name: 'street', label: 'Straße und Hausnummer', auto: 'street-address', max: 160 },
  { name: 'postalCode', label: 'Postleitzahl', auto: 'postal-code', max: 5, pattern: '[0-9]{5}' },
  { name: 'city', label: 'Ort', auto: 'address-level2', max: 100 },
  { name: 'email', label: 'E-Mail-Adresse', auto: 'email', type: 'email', max: 254 },
  { name: 'phone', label: 'Telefonnummer', auto: 'tel', type: 'tel', max: 50 },
] as const;

async function request<T>(action: string, data?: object): Promise<T> {
  const response = await fetch('/api/shop?action=' + action, data === undefined ? undefined : {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data),
  });
  const result = await response.json();
  if (!response.ok) throw Object.assign(new Error(result.error ?? 'Bitte versuche es erneut.'), { status: response.status });
  return result;
}

function inquiryLink(article?: string) {
  const subject = article ? 'Preisanfrage – ' + article : 'Anfrage zum Hanse Vend Shop';
  return 'mailto:info@hanse-vend.de?subject=' + encodeURIComponent(subject);
}

function readCart(): Cart {
  try {
    const saved = JSON.parse(sessionStorage.getItem('hanse-cart') ?? '{}') as Cart;
    return Object.fromEntries(Object.entries(saved).filter(([id, quantity]) =>
      /^[a-z0-9-]+$/.test(id) && Number.isInteger(quantity) && quantity > 0 && quantity <= 99));
  } catch {
    return {};
  }
}

function currentView(): View {
  if (location.hash === '#konto') return 'account';
  if (location.hash === '#warenkorb') return 'cart';
  return 'catalog';
}

function ProfileFields({ profile }: { profile?: Profile }) {
  return <div className="shop-fields">
    {profileFields.map(field => <label key={field.name}>{field.label}
      <input name={field.name} type={'type' in field ? field.type : 'text'} autoComplete={field.auto}
        maxLength={field.max} pattern={'pattern' in field ? field.pattern : undefined} required defaultValue={profile?.[field.name]}/>
    </label>)}
  </div>;
}

function Shop() {
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [view, setView] = useState<View>(currentView);
  const [category, setCategory] = useState('Alle Produkte');
  const [cart, setCart] = useState(readCart);
  const [orders, setOrders] = useState<Order[]>([]);
  const [ordersLoaded, setOrdersLoaded] = useState(false);
  const [signUp, setSignUp] = useState(false);
  const [problem, setProblem] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [checkoutId] = useState(() => new URLSearchParams(location.search).get('order'));
  const [checkoutState] = useState(() => new URLSearchParams(location.search).get('checkout'));
  const [paymentConfirmed, setPaymentConfirmed] = useState(false);
  const [attempt, setAttempt] = useState<string | null>(() => sessionStorage.getItem('hanse-attempt'));
  const [newsletterToken, setNewsletterToken] = useState(() => new URLSearchParams(location.search).get('newsletter'));
  const profile = catalog?.profile;

  async function loadCatalog() {
    setCatalog(await request<Catalog>('catalog'));
  }

  useEffect(() => {
    void loadCatalog().catch(() => setProblem('Der Shop ist gerade nicht erreichbar. Bitte lade die Seite erneut.'));
    const updateView = () => {
      setView(currentView());
      setProblem('');
      setNotice('');
      if (location.hash !== '#sortiment') window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', updateView);
    return () => window.removeEventListener('hashchange', updateView);
  }, []);

  useEffect(() => {
    sessionStorage.setItem('hanse-cart', JSON.stringify(cart));
  }, [cart]);

  useEffect(() => {
    if (!profile || view !== 'account') return;
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    let attempts = 0;
    async function refresh() {
      try {
        const response = await request<{ orders: Order[] }>('orders');
        if (!active) return;
        setOrders(response.orders);
        setOrdersLoaded(true);
        if (checkoutState === 'success' && checkoutId && !paymentConfirmed) {
          if (response.orders.some(order => order.id === checkoutId)) {
            setPaymentConfirmed(true);
            setCart({});
            setAttempt(null);
            sessionStorage.removeItem('hanse-attempt');
          } else if (++attempts < 8) {
            timer = setTimeout(refresh, 2000);
          }
        }
      } catch (error) {
        if (active) setProblem((error as Error).message);
      }
    }
    void refresh();
    return () => { active = false; clearTimeout(timer); };
  }, [profile, view, checkoutState, checkoutId, paymentConfirmed]);

  function updateQuantity(id: string, quantity: number) {
    if (!Number.isInteger(quantity)) return;
    sessionStorage.removeItem('hanse-attempt');
    setAttempt(null);
    setCart(current => {
      const updated = { ...current };
      if (quantity < 1) delete updated[id];
      else updated[id] = Math.min(quantity, 99);
      return updated;
    });
  }

  async function run(task: () => Promise<void>) {
    setProblem('');
    setNotice('');
    setBusy(true);
    try {
      await task();
    } catch (error) {
      setProblem((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  function onAccess(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.currentTarget));
    void run(async () => {
      const response = await request<{ confirmationSent?: boolean }>(signUp ? 'register' : 'login',
        { ...data, newsletter: data.newsletter === 'on', business: data.business === 'on' });
      await loadCatalog();
      if (signUp) setNotice(response.confirmationSent ? 'Dein Konto ist erstellt. Bitte bestätige den Newsletter per E-Mail.' :
        'Dein Konto ist erstellt. Die Newsletter-Bestätigung steht noch aus.');
    });
  }

  function onProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.currentTarget));
    void run(async () => {
      const response = await request<{ profile: Profile }>('profile', data);
      setCatalog(current => current && { ...current, profile: response.profile });
      setNotice('Deine Kundendaten wurden gespeichert.');
    });
  }

  const products = catalog?.products ?? [];
  const visible = category === 'Alle Produkte' ? products : products.filter(product => product.category === category);
  const cartItems = products.filter(product => cart[product.id]);
  const cartCount = cartItems.reduce((sum, product) => sum + cart[product.id], 0);
  const itemsSubtotal = cartItems.reduce((sum, product) => sum + cart[product.id] * (product.cents ?? 0), 0);
  const packageCount = catalog?.unitsPerPackage ? Math.ceil(cartCount / catalog.unitsPerPackage) : null;
  const shipping = packageCount === null ? null : packageCount * (catalog?.shippingCents ?? 0);
  const taxes = [7, 19].map(rate => ({
    rate,
    cents: cartItems.filter(product => product.tax === rate).reduce((sum, product) =>
      sum + Math.round((product.cents ?? 0) * cart[product.id] * rate / 100), rate === 19 ? Math.round((shipping ?? 0) * .19) : 0),
  }));

  return <>
    <header className="shop-header">
      <div className="shop-shell shop-header-row">
        <a className="shop-brand" href="/" aria-label="Hanse Vend Startseite"><img src="/favicon.svg" alt="" width="34" height="34"/><span>HANSE<span>VEND</span></span></a>
        <a className="shop-back" href="/"><ArrowLeft size={16}/> Zur Hauptseite</a>
        <nav className="shop-nav" aria-label="Shop-Navigation">
          <a href="/shop/" aria-current={view === 'catalog' ? 'page' : undefined}>Shop</a>
          {catalog?.available && <>
            <a href="#konto" aria-current={view === 'account' ? 'page' : undefined}><UserRound size={18}/><span>{profile ? 'Mein Konto' : 'Anmelden'}</span></a>
            <a className="shop-bag" href="#warenkorb" aria-current={view === 'cart' ? 'page' : undefined} aria-label={`Warenkorb, ${cartCount} Artikel`}><ShoppingBag size={18}/><span>{cartCount}</span></a>
          </>}
          {catalog && !catalog.available && <a href={inquiryLink()}>Kontakt</a>}
        </nav>
      </div>
    </header>

    <main>
      {view === 'catalog' && <section className="shop-hero shop-shell">
        <div className="shop-hero-content">
          <p>HANSE VEND SHOP</p>
          <h1>Nachschub für<br/>deine Automaten.</h1>
          <div className="shop-hero-description">Getränke, Snacks und Zubehör für den gewerblichen Automatenbetrieb.</div>
          <a className="shop-button shop-button-mint" href="#sortiment">Sortiment ansehen <ArrowDown size={17}/></a>
        </div>
        <img src="/media/automatenreihe.webp" alt="Automatenreihe von Hanse Vend" width="1000" height="650" fetchPriority="high"/>
      </section>}

      <div className="shop-shell shop-main">
        {catalog?.preview && <p className="shop-preview">Testvorschau · Bitte nur Beispieldaten verwenden · Keine echten Zahlungen</p>}
        {catalog && !catalog.checkout && !catalog.preview && <p className="shop-notice">
          Online-Zahlungen sind derzeit deaktiviert. Für Preise und Bestellanfragen schreib uns an <a href={inquiryLink()}>info@hanse-vend.de</a>.
        </p>}
        {problem && <p className="shop-alert" role="alert">{problem}</p>}
        {notice && <p className="shop-notice" role="status">{notice}</p>}
        {newsletterToken && <section className="shop-card shop-newsletter-confirm">
          <h2>Newsletter-Anmeldung bestätigen</h2>
          <button className="shop-button" disabled={busy} onClick={() => void run(async () => {
            await request('newsletter-confirm', { value: newsletterToken });
            setNewsletterToken(null);
            const url = new URL(location.href);
            url.searchParams.delete('newsletter');
            history.replaceState(null, '', url);
            await loadCatalog();
            setNotice('Deine Newsletter-Anmeldung wurde bestätigt.');
          })}>Anmeldung bestätigen</button>
        </section>}

        {view === 'catalog' && <section id="sortiment" aria-labelledby="stock-heading">
          <div className="shop-section-heading">
            <h2 id="stock-heading">Sortiment</h2>
            {catalog?.available && !profile && <a className="shop-price-link" href="#konto"><LockKeyhole size={15}/> Anmelden für Preise <ArrowUpRight size={15}/></a>}
            {profile && <p>Nettopreise zzgl. MwSt. und Versand</p>}
          </div>
          <div className="shop-categories" aria-label="Produktkategorien">
            {categories.map(({ title, Icon }) => <button key={title} aria-pressed={category === title} onClick={() => setCategory(title)}>
              <Icon size={17} aria-hidden="true"/>{title}
            </button>)}
          </div>
          {!catalog && !problem && <>
            <p role="status">Das Sortiment wird geladen …</p>
            <div className="shop-products" aria-hidden="true">{[1, 2, 3, 4, 5, 6].map(slot => <div className="shop-product shop-skeleton" key={slot}><div/><i/><i/><i/></div>)}</div>
          </>}
          {catalog && !visible.length && <div className="shop-card shop-empty">
            <Package size={32}/><h3>Hier sind noch keine Artikel verfügbar.</h3>
            <button className="shop-button shop-button-outline" onClick={() => setCategory('Alle Produkte')}>Alle Produkte ansehen</button>
          </div>}
          <div className="shop-products shop-products-ready">
            {visible.map(product => {
              const Icon = itemIcons[product.icon as keyof typeof itemIcons] ?? Package;
              return <article className="shop-product" key={product.id}>
                <div className={`shop-product-art shop-product-${product.icon}`} aria-hidden="true"><Icon strokeWidth={1.35} size={64}/></div>
                <div className="shop-product-body">
                  <p className="shop-product-category">{product.category}</p>
                  <h3>{product.name}</h3>
                  <p>{product.pack}</p>
                  {product.ean && <small>EAN Gebinde {product.ean}</small>}
                  <div className="shop-product-action">
                    {product.cents === undefined
                      ? (catalog?.available
                        ? <a href="#konto"><LockKeyhole size={15}/> Preis nach Anmeldung</a>
                        : <a href={inquiryLink(product.name)} aria-label={'Preis anfragen für ' + product.name}>Preis anfragen <ArrowUpRight size={15}/></a>)
                      : <><strong>{euros(product.cents)} <small>netto</small></strong><button className="shop-add" disabled={(cart[product.id] ?? 0) >= 99}
                        aria-label={`${product.name} in den Warenkorb legen`} onClick={() => {
                          updateQuantity(product.id, (cart[product.id] ?? 0) + 1);
                          setNotice(product.name + ' liegt im Warenkorb.');
                        }}><ShoppingBag size={17}/> {cart[product.id] || '+'}</button></>}
                  </div>
                </div>
              </article>;
            })}
          </div>
        </section>}

        {view === 'account' && <>
          <div className="shop-section-heading"><h1>{profile ? 'Mein Konto' : signUp ? 'Kundenkonto erstellen' : 'Anmelden'}</h1></div>
          {checkoutState === 'success' && <p className="shop-notice" role="status">{paymentConfirmed ?
            'Deine Zahlung wurde bestätigt. Die Bestellung erscheint unten.' : 'Stripe hat dich zum Shop zurückgeleitet. Sobald deine Zahlung bestätigt ist, erscheint die Bestellung hier.'}</p>}
          {!catalog && !problem && <p role="status">Der Kundenbereich wird geladen …</p>}
          {catalog && !profile && <div className="shop-card shop-access">
            {catalog.available ? <>
              <form onSubmit={onAccess} key={String(signUp)}>
                {signUp ? <><p>Für Gewerbekunden mit Lieferanschrift in Deutschland.</p><ProfileFields/></> :
                  <label>E-Mail-Adresse<input type="email" name="email" autoComplete="email" maxLength={254} required/></label>}
                <label>Passwort<input type="password" name="password" minLength={12} maxLength={128}
                  autoComplete={signUp ? 'new-password' : 'current-password'} required/></label>
                {signUp && <>
                  <label className="shop-check"><input name="business" type="checkbox" required/><span>Ich kaufe für ein Unternehmen oder im Rahmen meiner gewerblichen Tätigkeit.</span></label>
                  <label className="shop-check"><input name="newsletter" type="checkbox" required/><span>Ich möchte den Newsletter der ViaCash GmbH per E-Mail erhalten. Ich kann die Einwilligung in meinem Konto widerrufen. <a href="/datenschutz.html">Datenschutzerklärung</a></span></label>
                </>}
                <button className="shop-button" disabled={busy}>{signUp ? 'Konto erstellen' : 'Anmelden'} <ArrowRight size={17}/></button>
              </form>
              <button className="shop-text-button" onClick={() => { setSignUp(!signUp); setProblem(''); setNotice(''); }}>
                {signUp ? 'Ich habe bereits ein Konto' : 'Kundenkonto erstellen'}
              </button>
            </> : <p>Kundenkonten sind derzeit deaktiviert. <a href="/shop/#sortiment">Zum Sortiment</a></p>}
          </div>}
          {profile && <div className="shop-account-grid">
            <section className="shop-card">
              <h2>Letzte Bestellungen</h2>
              {!ordersLoaded && <p role="status">Bestellungen werden geladen …</p>}
              {ordersLoaded && !orders.length && <p>Du hast noch keine bezahlten Bestellungen.</p>}
              {orders.map(order => <article key={order.id} className="shop-order">
                <div><strong>{new Date(order.created_at).toLocaleDateString('de-DE')}</strong> <strong>{euros(order.total_cents)}</strong></div>
                <p>{order.items.map(item => `${item.quantity} × ${item.name}`).join(', ')}</p>
                {order.has_invoice ? <a href={`/api/shop?action=invoice&id=${order.id}`}>Rechnung als PDF öffnen <ArrowUpRight size={15}/></a> :
                  <small>Rechnung wird bereitgestellt.</small>}
              </article>)}
              <a className="shop-button shop-button-outline" href="/shop/#sortiment">Zum Sortiment <ArrowRight size={16}/></a>
            </section>
            <section className="shop-card">
              <h2>Kundendaten</h2>
              <form onSubmit={onProfile}>
                <ProfileFields profile={profile}/>
                <label>Aktuelles Passwort bei Änderung der E-Mail-Adresse
                  <input type="password" name="password" autoComplete="current-password" maxLength={128}/>
                </label>
                <button className="shop-button" disabled={busy}>Änderungen speichern</button>
              </form>
              <div className="shop-account-actions">
                <p>Newsletter: {profile.newsletter === 'confirmed' ? 'abonniert' : profile.newsletter === 'pending' ? 'Bestätigung ausstehend' : 'abgemeldet'}</p>
                {profile.newsletter === 'pending' && <button className="shop-text-button" disabled={busy} onClick={() => void run(async () => {
                  await request('newsletter-resend', {});
                  setNotice('Die Bestätigungsmail wurde erneut gesendet.');
                })}>Bestätigungsmail erneut senden</button>}
                {profile.newsletter !== 'off' && <button className="shop-text-button" disabled={busy} onClick={() => void run(async () => {
                  await request('newsletter-off', {});
                  await loadCatalog();
                  setNotice('Du bist vom Newsletter abgemeldet.');
                })}>Newsletter abbestellen</button>}
                <button className="shop-text-button" disabled={busy} onClick={() => void run(async () => {
                  await request('logout', {});
                  setOrders([]);
                  setOrdersLoaded(false);
                  setCart({});
            setAttempt(null);
            sessionStorage.removeItem('hanse-attempt');
                  await loadCatalog();
                  setSignUp(false);
                })}>Abmelden</button>
              </div>
            </section>
          </div>}
        </>}

        {view === 'cart' && <>
          <div className="shop-section-heading"><h1>Warenkorb</h1></div>
          {checkoutState === 'cancel' && <p className="shop-notice">Der Checkout wurde abgebrochen. Dein Warenkorb bleibt gespeichert.</p>}
          {!cartItems.length ? <section className="shop-card shop-empty">
            <ShoppingBag size={30}/><h2>Dein Warenkorb ist leer.</h2><a className="shop-button" href="/shop/#sortiment">Zum Sortiment <ArrowRight size={17}/></a>
          </section> : <div className="shop-account-grid">
            <section className="shop-card">
              <h2>Deine Artikel</h2>
              {cartItems.map(product => <div className="shop-cart-item" key={product.id}>
                <div><h3>{product.name}</h3><p>{product.pack}</p></div>
                <label>Menge<input type="number" min={1} max={99} value={cart[product.id]} onChange={event => {
                  if (event.target.value) updateQuantity(product.id, Number(event.target.value));
                }}/></label>
                {product.cents !== undefined && <strong>{euros(product.cents * cart[product.id])}</strong>}
                <button className="shop-text-button" aria-label={`${product.name} entfernen`} onClick={() => updateQuantity(product.id, 0)}>Entfernen</button>
              </div>)}
            </section>
            <section className="shop-card shop-summary">
              <h2>Zusammenfassung</h2>
              {profile ? <>
                <dl>
                  <div><dt>Warenwert netto</dt><dd>{euros(itemsSubtotal)}</dd></div>
                  <div><dt>Versand netto</dt><dd>{shipping === null ? `${euros(catalog?.shippingCents ?? 0)} je Paket` : `${euros(shipping)} · ${packageCount} Paket(e)`}</dd></div>
                  {taxes.filter(tax => tax.cents > 0).map(tax => <div key={tax.rate}><dt>MwSt. {tax.rate} %</dt><dd>{euros(tax.cents)}</dd></div>)}
                  {shipping !== null && <div><dt>Gesamt brutto</dt><dd>{euros(itemsSubtotal + shipping + taxes.reduce((sum, tax) => sum + tax.cents, 0))}</dd></div>}
                </dl>
                <p>Versand innerhalb Deutschlands</p>
                <button className="shop-button" disabled={busy || !catalog?.checkout} onClick={() => void run(async () => {
                  const checkoutAttempt = attempt ?? crypto.randomUUID();
                  setAttempt(checkoutAttempt);
                  sessionStorage.setItem('hanse-attempt', checkoutAttempt);
                  try {
                    const { url } = await request<{ url: string }>('checkout', { attempt: checkoutAttempt, items: cartItems.map(product => ({ id: product.id, quantity: cart[product.id] })) });
                    location.assign(url);
                  } catch (error) {
                    if ((error as Error & { status?: number }).status === 409) {
                      setAttempt(null);
                      sessionStorage.removeItem('hanse-attempt');
                    }
                    throw error;
                  }
                })}>Weiter zur Stripe-Zahlung <ArrowRight size={17}/></button>
                {!catalog?.checkout && <p>Stripe-Zahlungen sind derzeit nicht freigeschaltet.</p>}
              </> : <a className="shop-button" href="#konto">Anmelden <ArrowRight size={17}/></a>}
            </section>
          </div>}
        </>}
      </div>
    </main>
    <footer className="shop-footer">
      <div className="shop-shell"><span>HANSE VEND · ViaCash GmbH</span><nav aria-label="Rechtliches"><a href="/impressum.html">Impressum</a><a href="/datenschutz.html">Datenschutz</a></nav></div>
    </footer>
  </>;
}

createRoot(document.getElementById('shop-root')!).render(<Shop/>);
