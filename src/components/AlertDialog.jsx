import '../styles/ConfirmDialog.css'

function AlertDialog({
  open,
  title = '提示',
  message,
  confirmText = '知道了',
  retryText,
  onConfirm,
  onRetry,
  onClose,
}) {
  if (!open) return null

  const handleOverlayClick = (e) => {
    if (e.target === e.currentTarget) onClose?.()
  }

  const handleConfirm = () => {
    onConfirm?.()
    onClose?.()
  }

  const handleRetry = () => {
    onRetry?.()
    onClose?.()
  }

  return (
    <div className="confirm-dialog-overlay" onClick={handleOverlayClick} role="presentation">
      <div
        className="confirm-dialog alert-dialog"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="alert-dialog-title"
        aria-describedby="alert-dialog-message"
      >
        <div className="alert-dialog-icon" aria-hidden="true">!</div>
        <h2 id="alert-dialog-title" className="confirm-dialog-title">{title}</h2>
        {message && (
          <p id="alert-dialog-message" className="confirm-dialog-message alert-dialog-message">{message}</p>
        )}
        <div className="confirm-dialog-actions">
          {retryText && onRetry && (
            <button type="button" className="confirm-dialog-btn confirm" onClick={handleRetry}>
              {retryText}
            </button>
          )}
          <button
            type="button"
            className={`confirm-dialog-btn${retryText && onRetry ? ' cancel' : ' confirm'}`}
            onClick={handleConfirm}
          >
            {confirmText}
          </button>
        </div>
      </div>
    </div>
  )
}

export default AlertDialog