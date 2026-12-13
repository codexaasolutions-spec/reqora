import { lazy, Suspense } from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import FX from './components/FX';
import { useAuth } from './context/AuthContext';
import { PublicLayout } from './components/Public';
const Layout = lazy(() => import('./components/Layout'));
import { Loading } from './components/ui';
import { TopProgress } from './components/Motion';
import Home from './pages/Home';
// Home ships in the first bundle; every other page loads on demand so the landing page stays small.
const named = (load, name) => lazy(() => load().then((m) => ({ default: m[name] })));
const products = () => import('./pages/Products'); const statics = () => import('./pages/Static');
const auth = () => import('./pages/Auth'); const shared = () => import('./pages/Shared');
const buyer = () => import('./pages/Buyer'); const seller = () => import('./pages/Seller'); const admin = () => import('./pages/Admin');
const ImageSearch = lazy(() => import('./pages/ImageSearch'));
const Products = named(products, 'default'); const ProductDetail = named(products, 'ProductDetail');
const HowItWorks = named(statics, 'HowItWorks'); const Community = named(statics, 'Community'); const RoleLanding = named(statics, 'RoleLanding'); const NotFound = named(statics, 'NotFound');
const Login = named(auth, 'Login'); const Register = named(auth, 'Register');
const Overview = named(shared, 'Overview'); const Notifications = named(shared, 'Notifications'); const Profile = named(shared, 'Profile'); const Orders = named(shared, 'Orders');
const RequestDetail = lazy(() => import('./pages/RequestDetail')); const OrderDetail = lazy(() => import('./pages/OrderDetail')); const Feed = lazy(() => import('./pages/Feed'));
const MyRequests = named(buyer, 'MyRequests'); const CreateRequest = named(buyer, 'CreateRequest');
const SellerProducts = named(seller, 'SellerProducts'); const SellerOffers = named(seller, 'SellerOffers'); const Escalations = named(seller, 'Escalations');
const SupplierOffers = named(() => import('./pages/Supplier'), 'SupplierOffers');
const AdminUsers = named(admin, 'AdminUsers'); const AdminProducts = named(admin, 'AdminProducts'); const AdminCategories = named(admin, 'AdminCategories');
const AdminRequests = named(admin, 'AdminRequests'); const AdminOffers = named(admin, 'AdminOffers'); const AdminSettings = named(admin, 'AdminSettings'); const AdminHelp = named(admin, 'AdminHelp');
const cartPage = () => import('./pages/Cart'); const Cart = named(cartPage, 'default'); const Checkout = named(cartPage, 'Checkout'); const Pay = named(cartPage, 'Pay');
const Messages = lazy(() => import('./pages/Messages'));
const extra = () => import('./pages/Extra');
const storesPage = () => import('./pages/Stores');
const Store = named(storesPage, 'Store'); const StorefrontSettings = named(storesPage, 'StorefrontSettings'); const AdminBanners = named(storesPage, 'AdminBanners'); const AdminRequestModeration = named(storesPage, 'AdminRequestModeration');
const BuyerCommunity = named(extra, 'BuyerCommunity'); const SellerInsights = named(extra, 'SellerInsights'); const Payouts = named(extra, 'Payouts'); const SellerReviews = named(extra, 'SellerReviews');
const AdminDisputes = named(extra, 'AdminDisputes'); const AdminFlags = named(extra, 'AdminFlags'); const AdminPayouts = named(extra, 'AdminPayouts');

function Guard({ role }) {
  const { user, loading } = useAuth(); const loc = useLocation();
  if (loading) return <div className="mx-auto max-w-5xl p-8"><Loading /></div>;
  if (!user) return <Navigate to="/login" state={{ from: loc.pathname }} replace />;
  if (user.role !== role) return <Navigate to={`/${user.role}`} replace />;
  return <Layout />;
}


