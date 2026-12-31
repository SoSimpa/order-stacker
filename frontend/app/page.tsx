"use client";

import { useEffect, useState, useMemo } from "react";
import { useRouter } from "next/navigation";
import { Layers, LogOut, Mail, RefreshCw, Calendar, Filter } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { ordersApi, StackedWindow } from "@/lib/api";
import { toast } from "sonner";
import { format, parseISO } from "date-fns";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from "recharts";

export default function DashboardPage() {
  const router = useRouter();
  const [stacks, setStacks] = useState<StackedWindow[]>([]);
  const [loading, setLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [window, setWindow] = useState<"hourly" | "daily" | "weekly" | "custom">("daily");
  const [customHours, setCustomHours] = useState(6);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [vendorFilter, setVendorFilter] = useState<string>("all");
  const [sortBy, setSortBy] = useState<"date" | "vendor" | "amount">("date");

  useEffect(() => {
    const token = localStorage.getItem("access_token");
    if (!token) {
      router.push("/login");
      return;
    }
    fetchStacks();
  }, [window, customHours]);

  const fetchStacks = async () => {
    setLoading(true);
    try {
      const params: any = {};
      if (window === "custom") {
        params.hours = customHours;
      } else {
        params.window = window;
      }
      if (startDate) params.start_date = startDate;
      if (endDate) params.end_date = endDate;
      const { data } = await ordersApi.getStacked(params);
      setStacks(data || []);
    } catch (err: any) {
      toast.error(err.response?.data?.detail || "Failed to load orders");
    } finally {
      setLoading(false);
    }
  };

  const triggerSync = async () => {
    setSyncing(true);
    try {
      const { data } = await ordersApi.triggerSync(
        startDate || undefined,
        endDate || undefined
      );
      toast.success(`Synced ${data.synced} orders (${data.uids_checked} checked)`);
      fetchStacks();
    } catch (err: any) {
      toast.error(err.response?.data?.detail || "Sync failed");
    } finally {
      setSyncing(false);
    }
  };

  const logout = () => {
    localStorage.removeItem("access_token");
    localStorage.removeItem("refresh_token");
    router.push("/login");
  };

  const vendors = useMemo(() => {
    const set = new Set<string>();
    stacks.forEach((s) =>
      (s.orders || []).forEach((o) => {
        if (o.merchant) set.add(o.merchant);
      })
    );
    return Array.from(set).sort();
  }, [stacks]);

  const filteredStacks = useMemo(() => {
    let result = stacks
      .map((stack) => {
        let orders = stack.orders || [];
        if (vendorFilter !== "all") {
          orders = orders.filter(
            (o) => (o.merchant || "").toLowerCase() === vendorFilter.toLowerCase()
          );
        }
        return {
          ...stack,
          orders,
          order_count: orders.length,
          total_spend: orders.reduce((s, o) => s + (Number(o.total_amount) || 0), 0),
        };
      })
      .filter((s) => s.order_count > 0);

    if (sortBy === "vendor") {
      result = result.map((s) => ({
        ...s,
        orders: [...s.orders].sort((a, b) =>
          (a.merchant || "").localeCompare(b.merchant || "")
        ),
      }));
    } else if (sortBy === "amount") {
      result = result.map((s) => ({
        ...s,
        orders: [...s.orders].sort(
          (a, b) => (Number(b.total_amount) || 0) - (Number(a.total_amount) || 0)
        ),
      }));
    }
    return result;
  }, [stacks, vendorFilter, sortBy]);

  const totalSpend = filteredStacks.reduce((s, w) => s + (Number(w.total_spend) || 0), 0);
  const totalOrders = filteredStacks.reduce((s, w) => s + (w.order_count || 0), 0);

  const chartData = filteredStacks.map((w) => ({
    name: w.window_start ? format(parseISO(w.window_start), "MMM d") : "—",
    spend: Number(w.total_spend) || 0,
    orders: w.order_count || 0,
  }));

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between px-4">
          <div className="flex items-center gap-2 font-semibold">
            <Layers className="h-5 w-5 text-primary" />
            Order Stacker
          </div>
          <Button variant="ghost" size="sm" onClick={logout}>
            <LogOut className="mr-2 h-4 w-4" />
            Logout
          </Button>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-8">
        <Card>
          <CardContent className="flex flex-wrap items-end gap-3 p-4">
            <Button asChild variant="outline">
              <a href="http://localhost:8000/auth/google/login">
                <Mail className="mr-2 h-4 w-4" />
                Connect Gmail
              </a>
            </Button>

            <div className="flex items-center gap-1">
              {(["hourly", "daily", "weekly"] as const).map((w) => (
                <Button
                  key={w}
                  variant={window === w ? "default" : "outline"}
                  size="sm"
                  onClick={() => setWindow(w)}
                >
                  {w}
                </Button>
              ))}
              <Button
                variant={window === "custom" ? "default" : "outline"}
                size="sm"
                onClick={() => setWindow("custom")}
              >
                Custom
              </Button>
              {window === "custom" && (
                <Input
                  type="number"
                  min={1}
                  max={168}
                  value={customHours}
                  onChange={(e) => setCustomHours(Number(e.target.value))}
                  className="w-20"
                />
              )}
            </div>

            <div className="flex items-center gap-2">
              <Input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-40"
              />
              <span className="text-muted-foreground">–</span>
              <Input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-40"
              />
            </div>

            <div className="flex items-center gap-2">
              <Filter className="h-4 w-4 text-muted-foreground" />
              <select
                value={vendorFilter}
                onChange={(e) => setVendorFilter(e.target.value)}
                className="h-10 rounded-md border border-input bg-background px-3 text-sm"
              >
                <option value="all">All vendors</option>
                {vendors.map((v) => (
                  <option key={v} value={v}>
                    {v}
                  </option>
                ))}
              </select>
            </div>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as any)}
              className="h-10 rounded-md border border-input bg-background px-3 text-sm"
            >
              <option value="date">Sort: Date</option>
              <option value="vendor">Sort: Vendor</option>
              <option value="amount">Sort: Amount</option>
            </select>

            <Button onClick={triggerSync} disabled={syncing}>
              <RefreshCw className={`mr-2 h-4 w-4 ${syncing ? "animate-spin" : ""}`} />
              {syncing ? "Syncing…" : "Sync Mailbox"}
            </Button>
            <Button variant="ghost" size="sm" onClick={fetchStacks}>
              Refresh
            </Button>
          </CardContent>
        </Card>

        <div className="grid gap-4 sm:grid-cols-3">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Total Spend {vendorFilter !== "all" && `(${vendorFilter})`}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">${totalSpend.toFixed(2)}</div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">Total Orders</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{totalOrders}</div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">Time Stacks</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{filteredStacks.length}</div>
            </CardContent>
          </Card>
        </div>

        {chartData.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Spend & Orders by Window</CardTitle>
            </CardHeader>
            <CardContent className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
                  <XAxis dataKey="name" className="text-xs" />
                  <YAxis className="text-xs" />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="spend" name="Spend ($)" fill="hsl(142 70% 45%)" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="orders" name="Orders" fill="hsl(240 5% 64.9%)" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        )}

        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <Calendar className="h-4 w-4" />
              Stacked Orders
              {vendorFilter !== "all" && (
                <span className="ml-2 rounded-full bg-primary/10 px-2 py-0.5 text-xs text-primary">
                  {vendorFilter}
                </span>
              )}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {loading ? (
              <p className="text-muted-foreground">Loading…</p>
            ) : filteredStacks.length === 0 ? (
              <p className="text-muted-foreground">
                {vendorFilter !== "all"
                  ? `No orders from ${vendorFilter}.`
                  : "No orders yet. Connect Gmail and sync."}
              </p>
            ) : (
              <Accordion type="multiple" className="w-full">
                {filteredStacks.map((stack, i) => (
                  <AccordionItem key={i} value={`item-${i}`}>
                    <AccordionTrigger className="hover:no-underline">
                      <div className="flex flex-1 items-center justify-between pr-4 text-left">
                        <div>
                          <div className="font-medium">
                            {stack.window_start
                              ? format(parseISO(stack.window_start), "MMM d, yyyy HH:mm")
                              : "—"}
                          </div>
                          <div className="text-xs text-muted-foreground">
                            to{" "}
                            {stack.window_end
                              ? format(parseISO(stack.window_end), "MMM d, yyyy HH:mm")
                              : "—"}
                          </div>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="rounded-full bg-secondary px-2 py-0.5 text-xs">
                            {stack.order_count} orders
                          </span>
                          <span className="font-semibold text-primary">
                            ${Number(stack.total_spend || 0).toFixed(2)}
                          </span>
                        </div>
                      </div>
                    </AccordionTrigger>
                    <AccordionContent>
                      <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                          <thead>
                            <tr className="border-b text-left text-muted-foreground">
                              <th className="py-2 font-medium">Merchant</th>
                              <th className="py-2 font-medium">Order #</th>
                              <th className="py-2 font-medium">Date</th>
                              <th className="py-2 font-medium text-right">Amount</th>
                            </tr>
                          </thead>
                          <tbody>
                            {(stack.orders || []).map((order, j) => (
                              <tr key={j} className="border-b border-border/50">
                                <td className="py-2">{order.merchant || "—"}</td>
                                <td className="py-2 font-mono text-xs">{order.order_number || "—"}</td>
                                <td className="py-2 text-muted-foreground">
                                  {order.ordered_at
                                    ? format(parseISO(order.ordered_at), "MMM d")
                                    : "—"}
                                </td>
                                <td className="py-2 text-right font-medium">
                                  ${Number(order.total_amount || 0).toFixed(2)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </AccordionContent>
                  </AccordionItem>
                ))}
              </Accordion>
            )}
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
