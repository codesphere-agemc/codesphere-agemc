import { useState } from 'react';

// The in-depth guide on a guided project: how to think about the problem, ways to
// build it, how to use AI at each step, and how to split the work.

function Prompt({ text }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      window.prompt('Copy this prompt:', text);
      return;
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };
  return (
    <figure className="gp-prompt">
      <figcaption>
        Prompt to try
        <button type="button" className="ph-btn" onClick={copy}>
          <i className={`bi ${copied ? 'bi-check2' : 'bi-clipboard'}`} aria-hidden="true" /> {copied ? 'Copied' : 'Copy'}
        </button>
      </figcaption>
      <blockquote>{text}</blockquote>
    </figure>
  );
}

export function ProjectThinking({ guide }) {
  return (
    <>
      <section className="pd-block" id="thinking">
        <h2><i className="bi bi-lightbulb" aria-hidden="true" /> How to think about it</h2>
        <dl className="gp-facts">
          {guide.users && <div><dt>Who you are building for</dt><dd>{guide.users}</dd></div>}
          {guide.mvp && <div><dt>Build this first</dt><dd>{guide.mvp}</dd></div>}
        </dl>
        <ol className="gp-steps">
          {guide.thinking.map((t) => <li key={t.title}><strong>{t.title}</strong>{t.detail}</li>)}
        </ol>
      </section>

      <section className="pd-block" id="approaches">
        <h2><i className="bi bi-signpost-split" aria-hidden="true" /> Ways to build it</h2>
        <p className="ph-muted">There is no single right answer. Compare these with your team and choose one before you start.</p>
        <div className="gp-approaches">
          {guide.approaches.map((a) => (
            <article key={a.title} className="gp-approach">
              <h3>{a.title}</h3>
              <p>{a.description}</p>
              <dl>
                <dt>Good</dt><dd>{a.pros}</dd>
                <dt>Difficult</dt><dd>{a.cons}</dd>
                <dt>Best for</dt><dd>{a.bestFor}</dd>
              </dl>
            </article>
          ))}
        </div>
      </section>
    </>
  );
}

export function ProjectAi({ guide }) {
  return (
    <section className="pd-block" id="ai">
      <h2><i className="bi bi-stars" aria-hidden="true" /> Use AI at every step</h2>
      <p>Using AI tools is a required part of this project. Any assistant works: ChatGPT, Claude, Gemini or GitHub Copilot. The goal is to learn faster, so you must be able to explain everything you submit.</p>
      <ul className="pd-list">
        <li>Try for 15 minutes yourself first, then ask. Say what you tried.</li>
        <li>Give context: your code, the exact error and what you expected.</li>
        <li>Ask for one small piece at a time, run it, then commit it.</li>
        <li>Never paste passwords, API keys or anyone&apos;s personal details.</li>
        <li>Keep notes in AI_USAGE.md: useful prompts, what the AI got wrong and what you changed.</li>
      </ul>
      <h3>Step by step</h3>
      {guide.ai.map((s) => (
        <div key={s.stage} className="gp-ai">
          <h3>{s.stage}</h3>
          <p>{s.how}</p>
          <Prompt text={s.prompt} />
          <p><strong>Check it yourself:</strong> {s.check}</p>
        </div>
      ))}
      {guide.aiFeature && (
        <div className="gp-ai">
          <h3>AI inside your product</h3>
          <p>{guide.aiFeature}</p>
        </div>
      )}
    </section>
  );
}

export function ProjectTeam({ guide }) {
  return (
    <section className="pd-block" id="team">
      <h2><i className="bi bi-people" aria-hidden="true" /> Team and pitfalls</h2>
      <h3>Split the work</h3>
      <ul className="pd-list">{guide.team.map((t) => <li key={t.role}><strong>{t.role}:</strong> {t.work}</li>)}</ul>
      <p className="ph-muted">Smaller team? One person can take two roles. Everyone reviews everyone&apos;s code.</p>
      <h3>Watch out for</h3>
      <ul className="pd-list">{guide.pitfalls.map((x) => <li key={x}>{x}</li>)}</ul>
      <h3>If you have more time</h3>
      <ul className="pd-list">{guide.nextSteps.map((x) => <li key={x}>{x}</li>)}</ul>
    </section>
  );
}
