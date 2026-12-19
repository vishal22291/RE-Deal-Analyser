"use client";
import dynamic from "next/dynamic";

// Reads the last deal from this browser, so it renders only on the client.
const App = dynamic(() => import("@/components/App"), { ssr: false, loading: () => <p className="loading">Opening your deal</p> });

export default function Home() { return <App />; }
