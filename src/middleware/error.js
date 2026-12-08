import { mapError, toPublicError, CsrfError, NotFoundError } from '#errors';
import { wantsJson } from '#utils/urls.js';

const kioskPath = /^\/kiosk(?:\/|$)/i;
const kioskStatusPath = /^\/kiosk\/pass\/status\/?$/i;

/**
 * Centralized Express error handler.
 * Production responses never include stack traces.
 */
export function errorHandler(config, logger) {
  return (error, req, res, next) => {
    if (res.headersSent) {
      next(error);
      return;
    }

    const mapped = mapError(error);
    const logPayload = {
      err: error,
      requestId: req.requestId,
      route: req.originalUrl,
      userId: req.session?.userId,
    };

    if (mapped.status >= 500) {
      logger.error(logPayload, mapped.message);
    } else {
      logger.warn(logPayload, mapped.message);
    }

    if (wantsJson(req) || req.path.startsWith('/api/') || kioskStatusPath.test(req.path)) {
      res.status(mapped.status).json(toPublicError(mapped, !config.isProduction));
      return;
    }

    if (kioskPath.test(req.path)) {
      let scannerUrl = '/kiosk/pass';
      if (req.session?.userId && !req.session.kioskId) {
        scannerUrl = '/kiosk';
        const kioskCode = req.body?.kioskCode || req.query.kiosk;
        if (typeof kioskCode === 'string' && kioskCode.length <= 64) {
          scannerUrl += `?${new URLSearchParams({ kiosk: kioskCode })}`;
        }
      }
      let message = mapped.expose
        ? mapped.message
        : 'The kiosk could not complete this request. Please try again.';
      if (mapped.code === 'CSRF_ERROR') {
        message = 'Reopen the scanner and scan the student ID again.';
      }
      res.set('Cache-Control', 'no-store').status(mapped.status).render('errors/kiosk', {
        layout: false,
        scannerUrl,
        message,
      });
      return;
    }

    const view =
      mapped instanceof CsrfError || mapped.code === 'CSRF_ERROR'
        ? 'errors/csrf'
        : mapped.status === 404
          ? 'errors/404'
          : mapped.status === 403
            ? 'errors/403'
            : 'errors/500';

    res.status(mapped.status).render(view, {
      title: mapped.status === 404 ? '页面未找到' : '出现错误',
      message: mapped.expose ? mapped.message : 'An unexpected error occurred',
      managerCsrfFailure: view === 'errors/csrf' && req.path.startsWith('/manager/'),
    });
  };
}

export function notFoundHandler(req, res, next) {
  if (kioskPath.test(req.path)) {
    next(new NotFoundError('This kiosk page is unavailable.'));
    return;
  }
  if (wantsJson(req) || req.path.startsWith('/api/')) {
    res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Not found' } });
    return;
  }
  res.status(404).render('errors/404', { title: '页面未找到' });
}
