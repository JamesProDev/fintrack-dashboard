import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes, Navigate } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AppLayout } from "@/components/AppLayout";
import { AuthGuard } from "@/components/AuthGuard";
import Login from "./pages/Login";
import Signup from "./pages/Signup";
import ForgotPassword from "./pages/ForgotPassword";
import ResetPassword from "./pages/ResetPassword";
import Dashboard from "./pages/Dashboard";
import Accounts from "./pages/Accounts";
import AccountsOverview from "./pages/AccountsOverview";
import AccountsHistory from "./pages/AccountsHistory";
import Savings from "./pages/Savings";
import RealEstate from "./pages/RealEstate";
import RealEstateUnit from "./pages/RealEstateUnit";
import RealEstatePayments from "./pages/RealEstatePayments";
import Expenses from "./pages/Expenses";
import Stocks from "./pages/Stocks";
import Crypto from "./pages/Crypto";
import Markets from "./pages/Markets";
import Todos from "./pages/Todos";
import Notifications from "./pages/Notifications";
import Settings from "./pages/Settings";
import NotFound from "./pages/NotFound";

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Sonner />
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/signup" element={<Navigate to="/login" replace />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset-password" element={<ResetPassword />} />
          <Route path="/" element={<Navigate to="/dashboard" replace />} />
          <Route
            element={
              <AuthGuard>
                <AppLayout />
              </AuthGuard>
            }
          >
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/accounts" element={<Accounts />} />
            <Route path="/accounts/overview" element={<AccountsOverview />} />
            <Route path="/accounts/history" element={<AccountsHistory />} />
            <Route path="/savings" element={<Savings />} />
            <Route path="/real-estate" element={<RealEstate />} />
            <Route path="/real-estate/:id" element={<RealEstateUnit />} />
            <Route
              path="/real-estate/:id/payments"
              element={<RealEstatePayments />}
            />
            <Route path="/expenses" element={<Expenses />} />
            <Route path="/stocks" element={<Stocks />} />
            <Route path="/crypto" element={<Crypto />} />
            <Route path="/markets" element={<Markets />} />
            <Route path="/todos" element={<Todos />} />
            <Route path="/notifications" element={<Notifications />} />
            <Route path="/settings" element={<Settings />} />
          </Route>
          <Route path="*" element={<NotFound />} />
        </Routes>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
