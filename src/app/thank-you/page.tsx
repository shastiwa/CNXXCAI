export default function ThankYou() {
  return (
    <main className="survey done">
      <div className="tick" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
      </div>
      <h1>Thank you</h1>
      <p className="muted">Your feedback was recorded. You can close this page.</p>
    </main>
  );
}
