import { useEffect } from 'react'
import { useGameStore } from '@/store/useGameStore'
import { AlertCircle, CheckCircle, X, Package } from 'lucide-react'

export default function RestockNotification() {
  const restockMessage = useGameStore(s => s.restockMessage)
  const clearRestockMessage = useGameStore(s => s.clearRestockMessage)

  useEffect(() => {
    if (restockMessage) {
      const timer = setTimeout(() => {
        clearRestockMessage()
      }, 3000)
      return () => clearTimeout(timer)
    }
  }, [restockMessage, clearRestockMessage])

  if (!restockMessage) return null

  const isWarning = restockMessage.includes('不足') || restockMessage.includes('无法') || restockMessage.includes('已满') || restockMessage.includes('充足')
  const isError = restockMessage.includes('无法购买') || restockMessage.includes('库存不足')

  return (
    <div className="fixed top-20 right-4 z-50 animate-slide-in">
      <div
        className={`
          flex items-center gap-3 px-4 py-3 rounded-xl border shadow-lg backdrop-blur-sm
          min-w-[280px] max-w-[360px]
          ${isError
            ? 'bg-red-900/80 border-red-600/40'
            : isWarning
              ? 'bg-yellow-900/80 border-yellow-600/40'
              : 'bg-emerald-900/80 border-emerald-600/40'
          }
        `}
      >
        <div className="flex-shrink-0">
          {isError ? (
            <AlertCircle className="w-5 h-5 text-red-400" />
          ) : isWarning ? (
            <Package className="w-5 h-5 text-yellow-400" />
          ) : (
            <CheckCircle className="w-5 h-5 text-emerald-400" />
          )}
        </div>
        <div className="flex-1 min-w-0">
          <p
            className={`
              text-sm font-medium
              ${isError ? 'text-red-200' : isWarning ? 'text-yellow-200' : 'text-emerald-200'}
            `}
          >
            {restockMessage}
          </p>
        </div>
        <button
          onClick={clearRestockMessage}
          className={`
            flex-shrink-0 p-1 rounded transition-colors
            ${isError ? 'text-red-400 hover:text-red-200' : isWarning ? 'text-yellow-400 hover:text-yellow-200' : 'text-emerald-400 hover:text-emerald-200'}
          `}
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  )
}
