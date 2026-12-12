// Seeds DEVELOPMENT demo data. Usage: npm run seed   (adds data if DB is empty)
//                                     npm run seed:reset  (wipes REQORA collections first)
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { env } from './config/env.js';
import * as M from './models/index.js';
import { demoUrl } from './utils/cloudinary.js';

const reset = process.argv.includes('--reset');
// --auto runs on every "npm start": it seeds only when SEED_DEMO=true and the database has no users.
const auto = process.argv.includes('--auto');
if (auto && process.env.SEED_DEMO !== 'true') process.exit(0);
if (auto && reset) { console.error('--auto cannot be combined with --reset.'); process.exit(1); }
if (env.nodeEnv === 'production' && !auto) { console.error('Refusing to seed in production. Set SEED_DEMO=true to seed an empty database on start.'); process.exit(1); }
await mongoose.connect(env.mongoUri);
if (reset) {
  for (const k of ['User', 'Category', 'Product', 'BuyerRequest', 'Offer', 'SourcingOffer', 'Order', 'Notification', 'Setting', 'AuditLog']) await M[k].deleteMany({});
  console.log('Collections cleared.');
} else if (await M.User.exists({})) {
  console.log('Database already has users. Run "npm run seed:reset" to wipe and reseed.'); process.exit(0);
}

