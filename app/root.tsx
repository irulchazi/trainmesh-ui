import type { ReactNode } from "react";
import {
  isRouteErrorResponse,
  Links,
  Meta,
  Outlet,
  Scripts,
  ScrollRestoration,
  useLocation,
  useRouteError,
} from "react-router";
import { AppShell } from "./components/app-shell";
import { BrandMark } from "./components/brand-mark";
import { UnitProvider } from "./lib/unit-context";
import "./styles/app.css";

export function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="theme-color" content="#f4f7fb" />
        <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
        <Meta />
        <Links />
      </head>
      <body>
        {children}
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  );
}

export default function App() {
  const location = useLocation();
  return (
    <UnitProvider>
      {location.pathname === "/login" ? <Outlet /> : <AppShell><Outlet /></AppShell>}
    </UnitProvider>
  );
}

export function HydrateFallback() {
  return <div className="page-loading page-loading--root" role="status">Loading TrainMesh…</div>;
}

export function ErrorBoundary() {
  const error = useRouteError();
  const message = isRouteErrorResponse(error)
    ? error.status === 404
      ? "We couldn't find that page or activity."
      : error.statusText
    : "Something went wrong while opening this page.";

  return (
    <main className="route-error">
      <BrandMark large />
      <p className="eyebrow">TrainMesh</p>
      <h1>That route hit a snag.</h1>
      <p>{message}</p>
      <a className="button button--primary" href="/">Back to dashboard</a>
    </main>
  );
}
