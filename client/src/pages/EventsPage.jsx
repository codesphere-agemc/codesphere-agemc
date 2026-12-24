
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import VideoBackground from '../components/VideoBackground';
import { apiRequest } from '../lib/api';
import { EventCard } from '../components/Events';
import { groupEvents } from '../utils/eventPhase';
import { useAuth } from '../context/AuthContext';
import '../css/EventsPage.css';
import '../css/Host.css';
import { isAdminUser } from '../lib/roles';

export default function EventsPage() {
  const { user } = useAuth();
  const [events, setEvents] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;

    async function loadEvents() {
      try {
        const data = await apiRequest('/events');
        const list = Array.isArray(data) ? data : data.events || [];

        if (!cancelled) setEvents(list);
      } catch {
        if (!cancelled) {
          setError('Unable to load events. Please try again later.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadEvents();

    return () => {
      cancelled = true;
    };
  }, []);

  const visibleEvents = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    return [...events]
      .filter((event) => {
        const matchesCategory =
          selectedCategory === 'All' ||
          event.category === selectedCategory;

        if (!matchesCategory) return false;

        if (!query) return true;

        const searchableText = [
          event.title,
          event.description,
          event.venue,
          event.location,
          event.category,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();

        return searchableText.includes(query);
      });
  }, [events, searchQuery, selectedCategory]);

  const groups = useMemo(() => groupEvents(visibleEvents), [visibleEvents]);

  const sections = [
    { key: 'live', title: 'Happening now', note: 'Running right now. Jump in!', empty: 'Nothing is live at the moment.' },
    { key: 'upcoming', title: 'Featured events', note: 'Coming up next. Register early.', empty: 'No upcoming events yet. Check back soon.' },
    { key: 'ended', title: 'Past events', note: 'Catch up on what you missed.', empty: 'No past events yet.' },
  ];

  return (
    <>
      <VideoBackground src="/VID_20261105_010923.mp4" rotate="left" />
      <Navbar />

      <main className="events-page">
        <div className="container">
          <div className="events-page-header">
            <header className="events-page-heading">
              <span className="section-eyebrow">
                <span className="section-eyebrow-line" />
                THE CODESPHERE EXPERIENCE
              </span>

              <h1 className="events-page-title">
                Explore <span className="gold-text">Our Events.</span>
              </h1>

              <p className="events-subtitle">
                Discover all the events and experiences shared by
                our CodeSphere community.
              </p>
            </header>

            {isAdminUser(user) ? (
              <div className="host-cta events-host-cta events-admin-cta">
                <div>
                  <strong>Managing events?</strong>
                  <p>Create and publish CodeSphere events, or review community submissions.</p>
                </div>
                <div className="events-admin-cta-actions">
                  <Link to="/admin" state={{ activeSection: 'events' }} className="btn btn-gold"><i className="bi bi-calendar-event" aria-hidden="true" /> Manage events</Link>
                  <Link to="/admin/review" className="host-btn">Review submissions</Link>
                </div>
              </div>
            ) : (
              <div className="host-cta events-host-cta">
                <div>
                  <strong>Hosting an event?</strong>
                  <p>List it on CodeSphere. Fill in the details, our team reviews it, and it goes live for every student.</p>
                </div>
                <div>
                  <Link to="/host/event/new" className="btn btn-gold"><i className="bi bi-plus-lg" aria-hidden="true" /> Add your event</Link>
                  <Link to="/host" className="host-btn">My listings</Link>
                </div>
              </div>
            )}
          </div>

          <div className="events-toolbar">
            <div className="events-category-wrapper">
              <i className="bi bi-filter" aria-hidden="true" />

              <select
                className="events-category-select"
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                aria-label="Filter events by category"
              >
                <option value="All">All Categories</option>
                <option value="Workshop">Workshop</option>
                <option value="Hackathon">Hackathon</option>
                <option value="Community Meetup">Community Meetup</option>
              </select>

              <i
                className="bi bi-chevron-down events-category-arrow"
                aria-hidden="true"
              />
            </div>

            <div className="events-search-wrapper m-0">
              <i className="bi bi-search" aria-hidden="true" />

              <input
                type="text"
                className="events-search-input"
                placeholder="Search events by title, venue, or keyword..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                aria-label="Search events"
              />

              {searchQuery && (
                <button
                  type="button"
                  className="events-search-clear"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                >
                  <i className="bi bi-x-lg" />
                </button>
              )}
            </div>
          </div>

          {!loading && !error && (
            <div className="events-results-count">
              {visibleEvents.length}{' '}
              {visibleEvents.length === 1 ? 'event' : 'events'} found
            </div>
          )}

          {loading ? (
            <p className="events-status">Loading events...</p>
          ) : error ? (
            <p className="events-status">{error}</p>
          ) : visibleEvents.length === 0 ? (
            <div className="events-page-empty">
              <i
                className="bi bi-calendar2-x"
                aria-hidden="true"
              />

              <h2>
                {searchQuery || selectedCategory !== 'All'
                  ? 'No matching events found'
                  : 'No events available yet'}
              </h2>

              <p>
                {searchQuery || selectedCategory !== 'All'
                  ? 'Try changing your category or search keyword.'
                  : 'Check back soon for more from the CodeSphere community.'}
              </p>
            </div>
          ) : (
            <>
              <nav className="events-phase-legend" aria-label="Jump to section">
                {sections.map((s) => (
                  <a key={s.key} href={`#events-${s.key}`} className={`events-phase-chip phase-${s.key}`}>
                    <span className="event-phase-dot" aria-hidden="true" />
                    {s.title}
                    <strong>{groups[s.key].length}</strong>
                  </a>
                ))}
              </nav>

              {sections.map((s) => (
                <section key={s.key} id={`events-${s.key}`} className={`events-phase-section phase-${s.key}`} aria-labelledby={`events-${s.key}-title`}>
                  <header className="events-phase-head">
                    <h2 id={`events-${s.key}-title`}>
                      <span className="event-phase-dot" aria-hidden="true" />
                      {s.title}
                      <span className="events-phase-count">{groups[s.key].length}</span>
                    </h2>
                    <p>{s.note}</p>
                  </header>
                  {groups[s.key].length ? (
                    <div className="events-cards-grid events-page-grid">
                      {groups[s.key].map((event) => (
                        <EventCard key={event._id} event={event} />
                      ))}
                    </div>
                  ) : (
                    <p className="events-phase-empty">{s.empty}</p>
                  )}
                </section>
              ))}
            </>
          )}
        </div>
      </main>

      <Footer />
    </>
  );
}