const hash = await bcrypt.hash('Demo@12345', 10);
const mk = (name, email, role, extra = {}) => ({ name, email, role, passwordHash: hash, status: 'active', phone: '0300-1234567', ...extra });
const [admin] = await M.User.insertMany([{ ...mk('Platform Admin', env.adminEmail, 'admin'), passwordHash: await bcrypt.hash(env.adminPassword, 10) }]);
const [buyer1, buyer2] = await M.User.insertMany([
  mk('Ayesha Khan', 'buyer1@reqora.test', 'buyer', { city: 'Lahore', address: '12 Model Town, Lahore' }),
  mk('Bilal Ahmed', 'buyer2@reqora.test', 'buyer', { city: 'Sahiwal', address: '45 Farid Town, Sahiwal' }),
]);
const [s1, s2, s3, s4] = await M.User.insertMany([
  mk('Usman Tariq', 'seller1@reqora.test', 'seller', { businessName: 'TechNest Electronics', businessDescription: 'Laptops, phones and accessories.', city: 'Lahore' }),
  mk('Sana Malik', 'seller2@reqora.test', 'seller', { businessName: 'HomeCraft Living', businessDescription: 'Furniture and home essentials.', city: 'Faisalabad' }),
  mk('Hamza Raza', 'seller3@reqora.test', 'seller', { businessName: 'GearPoint Sports', businessDescription: 'Sports and outdoor gear.', city: 'Karachi' }),
  mk('Mahnoor Aslam', 'seller4@reqora.test', 'seller', { businessName: 'Urban Threads', businessDescription: 'Fashion, footwear and accessories.', city: 'Islamabad' }),
]);
const [sup1, sup2] = await M.User.insertMany([
  mk('Imran Sheikh', 'supplier1@reqora.test', 'supplier', { businessName: 'Global Import Traders', businessDescription: 'Direct importer of electronics and appliances.', city: 'Karachi' }),
  mk('Nadia Hussain', 'supplier2@reqora.test', 'supplier', { businessName: 'Punjab Wholesale Hub', businessDescription: 'Wholesale furniture and household goods.', city: 'Lahore' }),
]);
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-');
const cats = await M.Category.insertMany(['Electronics', 'Furniture', 'Sports & Outdoor', 'Home Appliances', 'Fashion'].map((n) => ({ name: n, slug: slug(n) })));
const C = Object.fromEntries(cats.map((c) => [c.name, c._id]));
// Demo photos live in server/uploads/demo (Unsplash photos, free to use under the Unsplash License).
const pic = (f) => (process.env.CLOUDINARY_CLOUD_NAME ? demoUrl(f) : `/uploads/demo/${f}.jpg`);
await M.Product.insertMany([
  { seller: s1._id, name: 'Dell Inspiron 15 Laptop', description: 'Core i5, 8GB RAM, 512GB SSD, 15.6" FHD display.\nSlim aluminium body, backlit keyboard, 1-year warranty.', category: C.Electronics, brand: 'Dell', price: 145000, stock: 8, image: pic('laptop-silver') },
  { seller: s1._id, name: 'Apple MacBook Pro 14"', description: 'M3 chip, 16GB unified memory, 512GB SSD.\nLiquid Retina XDR display, up to 18 hours battery.', category: C.Electronics, brand: 'Apple', price: 489000, stock: 3, image: pic('macbook-pro') },
  { seller: s1._id, name: 'Apple iPhone 12 128GB', description: 'PTA approved, 128GB, dual camera.\nIncludes leather case. Box-packed with 6-month warranty.', category: C.Electronics, brand: 'Apple', price: 165000, stock: 4, image: pic('iphone-airpods') },
  { seller: s1._id, name: 'Smartphone 6.1" OLED, 64GB', description: 'Edge-to-edge OLED display, Face ID, 12MP camera.\nRefurbished, grade A, 3-month warranty.', category: C.Electronics, brand: 'Apple', price: 98000, stock: 6, image: pic('smartphone') },
  { seller: s1._id, name: 'Wireless Optical Mouse', description: 'Silent clicks, 2.4GHz nano receiver, 12-month battery life.', category: C.Electronics, brand: 'Logitech', price: 4500, stock: 25, image: pic('wireless-mouse') },
  { seller: s1._id, name: 'Wireless Noise-Cancelling Headphones', description: 'Over-ear, active noise cancellation, 30-hour battery.\nFoldable design with carry case.', category: C.Electronics, brand: 'Samsung', price: 38500, stock: 10, image: pic('headphones') },
  { seller: s1._id, name: 'Studio Headphones, Leather Edition', description: 'Premium tan leather ear cushions, aluminium frame, Bluetooth 5.3.', category: C.Electronics, brand: 'SoundCore', price: 27000, stock: 7, image: pic('headphones-leather') },
  { seller: s1._id, name: 'Smartwatch with AMOLED Display', description: 'Heart rate, SpO2, sleep tracking, 7-day battery.\nWater resistant (5 ATM).', category: C.Electronics, brand: 'Amazfit', price: 21500, stock: 12, image: pic('smartwatch') },
  { seller: s1._id, name: 'Sony Alpha Mirrorless Camera Kit', description: '24MP full-frame sensor with three prime lenses (24mm, 40mm, 50mm).\nIdeal for portraits and street photography.', category: C.Electronics, brand: 'Sony', price: 365000, stock: 2, image: pic('camera') },
  { seller: s2._id, name: 'Upholstered Swivel Lounge Chair', description: 'Woven fabric shell on a solid oak four-star base.\n360-degree swivel, ideal for study or reception.', category: C.Furniture, brand: 'HomeCraft', price: 32000, stock: 10, image: pic('lounge-chair') },
  { seller: s2._id, name: 'Minimal Work Desk, 4ft', description: 'Laminated top on adjustable trestle legs with storage shelf.\nFits a monitor, lamp and plants comfortably.', category: C.Furniture, brand: 'HomeCraft', price: 45000, stock: 4, image: pic('work-desk') },
  { seller: s2._id, name: 'Velvet 3-Seater Sofa', description: 'Emerald velvet upholstery, tufted seat, solid wood legs.\nIncludes two bolster cushions.', category: C.Furniture, brand: 'HomeCraft', price: 159000, stock: 3, image: pic('velvet-sofa') },
  { seller: s2._id, name: 'Industrial Floor Lamp', description: 'Matte grey metal shade, adjustable head, E27 bulb holder.', category: C.Furniture, brand: 'Lumina', price: 14500, stock: 9, image: pic('floor-lamp') },
  { seller: s2._id, name: 'Front Load Washing Machine 7kg', description: '1200 RPM, 15 wash programmes, inverter motor.\nQuick wash in 15 minutes.', category: C['Home Appliances'], brand: 'Haier', price: 129000, stock: 5, image: pic('washing-machine') },
  { seller: s2._id, name: 'Coffee Grinder & Drip Brewer Set', description: 'Conical burr grinder with 40 settings plus a 10-cup filter coffee brewer.', category: C['Home Appliances'], brand: 'Moccamaster', price: 118000, stock: 2, image: pic('coffee-station') },
  { seller: s3._id, name: 'Leather Cricket Ball (Match Grade)', description: 'Hand-stitched four-piece leather ball, 156g. Box of 6.', category: C['Sports & Outdoor'], brand: 'GearPoint', price: 9500, stock: 20, image: pic('cricket-ball') },
  { seller: s3._id, name: 'Rubber Hex Dumbbells Set', description: 'Pairs from 2.5kg to 25kg, chrome knurled handles.\nCommercial gym grade.', category: C['Sports & Outdoor'], brand: 'FitPro', price: 85000, stock: 5, image: pic('dumbbell-rack') },
  { seller: s3._id, name: 'Pro Dumbbell Pair 10kg', description: 'Urethane heads, anti-roll design, ergonomic grip.', category: C['Sports & Outdoor'], brand: 'FitPro', price: 16500, stock: 14, image: pic('dumbbells') },
  { seller: s4._id, name: 'Nike Free RN Flyknit Running Shoes', description: 'Lightweight knit upper, flexible sole, sizes 39-45.', category: C.Fashion, brand: 'Nike', price: 24500, stock: 11, image: pic('running-shoes') },
  { seller: s4._id, name: 'Ray-Ban Wayfarer Polarized Sunglasses', description: 'Classic black frame, polarized G-15 lenses, 100% UV protection.', category: C.Fashion, brand: 'Ray-Ban', price: 42000, stock: 6, image: pic('sunglasses') },
  { seller: s4._id, name: 'Black Leather Biker Jacket', description: 'Faux leather, asymmetric zip, quilted lining. Sizes S-XL.', category: C.Fashion, brand: 'Urban Threads', price: 18900, stock: 8, image: pic('leather-jacket') },
  { seller: s4._id, name: 'Structured Leather Top-Handle Bag', description: 'Coral red calf leather, detachable shoulder strap, metal clasp.', category: C.Fashion, brand: 'Urban Threads', price: 36500, stock: 4, image: pic('handbag') },
  { seller: s4._id, name: 'Chanel N°5 Eau de Parfum 100ml', description: 'Original, sealed box. Floral aldehyde fragrance.', category: C.Fashion, brand: 'Chanel', price: 68000, stock: 5, image: pic('perfume') },
  { seller: s4._id, name: 'Everyday Laptop Backpack', description: 'Water-resistant navy canvas, padded 15.6" laptop sleeve, 22L.', category: C.Fashion, brand: 'Urban Threads', price: 7900, stock: 18, image: pic('backpack') },
]);
const prods = await M.Product.find().lean();
const dell = prods.find((p) => p.name.startsWith('Dell'));

