import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import logo from '../assets/logo.webp';
import { apiRequest } from '../lib/api';
import { feedbackPath, shortDay } from '../lib/eventDay';
import { useSeo } from '../lib/seo';
import '../css/EventDay.css';

const RATINGS = ['Poor', 'Could be better', 'Okay', 'Good', 'Excellent'];

// /feedback/:id: three questions for people who came to an event.
export default function EventFeedback() {
  const { id } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [answer, setAnswer] = useState({ rating: 0, useful: '', change: '' });
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  useSeo({ title: 'Event feedback', path: feedbackPath(id), noindex: true });

  useEffect(() => {
    let gone = false;
    apiRequest(`/events/${id}/feedback`)
      .then((r) => { if (!gone) setData(r); })
      .catch((e) => { if (!gone) setError(e.message); });
    return () => { gone = true; };
  }, [id]);

  const submit = async (event) => {
    event.preventDefault();
    if (!answer.rating) {
      setError('Choose a rating first.');
      return;
    }
    setSending(true);
    setError('');
    try {
      await apiRequest(`/events/${id}/feedback`, { method: 'POST', body: JSON.stringify(answer) });
      setSent(true);
    } catch (e) {
      setError(e.message);
    } finally {
      setSending(false);
    }
  };

  const no = data && !sent && (
    data.done ? ['Thank you', 'You already sent feedback for this event.']
      : !data.attended ? ['Only for people who came', 'You aren’t marked present at this event. If you were there, ask an organiser to correct it.']
        : data.state === 'early' ? ['Not over yet', 'Come back once the event has finished.']
          : data.state === 'closed' ? ['Feedback has closed', 'It was open for a week after the event.'] : null
  );
  const message = sent ? ['Thank you', 'Your answers help make the next event better.'] : no;

  return (
    <main className="ed-page ed-door">
      <Link to="/" className="ed-logo"><img src={logo} alt="CodeSphere" /></Link>
      <section className="ed-card ed-wide">
        {!data && <p className="ed-soft" role={error ? 'alert' : 'status'}>{error || 'Loading…'}</p>}
        {data && message && (
          <div className="ed-proof-head" role="status">
            <h1>{message[0]}</h1>
            <p className="ed-event">{data.event.title}</p>
            <p className="ed-soft">{message[1]}</p>
            <div className="ed-actions"><Link className="ed-btn" to="/user/activities">My events</Link></div>
          </div>
        )}
        {data && !message && (
          <form className="ed-form" onSubmit={submit}>
            <div>
              <h1>How was it?</h1>
              <p className="ed-event">{data.event.title}</p>
              <p className="ed-soft">Organisers see your answers without your name. Open until {shortDay(data.closesAt)}.</p>
            </div>
            <fieldset>
              <legend>Your rating</legend>
              <div className="ed-rating">
                {RATINGS.map((word, i) => (
                  <label key={word}>
                    <input type="radio" name="rating" value={i + 1} checked={answer.rating === i + 1} onChange={() => { setAnswer({ ...answer, rating: i + 1 }); setError(''); }} />
                    <span><b>{i + 1}</b>{word}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            <label htmlFor="ed-useful">What was most useful? <small>Optional</small></label>
            <textarea id="ed-useful" rows={3} maxLength={1000} value={answer.useful} onChange={(e) => setAnswer({ ...answer, useful: e.target.value })} />
            <label htmlFor="ed-change">What should we change? <small>Optional</small></label>
            <textarea id="ed-change" rows={3} maxLength={1000} value={answer.change} onChange={(e) => setAnswer({ ...answer, change: e.target.value })} />
            {error && <p className="ed-warn" role="alert">{error}</p>}
            <button type="submit" className="ed-btn is-main" disabled={sending}>{sending ? 'Sending…' : 'Send feedback'}</button>
          </form>
        )}
      </section>
    </main>
  );
}
