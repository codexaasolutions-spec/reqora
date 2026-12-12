import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import { PublicLayout } from './components/Public';
import Layout from './components/Layout';
import { Loading } from './components/ui';
import { TopProgress } from './components/Motion';
import Home from './pages/Home';
import Products, { ProductDetail } from './pages/Products';
import { HowItWorks, Community, RoleLanding, NotFound } from './pages/Static';
import { Login, Register } from './pages/Auth';
import { Overview, Notifications, Profile, Orders } from './pages/Shared';
import RequestDetail from './pages/RequestDetail';
import OrderDetail from './pages/OrderDetail';
import Feed from './pages/Feed';
import { MyRequests, CreateRequest } from './pages/Buyer';
import { SellerProducts, SellerOffers, Escalations } from './pages/Seller';
import { SupplierOffers } from './pages/Supplier';
import { AdminUsers, AdminProducts, AdminCategories, AdminRequests, AdminOffers, AdminSettings } from './pages/Admin';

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
    <Routes>
      <Route element={<PublicLayout />}>
        <Route path="/" element={<Home />} />
        <Route path="/products" element={<Products />} />
        <Route path="/products/:id" element={<ProductDetail />} />
        <Route path="/how-it-works" element={<HowItWorks />} />
        <Route path="/community" element={<Community />} />
        <Route path="/sellers" element={<RoleLanding role="seller" />} />
        <Route path="/suppliers" element={<RoleLanding role="supplier" />} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="*" element={<NotFound />} />
      </Route>

      <Route path="/buyer" element={<Guard role="buyer" />}>
        <Route index element={<Overview />} />
        <Route path="requests" element={<MyRequests />} />
        <Route path="requests/new" element={<CreateRequest />} />
        <Route path="requests/:id" element={<RequestDetail />} />
        <Route path="orders" element={<Orders />} />
        <Route path="orders/:id" element={<OrderDetail />} />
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
        <Route path="notifications" element={<Notifications />} />
        <Route path="profile" element={<Profile />} />
      </Route>

      <Route path="/supplier" element={<Guard role="supplier" />}>
        <Route index element={<Overview />} />
        <Route path="requests" element={<Feed />} />
        <Route path="requests/:id" element={<RequestDetail />} />
        <Route path="offers" element={<SupplierOffers />} />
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
      </Route>
    </Routes>
    </>
  );
}