const hist = (s, by, note) => [{ status: s, by, note }];
const r1 = await M.BuyerRequest.create({ buyer: buyer1._id, title: 'Dell laptop for university, i5 or better', description: 'Need a laptop for programming coursework. 16GB RAM preferred, SSD, under budget.', category: C.Electronics, quantity: 1, budget: 160000, deliveryCity: 'Lahore', statusHistory: hist('open', buyer1._id, 'Request submitted') });
const r2 = await M.BuyerRequest.create({ buyer: buyer2._id, title: '20 ergonomic chairs for a new office', description: 'Bulk order of mesh-back chairs with lumbar support for a software house.', category: C.Furniture, quantity: 20, budget: 600000, deliveryCity: 'Sahiwal', statusHistory: hist('open', buyer2._id, 'Request submitted') });
const r3 = await M.BuyerRequest.create({ buyer: buyer1._id, title: 'Commercial espresso machine (2 group)', description: 'Looking for a 2-group commercial espresso machine for a cafe. Imported brand preferred.', category: C['Home Appliances'], quantity: 1, budget: 900000, deliveryCity: 'Lahore', statusHistory: hist('open', buyer1._id, 'Request submitted') });
const r4 = await M.BuyerRequest.create({ buyer: buyer2._id, title: 'Cricket bat for club cricket', description: 'English willow bat, short handle.', category: C['Sports & Outdoor'], quantity: 1, budget: 25000, deliveryCity: 'Sahiwal', statusHistory: hist('open', buyer2._id, 'Request submitted') });

