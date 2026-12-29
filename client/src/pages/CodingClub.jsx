import { Link } from 'react-router-dom';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import { useSeo } from '../lib/seo';
import { ACTIVITIES, CLUB, FAQ, PROFILES } from '../lib/clubPage';
import '../css/Contact.css';
import '../css/CodingClub.css';

// Public page about the club, written for people searching for AGEMC or its
// coding club. The text lives in lib/clubPage.js.
export default function CodingClub() {
  useSeo({ fullTitle: CLUB.title, description: CLUB.description, path: CLUB.path });

  return (
    <>
      <Navbar />

      <main className="contact-page club-page">
        <div className="container">
          <header className="contact-heading">
            <h1 className="contact-title">{CLUB.heading}</h1>
            <p className="contact-subtitle">{CLUB.intro}</p>
            <div className="club-actions">
              <Link to="/register" className="club-join">Join CodeSphere</Link>
              <Link to="/contact" className="club-link">Contact the team</Link>
            </div>
          </header>

          <section aria-labelledby="club-do">
            <h2 id="club-do">What we do</h2>
            <div className="club-grid">
              {ACTIVITIES.map((item) => (
                <article className="club-card" key={item.title}>
                  <h3>{item.title}</h3>
                  <p>{item.text}</p>
                  {item.to && <Link to={item.to} className="club-link">{item.link}</Link>}
                </article>
              ))}
            </div>
          </section>

          <section aria-labelledby="club-follow">
            <h2 id="club-follow">Follow CodeSphere</h2>
            <ul className="club-profiles">
              {PROFILES.map((p) => (
                <li key={p.name}>
                  <a href={p.url} target="_blank" rel="noopener">
                    <i className={`bi ${p.icon}`} aria-hidden="true" />
                    <span><strong>CodeSphere on {p.name}</strong><small>{p.handle}</small></span>
                  </a>
                </li>
              ))}
            </ul>
          </section>

          <section aria-labelledby="club-faq">
            <h2 id="club-faq">Common questions</h2>
            <dl className="club-faq">
              {FAQ.map((item) => (
                <div key={item.q}>
                  <dt>{item.q}</dt>
                  <dd>
                    {item.a}
                    {item.href && <> <a href={item.href} target="_blank" rel="noopener" className="club-link">{item.link}</a></>}
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        </div>
      </main>

      <Footer />
    </>
  );
}
