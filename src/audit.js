const { logger } = require('./logger');

// Only explicit metadata is logged: never request bodies, cookies or file buffers.
function auditUserActions(req, res, next) {
  const actor = req.session?.user;
  req.audit = { files: [] };
  const started = process.hrtime.bigint();
  let recorded = false;
  const record = () => {
    if (recorded) return;
    recorded = true;
    const route = req.route?.path;
    const user = req.session?.user || actor;
    const download = route === '/images/:id/download' || route === '/images/download-batch';
    const upload = req.method === 'POST' && route === '/images';
    if (!upload && !download && !(req.method === 'POST' && (user || route === '/login'))) return;
    const completed = Boolean(res.writableFinished);
    const outcome = !completed ? 'aborted' : res.statusCode >= 400 || req.audit.ok === false
      || (!user && route !== '/login') || (route === '/login' && !user) ? 'failure' : 'success';
    const event = {
      event: 'user_action', action: upload ? 'file_upload' : download ? 'file_download' : `${req.method} ${route || '(unmatched)'}`,
      userId: user?.id || null, username: user?.username || null,
      resourceId: req.params?.id || null,
      outcome, status: res.statusCode, completed,
      durationMs: Math.round(Number(process.hrtime.bigint() - started) / 1e6),
      ...req.audit
    };
    delete event.ok;
    logger[outcome === 'success' ? 'info' : 'warn'](JSON.stringify(event));
  };
  res.once('finish', record);
  res.once('close', record);
  next();
}

module.exports = { auditUserActions };