// r1: two seller offers
await M.Offer.create({ request: r1._id, seller: s1._id, product: dell._id, price: 148000, quantity: 1, deliveryDays: 2, description: 'In stock in Lahore. 1-year warranty.' });
await M.Offer.create({ request: r1._id, seller: s3._id, price: 152000, quantity: 1, deliveryDays: 5, description: 'Can arrange from partner store, 6-month warranty.' });
r1.status = 'offers_received'; r1.statusHistory.push({ status: 'offers_received', by: s1._id, note: 'First offer received' }); await r1.save();
// r2: offer from seller 2
await M.Offer.create({ request: r2._id, seller: s2._id, price: 29500, quantity: 20, deliveryDays: 7, description: 'Bulk pricing for 20 units.' });
r2.status = 'offers_received'; await r2.save();
// r3: escalated with supplier offers
r3.status = 'supplier_offers_received'; r3.escalation = { seller: s2._id, note: 'No catalog product matches; need imported commercial machine.', at: new Date() };
r3.statusHistory.push({ status: 'supplier_sourcing', by: s2._id, note: 'Escalated to suppliers' }, { status: 'supplier_offers_received', by: sup1._id, note: 'Supplier offer received' }); await r3.save();
await M.SourcingOffer.create({ request: r3._id, supplier: sup1._id, seller: s2._id, price: 780000, quantity: 1, deliveryDays: 21, description: 'Imported 2-group machine, 12-month warranty, import via Karachi port.' });
await M.SourcingOffer.create({ request: r3._id, supplier: sup2._id, seller: s2._id, price: 820000, quantity: 1, deliveryDays: 14, description: 'Available from local distributor stock.' });
// r4: completed order flow
const accepted = await M.Offer.create({ request: r4._id, seller: s3._id, price: 18500, quantity: 1, deliveryDays: 3, description: 'Grade 1 English willow, short handle.', status: 'accepted' });
const order = await M.Order.create({ orderNumber: 'RQ-DEMO001', buyer: buyer2._id, seller: s3._id, request: r4._id, offer: accepted._id,
  item: { title: r4.title, description: accepted.description, quantity: 1, unitPrice: 18500 }, total: 18500, shippingAddress: buyer2.address, status: 'shipped', paymentStatus: 'awaiting_payment',
  trackingNote: 'Shipped via TCS, tracking 77881234', statusHistory: [{ status: 'pending', by: buyer2._id }, { status: 'confirmed', by: s3._id }, { status: 'processing', by: s3._id }, { status: 'shipped', by: s3._id }] });
r4.status = 'ordered'; r4.acceptedOffer = accepted._id; r4.order = order._id; await r4.save();
await M.Notification.insertMany([
  { user: buyer1._id, type: 'new_offer', message: 'New offer on "Dell laptop for university, i5 or better"', link: `/buyer/requests/${r1._id}` },
  { user: s2._id, type: 'sourcing_offer', message: 'New supplier offer on "Commercial espresso machine (2 group)"', link: `/seller/escalations/${r3._id}` },
]);
console.log('Seed complete.\nDemo logins (development only):\n  admin     ' + env.adminEmail + ' / ' + env.adminPassword + '\n  buyers    buyer1@reqora.test, buyer2@reqora.test\n  sellers   seller1@reqora.test .. seller4@reqora.test\n  suppliers supplier1@reqora.test, supplier2@reqora.test\n  password  Demo@12345 (all non-admin demo accounts)');
await mongoose.disconnect();
