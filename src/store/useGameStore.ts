import { create } from 'zustand'
import {
  type PetCase,
  type Player,
  type Equipment,
  type GamePhase,
  type DiagnosisResult,
  type ActionType,
  type AccidentType,
  type PowerGrid,
  type PowerLog,
  type Medicine,
  initialEquipment,
  initialPowerGrid,
  generatePetCase,
  generateInitialCases,
  generateTestCases,
  getDisease,
  getMedicine,
  getActionPowerLabel,
  getInitialMedicineStock,
  medicines,
} from '@/data/gameData'

interface GameState {
  cases: PetCase[]
  activeCaseId: string | null
  player: Player
  equipment: Equipment[]
  powerGrid: PowerGrid
  powerLogs: PowerLog[]
  gamePhase: GamePhase
  accidentType: AccidentType | null
  diagnosisResult: DiagnosisResult | null
  actionCooldowns: Record<ActionType, number>
  selectedMedicineId: string | null
  showMedicineSelector: boolean
  pendingAction: 'medicate' | 'inject' | 'feed' | null
  medicineStock: Record<string, number>
  restockMessage: string | null

  selectCase: (id: string) => void
  examine: () => void
  medicate: () => void
  inject: () => void
  feed: () => void
  isolate: () => void
  selectMedicine: (id: string) => void
  cancelMedicineSelect: () => void
  performTreatment: (action: ActionType, medicineId?: string | null) => void
  repairEquipment: (id: string) => void
  dismissResult: () => void
  dismissAccident: () => void
  generateNewCase: () => void
  loadTestCases: () => void
  resetGame: () => void
  consumePower: (equipmentId: string, amount: number) => { success: boolean; reason?: string }
  rechargeBattery: (equipmentId: string, amount: number) => void
  triggerBlackout: (duration: number) => void
  restorePower: () => void
  setPowerPriority: (priority: ActionType[]) => void
  toggleEquipmentPower: (equipmentId: string, source: 'grid' | 'battery' | 'off') => void
  addPowerLog: (type: PowerLog['type'], equipmentId: string | null, message: string, amount: number) => void
  refuelGenerator: (amount: number) => void
  restockMedicine: (medicineId: string, amount: number) => { success: boolean; message: string }
  restockMedicineToSafe: (medicineId: string) => { success: boolean; message: string }
  restockAllToSafe: () => { success: boolean; message: string }
  clearRestockMessage: () => void
}

const initialPlayer: Player = {
  coins: 200,
  level: 1,
  exp: 0,
  cured: 0,
  misdiagnosed: 0,
  totalIncome: 0,
}

const expPerLevel = 100

function getCoinsForUrgency(urgency: PetCase['urgency']): number {
  switch (urgency) {
    case 'low': return 30
    case 'medium': return 50
    case 'high': return 80
  }
}

function getPenaltyForAccident(urgency: PetCase['urgency']): number {
  switch (urgency) {
    case 'low': return 20
    case 'medium': return 35
    case 'high': return 60
  }
}

function getActionLabel(action: ActionType): string {
  switch (action) {
    case 'examine': return '检查'
    case 'medicate': return '用药'
    case 'inject': return '打针'
    case 'feed': return '喂食'
    case 'isolate': return '隔离'
  }
}

