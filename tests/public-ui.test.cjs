/* node tests/public-ui.test.cjs
 * Public-facing pages share one responsive design without changing the admin UI.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');

const pages = [
  'index.html', 'shop.html', 'product.html', 'checkout.html',
  'training.html', 'contact.html',
  'build-your-look.html', 'build-your-style.html'
];
for (const file of pages) {
  const html = read(file);
  assert.match(html, /class="[^"]*timzy-public/, file + ': shared body');
  assert.match(html, /assets\/css\/storefront-ui\.css\?v=\d+(?=")/, file + ': shared CSS');
  assert.match(html, /assets\/js\/storefront-ui\.js\?v=1/, file + ': shared navigation JS');
  assert.match(html, /class="site-header"/, file + ': shared header');
  assert.match(html, /class="shop-bag-btn"/, file + ': same basket control');
  assert.match(html, /class="container shop-footer"/, file + ': same footer');
  assert.match(html, /href="shop\.html"/, file + ': shop link');
  assert.match(html, /aria-controls="navLinks"/, file + ': mobile menu semantics');
  assert.equal((html.match(/id="bagCount"/g) || []).length, 1,
    file + ': one accessible basket counter');
  assert.doesNotMatch(html, /class="floating-bag"/,
    file + ': avoid duplicate floating bag controls');
  assert.match(html, /assets\/js\/app\.js\?v=[a-zA-Z0-9]+(?=")/,
    file + ': same commerce application version');
  assert.equal((html.match(/<header class="site-header">/g) || []).length, 1);
}

const shop = read('shop.html');
const product = read('product.html');
const checkout = read('checkout.html');
const training = read('training.html');
const contact = read('contact.html');
const builder = read('build-your-look.html');
const sharedStyles = read('assets/css/storefront-ui.css');
const sharedJS = read('assets/js/storefront-ui.js');
const shopStyles = read('assets/css/shop-showcase.css');
const productStyles = read('assets/css/product-purchase.css');
const catalog = read('catalog.html');
const login = read('login.html');

assert.match(sharedStyles, /body\.timzy-public/);
assert.match(sharedStyles, /font-family: Inter/);
assert.match(sharedStyles, /@media\(max-width: 620px\)/);
assert.match(sharedStyles, /\.shop-bag-btn/);
assert.match(sharedStyles, /\.site-header/);
assert.match(sharedStyles, /\.site-footer/);
assert.match(sharedStyles, /\.hero-title/);
assert.match(sharedStyles, /\.field/);
assert.match(sharedStyles, /focus-visible/);
assert.match(sharedJS, /aria-expanded/);
assert.match(sharedJS, /Escape/);
assert.doesNotMatch(sharedJS, /App\.checkout|App\.cart|\.loadProducts\(/,
  'Shared JS must not overwrite core commerce logic');
assert.match(shopStyles, /repeat\(2,minmax\(0,1fr\)\)/,
  'Shop still has two mobile columns');
assert.match(productStyles, /product-material-link/,
  'Product page keeps material cross-link');

assert.match(shop, /storefront-preview\.js\?v=1/,
  'Shop can show safe examples for empty live categories');
assert.match(product, /storefront-preview\.js\?v=1/,
  'Product detail can resolve example IDs');
assert.match(shop, /catalogSampleNotice/,
  'Shop clearly labels sample catalogue');
assert.match(catalog, /location\.replace\('shop\.html'/,
  'Old catalogue URL redirects to the new shop');
assert.match(catalog, /storefront-ui\.css/, 'Old catalogue fallback is styled');
assert.match(login, /storefront-ui\.css/, 'Staff redirect fallback is styled');
assert.match(checkout, /id="checkoutForm"/, 'Checkout form is preserved');
assert.match(training, /training/i);
assert.match(training,/public-contact\.js\?v=3/, 'Training uses CMS update contact number');
assert.match(contact,/Wuse: Block 24, Shop 269/);
assert.match(contact,/Wuye: Shop 4, Stella Obasanjo Block, Wuye Market/);
assert.doesNotMatch(contact,/Exact shop address will be updated here/);
assert.match(contact,/Review and send it yourself in WhatsApp/);
assert.match(checkout,/No payment is taken and no confirmed order is created here/);
assert.match(sharedStyles,/cart-drawer:not\(\.open\).*visibility:hidden/);
assert.match(contact, /contact/i);
assert.match(builder, /builder/i);

const core = read('assets/js/app.js');
assert.match(core, /sampleListing===true/, 'Checkout blocks preview submissions');
assert.match(core, /Remove sample preview items before placing an order/,
  'Direct WhatsApp basket action also blocks preview submissions');
assert.match(core, /aria-modal="true" aria-labelledby="cartTitle" aria-hidden="true" inert/);
assert.match(core, /App\.cart\._returnFocus/);
assert.match(core, /syncMeasurementSection/);
assert.ok(core.includes("$$('[data-open-bag],.floating-bag,.cart-fab').forEach"),'Bag setup uses all trigger elements');
assert.ok(core.includes("$$('[data-measurement-box]',section).forEach"),'Measurement visibility updates all boxes');
assert.match(core, /sampleListing:p\.raw\?\.sampleListing===true/,
  'Global basket addition keeps sample flag');

const admin = read('admin/index.html');
assert.doesNotMatch(admin, /storefront-ui\.(?:js|css)/,
  'Private admin design stays separate from storefront');

console.log('PASS: Timzy shared public UI, consistent header and cart, preserved features.');

// The public CMS may store a Nigerian domestic mobile number. Never send
// visitors to an invalid national-format wa.me link or change merchant data.
const vm = require('node:vm');
for (const [number,expected] of [['07012345678','2347012345678'],['+234 701 234 5678','2347012345678'],['00442012345678','442012345678'],['not-a-number','2348114599250']]) {
  const link={href:'https://wa.me/2348114599250'};
  const window={TIMZY_CONFIG:{whatsappNumber:'2348114599250'},TIMZY_FIREBASE:{db:{collection(){return {doc(){return {onSnapshot(fn){fn({exists:true,data:()=>({whatsapp:number})})}}}}}}}};
  const document={querySelectorAll(selector){return selector==='a[href^="https://wa.me/"]'?[link]:[]},querySelector(){return null}};
  vm.runInNewContext(read('assets/js/public-contact.js'),{window,document,URL,console});
  assert.equal(window.TIMZY_CONFIG.whatsappNumber,expected);
  assert.equal(link.href,'https://wa.me/'+expected);
}
assert.match(shopStyles,/body\.page-shop\.timzy-public \.floating-whatsapp \{display:none!important\}/);
console.log('PASS: Nigerian WhatsApp routing, international numbers, invalid input fallback and unobstructed gallery.');
