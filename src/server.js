const path = require('path');
const fs = require('fs');
const express = require('express');
const session = require('express-session');
const flash = require('connect-flash');
const helmet = require('helmet');
const compression = require('compression');
const expressLayouts = require('express-ejs-layouts');

const { getAllAssignments } = require('./store');
const uploadRouter = require('./uploadRoutes');
const fileRouter = require('./fileRoutes');
const { requireAuth, requireOwner } = require('./sessionMiddleware');
const { SUBJECTS, THEORY_SUBJECTS, LAB_SUBJECTS } = require('./subjects');

const app = express();

// Security & performance middlewares
app.use(helmet({
  contentSecurityPolicy: {
    useDefaults: true,
    directives: {
      "img-src": ["'self'", 'data:'],
      "script-src": ["'self'"],
      "style-src": ["'self'", "'unsafe-inline'"],
      "font-src": ["'self'", 'https://fonts.gstatic.com', 'data:'],
      "connect-src": ["'self'"],
    }
  }
}));
app.use(compression());

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
app.use(expressLayouts);
app.set('layout', 'layout');

app.use(express.urlencoded({ extended: true }));
app.use(express.json());

app.use(express.static(path.join(__dirname, '..', 'public')));

// Sessions
const SESSION_SECRET = process.env.SESSION_SECRET || 'assignment-vault-secret';

app.use(
  session({
    secret: SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: 'lax',
      maxAge: 30 * 60 * 1000, // 30 minutes
    },
  })
);

app.use((req, res, next) => {
  if (req.session) {
    req.session.nowInMinutes = Math.floor(Date.now() / 60000);
  }
  next();
});

app.use(flash());

// Expose session + flash to views
app.use((req, res, next) => {
  res.locals.currentUser = req.session.user || null;
  res.locals.isOwner = req.session.user?.role === 'owner';
  res.locals.messages = {
    error: req.flash('error'),
    success: req.flash('success'),
  };
  next();
});

// Constants for access control
const VIEWER_PASSCODE = process.env.VIEWER_PASSCODE || 'H@rshi';
const OWNER_PASSCODE = process.env.OWNER_PASSCODE || 'ch@plot';

// Landing / login
app.get('/', (req, res) => {
  if (req.session.user) {
    return res.redirect('/dashboard');
  }
  res.render('login', { title: 'Assignment Vault | Secure Entrance' });
});

app.post('/login', (req, res) => {
  const { studentName, passcode } = req.body;

  if (!studentName || !passcode) {
    req.flash('error', 'Please enter both name and passcode.');
    return res.redirect('/');
  }

  let role = null;
  if (passcode === OWNER_PASSCODE) {
    role = 'owner';
  } else if (passcode === VIEWER_PASSCODE) {
    role = 'viewer';
  }

  if (!role) {
    req.flash('error', 'Access denied: Invalid passcode');
    return res.redirect('/');
  }

  req.session.user = {
    name: studentName.trim(),
    role,
    loggedInAt: Date.now(),
  };

  res.redirect('/dashboard');
});

app.post('/logout', (req, res) => {
  req.session.destroy(() => {
    res.redirect('/');
  });
});

// Dashboard
app.get('/dashboard', requireAuth, async (req, res) => {
  const assignments = await getAllAssignments();

  const recentAssignments = [...assignments]
    .sort((a, b) => b.uploadedAt - a.uploadedAt)
    .slice(0, 6);

  res.render('dashboard', {
    title: 'Assignment Vault | Dashboard',
    subjects: SUBJECTS,
    theorySubjects: THEORY_SUBJECTS,
    labSubjects: LAB_SUBJECTS,
    assignments,
    recentAssignments,
  });
});

// API for search/filter
app.get('/api/assignments', requireAuth, async (req, res) => {
  const { q, subject, type } = req.query;
  const all = await getAllAssignments();

  let filtered = all;
  if (subject) {
    filtered = filtered.filter((a) => a.subjectSlug === subject);
  }
  if (type) {
    filtered = filtered.filter((a) => a.fileType === type);
  }
  if (q) {
    const term = q.toLowerCase();
    filtered = filtered.filter(
      (a) =>
        a.title.toLowerCase().includes(term) ||
        (a.description && a.description.toLowerCase().includes(term))
    );
  }

  res.json({ assignments: filtered });
});

// Upload & management (owner only for mutating routes)
app.use('/', uploadRouter);
// File preview/download
app.use('/', fileRouter);

// 404 handler
app.use((req, res) => {
  if (req.accepts('html')) {
    return res.status(404).render('404', { title: 'Not Found' });
  }
  return res.status(404).json({ error: 'Not found' });
});

// Start server
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Assignment Vault running on http://localhost:${PORT}`);
});
