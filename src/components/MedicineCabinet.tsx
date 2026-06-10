import { useGameStore } from '@/store/useGameStore'
import { medicines, getRarityLabel, getRarityColor } from '@/data/gameData'
import { Pill, Plus, ShieldAlert, Package } from 'lucide-react'

export default function MedicineCabinet() {
  const medicineStock = useGameStore(s => s.medicineStock)
  const player = useGameStore(s => s.player)
  const restockMedicine = useGameStore(s => s.restockMedicine)
  const restockMedicineToSafe = useGameStore(s => s.restockMedicineToSafe)
  const restockAllToSafe = useGameStore(s => s.restockAllToSafe)

  const handleRestockOne = (medicineId: string) => {
    restockMedicine(medicineId, 1)
  }

  const handleRestockFive = (medicineId: string) => {
    restockMedicine(medicineId, 5)
  }

  const handleRestockToSafe = (medicineId: string) => {
    restockMedicineToSafe(medicineId)
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <h3 className="font-display text-xs tracking-widest text-gray-400 uppercase">
          药柜
        </h3>
        <button
          onClick={restockAllToSafe}
          className="flex items-center gap-1 text-[10px] px-2 py-0.5 rounded bg-emerald-900/40 text-emerald-400 hover:bg-emerald-900/60 transition-colors border border-emerald-700/30"
        >
          <ShieldAlert className="w-3 h-3" />
          补到安全线
        </button>
      </div>

      <div className="space-y-1.5">
        {medicines.map(med => {
          const stock = medicineStock[med.id] || 0
          const isOutOfStock = stock <= 0
          const isLowStock = stock <= med.safeStock
          const stockPercent = (stock / med.maxStock) * 100
          const rarityColor = getRarityColor(med.rarity)
          const canAffordOne = player.coins >= med.restockPrice
          const canAffordFive = player.coins >= med.restockPrice * 5

          return (
            <div
              key={med.id}
              className={`
                p-2 rounded-lg border transition-all
                ${isOutOfStock
                  ? 'bg-red-900/20 border-red-800/40'
                  : isLowStock
                    ? 'bg-yellow-900/20 border-yellow-800/40'
                    : 'bg-gray-800/30 border-gray-700/30'
                }
              `}
            >
              <div className="flex items-center gap-2 mb-1.5">
                <div
                  className="w-3 h-3 rounded-full flex-shrink-0"
                  style={{ backgroundColor: med.color, boxShadow: `0 0 6px ${med.color}40` }}
                />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className={`text-xs font-medium ${isOutOfStock ? 'text-red-300' : 'text-gray-200'}`}>
                      {med.name}
                    </span>
                    <span
                      className="text-[9px] px-1 py-0.5 rounded"
                      style={{ color: rarityColor, backgroundColor: `${rarityColor}20` }}
                    >
                      {getRarityLabel(med.rarity)}
                    </span>
                  </div>
                  <div className="text-[10px] text-gray-500 truncate">{med.effect}</div>
                </div>
                <div className="text-right flex-shrink-0">
                  <div className={`text-sm font-display ${isOutOfStock ? 'text-red-400' : isLowStock ? 'text-yellow-400' : 'text-gray-200'}`}>
                    {stock}
                    <span className="text-[10px] text-gray-500">/{med.maxStock}</span>
                  </div>
                  <div className="text-[9px] text-gray-500">补货价: {med.restockPrice}⬡</div>
                </div>
              </div>

              <div className="w-full h-1 bg-gray-700/50 rounded-full mb-2 overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{
                    width: `${stockPercent}%`,
                    backgroundColor: isOutOfStock ? '#ef4444' : isLowStock ? '#eab308' : med.color,
                  }}
                />
              </div>

              <div className="flex items-center gap-1">
                <button
                  onClick={() => handleRestockOne(med.id)}
                  disabled={!canAffordOne || stock >= med.maxStock}
                  className={`
                    flex-1 flex items-center justify-center gap-1 text-[10px] py-1 rounded
                    transition-colors
                    ${canAffordOne && stock < med.maxStock
                      ? 'bg-cyan-900/40 text-cyan-400 hover:bg-cyan-900/60 cursor-pointer border border-cyan-700/30'
                      : 'bg-gray-800 text-gray-600 cursor-not-allowed border border-gray-700/20'
                    }
                  `}
                >
                  <Plus className="w-2.5 h-2.5" />
                  +1
                </button>
                <button
                  onClick={() => handleRestockFive(med.id)}
                  disabled={!canAffordFive || stock >= med.maxStock}
                  className={`
                    flex-1 flex items-center justify-center gap-1 text-[10px] py-1 rounded
                    transition-colors
                    ${canAffordFive && stock < med.maxStock
                      ? 'bg-blue-900/40 text-blue-400 hover:bg-blue-900/60 cursor-pointer border border-blue-700/30'
                      : 'bg-gray-800 text-gray-600 cursor-not-allowed border border-gray-700/20'
                    }
                  `}
                >
                  <Package className="w-2.5 h-2.5" />
                  +5
                </button>
                <button
                  onClick={() => handleRestockToSafe(med.id)}
                  disabled={stock >= med.safeStock || player.coins < med.restockPrice}
                  className={`
                    flex-1 flex items-center justify-center gap-1 text-[10px] py-1 rounded
                    transition-colors
                    ${stock < med.safeStock && player.coins >= med.restockPrice
                      ? 'bg-emerald-900/40 text-emerald-400 hover:bg-emerald-900/60 cursor-pointer border border-emerald-700/30'
                      : 'bg-gray-800 text-gray-600 cursor-not-allowed border border-gray-700/20'
                    }
                  `}
                >
                  <ShieldAlert className="w-2.5 h-2.5" />
                  补安全
                </button>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
