"use client";
export default function ErrorPage({reset}:{reset:()=>void}) {
  return <main className="auth"><section className="panel stack">
    <h1>Something went wrong</h1><p>We couldn’t load this page. Try again or return to sign in.</p>
    <button className="btn primary" onClick={reset}>Try again</button><a href="/login">Sign in</a>
  </section></main>;
}
