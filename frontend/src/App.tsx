import { Navigate, Route, Routes } from "react-router-dom";
import Shell from "./components/Shell";
import { inTenant, useSession } from "./lib/useSession";
import Landing from "./pages/landing/Landing";
import Login from "./pages/Login";
import { Audit, Billing, Console, Health, Tenants } from "./pages/provider/Provider";
import { Execution, Risks, Roadmap } from "./pages/reference/Delivery";
import { Metrics, Personas, Product, Requirements, UseCases } from "./pages/reference/Solution";
import { Agents, Architecture, Engines, Schemas, Tools } from "./pages/reference/Technical";
import Dashboard from "./pages/tenant/Dashboard";
import Journey from "./pages/tenant/Journey";
import Runs from "./pages/tenant/Runs";
import Settings from "./pages/tenant/Settings";

function RequireAuth({ children }: { children: JSX.Element }) {
  const s = useSession();
  return s ? children : <Navigate to="/login" replace />;
}
function TenantOnly({ children }: { children: JSX.Element }) {
  const s = useSession();
  return inTenant(s) ? children : <Navigate to="/app/provider/console" replace />;
}
function ProviderOnly({ children }: { children: JSX.Element }) {
  const s = useSession();
  return s?.role === "provider" && !s.viewAs ? children : <Navigate to="/app/dashboard" replace />;
}
function Home() {
  const s = useSession();
  return <Navigate to={s?.role === "provider" && !s.viewAs ? "/app/provider/console" : "/app/dashboard"} replace />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/login" element={<Login />} />
      <Route path="/app" element={<RequireAuth><Shell /></RequireAuth>}>
        <Route index element={<Home />} />
        <Route path="dashboard" element={<TenantOnly><Dashboard /></TenantOnly>} />
        <Route path="journey" element={<TenantOnly><Journey /></TenantOnly>} />
        <Route path="journey/:uc" element={<TenantOnly><Journey /></TenantOnly>} />
        <Route path="runs" element={<TenantOnly><Runs /></TenantOnly>} />
        <Route path="settings" element={<TenantOnly><Settings /></TenantOnly>} />
        <Route path="provider/console" element={<ProviderOnly><Console /></ProviderOnly>} />
        <Route path="provider/tenants" element={<ProviderOnly><Tenants /></ProviderOnly>} />
        <Route path="provider/billing" element={<ProviderOnly><Billing /></ProviderOnly>} />
        <Route path="provider/health" element={<ProviderOnly><Health /></ProviderOnly>} />
        <Route path="provider/audit" element={<ProviderOnly><Audit /></ProviderOnly>} />
        <Route path="usecases" element={<UseCases />} />
        <Route path="usecases/:id" element={<UseCases />} />
        <Route path="product" element={<Product />} />
        <Route path="personas" element={<Personas />} />
        <Route path="metrics" element={<Metrics />} />
        <Route path="requirements" element={<Requirements />} />
        <Route path="architecture" element={<Architecture />} />
        <Route path="engines" element={<Engines />} />
        <Route path="agents" element={<Agents />} />
        <Route path="tools" element={<Tools />} />
        <Route path="schemas" element={<Schemas />} />
        <Route path="schemas/:id" element={<Schemas />} />
        <Route path="execution" element={<Execution />} />
        <Route path="roadmap" element={<Roadmap />} />
        <Route path="risks" element={<Risks />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
