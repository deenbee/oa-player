import { useState, useEffect } from 'react'
import { motion } from 'framer-motion'
import { X } from 'lucide-react'

interface LicenseModalProps {
  onClose: () => void
}

export const LicenseModal: React.FC<LicenseModalProps> = ({ onClose }) => {
  const [text, setText] = useState('')

  useEffect(() => {
    window.electronAPI
      .readLicense()
      .then(setText)
      .catch(() => setText('Could not load license file.'))
  }, [])

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="modal-overlay"
    >
      <motion.div
        initial={{ scale: 0.9, y: 10 }}
        animate={{ scale: 1, y: 0 }}
        className="settings-modal glass"
        style={{
          width: '520px',
          maxHeight: 'calc(85vh - 20px)',
          display: 'flex',
          flexDirection: 'column',
          padding: '20px'
        }}
      >
        <div
          className="settings-header"
          style={{ flexShrink: 0, marginBottom: '12px' }}
        >
          <h2
            style={{
              fontSize: '13px',
              fontWeight: 800,
              letterSpacing: '0.05em'
            }}
          >
            LICENSE
          </h2>

          <button onClick={onClose} className="control-btn">
            <X size={16} />
          </button>
        </div>

        <div
          style={{
            flex: 1,
            overflowY: 'auto',
            paddingRight: '4px',
            minHeight: 0,
            fontSize: '11px',
            lineHeight: '1.6',
            whiteSpace: 'pre-wrap',
            fontFamily: 'monospace',
            color: 'var(--text-main)',
            textAlign: 'left'
          }}
        >
          {text || 'Loading...'}
        </div>
      </motion.div>
    </motion.div>
  )
}