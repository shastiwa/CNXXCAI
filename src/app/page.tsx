import Link from "next/link";

export default function Landing() {
  return (
    <main>
      <section className="hero">
        <span className="logo" aria-hidden="true">S</span>
        <h1>SolvNow XC AI</h1>
        <p>
          Hear from people after their IT request is resolved, spot where service falls short,
          and put things right quickly.
        </p>
        <Link className="btn" href="/login">Staff sign in</Link>
      </section>
      <div className="features">
        <div className="card"><div className="icon" aria-hidden="true">1</div><h3>Ask</h3><p className="muted" style={{ margin: 0 }}>A short survey after a Helix incident is resolved, on any device.</p></div>
        <div className="card"><div className="icon" aria-hidden="true">2</div><h3>Recover</h3><p className="muted" style={{ margin: 0 }}>An unsatisfied answer opens a recovery case for the Experience Management Team.</p></div>
        <div className="card"><div className="icon" aria-hidden="true">3</div><h3>Measure</h3><p className="muted" style={{ margin: 0 }}>Trends by group, service and agent, with an Excel export.</p></div>
      </div>
    </main>
  );
}
