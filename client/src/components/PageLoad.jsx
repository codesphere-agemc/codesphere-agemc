import { Component, Suspense } from 'react';
import { useLocation } from 'react-router-dom';
import { usePageLoading } from '../lib/lazyPage';
import '../css/PageLoad.css';

// A thin line at the top while a page downloads. CSS holds it back for a
// moment, so it never flashes on a fast connection.
function LoadingBar() {
  if (!usePageLoading()) return null;
  return <div className="page-loading" role="progressbar" aria-label="Loading page" />;
}

// Shown instead of a blank screen when a page can't load or stops working.
class PageError extends Component {
  state = { error: null };

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidUpdate(before) {
    // Going to another page (or back) leaves the message behind.
    if (this.state.error && before.address !== this.props.address) this.setState({ error: null });
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <main className="page-error" role="alert">
        <h1>This page didn&apos;t load</h1>
        <p>{navigator.onLine ? 'Something went wrong. Trying again usually fixes it.' : 'You seem to be offline. Check your connection, then try again.'}</p>
        <div>
          <button type="button" className="btn btn-gold" onClick={() => window.location.reload()}>Try again</button>
          {/* A full load on purpose: it starts the site afresh. */}
          <a href="/">Go to the home page</a>
        </div>
      </main>
    );
  }
}

// Wraps every route. One waiting place for all of them: the router keeps the
// old page on screen until the new one is ready.
export default function PageLoad({ children }) {
  const { key } = useLocation();
  return (
    <>
      <LoadingBar />
      <PageError address={key}>
        <Suspense fallback={null}>{children}</Suspense>
      </PageError>
    </>
  );
}
