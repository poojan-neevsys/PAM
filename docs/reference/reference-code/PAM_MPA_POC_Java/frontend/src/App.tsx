import { useState } from "react";
import { Queue } from "./components/Queue";
import { Detail } from "./components/Detail";
import "./styles.css";

export default function App() {
  const [openId, setOpenId] = useState<number | null>(null);
  return (
    <div className="app">
      <header><h1>PAM · Managed Payment Approval</h1><span className="badge">POC</span></header>
      {openId === null ? <Queue onOpen={setOpenId} /> : <Detail id={openId} onBack={() => setOpenId(null)} />}
    </div>
  );
}
