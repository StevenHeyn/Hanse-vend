export const products = [
  { id: 'flo-maori', category: '24-7 Produkte', name: 'Flo Vendingbecher Maori Schwarz', pack: '30 × 80 Becher · 180 ml / 21 cl · 7 oz', ean: '18054659008275', cents: 12178, icon: 'cup' },
  { id: 'ap-magic', category: 'Getränke', name: 'AP Magic Topping', pack: '10 × 1 kg', ean: '4044146007222', cents: 7710, icon: 'powder' },
  { id: 'harry-choco', category: 'Getränke', name: 'Kaffee Harry Menuetto Choco', pack: '10 × 1 kg', ean: '4262429350166', cents: 8220, icon: 'choco' },
  { id: 'harry-zitrone', category: 'Getränke', name: 'Kaffee Harry Zitronen-Tee', pack: '10 × 1 kg', ean: '4262429350265', cents: 6740, icon: 'tea' },
  { id: 'ap-zucker', category: 'Getränke', name: 'AP Automatenzucker, fein', pack: '10 × 1 kg', ean: '4044146007161', cents: 3640, icon: 'sugar' },
  { id: 'lavazza-gusto', category: 'Getränke', name: 'Lavazza Expert Gusto Forte Espresso', pack: '6 × 1 kg Kaffeebohnen', cents: 10140, tax: 7, icon: 'coffee' },
].map(product => ({ tax: 19, ...product }));

export const shippingCents = 990;
