import { StrictMode, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Link, NavLink, Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import './styles.css';
import { api } from './api';
import { AppProvider, useApp } from './context';
import { Avatar, Mark } from './components/ui';
import Queue from './pages/Queue';
import Mine from './pages/Mine';
import SubmissionPage from './pages/Submission';
import NewSubmission from './pages/NewSubmission';
import Library from './pages/Library';
import InsightsPage from './pages/Insights';
import ApprovalRecord from './pages/ApprovalRecord';

const ROLE_LABEL = { submitter: 'Submitter', reviewer: 'Reviewer', lead: 'Compliance lead' };

function Persona() {
  const { me, users, switchTo, toast } = useApp();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const nav = useNavigate();
  useEffect(() => {
    const h = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, []);
  return (
    <div className="persona" ref={ref}>
      <button onClick={() => setOpen(!open)} aria-haspopup="menu" aria-expanded={open} data-testid="persona">
        <Avatar user={me} />
        <span style={{ fontWeight: 500 }}>{me.name}</span>
        <span className="faint small">{ROLE_LABEL[me.role]}</span>
      </button>
      {open && (
        <div className="menu" role="menu">
          <div className="note">Demo: view Countersign as</div>
          {users.map((u) => (
            <button
              key={u.id}
              role="menuitem"
              aria-current={u.id === me.id}
              onClick={() => {
                switchTo(u.id);
                setOpen(false);
                nav(u.role === 'submitter' ? '/mine' : '/queue');
              }}
            >
              <Avatar user={u} />
              <span style={{ flex: 1 }}>
                {u.name}
                <span className="r" style={{ display: 'block' }}>
                  {ROLE_LABEL[u.role]} · {u.team}
                </span>
              </span>
            </button>
          ))}
          <hr />
          <button
            role="menuitem"
            onClick={async () => {
              setOpen(false);
              await api.reset();
              toast('Demo data restored');
              nav(me.role === 'submitter' ? '/mine' : '/queue');
              window.location.reload();
            }}
          >
            <span className="r">Reset demo data</span>
          </button>
        </div>
      )}
    </div>
  );
}

function Shell() {
  const { me } = useApp();
  const reviewer = me.role !== 'submitter';
  return (
    <>
      <header className="topbar">
        <Link to={reviewer ? '/queue' : '/mine'} className="brand">
          <Mark />
          Countersign <small>ClearPath Financial</small>
        </Link>
        <nav className="nav" aria-label="Main">
          {reviewer && <NavLink to="/queue">Review queue</NavLink>}
          <NavLink to="/mine">{reviewer ? 'Submitted by me' : 'My submissions'}</NavLink>
          {reviewer && <NavLink to="/approved">Approved</NavLink>}
          <NavLink to="/library">Library</NavLink>
          {reviewer && <NavLink to="/insights">Insights</NavLink>}
        </nav>
        <span className="spacer" />
        <Link to="/new" className="btn primary">
          New submission
        </Link>
        <Persona />
      </header>
      <Routes key={me.id}>
        <Route path="/" element={<Navigate to={reviewer ? '/queue' : '/mine'} replace />} />
        <Route path="/queue" element={reviewer ? <Queue scope="queue" /> : <Navigate to="/mine" replace />} />
        <Route path="/approved" element={<Queue scope="approved" />} />
        <Route path="/mine" element={<Mine />} />
        <Route path="/new" element={<NewSubmission />} />
        <Route path="/s/:id" element={<SubmissionPage />} />
        <Route path="/s/:id/revise" element={<NewSubmission />} />
        <Route path="/s/:id/record" element={<ApprovalRecord />} />
        <Route path="/library" element={<Library />} />
        <Route path="/insights" element={<InsightsPage />} />
        <Route path="*" element={<div className="empty"><h3>Page not found</h3><Link to="/">Go to Countersign</Link></div>} />
      </Routes>
    </>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <AppProvider>
        <Shell />
      </AppProvider>
    </BrowserRouter>
  </StrictMode>,
);