export default function App() {
  return (
    <>
    <TopProgress />
    <><FX />
    <Suspense fallback={<div className="mx-auto max-w-5xl p-8"><Loading /></div>}>
    <Routes>
      <Route element={<PublicLayout />}>
        <Route path="/" element={<Home />} />
        <Route path="/products" element={<Products />} />
        <Route path="/products/:id" element={<ProductDetail />} />
        <Route path="/image-search" element={<ImageSearch />} />
        <Route path="/store/:id" element={<Store />} />
        <Route path="/how-it-works" element={<HowItWorks />} />
        <Route path="/community" element={<Community />} />
        <Route path="/sellers" element={<RoleLanding role="seller" />} />
        <Route path="/suppliers" element={<RoleLanding role="supplier" />} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/cart" element={<Cart />} />
        <Route path="/checkout" element={<Checkout />} />
        <Route path="/pay" element={<Pay />} />
        <Route path="*" element={<NotFound />} />
      </Route>

      <Route path="/buyer" element={<Guard role="buyer" />}>
        <Route index element={<Overview />} />
        <Route path="requests" element={<MyRequests />} />
        <Route path="requests/new" element={<CreateRequest />} />
        <Route path="requests/:id" element={<RequestDetail />} />
        <Route path="orders" element={<Orders />} />
        <Route path="orders/:id" element={<OrderDetail />} />
        <Route path="community" element={<BuyerCommunity />} />
        <Route path="messages" element={<Messages />} />
        <Route path="messages/:id" element={<Messages />} />
        <Route path="notifications" element={<Notifications />} />
        <Route path="profile" element={<Profile />} />
      </Route>

      <Route path="/seller" element={<Guard role="seller" />}>
        <Route index element={<Overview />} />
        <Route path="products" element={<SellerProducts />} />
        <Route path="requests" element={<Feed />} />
        <Route path="requests/:id" element={<RequestDetail />} />
        <Route path="offers" element={<SellerOffers />} />
        <Route path="escalations" element={<Escalations />} />
        <Route path="escalations/:id" element={<RequestDetail />} />
        <Route path="orders" element={<Orders />} />
        <Route path="orders/:id" element={<OrderDetail />} />
        <Route path="insights" element={<SellerInsights />} />
        <Route path="reviews" element={<SellerReviews />} />
        <Route path="storefront" element={<StorefrontSettings />} />
        <Route path="payouts" element={<Payouts />} />
        <Route path="messages" element={<Messages />} />
        <Route path="messages/:id" element={<Messages />} />
        <Route path="notifications" element={<Notifications />} />
        <Route path="profile" element={<Profile />} />
      </Route>

      <Route path="/supplier" element={<Guard role="supplier" />}>
        <Route index element={<Overview />} />
        <Route path="requests" element={<Feed />} />
        <Route path="requests/:id" element={<RequestDetail />} />
        <Route path="offers" element={<SupplierOffers />} />
        <Route path="orders" element={<Orders />} />
        <Route path="orders/:id" element={<OrderDetail />} />
        <Route path="payouts" element={<Payouts />} />
        <Route path="messages" element={<Messages />} />
        <Route path="messages/:id" element={<Messages />} />
        <Route path="notifications" element={<Notifications />} />
        <Route path="profile" element={<Profile />} />
      </Route>

      <Route path="/admin" element={<Guard role="admin" />}>
        <Route index element={<Overview />} />
        <Route path="users" element={<AdminUsers />} />
        <Route path="products" element={<AdminProducts />} />
        <Route path="categories" element={<AdminCategories />} />
        <Route path="requests" element={<AdminRequests />} />
        <Route path="requests/:id" element={<RequestDetail />} />
        <Route path="offers" element={<AdminOffers />} />
        <Route path="orders" element={<Orders />} />
        <Route path="orders/:id" element={<OrderDetail />} />
        <Route path="notifications" element={<Notifications />} />
        <Route path="settings" element={<AdminSettings />} />
        <Route path="help" element={<AdminHelp />} />
        <Route path="disputes" element={<AdminDisputes />} />
        <Route path="flags" element={<AdminFlags />} />
        <Route path="moderation" element={<AdminRequestModeration />} />
        <Route path="banners" element={<AdminBanners />} />
        <Route path="payouts" element={<AdminPayouts />} />
      </Route>
    </Routes>
    </Suspense></>
    </>
  );
}
