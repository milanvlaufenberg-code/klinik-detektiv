import type { CaseT } from "../../schema/index";
import { CONFIG } from "../engine";

export function DraftBanner({ status }: { status: CaseT["status"] | string }) {
  if (status === "reviewed") return null;
  return <div className="banner" role="note">ENTWURF – medizinisch ungeprüft</div>;
}

export function Footer() {
  return (
    <footer className="footer">
      Lernspiel – keine Behandlungsempfehlung. Fälle fiktiv.
      {CONFIG.FEEDBACK_URL && <> · <a href={CONFIG.FEEDBACK_URL} target="_blank" rel="noreferrer">Feedback</a></>}
    </footer>
  );
}

export function Vitals({ v }: { v: CaseT["patient"]["vitals"] }) {
  const items: [string, string][] = [
    ["HF", `${v.hr}/min`], ["RR", `${v.bpSys}/${v.bpDia}`], ["SpO₂", `${v.spo2} %`],
    ["AF", `${v.rr}/min`], ["Temp", `${String(v.temp).replace(".", ",")} °C`],
  ];
  return (
    <dl className="vitals">
      {items.map(([k, val]) => (<div key={k}><dt>{k}</dt><dd>{val}</dd></div>))}
    </dl>
  );
}