export const useGameStore = create<GameState>((set, get) => ({
  cases: generateInitialCases(5),
  activeCaseId: null,
  player: { ...initialPlayer },
  equipment: initialEquipment.map(e => ({ ...e })),
  powerGrid: { ...initialPowerGrid },
  powerLogs: [],
  gamePhase: 'idle',
  accidentType: null,
  diagnosisResult: null,
  actionCooldowns: {
    examine: 0,
    medicate: 0,
    inject: 0,
    feed: 0,
    isolate: 0,
  },
  selectedMedicineId: null,
  showMedicineSelector: false,
  pendingAction: null,
  medicineStock: getInitialMedicineStock(),
  restockMessage: null,

  addPowerLog: (type, equipmentId, message, amount) => {
    const log: PowerLog = {
      id: `log_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      timestamp: Date.now(),
      type,
      equipmentId,
      message,
      amount,
    }
    set(state => ({
      powerLogs: [log, ...state.powerLogs].slice(0, 50),
    }))
  },

  consumePower: (equipmentId, amount) => {
    const state = get()
    const equip = state.equipment.find(e => e.id === equipmentId)
    if (!equip) return { success: false, reason: '设备不存在' }

    if (equip.status === 'damaged') return { success: false, reason: '设备已损坏' }

    if (state.powerGrid.blackout) {
      if (equip.powerSource === 'battery') {
        if (equip.batteryLevel < amount) {
          set({
            equipment: state.equipment.map(e =>
              e.id === equipmentId ? { ...e, status: 'low_power' as const } : e
            ),
          })
          get().addPowerLog('low_battery', equipmentId, `${equip.name} 电池耗尽，无法工作`, -amount)
          return { success: false, reason: '电池电量不足' }
        }
        const overloadRisk = amount > equip.overloadThreshold
        if (overloadRisk) {
          get().addPowerLog('overload', equipmentId, `${equip.name} 电池放电过载风险！`, amount)
        }
        set({
          equipment: state.equipment.map(e =>
            e.id === equipmentId
              ? { ...e, batteryLevel: Math.max(0, e.batteryLevel - amount), status: overloadRisk ? 'overloaded' as const : 'normal' as const }
              : e
          ),
        })
        get().addPowerLog('consume', equipmentId, `${equip.name} 使用电池供电`, -amount)
        return { success: true }
      } else {
        return { success: false, reason: '电网断电，请切换到电池供电' }
      }
    }

    const priorityIndex = state.powerGrid.powerPriority.indexOf(equip.requiredAction)
    const activeEquipCount = state.equipment.filter(e => e.powerSource === 'grid' && e.status !== 'damaged').length
    const loadPerEquip = state.powerGrid.mainPower / Math.max(1, activeEquipCount)

    if (amount > loadPerEquip && priorityIndex > 1) {
      get().addPowerLog('low_battery', equipmentId, `${equip.name} 供电优先级不足，电量分配不够`, -amount)
      return { success: false, reason: '供电优先级不足，请调整优先级' }
    }

    if (amount > equip.overloadThreshold) {
      set({
        equipment: state.equipment.map(e =>
          e.id === equipmentId ? { ...e, status: 'overloaded' as const } : e
        ),
      })
      get().addPowerLog('overload', equipmentId, `${equip.name} 耗电超过过载阈值！`, amount)
      setTimeout(() => {
        const currentState = get()
        set({
          equipment: currentState.equipment.map(e =>
            e.id === equipmentId && e.status === 'overloaded' ? { ...e, status: 'normal' as const } : e
          ),
        })
      }, 3000)
    }

    if (equip.powerSource === 'battery') {
      if (equip.batteryLevel < amount) {
        set({
          equipment: state.equipment.map(e =>
            e.id === equipmentId ? { ...e, status: 'low_power' as const } : e
          ),
        })
        get().addPowerLog('low_battery', equipmentId, `${equip.name} 电池电量不足`, -amount)
        return { success: false, reason: '电池电量不足' }
      }
      set({
        equipment: state.equipment.map(e =>
          e.id === equipmentId ? { ...e, batteryLevel: Math.max(0, e.batteryLevel - amount) } : e
        ),
      })
      get().addPowerLog('consume', equipmentId, `${equip.name} 使用电池供电`, -amount)
    } else {
      const newMainPower = Math.max(0, state.powerGrid.mainPower - amount)
      set({
        powerGrid: { ...state.powerGrid, mainPower: newMainPower },
      })
      get().addPowerLog('consume', equipmentId, `${equip.name} 消耗电网电量`, -amount)

      if (newMainPower < 20) {
        get().addPowerLog('low_battery', null, '电网电量低于20%，请节约用电！', newMainPower)
      }
    }

    return { success: true }
  },

  rechargeBattery: (equipmentId, amount) => {
    const state = get()
    const cost = amount * 0.5
    if (state.player.coins < cost) return

    set({
      equipment: state.equipment.map(e =>
        e.id === equipmentId
          ? { ...e, batteryLevel: Math.min(e.batteryCapacity, e.batteryLevel + amount), status: 'normal' as const }
          : e
      ),
      player: { ...state.player, coins: state.player.coins - cost },
    })
    get().addPowerLog('recharge', equipmentId, `为设备充电 ${amount} 单位`, amount)
  },

  triggerBlackout: (duration) => {
    const state = get()
    set({
      powerGrid: { ...state.powerGrid, blackout: true, blackoutTimer: Date.now() + duration * 1000 },
    })
    get().addPowerLog('blackout', null, `电网断电！持续 ${duration} 秒`, 0)

    setTimeout(() => {
      get().restorePower()
    }, duration * 1000)
  },

  restorePower: () => {
    const state = get()
    if (state.powerGrid.generatorFuel <= 0) {
      get().addPowerLog('low_battery', null, '备用发电机燃料耗尽，无法恢复供电！', 0)
      return
    }

    const fuelUsed = Math.min(20, state.powerGrid.generatorFuel)
    set({
      powerGrid: {
        ...state.powerGrid,
        blackout: false,
        blackoutTimer: 0,
        mainPower: state.powerGrid.maxPower,
        generatorFuel: state.powerGrid.generatorFuel - fuelUsed,
      },
      equipment: state.equipment.map(e => ({
        ...e,
        status: e.status === 'low_power' || e.status === 'overloaded' ? 'normal' as const : e.status,
      })),
    })
    get().addPowerLog('restore', null, `电网恢复供电，消耗发电机燃料 ${fuelUsed}`, fuelUsed)
  },

  setPowerPriority: (priority) => {
    set({ powerGrid: { ...get().powerGrid, powerPriority: priority } })
  },

  toggleEquipmentPower: (equipmentId, source) => {
    set({
      equipment: get().equipment.map(e =>
        e.id === equipmentId ? { ...e, powerSource: source } : e
      ),
    })
  },

  refuelGenerator: (amount) => {
    const state = get()
    const cost = amount * 2
    if (state.player.coins < cost) return

    set({
      powerGrid: {
        ...state.powerGrid,
        generatorFuel: Math.min(state.powerGrid.maxGeneratorFuel, state.powerGrid.generatorFuel + amount),
      },
      player: { ...state.player, coins: state.player.coins - cost },
    })
  },

  selectCase: (id: string) => {
    const state = get()
    if (state.gamePhase === 'accident' || state.gamePhase === 'result') return
    set({
      activeCaseId: id,
      gamePhase: 'diagnosing',
      showMedicineSelector: false,
      selectedMedicineId: null,
      pendingAction: null,
    })
  },

  examine: () => {
    const state = get()
    const activeCase = state.cases.find(c => c.id === state.activeCaseId)
    if (!activeCase) return

    const scanner = state.equipment.find(e => e.requiredAction === 'examine')
    if (!scanner || scanner.status === 'damaged') return
    if (state.actionCooldowns.examine > Date.now()) return

    const powerResult = get().consumePower(scanner.id, scanner.powerConsumption)
    if (!powerResult.success) {
      const disease = getDisease(activeCase.diseaseId)
      const result: DiagnosisResult = {
        success: false,
        diseaseName: disease?.name || '',
        actionTaken: 'examine',
        correctAction: disease?.correctAction || 'examine',
        medicineUsed: null,
        correctMedicine: disease?.medicineId || null,
        coinsEarned: 0,
        medicineCost: 0,
        accidentType: null,
        damagedEquipment: null,
        message: `检查失败：${powerResult.reason}`,
        errorType: 'action',
      }

      set({
        gamePhase: 'result',
        diagnosisResult: result,
        player: {
          ...state.player,
          misdiagnosed: state.player.misdiagnosed + 1,
        },
      })
      return
    }

    set({
      cases: state.cases.map(c =>
        c.id === activeCase.id ? { ...c, examined: true } : c
      ),
      actionCooldowns: {
        ...state.actionCooldowns,
        examine: Date.now() + 3000,
      },
    })
  },

  medicate: () => {
    const state = get()
    if (state.gamePhase === 'accident' || state.gamePhase === 'result') return
    set({
      showMedicineSelector: true,
      pendingAction: 'medicate',
      selectedMedicineId: null,
    })
  },

  inject: () => {
    const state = get()
    if (state.gamePhase === 'accident' || state.gamePhase === 'result') return
    set({
      showMedicineSelector: true,
      pendingAction: 'inject',
      selectedMedicineId: null,
    })
  },

  feed: () => {
    const state = get()
    if (state.gamePhase === 'accident' || state.gamePhase === 'result') return
    set({
      showMedicineSelector: true,
      pendingAction: 'feed',
      selectedMedicineId: null,
    })
  },

  isolate: () => {
    get().performTreatment('isolate', null)
  },

  selectMedicine: (id: string) => {
    const state = get()
    if (state.medicineStock[id] <= 0) {
      set({ restockMessage: '药品库存不足，请先补货！' })
      return
    }
    set({ selectedMedicineId: id })
    const action = state.pendingAction
    if (action) {
      get().performTreatment(action, id)
    }
  },

  cancelMedicineSelect: () => {
    set({
      showMedicineSelector: false,
      selectedMedicineId: null,
      pendingAction: null,
    })
  },

  performTreatment: (action, medicineId) => {
    const state = get()
    const activeCase = state.cases.find(c => c.id === state.activeCaseId)
    if (!activeCase) return

    const equip = state.equipment.find(e => e.requiredAction === action)
    if (!equip || equip.status === 'damaged') return
    if (state.actionCooldowns[action] > Date.now()) return

    const disease = getDisease(activeCase.diseaseId)
    const medicine = medicineId ? getMedicine(medicineId) : null

    let medicineCost = 0
    if (medicine && medicineId) {
      if (state.medicineStock[medicineId] <= 0) {
        const result: DiagnosisResult = {
          success: false,
          diseaseName: disease?.name || '',
          actionTaken: action,
          correctAction: disease?.correctAction || 'examine',
          medicineUsed: medicineId,
          correctMedicine: disease?.medicineId || null,
          coinsEarned: 0,
          medicineCost: 0,
          accidentType: null,
          damagedEquipment: null,
          message: `${medicine.name} 库存不足，请先补货`,
          errorType: 'funds',
        }
        set({
          gamePhase: 'result',
          diagnosisResult: result,
          showMedicineSelector: false,
          pendingAction: null,
          selectedMedicineId: null,
        })
        return
      }
      medicineCost = medicine.cost
    }

    const powerResult = get().consumePower(equip.id, equip.powerConsumption)
    if (!powerResult.success) {
      const result: DiagnosisResult = {
        success: false,
        diseaseName: disease?.name || '',
        actionTaken: action,
        correctAction: disease?.correctAction || 'examine',
        medicineUsed: medicineId || null,
        correctMedicine: disease?.medicineId || null,
        coinsEarned: 0,
        medicineCost: 0,
        accidentType: null,
        damagedEquipment: null,
        message: `${getActionLabel(action)}失败：${powerResult.reason}`,
        errorType: 'action',
      }

      if (medicineId) {
        set({
          medicineStock: {
            ...state.medicineStock,
            [medicineId]: state.medicineStock[medicineId] - 1,
          },
        })
      }

      set({
        gamePhase: 'result',
        diagnosisResult: result,
        player: {
          ...state.player,
          misdiagnosed: state.player.misdiagnosed + 1,
        },
        showMedicineSelector: false,
        pendingAction: null,
        selectedMedicineId: null,
      })
      return
    }

    const isCorrectAction = disease?.correctAction === action
    const isCorrectMedicine = !disease?.medicineId || disease.medicineId === medicineId
    const success = isCorrectAction && isCorrectMedicine

    const newStock = { ...state.medicineStock }
    if (medicineId) {
      newStock[medicineId] = Math.max(0, newStock[medicineId] - 1)
    }

    let coinsEarned = 0
    let accidentType: AccidentType | null = null
    let damagedEquipment: string | null = null
    let message = ''
    let errorType: 'action' | 'medicine' | 'funds' | null = null

    if (success) {
      coinsEarned = getCoinsForUrgency(activeCase.urgency)
      message = `成功治愈了 ${activeCase.petName}！`

      if (Math.random() < 0.15 && disease) {
        accidentType = disease.accidentType
        const equipIds = state.equipment.filter(e => e.status === 'normal').map(e => e.id)
        if (equipIds.length > 0) {
          damagedEquipment = equipIds[Math.floor(Math.random() * equipIds.length)]
        }
      }
    } else {
      coinsEarned = -getPenaltyForAccident(activeCase.urgency)
      if (!isCorrectAction) {
        errorType = 'action'
        message = `治疗方式不对，${activeCase.petName} 的病情加重了...`
      } else if (!isCorrectMedicine) {
        errorType = 'medicine'
        message = `药品用错了，${activeCase.petName} 出现了不良反应...`
      }
    }

    const result: DiagnosisResult = {
      success,
      diseaseName: disease?.name || '',
      actionTaken: action,
      correctAction: disease?.correctAction || 'examine',
      medicineUsed: medicineId || null,
      correctMedicine: disease?.medicineId || null,
      coinsEarned,
      medicineCost,
      accidentType,
      damagedEquipment,
      message,
      errorType,
    }

    const newCases = state.cases.map(c =>
      c.id === activeCase.id
        ? { ...c, status: success ? 'cured' as const : (accidentType ? 'accident' as const : c.status) }
        : c
    )

    const newEquipment = state.equipment.map(e =>
      e.id === damagedEquipment ? { ...e, status: 'damaged' as const } : e
    )

    const newPlayer = {
      ...state.player,
      coins: state.player.coins + coinsEarned + (success ? 0 : 0),
      cured: success ? state.player.cured + 1 : state.player.cured,
      misdiagnosed: success ? state.player.misdiagnosed : state.player.misdiagnosed + 1,
      totalIncome: success ? state.player.totalIncome + coinsEarned : state.player.totalIncome,
      exp: state.player.exp + (success ? 20 : 5),
    }

    const expNeeded = newPlayer.level * expPerLevel
    if (newPlayer.exp >= expNeeded) {
      newPlayer.level += 1
      newPlayer.exp -= expNeeded
    }

    set({
      cases: newCases,
      equipment: newEquipment,
      player: newPlayer,
      gamePhase: success ? (accidentType ? 'accident' : 'result') : 'result',
      diagnosisResult: result,
      accidentType: accidentType || state.accidentType,
      medicineStock: newStock,
      showMedicineSelector: false,
      pendingAction: null,
      selectedMedicineId: null,
      actionCooldowns: {
        ...state.actionCooldowns,
        [action]: Date.now() + 2000,
      },
    })
  },

  repairEquipment: (id: string) => {
    const state = get()
    const equip = state.equipment.find(e => e.id === id)
    if (!equip || equip.status !== 'damaged') return
    if (state.player.coins < equip.repairCost) return

    set({
      equipment: state.equipment.map(e =>
        e.id === id ? { ...e, status: 'repairing' as const } : e
      ),
      player: { ...state.player, coins: state.player.coins - equip.repairCost },
    })

    setTimeout(() => {
      set(s => ({
        equipment: s.equipment.map(e =>
          e.id === id ? { ...e, status: 'normal' as const } : e
        ),
      }))
    }, 3000)
  },

  dismissResult: () => {
    const state = get()
    const remainingCases = state.cases.filter(c => c.status !== 'cured' && c.status !== 'accident')
    while (remainingCases.length < 4) {
      remainingCases.push(generatePetCase())
    }

    set({
      activeCaseId: null,
      gamePhase: 'idle',
      diagnosisResult: null,
      cases: remainingCases,
    })
  },

  dismissAccident: () => {
    const state = get()
    const remainingCases = state.cases.filter(c => c.status !== 'cured' && c.status !== 'accident')
    while (remainingCases.length < 4) {
      remainingCases.push(generatePetCase())
    }

    set({
      activeCaseId: null,
      gamePhase: 'idle',
      accidentType: null,
      diagnosisResult: null,
      cases: remainingCases,
    })
  },

  generateNewCase: () => {
    const state = get()
    const newCase = generatePetCase()
    set({ cases: [...state.cases, newCase] })
  },

  loadTestCases: () => {
    set({
      cases: generateTestCases(),
      activeCaseId: null,
      gamePhase: 'idle',
      accidentType: null,
      diagnosisResult: null,
      showMedicineSelector: false,
      selectedMedicineId: null,
      pendingAction: null,
    })
  },

  resetGame: () => {
    set({
      cases: generateInitialCases(5),
      activeCaseId: null,
      player: { ...initialPlayer },
      equipment: initialEquipment.map(e => ({ ...e })),
      powerGrid: { ...initialPowerGrid },
      powerLogs: [],
      gamePhase: 'idle',
      accidentType: null,
      diagnosisResult: null,
      actionCooldowns: {
        examine: 0,
        medicate: 0,
        inject: 0,
        feed: 0,
        isolate: 0,
      },
      showMedicineSelector: false,
      selectedMedicineId: null,
      pendingAction: null,
      medicineStock: getInitialMedicineStock(),
      restockMessage: null,
    })
  },

  restockMedicine: (medicineId, amount) => {
    const state = get()
    const medicine = getMedicine(medicineId)
    if (!medicine) return { success: false, message: '药品不存在' }

    const currentStock = state.medicineStock[medicineId] || 0
    const actualAmount = Math.min(amount, medicine.maxStock - currentStock)

    if (actualAmount <= 0) {
      set({ restockMessage: `${medicine.name} 库存已满，无需补货` })
      return { success: false, message: '库存已满' }
    }

    const totalCost = actualAmount * medicine.restockPrice
    if (state.player.coins < totalCost) {
      const maxAffordable = Math.floor(state.player.coins / medicine.restockPrice)
      if (maxAffordable <= 0) {
        set({ restockMessage: `星币不足，无法购买 ${medicine.name}` })
        return { success: false, message: '星币不足' }
      }
      const affordableAmount = Math.min(maxAffordable, medicine.maxStock - currentStock)
      const affordableCost = affordableAmount * medicine.restockPrice
      set({
        medicineStock: {
          ...state.medicineStock,
          [medicineId]: currentStock + affordableAmount,
        },
        player: {
          ...state.player,
          coins: state.player.coins - affordableCost,
        },
        restockMessage: `星币不足！仅补购了 ${affordableAmount} 份 ${medicine.name}`,
      })
      return { success: true, message: `部分补货成功：${affordableAmount} 份` }
    }

    set({
      medicineStock: {
        ...state.medicineStock,
        [medicineId]: currentStock + actualAmount,
      },
      player: {
        ...state.player,
        coins: state.player.coins - totalCost,
      },
      restockMessage: `成功补货 ${actualAmount} 份 ${medicine.name}，花费 ${totalCost} 星币`,
    })
    return { success: true, message: `补货成功：${actualAmount} 份` }
  },

  restockMedicineToSafe: (medicineId) => {
    const state = get()
    const medicine = getMedicine(medicineId)
    if (!medicine) return { success: false, message: '药品不存在' }

    const currentStock = state.medicineStock[medicineId] || 0
    const amountNeeded = medicine.safeStock - currentStock

    if (amountNeeded <= 0) {
      set({ restockMessage: `${medicine.name} 库存高于安全线，无需补货` })
      return { success: false, message: '库存充足' }
    }

    return get().restockMedicine(medicineId, amountNeeded)
  },

  restockAllToSafe: () => {
    const state = get()
    let totalRestocked = 0
    let totalCost = 0
    let anyPartial = false

    const newStock = { ...state.medicineStock }
    let remainingCoins = state.player.coins

    for (const medicine of medicines) {
      const currentStock = newStock[medicine.id] || 0
      const amountNeeded = medicine.safeStock - currentStock
      if (amountNeeded <= 0) continue

      const maxAffordable = Math.floor(remainingCoins / medicine.restockPrice)
      const actualAmount = Math.min(amountNeeded, maxAffordable, medicine.maxStock - currentStock)

      if (actualAmount > 0) {
        const cost = actualAmount * medicine.restockPrice
        newStock[medicine.id] = currentStock + actualAmount
        remainingCoins -= cost
        totalRestocked += actualAmount
        totalCost += cost
        if (actualAmount < amountNeeded) {
          anyPartial = true
        }
      } else if (amountNeeded > 0) {
        anyPartial = true
      }
    }

    if (totalRestocked === 0) {
      set({ restockMessage: '所有药品库存充足，或星币不足无法补货' })
      return { success: false, message: '无需补货' }
    }

    set({
      medicineStock: newStock,
      player: {
        ...state.player,
        coins: remainingCoins,
      },
      restockMessage: anyPartial
        ? `部分补货完成：共补充 ${totalRestocked} 份药品，花费 ${totalCost} 星币。部分药品因星币不足未补至安全线`
        : `全部补货完成：共补充 ${totalRestocked} 份药品，花费 ${totalCost} 星币`,
    })

    return { success: true, message: anyPartial ? '部分补货成功' : '全部补货成功' }
  },

  clearRestockMessage: () => {
    set({ restockMessage: null })
  },
}))
